import {test} from 'node:test';
import assert from 'node:assert/strict';
import {seed} from './fixtures/school.mjs';
import {teachingAssignments,authorizeAcademicRows,academicPerformance} from '../lib/academics.mjs';
import {parseAcademicWorkbook} from '../public/academic-import.mjs';
import {createWallet,changeWallet,walletBalance} from '../lib/student-money.mjs';
import {disciplineTransfer} from '../lib/discipline-export.mjs';
const teacher={id:'t',name:'Teacher',role:'Teacher'},patron={id:'p',name:'Patron',role:'Patron',active:true},head={id:'h',name:'Headmaster',role:'Headmaster'},assignment=[{className:'S1A',subject:'Math'}];
test('teaching assignments validate real classes and reject duplicate subject/class pairs',()=>{
 assert.deepEqual(teachingAssignments(assignment,seed),assignment);
 assert.throws(()=>teachingAssignments([{className:'Unknown',subject:'Math'}],seed),/registered/);
 assert.throws(()=>teachingAssignments([...assignment,{className:'S1A',subject:'math'}],seed),/Duplicate/);
});
test('teachers cannot preview, enter or delete another subject or another class assessments',()=>{
 const row={studentCode:seed.students[0].code,subject:'Math',assessment:'Quiz',score:0,maximum:10};
 assert.equal(authorizeAcademicRows([row],seed,seed.terms[0],teacher,assignment)[0].score,0);
 for(const r of [{...row,subject:'Biology'},{...row,studentCode:seed.students[1].code}])assert.throws(()=>authorizeAcademicRows([r],seed,seed.terms[0],teacher,assignment),/permission/);
 assert.throws(()=>authorizeAcademicRows([row],seed,seed.terms[0],teacher,[]),/permission/);
 assert.doesNotThrow(()=>authorizeAcademicRows([{...row,subject:'Biology'}],seed,seed.terms[0],head,[]));
});
test('subject averages account for assessment maxima and missing data is not a zero mark',()=>{
 const students=[{code:'A',name:'Alice',className:'S1A'},{code:'B',name:'Bob',className:'S1A'},{code:'C',name:'Chris',className:'S1A'}];
 const r=academicPerformance(students,[{student_code:'A',subject:'Math',score:10,maximum:10},{student_code:'A',subject:'Math',score:0,maximum:30},{student_code:'A',subject:'Biology',score:50,maximum:100},{student_code:'B',subject:'Math',score:0,maximum:10}]);
 assert.equal(r.students[0].subjects[0].percentage,25);assert.equal(r.students[0].average,37.5);assert.equal(r.students[1].average,0);assert.equal(r.students[2].average,null);assert.equal(r.students[0].position,1);assert.equal(r.classes[0].average,18.75);assert.equal(r.classes[0].marked,2);
});
test('teacher workbooks resolve student names in class and preserve zero while skipping blank scores',()=>{
 const rows=parseAcademicWorkbook([['Name','Class','Score'],['Uwase Ariane','S1A',0],['Mugisha Kevin','S1B','']],{subject:'Math',assessment:'Quiz',maximum:20,students:seed.students});
 assert.equal(rows.length,1);assert.equal(rows[0].studentCode,seed.students[0].code);assert.equal(rows[0].score,0);
 const duplicate=[...seed.students,{...seed.students[0],code:'DUP',className:'S2A'}];
 assert.throws(()=>parseAcademicWorkbook([['Name','Score'],['Uwase Ariane',5]],{students:duplicate,subject:'Math',assessment:'Quiz',maximum:20}),/ambiguous/);
 assert.equal(parseAcademicWorkbook([['Name','Class','Score'],['Uwase Ariane','S1A',5]],{students:duplicate,subject:'Math',assessment:'Quiz',maximum:20})[0].studentCode,seed.students[0].code);
});
function wallet(){return createWallet({amount:1000,note:'Received from student',requestId:'request-001'},patron,seed.students[0],patron,'wallet','deposit-1')}
test('withdrawals allow an omitted or blank reason while preserving balance and note validation',()=>{
 for(const reason of [undefined,null,'','   ']){
  const next=changeWallet(wallet(),{action:'withdraw',amount:400,note:reason,requestId:'request-002'},patron,'withdraw');
  assert.equal(walletBalance(next),600);assert.equal(next.entries.at(-1).note,'');
 }
 assert.equal(changeWallet(wallet(),{action:'withdraw',amount:100,note:'  Collected  ',requestId:'request-002'},patron,'withdraw').entries.at(-1).note,'Collected');
 assert.throws(()=>changeWallet(wallet(),{action:'withdraw',amount:1001,requestId:'request-002'},patron,'withdraw'),/balance/);
 for(const reason of [123,'x'.repeat(1001)])assert.throws(()=>changeWallet(wallet(),{action:'withdraw',amount:1,note:reason,requestId:'request-002'},patron,'withdraw'),/reason/);
 assert.throws(()=>changeWallet(wallet(),{action:'deposit',amount:100,requestId:'request-002'},patron,'deposit'),/note/);
 assert.throws(()=>changeWallet(wallet(),{action:'correct',entryId:'deposit-1',amount:900,requestId:'request-002'},patron,'correct'),/note/);
});
test('student cash deposits and withdrawals conserve balance and retries do not duplicate money',()=>{
 const initial=wallet(),f={action:'withdraw',amount:400,note:'Student collected money',requestId:'request-002'},next=changeWallet(initial,f,patron,'withdraw-1');
 assert.equal(walletBalance(initial),1000);assert.equal(walletBalance(next),600);assert.equal(changeWallet(next,f,patron,'duplicate').entries.length,2);
 assert.throws(()=>changeWallet(next,{...f,amount:601,requestId:'request-003'},patron,'overdraft'),/balance/);
 for(const amount of ['',-1,0,1.5,'abc'])assert.throws(()=>changeWallet(next,{action:'deposit',amount,note:'Invalid',requestId:'request-004'},patron,'invalid'));
});
test('cash corrections append reversals and replacements without erasing original entries',()=>{
 const initial=wallet(),next=changeWallet(initial,{action:'correct',entryId:'deposit-1',amount:1200,note:'Corrected counted cash',requestId:'request-003'},patron,'correction');
 assert.equal(walletBalance(next),1200);assert.deepEqual(next.entries[0],initial.entries[0]);assert.equal(next.entries[1].reverses,'deposit-1');assert.equal(next.entries[2].replaces,'deposit-1');
 assert.throws(()=>changeWallet(next,{action:'correct',entryId:'deposit-1',amount:1500,note:'Again',requestId:'request-004'},patron,'again'),/uncorrected/);
 const withdrawn=changeWallet(initial,{action:'withdraw',amount:900,note:'Returned',requestId:'request-005'},patron,'withdraw-1');
 assert.throws(()=>changeWallet(withdrawn,{action:'correct',entryId:'deposit-1',amount:500,note:'Correction',requestId:'request-006'},head,'bad'),/balance/);
});
test('money custody permissions reject teachers, nurses and other custodians',()=>{
 for(const u of [{role:'Teacher'},{role:'Nurse'},{...patron,id:'other'}])assert.throws(()=>changeWallet(wallet(),{action:'deposit',amount:1,note:'Test',requestId:'request-002'},u,'x'),/permission/);
 assert.throws(()=>createWallet({amount:1,note:'Test',requestId:'request-001'},patron,seed.students[0],{...patron,id:'other'},'wallet','x'),/permission/);
 assert.equal(walletBalance(changeWallet(wallet(),{action:'deposit',amount:1,note:'Management received cash',requestId:'request-002'},head,'x')),1001);
});
test('class discipline exports include all students, decimal balances, individual filters and explicit scaling',()=>{
 const data=structuredClone(seed),t=data.terms[0];data.students.push({code:'NEW',name:'New Student',className:'S1A',phone:''});data.incidents.push({term:t.id,members:[data.students[0].code,'NEW'],points:2});
 const rows=disciplineTransfer(data,t,{className:'S1A',maximum:100})['Discipline S1A'];assert.equal(rows.length,3);assert.equal(rows.find(r=>r[0]===data.students[0].code)[3],30.3);assert.equal(rows.find(r=>r[0]===data.students[0].code)[5],75.75);
 assert.equal(disciplineTransfer(data,t,{code:'NEW'})['Discipline S1A'].length,2);assert.throws(()=>disciplineTransfer(data,t,{maximum:0}),/maximum/);
 t.roster=structuredClone(data.students);data.students[0].className='S2A';assert.equal(disciplineTransfer(data,t,{className:'S1A'})['Discipline S1A'].length,3);
});
