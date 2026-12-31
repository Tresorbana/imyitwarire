import assert from 'node:assert/strict';
import {seed} from '../tests/fixtures/school.mjs';
import {academicPerformance} from '../lib/academics.mjs';
const targets=await(await fetch('http://localhost:9225/json/list')).json();
const ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl),pending=new Map(),errors=[];let seq=0;
await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text)};
const cdp=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
async function evaluate(expression){const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value}
async function until(expression){for(let i=0;i<120;i++){if(await evaluate(expression))return;await new Promise(r=>setTimeout(r,200))}throw Error('Timed out: '+expression)}
const marks=[{student_code:seed.students[0].code,subject:'Math',assessment:'Quiz',score:15,maximum:20}],assignments=[{className:'S1A',subject:'Math'},{className:'S1B',subject:'Biology'}];
const portal={school:seed.school,active:seed.active,terms:seed.terms.map(t=>({...t,archived:false})),students:seed.students,classes:seed.classes,assignments,marks,performance:academicPerformance(seed.students,marks),reports:[],comments:[],moves:[],offenses:seed.offenses};
try{
 await cdp('Runtime.enable');await cdp('Page.enable');
 await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('imy-language','en');window.qaSchool=${JSON.stringify(seed)};window.qaPortal=${JSON.stringify(portal)};window.qaWrites=[];const originalFetch=window.fetch;window.fetch=(url,options={})=>{if(!String(url).startsWith('/api/'))return originalFetch(url,options);const f=JSON.parse(options.body||'{}');qaWrites.push({url:String(url),f});let result={ok:true};if(url==='/api/auth')result={user:null};if(String(url).startsWith('/api/state'))result={data:qaSchool,revision:1};if(String(url).startsWith('/api/notices'))result={deliveries:[],configured:false};if(String(url).startsWith('/api/staff'))result=[];if(String(url).includes('counts=1'))result={reports:0,comments:0};else if(url==='/api/portal'&&!options.body)result=qaPortal;if(f.action==='academicPreview')result={rows:f.rows,count:f.rows.length};if(url==='/api/student-money')result=options.body?{ok:true,id:'wallet'}:window.qaMoney;if(url==='/api/reports')result={school:qaSchool.school,term:qaSchool.terms[0],sheets:{'Discipline S1A':[['Code','Name','Marks'],['RCA-26031','Uwase Ariane',32.3]]}};return Promise.resolve(new Response(JSON.stringify(result),{headers:{'Content-Type':'application/json'}}));};`});
 await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`
 window.qaParentData={issues:[],access:[],comments:[],students:qaSchool.students,incidents:[],whatsapp:{configured:false,noticeTemplateConfigured:false,weeklyTemplateConfigured:false,credentialTemplateConfigured:false}};window.qaStaff=[{id:'teacher',name:'Teacher',email:'teacher@school.rw',role:'Teacher',active:true,assignments:[{className:'S1A',subject:'Math'}],studentCodes:[]}];
 const firstFetch=window.fetch;window.fetch=(url,options={})=>{const f=JSON.parse(options.body||'{}');let result;if(String(url).startsWith('/api/staff')){qaWrites.push({url:String(url),f});result=options.body?{ok:true}:qaStaff;}
 if(url==='/api/parent-issues'){qaWrites.push({url:String(url),f});if(f.action==='create'){const expiresAt=new Date(Date.now()+Number(f.hours)*3600000).toISOString();const issue={id:'issue-test',student_code:f.code,title:f.title,message:f.message,kind:f.kind,status:'open',created_at:new Date().toISOString(),created_by_name:'Staff'};qaParentData.issues=[issue];qaParentData.access=[{id:'access-test',issue_id:issue.id,expires_at:expiresAt,name:f.recipientName,phone:f.phone,delivery_status:'manual',login:'family-test@temporary.invalid'}];result={ok:true,id:issue.id,credentials:{school:qaSchool.school.name,student:qaSchool.students.find(s=>s.code===f.code).name,login:'family-test@temporary.invalid',password:'mock-only-private-password',expiresAt},delivery:{status:'manual'}}}else if(f.action==='resolve'){qaParentData.issues[0].status='resolved';qaParentData.issues[0].resolution=f.resolution;qaParentData.access[0].revoked_at=new Date().toISOString();result={ok:true,id:f.id};}else result=qaParentData;}
 if(url==='/api/portal'&&qaPortal.limitedAccess&&window.qaParentExpired)return Promise.resolve(new Response(JSON.stringify({error:'Sign in required.'}),{status:401,headers:{'Content-Type':'application/json'}}));
 return result?Promise.resolve(new Response(JSON.stringify(result),{headers:{'Content-Type':'application/json'}})):firstFetch(url,options);};
 const realInterval=window.setInterval;window.setInterval=(callback,delay,...args)=>{if(delay===30000)window.qaParentPoll=callback;return realInterval(callback,delay,...args)};
 `});
 await cdp('Page.navigate',{url:'http://127.0.0.1:3010'});
 await until("!!document.querySelector('#authForm') && typeof moneyWorkspace==='function' && typeof marksGridSetup==='function'");
 await evaluate(`identity={id:'staff',name:'Staff',email:'staff@school.rw',role:'Headmaster'};data=structuredClone(qaSchool);revision=1;accountScreen.hidden=true;appShell.hidden=false;page='students';render();window.qaDownloads=[];download=(blob,name)=>qaDownloads.push({blob,name});`);
 assert.equal(await evaluate("/scan card|scan student|use camera/i.test(main.innerText)"),false);
 assert.equal(await evaluate("document.querySelectorAll('#studentList .class-folder-card').length"),3);
 await evaluate("document.querySelector('[data-directory-folder=\"S1A\"]').click()");
 assert.ok(await evaluate("document.querySelector('#studentList').innerText.includes('RCA-26031') && !document.querySelector('#studentList').innerText.includes('Mugisha Kevin')"));
 await evaluate("document.querySelector('[data-directory-folder=\"\"]').click()");
 assert.equal(await evaluate("document.querySelectorAll('#studentList .class-folder-card').length"),3);

 await evaluate("staffForm();modal.querySelector('[name=role]').value='Teacher';modal.querySelector('[name=role]').dispatchEvent(new Event('change',{bubbles:true}));modal.querySelector('[data-assignment-class]').value='S1A';modal.querySelector('[data-assignment-subject]').value='Math';");
 assert.deepEqual(await evaluate("readTeachingAssignments(modal.querySelector('form'))"),[{className:'S1A',subject:'Math'}]);
 assert.equal(await evaluate("modal.querySelector('[data-teaching-fields]').hidden"),false);
 await evaluate("modal.close();document.querySelector('[data-conduct-export=excel]').click()");
 await until("!!document.querySelector('#academicToolsDisciplineExport')");
 await evaluate("modal.querySelector('[name=maximum]').value=100;modal.querySelector('form').requestSubmit()");
 await until("qaDownloads.length===1");
 assert.equal(await evaluate("qaWrites.findLast(r=>r.url==='/api/reports').f.filters.maximum"),'100');
 assert.equal(await evaluate("qaDownloads[0].name"),'discipline-marks.xlsx');
 assert.ok(await evaluate("qaDownloads[0].blob.size>200"));
 await evaluate("identity.role='Teacher';portalData=structuredClone(qaPortal);renderPortal();");
 await evaluate("portalPage='students';renderPortal();document.querySelector('[data-work-folder=\"S1A\"]').click()");
 assert.ok(await evaluate("document.querySelector('#workspaceResults').innerText.includes('RCA-26031') && !document.querySelector('#workspaceResults').innerText.includes('Mugisha Kevin')"));
 await evaluate("document.querySelector('[data-work-folder=\"\"]').click()");

 assert.ok(await evaluate("!!document.querySelector('[data-work-page=marks]') && !!document.querySelector('[data-work-page=performance]')"));
 await evaluate("document.querySelector('[data-work-page=performance]').click()");
 assert.ok(await evaluate("main.innerText.includes('75%')"));
 await evaluate("officeStudentProfile('RCA-26031')");
 assert.ok(await evaluate("modal.innerText.includes('academic average') && modal.innerText.includes('Math')"));
 await evaluate("modal.close();marksGridSetup();modal.querySelector('[name=assessment]').value='Midterm';modal.querySelector('[name=maximum]').value=20;modal.querySelector('form').requestSubmit()");
 await until("!!document.querySelector('#marksGridEntry')");
 assert.equal(await evaluate("modal.querySelectorAll('input[type=number]').length"),1);
 await evaluate("modal.querySelector('input[type=number]').value=0;modal.querySelector('form').requestSubmit()");
 await until("!!document.querySelector('#marksGridCommit')");
 assert.equal(await evaluate("qaWrites.findLast(r=>r.f.action==='academicPreview').f.rows[0].subject"),'Math');
 assert.equal(await evaluate("qaWrites.findLast(r=>r.f.action==='academicPreview').f.rows[0].score"),'0');
 await evaluate("modal.close();uploadAcademic();modal.querySelector('[name=assessment]').value='Exam';modal.querySelector('[name=maximum]').value=40;const transfer=new DataTransfer();transfer.items.add(new File([workbook({Marks:[['Name','Class','Score'],['Uwase Ariane','S1A',0]]})],'marks.xlsx'));modal.querySelector('[name=file]').files=transfer.files;modal.querySelector('form').requestSubmit()");
 await until("!!document.querySelector('[data-portal=academicCommit]')");
 assert.equal(await evaluate("qaWrites.findLast(r=>r.f.action==='academicPreview').f.rows[0].studentCode"),'RCA-26031');
 assert.equal(Number(await evaluate("qaWrites.findLast(r=>r.f.action==='academicPreview').f.rows[0].score")),0);
 await evaluate(`modal.close();identity.role='Patron';window.qaMoney={school:qaSchool.school,students:qaSchool.students,staff:[{id:'staff',name:'Staff',role:'Patron'}],wallets:[{id:'wallet',code:'RCA-26031',custodianId:'staff',custodianName:'Staff',currency:'RWF',revision:2,balance:1000,entries:[{id:'deposit',type:'deposit',delta:1000,note:'Cash received',by:'Staff',at:'2026-11-26T08:00:00Z'}],history:[]}]};moneyData=qaMoney;page='money';render();`);
 await until("main.innerText.includes('1,000 RWF')");
 await evaluate("document.querySelector('[data-money=view]').click();modal.querySelector('[data-money=correct]').click()");
 assert.equal(await evaluate("modal.querySelector('[name=amount]').value"),'1000');
 await evaluate("modal.querySelector('[name=amount]').value=1200;modal.querySelector('[name=note]').value='Correct counted cash';modal.querySelector('form').requestSubmit()");
 await until("qaWrites.some(r=>r.url==='/api/student-money'&&r.f.action==='correct') && !document.querySelector('#moneyTransaction')");
 assert.equal(await evaluate("qaWrites.findLast(r=>r.url==='/api/student-money'&&r.f.action==='correct').f.revision"),2);
 assert.equal(await evaluate("qaWrites.findLast(r=>r.url==='/api/student-money'&&r.f.action==='correct').f.entryId"),'deposit');
 // No deposit account is created merely by opening a student's profile.
 await evaluate("modal.close();show('<button data-money-profile=\"RCA-26057\">Money</button>');modal.querySelector('[data-money-profile]').click()");
 await until("modal.innerText.includes('No money held for this student')");
 assert.equal(await evaluate("!!document.querySelector('#moneyTransaction')"),false);
 // Management can edit system user profiles including class/subject assignments.
 await evaluate("modal.close();identity.role='Headmaster';editStaff('teacher')");
 await until("!!document.querySelector('#staffEditForm')");
 await evaluate("modal.querySelector('[name=email]').value='updated@school.rw';modal.querySelector('form').requestSubmit()");
 await until("qaWrites.some(r=>r.url==='/api/staff/teacher'&&r.f.email==='updated@school.rw')");
 assert.deepEqual(await evaluate("qaWrites.findLast(r=>r.url==='/api/staff/teacher').f.assignments"),[{className:'S1A',subject:'Math'}]);
 await evaluate("page='parentIssues';render()");
 await until("!!document.querySelector('#parentIssuesRegister table')");
 await evaluate("document.querySelector('[data-parent-issue=create]').click()");
 await until("!!document.querySelector('#parentToolsCreate')");
 await evaluate("const f=modal.querySelector('form');f.elements.code.value='RCA-26031';f.elements.code.dispatchEvent(new Event('change',{bubbles:true}));f.elements.title.value='Please add context';f.elements.message.value='A message about this issue only';f.elements.recipientName.value='Guardian';f.elements.hours.value=24;f.requestSubmit()");
 await until("modal.innerText.includes('Temporary parent credentials')");
 assert.equal(await evaluate("qaWrites.findLast(r=>r.url==='/api/parent-issues'&&r.f.action==='create').f.hours"),'24');
 await evaluate("modal.querySelector('[data-parent-issue=view]').click()");
 assert.equal(await evaluate("parentInvitationShown"),null);
 await evaluate("window.qaFullPortal=qaPortal;qaPortal={limitedAccess:true,school:qaSchool.school,issue:qaParentData.issues[0],student:{name:qaSchool.students[0].name,className:'S1A'},expiresAt:qaParentData.access[0].expires_at,incident:null,comments:[]};identity={id:'family-test',role:'Parent',name:'Guardian',email:'family-test@temporary.invalid',parentAccess:{issueId:'issue-test',code:'RCA-26031',expiresAt:qaPortal.expiresAt,issueStatus:'open'}};portalData=qaPortal;modal.close();renderPortal()");
 assert.equal(await evaluate("!!document.querySelector('[data-work-page=marks]') || !!document.querySelector('[data-work-page=exports]')"),false);
 assert.ok(await evaluate("main.innerText.includes('Please add context') && !main.innerText.includes('Mugisha Kevin')"));
 await evaluate("document.querySelector('[data-auth=profile]').click()");
 assert.equal(await evaluate("modal.querySelector('[name=email]').readOnly"),true);
 await evaluate("modal.close();document.querySelector('#parentToolsComment [name=body]').value='My context';document.querySelector('#parentToolsComment').requestSubmit()");
 await until("qaWrites.some(r=>r.url==='/api/portal'&&r.f.action==='parentComment')");
 assert.equal(await evaluate("qaWrites.findLast(r=>r.f.action==='parentComment').f.body"),'My context');
 // Simulate the server rejecting a resolved or expired invitation while its page is open.
 await evaluate("window.qaParentExpired=true;qaParentPoll()");
 await until("identity===null && !!document.querySelector('#authForm')");
 assert.equal(await evaluate("main.innerHTML"),'');
 // Issue resolution remains available to discipline staff and records the note.
 await evaluate("window.qaParentExpired=false;identity={id:'staff',name:'Staff',role:'Headmaster',email:'staff@school.rw'};qaPortal=qaFullPortal;portalData=qaPortal;appShell.hidden=false;accountScreen.hidden=true;parentIssuesData=qaParentData;parentIssueView('issue-test');modal.querySelector('[data-parent-issue=resolve]').click();modal.querySelector('[name=resolution]').value='School issue addressed';modal.querySelector('form').requestSubmit()");
 await until("qaParentData.issues[0].status==='resolved'");
 assert.equal(await evaluate("!!qaParentData.access[0].revoked_at"),true);
 assert.deepEqual(errors,[]);
 console.log('Browser checks passed: class folder navigation and preserved student codes, no card scanning, teacher assignment form, discipline Excel export, assigned class sheet, name-based Excel import, profile performance, optional money accounts, system profile editing, issue invitations and access expiry. All writes mocked; no school or money records changed.');
}finally{ws.close()}
