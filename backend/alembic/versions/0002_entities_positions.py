"""add entities and disclosed stake positions

Revision ID: 0002_entities_positions
Revises: 0001_initial
Create Date: 2026-02-19 00:30:00

"""

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = "0002_entities_positions"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "entities",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("jurisdiction", sa.String(length=8), nullable=False),
        sa.Column("entity_type", sa.String(length=32), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("identifiers", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_entities"),
        sa.UniqueConstraint("jurisdiction", "entity_type", "name", name="uq_entities_scope_name"),
    )
    op.create_index("ix_entities_jurisdiction", "entities", ["jurisdiction"], unique=False)
    op.create_index("ix_entities_entity_type", "entities", ["entity_type"], unique=False)
    op.create_index("ix_entities_name", "entities", ["name"], unique=False)

    op.create_table(
        "kr_corp_codes",
        sa.Column("corp_code", sa.String(length=8), nullable=False),
        sa.Column("stock_code", sa.String(length=6), nullable=True),
        sa.Column("corp_name", sa.String(length=255), nullable=False),
        sa.Column("modify_date", sa.Date(), nullable=True),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint("corp_code", name="pk_kr_corp_codes"),
    )
    op.create_index("ix_kr_corp_codes_stock_code", "kr_corp_codes", ["stock_code"], unique=False)
    op.create_index("ix_kr_corp_codes_corp_name", "kr_corp_codes", ["corp_name"], unique=False)

    op.add_column("filings", sa.Column("jurisdiction", sa.String(length=8), nullable=True))
    op.add_column("filings", sa.Column("source", sa.String(length=32), nullable=True))
    op.add_column("filings", sa.Column("title", sa.String(length=512), nullable=True))
    op.add_column("filings", sa.Column("source_url", sa.String(length=1024), nullable=True))
    op.add_column("filings", sa.Column("issuer_entity_id", sa.String(length=36), nullable=True))
    op.add_column("filings", sa.Column("reporting_entity_id", sa.String(length=36), nullable=True))

    op.alter_column("filings", "manager_cik", existing_type=sa.String(length=10), nullable=True)

    op.create_index("ix_filings_jurisdiction", "filings", ["jurisdiction"], unique=False)
    op.create_index("ix_filings_source", "filings", ["source"], unique=False)
    op.create_index("ix_filings_issuer_entity_id", "filings", ["issuer_entity_id"], unique=False)
    op.create_index("ix_filings_reporting_entity_id", "filings", ["reporting_entity_id"], unique=False)
    op.create_foreign_key(
        "fk_filings_issuer_entity_id_entities", "filings", "entities", ["issuer_entity_id"], ["id"], ondelete="SET NULL"
    )
    op.create_foreign_key(
        "fk_filings_reporting_entity_id_entities",
        "filings",
        "entities",
        ["reporting_entity_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_unique_constraint("uq_filing_source_accession", "filings", ["source", "accession_number"])

    op.create_table(
        "positions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("jurisdiction", sa.String(length=8), nullable=False),
        sa.Column("issuer_entity_id", sa.String(length=36), nullable=False),
        sa.Column("reporting_entity_id", sa.String(length=36), nullable=False),
        sa.Column("as_of_date", sa.Date(), nullable=False),
        sa.Column("shares", sa.Numeric(precision=24, scale=4), nullable=True),
        sa.Column("pct", sa.Numeric(precision=10, scale=4), nullable=True),
        sa.Column("shares_change", sa.Numeric(precision=24, scale=4), nullable=True),
        sa.Column("pct_change", sa.Numeric(precision=10, scale=4), nullable=True),
        sa.Column("source_filing_id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(
            ["issuer_entity_id"], ["entities.id"], name="fk_positions_issuer_entity_id_entities", ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["reporting_entity_id"],
            ["entities.id"],
            name="fk_positions_reporting_entity_id_entities",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(["source_filing_id"], ["filings.id"], name="fk_positions_source_filing_id_filings", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="pk_positions"),
        sa.UniqueConstraint(
            "jurisdiction",
            "issuer_entity_id",
            "reporting_entity_id",
            "as_of_date",
            "source_filing_id",
            name="uq_positions_disclosed_unique",
        ),
    )
    op.create_index("ix_positions_jurisdiction", "positions", ["jurisdiction"], unique=False)
    op.create_index("ix_positions_issuer_entity_id", "positions", ["issuer_entity_id"], unique=False)
    op.create_index("ix_positions_reporting_entity_id", "positions", ["reporting_entity_id"], unique=False)
    op.create_index("ix_positions_as_of_date", "positions", ["as_of_date"], unique=False)
    op.create_index("ix_positions_source_filing_id", "positions", ["source_filing_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_positions_source_filing_id", table_name="positions")
    op.drop_index("ix_positions_as_of_date", table_name="positions")
    op.drop_index("ix_positions_reporting_entity_id", table_name="positions")
    op.drop_index("ix_positions_issuer_entity_id", table_name="positions")
    op.drop_index("ix_positions_jurisdiction", table_name="positions")
    op.drop_table("positions")

    op.drop_constraint("uq_filing_source_accession", "filings", type_="unique")
    op.drop_constraint("fk_filings_reporting_entity_id_entities", "filings", type_="foreignkey")
    op.drop_constraint("fk_filings_issuer_entity_id_entities", "filings", type_="foreignkey")
    op.drop_index("ix_filings_reporting_entity_id", table_name="filings")
    op.drop_index("ix_filings_issuer_entity_id", table_name="filings")
    op.drop_index("ix_filings_source", table_name="filings")
    op.drop_index("ix_filings_jurisdiction", table_name="filings")

    op.alter_column("filings", "manager_cik", existing_type=sa.String(length=10), nullable=False)

    op.drop_column("filings", "reporting_entity_id")
    op.drop_column("filings", "issuer_entity_id")
    op.drop_column("filings", "source_url")
    op.drop_column("filings", "title")
    op.drop_column("filings", "source")
    op.drop_column("filings", "jurisdiction")

    op.drop_index("ix_kr_corp_codes_corp_name", table_name="kr_corp_codes")
    op.drop_index("ix_kr_corp_codes_stock_code", table_name="kr_corp_codes")
    op.drop_table("kr_corp_codes")

    op.drop_index("ix_entities_name", table_name="entities")
    op.drop_index("ix_entities_entity_type", table_name="entities")
    op.drop_index("ix_entities_jurisdiction", table_name="entities")
    op.drop_table("entities")
