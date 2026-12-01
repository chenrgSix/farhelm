-- Older servers could send an assignment before updating its QUEUED row.
ALTER TABLE tasks ADD COLUMN dispatch_state TEXT NOT NULL DEFAULT 'attempted'
  CHECK(dispatch_state IN ('pending','attempted','expired_unconfirmed'));
