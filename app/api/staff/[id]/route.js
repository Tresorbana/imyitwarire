import {monitored} from '../../../../lib/http-monitor.mjs';
import {readJson} from '../../../../lib/request-validation.mjs';
import {db} from '../../../../lib/db.mjs';
import {user,hash,isManager,originCheck,jsonError} from '../../../../lib/auth.mjs';
import {accountFields} from '../../../../lib/account-fields.mjs';
async function patchHandler(req,{params}){try{
 originCheck(req);const u=await user();if(!u||!isManager(u))return Response.json({error:'Management role required.'},{status:403});
 const {id}=await params,f=await readJson(req),sql=db();const [target]=await sql`SELECT * FROM imy_staff WHERE id=${id} AND school_id=${u.schoolId} AND role<>'Supervisor'`;if(!target)throw Error('Staff account not found.');const scoped=await sql`SELECT id FROM imy_parent_access WHERE staff_id=${id} AND school_id=${u.schoolId}`;if(scoped.length)throw Error('Manage temporary parent credentials from Parent follow-up.');if(f.role==='Parent'&&target.role!=='Parent')throw Error('Issue parent credentials from Parent follow-up.');
 if(u.role!=='Headmaster'&&(!['Patron','Matron'].includes(target.role)||!['Patron','Matron'].includes(f.role)))throw Error('Only the Headmaster can edit school management.');
 const [{data}]=await sql`SELECT data FROM imy_school WHERE school_id=${u.schoolId}`,fields=accountFields(f,data);
 const email=f.email===undefined?target.email:String(f.email).trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>200)throw Error('Enter a valid account email.');
 if(typeof f.name!=='string'||!f.name.trim()||f.name.length>120||typeof f.active!=='boolean')throw Error('Enter a staff name and account status.');
 if(target.id===u.id&&(f.active===false||f.role!==u.role))throw Error('Your current account must stay active with its current role.');
 if(target.role==='Headmaster'&&(f.role!=='Headmaster'||!f.active))throw Error('Keep existing Headmaster accounts active.');
 if(f.password&&(typeof f.password!=='string'||f.password.length<12||f.password.length>128))throw Error('Password must contain 12–128 characters.');
 await sql.transaction([
 sql`UPDATE imy_staff SET name=${f.name.trim()},email=${email},role=${f.role},active=${f.active},password=${f.password?hash(f.password):target.password},deduction_limit=${fields.deductionLimit},must_change_password=${f.role==='Parent'&&(!!f.password||target.must_change_password)},temporary_password_expires=${f.role==='Parent'?(f.password?new Date(Date.now()+7*86400000).toISOString():target.temporary_password_expires):null} WHERE id=${id}`,
 sql`DELETE FROM imy_teacher_assignments WHERE staff_id=${id} AND school_id=${u.schoolId}`,
 ...fields.assignments.map(a=>sql`INSERT INTO imy_teacher_assignments(staff_id,school_id,class_name,subject) VALUES (${id},${u.schoolId},${a.className},${a.subject})`),
 sql`DELETE FROM imy_family_links WHERE staff_id=${id} AND school_id=${u.schoolId}`,
 ...fields.studentCodes.map(code=>sql`INSERT INTO imy_family_links(staff_id,school_id,student_code) VALUES (${id},${u.schoolId},${code})`),
 sql`DELETE FROM imy_sessions WHERE staff_id=${id}`,
 sql`INSERT INTO imy_audit(staff_id,action,details) VALUES (${u.id},'staff.updated',${JSON.stringify({id,role:f.role,active:f.active,passwordReset:!!f.password})}::jsonb)`
 ]);return Response.json({ok:true});
 }catch(e){if(e.code==='23505')return Response.json({error:'This email address is already in use.'},{status:409});return jsonError(e)}}

export const PATCH=monitored('/api/staff/[id]','PATCH',patchHandler);
