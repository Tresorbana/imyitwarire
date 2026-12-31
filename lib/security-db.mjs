export async function initializeSecurity(sql){
 await sql.transaction([
  sql`ALTER TABLE imy_staff DROP CONSTRAINT IF EXISTS imy_staff_role_check`,
  sql`ALTER TABLE imy_staff ADD CONSTRAINT imy_staff_role_check CHECK(role IN ('Headmaster','Head of discipline','Patron','Matron','Dean of studies','Teacher','Parent','Nurse','Bursar','Supervisor'))`,
  sql`CREATE TABLE IF NOT EXISTS imy_security_events (id BIGSERIAL PRIMARY KEY,request_id TEXT NOT NULL,actor_id TEXT,actor_role TEXT,category TEXT NOT NULL,severity TEXT NOT NULL,route TEXT NOT NULL,method TEXT NOT NULL,status INTEGER NOT NULL,duration_ms NUMERIC NOT NULL,client_hash TEXT,details JSONB NOT NULL DEFAULT '{}',created_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  sql`CREATE INDEX IF NOT EXISTS imy_security_events_time_idx ON imy_security_events(created_at DESC)`,
  sql`CREATE INDEX IF NOT EXISTS imy_security_events_status_idx ON imy_security_events(status,created_at DESC)`,
  sql`CREATE INDEX IF NOT EXISTS imy_audit_created_idx ON imy_audit(created_at DESC)`,
  sql`DROP INDEX IF EXISTS imy_care_open_leave_idx`,
  sql`DROP INDEX IF EXISTS imy_care_arrived_visit_idx`,
  sql`CREATE UNIQUE INDEX imy_care_open_leave_idx ON imy_student_care (school_id,(data->>'code')) WHERE data->>'kind'='home' AND data->>'status' IN ('pending','approved','departed')`,
  sql`CREATE UNIQUE INDEX imy_care_arrived_visit_idx ON imy_student_care (school_id,(data->>'code')) WHERE data->>'kind'='visit' AND data->>'status'='arrived'`
 ]);
}
