import {test} from 'node:test';
import assert from 'node:assert/strict';
import {seed} from './fixtures/school.mjs';
import {selectTermReportStudents,studentTermReportData,renderStudentTermPdf,canStudentTermReports,reportFilePart} from '../lib/student-term-report.mjs';
import {reportZip,crc32} from '../lib/report-zip.mjs';
test('term report preserves decimal conduct marks, subject averages, zero and missing marks',()=>{
 const data=structuredClone(seed),t=data.terms[0],s=data.students[0];data.incidents.push({id:'warning',term:t.id,date:'2026-01-01',category:'Warning',response:'Warning',points:0,notes:'Support',members:[s.code],signed:false});
 const marks=[{student_code:s.code,term_id:t.id,subject:'Math',assessment:'Quiz',score:15,maximum:20},{student_code:s.code,term_id:t.id,subject:'Science',assessment:'Test',score:0,maximum:10}];const report=studentTermReportData(data,t,s,marks);assert.equal(report.conduct.balance,32.3);assert.equal(report.academic.average,37.5);assert.equal(report.academic.subjects.length,2);assert.equal(report.incidents.length,1);assert.equal(studentTermReportData(data,t,data.students[1],marks).academic.average,null);
 assert.ok(Buffer.from(renderStudentTermPdf(report)).subarray(0,5).equals(Buffer.from('%PDF-')));
 const otherTerm={student_code:s.code,term_id:'different-term',subject:'Other term',assessment:'Test',score:100,maximum:100};assert.equal(studentTermReportData(data,t,s,[...marks,otherTerm]).academic.average,37.5);
});
test('archived report selection uses the historical roster and returns bounded, stable PDF batches',()=>{
 const data=structuredClone(seed),t=data.terms[0];t.roster=structuredClone(data.students);data.students[0].name='Changed current name';data.students[0].className='Different class';const one=selectTermReportStudents(data,t,{code:t.roster[0].code});assert.equal(one.students[0].name,'Uwase Ariane');assert.equal(one.students[0].className,'S1A');assert.throws(()=>selectTermReportStudents(data,t,{code:'other'}));assert.throws(()=>selectTermReportStudents(data,t,{offset:-1}));assert.throws(()=>selectTermReportStudents(data,t,{offset:1}));
 t.roster=Array.from({length:63},(_,i)=>({code:'CODE-'+String(i).padStart(3,'0'),name:'Student '+String(i).padStart(3,'0'),className:'S1A'}));assert.equal(selectTermReportStudents(data,t).students.length,50);assert.equal(selectTermReportStudents(data,t).nextOffset,50);const last=selectTermReportStudents(data,t,{offset:50});assert.equal(last.students.length,13);assert.equal(last.nextOffset,null);assert.equal(new Set([...selectTermReportStudents(data,t).students,...last.students].map(s=>s.code)).size,63);
});
test('term PDF and archive access stays with the school office and filenames cannot create paths',()=>{
 for(const role of ['Headmaster','Head of discipline','Patron','Matron','Dean of studies'])assert.equal(canStudentTermReports({role}),true);
 for(const role of ['Teacher','Parent','Nurse','Supervisor'])assert.equal(canStudentTermReports({role}),false);assert.equal(reportFilePart('../../test\r\n"Name'),'test-Name');
 const body=Buffer.from('123456789');assert.equal(crc32(body),0xcbf43926);const zip=reportZip([{name:'0001-student.pdf',bytes:body}]);assert.equal(zip.readUInt32LE(0),0x04034b50);assert.equal(zip.readUInt32LE(zip.length-22),0x06054b50);assert.ok(zip.includes(body));assert.throws(()=>reportZip([{name:'../student.pdf',bytes:body}]));
});
