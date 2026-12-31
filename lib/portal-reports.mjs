export function portalSheets(p,role,filters={}){
 if(p.limitedAccess)throw Error('Temporary parent access is limited to the invited issue.');
 const from=filters.from||'',to=filters.to||'';
 if(from&&!/^\d{4}-\d{2}-\d{2}$/.test(from)||to&&!/^\d{4}-\d{2}-\d{2}$/.test(to)||from&&to&&from>to)throw Error('Choose a valid date range.');
 const q=String(filters.q||'').toLowerCase(),students=p.students.filter(s=>(!filters.className||s.className===filters.className)&&(!filters.code||s.code===filters.code)&&[s.name,s.code,s.className].join(' ').toLowerCase().includes(q)),codes=new Set(students.map(s=>s.code)),name=code=>students.find(s=>s.code===code)?.name||code,dated=date=>(!from||String(date).slice(0,10)>=from)&&(!to||String(date).slice(0,10)<=to);
 const sheets={'Academic marks':[['Student','Code','Class','Subject','Assessment','Score','Maximum','Percentage'],...(p.marks||[]).filter(r=>codes.has(r.student_code)).map(r=>[name(r.student_code),r.student_code,students.find(s=>s.code===r.student_code)?.className,r.subject,r.assessment,r.score,r.maximum,Math.round(Number(r.score)/Number(r.maximum)*10000)/100])]};
 if(p.performance)sheets['Academic performance']=[['Student','Code','Class','Subjects','Average percentage','Position'],...p.performance.students.filter(s=>codes.has(s.code)).map(s=>[s.name,s.code,s.className,s.subjects.length,s.average??'',s.position??''])];
 if(role==='Teacher')return {...sheets,...{'My incident reports':[['Student','Code','Incident date','Incident','Details','Status','Discipline response'],...p.reports.filter(r=>codes.has(r.student_code)&&dated(r.incident_date)&&(!filters.status||r.status===filters.status)).map(r=>[name(r.student_code),r.student_code,String(r.incident_date).slice(0,10),r.category,r.notes,r.status,r.review_note||''])]}};
 if(role==='Dean of studies'){
  sheets.Students=[['Name','Code','Class','Parent phone','Conduct balance','Maximum'],...students.map(s=>[s.name,s.code,s.className,s.phone||'',s.summary.balance,s.summary.maximum])];
  sheets.Transfers=[['Date','Student code','From','To','Action','Reason'],...(p.moves||[]).filter(m=>codes.has(m.code)&&dated(m.date)).map(m=>[m.date,m.code,m.from,m.to,m.type,m.reason||''])];
 }else if(role==='Parent'){
  sheets['Conduct history']=[['Student','Date','Term','Incident','Details','Deduction','Maximum','Acknowledgment'],...students.flatMap(s=>s.incidents.filter(c=>dated(c.date)).map(c=>[s.name,c.date,c.termName,c.category,c.notes,c.points,c.maximum,c.signed?'Signed':'Pending']))];
  sheets['Family conversations']=[['Student','Date','Family member','Comment','Status','Staff response'],...(p.comments||[]).filter(c=>codes.has(c.student_code)&&dated(c.created_at)).map(c=>[name(c.student_code),String(c.created_at).slice(0,10),c.author,c.body,c.reviewed?'Reviewed':'Awaiting review',c.reply||''])];
 }
 return sheets;
}
