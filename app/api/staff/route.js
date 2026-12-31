import {monitored} from '../../../lib/http-monitor.mjs';
import {readJson} from '../../../lib/request-validation.mjs';
import {randomUUID} from 'node:crypto';
import {db} from '../../../lib/db.mjs';
import {user,hash,isManager,originCheck,jsonError} from '../../../lib/auth.mjs';
import {visibleStaff,staffPerformance} from '../../../lib/staff.mjs';
import {accountFields} from '../../../lib/account-fields.mjs';
async function getHandler(req){try{const u=await user();if(!u||!isManager(u))return Response.json({error:'Management role required.'},{status:403});const sql=db(),f=Object.fromEntries(new URL(req.url).searchParams);const staff=visibleStaff(u,await sql`SELECT u.id,u.name,u.email,u.role,u.active,u.deduction_limit AS "deductionLimit",ARRAY(SELECT student_code FROM imy_family_links l WHERE l.staff_id=u.id AND l.school_id=${u.schoolId}) AS "studentCodes",COALESCE((SELECT json_agg(json_build_object('className',a.class_name,'subject',a.subject)) FROM imy_teacher_assignments a WHERE a.staff_id=u.id AND a.school_id=${u.schoolId}),'[]'::json) AS assignments FROM imy_staff u WHERE u.school_id=${u.schoolId} AND u.role<>'Supervisor' AND NOT EXISTS(SELECT 1 FROM imy_parent_access pa WHERE pa.staff_id=u.id AND pa.school_id=${u.schoolId}) ORDER BY u.role,u.name`);const [{data}]=await sql`SELECT data FROM imy_school WHERE school_id=${u.schoolId}`;const t=data.terms.find(t=>t.id===(f.termId||data.active));if(!t)throw Error('Term not found.');return Response.json(staffPerformance(data,t,staff,f),{headers:{'Cache-Control':'no-store'}})}catch(e){return jsonError(e)}}
async function postHandler(req){try{
 originCheck(req);const u=await user();if(!u||!isManager(u))return Response.json({error:'Management role required.'},{status:403});
 const f=await readJson(req);if(f.role==='Parent')throw Error('Issue parent credentials from Parent follow-up so that access expires with the issue.');if(!f.name?.trim()||!/^\S+@\S+\.\S+$/.test(f.email)||f.password?.length<12||f.password?.length>128)throw Error('Enter a name, email and password of 12–128 characters.');
 if(u.role!=='Headmaster'&&!['Patron','Matron'].includes(f.role))throw Error('Only the Headmaster can appoint other account roles.');
 const sql=db(),id=randomUUID(),[{data}]=await sql`SELECT data FROM imy_school WHERE school_id=${u.schoolId}`,fields=accountFields(f,data);
 await sql.transaction([sql`INSERT INTO imy_staff(id,name,email,role,password,school_id,deduction_limit,must_change_password,temporary_password_expires) VALUES (${id},${f.name.trim()},${f.email.toLowerCase().trim()},${f.role},${hash(f.password)},${u.schoolId},${fields.deductionLimit},${f.role==='Parent'},${f.role==='Parent'?new Date(Date.now()+7*86400000).toISOString():null})`,...fields.assignments.map(a=>sql`INSERT INTO imy_teacher_assignments(staff_id,school_id,class_name,subject) VALUES (${id},${u.schoolId},${a.className},${a.subject})`),...fields.studentCodes.map(code=>sql`INSERT INTO imy_family_links(staff_id,school_id,student_code) VALUES (${id},${u.schoolId},${code})`)]);return Response.json({ok:true});
 }catch(e){return jsonError(new Error(e.message.includes('unique')?'That email is already registered.':e.message))}}

export const GET=monitored('/api/staff','GET',getHandler);
export const POST=monitored('/api/staff','POST',postHandler);
