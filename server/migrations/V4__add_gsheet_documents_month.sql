ALTER TABLE gsheet_documents
  ADD COLUMN month DATE
  CONSTRAINT gsheet_documents_month_check CHECK (month = date_trunc('month', month));