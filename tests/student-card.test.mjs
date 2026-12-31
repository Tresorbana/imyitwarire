import {test} from 'node:test';
import assert from 'node:assert/strict';
import {studentCardCode} from '../public/student-card.mjs';
import {canScan} from '../lib/access.mjs';
test('student cards resolve existing codes without treating payloads as links or HTML',()=>{
 assert.equal(studentCardCode('  rca-26031\r\n'),'RCA-26031');assert.equal(studentCardCode('00123'),'00123');
 for(const payload of ['',null,'x'.repeat(41),'https://example.com/RCA-26031','javascript:alert(1)','<img src=x>','{"code":"RCA-26031"}','RCA\nOTHER'])assert.throws(()=>studentCardCode(payload));
});
test('card scanning retains discipline and DOS permissions without opening family, nurse or Supervisor access',()=>{
 for(const role of ['Headmaster','Head of discipline','Patron','Matron','Dean of studies'])assert.equal(canScan({role}),true);
 for(const role of ['Teacher','Nurse','Parent','Supervisor'])assert.equal(canScan({role}),false);
});
