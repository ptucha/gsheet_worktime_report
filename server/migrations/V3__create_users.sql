CREATE TABLE users (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  position VARCHAR(60) NOT NULL CHECK (position IN (
    'Ведущий инженер-программист',
    'Инженер-программист I категории',
    'Инженер-программист'
  )),
  enabled BOOLEAN NOT NULL DEFAULT true,
  created TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX idx_users_enabled ON users (enabled);