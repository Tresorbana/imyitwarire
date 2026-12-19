import pg from 'pg';
import {initializeSecurity} from './security-db.mjs';
import {initializeParentIssues} from './parent-issues-db.mjs';
import {initializeWorkflows} from './school-workflows-db.mjs';
import {initializeCare} from './care-db.mjs';

const {Pool}=pg;
const queryPoolKey=Symbol.for('imyitwarire.postgres.pools');
const pools=globalThis[queryPoolKey]||(globalThis[queryPoolKey]=new Map());
const queryExecutors=new WeakMap();

function poolFor(connectionString){
 let pool=pools.get(connectionString);
 if(!pool){pool=new Pool({connectionString,max:10,idleTimeoutMillis:30000,connectionTimeoutMillis:10000});pools.set(connectionString,pool);}
 return pool;
}

function buildQuery(strings,values,client,schema){
 const text=strings.reduce((result,part,index)=>result+part+(index<values.length?'$'+(index+1):''),'');
 const query={};
 queryExecutors.set(query,async target=>{
  const result=await target.query(text,values);
  return result.rows;
 });
 query.then=(resolve,reject)=>executeQuery(query,client,schema).then(resolve,reject);
 return query;
}

async function executeQuery(query,client,schema){
 const execute=queryExecutors.get(query);
 if(!execute)throw Error('Invalid database query.');
 if(client)return execute(client);
 const pool=poolFor(process.env.DATABASE_URL);
 if(!schema)return execute(pool);
 const connection=await pool.connect();
 try{
  await connection.query('BEGIN');
  await connection.query("SELECT set_config('search_path',$1,true)",[schema]);
  const result=await execute(connection);
  await connection.query('COMMIT');
  return result;
 }catch(error){await connection.query('ROLLBACK').catch(()=>{});throw error}
 finally{connection.release()}
}

export function db(){
 const connectionString=process.env.DATABASE_URL;
 if(!connectionString)throw Error('DATABASE_URL is not configured.');
 const schema=process.env.DATABASE_SCHEMA;
 if(schema&&!/^imy_uat_[a-z0-9_]{1,45}$/.test(schema))throw Error('Invalid isolated test schema.');
 const sql=(strings,...values)=>buildQuery(strings,values,null,schema);
 sql.transaction=async queries=>{
  if(!Array.isArray(queries)||queries.some(query=>!queryExecutors.has(query)))throw Error('Invalid database transaction.');
  const connection=await poolFor(connectionString).connect();
  try{
   await connection.query('BEGIN');
   if(schema)await connection.query("SELECT set_config('search_path',$1,true)",[schema]);
   const results=[];
   for(const query of queries)results.push(await queryExecutors.get(query)(connection));
   await connection.query('COMMIT');
   return results;
  }catch(error){await connection.query('ROLLBACK').catch(()=>{});throw error}
  finally{connection.release()}
 };
 return sql;
}

export async function initialize(){
 const sql=db();
 await sql`CREATE TABLE IF NOT EXISTS imy_schools (id TEXT PRIMARY KEY, name TEXT NOT NULL, active BOOLEAN NOT NULL DEFAULT true, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
 await sql`INSERT INTO imy_schools(id,name) VALUES ('default','School') ON CONFLICT(id) DO NOTHING`;
 await sql`CREATE TABLE IF NOT EXISTS imy_school (id INTEGER NOT NULL DEFAULT 1, revision INTEGER NOT NULL DEFAULT 0, data JSONB NOT NULL)`;
 await sql`ALTER TABLE imy_school ADD COLUMN IF NOT EXISTS school_id TEXT REFERENCES imy_schools(id)`;
 await sql`UPDATE imy_school SET school_id='default' WHERE school_id IS NULL`;
 await sql`ALTER TABLE imy_school ALTER COLUMN school_id SET DEFAULT 'default'`;
 await sql`ALTER TABLE imy_school DROP CONSTRAINT IF EXISTS imy_school_id_check`;
 await sql`ALTER TABLE imy_school DROP CONSTRAINT IF EXISTS imy_school_pkey`;
 await sql`ALTER TABLE imy_school ADD CONSTRAINT imy_school_pkey PRIMARY KEY(school_id)`;
 await sql`CREATE TABLE IF NOT EXISTS imy_staff (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, role TEXT NOT NULL CHECK(role IN ('Headmaster','Head of discipline','Patron','Matron')), password TEXT NOT NULL, active BOOLEAN NOT NULL DEFAULT true)`;
 await sql`CREATE TABLE IF NOT EXISTS imy_sessions (token TEXT PRIMARY KEY, staff_id TEXT NOT NULL REFERENCES imy_staff(id), expires TIMESTAMPTZ NOT NULL)`;
 await sql`CREATE TABLE IF NOT EXISTS imy_audit (id BIGSERIAL PRIMARY KEY, staff_id TEXT REFERENCES imy_staff(id), action TEXT NOT NULL, details JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
 await sql`CREATE TABLE IF NOT EXISTS imy_delivery (id TEXT PRIMARY KEY, status TEXT NOT NULL, provider_id TEXT, error TEXT, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
 await sql`CREATE TABLE IF NOT EXISTS imy_login_attempts (key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires TIMESTAMPTZ NOT NULL)`;
 await sql`ALTER TABLE imy_staff ADD COLUMN IF NOT EXISTS school_id TEXT REFERENCES imy_schools(id)`;
 await sql`UPDATE imy_staff SET school_id='default' WHERE school_id IS NULL`;
 await sql`ALTER TABLE imy_staff ALTER COLUMN school_id SET NOT NULL`;
 await sql`ALTER TABLE imy_staff ALTER COLUMN school_id SET DEFAULT 'default'`;
 await sql`ALTER TABLE imy_staff ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false`;
 await sql`ALTER TABLE imy_staff ADD COLUMN IF NOT EXISTS temporary_password_expires TIMESTAMPTZ`;
 await sql`ALTER TABLE imy_staff ADD COLUMN IF NOT EXISTS deduction_limit NUMERIC CHECK(deduction_limit>0)`;
 await sql`ALTER TABLE imy_staff DROP CONSTRAINT IF EXISTS imy_staff_role_check`;
 await sql`ALTER TABLE imy_staff ADD CONSTRAINT imy_staff_role_check CHECK(role IN ('Headmaster','Head of discipline','Patron','Matron','Dean of studies','Teacher','Parent','Nurse','Bursar','Supervisor'))`;
 await sql`CREATE TABLE IF NOT EXISTS imy_family_links (staff_id TEXT NOT NULL REFERENCES imy_staff(id),student_code TEXT NOT NULL,PRIMARY KEY(staff_id,student_code))`;
 await sql`CREATE TABLE IF NOT EXISTS imy_academics (student_code TEXT NOT NULL,term_id TEXT NOT NULL,subject TEXT NOT NULL,assessment TEXT NOT NULL,score NUMERIC NOT NULL,maximum NUMERIC NOT NULL CHECK(maximum>0 AND score>=0 AND score<=maximum),uploaded_by TEXT NOT NULL REFERENCES imy_staff(id),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),PRIMARY KEY(student_code,term_id,subject,assessment))`;
 await sql`ALTER TABLE imy_academics ADD COLUMN IF NOT EXISTS school_id TEXT REFERENCES imy_schools(id)`;
 await sql`UPDATE imy_academics SET school_id='default' WHERE school_id IS NULL`;
 await sql`ALTER TABLE imy_academics DROP CONSTRAINT IF EXISTS imy_academics_pkey`;
 await sql`ALTER TABLE imy_academics ADD CONSTRAINT imy_academics_pkey PRIMARY KEY(school_id,student_code,term_id,subject,assessment)`;
 await sql`CREATE TABLE IF NOT EXISTS imy_finance_categories (id TEXT PRIMARY KEY, school_id TEXT NOT NULL REFERENCES imy_schools(id), name TEXT NOT NULL, active BOOLEAN NOT NULL DEFAULT true, created_by TEXT NOT NULL REFERENCES imy_staff(id), created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(school_id,name))`;
 await sql`CREATE TABLE IF NOT EXISTS imy_finance_charges (id TEXT PRIMARY KEY, school_id TEXT NOT NULL REFERENCES imy_schools(id), student_code TEXT NOT NULL, class_name TEXT NOT NULL, term_id TEXT NOT NULL, category_id TEXT NOT NULL REFERENCES imy_finance_categories(id), description TEXT NOT NULL, amount NUMERIC NOT NULL CHECK(amount>0), created_by TEXT NOT NULL REFERENCES imy_staff(id), created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
 await sql`CREATE TABLE IF NOT EXISTS imy_finance_payments (id TEXT PRIMARY KEY, school_id TEXT NOT NULL REFERENCES imy_schools(id), charge_id TEXT NOT NULL REFERENCES imy_finance_charges(id), amount NUMERIC NOT NULL CHECK(amount>0), method TEXT NOT NULL CHECK(method IN ('Cash','Mobile money','Bank transfer','Card','Other')), receipt_no TEXT NOT NULL, recorded_by TEXT NOT NULL REFERENCES imy_staff(id), paid_at TIMESTAMPTZ NOT NULL DEFAULT now(), reversed_at TIMESTAMPTZ, reversal_reason TEXT, reversed_by TEXT REFERENCES imy_staff(id), UNIQUE(school_id,receipt_no))`;
 await sql`CREATE INDEX IF NOT EXISTS imy_finance_charges_school_class_idx ON imy_finance_charges(school_id,class_name,term_id,category_id)`;
 await sql`CREATE INDEX IF NOT EXISTS imy_finance_payments_school_date_idx ON imy_finance_payments(school_id,paid_at DESC)`;
 await sql`CREATE TABLE IF NOT EXISTS imy_transport_tickets (id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES imy_schools(id),student_code TEXT NOT NULL,student_name TEXT NOT NULL,class_name TEXT NOT NULL,destination TEXT NOT NULL,trip_key TEXT NOT NULL,amount NUMERIC NOT NULL CHECK(amount>=0),payment_method TEXT NOT NULL CHECK(payment_method IN ('Cash','Mobile money','Bank transfer','Card','Other','Unpaid')),payment_status TEXT NOT NULL CHECK(payment_status IN ('paid','unpaid')),status TEXT NOT NULL CHECK(status IN ('issued','cancelled')),receipt_no TEXT,issued_by TEXT NOT NULL REFERENCES imy_staff(id),issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),paid_at TIMESTAMPTZ,departure_at TIMESTAMPTZ NOT NULL,notes TEXT NOT NULL DEFAULT '',verified_by TEXT REFERENCES imy_staff(id),verified_at TIMESTAMPTZ,UNIQUE(school_id,student_code,trip_key))`;
 await sql`ALTER TABLE imy_transport_tickets ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ`;
 await sql`CREATE TABLE IF NOT EXISTS imy_transport_destinations (id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES imy_schools(id),name TEXT NOT NULL,fee NUMERIC NOT NULL CHECK(fee>=0),active BOOLEAN NOT NULL DEFAULT true,created_by TEXT NOT NULL REFERENCES imy_staff(id),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),UNIQUE(school_id,name))`;
 await sql`ALTER TABLE imy_transport_tickets ADD COLUMN IF NOT EXISTS destination_id TEXT REFERENCES imy_transport_destinations(id)`;
 await sql`ALTER TABLE imy_transport_tickets ALTER COLUMN departure_at DROP NOT NULL`;
 await sql`CREATE INDEX IF NOT EXISTS imy_transport_school_date_idx ON imy_transport_tickets(school_id,issued_at DESC,class_name,status)`;
 await sql`CREATE INDEX IF NOT EXISTS imy_transport_destination_idx ON imy_transport_destinations(school_id,active,name)`;
 await sql`CREATE TABLE IF NOT EXISTS imy_scans (id TEXT PRIMARY KEY,student_code TEXT NOT NULL,term_id TEXT NOT NULL,staff_id TEXT NOT NULL REFERENCES imy_staff(id),created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
 await sql`CREATE INDEX IF NOT EXISTS imy_scans_student_idx ON imy_scans(student_code,created_at DESC)`;
 await sql`CREATE TABLE IF NOT EXISTS imy_teacher_reports (id TEXT PRIMARY KEY,teacher_id TEXT NOT NULL REFERENCES imy_staff(id),student_code TEXT NOT NULL,term_id TEXT NOT NULL,category TEXT NOT NULL,notes TEXT NOT NULL,incident_date DATE NOT NULL,status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','recorded','dismissed')),incident_id TEXT,reviewed_by TEXT REFERENCES imy_staff(id),review_note TEXT,created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
 await sql`CREATE TABLE IF NOT EXISTS imy_parent_comments (id TEXT PRIMARY KEY,parent_id TEXT NOT NULL REFERENCES imy_staff(id),student_code TEXT NOT NULL,incident_id TEXT NOT NULL,body TEXT NOT NULL,reviewed_by TEXT REFERENCES imy_staff(id),created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
 await sql`CREATE TABLE IF NOT EXISTS imy_sanctions (id TEXT PRIMARY KEY,student_code TEXT NOT NULL,term_id TEXT NOT NULL,kind TEXT NOT NULL,start_date DATE NOT NULL,end_date DATE NOT NULL,notes TEXT NOT NULL,staff_id TEXT NOT NULL REFERENCES imy_staff(id),created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
 await sql`ALTER TABLE imy_parent_comments ADD COLUMN IF NOT EXISTS reply TEXT`;
 await initializeCare(sql);
 await initializeWorkflows(sql);
 await initializeParentIssues(sql);
 await sql`DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['imy_academics','imy_scans','imy_teacher_reports','imy_parent_comments','imy_sanctions','imy_family_links','imy_teacher_assignments','imy_student_wallets','imy_student_care','imy_parent_issues','imy_parent_access','imy_delivery'] LOOP EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS school_id TEXT REFERENCES imy_schools(id)',t); EXECUTE format('UPDATE %I SET school_id=''default'' WHERE school_id IS NULL',t); EXECUTE format('ALTER TABLE %I ALTER COLUMN school_id SET DEFAULT ''default''',t); EXECUTE format('ALTER TABLE %I ALTER COLUMN school_id SET NOT NULL',t); END LOOP; END $$`;
 await sql`CREATE INDEX IF NOT EXISTS imy_staff_school_role_idx ON imy_staff(school_id,role,active)`;
 await sql`CREATE INDEX IF NOT EXISTS imy_academics_school_term_idx ON imy_academics(school_id,term_id,student_code)`;
 await sql`CREATE INDEX IF NOT EXISTS imy_reports_school_status_idx ON imy_teacher_reports(school_id,status,created_at DESC)`;
 await sql`CREATE INDEX IF NOT EXISTS imy_sanctions_school_student_idx ON imy_sanctions(school_id,student_code,start_date DESC)`;
 await sql`CREATE INDEX IF NOT EXISTS imy_care_school_idx ON imy_student_care(school_id)`;
 await sql`CREATE INDEX IF NOT EXISTS imy_parent_issues_school_idx ON imy_parent_issues(school_id,created_at DESC)`;
 await initializeSecurity(sql);
}
