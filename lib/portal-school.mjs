import {studentDetails} from './student-records.mjs';
import {validateChange} from './domain.mjs';
import {requireRole,canAcademics} from './access.mjs';
const text=(v,max)=>typeof v==='string'&&v.trim()&&v.trim().length<=max;
export function prepareEnrollment(data,f,u){
 requireRole(canAcademics(u));
 const next=structuredClone(data),t=next.terms.find(t=>t.id===f.termId);
 if(!t||t.roster)throw Error('Choose the open term to manage enrollment.');
 const student=r=>{
  const s={...studentDetails(r),code:String(r.code||'').trim().toUpperCase(),name:String(r.name||'').trim(),className:String(r.className||'').trim(),phone:String(r.phone||'').trim()};
  if(!text(s.code,40)||!text(s.name,120)||!next.classes.some(c=>c.name===s.className)||s.phone&&!/^\+?\d{8,15}$/.test(s.phone))throw Error('Check student name, code, registered class and parent phone (8–15 digits).');
  return s;
 };
 if(f.action==='studentSave'){
  const s=student(f.student||{}),existing=next.students.find(p=>p.code===s.code);
  if(f.original){if(f.original!==s.code||!existing)throw Error('Student codes cannot be changed.');if(existing.className!==s.className)throw Error('Use Transfer students to change an existing class.');Object.assign(existing,s);}
  else {if(existing)throw Error('This student code is already registered.');next.students.push(s);}
 }else if(f.action==='studentPreview'||f.action==='studentImport'){
  if(!Array.isArray(f.rows)||!f.rows.length||f.rows.length>2000)throw Error('Choose between 1 and 2,000 students.');
  const codes=new Set(next.students.map(s=>s.code));
  for(const [i,r] of f.rows.entries()){const s=student(r);if(codes.has(s.code))throw Error('Row '+(i+2)+': duplicate student code '+s.code);codes.add(s.code);next.students.push(s);}
 }else if(f.action==='classSave'){
  const c=f.class||{},name=String(c.name||'').trim(),level=String(c.level||'').trim(),patron=String(c.patron||'').trim();
  if(!text(name,30)||!text(level,80)||patron.length>120)throw Error('Enter a class name, level and valid staff assignment.');
  const existing=next.classes.find(c=>c.name===name);
  if(f.original){if(f.original!==name||!existing)throw Error('Existing class names cannot be changed.');Object.assign(existing,{level,patron});}
  else {if(existing)throw Error('Class already exists.');next.classes.push({name,level,patron});}
 }else if(f.action==='studentTransfer'){
  if(!Array.isArray(f.codes)||!f.codes.length||new Set(f.codes).size!==f.codes.length||!next.classes.some(c=>c.name===f.destination)||!text(f.reason,500))throw Error('Select students, a destination class and a transfer reason.');
  const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Kigali'}).format(new Date());
  for(const code of f.codes){const s=next.students.find(s=>s.code===code);if(!s)throw Error('Unknown student.');if(s.className===f.destination)throw Error(s.name+' is already in this class.');next.moves.push({code,from:s.className,to:f.destination,type:'Class transfer',date,term:t.id,reason:f.reason.trim(),staff:u.name});s.className=f.destination;}
 }else throw Error('Unknown enrollment operation.');
 // Only the explicit fields above are accepted. Apply the shared structural and
 // history validation; DOS never receives arbitrary discipline-write access.
 return validateChange(data,next,{...u,role:'Headmaster'});
}
