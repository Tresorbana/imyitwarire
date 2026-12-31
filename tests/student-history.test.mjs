import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {seed} from './fixtures/school.mjs';
function workspace(){
 const node={addEventListener(){}};
 const ctx=vm.createContext({document:{querySelector:()=>node,addEventListener(){}},xmlText:s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),Intl});
 vm.runInContext(fs.readFileSync('public/school.js','utf8').replace('window.__imyReady=startAccount();',''),ctx);
 const d=structuredClone(seed);d.terms.push({id:'previous',year:'2025–2026',name:'Term 3',max:60,bases:{},roster:[]});
 d.incidents=[{date:'2026-01-02',term:'term1',members:['RCA-26031'],category:'Late arrival',points:4,scope:'student',className:'S1A',notes:'<script>unsafe</script>',officer:'Patron',signed:false},{date:'2025-09-01',term:'previous',members:['RCA-26031'],category:'Class disruption',points:2,scope:'class',className:'S1B',officer:'Matron',signed:true},{date:'2026-01-03',term:'term1',members:['OTHER'],category:'Unrelated incident',points:1}];
 ctx.fixture=d;vm.runInContext('data=fixture',ctx);return ctx;
}
test('scan profile history includes earlier terms and whole-class cases, newest first, with escaped notes',()=>{const ctx=workspace(),html=vm.runInContext("studentHistory('RCA-26031')",ctx);assert.match(html,/2 incidents/);assert.match(html,/2025–2026/);assert.match(html,/Term maximum: 60/);assert.match(html,/Whole class/);assert.match(html,/&lt;script&gt;/);assert.ok(!html.includes('Unrelated incident'));assert.ok(html.indexOf('2026-01-02')<html.indexOf('2025-09-01'))});
test('history supports selected-term filtering and a clear empty state',()=>{const ctx=workspace(),html=vm.runInContext("studentHistory('RCA-26031','current')",ctx);assert.match(html,/1 incident/);assert.ok(!html.includes('Class disruption'));assert.match(vm.runInContext("studentHistory('NO-INCIDENTS')",ctx),/No past incidents recorded across any term/)});
