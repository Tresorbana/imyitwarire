import {randomUUID} from 'node:crypto';
import {db} from '../../../lib/db.mjs';
import {user,hash,isManager,originCheck,jsonError} from '../../../lib/auth.mjs';
import {visibleStaff,staffPerformance} from '../../../lib/staff.mjs';
import {accountFields} from '../../../lib/account-fields.mjs';
export async function GET(req){try{const u=await user();if(!u||!isManager(u))return Response.json({error:'Management role required.'},{status:403});const sql=db(),f=Object.fromEntries(new URL(req.url).searchParams);const staff=visibleStaff(u,await sql`SELECT u.id,u.name,u.email,u.role,u.active,u.deduction_limit AS "deductionLimit",ARRAY(SELECT student_code FROM imy_family_links l WHERE l.staff_id=u.id) AS "studentCodes" FROM imy_staff u ORDER BY u.role,u.name`);const [{data}]=await sql`SELECT data FROM imy_school WHERE id=1`;const t=data.terms.find(t=>t.id===(f.termId||data.active));if(!t)throw Error('Term not found.');return Response.json(staffPerformance(data,t,staff,f),{headers:{'Cache-Control':'no-store'}})}catch(e){return jsonError(e)}}
export async function POST(req){try{
 originCheck(req);const u=await user();if(!u||!isManager(u))return Response.json({error:'Management role required.'},{status:403});
 const f=await req.json();if(!f.name?.trim()||!/^\S+@\S+\.\S+$/.test(f.email)||f.password?.length<12||f.password?.length>128)throw Error('Enter a name, email and password of 12–128 characters.');
 if(u.role!=='Headmaster'&&!['Patron','Matron'].includes(f.role))throw Error('Only the Headmaster can appoint other account roles.');
 const sql=db(),id=randomUUID(),[{data}]=await sql`SELECT data FROM imy_school WHERE id=1`,fields=accountFields(f,data);
 await sql.transaction([sql`INSERT INTO imy_staff(id,name,email,role,password,deduction_limit,must_change_password,temporary_password_expires) VALUES (${id},${f.name.trim()},${f.email.toLowerCase().trim()},${f.role},${hash(f.password)},${fields.deductionLimit},${f.role==='Parent'},${f.role==='Parent'?new Date(Date.now()+7*86400000).toISOString():null})`,...fields.studentCodes.map(code=>sql`INSERT INTO imy_family_links(staff_id,student_code) VALUES (${id},${code})`)]);return Response.json({ok:true});
 }catch(e){return jsonError(new Error(e.message.includes('unique')?'That email is already registered.':e.message))}}
