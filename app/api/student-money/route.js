import {monitored} from '../../../lib/http-monitor.mjs';
import {readJson} from '../../../lib/request-validation.mjs';
import {randomUUID} from 'node:crypto';
import {db} from '../../../lib/db.mjs';
import {user,originCheck,jsonError} from '../../../lib/auth.mjs';
import {isDiscipline,requireRole} from '../../../lib/access.mjs';
import {createWallet,changeWallet,walletBalance} from '../../../lib/student-money.mjs';
async function getHandler(){try{
 const u=await user();requireRole(isDiscipline(u));const sql=db(),[{data}]=await sql`SELECT data FROM imy_school WHERE school_id=${u.schoolId}`;
 const [wallets,staff]=await Promise.all([sql`SELECT id,revision,data FROM imy_student_wallets WHERE school_id=${u.schoolId} ORDER BY data->>'createdAt' DESC`,sql`SELECT id,name,role,active FROM imy_staff WHERE school_id=${u.schoolId} AND active=true AND role IN ('Headmaster','Head of discipline','Patron','Matron') ORDER BY name`]);
 return Response.json({school:data.school,students:data.students.map(({code,name,className,photoUrl})=>({code,name,className,photoUrl})),staff,wallets:wallets.map(r=>({...r.data,revision:r.revision,balance:walletBalance(r.data)}))},{headers:{'Cache-Control':'no-store'}});
 }catch(e){return jsonError(e,e.status||400)}}
async function postHandler(req){try{
 originCheck(req);const u=await user();requireRole(isDiscipline(u));const f=await readJson(req,10000),sql=db();let wallet;
 if(f.action==='create'){
  const [{data}]=await sql`SELECT data FROM imy_school WHERE school_id=${u.schoolId}`,[custodian]=await sql`SELECT id,name,role,active FROM imy_staff WHERE id=${f.custodianId||u.id} AND school_id=${u.schoolId}`;
  wallet=createWallet(f,u,data.students.find(s=>s.code===f.code),custodian,randomUUID(),randomUUID());
  await sql.transaction([sql`INSERT INTO imy_student_wallets(id,school_id,student_code,custodian_id,data) VALUES (${wallet.id},${u.schoolId},${wallet.code},${wallet.custodianId},${JSON.stringify(wallet)}::jsonb)`,sql`INSERT INTO imy_audit(staff_id,action,details) VALUES (${u.id},'money.opened',${JSON.stringify({id:wallet.id,code:wallet.code,custodian:wallet.custodianId})}::jsonb)`]);
 }else{
  const [old]=await sql`SELECT data,revision FROM imy_student_wallets WHERE id=${f.id} AND school_id=${u.schoolId}`;if(!old)throw Error('Student money account not found.');
  if(f.revision!==old.revision)return Response.json({error:'Balance changed. Refresh before submitting again.'},{status:409});
  wallet=changeWallet(old.data,f,u,randomUUID());
  const [changed]=await sql.transaction([sql`WITH changed AS (UPDATE imy_student_wallets SET data=${JSON.stringify(wallet)}::jsonb,revision=revision+1 WHERE id=${f.id} AND school_id=${u.schoolId} AND revision=${f.revision} RETURNING id) INSERT INTO imy_audit(staff_id,action,details) SELECT ${u.id},'money.updated',${JSON.stringify({id:wallet.id,action:f.action,requestId:f.requestId})}::jsonb FROM changed RETURNING id`]);
  if(!changed.length)return Response.json({error:'Balance changed. Refresh before submitting again.'},{status:409});
 }
 return Response.json({ok:true,id:wallet.id});
 }catch(e){if(e.code==='23505')return Response.json({error:'This staff member already holds an account for this student. Open it to add a deposit.'},{status:409});return jsonError(e,e.status||400)}}

export const GET=monitored('/api/student-money','GET',getHandler);
export const POST=monitored('/api/student-money','POST',postHandler);
