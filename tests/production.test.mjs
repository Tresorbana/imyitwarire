import test from 'node:test';
import assert from 'node:assert/strict';
import {initialSchool} from '../lib/seed.mjs';
import {profileFields} from '../lib/profile.mjs';
import {parseAcademicWorkbook} from '../public/academic-import.mjs';
import {removePristineSamples} from '../lib/production.mjs';
import {seed} from './fixtures/school.mjs';
import {translateSheets} from '../lib/i18n.mjs';
const setup={SCHOOL_NAME:'Our school',ACADEMIC_YEAR:'2026',TERM_NAME:'Term A',TERM_MAXIMUM:'60'};
test('real setup requires explicit school configuration and starts without sample people or classes',()=>{
 assert.equal(initialSchool({}).school.name,'');assert.deepEqual(initialSchool({}).students,[]);
 assert.throws(()=>initialSchool({...setup,TERM_MAXIMUM:'NaN'}),/TERM_MAXIMUM/);
 const school=initialSchool(setup);assert.equal(school.school.name,'Our school');assert.equal(school.terms[0].max,60);assert.deepEqual(school.students,[]);assert.deepEqual(school.classes,[]);
});
test('profile validates credentials and accepts only self-editable fields',()=>{
 const input={name:' Alice ',email:' ALICE@SCHOOL.RW ',currentPassword:'existing password',password:'new password 123',role:'Headmaster',id:'another-person'};
 assert.deepEqual(profileFields(input),{name:'Alice',email:'alice@school.rw',currentPassword:'existing password',password:'new password 123'});
 assert.throws(()=>profileFields({...input,currentPassword:''}),/current password/);
 assert.throws(()=>profileFields({...input,password:'short'}),/12 to 128/);
 assert.throws(()=>profileFields({...input,email:'invalid'}),/email/);
});
test('subject-column reports import all subjects, skip empty scores and preserve zero',()=>{
 const rows=parseAcademicWorkbook([['Code','Name','Mathematics','Biology','Total'],['REAL-1','Alice',0,25,25],['REAL-2','Bob','',39,39]],{assessment:'Final',maximum:'60'});
 assert.equal(rows.length,3);assert.equal(rows[0].score,0);assert.deepEqual(rows.map(r=>r.subject),['Mathematics','Biology','Biology']);assert.ok(rows.every(r=>r.maximum==='60'&&r.assessment==='Final'));
 assert.throws(()=>parseAcademicWorkbook([['Code','Math'],['A',20]]),/assessment name and maximum/);
 assert.throws(()=>parseAcademicWorkbook([['Name','Math'],['Alice',20]],{assessment:'Exam',maximum:40}),/Code column/);
});
test('French and Kinyarwanda workbook headers support independent assessment maxima',()=>{
 assert.deepEqual(parseAcademicWorkbook([['Code','Matière','Évaluation','Note','Maximum'],['A','Physique','Examen',40,60]])[0],{studentCode:'A',subject:'Physique',assessment:'Examen',score:40,maximum:60});
 assert.equal(parseAcademicWorkbook([['Kode','Isomo','Isuzuma','Amanota','Maximum'],['A','Imibare','Ikizamini',0,40]])[0].score,0);
 assert.throws(()=>parseAcademicWorkbook([['Code','Subject','Score'],['A','Math',20]]),/Required columns/);
});
test('demo retirement removes untouched samples but refuses school and portal history',()=>{
 const before=structuredClone(seed),result=removePristineSamples(before);
 assert.equal(result.removed,true);assert.deepEqual(result.data.students,[]);assert.equal(result.data.school.name,'');assert.deepEqual(before,seed);
 assert.throws(()=>removePristineSamples(before,true),/history/);
 before.students[0].name='Real enrolled student';assert.throws(()=>removePristineSamples(before),/history/);
 const withIncident=structuredClone(seed);withIncident.incidents.push({id:'real-incident'});assert.throws(()=>removePristineSamples(withIncident),/history/);
 const real=initialSchool(setup);assert.equal(removePristineSamples(real).removed,false);
});
test('localized report headings preserve school-authored names and notes',()=>{
 const sheets={Students:[['Name','Status','Notes'],['Students','Pending','School']]};
 assert.deepEqual(translateSheets(sheets,'fr'),{'Élèves':[['Nom','Statut','Notes'],['Students','En attente','School']]});
 assert.equal(translateSheets(sheets,'rw').Abanyeshuri[0][0],'Izina');
 assert.deepEqual(translateSheets(sheets,'unknown'),sheets);
});
