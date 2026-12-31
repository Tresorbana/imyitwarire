import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {seed} from './fixtures/school.mjs';
import {validateChange,score} from '../lib/domain.mjs';
import {studentSummary} from '../lib/student-summary.mjs';
import {prepareEnrollment} from '../lib/portal-school.mjs';
import {photoUrl} from '../lib/student-records.mjs';
const officer={id:'patron',name:'Patron',role:'Patron',deductionLimit:1};
function warning(data,response='Warning',points=0){data.incidents.unshift({id:'warning',term:'term1',scope:'student',target:data.students[0].code,category:'Late arrival',notes:'Reminder and guidance',response,points,date:'2026-01-01',members:[],signed:false});return data;}
test('warnings and incident-only records preserve balances, history, acknowledgment and accurate notices',()=>{
 for(const response of ['Warning','Incident only']){
  const old=structuredClone(seed),next=warning(structuredClone(old),response);
  validateChange(old,next,officer);
  assert.equal(score(next,next.terms[0],next.students[0]),32.3);
  assert.equal(studentSummary(next,next.terms[0],next.students[0]).incidents,1);
  assert.equal(next.notices.length,1);
  assert.match(next.notices[0].message,/No marks deducted/);
  assert.match(next.notices[0].message,new RegExp(response));
  const changed=structuredClone(next);changed.incidents[0].signed=true;validateChange(next,changed,officer);
  assert.equal(changed.incidents[0].signedBy,'Patron');
 }
});
test('non-deduction responses cannot disguise deductions or negative marks',()=>{
 for(const points of [-1,1])assert.throws(()=>validateChange(seed,warning(structuredClone(seed),'Warning',points),officer));
 assert.throws(()=>validateChange(seed,warning(structuredClone(seed),'Forged',0),officer));
});
test('enrollment preview validates photos and attendance before changing any records',()=>{
 const fields={action:'studentPreview',termId:'term1',rows:[{name:'New student',code:'NEW',className:'S1A',photoUrl:'/api/student-photo/123e4567-e89b-42d3-a456-426614174000.jpg',attendance:'Absent'}]};
 const next=prepareEnrollment(seed,fields,{role:'Dean of studies'});
 assert.equal(next.students.at(-1).photoUrl,fields.rows[0].photoUrl);
 assert.equal(next.students.at(-1).attendance,'Absent');assert.equal(seed.students.length,3);
 for(const url of ['javascript:alert(1)','https://example.com/image.jpg','https://res.cloudinary.com/school/image/upload/p.jpg','/api/student-photo/not-a-uuid.jpg'])assert.throws(()=>photoUrl(url));
 assert.throws(()=>prepareEnrollment(seed,{...fields,rows:[{...fields.rows[0],attendance:'Unknown'}]},{role:'Dean of studies'}));
});
test('directory searches combined name and class, filters current suspensions and sorts marks',()=>{
 const node={addEventListener(){}};
 const ctx=vm.createContext({document:{querySelector:()=>node,addEventListener(){}},xmlText:v=>String(v??''),Intl,studentIndicator:()=>'',fixture:structuredClone(seed)});
 vm.runInContext(readFileSync('public/school.js','utf8').replace('window.__imyReady=startAccount();',''),ctx);
 vm.runInContext('data=fixture',ctx);
 assert.match(vm.runInContext("studentTable('Uwase S1A')",ctx),/1 students found/);
 assert.match(vm.runInContext("studentTable('Mugisha S1A')",ctx),/0 students found/);
 vm.runInContext("studentSanctions=[{student_code:'RCA-26031',kind:'Suspension',start_date:'2020-01-01',end_date:'2099-01-01'}];directoryFilters.status='Suspended'",ctx);
 let html=vm.runInContext("studentTable('')",ctx);assert.match(html,/Uwase Ariane/);assert.ok(!html.includes('Mugisha Kevin'));
 vm.runInContext("studentSanctions[0].end_date='2020-01-02'",ctx);assert.match(vm.runInContext("studentTable('')",ctx),/0 students found/);
 vm.runInContext("directoryFilters.status='';directoryFilters.className='S1B'",ctx);html=vm.runInContext("studentTable('')",ctx);assert.match(html,/Mugisha Kevin/);assert.ok(!html.includes('Uwase Ariane'));
});
test('temporary parent credentials open password replacement before any school records load',async()=>{
 const element={hidden:false,innerHTML:''};
 const shell={hidden:false,classList:{add(){}},querySelector:selector=>selector==='.mobile-sidebar-toggle'?{}:null};
 const ctx=vm.createContext({document:{querySelector:selector=>selector==='#accountScreen'?element:selector==='.shell'?shell:null,addEventListener(){}},window:{},MutationObserver:class{observe(){}},xmlText:String,parentFixture:{id:'parent',name:'Parent',email:'parent@school.rw',role:'Parent',mustChangePassword:true}});
 vm.runInContext(readFileSync('public/account.js','utf8'),ctx);
 await vm.runInContext('enter(parentFixture)',ctx);
 assert.match(element.innerHTML,/id="temporaryPassword"/);
 assert.match(element.innerHTML,/name="confirm"/);
 assert.ok(!element.innerHTML.includes('family portal'));
});
