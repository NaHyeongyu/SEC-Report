"""initial schema

Revision ID: 0001_initial
Revises: 
Create Date: 2026-02-19 00:00:00

"""

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "managers",
        sa.Column("cik", sa.String(length=10), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("entity_type", sa.String(length=32), nullable=False),
        sa.Column("last_synced_at", sa.DateTime(), nullable=True),
        sa.Column("last_13f_period", sa.Date(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint("cik", name="pk_managers"),
    )

    op.create_table(
        "filings",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("manager_cik", sa.String(length=10), nullable=False),
        sa.Column("form_type", sa.String(length=32), nullable=False),
        sa.Column("filing_date", sa.Date(), nullable=False),
        sa.Column("report_period", sa.Date(), nullable=True),
        sa.Column("accession_number", sa.String(length=32), nullable=False),
        sa.Column("accession_number_nodash", sa.String(length=32), nullable=False),
        sa.Column("primary_document", sa.String(length=255), nullable=True),
        sa.Column("edgar_url", sa.String(length=512), nullable=False),
        sa.Column("raw_json", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["manager_cik"], ["managers.cik"], name="fk_filings_manager_cik_managers", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="pk_filings"),
        sa.UniqueConstraint("manager_cik", "accession_number", name="uq_filing_manager_accession"),
    )
    op.create_index("ix_filings_manager_cik", "filings", ["manager_cik"], unique=False)
    op.create_index("ix_filings_form_type", "filings", ["form_type"], unique=False)
    op.create_index("ix_filings_filing_date", "filings", ["filing_date"], unique=False)
    op.create_index("ix_filings_report_period", "filings", ["report_period"], unique=False)
    op.create_index("ix_filings_accession_number_nodash", "filings", ["accession_number_nodash"], unique=False)

    op.create_table(
        "holdings_13f",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("manager_cik", sa.String(length=10), nullable=False),
        sa.Column("filing_id", sa.Integer(), nullable=False),
        sa.Column("report_period", sa.Date(), nullable=False),
        sa.Column("issuer", sa.String(length=255), nullable=False),
        sa.Column("title_of_class", sa.String(length=128), nullable=True),
        sa.Column("cusip", sa.String(length=32), nullable=True),
        sa.Column("value_raw", sa.BigInteger(), nullable=False),
        sa.Column("value_usd", sa.Numeric(20, 2), nullable=False),
        sa.Column("shares", sa.BigInteger(), nullable=True),
        sa.Column("share_type", sa.String(length=32), nullable=True),
        sa.Column("put_call", sa.String(length=8), nullable=True),
        sa.Column("investment_discretion", sa.String(length=32), nullable=True),
        sa.Column("voting_sole", sa.BigInteger(), nullable=True),
        sa.Column("voting_shared", sa.BigInteger(), nullable=True),
        sa.Column("voting_none", sa.BigInteger(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["filing_id"], ["filings.id"], name="fk_holdings_13f_filing_id_filings", ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["manager_cik"], ["managers.cik"], name="fk_holdings_13f_manager_cik_managers", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="pk_holdings_13f"),
    )
    op.create_index("ix_holdings_13f_manager_cik", "holdings_13f", ["manager_cik"], unique=False)
    op.create_index("ix_holdings_13f_filing_id", "holdings_13f", ["filing_id"], unique=False)
    op.create_index("ix_holdings_13f_report_period", "holdings_13f", ["report_period"], unique=False)
    op.create_index("ix_holdings_13f_issuer", "holdings_13f", ["issuer"], unique=False)
    op.create_index("ix_holdings_13f_cusip", "holdings_13f", ["cusip"], unique=False)

    op.create_table(
        "form4_transactions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("manager_cik", sa.String(length=10), nullable=False),
        sa.Column("filing_id", sa.Integer(), nullable=False),
        sa.Column("transaction_date", sa.Date(), nullable=True),
        sa.Column("issuer_name", sa.String(length=255), nullable=True),
        sa.Column("issuer_ticker", sa.String(length=32), nullable=True),
        sa.Column("insider_name", sa.String(length=255), nullable=True),
        sa.Column("transaction_code", sa.String(length=8), nullable=True),
        sa.Column("transaction_shares", sa.Numeric(20, 4), nullable=True),
        sa.Column("transaction_price", sa.Numeric(20, 4), nullable=True),
        sa.Column("acquired_disposed_code", sa.String(length=4), nullable=True),
        sa.Column("direct_or_indirect", sa.String(length=8), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["filing_id"], ["filings.id"], name="fk_form4_transactions_filing_id_filings", ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["manager_cik"], ["managers.cik"], name="fk_form4_transactions_manager_cik_managers", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="pk_form4_transactions"),
    )
    op.create_index("ix_form4_transactions_manager_cik", "form4_transactions", ["manager_cik"], unique=False)
    op.create_index("ix_form4_transactions_filing_id", "form4_transactions", ["filing_id"], unique=False)
    op.create_index("ix_form4_transactions_transaction_date", "form4_transactions", ["transaction_date"], unique=False)

    op.create_table(
        "signals_13dg",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("manager_cik", sa.String(length=10), nullable=False),
        sa.Column("filing_id", sa.Integer(), nullable=False),
        sa.Column("form_type", sa.String(length=32), nullable=False),
        sa.Column("event_date", sa.Date(), nullable=True),
        sa.Column("subject_name", sa.String(length=255), nullable=True),
        sa.Column("details", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["filing_id"], ["filings.id"], name="fk_signals_13dg_filing_id_filings", ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["manager_cik"], ["managers.cik"], name="fk_signals_13dg_manager_cik_managers", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="pk_signals_13dg"),
        sa.UniqueConstraint("filing_id", name="uq_signals_13dg_filing_id"),
    )
    op.create_index("ix_signals_13dg_manager_cik", "signals_13dg", ["manager_cik"], unique=False)
    op.create_index("ix_signals_13dg_form_type", "signals_13dg", ["form_type"], unique=False)
    op.create_index("ix_signals_13dg_event_date", "signals_13dg", ["event_date"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_signals_13dg_event_date", table_name="signals_13dg")
    op.drop_index("ix_signals_13dg_form_type", table_name="signals_13dg")
    op.drop_index("ix_signals_13dg_manager_cik", table_name="signals_13dg")
    op.drop_table("signals_13dg")

    op.drop_index("ix_form4_transactions_transaction_date", table_name="form4_transactions")
    op.drop_index("ix_form4_transactions_filing_id", table_name="form4_transactions")
    op.drop_index("ix_form4_transactions_manager_cik", table_name="form4_transactions")
    op.drop_table("form4_transactions")

    op.drop_index("ix_holdings_13f_cusip", table_name="holdings_13f")
    op.drop_index("ix_holdings_13f_issuer", table_name="holdings_13f")
    op.drop_index("ix_holdings_13f_report_period", table_name="holdings_13f")
    op.drop_index("ix_holdings_13f_filing_id", table_name="holdings_13f")
    op.drop_index("ix_holdings_13f_manager_cik", table_name="holdings_13f")
    op.drop_table("holdings_13f")

    op.drop_index("ix_filings_accession_number_nodash", table_name="filings")
    op.drop_index("ix_filings_report_period", table_name="filings")
    op.drop_index("ix_filings_filing_date", table_name="filings")
    op.drop_index("ix_filings_form_type", table_name="filings")
    op.drop_index("ix_filings_manager_cik", table_name="filings")
    op.drop_table("filings")

    op.drop_table("managers")
