import {monitored} from '../../../lib/http-monitor.mjs';
import {db} from '../../../lib/db.mjs';
import {user,jsonError} from '../../../lib/auth.mjs';
async function getHandler(req){try{
 const u=await user();if(u?.role!=='Supervisor')return Response.json({error:'Supervisor access required.'},{status:403});
 const sql=db(),url=new URL(req.url),cursor=url.searchParams.get('before');if(cursor&&!/^\d{1,18}$/.test(cursor))throw Error('Invalid log cursor.');
 const [summary]=await sql`SELECT count(*)::int AS requests,count(*) FILTER(WHERE status>=500)::int AS errors,count(*) FILTER(WHERE status IN (401,403,429))::int AS security_signals,round(avg(duration_ms),2) AS average_ms,round(percentile_cont(0.95) WITHIN GROUP(ORDER BY duration_ms)::numeric,2) AS p95_ms FROM imy_security_events WHERE created_at>now()-interval '24 hours'`;
 const [school]=await sql`SELECT data,revision FROM imy_school WHERE id=1`;
 const [roles,events,audit,traffic,custody,care,unassigned]=await Promise.all([
  sql`SELECT role,active,count(*)::int AS count FROM imy_staff GROUP BY role,active ORDER BY role`,
  cursor?sql`SELECT id,request_id,actor_role,category,severity,route,method,status,duration_ms,created_at,details FROM imy_security_events WHERE id<${cursor}::bigint ORDER BY id DESC LIMIT 200`:sql`SELECT id,request_id,actor_role,category,severity,route,method,status,duration_ms,created_at,details FROM imy_security_events ORDER BY id DESC LIMIT 200`,
  sql`SELECT a.id,a.action,a.details,a.created_at,COALESCE(u.name,'System') AS actor,COALESCE(u.role,'System') AS role FROM imy_audit a LEFT JOIN imy_staff u ON u.id=a.staff_id ORDER BY a.id DESC LIMIT 200`,
  sql`SELECT route,count(*)::int AS requests,count(*) FILTER(WHERE status>=500)::int AS errors,round(avg(duration_ms),2) AS average_ms FROM imy_security_events WHERE created_at>now()-interval '24 hours' GROUP BY route ORDER BY requests DESC`,
  sql`SELECT data FROM imy_student_wallets`,
  sql`SELECT count(*) FILTER(WHERE data->>'kind'='home' AND data->>'status'='departed')::int AS away,count(*) FILTER(WHERE data->>'kind'='home' AND data->>'status'='departed' AND (data->>'expectedReturn')::timestamptz<now())::int AS overdue FROM imy_student_care`,
  sql`SELECT count(*)::int AS count FROM imy_staff u WHERE role='Teacher' AND active=true AND NOT EXISTS(SELECT 1 FROM imy_teacher_assignments a WHERE a.staff_id=u.id)`
 ]);
 const anomalies=[];if(summary.errors)anomalies.push({severity:'error',message:summary.errors+' server errors in the past 24 hours. Review deployment logs using the request IDs.'});if(summary.security_signals)anomalies.push({severity:'warning',message:summary.security_signals+' rejected authentication/access/rate-limit requests. These are signals to review, not proof of a breach.'});if(Number(summary.p95_ms)>2000)anomalies.push({severity:'warning',message:'95th-percentile API response time exceeds two seconds.'});if(unassigned[0]?.count)anomalies.push({severity:'warning',message:unassigned[0].count+' active teachers have no subject/class assignments.'});
 for(const w of custody){const balance=w.data.entries.reduce((n,e)=>n+e.delta,0);if(!Number.isSafeInteger(balance)||balance<0)anomalies.push({severity:'error',message:'A student money ledger needs reconciliation. Account reference: '+w.data.id});}
 const [expired]=await sql`SELECT count(*)::int AS count FROM imy_parent_access a JOIN imy_staff u ON u.id=a.staff_id JOIN imy_parent_issues i ON i.id=a.issue_id WHERE u.active=true AND (a.expires_at<=now() OR a.revoked_at IS NOT NULL OR i.status<>'open')`;
 if(expired.count)anomalies.push({severity:'info',message:expired.count+' expired parent accounts await credential cleanup. API access is already blocked.'});
 return Response.json({school:{name:school.data.school.name,revision:school.revision,students:school.data.students.length,classes:school.data.classes.length,incidents:school.data.incidents.length},summary,roles,events,audit,traffic,care:care[0],anomalies,configured:{database:!!process.env.DATABASE_URL,sms:!!(process.env.TWILIO_ACCOUNT_SID&&process.env.TWILIO_AUTH_TOKEN&&process.env.TWILIO_SMS_FROM),whatsapp:!!(process.env.TWILIO_ACCOUNT_SID&&process.env.TWILIO_AUTH_TOKEN&&process.env.TWILIO_WHATSAPP_FROM),photos:!!(process.env.CLOUDINARY_CLOUD_NAME&&process.env.CLOUDINARY_API_KEY&&process.env.CLOUDINARY_API_SECRET)},nextCursor:events.length===200?String(events.at(-1).id):null,generatedAt:new Date().toISOString()});
 }catch(e){return jsonError(e)}}
export const GET=monitored('/api/supervisor','GET',getHandler);
