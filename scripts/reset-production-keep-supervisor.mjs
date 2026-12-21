import pg from 'pg';
import {lstat,readdir,unlink} from 'node:fs/promises';
import path from 'node:path';

if(process.env.CONFIRM_DATABASE_RESET!=='WIPE_ALL_KEEP_SUPERVISOR')throw Error('Set CONFIRM_DATABASE_RESET=WIPE_ALL_KEEP_SUPERVISOR to confirm this destructive reset.');
if(!process.env.DATABASE_URL)throw Error('DATABASE_URL is not configured.');
const target=new URL(process.env.DATABASE_URL);
if(!['127.0.0.1','localhost','[::1]','::1'].includes(target.hostname)||target.pathname!=='/imyitwarire'||decodeURIComponent(target.username)!=='imyitwarire_app')throw Error('Refusing to reset anything except the local imyitwarire database.');

const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1}),client=await pool.connect();
try{
 await client.query('BEGIN');
 await client.query('LOCK TABLE imy_staff IN ACCESS EXCLUSIVE MODE');
 const {rows:supervisors}=await client.query("SELECT id FROM imy_staff WHERE role='Supervisor'");
 if(supervisors.length!==1)throw Error('Expected exactly one Supervisor account; reset stopped without deleting records.');
 await client.query(`CREATE TEMP TABLE keep_supervisor ON COMMIT DROP AS SELECT id,name,email,role,password,active,must_change_password,temporary_password_expires,deduction_limit FROM imy_staff WHERE role='Supervisor'`);
 await client.query('ALTER TABLE imy_staff ALTER COLUMN school_id DROP NOT NULL');
 await client.query('ALTER TABLE imy_staff ALTER COLUMN school_id DROP DEFAULT');
 await client.query('ALTER TABLE imy_staff DROP CONSTRAINT IF EXISTS imy_staff_school_scope_check');
 const {rows:tables}=await client.query("SELECT schemaname,tablename FROM pg_tables WHERE schemaname='public' AND left(tablename,4)='imy_' ORDER BY tablename");
 if(!tables.some(table=>table.tablename==='imy_staff')||!tables.some(table=>table.tablename==='imy_schools'))throw Error('Expected app database tables are missing; reset stopped.');
 const quote=value=>'"'+String(value).replaceAll('"','""')+'"';
 const targets=tables.map(table=>quote(table.schemaname)+'.'+quote(table.tablename)).join(',');
 await client.query('TRUNCATE TABLE '+targets+' RESTART IDENTITY CASCADE');
 await client.query(`INSERT INTO imy_staff(id,name,email,role,password,active,school_id,must_change_password,temporary_password_expires,deduction_limit) SELECT id,name,email,role,password,active,NULL,must_change_password,temporary_password_expires,deduction_limit FROM keep_supervisor`);
 await client.query("ALTER TABLE imy_staff ADD CONSTRAINT imy_staff_school_scope_check CHECK ((role='Supervisor' AND school_id IS NULL) OR (role<>'Supervisor' AND school_id IS NOT NULL))");
 const {rows:check}=await client.query("SELECT (SELECT count(*)::int FROM imy_staff WHERE role='Supervisor') AS supervisors,(SELECT count(*)::int FROM imy_staff WHERE role<>'Supervisor') AS other_staff,(SELECT count(*)::int FROM imy_schools) AS schools,(SELECT count(*)::int FROM imy_school) AS school_records,(SELECT count(*)::int FROM imy_sessions) AS sessions");
 if(check[0].supervisors!==1||check[0].other_staff!==0||check[0].schools!==0||check[0].school_records!==0||check[0].sessions!==0)throw Error('Post-reset verification failed; transaction rolled back.');
 await client.query('COMMIT');
 const root=path.resolve(process.cwd()),directory=path.resolve(root,'storage','student-photos');
 let removedPhotos=0;
 try{const storageInfo=await lstat(path.resolve(root,'storage')),photoInfo=await lstat(directory);if(storageInfo.isDirectory()&&!storageInfo.isSymbolicLink()&&photoInfo.isDirectory()&&!photoInfo.isSymbolicLink()){for(const entry of await readdir(directory,{withFileTypes:true})){if(entry.isFile()&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:jpg|png|webp)$/i.test(entry.name)){await unlink(path.join(directory,entry.name));removedPhotos++}}}}catch(error){if(error.code!=='ENOENT')console.error('photo_cleanup_failed',error.code||error.message)}
 console.log('Reset complete:',JSON.stringify({...check[0],localStudentPhotosRemoved:removedPhotos}));
}catch(error){await client.query('ROLLBACK').catch(()=>{});throw error}
finally{client.release();await pool.end()}
