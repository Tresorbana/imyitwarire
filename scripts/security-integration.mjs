import assert from 'node:assert/strict';
import {randomBytes,createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import pg from 'pg';
import {db,initialize} from '../lib/db.mjs';
import {hash} from '../lib/password.mjs';
import {seed} from '../tests/fixtures/school.mjs';
import {QRCodeWriter,BarcodeFormat} from '@zxing/library';
const schema='imy_uat_'+Date.now()+'_'+randomBytes(3).toString('hex');
if(!/^imy_uat_\d+_[a-f0-9]{6}$/.test(schema))throw Error('Unsafe UAT schema.');
const rawPool=new pg.Pool({connectionString:process.env.DATABASE_URL}),raw=(strings,...values)=>rawPool.query(strings.reduce((text,part,index)=>text+part+(index<values.length?'$'+(index+1):''),''),values).then(result=>result.rows);raw.query=(...args)=>rawPool.query(...args);const base='http://127.0.0.1:3011',results=[],accounts={},password=randomBytes(24).toString('base64url');let server,browser,created=false;
const original=await raw`SELECT school_id,revision,data FROM imy_school ORDER BY school_id`,baseline=createHash('sha256').update(JSON.stringify(original)).digest('hex');
await fs.mkdir('.local/release',{recursive:true});
async function check(name,fn){if(process.env.SECURITY_FEATURE_CHECKS==='camera-scan'&&!['Authentication and role sign-in','Student photos persist and card scans retain role scope and audit history','Individual student term PDFs and ZIPs retain office-only scope','Bursar ledger, audited reversals, transport tickets and school isolation','Real portal browser checks, scanning, camera capture, stored XSS and CSP enforcement'].includes(name)||process.env.SECURITY_FEATURE_CHECKS==='ticket-flow'&&!['Authentication and role sign-in','Supervisor initial-password change is enforced','Destination prices, bulk home tickets and paid status work by school'].includes(name))return;const started=Date.now();try{await fn();results.push({name,status:'Passed',milliseconds:Date.now()-started});console.log('PASS',name)}catch(e){results.push({name,status:'Failed',message:e.message,milliseconds:Date.now()-started});throw e}}
async function request(path,{role,method='GET',body,headers={},cookie}={}){
 const response=await fetch(base+path,{method,headers:{...(body!==undefined?{'Content-Type':'application/json'}:{}),...(cookie||accounts[role]?.cookie?{Cookie:cookie||accounts[role].cookie}:{}),Origin:base,...headers},body:body===undefined?undefined:typeof body==='string'?body:JSON.stringify(body),signal:AbortSignal.timeout(60000)});
 const text=await response.text();let data;try{data=JSON.parse(text)}catch{data=text}return {response,status:response.status,data};
}
async function login(role,secret=accounts[role]?.password||password){const r=await request('/api/auth',{method:'POST',body:{email:accounts[role].email,password:secret}});assert.equal(r.status,200,JSON.stringify(r.data));accounts[role].cookie=r.response.headers.get('set-cookie').split(';')[0];return r}
async function state(){const r=await request('/api/state',{role:'Headmaster'});assert.equal(r.status,200);return r.data}
async function portal(role,body){return request('/api/portal',{role,method:'POST',body})}
try{
 await raw.query('CREATE SCHEMA "'+schema+'"');created=true;process.env.DATABASE_SCHEMA=schema;const sql=db();const [isolation]=await sql`SELECT current_schema() AS schema`;assert.equal(isolation.schema,schema);
 await initialize();await sql`INSERT INTO imy_schools(id,name) VALUES ('uat','UAT ONLY')`;const data=structuredClone(seed);data.school.name='UAT ONLY - Imyitwarire';
 await sql`INSERT INTO imy_school(id,school_id,data) VALUES (1,'uat',${JSON.stringify(data)}::jsonb)`;
 for(const [index,role] of ['Headmaster','Head of discipline','Patron','Matron','Dean of studies','Teacher','Nurse','Bursar','Parent','Supervisor','Other patron'].entries()){
  accounts[role]={id:'uat-'+index,email:'uat-'+index+'@example.invalid',password,role:role==='Other patron'?'Patron':role};
 }
 await sql.transaction(Object.values(accounts).map(a=>sql`INSERT INTO imy_staff(id,name,email,role,password,school_id,must_change_password,temporary_password_expires) VALUES (${a.id},${a.role},${a.email},${a.role},${hash(password)},${a.role==='Supervisor'?null:'uat'},${a.role==='Supervisor'},${a.role==='Supervisor'?new Date(Date.now()+86400000).toISOString():null})`));
 await sql.transaction([sql`INSERT INTO imy_family_links(staff_id,student_code) VALUES (${accounts.Parent.id},${data.students[0].code})`,sql`INSERT INTO imy_teacher_assignments(staff_id,class_name,subject) VALUES (${accounts.Teacher.id},'S1A','Math')`]);
 server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3011'],{cwd:process.cwd(),env:{...process.env,NODE_ENV:'production'},windowsHide:true,stdio:['ignore','pipe','pipe']});let serverLog='';server.stdout.on('data',b=>serverLog+=b);server.stderr.on('data',b=>serverLog+=b);
 for(let i=0;i<100;i++){try{if((await fetch(base,{signal:AbortSignal.timeout(1000)})).ok)break}catch{}if(i===99)throw Error('Test server did not start: '+serverLog.slice(-2000));await new Promise(r=>setTimeout(r,200))}
 await check('Authentication and role sign-in',async()=>{for(const role of Object.keys(accounts))await login(role)});
 await check('Supervisor initial-password change is enforced',async()=>{
  assert.equal((await request('/api/supervisor',{role:'Supervisor'})).status,403);
  const r=await request('/api/profile',{role:'Supervisor',method:'PATCH',body:{name:'UAT Supervisor',email:accounts.Supervisor.email,currentPassword:password,password:password+'-changed'}});assert.equal(r.status,200,JSON.stringify(r.data));accounts.Supervisor.password=password+'-changed';await login('Supervisor');assert.equal((await request('/api/supervisor',{role:'Supervisor'})).status,200);
 });
 await check('Supervisor can suspend and reactivate a school',async()=>{
  const email='suspension-admin-'+randomBytes(6).toString('hex')+'@example.invalid',temporaryPassword=password+'-Suspend',schoolId='uat-'+randomBytes(4).toString('hex');
  const created=await request('/api/supervisor',{role:'Supervisor',method:'POST',body:{action:'createSchool',schoolId,name:'UAT Suspension School',adminName:'UAT Suspension Admin',adminEmail:email,adminPassword:temporaryPassword}});assert.equal(created.status,200,JSON.stringify(created.data));
  assert.equal((await request('/api/auth',{method:'POST',body:{email,password:temporaryPassword}})).status,200);
  const suspended=await request('/api/supervisor',{role:'Supervisor',method:'POST',body:{action:'setSchoolStatus',schoolId,active:false}});assert.equal(suspended.status,200,JSON.stringify(suspended.data));
  assert.equal((await request('/api/auth',{method:'POST',body:{email,password:temporaryPassword}})).status,401);
  assert.equal((await request('/api/supervisor',{role:'Supervisor'})).status,200);
  const reactivated=await request('/api/supervisor',{role:'Supervisor',method:'POST',body:{action:'setSchoolStatus',schoolId,active:true}});assert.equal(reactivated.status,200,JSON.stringify(reactivated.data));
  assert.equal((await request('/api/auth',{method:'POST',body:{email,password:temporaryPassword}})).status,200);
 });
 await check('Student photos persist and card scans retain role scope and audit history',async()=>{
  const current=await state(),student={...current.data.students[0],name:'UAT <img data-attack="xss" src=x onerror="window.uatXss=1">',photoUrl:'/api/student-photo/123e4567-e89b-42d3-a456-426614174000.jpg'};
  const saved=await portal('Dean of studies',{action:'studentSave',original:student.code,termId:data.active,revision:current.revision,student});assert.equal(saved.status,200,JSON.stringify(saved.data));
  for(const role of ['Teacher','Parent','Nurse','Supervisor'])assert.equal((await portal(role,{action:'studentScan',code:student.code,termId:data.active})).status,403);
  for(const role of ['Patron','Dean of studies']){const result=await portal(role,{action:'studentScan',code:student.code,termId:data.active});assert.equal(result.status,200,JSON.stringify(result.data));assert.equal(result.data.student.photoUrl,student.photoUrl);}
  const [scans]=await sql`SELECT count(*)::int AS count FROM imy_scans`;assert.equal(scans.count,2);const [audits]=await sql`SELECT count(*)::int AS count FROM imy_audit WHERE action='student.scanned'`;assert.equal(audits.count,2);
  assert.equal((await portal('Patron',{action:'studentScan',code:'not-enrolled',termId:data.active})).status,400);
 });
 await check('Individual student term PDFs and ZIPs retain office-only scope',async()=>{
  const body={termId:data.active,code:data.students[0].code,format:'pdf'};
  for(const role of ['Teacher','Parent','Nurse','Supervisor'])assert.equal((await request('/api/student-term-reports',{role,method:'POST',body})).status,403);
  for(const role of ['Headmaster','Dean of studies']){const r=await request('/api/student-term-reports',{role,method:'POST',body});assert.equal(r.status,200,JSON.stringify(r.data));assert.ok(r.data.startsWith('%PDF-'));assert.equal(r.response.headers.get('X-Report-Count'),'1');}
  const batch=await request('/api/student-term-reports',{role:'Headmaster',method:'POST',body:{termId:data.active,format:'zip'}});assert.equal(batch.status,200,JSON.stringify(batch.data));assert.ok(batch.data.startsWith('PK'));assert.equal(batch.response.headers.get('X-Report-Count'),'3');
  assert.equal((await request('/api/student-term-reports',{role:'Headmaster',method:'POST',body:{...body,code:'not-enrolled'}})).status,400);
 });
 await check('Destination prices, bulk home tickets and paid status work by school',async()=>{
  assert.equal((await request('/api/finance?mode=tickets',{role:'Bursar'})).status,403);
  const destination=await request('/api/finance',{role:'Head of discipline',method:'POST',body:{action:'ticketDestinationSave',name:'Huye',fee:800}});assert.equal(destination.status,200,JSON.stringify(destination.data));
  const ticket={action:'ticketIssue',code:data.students[0].code,destinationId:destination.data.id,paymentStatus:'unpaid',notes:'UAT ticket'};
  const issued=await request('/api/finance',{role:'Matron',method:'POST',body:ticket});assert.equal(issued.status,200,JSON.stringify(issued.data));assert.equal(Number(issued.data.amount),800);assert.equal((await request('/api/finance',{role:'Patron',method:'POST',body:ticket})).status,409);
  const bulk=await request('/api/finance',{role:'Patron',method:'POST',body:{action:'ticketBulkIssue',className:'',destinationId:destination.data.id,paymentStatus:'unpaid'}});assert.equal(bulk.status,200,JSON.stringify(bulk.data)+' '+serverLog.slice(-4000));assert.equal(bulk.data.issued,2);assert.equal(bulk.data.skipped,1);
  const paid=await request('/api/finance',{role:'Patron',method:'POST',body:{action:'ticketPayment',id:issued.data.id,paymentMethod:'Cash'}});assert.equal(paid.status,200,JSON.stringify(paid.data));assert.equal((await request('/api/finance',{role:'Patron',method:'POST',body:{action:'ticketVerify',id:issued.data.id}})).status,200);
  const tickets=await request('/api/finance?mode=tickets&q=RCA-26031',{role:'Patron'});assert.equal(tickets.status,200);assert.equal(tickets.data.tickets[0].paymentStatus,'paid');assert.equal(Number(tickets.data.tickets[0].amount),800);assert.ok(tickets.data.tickets[0].paidAt);assert.equal('departureAt' in tickets.data.tickets[0],false);
 });
 await check('Bursar ledger, audited reversals, transport tickets and school isolation',async()=>{
  assert.equal((await request('/api/finance',{role:'Bursar'})).status,200);assert.equal((await request('/api/finance',{role:'Patron'})).status,403);assert.equal((await request('/api/finance?mode=tickets',{role:'Bursar'})).status,403);assert.equal((await request('/api/finance?mode=tickets',{role:'Matron'})).status,200);
  const category=await request('/api/finance',{role:'Bursar',method:'POST',body:{action:'category',name:'UAT School fees'}});assert.equal(category.status,200,JSON.stringify(category.data));
  const charge=await request('/api/finance',{role:'Bursar',method:'POST',body:{action:'charge',categoryId:category.data.id,termId:data.active,className:'S1A',description:'UAT term charge',amount:1000}});assert.equal(charge.status,200,JSON.stringify(charge.data));
  const register=await request('/api/finance?q=RCA-26031',{role:'Bursar'}),chargeId=register.data.charges[0].id;assert.equal(Number(register.data.charges[0].balance),1000);
  const part=await request('/api/finance',{role:'Bursar',method:'POST',body:{action:'payment',chargeId,amount:400,method:'Cash'}});assert.equal(part.status,200,JSON.stringify(part.data));
  assert.equal((await request('/api/finance',{role:'Bursar',method:'POST',body:{action:'payment',chargeId,amount:601,method:'Cash'}})).status,409);
   const reversed=await request('/api/finance',{role:'Bursar',method:'POST',body:{action:'reverse',paymentId:part.data.id,reason:'UAT correction'}});assert.equal(reversed.status,200,JSON.stringify(reversed.data)+' '+serverLog.slice(-4000));
  const full=await request('/api/finance',{role:'Bursar',method:'POST',body:{action:'payment',chargeId,amount:1000,method:'Mobile money'}});assert.equal(full.status,200,JSON.stringify(full.data));
  const newEmail='school-admin-'+randomBytes(6).toString('hex')+'@example.invalid',newPassword=password+'-School';
  const createdSchool=await request('/api/supervisor',{role:'Supervisor',method:'POST',body:{action:'createSchool',schoolId:'uat-'+randomBytes(4).toString('hex'),name:'UAT Secondary School',adminName:'UAT School Admin',adminEmail:newEmail,adminPassword:newPassword,location:'Kigali'}});assert.equal(createdSchool.status,200,JSON.stringify(createdSchool.data));
  const signed=await request('/api/auth',{method:'POST',body:{email:newEmail,password:newPassword}});assert.equal(signed.status,200,JSON.stringify(signed.data));assert.equal(signed.data.user.schoolId,createdSchool.data.schoolId);const cookie=signed.response.headers.get('set-cookie').split(';')[0];
  assert.equal((await request('/api/finance',{cookie})).status,403);assert.equal((await request('/api/profile',{cookie,method:'PATCH',body:{name:'UAT School Admin',email:newEmail,currentPassword:newPassword,password:newPassword+'-changed'}})).status,200);const signedAgain=await request('/api/auth',{method:'POST',body:{email:newEmail,password:newPassword+'-changed'}});const newCookie=signedAgain.response.headers.get('set-cookie').split(';')[0];
  const isolated=await request('/api/finance',{cookie:newCookie});assert.equal(isolated.status,200);assert.equal(isolated.data.categories.length,0);assert.equal(isolated.data.charges.length,0);
  assert.equal((await request('/api/finance',{cookie:newCookie,method:'POST',body:{action:'payment',chargeId,amount:1,method:'Cash'}})).status,409);
 });
 await check('BAC matrix across all portal roles',async()=>{
  const routes={'/api/state':['Headmaster','Head of discipline','Patron','Matron','Other patron'],'/api/staff':['Headmaster','Head of discipline'],'/api/student-care':['Headmaster','Head of discipline','Patron','Matron','Other patron','Nurse'],'/api/student-money':['Headmaster','Head of discipline','Patron','Matron','Other patron'],'/api/parent-issues':['Headmaster','Head of discipline','Patron','Matron','Other patron'],'/api/finance':['Headmaster','Bursar'],'/api/supervisor':['Supervisor']};
  for(const [path,allowed] of Object.entries(routes))await Promise.all(Object.keys(accounts).map(async role=>{const r=await request(path,{role});assert.equal(r.status,allowed.includes(role)?200:403,role+' '+path+' '+JSON.stringify(r.data))}));
 });
 await check('Hidden Supervisor cannot be listed, created or edited by school management',async()=>{
  const staff=await request('/api/staff',{role:'Headmaster'});assert.ok(staff.data.every(s=>s.role!=='Supervisor'));
  const created=await request('/api/staff',{role:'Headmaster',method:'POST',body:{name:'Forged',email:'forged@example.invalid',password,role:'Supervisor'}});assert.ok(created.status>=400);
  const edited=await request('/api/staff/'+accounts.Supervisor.id,{role:'Headmaster',method:'PATCH',body:{name:'Forged',email:'forged@example.invalid',role:'Patron',active:true}});assert.ok(edited.status>=400);assert.equal((await request('/api/state',{role:'Supervisor'})).status,403);
 });
 await check('Input limits, prototype pollution and cross-site mutations',async()=>{
  for(const payload of ['{','null','[]','{"__proto__":{"role":"Headmaster"}}']){const r=await request('/api/profile',{role:'Teacher',method:'PATCH',body:payload});assert.ok(r.status>=400&&r.status<500,JSON.stringify(r.data));}
  const huge=await request('/api/auth',{method:'POST',body:{email:'x'.repeat(18000),password}});assert.equal(huge.status,413);
  const csrf=await request('/api/portal',{role:'Headmaster',method:'POST',body:{action:'academicPreview'},headers:{Origin:'https://attacker.invalid'}});assert.equal(csrf.status,403);
  const noJson=await request('/api/profile',{role:'Teacher',method:'PATCH',body:'{}',headers:{'Content-Type':'text/plain'}});assert.equal(noJson.status,415);
 });
 await check('SQL injection values do not authenticate or expand scope',async()=>{
  const bad=await request('/api/auth',{method:'POST',body:{email:"' OR 1=1 --",password}});assert.equal(bad.status,401);
  const idor=await request("/api/staff/anything%27%20OR%201=1--",{role:'Patron',method:'PATCH',body:{role:'Headmaster'}});assert.equal(idor.status,403);
 });
 await check('Teacher assignments, preview, import, modification and IDOR rejection',async()=>{
  const p=await request('/api/portal',{role:'Teacher'});assert.ok(p.data.students.every(s=>s.className==='S1A'));assert.ok(!JSON.stringify(p.data).includes(data.students[1].phone));
  const rows=[{studentCode:data.students[0].code,subject:'Math',assessment:'Quiz',score:15,maximum:20}];
  assert.equal((await portal('Teacher',{action:'academicPreview',rows})).status,200);assert.equal((await portal('Teacher',{action:'academicImport',rows})).status,200);
  for(const row of [{...rows[0],subject:'Biology'},{...rows[0],studentCode:data.students[1].code}])assert.equal((await portal('Teacher',{action:'academicImport',rows:[row]})).status,403);
  const parent=await request('/api/portal',{role:'Parent'});assert.equal(parent.data.students.length,1);assert.equal(parent.data.performance.students[0].average,75);
 });
 let incidentId;
 await check('Incidents, zero-mark warnings, XSS storage, acknowledgment and immutable history',async()=>{
  const old=await state(),next=structuredClone(old.data);incidentId='uat-incident';next.incidents.unshift({id:incidentId,term:data.active,scope:'student',target:data.students[0].code,category:'Warning',notes:'<img data-attack="xss" src=x onerror="window.uatXss=1">',response:'Warning',points:0,date:'2026-01-01',members:[],signed:false});
  const r=await request('/api/state',{role:'Patron',method:'PUT',body:{data:next,revision:old.revision}});assert.equal(r.status,200,JSON.stringify(r.data));assert.equal(r.data.data.incidents[0].officerId,accounts.Patron.id);
  const tampered=structuredClone(r.data.data);tampered.incidents[0].notes='Erase';assert.equal((await request('/api/state',{role:'Patron',method:'PUT',body:{data:tampered,revision:r.data.revision}})).status,400);
  const signed=structuredClone(r.data.data);signed.incidents[0].signed=true;assert.equal((await request('/api/state',{role:'Matron',method:'PUT',body:{data:signed,revision:r.data.revision}})).status,200);
 });
 await check('Parent comment IDOR and report scope',async()=>{
  assert.equal((await portal('Parent',{action:'parentComment',code:data.students[1].code,incidentId,body:'Forged'})).status,403);
  assert.equal((await portal('Parent',{action:'parentComment',code:data.students[0].code,incidentId,body:'Context'})).status,200);
  const r=await request('/api/portal/report',{role:'Parent',method:'POST',body:{termId:data.active,format:'json',filters:{}}});assert.equal(r.status,200);assert.ok(!JSON.stringify(r.data).includes(data.students[1].code));
 });
 await check('Teacher report review and discipline reply',async()=>{
  assert.equal((await portal('Teacher',{action:'teacherReport',code:data.students[0].code,category:'Late arrival',notes:'UAT observation',date:'2026-01-01'})).status,200);
  let p=(await request('/api/portal',{role:'Headmaster'})).data;const report=p.reports[0];assert.equal((await portal('Teacher',{action:'reviewReport',id:report.id,decision:'dismiss',note:'Forged'})).status,403);
  assert.equal((await portal('Patron',{action:'reviewReport',id:report.id,decision:'record',points:1,note:'Confirmed',revision:p.revision})).status,200);
  p=(await request('/api/portal',{role:'Headmaster'})).data;assert.equal((await portal('Patron',{action:'reviewComment',id:p.comments[0].id,reply:'Thank you'})).status,200);
 });
 await check('Nurse completion, home leave workflow and duplicate open leave prevention',async()=>{
  const visit=(await request('/api/student-care',{role:'Patron',method:'POST',body:{action:'create',kind:'visit',code:data.students[0].code,reason:'UAT visit',scheduledAt:new Date().toISOString()}})).data;
  let record=(await request('/api/student-care',{role:'Nurse'})).data.records.find(r=>r.id===visit.id);
  let r=await request('/api/student-care',{role:'Nurse',method:'POST',body:{id:record.id,revision:record.revision,action:'arrive'}});assert.equal(r.status,200);
  record=(await request('/api/student-care',{role:'Nurse'})).data.records.find(r=>r.id===visit.id);
  assert.equal((await request('/api/student-care',{role:'Headmaster',method:'POST',body:{id:record.id,revision:record.revision,action:'complete',outcome:'Return to class'}})).status,403);
  assert.equal((await request('/api/student-care',{role:'Nurse',method:'POST',body:{id:record.id,revision:record.revision,action:'complete',outcome:'Return to class'}})).status,200);
  const home={action:'create',kind:'home',code:data.students[0].code,reason:'Family appointment',contact:'Guardian',plannedDeparture:new Date().toISOString(),expectedReturn:new Date(Date.now()+86400000).toISOString()};
  r=await request('/api/student-care',{role:'Nurse',method:'POST',body:home});assert.equal(r.status,200);const homeId=r.data.id;
  assert.equal((await request('/api/student-care',{role:'Patron',method:'POST',body:home})).status,409);
  for(const action of ['approve','depart','return']){record=(await request('/api/student-care',{role:'Patron'})).data.records.find(r=>r.id===homeId);if(action==='approve')assert.equal((await request('/api/student-care',{role:'Nurse',method:'POST',body:{id:record.id,revision:record.revision,action,note:'Not authorized'}})).status,403);assert.equal((await request('/api/student-care',{role:'Patron',method:'POST',body:{id:record.id,revision:record.revision,action,note:'Approved',collectedBy:'Guardian'}})).status,200);}
 });
 await check('Student money custody, overdraft, optional reason and concurrent withdrawals',async()=>{
  let r=await request('/api/student-money',{role:'Patron',method:'POST',body:{action:'create',code:data.students[0].code,amount:150,note:'Cash received',requestId:'uat-deposit-01'}});assert.equal(r.status,200,JSON.stringify(r.data));const id=r.data.id;
  assert.equal((await request('/api/student-money',{role:'Other patron',method:'POST',body:{id,revision:0,action:'withdraw',amount:10,requestId:'uat-forged-01'}})).status,403);
  const results=await Promise.all([1,2].map(i=>request('/api/student-money',{role:'Patron',method:'POST',body:{id,revision:0,action:'withdraw',amount:100,requestId:'uat-withdraw-0'+i}})));assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const w=(await request('/api/student-money',{role:'Patron'})).data.wallets.find(w=>w.id===id);assert.equal(w.balance,50);
  assert.equal((await request('/api/student-money',{role:'Patron',method:'POST',body:{id,revision:w.revision,action:'withdraw',amount:51,requestId:'uat-overdraw-01'}})).status,400);
 });
 await check('Issue-linked parent login, restricted view, resolution and expiry',async()=>{
  const payload={action:'create',code:data.students[0].code,incidentId,kind:'Comment requested',title:'UAT issue',message:'Please comment',recipientName:'UAT Guardian',hours:24,delivery:'manual'};
  let r=await request('/api/parent-issues',{role:'Patron',method:'POST',body:payload});assert.equal(r.status,200,JSON.stringify(r.data));const issue=r.data;
  const signed=await request('/api/auth',{method:'POST',body:{email:issue.credentials.login,password:issue.credentials.password}});assert.equal(signed.status,200);const cookie=signed.response.headers.get('set-cookie').split(';')[0];
  r=await request('/api/portal',{cookie});assert.equal(r.status,200);assert.equal(r.data.limitedAccess,true);assert.ok(!JSON.stringify(r.data).includes(data.students[1].code));
  assert.equal((await request('/api/portal',{cookie,method:'POST',body:{action:'parentComment',code:data.students[1].code,body:'Forged'}})).status,400);
  assert.equal((await request('/api/portal',{cookie,method:'POST',body:{action:'parentComment',body:'Parent context'}})).status,200);
  assert.equal((await request('/api/parent-issues',{role:'Patron',method:'POST',body:{action:'resolve',id:issue.id,resolution:'Addressed'}})).status,200);
  assert.equal((await request('/api/portal',{cookie})).status,401);assert.equal((await request('/api/auth',{method:'POST',body:{email:issue.credentials.login,password:issue.credentials.password}})).status,401);
  r=await request('/api/parent-issues',{role:'Patron',method:'POST',body:{...payload,incidentId:null,kind:'Announcement'}});assert.equal(r.status,200);const exp=r.data;await sql`UPDATE imy_parent_access SET expires_at=now()-interval '1 second' WHERE issue_id=${exp.id}`;
  assert.equal((await request('/api/auth',{method:'POST',body:{email:exp.credentials.login,password:exp.credentials.password}})).status,401);
 });
 await check('PDF exports, supervisor security telemetry and secret redaction',async()=>{
  for(const [path,role,body] of [['/api/reports','Patron',{type:'transfer',termId:data.active,filters:{className:'S1A',maximum:100}}],['/api/portal/report','Teacher',{termId:data.active,format:'pdf',filters:{}}]]){const r=await request(path,{role,method:'POST',body});assert.equal(r.status,200,JSON.stringify(r.data));assert.ok(r.data.startsWith('%PDF-'));}
  const r=await request('/api/supervisor',{role:'Supervisor'});assert.equal(r.status,200);assert.ok(r.data.summary.requests>0);assert.ok(r.data.summary.security_signals>0);assert.ok(!JSON.stringify(r.data).includes(password));assert.ok(r.data.events.every(e=>!('password' in e.details)));
 });
 await check('Shared roster changes, conflicts, promotions and archive preservation',async()=>{
  let current=await state();assert.equal((await request('/api/state',{role:'Headmaster',method:'PUT',body:{data:current.data,revision:-1}})).status,409);
  assert.equal((await portal('Dean of studies',{action:'studentSave',termId:data.active,revision:current.revision,student:{code:'UAT-NEW',name:'<img data-attack="xss" src=x onerror="window.uatXss=1">',className:'S1A',phone:''}})).status,200);
  current=await state();const input={year:'UAT next year',name:'Term 1',max:60,date:new Date().toISOString().slice(0,10),mappings:current.data.classes.map(c=>({from:c.name,to:c.name})),repeaters:[]};
  assert.equal((await request('/api/promotions',{role:'Patron',method:'POST',body:{input,revision:current.revision,mode:'commit'}})).status,403);
  const promotion=await request('/api/promotions',{role:'Headmaster',method:'POST',body:{input,revision:current.revision,mode:'commit'}});assert.equal(promotion.status,200,JSON.stringify(promotion.data));assert.ok(promotion.data.data.terms[0].roster);
  const wallets=await request('/api/student-money',{role:'Patron'});assert.equal(wallets.data.wallets[0].balance,50);
 });
 // Headless browser checks use real isolated accounts and API responses, never the school's schema.
 await check('Real portal browser checks, scanning, camera capture, stored XSS and CSP enforcement',async()=>{
  browser=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--remote-debugging-port=9226','--user-data-dir='+process.cwd()+'/.local/security-browser','--no-first-run','--no-default-browser-check','about:blank'],{windowsHide:true,stdio:'ignore'});
  let targets;for(let i=0;i<100;i++){try{targets=await(await fetch('http://localhost:9226/json/list')).json();if(targets.some(t=>t.type==='page'))break}catch{}await new Promise(r=>setTimeout(r,200))}
  const ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl),pending=new Map(),browserErrors=[];let seq=0;
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}else if(m.method==='Runtime.exceptionThrown')browserErrors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text)};
  const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
  async function evaluate(expression){const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,allowUnsafeEvalBlockedByCSP:false});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value}
  async function wait(expression){for(let i=0;i<200;i++){if(await evaluate(expression))return;await new Promise(r=>setTimeout(r,200))}throw Error('Browser timeout: '+expression)}
  await call('Runtime.enable');await call('Page.enable');await call('Page.navigate',{url:base});await wait("!!document.querySelector('#authForm') && typeof render==='function'");
  for(const role of ['Headmaster','Head of discipline','Patron','Matron','Dean of studies','Teacher','Nurse','Supervisor','Parent'].filter(r=>process.env.SECURITY_FEATURE_CHECKS!=='camera-scan'||r!=='Supervisor')){
   const a=accounts[role];await evaluate(`(async()=>{const r=await api('/api/auth',{method:'POST',body:JSON.stringify(${JSON.stringify({email:a.email,password:a.password})})});await enter(r.user)})()`);
   assert.equal(await evaluate('identity.role'),a.role);
   if(role==='Headmaster'){
    // Exercise the actual QR decoder and card-image workflow with a generated test code.
    const matrix=new QRCodeWriter().encode(data.students[0].code,BarcodeFormat.QR_CODE,80,80,new Map()),bits=Array.from({length:80},(_,y)=>Array.from({length:80},(_,x)=>matrix.get(x,y)?1:0));
    await evaluate(`studentScan();(async()=>{const bits=${JSON.stringify(bits)},c=document.createElement('canvas');c.width=c.height=320;const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,320,320);x.fillStyle='black';bits.forEach((row,y)=>row.forEach((b,i)=>{if(b)x.fillRect(i*4,y*4,4,4)}));const blob=await new Promise(r=>c.toBlob(r,'image/png')),dt=new DataTransfer();dt.items.add(new File([blob],'test-card.png',{type:'image/png'}));const input=document.querySelector('[data-card-image]');input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}))})()`);
    await wait(`!!studentDetailResult && studentDetailResult.student.code===${JSON.stringify(data.students[0].code)} && !document.querySelector('#studentScanForm')`);
    assert.equal(await evaluate('studentDetailResult.student.photoUrl'),'/api/student-photo/123e4567-e89b-42d3-a456-426614174000.jpg');
    await evaluate(`studentForm(${JSON.stringify(data.students[0].code)});document.querySelector('[data-student-media=photo]').click()`);await wait('!!studentMediaSession && studentMediaSession.video.readyState>=2');await evaluate("document.querySelector('[data-student-media=capture]').click()");await wait("document.querySelector('[data-photo-status]').textContent.includes('Photo uploaded')");assert.equal(await evaluate('studentMediaSession'),null);
    await evaluate("modal.close();studentScan();document.querySelector('[data-student-media=scan]').click()");await wait('!!studentMediaSession && studentMediaSession.video.readyState>=2');await evaluate("modal.close()");await wait('studentMediaSession===null');
    await evaluate(`studentScan();document.querySelector('#studentScanForm input[name=code]').value=${JSON.stringify(data.students[0].code)};document.querySelector('#studentScanForm').requestSubmit()`);await wait("!document.querySelector('#studentScanForm')");await evaluate('modal.close()');
   }
   if(['Headmaster','Head of discipline','Patron','Matron'].includes(role)){await evaluate("directoryFilters={className:'',status:'',sort:'name'};page='students';render();document.querySelector('[data-directory-folder=\"S1A\"]').click()");assert.equal(await evaluate("!!document.querySelector('img[data-attack]')"),false);assert.equal(await evaluate("window.uatXss||0"),0);}
   if(role==='Supervisor')await evaluate("supervisorView='security';renderSupervisor()");
   await evaluate("(async()=>{await api('/api/auth',{method:'DELETE'});identity=null;clearPrivateWorkspace();auth()})()");
  }
  // DevTools-injected dynamic script elements are trusted by Chromium. Use parser-inserted
  // scripts in a srcdoc frame (which inherits the document CSP) and an actual DOM event handler.
  await evaluate("(async()=>{window.uatInline=0;const f=document.createElement('iframe');f.srcdoc='<script>parent.uatInline=1</scr'+'ipt>';await new Promise(r=>{f.onload=r;document.body.append(f)});f.remove();window.uatEvent=0;document.body.insertAdjacentHTML('beforeend','<img id=uat-event-probe src=/missing-uat-image onerror=\"window.uatEvent=1\">');await new Promise(r=>setTimeout(r,300));document.querySelector('#uat-event-probe').remove()})()");assert.equal(await evaluate('window.uatInline'),0);assert.equal(await evaluate('window.uatEvent'),0);assert.deepEqual(browserErrors,[]);
  await Promise.race([call('Browser.close').catch(()=>{}),new Promise(r=>setTimeout(r,1000))]);ws.close();
 });
 await check('Brute-force protection',async()=>{for(let i=0;i<21;i++){const r=await request('/api/auth',{method:'POST',body:{email:'unknown-user@example.invalid',password:'incorrect'}});assert.equal(r.status,i<20?401:429)}});
 const after=await raw`SELECT school_id,revision,data FROM imy_school ORDER BY school_id`;assert.equal(createHash('sha256').update(JSON.stringify(after)).digest('hex'),baseline);
 const health=process.env.SECURITY_FEATURE_CHECKS==='camera-scan'?{data:{summary:null}}:await request('/api/supervisor',{role:'Supervisor'});await fs.writeFile('.local/release/integration-results.json',JSON.stringify({testedAt:new Date().toISOString(),scope:process.env.SECURITY_FEATURE_CHECKS||'full',isolationVerified:true,productionSchoolUnchanged:true,results,performance:health.data.summary,externalServices:{sms:'Not sent during tests',photos:'Stored locally by the application'}},null,2));
 console.log('PASS public school records unchanged; isolated integration checks complete.');
}catch(e){await fs.writeFile('.local/release/integration-results.json',JSON.stringify({testedAt:new Date().toISOString(),schema,results,error:e.message},null,2));console.error(e);process.exitCode=1}
finally{if(server)server.kill();if(browser)browser.kill();if(created&&/^imy_uat_\d+_[a-f0-9]{6}$/.test(schema))await raw.query('DROP SCHEMA IF EXISTS "'+schema+'" CASCADE');await rawPool.end();}
