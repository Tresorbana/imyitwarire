import {monitored} from '../../../lib/http-monitor.mjs';
import {readJson} from '../../../lib/request-validation.mjs';
import {db} from '../../../lib/db.mjs';
import {user,originCheck,jsonError} from '../../../lib/auth.mjs';
import {isDiscipline} from '../../../lib/access.mjs';
async function getHandler(){try{const u=await user();if(!u)return Response.json({error:'Sign in required.'},{status:401});if(!isDiscipline(u))return Response.json({error:'Discipline staff only.'},{status:403});const sql=db();const rows=await sql`SELECT id,status,provider_id,error FROM imy_delivery WHERE school_id=${u.schoolId}`;return Response.json({configured:!!(process.env.TWILIO_ACCOUNT_SID&&process.env.TWILIO_AUTH_TOKEN),deliveries:rows})}catch(e){return jsonError(e)}}
async function postHandler(req){try{
 if(!isDiscipline(await user()))return Response.json({error:'Discipline staff only.'},{status:403});
 originCheck(req);const u=await user();if(!u)return Response.json({error:'Sign in required.'},{status:401});const {id}=await readJson(req);const sql=db();const [row]=await sql`SELECT data FROM imy_school WHERE school_id=${u.schoolId}`;const n=row.data.notices.find(n=>n.id===id);if(!n)throw Error('Notice not found.');
 const sid=process.env.TWILIO_ACCOUNT_SID,token=process.env.TWILIO_AUTH_TOKEN,from=n.channel==='SMS'?process.env.TWILIO_SMS_FROM:process.env.TWILIO_WHATSAPP_FROM;
 if(!sid||!token||!from)throw Error('Configure the Twilio account, token and channel sender on the server before sending.');
 const lock=await sql`INSERT INTO imy_delivery(id,school_id,status) VALUES (${id},${u.schoolId},'sending') ON CONFLICT(id) DO UPDATE SET status='sending',error=NULL WHERE imy_delivery.status='failed' AND imy_delivery.school_id=${u.schoolId} RETURNING id`;
 if(!lock.length)throw Error('This notice has already been submitted or is awaiting provider verification.');
 try{
  const to=n.channel==='SMS'?n.phone:'whatsapp:'+n.phone;
  const response=await fetch('https://api.twilio.com/2010-04-01/Accounts/'+sid+'/Messages.json',{method:'POST',headers:{Authorization:'Basic '+Buffer.from(sid+':'+token).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({To:to,From:from,Body:n.message}),signal:AbortSignal.timeout(20000)});
  const result=await response.json();if(!response.ok){await sql`UPDATE imy_delivery SET status='failed',error=${String(result.message||'Provider rejected message').slice(0,300)} WHERE id=${id} AND school_id=${u.schoolId}`;throw Error(result.message||'Provider rejected message.');}
  await sql`UPDATE imy_delivery SET status='submitted',provider_id=${result.sid},updated_at=now() WHERE id=${id} AND school_id=${u.schoolId}`;
  await sql`INSERT INTO imy_audit(staff_id,action,details) VALUES (${u.id},'notice.submitted',${JSON.stringify({id,providerId:result.sid})}::jsonb)`;
  return Response.json({ok:true,status:'submitted'});
 }catch(e){throw Error('Message submission needs review: '+e.message)}
 }catch(e){return jsonError(e)}}

export const GET=monitored('/api/notices','GET',getHandler);
export const POST=monitored('/api/notices','POST',postHandler);
