CREATE TABLE work_hours (
  id BIGSERIAL PRIMARY KEY,
  document_id BIGINT NOT NULL REFERENCES gsheet_documents (id) ON DELETE CASCADE,
  user_id BIGINT REFERENCES users (id) ON DELETE SET NULL,
  hours SMALLINT NOT NULL CHECK (hours >= 0),
  created TIMESTAMP NOT NULL DEFAULT now(),
  updated TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX idx_work_hours_document ON work_hours (document_id);
CREATE INDEX idx_work_hours_user ON work_hours (user_id);