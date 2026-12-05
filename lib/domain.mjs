import {validDate,safeKey} from './request-validation.mjs';
import {studentDetails} from './student-records.mjs';
import {isDeepStrictEqual} from 'node:util';
import {isDiscipline} from './access.mjs';
export const round=n=>Math.round((n+Number.EPSILON)*100)/100;
export function score(data,t,s){return round(Math.max(0,(t.bases[s.className]??t.max)-data.incidents.filter(c=>c.term===t.id&&c.members.includes(s.code)).reduce((n,c)=>n+c.points,0)))}
const equal=isDeepStrictEqual;
const demand=(ok,message)=>{if(!ok)throw Error(message)};
const text=(s,max=1000)=>typeof s==='string'&&s.trim().length>0&&s.length<=max;
const finite=n=>typeof n==='number'&&Number.isFinite(n);
export function validateChange(old,next,u){
 demand(isDiscipline(u),'Only discipline staff can change school discipline records.');
 const manager=['Headmaster','Head of discipline'].includes(u.role);
 for(const k of ['terms','students','incidents','moves','notices','offenses','classes'])demand(Array.isArray(next[k]),'Invalid '+k);
 if(!manager)for(const k of ['school','terms','students','moves','offenses','classes','templates','disciplinePolicy'])demand(equal(old[k],next[k]),'This change requires a school management role.');
 if(next.disciplinePolicy){const p=next.disciplinePolicy;demand(finite(p.warningPct)&&finite(p.reviewPct)&&p.reviewPct>=0&&p.reviewPct<=p.warningPct&&p.warningPct<=100&&Number.isInteger(p.repeatCount)&&p.repeatCount>=2,'Invalid support thresholds.');}
 demand(next.terms.filter(t=>!t.roster).length===1,'Exactly one term must remain open.');
 demand(new Set(next.terms.map(t=>t.id)).size===next.terms.length,'Duplicate term.');
 for(const t of next.terms){
  demand(text(t.id,80)&&text(t.name,80)&&text(t.year,40)&&finite(t.max)&&t.max>0&&t.max<=10000&&t.bases&&typeof t.bases==='object'&&!Array.isArray(t.bases),'Invalid term or maximum.');
  demand(Object.values(t.bases).every(n=>finite(n)&&n>=0&&n<=t.max),'Class marks must be within the term maximum.');
 }
 for(const t of old.terms){const n=next.terms.find(n=>n.id===t.id);demand(n,'Existing terms cannot be deleted.');if(t.roster)demand(equal(t,n),'Archived terms cannot be changed.');else if(n.roster){demand(equal(n.roster,old.students),'Archive must preserve the previous roster.');demand(equal({...t,roster:n.roster},n),'Archive must preserve term marks.')}}
 const newTerms=next.terms.filter(t=>!old.terms.some(p=>p.id===t.id));demand(newTerms.length<=1&&newTerms.every(t=>!t.roster),'Create one open term at a time; archived rosters cannot be invented.');
 const names=next.classes.map(c=>c.name);demand(new Set(names).size===names.length,'Duplicate class name.');
 for(const c of next.classes)demand(text(c.name,30)&&safeKey(c.name)&&typeof c.level==='string'&&c.level.length<=80&&typeof c.patron==='string'&&c.patron.length<=120,'Invalid class.');
 demand(new Set(next.students.map(s=>s.code)).size===next.students.length,'Duplicate student code.');
 for(const s of next.students){studentDetails(s);}
 for(const s of next.students)demand(text(s.name,120)&&text(s.code,40)&&names.includes(s.className)&&typeof s.phone==='string'&&(!s.phone||/^\+?\d{8,15}$/.test(s.phone)),'Invalid student, class or parent phone.');
 for(const s of old.students)demand(next.students.some(n=>n.code===s.code),'Student history cannot be deleted.');
 demand(next.school&&['name','location','phone','email','motto'].every(k=>typeof next.school[k]==='string'&&next.school[k].length<=200)&&text(next.school.name,160),'Invalid school profile.');
 demand(next.templates&&['SMS','WhatsApp'].every(k=>text(next.templates[k],1000)),'Both message templates are required.');
 demand(new Set(next.offenses.map(o=>o.name.toLowerCase())).size===next.offenses.length,'Offense names must be unique.');
 for(const o of next.offenses)demand(text(o.name,80)&&(o.points===null||(finite(o.points)&&o.points>0))&&(o.punishment===undefined||typeof o.punishment==='string'&&o.punishment.length<=500)&&(o.description===undefined||typeof o.description==='string'&&o.description.length<=1000),'Invalid offense or punishment.');
 for(const m of old.moves)demand(next.moves.some(n=>equal(m,n)),'Movement history cannot be changed.');
 for(const m of next.moves.filter(n=>!old.moves.some(m=>equal(m,n)))){demand(text(m.code,40)&&text(m.to,30)&&names.includes(m.to)&&['Promotion','Repeat year','Class transfer'].includes(m.type),'Invalid movement.');m.staff=u.name;}
 const open=next.terms.find(t=>!t.roster),oldIds=new Set(old.incidents.map(c=>c.id));
 for(const c of old.incidents){
  const n=next.incidents.find(n=>n.id===c.id);demand(n,'Incidents cannot be deleted.');
  if(!equal(c,n)){demand(c.term===open.id&&!c.signed&&n.signed===true,'Only open-term acknowledgments can be changed.');demand(u.deductionLimit==null||c.points<=u.deductionLimit,'This incident exceeds your authorized mark limit. Refer it to management.');demand(equal({...n,signed:c.signed,signedBy:c.signedBy,signedOn:c.signedOn},{...c,signedBy:c.signedBy,signedOn:c.signedOn}),'Recorded incidents cannot be edited.');n.signedBy=u.name;n.signedOn=new Date().toISOString().slice(0,10);}
 }
 demand(new Set(next.incidents.map(c=>c.id)).size===next.incidents.length,'Duplicate incident.');
 // Notice contents and recipient numbers are always derived on the server.
 next.notices=structuredClone(old.notices);
 const added=next.incidents.filter(c=>!oldIds.has(c.id));demand(added.length<=1,'Record one incident at a time.');
 for(const c of added){
  demand(u.deductionLimit==null||c.points<=u.deductionLimit,'Deduction exceeds your authorized mark limit. Refer it to management.');
  demand(text(c.id,80)&&c.term===open.id&&['student','class'].includes(c.scope)&&text(c.category,80)&&text(c.notes,2500)&&finite(c.points)&&c.points>=0&&c.points<=open.max,'Invalid incident or deduction.');
  demand(validDate(c.date)&&c.date<=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Kigali'}).format(new Date()),'Invalid incident date.');
  demand(c.response===undefined||['Deduction','Incident only','Warning'].includes(c.response),'Invalid incident response.');
  demand(!c.response||c.response==='Deduction'||c.points===0,'Incident-only reports and warnings cannot deduct marks.');
  const members=next.students.filter(s=>c.scope==='student'?s.code===c.target:s.className===c.target);demand(members.length,'Choose an enrolled student or class.');
  const before={...next,incidents:next.incidents.filter(n=>n.id!==c.id)};
  if(c.scope==='student')demand(c.points<=score(before,open,members[0]),'Deduction exceeds remaining student marks.');
  else {const shared=(open.bases[c.target]??open.max)-before.incidents.filter(n=>n.term===open.id&&n.scope==='class'&&n.target===c.target).reduce((n,i)=>n+i.points,0);demand(c.points<=round(shared),'Deduction exceeds remaining class marks.');}
  c.members=members.map(s=>s.code);c.className=members[0].className;c.officer=u.name;c.officerId=u.id;c.signed=false;delete c.signedBy;delete c.signedOn;
  for(const s of members.filter(s=>s.phone))for(const channel of ['SMS','WhatsApp']){
   const fields={student:s.name,class:s.className,points:c.points,incident:c.category,score:score(next,open,s),maximum:open.max,date:c.date};
   next.notices.unshift({id:c.id+':'+s.code+':'+channel,term:c.term,incident:c.id,date:c.date,className:s.className,code:s.code,name:s.name,phone:s.phone,channel,message:c.points===0?`${s.name} (${s.className}): ${c.response||'Incident only'} recorded for ${c.category} on ${c.date}. No marks deducted. Conduct balance: ${score(next,open,s)}/${open.max}.`:next.templates[channel].replace(/\{(\w+)\}/g,(whole,key)=>fields[key]??whole)});
  }
 }
 return next;
}
