import {randomUUID} from 'node:crypto';
import {db} from '../../../lib/db.mjs';
import {user,originCheck,jsonError} from '../../../lib/auth.mjs';
import {requireRole} from '../../../lib/access.mjs';
import {canCare,createCare,transitionCare,careReminder} from '../../../lib/student-care.mjs';
export async function GET(){try{
 const u=await user();requireRole(canCare(u));const sql=db(),[{data}]=await sql`SELECT data FROM imy_school WHERE id=1`;
 const records=await sql`SELECT data,revision FROM imy_student_care ORDER BY data->>'createdAt' DESC`;
 return Response.json({school:data.school,active:data.active,terms:data.terms.map(({id,name,year,max,roster})=>({id,name,year,max,archived:!!roster})),students:data.students.map(({code,name,className,photoUrl})=>({code,name,className,photoUrl})),records:records.map(r=>({...r.data,revision:r.revision,reminder:careReminder(r.data)}))},{headers:{'Cache-Control':'no-store'}});
 }catch(e){return jsonError(e,e.status||400)}}
export async function POST(req){try{
 originCheck(req);const u=await user();requireRole(canCare(u));const raw=await req.text();if(raw.length>12000)throw Error('Request too large.');const f=JSON.parse(raw),sql=db();let r;
 if(f.action==='create'){
  const [{data}]=await sql`SELECT data FROM imy_school WHERE id=1`;r=createCare(f,u,data,randomUUID());
  await sql.transaction([sql`INSERT INTO imy_student_care(id,data) VALUES (${r.id},${JSON.stringify(r)}::jsonb)`,sql`INSERT INTO imy_audit(staff_id,action,details) VALUES (${u.id},'care.created',${JSON.stringify({id:r.id,kind:r.kind,code:r.code})}::jsonb)`]);
 }else{
  const [old]=await sql`SELECT data,revision FROM imy_student_care WHERE id=${f.id}`;if(!old)throw Error('Record not found.');
  if(old.revision!==f.revision)return Response.json({error:'Record changed. Refresh before continuing.'},{status:409});r=transitionCare(old.data,f,u);
  const [changed]=await sql.transaction([sql`WITH changed AS (UPDATE imy_student_care SET data=${JSON.stringify(r)}::jsonb,revision=revision+1 WHERE id=${f.id} AND revision=${f.revision} RETURNING id) INSERT INTO imy_audit(staff_id,action,details) SELECT ${u.id},'care.updated',${JSON.stringify({id:r.id,action:f.action,status:r.status})}::jsonb FROM changed RETURNING id`]);
  if(!changed.length)return Response.json({error:'Record changed. Refresh before continuing.'},{status:409});
 }
 return Response.json({ok:true,id:r.id});
 }catch(e){return jsonError(e,e.status||400)}}
