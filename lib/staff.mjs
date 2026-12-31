export function visibleStaff(viewer,staff){
 if(viewer.role==='Headmaster')return staff;
 if(viewer.role==='Head of discipline')return staff.filter(s=>['Patron','Matron'].includes(s.role));
 throw Error('A management role is required to view staff performance.');
}
export function staffPerformance(data,t,staff,filters={}){
 if(filters.from&&filters.to&&filters.from>filters.to)throw Error('Start date must precede end date.');
 return staff.filter(s=>!filters.staffId||s.id===filters.staffId).map(s=>{
  const cases=data.incidents.filter(c=>c.term===t.id&&(c.officerId?c.officerId===s.id:c.officer===s.name)&&(!filters.from||c.date>=filters.from)&&(!filters.to||c.date<=filters.to)&&(!filters.className||c.className===filters.className)&&(!filters.category||c.category===filters.category)&&(!filters.officer||c.officer===filters.officer)&&(!filters.ack||c.signed===(filters.ack==='signed'))&&(!filters.q||[s.name,s.email,c.category,c.notes,c.className].join(' ').toLowerCase().includes(filters.q.toLowerCase())));
  const signed=cases.filter(c=>c.signed).length;
  return {...s,incidents:cases.length,signed,pending:cases.length-signed,acknowledgment:cases.length?Math.round(signed/cases.length*100):0,students:new Set(cases.flatMap(c=>c.members)).size,lastActivity:cases.map(c=>c.date).sort().at(-1)||''};
 });
}
export function staffSheet(rows){return [['Staff member','Role','Account','Incidents','Signed','Pending','Acknowledged %','Students involved','Last incident'],...rows.map(s=>[s.name,s.role,s.active?'Active':'Disabled',s.incidents,s.signed,s.pending,s.acknowledgment,s.students,s.lastActivity||'No activity'])]}
