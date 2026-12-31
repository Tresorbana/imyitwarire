import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
function ui(role){
 const ctx=vm.createContext({identity:{role,id:'staff'},document:{addEventListener(){}},setInterval(){},esc:v=>String(v??''),table:(_h,rows)=>rows.flat().join(' '),show:html=>{ctx.html=html},modal:{classList:{add(){}}}});
 vm.runInContext(readFileSync('public/student-care.js','utf8'),ctx);return ctx;
}
const visit={id:'v',kind:'visit',code:'S001',studentName:'Student',className:'S1A',reason:'Visit',status:'completed',scheduledAt:'2026-11-24T08:00:00Z',completedAt:'2026-11-24T08:20:00Z',confirmedBy:'Nurse A',outcome:'Return to class',events:[{action:'complete',at:'2026-11-24T08:20:00Z',by:'Nurse A'}]};
test('digital visit proof names the confirming nurse, uses Kigali time and has no approve-leave action',()=>{
 const ctx=ui('Nurse');ctx.record=visit;vm.runInContext("careData={records:[record]};careView('v')",ctx);
 assert.match(ctx.html,/Visit confirmed digitally/);assert.match(ctx.html,/Nurse A/);assert.match(ctx.html,/10:20/);assert.ok(!ctx.html.includes('Approve leave'));
});
test('only the nurse sees completion control while office has home leave approval controls',()=>{
 for(const role of ['Nurse','Patron']){
  const ctx=ui(role);ctx.record={...visit,status:'arrived'};vm.runInContext("careData={records:[record]};careView('v')",ctx);
  assert.equal(ctx.html.includes('Confirm visit completed'),role==='Nurse');
  ctx.record={...visit,kind:'home',status:'pending',contact:'Guardian'};vm.runInContext("careData={records:[record]};careView('v')",ctx);
  assert.equal(ctx.html.includes('Approve leave'),role==='Patron');
 }
});
