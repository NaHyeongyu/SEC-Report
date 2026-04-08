# Database Schema

## Tables
- `managers`
  - cik (PK), name, entity_type, last_synced_at, last_13f_period
- `filings`
  - manager_cik(FK), form_type, filing_date, report_period,
  - accession_number, accession_number_nodash, primary_document, edgar_url
- `holdings_13f`
  - manager_cik(FK), filing_id(FK), report_period,
  - issuer, class, cusip, value_raw, value_usd, shares, voting fields
- `form4_transactions`
  - manager_cik(FK), filing_id(FK), transaction_date,
  - issuer/insider, code, shares, price
- `signals_13dg`
  - manager_cik(FK), filing_id(FK unique), form_type, event_date, details

## Key Constraints
- filings: `(manager_cik, accession_number)` unique
- signals_13dg: `filing_id` unique
