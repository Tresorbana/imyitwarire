import {test} from 'node:test';
import assert from 'node:assert/strict';
import {seed} from './fixtures/school.mjs';
import {prepareEnrollment} from '../lib/portal-school.mjs';
import {portalSheets} from '../lib/portal-reports.mjs';
const dos={id:'dos',name:'Dean',role:'Dean of studies'},student={code:'NEW-001',name:'New student',className:'S1A',phone:'+250780000001'};
test('DOS registration accepts explicit fields and preserves discipline records',()=>{
 const before=structuredClone(seed),next=prepareEnrollment(before,{action:'studentSave',termId:'term1',student,incidents:[{points:99}],school:{name:'Forged'}},dos);
 assert.equal(next.students.length,before.students.length+1);assert.deepEqual(next.students.at(-1),{...student,photoUrl:'',attendance:'At school',supportNote:''});assert.deepEqual(next.incidents,before.incidents);assert.deepEqual(next.school,before.school);assert.deepEqual(before,seed);
 for(const role of ['Parent','Teacher','Patron','Matron'])assert.throws(()=>prepareEnrollment(seed,{action:'studentSave',termId:'term1',student},{role}),/permission/);
});
test('imports reject duplicates, unknown classes and invalid phone numbers without partial enrollment',()=>{
 const f={action:'studentPreview',termId:'term1',rows:[student]};assert.equal(prepareEnrollment(seed,f,dos).students.at(-1).code,student.code);
 assert.throws(()=>prepareEnrollment(seed,{...f,rows:[student,student]},dos),/duplicate/);assert.throws(()=>prepareEnrollment(seed,{...f,rows:[{...student,className:'Unknown'}]},dos),/registered class/);assert.throws(()=>prepareEnrollment(seed,{...f,rows:[{...student,phone:'letters'}]},dos),/phone/);assert.equal(seed.students.length,3);
});
test('edits retain codes; transfers record reasons and preserve past incident membership',()=>{
 const before=structuredClone(seed);before.incidents.push({id:'past',members:[before.students[0].code],className:'S1A',term:'term1',points:4,signed:false});
 const s=before.students[0],edit={action:'studentSave',termId:'term1',original:s.code,student:{...s,name:'Updated name'}};assert.equal(prepareEnrollment(before,edit,dos).students[0].name,'Updated name');
 assert.throws(()=>prepareEnrollment(before,{...edit,student:{...s,className:'S1B'}},dos),/Transfer/);
 const next=prepareEnrollment(before,{action:'studentTransfer',termId:'term1',codes:[s.code],destination:'S1B',reason:'Enrollment correction'},dos);
 assert.equal(next.students[0].className,'S1B');assert.deepEqual(next.incidents,before.incidents);assert.equal(next.moves.at(-1).staff,'Dean');assert.equal(next.moves.at(-1).reason,'Enrollment correction');
});
test('classes can be added and assigned without changing term baselines or archived records',()=>{
 const next=prepareEnrollment(seed,{action:'classSave',termId:'term1',class:{name:'S3A',level:'Senior 3',patron:'Assigned Matron'}},dos);assert.equal(next.classes.at(-1).patron,'Assigned Matron');assert.deepEqual(next.terms,seed.terms);
 const archived=structuredClone(seed);archived.terms[0].roster=structuredClone(seed.students);archived.terms.push({id:'open',name:'New',year:'2027',max:60,bases:{}});
 assert.throws(()=>prepareEnrollment(archived,{action:'studentSave',termId:'term1',student},dos),/open term/);
});
test('report sheets respect permitted student, class, status and date filters',()=>{
 const p={students:[{code:'A',name:'Child A',className:'S1A',incidents:[{date:'2026-02-01',termName:'Term 1',category:'Late',points:4,maximum:40,signed:true}]}],marks:[{student_code:'A',subject:'Math',assessment:'Exam',score:30,maximum:40},{student_code:'UNLINKED',subject:'Secret'}],comments:[{student_code:'UNLINKED',body:'Private'},{student_code:'A',body:'Family context',created_at:'2026-02-02',author:'Family',reviewed:false}],reports:[{student_code:'A',incident_date:'2026-02-01',category:'Late',status:'pending'},{student_code:'A',incident_date:'2026-03-01',category:'Other',status:'dismissed'}]};
 const family=portalSheets(p,'Parent');assert.equal(family['Academic marks'].length,2);assert.equal(family['Family conversations'].length,2);assert.ok(!JSON.stringify(family).includes('UNLINKED'));
 assert.equal(portalSheets(p,'Teacher',{from:'2026-02-01',to:'2026-02-28',status:'pending'})['My incident reports'].length,2);
 assert.equal(portalSheets(p,'Teacher',{className:'Unknown'})['My incident reports'].length,1);assert.throws(()=>portalSheets(p,'Parent',{from:'2027-01-01',to:'2026-01-01'}),/date range/);
});
