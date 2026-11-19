import assert from 'node:assert/strict';
import {db} from '../lib/db.mjs';
const base='http://localhost:3000',sql=db(),cookies=[];const createdReports=[],createdScans=[],createdComments=[],qaSubject='QA portal '+Date.now();
async function login(prefix){const r=await fetch(base+'/api/auth',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify({email:prefix+'@demo.school',password:process.env.SEED_DEMO_PASSWORD})});assert.equal(r.status,200,await r.clone().text());const cookie=r.headers.get('set-cookie').split(';')[0];cookies.push(cookie);return cookie}
async function request(cookie,path,body){return fetch(base+path,{method:body?'POST':'GET',headers:{Cookie:cookie,Origin:base,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})})}
try{
 const hm=await login('headmaster'),dos=await login('dos'),teacher=await login('teacher'),parent=await login('parent');
 const state=await (await request(hm,'/api/state')).json(),termId=state.data.active,code=state.data.students[0].code;
 const dosPortal=await(await request(dos,'/api/portal')).json();assert.ok(dosPortal.classes.length);assert.equal(dosPortal.revision,state.revision);assert.equal('comments' in dosPortal,false);
 const enrollment={action:'studentPreview',termId,rows:[{code:'QA-PREVIEW-ONLY',name:'Preview student',className:state.data.classes[0].name,phone:'+250780000009'}]};
 const enrollmentPreview=await request(dos,'/api/portal',enrollment);assert.equal(enrollmentPreview.status,200,await enrollmentPreview.clone().text());assert.equal((await enrollmentPreview.json()).count,1);
 for(const cookie of [teacher,parent])assert.equal((await request(cookie,'/api/portal',enrollment)).status,403);
 assert.equal((await request(dos,'/api/portal',{action:'studentSave',termId,revision:-1,student:enrollment.rows[0]})).status,409);
 for(const cookie of [dos,teacher,parent]){
  const report=await request(cookie,'/api/portal/report',{termId,format:'json',filters:{}});assert.equal(report.status,200,await report.clone().text());const j=await report.json();assert.ok(j.sheets);if(cookie===teacher)assert.deepEqual(Object.keys(j.sheets),['My incident reports']);
  if(cookie===parent)assert.ok(!JSON.stringify(j.sheets).includes(state.data.students.find(s=>s.code!=='RCA-26031').code));
 }
 const pdf=await request(dos,'/api/portal/report',{termId,format:'pdf',filters:{}});assert.equal(pdf.status,200,await pdf.clone().text());assert.ok(pdf.headers.get('content-type').includes('application/pdf'));assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0,4).toString(),'%PDF');
 for(const cookie of [dos,teacher,parent])assert.equal((await request(cookie,'/api/state')).status,403);
 for(const cookie of [teacher,parent])assert.equal((await request(cookie,'/api/portal',{action:'scan',code,termId})).status,403);
 const [before]=await sql`SELECT count(*)::int AS n FROM imy_scans WHERE student_code=${code}`;
 const scan=await request(dos,'/api/portal',{action:'scan',code,termId});assert.equal(scan.status,200,await scan.clone().text());const result=await scan.json();assert.equal(result.student.code,code);assert.ok(result.summary.indicator);assert.ok(Array.isArray(result.marks));
 const rows=await sql`SELECT id FROM imy_scans WHERE student_code=${code} AND staff_id=(SELECT id FROM imy_staff WHERE email='dos@demo.school') ORDER BY created_at DESC LIMIT 1`;createdScans.push(rows[0].id);const [after]=await sql`SELECT count(*)::int AS n FROM imy_scans WHERE student_code=${code}`;assert.equal(after.n,before.n+1);
 const academic=await request(dos,'/api/portal',{action:'academicPreview',termId,rows:[{studentCode:code,subject:'QA Mathematics',assessment:'Preview only',score:22,maximum:40}]});assert.equal(academic.status,200,await academic.clone().text());
 const imported=await request(dos,'/api/portal',{action:'academicImport',termId,rows:[{studentCode:code,subject:qaSubject,assessment:'QA smoke',score:22,maximum:40}]});assert.equal(imported.status,200,await imported.clone().text());const dosData=await(await request(dos,'/api/portal?termId='+termId)).json();assert.ok(dosData.marks.some(m=>m.subject===qaSubject&&Number(m.score)===22));
 assert.equal((await request(teacher,'/api/portal',{action:'academicImport',termId,rows:[]})).status,403);
 const family=await (await request(parent,'/api/portal?termId='+termId)).json();assert.ok(family.students.every(s=>s.code==='RCA-26031'));assert.ok(family.students.every(s=>!('phone' in s)));assert.equal((await request(parent,'/api/portal',{action:'parentComment',code:'UNLINKED',incidentId:'no',body:'Test'})).status,403);
 const child=family.students.find(s=>s.incidents.length);if(child){const body='QA family comment '+Date.now();const comment=await request(parent,'/api/portal',{action:'parentComment',code:child.code,incidentId:child.incidents[0].id,body});assert.equal(comment.status,200,await comment.clone().text());const [entry]=await sql`SELECT id FROM imy_parent_comments WHERE body=${body}`;createdComments.push(entry.id);const reviewed=await request(hm,'/api/portal',{action:'reviewComment',id:entry.id,reply:'QA response to linked family'});assert.equal(reviewed.status,200);const viewed=await(await request(parent,'/api/portal')).json();assert.ok(viewed.comments.some(c=>c.id===entry.id&&c.reviewed&&c.reply==='QA response to linked family'));assert.equal((await request(hm,'/api/portal',{action:'reviewComment',id:entry.id,reply:'Duplicate'})).status,400)}
 const notes='QA portal test '+Date.now();const report=await request(teacher,'/api/portal',{action:'teacherReport',termId,code,category:'QA report',date:'2026-01-01',notes});assert.equal(report.status,200,await report.clone().text());
 const [reported]=await sql`SELECT id FROM imy_teacher_reports WHERE notes=${notes}`;createdReports.push(reported.id);
 assert.equal((await request(dos,'/api/portal',{action:'teacherUpdate',termId,id:reported.id,code,category:'QA report',date:'2026-01-01',notes})).status,403);
 assert.equal((await request(teacher,'/api/portal',{action:'teacherUpdate',termId,id:reported.id,code,category:'QA corrected report',date:'2026-01-01',notes})).status,200);
 const preview=await request(hm,'/api/portal',{action:'previewReport',id:reported.id,decision:'record',points:1,note:'QA preview only',revision:state.revision});const balance=family.students.find(s=>s.code===code)?.summary.balance;if(balance>0){assert.equal(preview.status,200,await preview.clone().text());assert.equal((await preview.json()).preview.points,1)}
 const counts=await(await request(hm,'/api/portal?counts=1')).json();assert.ok(counts.reports>=1);assert.equal((await request(teacher,'/api/portal?counts=1')).status,403);
 assert.equal((await request(teacher,'/api/portal',{action:'reviewReport',id:reported.id,decision:'dismiss',note:'Unauthorized'})).status,403);
 const close=await request(hm,'/api/portal',{action:'reviewReport',id:reported.id,decision:'dismiss',note:'QA test closed without deduction'});assert.equal(close.status,200,await close.clone().text());
 assert.equal((await request(teacher,'/api/portal',{action:'teacherWithdraw',termId,id:reported.id})).status,400);
 const deleted=await request(dos,'/api/portal',{action:'academicDelete',termId,row:{studentCode:code,subject:qaSubject,assessment:'QA smoke'}});assert.equal(deleted.status,200,await deleted.clone().text());
 const end=await (await request(hm,'/api/state')).json();assert.deepEqual(end,state);
 console.log('Portal API checks passed: role isolation, parent links, academic preview, recorded scan and teacher report review. No school marks changed.');
}finally{
 if(createdComments.length)await sql`DELETE FROM imy_parent_comments WHERE id=ANY(${createdComments}::text[])`;
 await sql`DELETE FROM imy_academics WHERE subject=${qaSubject} AND assessment='QA smoke' AND uploaded_by=(SELECT id FROM imy_staff WHERE email='dos@demo.school')`;
 if(createdReports.length)await sql`DELETE FROM imy_teacher_reports WHERE id=ANY(${createdReports}::text[])`;
 if(createdScans.length)await sql`DELETE FROM imy_scans WHERE id=ANY(${createdScans}::text[])`;
 for(const cookie of cookies)await fetch(base+'/api/auth',{method:'DELETE',headers:{Cookie:cookie,Origin:base}});
}
