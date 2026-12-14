import {monitored} from '../../../lib/http-monitor.mjs';
import {readJson} from '../../../lib/request-validation.mjs';
import {db} from '../../../lib/db.mjs';
import {user,originCheck,jsonError} from '../../../lib/auth.mjs';
import {isDiscipline} from '../../../lib/access.mjs';
import {sendWhatsAppTemplate} from '../../../lib/whatsapp.mjs';
async function getHandler(){try{const u=await user();if(!u)return Response.json({error:'Sign in required.'},{status:401});if(!isDiscipline(u))return Response.json({error:'Discipline staff only.'},{status:403});const sql=db();const rows=await sql`SELECT id,status,provider_id,error FROM imy_delivery WHERE school_id=${u.schoolId}`;return Response.json({configured:!!(process.env.WHATSAPP_ACCESS_TOKEN&&process.env.WHATSAPP_PHONE_NUMBER_ID&&process.env.WHATSAPP_NOTICE_TEMPLATE),deliveries:rows})}catch(e){return jsonError(e)}}
async function postHandler(req){try{
 if(!isDiscipline(await user()))return Response.json({error:'Discipline staff only.'},{status:403});
 originCheck(req);const u=await user();if(!u)return Response.json({error:'Sign in required.'},{status:401});const {id}=await readJson(req);const sql=db();const [row]=await sql`SELECT data FROM imy_school WHERE school_id=${u.schoolId}`;const n=row.data.notices.find(n=>n.id===id);if(!n)throw Error('Notice not found.');
 if(n.channel!=='WhatsApp')throw Error('Only WhatsApp delivery is supported.');
 const lock=await sql`INSERT INTO imy_delivery(id,school_id,status) VALUES (${id},${u.schoolId},'sending') ON CONFLICT(id) DO UPDATE SET status='sending',error=NULL WHERE imy_delivery.status='failed' AND imy_delivery.school_id=${u.schoolId} RETURNING id`;
 if(!lock.length)throw Error('This notice has already been submitted or is awaiting provider verification.');
 try{
  const result=await sendWhatsAppTemplate({to:n.phone,template:process.env.WHATSAPP_NOTICE_TEMPLATE,language:process.env.WHATSAPP_TEMPLATE_LANGUAGE||'en',parameters:[n.name,n.className,n.message]});
  await sql`UPDATE imy_delivery SET status='submitted',provider_id=${result.providerId},updated_at=now() WHERE id=${id} AND school_id=${u.schoolId}`;
  await sql`INSERT INTO imy_audit(staff_id,action,details) VALUES (${u.id},'notice.submitted',${JSON.stringify({id,providerId:result.providerId})}::jsonb)`;
  return Response.json({ok:true,status:'submitted'});
 }catch(e){throw Error('Message submission needs review: '+e.message)}
 }catch(e){return jsonError(e)}}

export const GET=monitored('/api/notices','GET',getHandler);
export const POST=monitored('/api/notices','POST',postHandler);
