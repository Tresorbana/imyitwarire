import {test} from 'node:test';
import assert from 'node:assert/strict';
import {seed} from './fixtures/school.mjs';
import {issueFields,parentAccessActive,scopedParentComment,credentialMessage} from '../lib/parent-issues.mjs';
import {parseAcademicWorkbook} from '../public/academic-import.mjs';
import {createWallet,changeWallet,walletBalance} from '../lib/student-money.mjs';
import {planPromotion} from '../lib/promotion.mjs';
import {portalSheets} from '../lib/portal-reports.mjs';
const now=new Date('2026-11-26T08:00:00Z'),parentScope={issueId:'issue-1',code:seed.students[0].code,issueStatus:'open',expiresAt:'2026-11-27T08:00:00Z'};
const invitation={code:seed.students[0].code,kind:'Comment requested',title:'School follow-up',message:'Please add your context.',recipientName:'Guardian',hours:72,phone:'+250780000001',delivery:'manual'};
test('parent invitations require a valid student, bounded expiry and an incident involving that student',()=>{
 const data=structuredClone(seed);data.incidents.push({id:'case',members:[data.students[0].code]});
 assert.equal(issueFields({...invitation,incidentId:'case'},data).incidentId,'case');
 assert.equal(issueFields({...invitation,kind:'Announcement'},data).incidentId,null);
 for(const fields of [{hours:0},{hours:169},{hours:1.5},{code:'unknown'},{recipientName:''},{incidentId:'unknown'},{code:data.students[1].code,incidentId:'case'}])assert.throws(()=>issueFields({...invitation,...fields},data));
 assert.throws(()=>issueFields({...invitation,phone:'not a number',delivery:'WhatsApp'},data),/phone/);
});
test('expiry and resolution end parent access independently of password changes or active sessions',()=>{
 assert.equal(parentAccessActive(parentScope,now),true);
 assert.equal(parentAccessActive(parentScope,new Date(parentScope.expiresAt)),false);
 assert.equal(parentAccessActive({...parentScope,issueStatus:'resolved'},now),false);
 assert.equal(parentAccessActive({...parentScope,revokedAt:now.toISOString()},now),false);
 assert.equal(parentAccessActive({...parentScope,expiresAt:'invalid'},now),false);
});
test('temporary parents can comment only on their invited issue and cannot export broader records',()=>{
 assert.deepEqual(scopedParentComment({body:'  Context from parent  '},parentScope,now),{body:'Context from parent',issueId:'issue-1',code:parentScope.code});
 for(const payload of [{body:'text',code:seed.students[1].code},{body:'text',issueId:'another-issue'},{body:''}])assert.throws(()=>scopedParentComment(payload,parentScope,now));
 assert.throws(()=>scopedParentComment({body:'Late comment'},{...parentScope,issueStatus:'resolved'},now),/resolved/);
 assert.throws(()=>portalSheets({limitedAccess:true},'Parent'),/limited/);
});
test('credential delivery includes a login and expiry without including the private issue message',()=>{
 const message=credentialMessage({school:'School',student:'Student',login:'family@example.invalid',password:'private-generated-password',expiresAt:parentScope.expiresAt,url:'https://school.example',message:'Private details'});
 assert.match(message,/Login: family@example.invalid/);assert.match(message,/when the issue is resolved/);assert.ok(!message.includes('Private details'));
});
test('marks upload accepts names without codes, including spreadsheets with an empty optional code column',()=>{
 const options={students:seed.students,subject:'Math',assessment:'Test',maximum:20,className:'S1A'};
 assert.equal(parseAcademicWorkbook([['Name','Score'],['Uwase   Ariane',0]],options)[0].studentCode,seed.students[0].code);
 assert.equal(parseAcademicWorkbook([['Code','Name','Class','Score'],['','Uwase Ariane','S1A',12]],options)[0].studentCode,seed.students[0].code);
 const long=parseAcademicWorkbook([['Name','Class','Subject','Assessment','Score','Maximum'],['Uwase Ariane','S1A','Math','Test',12,20]],options);assert.equal(long[0].score,12);
});
test('optional student money remains separate from enrollment and carries through a new school year',()=>{
 const manager={id:'h',name:'Headmaster',role:'Headmaster',active:true};
 const account=createWallet({amount:1000,note:'Cash held',requestId:'request-001'},manager,seed.students[0],manager,'wallet','deposit');
 const {next}=planPromotion(seed,{year:'2027-2028',name:'Term 1',max:60,date:'2026-11-26',repeaters:[],mappings:seed.classes.map(c=>({from:c.name,to:c.name==='S1A'?'S2A':c.name==='S1B'?'S2B':'S3A'}))},manager);
 assert.equal(next.students.length,seed.students.length);assert.equal(next.students.find(s=>s.code===account.code).className,'S2A');
 assert.equal(walletBalance(account),1000);assert.ok(!('termId' in account));assert.ok(!('year' in account));
 assert.equal(walletBalance(changeWallet(account,{action:'withdraw',amount:200,note:'Collected next year',requestId:'request-002'},manager,'withdraw')),800);
 assert.ok(!('wallet' in next.students[1]));assert.ok(!('money' in next.students[1]));
});
