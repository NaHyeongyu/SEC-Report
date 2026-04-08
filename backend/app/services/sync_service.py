from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import UTC, date, datetime
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.normalizers import accession_to_nodash, normalize_accession, normalize_cik
from app.core.sec_client import SecClient
from app.models import Filing, Form4Transaction, Holding13F, Manager, Signal13DG
from app.services.parsers import parse_13f_information_table, parse_form4_transactions

logger = logging.getLogger(__name__)

FORM_13F_TYPES = {"13F-HR", "13F-HR/A"}
FORM_13DG_TYPES = {"SC 13D", "SC 13D/A", "SC 13G", "SC 13G/A", "13D", "13D/A", "13G", "13G/A"}
FORM4_TYPES = {"4", "4/A"}


@dataclass
class SyncResult:
    cik: str
    filings_processed: int
    holdings_saved: int
    form4_saved: int
    signals_saved: int
    latest_13f_period: str | None
    skipped: bool = False
    skip_reason: str | None = None


class SyncService:
    def __init__(self, db: Session, sec_client: SecClient | None = None) -> None:
        self.db = db
        self.sec = sec_client or SecClient()

    def sync_manager(self, cik_raw: str) -> SyncResult:
        cik = normalize_cik(cik_raw)
        logger.info("sync started cik=%s", cik)

        try:
            submissions = self.sec.get_submissions(cik)
            filing_rows = self._extract_recent_filings(submissions)
            has_13f_filing = any(str(row.get("form_type")) in FORM_13F_TYPES for row in filing_rows)
            existing = self.db.get(Manager, cik)
            existing_last_13f_period = existing.last_13f_period if existing is not None else None
            had_existing_13f_history = existing_last_13f_period is not None

            # Skip non-13F entities (e.g., ordinary listed companies/ETFs) for manager directory.
            if not has_13f_filing:
                if existing is not None and existing.last_13f_period is None:
                    self.db.delete(existing)
                    self.db.commit()
                elif existing is not None:
                    existing.last_synced_at = datetime.now(UTC).replace(tzinfo=None)
                    self.db.commit()

                logger.info("sync skipped cik=%s reason=no_13f_filings", cik)
                return SyncResult(
                    cik=cik,
                    filings_processed=0,
                    holdings_saved=0,
                    form4_saved=0,
                    signals_saved=0,
                    latest_13f_period=existing_last_13f_period.isoformat() if existing_last_13f_period else None,
                    skipped=True,
                    skip_reason="no_13f_filings",
                )

            manager = self._upsert_manager(cik, submissions.get("name") or f"CIK {cik}")
            self.db.flush()

            filings: list[Filing] = []
            for row in filing_rows:
                filing = self._upsert_filing(cik, row)
                filings.append(filing)

            holdings_saved = 0
            target_13f_filings = self._pick_recent_13f_filings(filings)
            if target_13f_filings:
                for target_filing in target_13f_filings:
                    holdings_saved += self._sync_13f_holdings(cik, target_filing)
                self._prune_old_13f_holdings(cik, keep_filing_ids=[filing.id for filing in target_13f_filings])
                if holdings_saved > 0:
                    latest_13f = target_13f_filings[0]
                    manager.last_13f_period = latest_13f.report_period or latest_13f.filing_date

            # Keep only manager entities that produced usable 13F holdings unless
            # this CIK already had valid 13F history in the system.
            if holdings_saved == 0 and not had_existing_13f_history:
                self.db.delete(manager)
                self.db.commit()
                logger.info("sync skipped cik=%s reason=no_usable_13f_holdings", cik)
                return SyncResult(
                    cik=cik,
                    filings_processed=len(filings),
                    holdings_saved=0,
                    form4_saved=0,
                    signals_saved=0,
                    latest_13f_period=None,
                    skipped=True,
                    skip_reason="no_usable_13f_holdings",
                )

            form4_saved = self._sync_form4(cik, filings)
            signals_saved = self._sync_13dg(cik, filings)

            manager.last_synced_at = datetime.now(UTC).replace(tzinfo=None)
            self.db.commit()
            logger.info("sync finished cik=%s", cik)
            return SyncResult(
                cik=cik,
                filings_processed=len(filings),
                holdings_saved=holdings_saved,
                form4_saved=form4_saved,
                signals_saved=signals_saved,
                latest_13f_period=manager.last_13f_period.isoformat() if manager.last_13f_period else None,
            )
        except SQLAlchemyError:
            self.db.rollback()
            raise
        except Exception:
            self.db.rollback()
            logger.exception("sync failed cik=%s", cik)
            raise
        finally:
            self.sec.close()

    def _upsert_manager(self, cik: str, name: str) -> Manager:
        manager = self.db.get(Manager, cik)
        if manager is None:
            manager = Manager(cik=cik, name=name, entity_type="institution")
            self.db.add(manager)
        else:
            manager.name = name
        return manager

    def _extract_recent_filings(self, submissions: dict[str, Any]) -> list[dict[str, Any]]:
        recent = (submissions.get("filings") or {}).get("recent") or {}

        forms = recent.get("form") or []
        filing_dates = recent.get("filingDate") or []
        report_dates = recent.get("reportDate") or []
        accessions = recent.get("accessionNumber") or []
        primary_docs = recent.get("primaryDocument") or []

        rows: list[dict[str, Any]] = []
        for idx, form_type in enumerate(forms):
            filing_date_raw = filing_dates[idx] if idx < len(filing_dates) else None
            accession_raw = accessions[idx] if idx < len(accessions) else None
            if not filing_date_raw or not accession_raw:
                continue

            try:
                filing_date = date.fromisoformat(filing_date_raw)
            except ValueError:
                continue

            report_period: date | None = None
            if idx < len(report_dates) and report_dates[idx]:
                try:
                    report_period = date.fromisoformat(report_dates[idx])
                except ValueError:
                    report_period = None

            accession = normalize_accession(accession_raw)
            rows.append(
                {
                    "form_type": form_type,
                    "filing_date": filing_date,
                    "report_period": report_period,
                    "accession_number": accession,
                    "accession_number_nodash": accession_to_nodash(accession),
                    "primary_document": primary_docs[idx] if idx < len(primary_docs) else None,
                }
            )
        return rows

    def _upsert_filing(self, cik: str, row: dict[str, Any]) -> Filing:
        edgar_url = SecClient.build_filing_url(cik, row["accession_number_nodash"], row.get("primary_document"))

        raw_payload = {
            "form_type": row["form_type"],
            "filing_date": row["filing_date"].isoformat() if row.get("filing_date") else None,
            "report_period": row["report_period"].isoformat() if row.get("report_period") else None,
            "accession_number": row["accession_number"],
            "accession_number_nodash": row["accession_number_nodash"],
            "primary_document": row.get("primary_document"),
        }

        for _ in range(3):
            manager_filing = self.db.execute(
                select(Filing).where(Filing.manager_cik == cik, Filing.accession_number == row["accession_number"])
            ).scalar_one_or_none()
            source_filing = self.db.execute(
                select(Filing).where(Filing.source == "SEC", Filing.accession_number == row["accession_number"])
            ).scalar_one_or_none()

            filing: Filing | None
            source_value: str | None = "SEC"

            if manager_filing is not None:
                filing = manager_filing
                if source_filing is not None and source_filing.id != manager_filing.id:
                    source_value = manager_filing.source
            elif source_filing is not None and source_filing.manager_cik not in (None, cik):
                # Some legacy rows have this accession attached to another manager.
                # Keep a manager-scoped record without forcing SEC source uniqueness.
                filing = Filing(
                    manager_cik=cik,
                    accession_number=row["accession_number"],
                    accession_number_nodash=row["accession_number_nodash"],
                    filing_date=row["filing_date"],
                    form_type=row["form_type"],
                    edgar_url=edgar_url,
                )
                source_value = None
            else:
                filing = source_filing

            if filing is None:
                filing = Filing(
                    accession_number=row["accession_number"],
                    accession_number_nodash=row["accession_number_nodash"],
                    filing_date=row["filing_date"],
                    form_type=row["form_type"],
                    edgar_url=edgar_url,
                )

            self._apply_filing_fields(
                filing=filing,
                cik=cik,
                row=row,
                edgar_url=edgar_url,
                raw_payload=raw_payload,
                source=source_value,
            )

            try:
                with self.db.begin_nested():
                    self.db.add(filing)
                    self.db.flush()
                return filing
            except IntegrityError:
                self.db.expire_all()

        filing = self.db.execute(
            select(Filing).where(
                Filing.manager_cik == cik,
                Filing.accession_number == row["accession_number"],
            )
        ).scalar_one_or_none()
        if filing is None:
            filing = self.db.execute(
                select(Filing).where(
                    Filing.source == "SEC",
                    Filing.accession_number == row["accession_number"],
                )
            ).scalar_one()
        self._apply_filing_fields(
            filing=filing,
            cik=cik,
            row=row,
            edgar_url=edgar_url,
            raw_payload=raw_payload,
            source=filing.source if filing.source != "SEC" else "SEC",
        )
        self.db.flush()
        return filing

    def _apply_filing_fields(
        self,
        *,
        filing: Filing,
        cik: str,
        row: dict[str, Any],
        edgar_url: str,
        raw_payload: dict[str, Any],
        source: str | None,
    ) -> None:
        filing.manager_cik = cik
        filing.jurisdiction = "US"
        filing.source = source
        filing.form_type = row["form_type"]
        filing.filing_date = row["filing_date"]
        filing.report_period = row["report_period"]
        filing.accession_number = row["accession_number"]
        filing.accession_number_nodash = row["accession_number_nodash"]
        filing.title = row["form_type"]
        filing.primary_document = row.get("primary_document")
        filing.edgar_url = edgar_url
        filing.source_url = edgar_url
        filing.raw_json = raw_payload

    def _pick_recent_13f_filings(self, filings: list[Filing]) -> list[Filing]:
        candidates = [filing for filing in filings if filing.form_type in FORM_13F_TYPES]
        candidates.sort(key=lambda filing: filing.filing_date, reverse=True)
        limit = max(1, settings.sync_13f_history_limit)
        return candidates[:limit]

    def _prune_old_13f_holdings(self, cik: str, *, keep_filing_ids: list[int]) -> None:
        candidate_filing_ids = self.db.execute(
            select(Filing.id).where(Filing.manager_cik == cik, Filing.form_type.in_(FORM_13F_TYPES))
        ).scalars().all()
        if not candidate_filing_ids:
            return

        keep_filing_set = set(keep_filing_ids)
        remove_filing_ids = [filing_id for filing_id in candidate_filing_ids if filing_id not in keep_filing_set]
        if not remove_filing_ids:
            return

        self.db.execute(
            delete(Holding13F).where(
                Holding13F.manager_cik == cik,
                Holding13F.filing_id.in_(remove_filing_ids),
            )
        )

    def _sync_13f_holdings(self, cik: str, filing: Filing) -> int:
        logger.info("sync 13f holdings cik=%s accession=%s", cik, filing.accession_number)

        index = self.sec.get_filing_index(cik, filing.accession_number_nodash)
        files = ((index.get("directory") or {}).get("item") or [])
        filename = self._pick_infotable_filename(files)
        if not filename:
            logger.warning("no infotable xml found cik=%s accession=%s", cik, filing.accession_number)
            return 0

        xml_text = self.sec.get_filing_document(cik, filing.accession_number_nodash, filename)
        report_period = filing.report_period or filing.filing_date

        parsed = parse_13f_information_table(xml_text, report_period=report_period, filing_date=filing.filing_date)

        self.db.execute(delete(Holding13F).where(Holding13F.filing_id == filing.id))
        for row in parsed:
            self.db.add(
                Holding13F(
                    manager_cik=cik,
                    filing_id=filing.id,
                    report_period=row["report_period"],
                    issuer=row["issuer"],
                    title_of_class=row["title_of_class"],
                    cusip=row["cusip"],
                    value_raw=row["value_raw"],
                    value_usd=row["value_usd"],
                    shares=row["shares"],
                    share_type=row["share_type"],
                    put_call=row["put_call"],
                    investment_discretion=row["investment_discretion"],
                    voting_sole=row["voting_sole"],
                    voting_shared=row["voting_shared"],
                    voting_none=row["voting_none"],
                )
            )
        return len(parsed)

    def _pick_infotable_filename(self, files: list[dict[str, Any]]) -> str | None:
        xml_names = [item.get("name") for item in files if str(item.get("name", "")).lower().endswith(".xml")]
        if not xml_names:
            return None

        def _rank(name: str) -> tuple[int, int, str]:
            lower = name.lower()
            compact = lower.replace("-", "").replace("_", "")
            if "infotable" in compact or "informationtable" in compact:
                return (0, len(name), name)
            if "info" in lower and "table" in lower:
                return (1, len(name), name)
            if "13f" in lower and "table" in lower:
                return (2, len(name), name)
            if "primary_doc" in lower or lower.startswith("primary"):
                return (50, len(name), name)
            return (10, len(name), name)

        return sorted(xml_names, key=_rank)[0]

    def _sync_form4(self, cik: str, filings: list[Filing]) -> int:
        targets = [f for f in filings if f.form_type in FORM4_TYPES]
        targets.sort(key=lambda filing: filing.filing_date, reverse=True)
        targets = targets[: settings.sync_form4_limit]

        saved = 0
        for filing in targets:
            try:
                filename = self._pick_form4_xml_filename(cik, filing)
                if not filename:
                    continue
                xml_text = self.sec.get_filing_document(cik, filing.accession_number_nodash, filename)
                if not self._looks_like_xml_payload(xml_text):
                    continue
                transactions = parse_form4_transactions(xml_text)

                self.db.execute(delete(Form4Transaction).where(Form4Transaction.filing_id == filing.id))
                for tx in transactions:
                    self.db.add(
                        Form4Transaction(
                            manager_cik=cik,
                            filing_id=filing.id,
                            transaction_date=tx["transaction_date"],
                            issuer_name=tx["issuer_name"],
                            issuer_ticker=tx["issuer_ticker"],
                            insider_name=tx["insider_name"],
                            transaction_code=tx["transaction_code"],
                            transaction_shares=tx["transaction_shares"],
                            transaction_price=tx["transaction_price"],
                            acquired_disposed_code=tx["acquired_disposed_code"],
                            direct_or_indirect=tx["direct_or_indirect"],
                        )
                    )
                saved += len(transactions)
            except Exception as exc:
                logger.warning(
                    "form4 parse skipped cik=%s accession=%s reason=%s",
                    cik,
                    filing.accession_number,
                    type(exc).__name__,
                )
        return saved

    def _looks_like_xml_payload(self, payload: str) -> bool:
        head = payload.lstrip()[:256].lower()
        return (
            head.startswith("<?xml")
            or head.startswith("<ownershipdocument")
            or head.startswith("<ownership-document")
            or head.startswith("<edgarsubmission")
        )

    def _pick_form4_xml_filename(self, cik: str, filing: Filing) -> str | None:
        if filing.primary_document and filing.primary_document.lower().endswith(".xml"):
            return filing.primary_document

        index = self.sec.get_filing_index(cik, filing.accession_number_nodash)
        files = ((index.get("directory") or {}).get("item") or [])
        xml_names = [item.get("name") for item in files if str(item.get("name", "")).lower().endswith(".xml")]
        if not xml_names:
            return None

        prioritized = [name for name in xml_names if "ownership" in name.lower() or "form4" in name.lower()]
        if prioritized:
            return prioritized[0]
        return xml_names[0]

    def _sync_13dg(self, cik: str, filings: list[Filing]) -> int:
        targets = [f for f in filings if f.form_type in FORM_13DG_TYPES]
        targets.sort(key=lambda filing: filing.filing_date, reverse=True)
        targets = targets[: settings.sync_13dg_limit]

        count = 0
        for filing in targets:
            signal = self.db.execute(select(Signal13DG).where(Signal13DG.filing_id == filing.id)).scalar_one_or_none()
            payload = {
                "accession_number": filing.accession_number,
                "report_period": filing.report_period.isoformat() if filing.report_period else None,
            }
            if signal is None:
                signal = Signal13DG(
                    manager_cik=cik,
                    filing_id=filing.id,
                    form_type=filing.form_type,
                    event_date=filing.filing_date,
                    subject_name=None,
                    details=payload,
                )
                self.db.add(signal)
            else:
                signal.form_type = filing.form_type
                signal.event_date = filing.filing_date
                signal.details = payload
            count += 1
        return count
