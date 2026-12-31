import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readJson,validDate,validatePhotoBytes,validateJson} from '../lib/request-validation.mjs';
import {verify,hash} from '../lib/password.mjs';
import {seed} from './fixtures/school.mjs';
import {accountFields} from '../lib/account-fields.mjs';
import {validateChange} from '../lib/domain.mjs';
import {createCare} from '../lib/student-care.mjs';
const request=body=>new Request('http://localhost/api/test',{method:'POST',headers:{'Content-Type':'application/json'},body});
test('JSON requests reject malformed, scalar and prototype-polluting payloads',async()=>{
 for(const value of ['{','null','[]','1','{"__proto__":{"role":"Supervisor"}}','{"student":{"constructor":{"prototype":{"role":"Headmaster"}}}}'])await assert.rejects(readJson(request(value)));
 assert.equal(({}).role,undefined);assert.deepEqual(await readJson(request('{"name":"<script>alert(1)</script>"}')),{name:'<script>alert(1)</script>'});
});
test('request streaming and nesting are bounded even when Content-Length is omitted',async()=>{
 await assert.rejects(readJson(request(JSON.stringify({note:'x'.repeat(2000)})),100),/size limit/);
 let nested={};for(let i=0;i<35;i++)nested={value:nested};assert.throws(()=>validateJson(nested),/nesting/);
 await assert.rejects(readJson(new Request('http://localhost',{method:'POST',body:'{}'})),/application\/json/);
});
test('calendar validation rejects impossible dates while preserving leap days',()=>{
 for(const value of ['2026-02-30','2026-13-01','2026-04-31','2026-1-1','bad'])assert.equal(validDate(value),false);
 assert.equal(validDate('2024-02-29'),true);
 assert.throws(()=>createCare({kind:'visit',code:seed.students[0].code,reason:'Visit',scheduledAt:'2026-02-30T10:00:00Z'},{role:'Nurse'},seed,'test'),/date and time/);
});
test('image uploads verify bytes rather than trusting MIME or filename',()=>{
 assert.throws(()=>validatePhotoBytes(new TextEncoder().encode('<svg onload="alert(1)"></svg>'),'image/png'),/content/);
 assert.throws(()=>validatePhotoBytes(new Uint8Array([255,216,255,1]),'image/png'),/content/);
 assert.doesNotThrow(()=>validatePhotoBytes(new Uint8Array([255,216,255,1]),'image/jpeg'));
});
test('invalid or revoked password hashes fail safely without throwing',()=>{
 for(const value of [undefined,null,'revoked','a:b','0'.repeat(32)+':invalid'])assert.equal(verify('password',value),false);
 const digest=hash('a valid school password');assert.equal(verify('a valid school password',digest),true);assert.equal(verify('wrong password',digest),false);
});
test('Supervisor cannot be granted through ordinary account management or discipline writes',()=>{
 assert.throws(()=>accountFields({role:'Supervisor'},seed),/valid account role/);
 assert.throws(()=>validateChange(seed,structuredClone(seed),{role:'Supervisor'}),/Only discipline/);
});
test('reserved class names and invented archived terms are rejected',()=>{
 const old=structuredClone(seed),next=structuredClone(old);next.classes.push({name:'__proto__',level:'Test',patron:''});assert.throws(()=>validateChange(old,next,{role:'Headmaster'}),/class/);
 const fake=structuredClone(old);fake.terms.push({id:'forged',name:'Forged archive',year:'2025',max:40,bases:{},roster:[]});assert.throws(()=>validateChange(old,fake,{role:'Headmaster'}),/archived rosters/);
});
