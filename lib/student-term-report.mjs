import {jsPDF} from 'jspdf';
import {autoTable} from 'jspdf-autotable';
import {academicPerformance} from './academics.mjs';
import {studentSummary} from './student-summary.mjs';
export const termReportBatchSize=50;
export const canStudentTermReports=user=>['Headmaster','Head of discipline','Patron','Matron','Dean of studies'].includes(user?.role);
export const reportFilePart=value=>String(value??'').normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g,'-').replace(/^[-.]+|[-.]+$/g,'').slice(0,75)||'student';
export function selectTermReportStudents(data,term,input={}){
 const code=input.code||'',className=input.className||'',offset=Number(input.offset||0);
 if(typeof code!=='string'||code.length>40||typeof className!=='string'||className.length>30||!Number.isSafeInteger(offset)||offset<0)throw Error('Choose a valid student, class and report batch.');
 const all=(term.roster||data.students).filter(s=>(!className||s.className===className)&&(!code||s.code===code.trim().toUpperCase())).slice().sort((a,b)=>a.name.localeCompare(b.name)||a.code.localeCompare(b.code));
 if(!all.length)throw Error('No enrolled students match the selected term, class and student.');
 if(code)return {students:all.slice(0,1),total:1,offset:0,nextOffset:null};
 if(offset>=all.length||offset%termReportBatchSize!==0)throw Error('Choose an available report batch.');
 return {students:all.slice(offset,offset+termReportBatchSize),total:all.length,offset,nextOffset:offset+termReportBatchSize<all.length?offset+termReportBatchSize:null};
}
export function studentTermReportData(data,term,student,marks,performance){
 marks=marks.filter(row=>row.term_id===term.id);performance=performance||academicPerformance(term.roster||data.students,marks);
 const summary=studentSummary(data,term,student),academic=performance.students.find(s=>s.code===student.code);
 return {school:data.school,term:{id:term.id,name:term.name,year:term.year,maximum:term.max,archived:!!term.roster},student,conduct:{...summary,opening:term.bases[student.className]??term.max},academic,classAverage:performance.classes.find(c=>c.className===student.className)?.average??null,assessments:marks.filter(m=>m.student_code===student.code),incidents:data.incidents.filter(i=>i.term===term.id&&i.members.includes(student.code)).slice().sort((a,b)=>a.date.localeCompare(b.date)),method:performance.method};
}
const plain=value=>String(value??'').replace(/[\u2018\u2019]/g,"'").replace(/[\u2013\u2014\u2212]/g,'-').replace(/[^\x20-\xff\n]/g,' ');
export function renderStudentTermPdf(report,{preparedBy='',generatedAt=new Date()}={}){
 const doc=new jsPDF({unit:'mm',format:'a4'}),width=210,height=297;
 doc.setFont('helvetica','bold');doc.setFontSize(15);const schoolLines=doc.splitTextToSize(plain(report.school.name),182);doc.setFont('helvetica','normal');doc.setFontSize(8);const contactLines=doc.splitTextToSize(plain([report.school.location,report.school.phone,report.school.email].filter(Boolean).join(' | ')),182),contactY=16+schoolLines.length*6,lineY=contactY+contactLines.length*3.5+4,headerBottom=lineY+22;
 const header=()=>{doc.setFillColor(37,37,34);doc.rect(0,0,width,3,'F');doc.setFillColor(185,157,91);doc.rect(14,3,26,1.2,'F');doc.setTextColor(37,37,34);doc.setFont('helvetica','bold');doc.setFontSize(15);doc.text(schoolLines,14,16);doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(95);doc.text(contactLines,14,contactY);doc.setDrawColor(218,205,163);doc.line(14,lineY,196,lineY);doc.setTextColor(37,37,34);doc.setFont('helvetica','bold');doc.setFontSize(13);doc.text(report.term.archived?'STUDENT TERM REPORT':'PROVISIONAL TERM REPORT',14,lineY+8);doc.setFont('helvetica','normal');doc.setFontSize(9);doc.text(plain(report.term.year+'  /  '+report.term.name),14,lineY+14);};
 header();let y=headerBottom;
 function table(title,head,rows){if(y>240){doc.addPage();header();y=headerBottom}doc.setFillColor(185,157,91);doc.rect(14,y-3,1,3.6,'F');doc.setFont('helvetica','bold');doc.setFontSize(9);doc.setTextColor(37,37,34);doc.text(title.toUpperCase(),17,y);y+=3;autoTable(doc,{startY:y,head:[head.map(plain)],body:(rows.length?rows:[head.map((_,i)=>i===0?'No records for this term.':'')]).map(row=>row.map(plain)),margin:{top:headerBottom,bottom:21,left:14,right:14},styles:{font:'helvetica',fontSize:8.5,cellPadding:1.8,overflow:'linebreak',textColor:[37,37,34],lineColor:[231,228,219],lineWidth:0.1},headStyles:{fillColor:[55,54,49],textColor:255,fontSize:8,fontStyle:'bold'},alternateRowStyles:{fillColor:[248,247,243]},didDrawPage:()=>{if(doc.internal.getCurrentPageInfo().pageNumber>1)header()}});y=doc.lastAutoTable.finalY+7;}
 table('Student details',['Student','Student code','Class'],[[report.student.name,report.student.code,report.student.className]]);
 table('Conduct marks',['Opening marks','Marks deducted','Remaining marks','Term maximum'],[[report.conduct.opening,Math.round((report.conduct.opening-report.conduct.balance)*100)/100,report.conduct.balance,report.conduct.maximum]]);
 const academic=report.academic;
 table('Academic results',['Subject','Total score','Maximum','Percentage'],(academic?.subjects||[]).map(s=>[s.subject,s.score,s.maximum,s.percentage+'%']));
 table('Academic summary',['Student average','Class average','Class position','Assessments recorded'],[[academic?.average==null?'No marks recorded':academic.average+'%',report.classAverage==null?'No marks recorded':report.classAverage+'%',academic?.position==null?'Not ranked':academic.position,academic?.assessments||0]]);
 table('Incidents and warnings in this term',['Date','Incident / response','Deduction','Notes'],report.incidents.map(i=>[i.date,i.category+' / '+(i.response||'Deduction'),i.points,i.notes]));
 doc.setFont('helvetica','normal');doc.setFontSize(7);const note=doc.splitTextToSize(plain(report.method),182);if(y+note.length*3.2>274){doc.addPage();header();y=headerBottom}doc.setTextColor(95);doc.text(note,14,y);y+=note.length*3.2;
 const pages=doc.getNumberOfPages(),stamp=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Kigali',dateStyle:'medium',timeStyle:'short'}).format(generatedAt);
 for(let n=1;n<=pages;n++){doc.setPage(n);doc.setDrawColor(218,205,163);doc.line(14,height-17,196,height-17);doc.setFont('helvetica','normal');doc.setFontSize(7);doc.setTextColor(90);doc.text(plain('Imyitwarire | '+report.student.code+' | '+stamp+' CAT'),14,height-12);doc.text('Page '+n+' of '+pages,196,height-12,{align:'right'});doc.text(plain(preparedBy?'Prepared by '+preparedBy:'System-generated student term report'),14,height-7);}
 return new Uint8Array(doc.output('arraybuffer'));
}
