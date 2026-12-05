import {monitored} from '../../../lib/http-monitor.mjs';
import {readJson} from '../../../lib/request-validation.mjs';
import {db} from '../../../lib/db.mjs';
import {user,verify,hash,originCheck,jsonError} from '../../../lib/auth.mjs';
import {profileFields} from '../../../lib/profile.mjs';
async function patchHandler(req){try{
 originCheck(req);const u=await user(true);if(!u)return Response.json({error:'Sign in required.'},{status:401});
 const f=profileFields(await readJson(req)),sql=db();if(u.parentAccess&&f.email!==u.email)throw Error('The temporary login identifier cannot be changed. You can edit your name and password.');
 const [stored]=await sql`SELECT password FROM imy_staff WHERE id=${u.id} AND active=true`;
 if(!stored||!verify(f.currentPassword,stored.password))return Response.json({error:'Check your current password.'},{status:403});
 if(u.mustChangePassword&&(!f.password||verify(f.password,stored.password)))throw Error('Choose a new password different from your temporary password.');
 const digest=f.password?hash(f.password):stored.password;
 const [changed]=await sql.transaction([
  sql`UPDATE imy_staff SET name=${f.name},email=${f.email},password=${digest},must_change_password=false,temporary_password_expires=NULL WHERE id=${u.id} AND active=true AND password=${stored.password} RETURNING id,name,email,role,deduction_limit AS "deductionLimit"`,
  sql`DELETE FROM imy_sessions WHERE staff_id=${u.id}`,
  sql`INSERT INTO imy_audit(staff_id,action,details) VALUES (${u.id},'account.self_updated',${JSON.stringify({email:f.email,passwordChanged:!!f.password})}::jsonb)`
 ]);
 if(!changed.length)throw Error('Account changed. Sign in and try again.');
 return Response.json({ok:true,signInRequired:true});
 }catch(e){if(e.code==='23505')return Response.json({error:'This email address is already in use.'},{status:409});return jsonError(e)}}

export const PATCH=monitored('/api/profile','PATCH',patchHandler);
