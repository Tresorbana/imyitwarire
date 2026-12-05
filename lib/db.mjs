import {initializeSecurity} from './security-db.mjs';
import {initializeParentIssues} from './parent-issues-db.mjs';
import {initializeWorkflows} from './school-workflows-db.mjs';
import {initializeCare} from './care-db.mjs';
import {neon} from '@neondatabase/serverless';
export function db(){if(!process.env.DATABASE_URL)throw new Error('DATABASE_URL is not configured.');const raw=neon(process.env.DATABASE_URL),schema=process.env.DATABASE_SCHEMA;if(!schema)return raw;if(!/^imy_uat_[a-z0-9_]{1,45}$/.test(schema))throw Error('Invalid isolated test schema.');const inner=Symbol('query');const scoped=(strings,...values)=>{const query=raw(strings,...values);return {[inner]:query,then(resolve,reject){return raw.transaction([raw`SELECT set_config('search_path',${schema},true)`,query]).then(rows=>rows[1]).then(resolve,reject)}}};scoped.transaction=(queries,options)=>raw.transaction([raw`SELECT set_config('search_path',${schema},true)`,...queries.map(q=>{if(!q[inner])throw Error('Unscoped test query.');return q[inner]})],options).then(rows=>rows.slice(1));return scoped}
export async function initialize(){
 const sql=db();
 await sql`CREATE TABLE IF NOT EXISTS imy_school (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL DEFAULT 0, data JSONB NOT NULL)`;
 await sql`CREATE TABLE IF NOT EXISTS imy_staff (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, role TEXT NOT NULL CHECK(role IN ('Headmaster','Head of discipline','Patron','Matron')), password TEXT NOT NULL, active BOOLEAN NOT NULL DEFAULT true)`;
 await sql`CREATE TABLE IF NOT EXISTS imy_sessions (token TEXT PRIMARY KEY, staff_id TEXT NOT NULL REFERENCES imy_staff(id), expires TIMESTAMPTZ NOT NULL)`;
 await sql`CREATE TABLE IF NOT EXISTS imy_audit (id BIGSERIAL PRIMARY KEY, staff_id TEXT REFERENCES imy_staff(id), action TEXT NOT NULL, details JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
 await sql`CREATE TABLE IF NOT EXISTS imy_delivery (id TEXT PRIMARY KEY, status TEXT NOT NULL, provider_id TEXT, error TEXT, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
 await sql`CREATE TABLE IF NOT EXISTS imy_login_attempts (key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires TIMESTAMPTZ NOT NULL)`;
 await sql`ALTER TABLE imy_staff ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false`;
 await sql`ALTER TABLE imy_staff ADD COLUMN IF NOT EXISTS temporary_password_expires TIMESTAMPTZ`;
 await sql`ALTER TABLE imy_staff ADD COLUMN IF NOT EXISTS deduction_limit NUMERIC CHECK(deduction_limit>0)`;
 await sql`ALTER TABLE imy_staff DROP CONSTRAINT IF EXISTS imy_staff_role_check`;
 await sql`ALTER TABLE imy_staff ADD CONSTRAINT imy_staff_role_check CHECK(role IN ('Headmaster','Head of discipline','Patron','Matron','Dean of studies','Teacher','Parent','Nurse','Supervisor'))`;
 await sql`CREATE TABLE IF NOT EXISTS imy_family_links (staff_id TEXT NOT NULL REFERENCES imy_staff(id),student_code TEXT NOT NULL,PRIMARY KEY(staff_id,student_code))`;
 await sql`CREATE TABLE IF NOT EXISTS imy_academics (student_code TEXT NOT NULL,term_id TEXT NOT NULL,subject TEXT NOT NULL,assessment TEXT NOT NULL,score NUMERIC NOT NULL,maximum NUMERIC NOT NULL CHECK(maximum>0 AND score>=0 AND score<=maximum),uploaded_by TEXT NOT NULL REFERENCES imy_staff(id),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),PRIMARY KEY(student_code,term_id,subject,assessment))`;
 await sql`CREATE TABLE IF NOT EXISTS imy_scans (id TEXT PRIMARY KEY,student_code TEXT NOT NULL,term_id TEXT NOT NULL,staff_id TEXT NOT NULL REFERENCES imy_staff(id),created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
 await sql`CREATE INDEX IF NOT EXISTS imy_scans_student_idx ON imy_scans(student_code,created_at DESC)`;
 await sql`CREATE TABLE IF NOT EXISTS imy_teacher_reports (id TEXT PRIMARY KEY,teacher_id TEXT NOT NULL REFERENCES imy_staff(id),student_code TEXT NOT NULL,term_id TEXT NOT NULL,category TEXT NOT NULL,notes TEXT NOT NULL,incident_date DATE NOT NULL,status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','recorded','dismissed')),incident_id TEXT,reviewed_by TEXT REFERENCES imy_staff(id),review_note TEXT,created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
 await sql`CREATE TABLE IF NOT EXISTS imy_parent_comments (id TEXT PRIMARY KEY,parent_id TEXT NOT NULL REFERENCES imy_staff(id),student_code TEXT NOT NULL,incident_id TEXT NOT NULL,body TEXT NOT NULL,reviewed_by TEXT REFERENCES imy_staff(id),created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
 await sql`CREATE TABLE IF NOT EXISTS imy_sanctions (id TEXT PRIMARY KEY,student_code TEXT NOT NULL,term_id TEXT NOT NULL,kind TEXT NOT NULL,start_date DATE NOT NULL,end_date DATE NOT NULL,notes TEXT NOT NULL,staff_id TEXT NOT NULL REFERENCES imy_staff(id),created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
 await sql`ALTER TABLE imy_parent_comments ADD COLUMN IF NOT EXISTS reply TEXT`;
 await initializeCare(sql);
 await initializeWorkflows(sql);
 await initializeParentIssues(sql);
 await initializeSecurity(sql);
}
