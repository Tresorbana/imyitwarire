import {test} from 'node:test';
import assert from 'node:assert/strict';
import {seed} from './fixtures/school.mjs';
import {createCare,transitionCare,careReminder,canCare} from '../lib/student-care.mjs';
import {accountFields} from '../lib/account-fields.mjs';
import {isDiscipline,canAcademics} from '../lib/access.mjs';
const nurse={id:'n',name:'Nurse A',role:'Nurse'},officer={id:'p',name:'Patron',role:'Patron'},now=new Date('2026-11-24T08:00:00Z');
const visit={kind:'visit',code:seed.students[0].code,reason:'Student requested a nurse visit',scheduledAt:'2026-11-24T10:00:00+02:00'};
const home={kind:'home',code:seed.students[0].code,reason:'Family appointment',plannedDeparture:'2026-11-24T10:00:00+02:00',expectedReturn:'2026-11-25T08:00:00+02:00',contact:'Guardian +250780000001 will collect'};
test('nurse can be appointed without receiving discipline or academic permissions',()=>{
 assert.equal(accountFields({role:'Nurse'},seed).deductionLimit,null);assert.ok(canCare(nurse));assert.equal(isDiscipline(nurse),false);assert.equal(canAcademics(nurse),false);
 for(const role of ['Teacher','Parent','Dean of studies']){assert.equal(canCare({role}),false);assert.throws(()=>createCare(visit,{role},seed,'v',now),/permission/);}
});
test('only the nurse can digitally confirm an attended visit, with immutable actor and time history',()=>{
 const r=createCare(visit,officer,seed,'v',now);assert.equal(r.status,'scheduled');
 assert.throws(()=>transitionCare(r,{action:'complete',outcome:'Return to class'},nurse,now),/no longer/);
 const arrived=transitionCare(r,{action:'arrive'},officer,now);assert.equal(r.status,'scheduled');
 assert.throws(()=>transitionCare(arrived,{action:'complete',outcome:'Return to class'},officer,now),/permission/);
 const completed=transitionCare(arrived,{action:'complete',outcome:'Return to class',confirmedBy:'Forged'},nurse,now);
 assert.equal(completed.confirmedBy,nurse.name);assert.equal(completed.completedAt,now.toISOString());assert.equal(completed.events.length,3);assert.equal(completed.events.at(-1).actorId,nurse.id);
 assert.throws(()=>transitionCare(completed,{action:'arrive'},nurse,now),/no longer/);
});
test('home leave requires discipline approval, records departure and clears overdue reminder on return',()=>{
 const before=structuredClone(seed),r=createCare(home,nurse,seed,'h',now);assert.equal(r.status,'pending');assert.equal(careReminder(r,now),'Awaiting approval');
 assert.throws(()=>transitionCare(r,{action:'approve',note:'Approved'},nurse,now),/permission/);
 assert.throws(()=>transitionCare(r,{action:'depart',collectedBy:'Guardian'},officer,now),/no longer/);
 const approved=transitionCare(r,{action:'approve',note:'Guardian contacted'},officer,now);
 assert.throws(()=>transitionCare(approved,{action:'depart'},officer,now),/collected/);
 const departed=transitionCare(approved,{action:'depart',collectedBy:'Guardian'},officer,now);
 assert.equal(careReminder(departed,now),'Away from school');assert.equal(careReminder(departed,new Date('2026-11-26T10:00:00Z')),'Overdue return');
 assert.throws(()=>transitionCare(departed,{action:'return'},nurse,now),/permission/);
 const returned=transitionCare(departed,{action:'return'},officer,now);assert.equal(careReminder(returned,new Date('2026-11-26T10:00:00Z')),'');assert.equal(returned.events.length,4);assert.equal(returned.collectedBy,'Guardian');assert.deepEqual(seed,before);
});
test('validates request times, contact, enrollment and archived terms before creating records',()=>{
 for(const change of [{expectedReturn:home.plannedDeparture},{plannedDeparture:'invalid'},{contact:''},{code:'unknown'},{reason:''}])assert.throws(()=>createCare({...home,...change},officer,seed,'h',now));
 assert.throws(()=>createCare({...visit,scheduledAt:'2026-11-24T10:00'},nurse,seed,'v',now),/date and time/);
 const archived=structuredClone(seed);archived.terms[0].roster=archived.students;assert.throws(()=>createCare(home,officer,archived,'h',now),/open term/);
});
test('cancelled and denied requests preserve history and cannot be used for departure',()=>{
 const r=createCare(home,nurse,seed,'h',now);assert.throws(()=>transitionCare(r,{action:'deny',note:''},officer,now),/note/);
 const denied=transitionCare(r,{action:'deny',note:'Rescheduled with guardian'},officer,now);assert.equal(denied.status,'denied');assert.throws(()=>transitionCare(denied,{action:'depart',collectedBy:'Guardian'},officer,now),/no longer/);
 const approved=transitionCare(r,{action:'approve',note:'Approved'},officer,now);assert.equal(transitionCare(approved,{action:'cancel',note:'No longer travelling'},officer,now).status,'cancelled');
 assert.throws(()=>transitionCare(r,{action:'cancel',note:'Cancel'},{...nurse,id:'different-nurse'},now),/permission/);
});
