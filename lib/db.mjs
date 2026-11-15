import {neon} from '@neondatabase/serverless';
export function db(){if(!process.env.DATABASE_URL)throw new Error('DATABASE_URL is not configured.');return neon(process.env.DATABASE_URL)}
export async function initialize(){
 const sql=db();
 await sql`CREATE TABLE IF NOT EXISTS imy_school (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL DEFAULT 0, data JSONB NOT NULL)`;
 await sql`CREATE TABLE IF NOT EXISTS imy_staff (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, role TEXT NOT NULL CHECK(role IN ('Headmaster','Head of discipline','Patron','Matron')), password TEXT NOT NULL, active BOOLEAN NOT NULL DEFAULT true)`;
 await sql`CREATE TABLE IF NOT EXISTS imy_sessions (token TEXT PRIMARY KEY, staff_id TEXT NOT NULL REFERENCES imy_staff(id), expires TIMESTAMPTZ NOT NULL)`;
 await sql`CREATE TABLE IF NOT EXISTS imy_audit (id BIGSERIAL PRIMARY KEY, staff_id TEXT REFERENCES imy_staff(id), action TEXT NOT NULL, details JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
 await sql`CREATE TABLE IF NOT EXISTS imy_delivery (id TEXT PRIMARY KEY, status TEXT NOT NULL, provider_id TEXT, error TEXT, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
 await sql`CREATE TABLE IF NOT EXISTS imy_login_attempts (key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires TIMESTAMPTZ NOT NULL)`;
}
