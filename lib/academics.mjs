import {canAcademics,requireRole} from './access.mjs';
export function teachingAssignments(value,data){
 if(value==null)return [];
 if(!Array.isArray(value)||value.length>100)throw Error('Use at most 100 class and subject assignments.');
 const seen=new Set();return value.map(a=>{
  const className=String(a.className||'').trim(),subject=String(a.subject||'').trim();
  if(!data.classes.some(c=>c.name===className)||!subject||subject.length>80)throw Error('Choose a registered class and subject of up to 80 characters.');
  const key=className+'\0'+subject.toLowerCase();if(seen.has(key))throw Error('Duplicate teacher assignment.');seen.add(key);return {className,subject};
 });
}
export function permitsAssessment(u,assignments,student,subject){return canAcademics(u)||u?.role==='Teacher'&&assignments.some(a=>a.className===student?.className&&a.subject===subject);}
export function authorizeAcademicRows(rows,data,t,u,assignments){
 const roster=t.roster||data.students;
 for(const r of rows)requireRole(permitsAssessment(u,assignments,roster.find(s=>s.code===r.studentCode),r.subject));
 return rows;
}
const round=n=>Math.round((n+Number.EPSILON)*100)/100;
export function academicPerformance(students,marks){
 const result=students.map(s=>{
  const rows=marks.filter(r=>r.student_code===s.code),subjects=[...new Set(rows.map(r=>r.subject))].map(subject=>{
   const assessments=rows.filter(r=>r.subject===subject),score=assessments.reduce((n,r)=>n+Number(r.score),0),maximum=assessments.reduce((n,r)=>n+Number(r.maximum),0);
   return {subject,score:round(score),maximum:round(maximum),percentage:round(score/maximum*100),assessments:assessments.length};
  });
  return {code:s.code,name:s.name,className:s.className,subjects,assessments:rows.length,average:subjects.length?round(subjects.reduce((n,s)=>n+s.percentage,0)/subjects.length):null};
 });
 for(const s of result)s.position=s.average===null?null:1+result.filter(p=>p.className===s.className&&p.average!==null&&p.average>s.average).length;
 const classes=[...new Set(students.map(s=>s.className))].sort().map(className=>{
  const all=result.filter(s=>s.className===className),measured=all.filter(s=>s.average!==null);
  return {className,students:all.length,marked:measured.length,average:measured.length?round(measured.reduce((n,s)=>n+s.average,0)/measured.length):null};
 });
 return {students:result,classes,method:'Subject percentages use total score / total maximum. Overall average weights each recorded subject equally. Missing marks are excluded, not counted as zero; ranks reflect currently recorded subjects.'};
}
