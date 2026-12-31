import {monitored} from '../../../lib/http-monitor.mjs';
import {readJson} from '../../../lib/request-validation.mjs';
import {user,originCheck,jsonError} from '../../../lib/auth.mjs';
import {db} from '../../../lib/db.mjs';
import {academicPerformance} from '../../../lib/academics.mjs';
import {canStudentTermReports,selectTermReportStudents,studentTermReportData,renderStudentTermPdf,reportFilePart} from '../../../lib/student-term-report.mjs';
import {reportZip} from '../../../lib/report-zip.mjs';
export const runtime='nodejs';
export const maxDuration=60;
async function postHandler(req){try{
 originCheck(req);const actor=await user();if(!actor)return Response.json({error:'Sign in required.'},{status:401});if(!canStudentTermReports(actor))return Response.json({error:'School office role required for student term reports.'},{status:403});
 const input=await readJson(req,16000);if(typeof input.termId!=='string'||input.termId.length>100||!['pdf','zip'].includes(input.format)||input.format==='pdf'&&!input.code||input.format==='zip'&&input.code)throw Error('Choose a term and one student PDF or a ZIP batch.');
 const sql=db(),[record]=await sql`SELECT data FROM imy_school WHERE school_id=${actor.schoolId}`,data=record.data,term=data.terms.find(t=>t.id===input.termId);if(!term)throw Error('Term not found.');
 const selected=selectTermReportStudents(data,term,input),marks=await sql`SELECT student_code,subject,assessment,score,maximum,term_id FROM imy_academics WHERE school_id=${actor.schoolId} AND term_id=${term.id} ORDER BY subject,assessment`,performance=academicPerformance(term.roster||data.students,marks),generatedAt=new Date();
 const files=[];let size=0;for(const [index,student]of selected.students.entries()){const bytes=renderStudentTermPdf(studentTermReportData(data,term,student,marks,performance),{preparedBy:actor.name,generatedAt});size+=bytes.length;if(size>25*1024*1024)throw Error('This report batch is too large. Download individual student reports instead.');files.push({name:String(selected.offset+index+1).padStart(4,'0')+'-'+reportFilePart(student.code)+'-'+reportFilePart(student.name)+'.pdf',bytes});}
 const filename=input.format==='pdf'?reportFilePart(selected.students[0].code)+'-'+reportFilePart(term.year+'-'+term.name)+'.pdf':'student-reports-'+reportFilePart(term.year+'-'+term.name)+'-'+(selected.offset+1)+'.zip';
 await sql`INSERT INTO imy_audit(staff_id,action,details) VALUES (${actor.id},'student.term_reports_generated',${JSON.stringify({termId:term.id,className:input.className||null,code:input.code||null,count:files.length,offset:selected.offset,format:input.format})}::jsonb)`;
 return new Response(input.format==='pdf'?files[0].bytes:reportZip(files),{headers:{'Content-Type':input.format==='pdf'?'application/pdf':'application/zip','Content-Disposition':'attachment; filename="'+filename+'"','Cache-Control':'no-store','X-Report-Count':String(files.length),'X-Report-Total':String(selected.total),'X-Report-Next-Offset':selected.nextOffset===null?'':String(selected.nextOffset)}});
 }catch(error){return jsonError(error)}}
export const POST=monitored('/api/student-term-reports','POST',postHandler);
