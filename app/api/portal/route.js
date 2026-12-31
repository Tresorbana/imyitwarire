import {monitored} from '../../../lib/http-monitor.mjs';
import {readJson,validDate} from '../../../lib/request-validation.mjs';
import {scopedParentComment} from '../../../lib/parent-issues.mjs';
import {academicPerformance,authorizeAcademicRows,permitsAssessment} from '../../../lib/academics.mjs';
import {randomUUID} from 'node:crypto';
import {db} from '../../../lib/db.mjs';
import {user,isManager,originCheck,jsonError} from '../../../lib/auth.mjs';
import {isDiscipline,canScan,canAcademics,requireRole} from '../../../lib/access.mjs';
import {studentSummary,validateAcademicRows,defaultPolicy} from '../../../lib/student-summary.mjs';
import {validateChange} from '../../../lib/domain.mjs';
import {prepareTeacherDeduction} from '../../../lib/teacher-review.mjs';
import {prepareEnrollment} from '../../../lib/portal-school.mjs';
import {persistSchool} from '../../../lib/persist.mjs';
const clean=(v,max)=>typeof v==='string'&&v.trim()&&v.length<=max;
async function context(req){const u=await user();if(!u)throw Error('Sign in required.');const sql=db(),[school]=await sql`SELECT data,revision FROM imy_school WHERE school_id=${u.schoolId}`;return {u,sql,...school}}
async function linked(sql,u,code){if(u.role!=='Parent')return false;const rows=await sql`SELECT student_code FROM imy_family_links WHERE school_id=${u.schoolId} AND staff_id=${u.id} AND student_code=${code}`;return rows.length>0}
function publicIncident(c,data){const t=data.terms.find(t=>t.id===c.term);return {id:c.id,term:c.term,termName:t?t.year+' · '+t.name:'Unknown term',category:c.category,notes:c.notes,points:c.points,response:c.response,maximum:t?.max,date:c.date,signed:c.signed,scope:c.scope,officer:c.officer}}
async function getHandler(req){try{
 const {u,sql,data,revision}=await context(req),url=new URL(req.url),termId=url.searchParams.get('termId')||data.active,t=data.terms.find(t=>t.id===termId);if(!t)throw Error('Term not found.');
 const terms=data.terms.map(({id,name,year,max,roster})=>({id,name,year,max,archived:!!roster}));
 if(url.searchParams.get('counts')==='1'){requireRole(isDiscipline(u));const [reports]=await sql`SELECT count(*)::int AS pending FROM imy_teacher_reports WHERE school_id=${u.schoolId} AND status='pending'`;const [comments]=await sql`SELECT count(*)::int AS pending FROM imy_parent_comments WHERE school_id=${u.schoolId} AND reviewed_by IS NULL`;return Response.json({reports:reports.pending,comments:comments.pending});}
 if(url.searchParams.get('export')==='1'){
  requireRole(isManager(u));const [academics,scans,teacherReports,parentComments,sanctions,familyLinks,studentCare,teacherAssignments,studentWallets,parentIssues,parentAccess]=await Promise.all([sql`SELECT * FROM imy_academics WHERE school_id=${u.schoolId}`,sql`SELECT * FROM imy_scans WHERE school_id=${u.schoolId}`,sql`SELECT * FROM imy_teacher_reports WHERE school_id=${u.schoolId}`,sql`SELECT * FROM imy_parent_comments WHERE school_id=${u.schoolId}`,sql`SELECT * FROM imy_sanctions WHERE school_id=${u.schoolId}`,sql`SELECT * FROM imy_family_links WHERE school_id=${u.schoolId}`,sql`SELECT * FROM imy_student_care WHERE school_id=${u.schoolId}`,sql`SELECT * FROM imy_teacher_assignments WHERE school_id=${u.schoolId}`,sql`SELECT * FROM imy_student_wallets WHERE school_id=${u.schoolId}`,sql`SELECT * FROM imy_parent_issues WHERE school_id=${u.schoolId}`,sql`SELECT * FROM imy_parent_access WHERE school_id=${u.schoolId}`]);return Response.json({academics,scans,teacherReports,parentComments,sanctions,familyLinks,studentCare,teacherAssignments,studentWallets,parentIssues,parentAccess});
 }
 if(u.role==='Parent'&&u.parentAccess){
  const [issue]=await sql`SELECT id,student_code,incident_id,title,message,kind,status FROM imy_parent_issues WHERE id=${u.parentAccess.issueId} AND school_id=${u.schoolId} AND status='open'`;if(!issue)return Response.json({error:'This issue is closed.'},{status:403});
  const s=data.students.find(s=>s.code===issue.student_code);if(!s)throw Error('Student record unavailable.');
  const comments=await sql`SELECT c.id,c.body,c.reply,c.created_at,u.name AS author FROM imy_parent_comments c JOIN imy_staff u ON u.id=c.parent_id WHERE c.school_id=${u.schoolId} AND c.issue_id=${issue.id} ORDER BY c.created_at`;
  const incident=data.incidents.find(c=>c.id===issue.incident_id&&c.members.includes(s.code));
  return Response.json({limitedAccess:true,school:data.school,issue,expiresAt:u.parentAccess.expiresAt,student:{name:s.name,className:s.className,photoUrl:s.photoUrl||''},incident:incident?publicIncident(incident,data):null,comments},{headers:{'Cache-Control':'no-store'}});
 }
 if(u.role==='Parent'){

  const links=await sql`SELECT student_code FROM imy_family_links WHERE school_id=${u.schoolId} AND staff_id=${u.id}`;const codes=links.map(l=>l.student_code),students=data.students.filter(s=>codes.includes(s.code));
  const attendance=await sql`SELECT student_code,kind FROM imy_sanctions WHERE school_id=${u.schoolId} AND student_code=ANY(${codes}::text[]) AND start_date <= (now() AT TIME ZONE 'Africa/Kigali')::date AND end_date >= (now() AT TIME ZONE 'Africa/Kigali')::date AND kind IN ('Suspension','Weekend suspension','Absent') ORDER BY CASE WHEN kind='Absent' THEN 1 ELSE 0 END`;
  const marks=await sql`SELECT student_code,term_id,subject,assessment,score,maximum FROM imy_academics WHERE school_id=${u.schoolId} AND student_code=ANY(${codes}::text[]) AND term_id=${t.id} ORDER BY subject,assessment`;
  const comments=await sql`SELECT c.id,c.student_code,c.incident_id,c.body,c.reply,c.created_at,c.reviewed_by IS NOT NULL AS reviewed,u.name AS author FROM imy_parent_comments c JOIN imy_staff u ON u.id=c.parent_id WHERE c.school_id=${u.schoolId} AND c.student_code=ANY(${codes}::text[]) ORDER BY c.created_at DESC`;
  const classMarks=await sql`SELECT student_code,subject,assessment,score,maximum FROM imy_academics WHERE school_id=${u.schoolId} AND term_id=${t.id}`;const performance=academicPerformance(t.roster||data.students,classMarks);performance.students=performance.students.filter(s=>codes.includes(s.code));performance.classes=performance.classes.filter(c=>performance.students.some(s=>s.className===c.className));
  return Response.json({school:data.school,terms,active:t.id,students:students.map(s=>({photoUrl:s.photoUrl||'',attendance:attendance.some(a=>a.student_code===s.code&&a.kind!=='Absent')?'Suspended':attendance.some(a=>a.student_code===s.code)?'Absent':s.attendance||'At school',code:s.code,name:s.name,className:(t.roster||data.students).find(p=>p.code===s.code)?.className||s.className,summary:studentSummary(data,t,s),incidents:data.incidents.filter(c=>c.members.includes(s.code)).map(c=>publicIncident(c,data))})),marks,comments,performance});
 }
 requireRole(isDiscipline(u)||['Teacher','Dean of studies'].includes(u.role));
 const students=(t.roster||data.students).map(({code,name,className})=>({code,name,className}));
 if(u.role==='Teacher'){
  const assignments=await sql`SELECT class_name AS "className",subject FROM imy_teacher_assignments WHERE school_id=${u.schoolId} AND staff_id=${u.id} ORDER BY class_name,subject`;
  const people=(t.roster||data.students).filter(s=>assignments.some(a=>a.className===s.className)).map(({code,name,className,photoUrl})=>({code,name,className,photoUrl}));
  const allMarks=await sql`SELECT student_code,term_id,subject,assessment,score,maximum FROM imy_academics WHERE school_id=${u.schoolId} AND term_id=${t.id}`;
  const marks=allMarks.filter(r=>permitsAssessment(u,assignments,people.find(s=>s.code===r.student_code),r.subject));
  const reports=await sql`SELECT id,student_code,term_id,category,notes,incident_date,status,review_note,created_at FROM imy_teacher_reports WHERE school_id=${u.schoolId} AND teacher_id=${u.id} ORDER BY created_at DESC`;
  return Response.json({school:data.school,terms,active:t.id,students:people,classes:data.classes.filter(c=>assignments.some(a=>a.className===c.name)),assignments,marks,performance:academicPerformance(people,marks),reports:reports.filter(r=>r.term_id===t.id),offenses:data.offenses});
 }
 const marks=await sql`SELECT student_code,term_id,subject,assessment,score,maximum,updated_at FROM imy_academics WHERE school_id=${u.schoolId} AND term_id=${t.id} ORDER BY student_code,subject,assessment`;
 if(u.role==='Dean of studies')return Response.json({school:data.school,terms,active:t.id,revision,classes:data.classes,students:(t.roster||data.students).map(s=>({...s,summary:studentSummary(data,t,s),incidents:data.incidents.filter(c=>c.members.includes(s.code)).map(c=>publicIncident(c,data))})),marks,performance:academicPerformance(t.roster||data.students,marks),moves:data.moves.filter(m=>m.term===t.id),offenses:data.offenses});
 const reports=await sql`SELECT r.*,u.name AS teacher FROM imy_teacher_reports r JOIN imy_staff u ON u.id=r.teacher_id WHERE r.school_id=${u.schoolId} ORDER BY r.created_at DESC`;
 const comments=await sql`SELECT c.id,c.student_code,c.incident_id,c.body,c.reply,c.created_at,c.reviewed_by IS NOT NULL AS reviewed,u.name AS author FROM imy_parent_comments c JOIN imy_staff u ON u.id=c.parent_id WHERE c.school_id=${u.schoolId} ORDER BY c.created_at DESC`;
 return Response.json({school:data.school,terms,active:t.id,students,marks,performance:academicPerformance(t.roster||data.students,marks),reports,comments,revision,policy:data.disciplinePolicy||defaultPolicy});
 }catch(e){return jsonError(e,e.status||(e.message==='Sign in required.'?401:400))}}
async function postHandler(req){try{
 originCheck(req);const {u,sql,data,revision}=await context(req);const f=await readJson(req,2000000),t=data.terms.find(t=>t.id===(f.termId||data.active));if(!t)throw Error('Term not found.');
 if(['studentSave','studentPreview','studentImport','classSave','studentTransfer'].includes(f.action)){
  const next=prepareEnrollment(data,{...f,termId:t.id},u);
  if(f.action==='studentPreview')return Response.json({rows:next.students.slice(data.students.length),count:next.students.length-data.students.length});
  if(f.revision!==revision)return Response.json({error:'School records changed. Refresh before saving.'},{status:409});
  if(!await persistSchool(revision,next,u,'enrollment.'+f.action,{termId:t.id}))return Response.json({error:'School records changed. Refresh before saving.'},{status:409});
  return Response.json({ok:true,revision:revision+1});
 }
 if(f.action==='academicDelete'){
  requireRole(canAcademics(u)||u.role==='Teacher');if(t.roster)throw Error('Archived academic records cannot be changed.');
  const rows=validateAcademicRows([{...f.row,score:0,maximum:1}],data,t.id),r=rows[0];
  const assignments=u.role==='Teacher'?await sql`SELECT class_name AS "className",subject FROM imy_teacher_assignments WHERE school_id=${u.schoolId} AND staff_id=${u.id}`:[];authorizeAcademicRows(rows,data,t,u,assignments);
  const changed=await sql`DELETE FROM imy_academics WHERE school_id=${u.schoolId} AND student_code=${r.studentCode} AND term_id=${t.id} AND subject=${r.subject} AND assessment=${r.assessment} RETURNING student_code`;
  if(!changed.length)throw Error('Assessment no longer exists. Refresh the portal.');return Response.json({ok:true});
 }
 if(['studentProfile','studentScan'].includes(f.action)){
  requireRole(canScan(u));const s=(t.roster||data.students).find(s=>s.code===String(f.code||'').trim().toUpperCase());if(!s)throw Error('Student not enrolled in the selected term.');
  const allMarks=await sql`SELECT student_code,subject,assessment,score,maximum,term_id FROM imy_academics WHERE school_id=${u.schoolId} AND term_id=${t.id} ORDER BY subject,assessment`;
  const performance=academicPerformance((t.roster||data.students).filter(p=>p.className===s.className),allMarks);
  const sanctions=await sql`SELECT kind,start_date,end_date,notes FROM imy_sanctions WHERE school_id=${u.schoolId} AND student_code=${s.code} ORDER BY created_at DESC`;
  if(f.action==='studentScan')await sql.transaction([sql`INSERT INTO imy_scans(id,school_id,student_code,term_id,staff_id) VALUES (${randomUUID()},${u.schoolId},${s.code},${t.id},${u.id})`,sql`INSERT INTO imy_audit(staff_id,action,details) VALUES (${u.id},'student.scanned',${JSON.stringify({code:s.code,termId:t.id})}::jsonb)`]);
  return Response.json({student:{...s},summary:studentSummary(data,t,s),incidents:data.incidents.filter(c=>c.members.includes(s.code)).map(c=>publicIncident(c,data)),marks:allMarks.filter(r=>r.student_code===s.code),performance,sanctions,terms:data.terms.map(({id,name,year})=>({id,name,year}))});
 }
 if(f.action==='academicPreview'||f.action==='academicImport'){
  requireRole(canAcademics(u)||u.role==='Teacher');if(t.roster)throw Error('Archived academic records cannot be changed.');const rows=validateAcademicRows(f.rows,data,t.id);
  const assignments=u.role==='Teacher'?await sql`SELECT class_name AS "className",subject FROM imy_teacher_assignments WHERE school_id=${u.schoolId} AND staff_id=${u.id}`:[];authorizeAcademicRows(rows,data,t,u,assignments);
  if(f.action==='academicPreview')return Response.json({rows,count:rows.length});
  await sql.transaction(rows.map(r=>sql`INSERT INTO imy_academics(school_id,student_code,term_id,subject,assessment,score,maximum,uploaded_by) VALUES (${u.schoolId},${r.studentCode},${t.id},${r.subject},${r.assessment},${r.score},${r.maximum},${u.id}) ON CONFLICT(school_id,student_code,term_id,subject,assessment) DO UPDATE SET score=excluded.score,maximum=excluded.maximum,uploaded_by=excluded.uploaded_by,updated_at=now()`));
  return Response.json({ok:true,count:rows.length});
 }
 if(['teacherReport','teacherUpdate','teacherWithdraw'].includes(f.action)){
  requireRole(u.role==='Teacher');if(t.roster)throw Error('Choose the current open term.');
  if(f.action==='teacherWithdraw'){
   const changed=await sql`UPDATE imy_teacher_reports SET status='dismissed',review_note='Withdrawn by the reporting teacher before review.' WHERE id=${f.id} AND school_id=${u.schoolId} AND teacher_id=${u.id} AND term_id=${t.id} AND status='pending' RETURNING id`;
   if(!changed.length)throw Error('Only your own pending reports can be withdrawn.');return Response.json({ok:true});
  }
  if(!data.students.some(s=>s.code===f.code)||!clean(f.category,80)||!clean(f.notes,1000)||!validDate(f.date)||f.date>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Kigali'}).format(new Date()))throw Error('Choose a student, incident type, valid date and notes.');
  if(f.action==='teacherUpdate'){
   const changed=await sql`UPDATE imy_teacher_reports SET student_code=${f.code},category=${f.category.trim()},notes=${f.notes.trim()},incident_date=${f.date} WHERE id=${f.id} AND school_id=${u.schoolId} AND teacher_id=${u.id} AND term_id=${t.id} AND status='pending' RETURNING id`;
   if(!changed.length)throw Error('Only your own pending reports can be edited.');return Response.json({ok:true});
  }
  await sql`INSERT INTO imy_teacher_reports(id,school_id,teacher_id,student_code,term_id,category,notes,incident_date) VALUES (${randomUUID()},${u.schoolId},${u.id},${f.code},${t.id},${f.category.trim()},${f.notes.trim()},${f.date})`;return Response.json({ok:true});
 }
 if(f.action==='reviewReport'||f.action==='previewReport'){
  requireRole(isDiscipline(u));const [report]=await sql`SELECT * FROM imy_teacher_reports WHERE id=${f.id} AND school_id=${u.schoolId}`;if(!report||report.status!=='pending')throw Error('This report has already been reviewed.');
  if(!clean(f.note,1000))throw Error('Add a review note.');
  if(f.decision==='dismiss'&&f.action==='reviewReport'){const changed=await sql`UPDATE imy_teacher_reports SET status='dismissed',reviewed_by=${u.id},review_note=${f.note} WHERE id=${report.id} AND school_id=${u.schoolId} AND status='pending' RETURNING id`;if(!changed.length)throw Error('Report already reviewed.');return Response.json({ok:true})}
  if(f.decision!=='record'||data.terms.find(t=>t.id===report.term_id)?.roster)throw Error('Only reports in the open term can become deductions.');
  if(f.revision!==revision)return Response.json({error:'School records changed. Reload and review again.'},{status:409});
  const {next,incident,preview}=prepareTeacherDeduction(data,report,f,u),id=incident.id;
  if(f.action==='previewReport')return Response.json({preview});
  const result=await sql.transaction([
   sql`WITH changed AS (UPDATE imy_school SET data=${JSON.stringify(next)}::jsonb,revision=revision+1 WHERE school_id=${u.schoolId} AND revision=${revision} AND EXISTS(SELECT 1 FROM imy_teacher_reports WHERE id=${report.id} AND school_id=${u.schoolId} AND status='pending' AND student_code=${report.student_code} AND category=${report.category} AND notes=${report.notes} AND incident_date=${report.incident_date} FOR UPDATE) RETURNING revision), reviewed AS (UPDATE imy_teacher_reports SET status='recorded',incident_id=${id},reviewed_by=${u.id},review_note=${f.note} WHERE id=${report.id} AND school_id=${u.schoolId} AND status='pending' AND EXISTS(SELECT 1 FROM changed) RETURNING id) INSERT INTO imy_audit(staff_id,action,details) SELECT ${u.id},'teacher-report.recorded',${JSON.stringify({reportId:report.id,incidentId:id,points:incident.points})}::jsonb FROM reviewed RETURNING details`,
  ]);if(!result[0].length)return Response.json({error:'Records changed. Reload before reviewing.'},{status:409});return Response.json({ok:true});
 }
 if(f.action==='parentComment'&&u.parentAccess){
  const comment=scopedParentComment(f,u.parentAccess);
  const rows=await sql`INSERT INTO imy_parent_comments(id,school_id,parent_id,student_code,incident_id,issue_id,body) SELECT ${randomUUID()},${u.schoolId},${u.id},i.student_code,COALESCE(i.incident_id,i.id),i.id,${comment.body} FROM imy_parent_issues i JOIN imy_parent_access a ON a.issue_id=i.id WHERE i.id=${u.parentAccess.issueId} AND i.school_id=${u.schoolId} AND a.school_id=${u.schoolId} AND i.status='open' AND a.staff_id=${u.id} AND a.expires_at>now() AND a.revoked_at IS NULL RETURNING id`;
  if(!rows.length)return Response.json({error:'This invitation has expired or the issue was resolved.'},{status:403});return Response.json({ok:true});
 }
 if(f.action==='parentComment'){

  requireRole(await linked(sql,u,f.code));if(!clean(f.body,1500)||!data.incidents.some(c=>c.id===f.incidentId&&c.members.includes(f.code)))throw Error('Choose an incident belonging to your linked student and enter a comment.');
  await sql`INSERT INTO imy_parent_comments(id,school_id,parent_id,student_code,incident_id,body) VALUES (${randomUUID()},${u.schoolId},${u.id},${f.code},${f.incidentId},${f.body.trim()})`;return Response.json({ok:true});
 }
 if(f.action==='reviewComment'){
  requireRole(isDiscipline(u));if(f.reply!==undefined&&(typeof f.reply!=='string'||f.reply.length>1000))throw Error('Reply must be at most 1,000 characters.');const changed=await sql`UPDATE imy_parent_comments SET reviewed_by=${u.id},reply=${f.reply?.trim()||null} WHERE id=${f.id} AND school_id=${u.schoolId} AND reviewed_by IS NULL RETURNING id`;if(!changed.length)throw Error('Comment has already been reviewed.');return Response.json({ok:true});
 }
 if(f.action==='sanction'){
  requireRole(isManager(u));if(t.roster)throw Error('Management actions must be recorded in the open term.');
  if(!data.students.some(s=>s.code===f.code)||!['Weekend suspension','Suspension','Guidance meeting','Absent'].includes(f.kind)||!clean(f.notes,1000)||!/^\d{4}-\d{2}-\d{2}$/.test(f.start)||!/^\d{4}-\d{2}-\d{2}$/.test(f.end)||!Number.isFinite(Date.parse(f.start))||!Number.isFinite(Date.parse(f.end))||new Date(f.start).toISOString().slice(0,10)!==f.start||new Date(f.end).toISOString().slice(0,10)!==f.end||f.start>f.end)throw Error('Choose a student, action, valid dates and a management decision note.');
  await sql`INSERT INTO imy_sanctions(id,school_id,student_code,term_id,kind,start_date,end_date,notes,staff_id) VALUES (${randomUUID()},${u.schoolId},${f.code},${t.id},${f.kind},${f.start},${f.end},${f.notes.trim()},${u.id})`;return Response.json({ok:true});
 }
 throw Error('Unknown portal action.');
 }catch(e){return jsonError(e,e.status||(e.message==='Sign in required.'?401:400))}}

export const GET=monitored('/api/portal','GET',getHandler);
export const POST=monitored('/api/portal','POST',postHandler);
