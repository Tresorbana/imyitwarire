import {monitored} from '../../../lib/http-monitor.mjs';
import {readJson} from '../../../lib/request-validation.mjs';
import {randomUUID,randomBytes} from 'node:crypto';
import {db} from '../../../lib/db.mjs';
import {user,hash,originCheck,jsonError} from '../../../lib/auth.mjs';
import {isDiscipline,requireRole} from '../../../lib/access.mjs';
import {issueFields,credentialMessage,parentAccessActive} from '../../../lib/parent-issues.mjs';
import {expireParentAccess} from '../../../lib/parent-issues-db.mjs';
async function deliver(req,f,credentials,sql,accessId,schoolId){
 if(f.delivery==='manual')return {status:'manual'};
 const sid=process.env.TWILIO_ACCOUNT_SID,token=process.env.TWILIO_AUTH_TOKEN,from=process.env.TWILIO_SMS_FROM;
 let status='failed',error='';
 try{
  if(!sid||!token||!from)throw Error('SMS sender is not configured. Copy these credentials and deliver them privately.');
  const message=credentialMessage({...credentials,url:process.env.APP_URL||new URL(req.url).origin});
  const response=await fetch('https://api.twilio.com/2010-04-01/Accounts/'+sid+'/Messages.json',{method:'POST',headers:{Authorization:'Basic '+Buffer.from(sid+':'+token).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({To:f.phone,From:from,Body:message}),signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error('SMS submission failed. Copy the credentials for private delivery or issue a replacement.');status='submitted';
 }catch(e){error=e.message==='SMS sender is not configured. Copy these credentials and deliver them privately.'?e.message:'SMS submission could not be confirmed. Check the provider before issuing replacement credentials.';}
 await sql`UPDATE imy_parent_access SET delivery_status=${status},delivery_error=${error||null} WHERE id=${accessId} AND school_id=${schoolId}`;
 return {status,error};
}
async function getHandler(){try{
 const u=await user();requireRole(isDiscipline(u));const sql=db();await expireParentAccess(sql);
 const [{data}]=await sql`SELECT data FROM imy_school WHERE school_id=${u.schoolId}`;
 const [issues,access,comments]=await Promise.all([
  sql`SELECT i.*,u.name AS created_by_name FROM imy_parent_issues i JOIN imy_staff u ON u.id=i.created_by WHERE i.school_id=${u.schoolId} ORDER BY i.created_at DESC`,
  sql`SELECT a.id,a.issue_id,a.expires_at,a.revoked_at,a.phone,a.delivery_status,a.delivery_error,u.name,u.email AS login FROM imy_parent_access a JOIN imy_staff u ON u.id=a.staff_id WHERE a.school_id=${u.schoolId} ORDER BY a.created_at DESC`,
  sql`SELECT c.id,c.issue_id,c.body,c.reply,c.created_at,c.reviewed_by IS NOT NULL AS reviewed,u.name AS author FROM imy_parent_comments c JOIN imy_staff u ON u.id=c.parent_id WHERE c.school_id=${u.schoolId} AND c.issue_id IS NOT NULL ORDER BY c.created_at DESC`
 ]);
 return Response.json({issues,access:access.map(a=>({...a,active:parentAccessActive({issueStatus:issues.find(i=>i.id===a.issue_id)?.status,expiresAt:a.expires_at,revokedAt:a.revoked_at})})),comments,students:data.students.map(({code,name,className,phone})=>({code,name,className,phone})),incidents:data.incidents.map(({id,members,category,date})=>({id,members,category,date})),smsConfigured:!!(process.env.TWILIO_ACCOUNT_SID&&process.env.TWILIO_AUTH_TOKEN&&process.env.TWILIO_SMS_FROM)},{headers:{'Cache-Control':'no-store'}});
 }catch(e){return jsonError(e,e.status||400)}}
async function postHandler(req){try{
 originCheck(req);const u=await user();requireRole(isDiscipline(u));const f=await readJson(req,12000),sql=db();
 if(f.action==='resolve'){
  if(typeof f.resolution!=='string'||!f.resolution.trim()||f.resolution.length>1000)throw Error('Add a resolution note of up to 1,000 characters.');
  const [changed]=await sql.transaction([
   sql`WITH closed AS (UPDATE imy_parent_issues SET status='resolved',resolution=${f.resolution.trim()},resolved_by=${u.id},resolved_at=now() WHERE id=${f.id} AND school_id=${u.schoolId} AND status='open' RETURNING id), revoked AS (UPDATE imy_parent_access SET revoked_at=now() WHERE school_id=${u.schoolId} AND issue_id IN (SELECT id FROM closed) RETURNING staff_id), disabled AS (UPDATE imy_staff SET active=false,password='revoked',must_change_password=false,temporary_password_expires=NULL WHERE school_id=${u.schoolId} AND id IN (SELECT staff_id FROM revoked) RETURNING id), sessions AS (DELETE FROM imy_sessions WHERE staff_id IN (SELECT id FROM disabled)) INSERT INTO imy_audit(staff_id,action,details) SELECT ${u.id},'parent-issue.resolved',${JSON.stringify({id:f.id})}::jsonb FROM closed RETURNING id`
  ]);if(!changed.length)throw Error('Issue was already resolved or no longer exists.');return Response.json({ok:true,id:f.id});
 }
 if(!['create','reissue'].includes(f.action))throw Error('Unknown parent follow-up operation.');
 const [{data}]=await sql`SELECT data FROM imy_school WHERE school_id=${u.schoolId}`;let issue,access,fields;
 if(f.action==='create'){
  fields=issueFields(f,data);issue={id:randomUUID(),...fields};
 }else{
  const [old]=await sql`SELECT a.*,i.student_code,i.incident_id,i.title,i.message,i.kind,i.status,u.name AS recipient_name FROM imy_parent_access a JOIN imy_parent_issues i ON i.id=a.issue_id JOIN imy_staff u ON u.id=a.staff_id WHERE a.id=${f.accessId} AND a.school_id=${u.schoolId} AND i.school_id=${u.schoolId}`;
  if(!old||old.status!=='open')throw Error('Only an unresolved issue can receive replacement credentials.');
  fields=issueFields({...f,code:old.student_code,incidentId:old.incident_id,title:old.title,message:old.message,kind:old.kind,recipientName:f.recipientName??old.recipient_name,phone:f.phone??old.phone},data);issue={id:old.issue_id,...fields};access=old;
 }
 const staffId=access?.staff_id||randomUUID(),accessId=access?.id||randomUUID(),login=access?null:'family-'+randomBytes(6).toString('hex')+'@temporary.invalid',password=randomBytes(18).toString('base64url'),expiresAt=new Date(Date.now()+fields.hours*3600000).toISOString();
 if(f.action==='create')await sql.transaction([
  sql`INSERT INTO imy_parent_issues(id,school_id,student_code,incident_id,title,message,kind,created_by) VALUES (${issue.id},${u.schoolId},${fields.code},${fields.incidentId},${fields.title},${fields.message},${fields.kind},${u.id})`,
  sql`INSERT INTO imy_staff(id,name,email,role,password,school_id) VALUES (${staffId},${fields.recipientName},${login},'Parent',${hash(password)},${u.schoolId})`,
  sql`INSERT INTO imy_family_links(staff_id,school_id,student_code) VALUES (${staffId},${u.schoolId},${fields.code})`,
  sql`INSERT INTO imy_parent_access(id,school_id,issue_id,staff_id,phone,expires_at) VALUES (${accessId},${u.schoolId},${issue.id},${staffId},${fields.phone},${expiresAt})`,
  sql`INSERT INTO imy_audit(staff_id,action,details) VALUES (${u.id},'parent-issue.created',${JSON.stringify({id:issue.id,accessId,code:fields.code,expiresAt})}::jsonb)`
 ]);
 else{
  const [changed]=await sql.transaction([
   sql`WITH current_issue AS (SELECT id FROM imy_parent_issues WHERE id=${issue.id} AND school_id=${u.schoolId} AND status='open' FOR UPDATE), renewed AS (UPDATE imy_parent_access SET expires_at=${expiresAt},phone=${fields.phone},revoked_at=NULL,delivery_status='manual',delivery_error=NULL WHERE id=${accessId} AND school_id=${u.schoolId} AND issue_id IN (SELECT id FROM current_issue) RETURNING staff_id), changed AS (UPDATE imy_staff SET name=${fields.recipientName},password=${hash(password)},active=true,must_change_password=false,temporary_password_expires=NULL WHERE school_id=${u.schoolId} AND id IN (SELECT staff_id FROM renewed) RETURNING id), sessions AS (DELETE FROM imy_sessions WHERE staff_id IN (SELECT id FROM changed)) INSERT INTO imy_audit(staff_id,action,details) SELECT ${u.id},'parent-access.reissued',${JSON.stringify({id:issue.id,accessId,expiresAt})}::jsonb FROM changed RETURNING id`
  ]);if(!changed.length)throw Error('Issue changed or was resolved. Credentials were not renewed.');
 }
 const [account]=await sql`SELECT email FROM imy_staff WHERE id=${staffId}`;
 const credentials={school:data.school.name,student:data.students.find(s=>s.code===fields.code).name,login:account.email,password,expiresAt};
 const delivery=await deliver(req,fields,credentials,sql,accessId,u.schoolId);
 return Response.json({ok:true,id:issue.id,credentials,delivery},{headers:{'Cache-Control':'no-store'}});
 }catch(e){return jsonError(e,e.status||400)}}

export const GET=monitored('/api/parent-issues','GET',getHandler);
export const POST=monitored('/api/parent-issues','POST',postHandler);
