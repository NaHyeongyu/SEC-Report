from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from datetime import date, datetime
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.edinet_client import EdinetClient
from app.models import Filing, Position
from app.services.disclosed_parsers import extract_edinet_position_from_zip, parse_date_compact, sanitize_accession
from app.services.entity_service import EntityService

logger = logging.getLogger(__name__)


@dataclass
class JpSyncResult:
    sync_date: str
    documents_scanned: int
    large_shareholding_docs: int
    filings_saved: int
    positions_saved: int


class JpSyncService:
    def __init__(self, db: Session, client: EdinetClient | None = None) -> None:
        self.db = db
        self.client = client or EdinetClient()
        self.entities = EntityService(db)
        self.allowed_form_codes = self._load_form_codes()

    def close(self) -> None:
        self.client.close()

    def sync_date(self, target_date: date) -> JpSyncResult:
        payload = self.client.get_documents(target_date)
        results = payload.get("results") or payload.get("metadata") or []
        rows = [item for item in results if isinstance(item, dict)]

        filings_saved = 0
        positions_saved = 0
        large_docs = 0

        for row in rows:
            form_code = str(row.get("formCode") or row.get("form_code") or "").strip()
            if form_code not in self.allowed_form_codes:
                continue
            large_docs += 1

            doc_id = str(row.get("docID") or row.get("doc_id") or "").strip()
            if not doc_id:
                continue

            filing_date = self._extract_filing_date(row) or target_date
            filer_name = str(row.get("filerName") or row.get("submitterName") or "Unknown Filer").strip()
            edinet_code = str(row.get("edinetCode") or "").strip() or None
            sec_code = str(row.get("secCode") or "").strip() or None

            reporting_entity = self.entities.upsert_entity(
                jurisdiction="JP",
                entity_type="REPORTING_ENTITY",
                name=filer_name,
                identifiers={"edinet_code": edinet_code} if edinet_code else None,
            )

            issuer_entity = None
            if sec_code:
                issuer_entity = self.entities.upsert_entity(
                    jurisdiction="JP",
                    entity_type="ISSUER",
                    name=f"Issuer {sec_code}",
                    identifiers={"ticker": sec_code},
                )
            self.db.flush()

            filing_accession = sanitize_accession(doc_id)
            source_url = f"https://api.edinet-fsa.go.jp/api/v2/documents/{doc_id}"
            filing = self.db.execute(
                select(Filing).where(Filing.source == "EDINET", Filing.accession_number == filing_accession)
            ).scalar_one_or_none()

            created_filing = 0
            if filing is None:
                filing = Filing(
                    manager_cik=None,
                    jurisdiction="JP",
                    source="EDINET",
                    form_type="JP_LARGE_SHAREHOLDING",
                    filing_date=filing_date,
                    report_period=None,
                    accession_number=filing_accession,
                    accession_number_nodash=filing_accession,
                    title=str(row.get("docDescription") or row.get("docTypeCode") or "Large Shareholding Report"),
                    primary_document=None,
                    edgar_url=source_url,
                    source_url=source_url,
                    issuer_entity_id=issuer_entity.id if issuer_entity else None,
                    reporting_entity_id=reporting_entity.id,
                    raw_json=row,
                )
                self.db.add(filing)
                self.db.flush()
                created_filing = 1
            else:
                filing.jurisdiction = "JP"
                filing.source = "EDINET"
                filing.form_type = "JP_LARGE_SHAREHOLDING"
                filing.filing_date = filing_date
                filing.title = str(row.get("docDescription") or filing.title or "Large Shareholding Report")
                filing.reporting_entity_id = reporting_entity.id
                filing.issuer_entity_id = issuer_entity.id if issuer_entity else filing.issuer_entity_id
                filing.source_url = source_url
                filing.edgar_url = source_url
                filing.raw_json = row

            filings_saved += created_filing

            parsed = self._try_parse_position(doc_id)
            if parsed is None:
                continue

            effective_issuer = issuer_entity
            parsed_issuer_name = str(parsed.get("issuer_name") or "").strip()
            if effective_issuer is None and parsed_issuer_name:
                effective_issuer = self.entities.upsert_entity(
                    jurisdiction="JP",
                    entity_type="ISSUER",
                    name=parsed_issuer_name,
                    identifiers={"ticker": sec_code} if sec_code else None,
                )
                self.db.flush()
                filing.issuer_entity_id = effective_issuer.id

            if effective_issuer is None:
                continue

            as_of_date = filing_date
            position = self.db.execute(
                select(Position).where(
                    Position.jurisdiction == "JP",
                    Position.issuer_entity_id == effective_issuer.id,
                    Position.reporting_entity_id == reporting_entity.id,
                    Position.as_of_date == as_of_date,
                    Position.source_filing_id == filing.id,
                )
            ).scalar_one_or_none()

            if position is None:
                position = Position(
                    jurisdiction="JP",
                    issuer_entity_id=effective_issuer.id,
                    reporting_entity_id=reporting_entity.id,
                    as_of_date=as_of_date,
                    shares=parsed.get("shares"),
                    pct=parsed.get("pct"),
                    shares_change=None,
                    pct_change=None,
                    source_filing_id=filing.id,
                )
                self.db.add(position)
                positions_saved += 1
            else:
                position.shares = parsed.get("shares")
                position.pct = parsed.get("pct")

        self.db.commit()
        return JpSyncResult(
            sync_date=target_date.isoformat(),
            documents_scanned=len(rows),
            large_shareholding_docs=large_docs,
            filings_saved=filings_saved,
            positions_saved=positions_saved,
        )

    def _load_form_codes(self) -> set[str]:
        path = Path(__file__).resolve().parent.parent / "data" / "edinet_large_shareholding_form_codes.json"
        with path.open("r", encoding="utf-8") as fp:
            payload = json.load(fp)
        return {str(code).strip() for code in payload.get("allowed_form_codes", []) if str(code).strip()}

    def _extract_filing_date(self, row: dict[str, Any]) -> date | None:
        candidates = [
            row.get("submitDateTime"),
            row.get("submitDate"),
            row.get("docInfoEditStatusDate"),
            row.get("operateDateTime"),
        ]
        for raw in candidates:
            if raw is None:
                continue
            value = str(raw).strip()
            if not value:
                continue
            if "T" in value:
                value = value.split("T", 1)[0]
            parsed = parse_date_compact(value)
            if parsed is not None:
                return parsed
        return None

    def _try_parse_position(self, doc_id: str) -> dict[str, Any] | None:
        try:
            payload = self.client.get_document_zip(doc_id, file_type=1)
        except Exception:
            logger.exception("failed to download EDINET document doc_id=%s", doc_id)
            return None

        storage_dir = Path(settings.storage_root) / "edinet"
        storage_dir.mkdir(parents=True, exist_ok=True)
        archive_path = storage_dir / f"{doc_id}.zip"
        archive_path.write_bytes(payload)

        try:
            return extract_edinet_position_from_zip(payload)
        except Exception:
            logger.exception("failed to parse EDINET xbrl doc_id=%s", doc_id)
            return None
