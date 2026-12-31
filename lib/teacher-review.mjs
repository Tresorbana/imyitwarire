import {randomUUID} from 'node:crypto';
import {isDiscipline,requireRole} from './access.mjs';
import {validateChange} from './domain.mjs';
import {studentSummary} from './student-summary.mjs';
export function prepareTeacherDeduction(data,report,fields,u){
 requireRole(isDiscipline(u));
 if(!report||report.status!=='pending')throw Error('This report has already been reviewed.');
 const t=data.terms.find(t=>t.id===report.term_id);
 if(!t||t.roster)throw Error('Only reports in the open term can become deductions.');
 if(typeof fields.note!=='string'||!fields.note.trim()||fields.note.length>1000)throw Error('Add a review note of at most 1,000 characters.');
 const student=data.students.find(s=>s.code===report.student_code);if(!student)throw Error('Student no longer enrolled.');
 const before=studentSummary(data,t,student),next=structuredClone(data),incident={id:randomUUID(),term:t.id,scope:'student',target:student.code,className:student.className,category:report.category,notes:report.notes+'\nReview: '+fields.note.trim(),points:Number(fields.points),date:new Date(report.incident_date).toISOString().slice(0,10),members:[student.code],officer:u.name,signed:false,sourceReportId:report.id};
 next.incidents.unshift(incident);validateChange(data,next,u);
 return {next,incident,preview:{student:{code:student.code,name:student.name},category:incident.category,points:incident.points,before:before.balance,after:studentSummary(next,t,student),parentDrafts:next.notices.length-data.notices.length}};
}
