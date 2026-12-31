import {disciplineTransfer} from './discipline-export.mjs';
import {score,round} from './domain.mjs';
import {visibleStaff,staffPerformance,staffSheet} from './staff.mjs';
export function reportSheets(data,t,f={},type='incidents',context={}){
 if(type==='transfer')return disciplineTransfer(data,t,f);
 if(type==='codebook')return {'School discipline codebook':[['Offense','Default marks deducted','Punishment / response','Guidance'],...data.offenses.filter(o=>!f.q||[o.name,o.punishment,o.description].join(' ').toLowerCase().includes(f.q.toLowerCase())).map(o=>[o.name,o.points??'Case-by-case',o.punishment||'Determined by the discipline office',o.description||(o.name==='Other'?'Describe the incident and set an appropriate deduction.':'Marks may be adjusted to the circumstances.')])]};
 if(type==='staff')return {'Staff performance':staffSheet(staffPerformance(data,t,visibleStaff(context.viewer||{},context.staff||[]),f))};
 const full=type==='term';if(full)f={};
 if(f.from&&f.to&&f.from>f.to)throw Error('Start date must precede end date.');
 const people=t.roster||data.students;
 const date=d=>(!f.from||d>=f.from)&&(!f.to||d<=f.to),cl=k=>!f.className||f.className===k,search=(...items)=>!f.q||items.join(' ').toLowerCase().includes(f.q.toLowerCase());
 const cases=data.incidents.filter(c=>c.term===t.id&&date(c.date)&&cl(c.className)&&(!f.category||c.category===f.category)&&(!f.officer||c.officer===f.officer)&&(!f.ack||c.signed===(f.ack==='signed'))&&search(c.target,people.find(s=>s.code===c.target)?.name,c.category,c.className,c.officer,c.notes));
 const students=people.filter(s=>cl(s.className)&&search(s.code,s.name,s.className,s.phone));
 const classes=[...new Set([...people.map(s=>s.className),...Object.keys(t.bases),...(!t.roster?data.classes.map(c=>c.name):[])])].filter(cl);
 const incidentRows=list=>[['Date','Subject','Class','Offense','Marks','Officer','Status','Notes'],...list.map(c=>[c.date,c.scope==='class'?'Class '+c.target:(people.find(s=>s.code===c.target)?.name||c.target)+' ('+c.target+')',c.className,c.category,c.points,c.officer,c.signed?'Signed':'Pending',c.notes])];
 const sheets={
  'Incident register':incidentRows(cases),
  'Student scores':[['Code','Student name','Class','Conduct marks','Maximum'],...students.map(s=>[s.code,s.name,s.className,score(data,t,s),t.max])],
  'Class summary':[['Class','Students','Opening marks','Shared balance','Student average','Maximum'],...classes.map(k=>{const group=people.filter(s=>s.className===k);return [k,group.length,t.bases[k]??t.max,round(Math.max(0,(t.bases[k]??t.max)-data.incidents.filter(c=>c.term===t.id&&c.scope==='class'&&c.target===k).reduce((n,c)=>n+c.points,0))),group.length?round(group.reduce((n,s)=>n+score(data,t,s),0)/group.length):'—',t.max]})],
  'Parent notices':[['Date','Student','Class','Phone','Channel','Message'],...data.notices.filter(n=>n.term===t.id&&date(n.date)&&cl(n.className)&&search(n.name,n.code,n.phone,n.message)).map(n=>[n.date,n.name,n.className,n.phone,n.channel,n.message])],
  'Student moves':[['Date','Type','Code','Student','From','To','Officer'],...data.moves.filter(m=>m.term===t.id&&date(m.date)&&(cl(m.from)||cl(m.to))&&search(m.name,m.code,m.type,m.from,m.to)).map(m=>[m.date,m.type,m.code,m.name,m.from,m.to,m.staff])],
  'Offense analysis':[['Offense','Incidents','Marks deducted'],...[...new Set(cases.map(c=>c.category))].map(k=>[k,cases.filter(c=>c.category===k).length,round(cases.filter(c=>c.category===k).reduce((n,c)=>n+c.points,0))])],
  'At-risk students':[['Code','Student','Class','Term marks','Maximum'],...students.filter(s=>score(data,t,s)/t.max<.5).map(s=>[s.code,s.name,s.className,score(data,t,s),t.max])],
  'Repeat incidents':[['Code','Student','Class','Incidents in range','Term marks','Maximum'],...students.filter(s=>cases.filter(c=>c.members.includes(s.code)).length>1).map(s=>[s.code,s.name,s.className,cases.filter(c=>c.members.includes(s.code)).length,score(data,t,s),t.max])],
  'Pending acknowledgments':incidentRows(cases.filter(c=>!c.signed))
 };
 const titles={incidents:'Incident register',scores:'Student scores',classes:'Class summary',notices:'Parent notices',moves:'Student moves',offenses:'Offense analysis',staff:'Staff activity',risk:'At-risk students',repeat:'Repeat incidents',pending:'Pending acknowledgments'};
 if(!full){if(!titles[type])throw Error('Unknown report type.');return {[titles[type]]:sheets[titles[type]]}}
 sheets['Student directory']=[['Code','Name','Class','Parent phone'],...people.map(s=>[s.code,s.name,s.className,s.phone])];
 return sheets;
}
