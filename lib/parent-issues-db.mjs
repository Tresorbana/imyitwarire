export async function initializeParentIssues(sql){
 await sql.transaction([
  sql`CREATE TABLE IF NOT EXISTS imy_parent_issues (id TEXT PRIMARY KEY,student_code TEXT NOT NULL,incident_id TEXT,title TEXT NOT NULL,message TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('Comment requested','Announcement')),status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved')),created_by TEXT NOT NULL REFERENCES imy_staff(id),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),resolved_by TEXT REFERENCES imy_staff(id),resolved_at TIMESTAMPTZ,resolution TEXT)`,
  sql`CREATE TABLE IF NOT EXISTS imy_parent_access (id TEXT PRIMARY KEY,issue_id TEXT NOT NULL REFERENCES imy_parent_issues(id),staff_id TEXT NOT NULL UNIQUE REFERENCES imy_staff(id),phone TEXT NOT NULL DEFAULT '',expires_at TIMESTAMPTZ NOT NULL,revoked_at TIMESTAMPTZ,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),delivery_status TEXT NOT NULL DEFAULT 'manual',delivery_error TEXT)`,
  sql`ALTER TABLE imy_parent_comments ADD COLUMN IF NOT EXISTS issue_id TEXT REFERENCES imy_parent_issues(id)`,
  sql`CREATE TABLE IF NOT EXISTS imy_whatsapp_weekly_deliveries (school_id TEXT NOT NULL REFERENCES imy_schools(id),student_code TEXT NOT NULL,week_start DATE NOT NULL,phone TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',provider_id TEXT,error TEXT,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),sent_at TIMESTAMPTZ,PRIMARY KEY(school_id,student_code,week_start))`,
  sql`CREATE INDEX IF NOT EXISTS imy_parent_issues_student_idx ON imy_parent_issues(student_code,created_at DESC)`,
  sql`CREATE INDEX IF NOT EXISTS imy_parent_access_expiry_idx ON imy_parent_access(expires_at)`
 ]);
}
// Access checks also enforce expiry on every authenticated request. This cleanup
// removes stored credential hashes and existing sessions when auth/follow-up is opened.
export async function expireParentAccess(sql){
 await sql`WITH disabled AS (UPDATE imy_staff SET active=false,password='revoked',must_change_password=false,temporary_password_expires=NULL WHERE (active=true OR password<>'revoked') AND id IN (SELECT a.staff_id FROM imy_parent_access a JOIN imy_parent_issues i ON i.id=a.issue_id WHERE a.expires_at<=now() OR a.revoked_at IS NOT NULL OR i.status<>'open') RETURNING id) DELETE FROM imy_sessions WHERE staff_id IN (SELECT id FROM disabled)`;
}
