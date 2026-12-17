CREATE TABLE gsheet_documents (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(50) NOT NULL,
  url VARCHAR(250) NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('created', 'inprogress', 'done')),
  created TIMESTAMP NOT NULL DEFAULT now(),
  updated TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX idx_gsheet_documents_status ON gsheet_documents (status);