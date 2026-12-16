import {randomUUID} from 'node:crypto';
import {monitored} from '../../../lib/http-monitor.mjs';
import {db} from '../../../lib/db.mjs';
import {initialSchool} from '../../../lib/seed.mjs';
import {readJson} from '../../../lib/request-validation.mjs';
import {user,hash,originCheck,jsonError} from '../../../lib/auth.mjs';

async function getHandler(){try{
 const u=await user();if(u?.role!=='Supervisor')return Response.json({error:'Supervisor access required.'},{status:403});
 const sql=db();const [schools,summary,events,audit,roles,administrators]=await Promise.all([
  sql`SELECT s.id,s.name,s.active,s.created_at AS "createdAt",COALESCE(d.data->'school'->>'location','') AS location,COALESCE(d.data->'school'->>'phone','') AS phone,COALESCE(d.data->'school'->>'email','') AS email,COALESCE(d.data->'school'->>'motto','') AS motto,COALESCE(jsonb_array_length(d.data->'students'),0)::int AS students,COALESCE(jsonb_array_length(d.data->'classes'),0)::int AS classes,(SELECT count(*)::int FROM imy_staff a WHERE a.school_id=s.id AND a.active=true) AS "activeStaff" FROM imy_schools s LEFT JOIN imy_school d ON d.school_id=s.id WHERE s.id<>'default' OR EXISTS(SELECT 1 FROM imy_staff h WHERE h.school_id=s.id AND h.role='Headmaster') ORDER BY s.created_at,s.name`,
  sql`SELECT count(*)::int AS schools,count(*) FILTER(WHERE active)::int AS active FROM imy_schools s WHERE s.id<>'default' OR EXISTS(SELECT 1 FROM imy_staff h WHERE h.school_id=s.id AND h.role='Headmaster')`,
  sql`SELECT id,request_id,actor_role,category,severity,route,method,status,duration_ms,created_at,details FROM imy_security_events ORDER BY id DESC LIMIT 100`,
  sql`SELECT a.id,a.action,a.details,a.created_at,COALESCE(u.name,'System') AS actor,COALESCE(u.role,'System') AS role FROM imy_audit a LEFT JOIN imy_staff u ON u.id=a.staff_id ORDER BY a.id DESC LIMIT 100`,
  sql`SELECT school_id,role,active,count(*)::int AS count FROM imy_staff WHERE role<>'Supervisor' GROUP BY school_id,role,active ORDER BY school_id,role`,
  sql`SELECT u.id,u.school_id AS "schoolId",s.name AS "schoolName",u.name,u.email,u.active,u.must_change_password AS "mustChangePassword" FROM imy_staff u JOIN imy_schools s ON s.id=u.school_id WHERE u.role='Headmaster' ORDER BY s.name,u.name`
 ]);
 return Response.json({schools,summary:summary[0],events,audit,roles,administrators},{headers:{'Cache-Control':'no-store'}});
 }catch(e){return jsonError(e)}}

async function postHandler(req){try{
 originCheck(req);const u=await user();if(u?.role!=='Supervisor')return Response.json({error:'Supervisor access required.'},{status:403});
 const f=await readJson(req,20000),sql=db();let audit={};
 if(f.action==='createSchool'){
  const name=String(f.name||'').trim(),schoolId=String(f.schoolId||randomUUID()).trim().toLowerCase();
  if(name.length<2||name.length>160||!/^[a-z0-9][a-z0-9-]{1,62}$/.test(schoolId))throw Error('Enter a school name and a valid unique school ID (letters, numbers and hyphens).');
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(f.adminEmail||''))||String(f.adminPassword||'').length<12||String(f.adminPassword).length>128||String(f.adminName||'').trim().length<2)throw Error('Enter a school administrator name, email and password (12–128 characters).');
  const data=initialSchool(process.env);data.school={...data.school,name,location:String(f.location||'').trim(),phone:String(f.phone||'').trim(),email:String(f.contactEmail||'').trim(),motto:String(f.motto||'').trim()};
  const adminId=randomUUID();
  await sql.transaction([
   sql`INSERT INTO imy_schools(id,name) VALUES (${schoolId},${name})`,
   sql`INSERT INTO imy_school(id,school_id,revision,data) VALUES (1,${schoolId},0,${JSON.stringify(data)}::jsonb)`,
   sql`INSERT INTO imy_staff(id,name,email,role,password,school_id,must_change_password,temporary_password_expires) VALUES (${adminId},${String(f.adminName).trim()},${String(f.adminEmail).trim().toLowerCase()},'Headmaster',${hash(f.adminPassword)},${schoolId},true,now()+interval '7 days')`,
   sql`INSERT INTO imy_audit(staff_id,action,details) VALUES (${u.id},'supervisor.school_created',${JSON.stringify({schoolId,name,adminId})}::jsonb)`
  ]);audit={schoolId};
 }else if(f.action==='updateSchool'){
  if(!f.schoolId||!String(f.name||'').trim())throw Error('School ID and name are required.');
  const result=await sql.transaction([sql`UPDATE imy_schools SET name=${String(f.name).trim()} WHERE id=${f.schoolId} RETURNING id`,sql`UPDATE imy_school SET data=jsonb_set(data,'{school}',COALESCE(data->'school','{}'::jsonb)||${JSON.stringify({name:String(f.name).trim(),location:String(f.location||'').trim(),phone:String(f.phone||'').trim(),email:String(f.contactEmail||'').trim(),motto:String(f.motto||'').trim()})}::jsonb),revision=revision+1 WHERE school_id=${f.schoolId} RETURNING school_id`,sql`INSERT INTO imy_audit(staff_id,action,details) SELECT ${u.id},'supervisor.school_updated',${JSON.stringify({schoolId:f.schoolId})}::jsonb WHERE EXISTS(SELECT 1 FROM imy_school WHERE school_id=${f.schoolId})`]);if(!result[0].length||!result[1].length)throw Error('School not found.');audit={schoolId:f.schoolId};
 }else if(f.action==='deleteSchool'){
  const schoolId=String(f.schoolId||'');if(!schoolId)throw Error('Choose a school to delete.');
  const school=(await sql`SELECT id,name FROM imy_schools WHERE id=${schoolId}`)[0];if(!school)throw Error('School not found.');
  if(String(f.confirmName||'').trim()!==school.name)throw Error('Type the exact school name to confirm deletion.');
  if(schoolId==='default'){
   const results=await sql.transaction([
    sql`UPDATE imy_staff SET school_id='default' WHERE role='Supervisor' AND school_id='default'`,
    sql`DELETE FROM imy_parent_access WHERE school_id='default'`,
    sql`DELETE FROM imy_parent_comments WHERE school_id='default'`,
    sql`DELETE FROM imy_parent_issues WHERE school_id='default'`,
    sql`DELETE FROM imy_teacher_reports WHERE school_id='default'`,
    sql`DELETE FROM imy_academics WHERE school_id='default'`,
    sql`DELETE FROM imy_finance_payments WHERE school_id='default'`,
    sql`DELETE FROM imy_finance_charges WHERE school_id='default'`,
    sql`DELETE FROM imy_finance_categories WHERE school_id='default'`,
    sql`DELETE FROM imy_transport_tickets WHERE school_id='default'`,
    sql`DELETE FROM imy_transport_destinations WHERE school_id='default'`,
    sql`DELETE FROM imy_scans WHERE school_id='default'`,
    sql`DELETE FROM imy_sanctions WHERE school_id='default'`,
    sql`DELETE FROM imy_teacher_assignments WHERE school_id='default'`,
    sql`DELETE FROM imy_family_links WHERE school_id='default'`,
    sql`DELETE FROM imy_student_wallets WHERE school_id='default'`,
    sql`DELETE FROM imy_student_care WHERE school_id='default'`,
    sql`DELETE FROM imy_delivery WHERE school_id='default'`,
    sql`DELETE FROM imy_whatsapp_weekly_deliveries WHERE school_id='default'`,
    sql`DELETE FROM imy_sessions WHERE staff_id IN (SELECT id FROM imy_staff WHERE school_id='default' AND role<>'Supervisor')`,
    sql`DELETE FROM imy_audit WHERE staff_id IN (SELECT id FROM imy_staff WHERE school_id='default' AND role<>'Supervisor') OR details->>'schoolId'='default'`,
    sql`DELETE FROM imy_security_events WHERE details->>'schoolId'='default' OR actor_id IN (SELECT id FROM imy_staff WHERE school_id='default' AND role<>'Supervisor')`,
    sql`DELETE FROM imy_staff WHERE school_id='default' AND role<>'Supervisor'`,
    sql`DELETE FROM imy_school WHERE school_id='default'`,
    sql`UPDATE imy_schools SET name='School',active=false WHERE id='default' RETURNING id`
   ]);if(!results.at(-1).length)throw Error('School not found.');
  }else{
   const result=await sql.transaction([
    sql`INSERT INTO imy_schools(id,name,active) VALUES ('default','School',false) ON CONFLICT(id) DO NOTHING`,
    sql`UPDATE imy_staff SET school_id='default' WHERE role='Supervisor' AND school_id=${schoolId}`,
    sql`DELETE FROM imy_parent_access WHERE school_id=${schoolId}`,
    sql`DELETE FROM imy_parent_comments WHERE school_id=${schoolId}`,
    sql`DELETE FROM imy_parent_issues WHERE school_id=${schoolId}`,
    sql`DELETE FROM imy_teacher_reports WHERE school_id=${schoolId}`,
    sql`DELETE FROM imy_academics WHERE school_id=${schoolId}`,
    sql`DELETE FROM imy_finance_payments WHERE school_id=${schoolId}`,
    sql`DELETE FROM imy_finance_charges WHERE school_id=${schoolId}`,
    sql`DELETE FROM imy_finance_categories WHERE school_id=${schoolId}`,
    sql`DELETE FROM imy_transport_tickets WHERE school_id=${schoolId}`,
    sql`DELETE FROM imy_transport_destinations WHERE school_id=${schoolId}`,
    sql`DELETE FROM imy_scans WHERE school_id=${schoolId}`,
    sql`DELETE FROM imy_sanctions WHERE school_id=${schoolId}`,
    sql`DELETE FROM imy_teacher_assignments WHERE school_id=${schoolId}`,
    sql`DELETE FROM imy_family_links WHERE school_id=${schoolId}`,
    sql`DELETE FROM imy_student_wallets WHERE school_id=${schoolId}`,
    sql`DELETE FROM imy_student_care WHERE school_id=${schoolId}`,
    sql`DELETE FROM imy_delivery WHERE school_id=${schoolId}`,
    sql`DELETE FROM imy_whatsapp_weekly_deliveries WHERE school_id=${schoolId}`,
    sql`DELETE FROM imy_sessions WHERE staff_id IN (SELECT id FROM imy_staff WHERE school_id=${schoolId})`,
    sql`DELETE FROM imy_audit WHERE staff_id IN (SELECT id FROM imy_staff WHERE school_id=${schoolId}) OR details->>'schoolId'=${schoolId}`,
    sql`DELETE FROM imy_security_events WHERE details->>'schoolId'=${schoolId} OR actor_id IN (SELECT id FROM imy_staff WHERE school_id=${schoolId})`,
    sql`DELETE FROM imy_staff WHERE school_id=${schoolId} AND role<>'Supervisor'`,
    sql`DELETE FROM imy_school WHERE school_id=${schoolId}`,
    sql`DELETE FROM imy_schools WHERE id=${schoolId} RETURNING id`
   ]);if(!result.at(-1).length)throw Error('School not found.');
  }
  await sql`INSERT INTO imy_audit(staff_id,action,details) VALUES (${u.id},'supervisor.school_deleted',${JSON.stringify({schoolId,name:school.name})}::jsonb)`;audit={schoolId};
 }else if(f.action==='setSchoolStatus'){
  if(!f.schoolId||typeof f.active!=='boolean')throw Error('Choose a school and valid status.');
  const results=await sql.transaction([sql`UPDATE imy_schools SET active=${f.active} WHERE id=${f.schoolId} RETURNING id`,sql`DELETE FROM imy_sessions WHERE NOT ${f.active} AND staff_id IN (SELECT id FROM imy_staff WHERE school_id=${f.schoolId})`,sql`INSERT INTO imy_audit(staff_id,action,details) VALUES (${u.id},${f.active?'supervisor.school_activated':'supervisor.school_suspended'},${JSON.stringify({schoolId:f.schoolId})}::jsonb)`]);if(!results[0].length)throw Error('School not found.');audit={schoolId:f.schoolId,active:f.active};
 }else if(f.action==='createAdmin'){
  if(!f.schoolId||!String(f.name||'').trim()||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(f.email||''))||String(f.password||'').length<12||String(f.password).length>128)throw Error('Enter school ID, name, valid email and password (12–128 characters).');
  const id=randomUUID();await sql.transaction([
   sql`INSERT INTO imy_staff(id,name,email,role,password,school_id,must_change_password,temporary_password_expires) SELECT ${id},${String(f.name).trim()},${String(f.email).trim().toLowerCase()},'Headmaster',${hash(f.password)},${f.schoolId},true,now()+interval '7 days' WHERE EXISTS(SELECT 1 FROM imy_schools WHERE id=${f.schoolId})`,
   sql`INSERT INTO imy_audit(staff_id,action,details) VALUES (${u.id},'supervisor.admin_created',${JSON.stringify({schoolId:f.schoolId,adminId:id})}::jsonb)`
  ]);audit={schoolId:f.schoolId,adminId:id};
 }else if(f.action==='setAdminStatus'){
  if(!f.schoolId||!f.adminId||typeof f.active!=='boolean')throw Error('Choose an administrator and account status.');
  const results=await sql.transaction([sql`UPDATE imy_staff SET active=${f.active} WHERE id=${f.adminId} AND school_id=${f.schoolId} AND role='Headmaster' AND (${f.active}=true OR (SELECT count(*) FROM imy_staff WHERE school_id=${f.schoolId} AND role='Headmaster' AND active=true)>1) RETURNING id`,sql`DELETE FROM imy_sessions WHERE NOT ${f.active} AND staff_id=${f.adminId}`,sql`INSERT INTO imy_audit(staff_id,action,details) SELECT ${u.id},${f.active?'supervisor.admin_activated':'supervisor.admin_suspended'},${JSON.stringify({schoolId:f.schoolId,adminId:f.adminId})}::jsonb WHERE EXISTS(SELECT 1 FROM imy_staff WHERE id=${f.adminId} AND school_id=${f.schoolId} AND active=${f.active})`]);
  if(!results[0].length)throw Error('Administrator not found, or each school must retain one active administrator.');audit={schoolId:f.schoolId,adminId:f.adminId,active:f.active};
 }else if(f.action==='resetAdminPassword'){
  if(!f.schoolId||!f.adminId||String(f.password||'').length<12||String(f.password).length>128)throw Error('Choose an administrator and a temporary password (12–128 characters).');
  const results=await sql.transaction([sql`UPDATE imy_staff SET password=${hash(f.password)},active=true,must_change_password=true,temporary_password_expires=now()+interval '7 days' WHERE id=${f.adminId} AND school_id=${f.schoolId} AND role='Headmaster' RETURNING id`,sql`DELETE FROM imy_sessions WHERE staff_id=${f.adminId}`,sql`INSERT INTO imy_audit(staff_id,action,details) SELECT ${u.id},'supervisor.admin_password_reset',${JSON.stringify({schoolId:f.schoolId,adminId:f.adminId})}::jsonb WHERE EXISTS(SELECT 1 FROM imy_staff WHERE id=${f.adminId} AND school_id=${f.schoolId} AND must_change_password=true)`]);if(!results[0].length)throw Error('Administrator not found for this school.');audit={schoolId:f.schoolId,adminId:f.adminId};
 }else throw Error('Unknown Supervisor action.');
 return Response.json({ok:true,...audit});
 }catch(e){if(e.code==='23505')return Response.json({error:'That school ID or email is already registered.'},{status:409});return jsonError(e)}}

export const GET=monitored('/api/supervisor','GET',getHandler);
export const POST=monitored('/api/supervisor','POST',postHandler);
