import {validDate} from './request-validation.mjs';
import {isDiscipline,requireRole} from './access.mjs';
export const canCare=u=>isDiscipline(u)||u?.role==='Nurse';
const text=(v,max)=>typeof v==='string'&&!!v.trim()&&v.length<=max;
function time(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?/.test(v)||!validDate(v.slice(0,10))||!/(Z|[+-]\d{2}:\d{2})$/.test(v)||!Number.isFinite(Date.parse(v)))throw Error('Enter a valid date and time.');return new Date(v).toISOString();}
export function careReminder(r,now=new Date()){
 if(r.kind==='home'&&r.status==='departed')return new Date(r.expectedReturn)<now?'Overdue return':'Away from school';
 if(r.kind==='visit'&&r.status==='scheduled'&&new Date(r.scheduledAt)<=now)return 'Appointment due';
 if(r.kind==='home'&&r.status==='pending')return 'Awaiting approval';
 return '';
}
export function createCare(f,u,data,id,now=new Date()){
 requireRole(canCare(u));
 const t=data.terms.find(t=>t.id===(f.termId||data.active));if(!t||t.roster)throw Error('Create requests in the open term.');
 const s=data.students.find(s=>s.code===f.code);if(!s||!['visit','home'].includes(f.kind)||!text(f.reason,1000))throw Error('Choose a student, request type and reason.');
 const r={id,termId:t.id,kind:f.kind,code:s.code,studentName:s.name,className:s.className,reason:f.reason.trim(),status:f.kind==='visit'?'scheduled':'pending',createdAt:now.toISOString(),events:[]};
 if(r.kind==='visit')r.scheduledAt=time(f.scheduledAt);
 else{r.plannedDeparture=time(f.plannedDeparture);r.expectedReturn=time(f.expectedReturn);if(r.expectedReturn<=r.plannedDeparture)throw Error('Expected return must be after departure.');if(!text(f.contact,200))throw Error('Record a guardian contact or collection arrangement.');r.contact=f.contact.trim();}
 r.events.push({action:'created',by:u.name,actorId:u.id,at:now.toISOString()});return r;
}
export function transitionCare(old,f,u,now=new Date()){
 requireRole(canCare(u));const r=structuredClone(old),discipline=isDiscipline(u);
 const visit={arrive:['scheduled','arrived'],complete:['arrived','completed'],cancel:['scheduled','cancelled']};
 const home={approve:['pending','approved'],deny:['pending','denied'],depart:['approved','departed'],return:['departed','returned'],cancel:['pending','cancelled']};
 const transition=r.kind==='home'&&f.action==='cancel'&&r.status==='approved'?['approved','cancelled']:(r.kind==='visit'?visit:home)[f.action];
 if(!transition||r.status!==transition[0])throw Error('This action is no longer available. Refresh the record.');
 if(r.kind==='home')requireRole(discipline||f.action==='cancel'&&r.events[0].actorId===u.id);
 if(f.action==='complete'){requireRole(u.role==='Nurse');if(!['Return to class','Rest at school','Home leave recommended'].includes(f.outcome))throw Error('Choose a visit outcome.');r.outcome=f.outcome;r.completedAt=now.toISOString();r.confirmedBy=u.name;}
 if(['approve','deny','cancel'].includes(f.action)&&!text(f.note,1000))throw Error('Add a decision or cancellation note.');
 if(f.action==='arrive')r.arrivedAt=now.toISOString();
 if(f.action==='depart'){if(!text(f.collectedBy,200))throw Error('Record who collected the student or the agreed departure arrangement.');r.departedAt=now.toISOString();r.collectedBy=f.collectedBy.trim();}
 if(f.action==='return')r.returnedAt=now.toISOString();
 r.status=transition[1];r.events.push({action:f.action,by:u.name,actorId:u.id,at:now.toISOString(),note:typeof f.note==='string'?f.note.trim().slice(0,1000):''});return r;
}
