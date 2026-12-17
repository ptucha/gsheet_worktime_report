CREATE TABLE worktime_records (
  id SERIAL PRIMARY KEY,
  employee_name VARCHAR(255) NOT NULL,
  work_date DATE NOT NULL,
  hours NUMERIC(5, 2) NOT NULL CHECK (hours >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_worktime_records_employee_date
  ON worktime_records (employee_name, work_date);
