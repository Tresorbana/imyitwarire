import {monitored} from '../../../lib/http-monitor.mjs';
import {readJson} from '../../../lib/request-validation.mjs';
import {randomUUID} from 'node:crypto';
import {db} from '../../../lib/db.mjs';
import {user,originCheck,jsonError} from '../../../lib/auth.mjs';
import {requireRole} from '../../../lib/access.mjs';
import {canCare,createCare,transitionCare,careReminder} from '../../../lib/student-care.mjs';
async function getHandler(){try{
 const u=await user();requireRole(canCare(u));const sql=db(),[{data}]=await sql`SELECT data FROM imy_school WHERE school_id=${u.schoolId}`;
 const records=await sql`SELECT data,revision FROM imy_student_care WHERE school_id=${u.schoolId} ORDER BY data->>'createdAt' DESC`;
 return Response.json({school:data.school,active:data.active,terms:data.terms.map(({id,name,year,max,roster})=>({id,name,year,max,archived:!!roster})),students:data.students.map(({code,name,className,photoUrl})=>({code,name,className,photoUrl})),records:records.map(r=>({...r.data,revision:r.revision,reminder:careReminder(r.data)}))},{headers:{'Cache-Control':'no-store'}});
 }catch(e){if(e.code==='23505')return Response.json({error:'This student already has an open home-leave request or an active nurse visit.'},{status:409});return jsonError(e,e.status||400)}}
async function postHandler(req){try{
 originCheck(req);const u=await user();requireRole(canCare(u));const f=await readJson(req,12000),sql=db();let r;
 if(f.action==='create'){
  const [{data}]=await sql`SELECT data FROM imy_school WHERE school_id=${u.schoolId}`;r=createCare(f,u,data,randomUUID());
  await sql.transaction([sql`INSERT INTO imy_student_care(id,school_id,data) VALUES (${r.id},${u.schoolId},${JSON.stringify(r)}::jsonb)`,sql`INSERT INTO imy_audit(staff_id,action,details) VALUES (${u.id},'care.created',${JSON.stringify({id:r.id,kind:r.kind,code:r.code})}::jsonb)`]);
 }else{
  const [old]=await sql`SELECT data,revision FROM imy_student_care WHERE id=${f.id} AND school_id=${u.schoolId}`;if(!old)throw Error('Record not found.');
  if(old.revision!==f.revision)return Response.json({error:'Record changed. Refresh before continuing.'},{status:409});r=transitionCare(old.data,f,u);
  const [changed]=await sql.transaction([sql`WITH changed AS (UPDATE imy_student_care SET data=${JSON.stringify(r)}::jsonb,revision=revision+1 WHERE id=${f.id} AND school_id=${u.schoolId} AND revision=${f.revision} RETURNING id) INSERT INTO imy_audit(staff_id,action,details) SELECT ${u.id},'care.updated',${JSON.stringify({id:r.id,action:f.action,status:r.status})}::jsonb FROM changed RETURNING id`]);
  if(!changed.length)return Response.json({error:'Record changed. Refresh before continuing.'},{status:409});
 }
 return Response.json({ok:true,id:r.id});
 }catch(e){if(e.code==='23505')return Response.json({error:'This student already has an open home-leave request or an active nurse visit.'},{status:409});return jsonError(e,e.status||400)}}

export const GET=monitored('/api/student-care','GET',getHandler);
export const POST=monitored('/api/student-care','POST',postHandler);
