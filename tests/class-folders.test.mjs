import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {seed} from './fixtures/school.mjs';
import {parseAcademicWorkbook} from '../public/academic-import.mjs';
function workspace(){
 const node={addEventListener(){}};
 const ctx=vm.createContext({document:{querySelector:()=>node,addEventListener(){}},xmlText:v=>String(v??''),icon:()=>'',Intl,studentIndicator:()=>'',fixture:structuredClone(seed)});
 vm.runInContext(fs.readFileSync('public/school.js','utf8').replace('window.__imyReady=startAccount();',''),ctx);
 vm.runInContext('data=fixture',ctx);return ctx;
}
test('discipline class folders open only their enrolled students and preserve record codes',()=>{
 const ctx=workspace();let html=vm.runInContext("studentTable('')",ctx);
 assert.match(html,/data-directory-folder="S1A"/);assert.match(html,/Open folder/);assert.ok(!html.includes('Uwase Ariane'));
 vm.runInContext("directoryFilters.className='S1A'",ctx);html=vm.runInContext("studentTable('')",ctx);
 assert.match(html,/Uwase Ariane/);assert.match(html,/RCA-26031/);assert.ok(!html.includes('Mugisha Kevin'));assert.match(html,/All classes/);
 assert.equal(vm.runInContext("find('RCA-26031').code",ctx),'RCA-26031');
});
test('portal class folders keep class membership separate and show student codes inside',()=>{
 const ctx=workspace();ctx.identity={role:'Teacher'};ctx.portalData={students:structuredClone(seed.students),classes:structuredClone(seed.classes),terms:seed.terms.map(t=>({...t,archived:false})),active:seed.active};
 vm.runInContext(fs.readFileSync('public/portal-workspace.js','utf8'),ctx);
 let html=vm.runInContext('pStudentTable()',ctx);assert.match(html,/data-work-folder="S1B"/);assert.ok(!html.includes('Mugisha Kevin'));
 vm.runInContext("portalClass='S1B'",ctx);html=vm.runInContext('pStudentTable()',ctx);
 assert.match(html,/Mugisha Kevin/);assert.match(html,/RCA-26042/);assert.ok(!html.includes('Uwase Ariane'));
});
test('name-based marks imports resolve existing codes without changing student records',()=>{
 const students=structuredClone(seed.students),before=structuredClone(students);
 const rows=parseAcademicWorkbook([['Name','Class','Score'],['Uwase Ariane','S1A',18]],{students,subject:'Math',assessment:'Exam',maximum:20});
 assert.equal(rows[0].studentCode,'RCA-26031');assert.deepEqual(students,before);
});
