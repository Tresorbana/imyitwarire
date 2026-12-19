import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const base='http://localhost:3000';
async function login(prefix){const r=await fetch(base+'/api/auth',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify({email:prefix+'@demo.school',password:process.env.SEED_DEMO_PASSWORD})});assert.equal(r.status,200,await r.clone().text());return r.headers.get('set-cookie').split(';')[0]}
assert.equal((await fetch(base+'/api/state')).status,401);
const cookie=await login('headmaster');const headers={Cookie:cookie,'Content-Type':'application/json',Origin:base};
const state=await (await fetch(base+'/api/state',{headers})).json();assert.ok(state.data.school.name);assert.equal(state.data.terms[0].max,40);
const save=await fetch(base+'/api/state',{method:'PUT',headers,body:JSON.stringify(state)});assert.equal(save.status,200,await save.clone().text());const saved=await save.json();assert.equal(saved.revision,state.revision+1);assert.deepEqual(saved.data,state.data);
const r=await fetch(base+'/api/reports',{method:'POST',headers,body:JSON.stringify({termId:state.data.active,type:'term',filters:{}})});assert.equal(r.status,200,await r.clone().text());const pdf=Buffer.from(await r.arrayBuffer());assert.equal(pdf.subarray(0,5).toString(),'%PDF-');await fs.mkdir('.local/qa',{recursive:true});await fs.writeFile('.local/qa/term-report.pdf',pdf);
const patronCookie=await login('patron'),patronHeaders={...headers,Cookie:patronCookie};
assert.equal((await fetch(base+'/api/staff',{headers:patronHeaders})).status,403);
const unauthorized=structuredClone(state.data);unauthorized.school.name='Forged profile';
assert.equal((await fetch(base+'/api/state',{method:'PUT',headers:patronHeaders,body:JSON.stringify({data:unauthorized,revision:saved.revision})})).status,400);
assert.equal((await fetch(base+'/api/state',{method:'PUT',headers,body:JSON.stringify({data:state.data,revision:-1})})).status,409);
assert.equal((await fetch(base+'/api/reports',{method:'POST',headers:patronHeaders,body:JSON.stringify({type:'staff',termId:state.data.active})})).status,403);
const disciplineCookie=await login('discipline'),disciplineHeaders={...headers,Cookie:disciplineCookie};
const team=await (await fetch(base+'/api/staff?termId='+state.data.active,{headers:disciplineHeaders})).json();assert.ok(team.every(s=>['Patron','Matron'].includes(s.role)));assert.ok(team.every(s=>Number.isInteger(s.incidents)));
for(const type of ['staff','codebook']){const response=await fetch(base+'/api/reports',{method:'POST',headers:disciplineHeaders,body:JSON.stringify({type,termId:state.data.active})});assert.equal(response.status,200,await response.clone().text());assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0,5).toString(),'%PDF-')}
const sourceNames=[...new Set(state.data.students.map(s=>s.className))];
if(sourceNames.length){const input={year:'Preview only',name:'Preview only',max:60,date:'2026-01-01',mappings:sourceNames.map(from=>({from,to:from})),repeaters:[]};const preview=await fetch(base+'/api/promotions',{method:'POST',headers,body:JSON.stringify({input,revision:saved.revision,mode:'preview'})});assert.equal(preview.status,200,await preview.clone().text());assert.ok((await preview.json()).summary.rows.length);const after=await (await fetch(base+'/api/state',{headers})).json();assert.equal(after.revision,saved.revision);assert.deepEqual(after.data,saved.data);assert.equal((await fetch(base+'/api/promotions',{method:'POST',headers:patronHeaders,body:JSON.stringify({input,revision:saved.revision,mode:'preview'})})).status,403)}
for(const c of [cookie,patronCookie,disciplineCookie])await fetch(base+'/api/auth',{method:'DELETE',headers:{...headers,Cookie:c}});
console.log('API smoke passed: PostgreSQL save, role scopes, staff/codebook PDFs, promotion preview without writes, conflict handling. No student records changed or messages sent.');
