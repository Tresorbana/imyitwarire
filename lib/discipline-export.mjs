import {score,round} from './domain.mjs';
export function disciplineTransfer(data,t,f={}){
 const maximum=f.maximum==null||f.maximum===''?t.max:Number(f.maximum);
 if(!Number.isFinite(maximum)||maximum<=0||maximum>10000)throw Error('Choose an export maximum between 0 and 10,000.');
 const roster=t.roster||data.students;
 if(f.className&&!roster.some(s=>s.className===f.className))throw Error('Class not found in this term.');
 if(f.code&&!roster.some(s=>s.code===f.code&&(!f.className||s.className===f.className)))throw Error('Student not found in this class and term.');
 const students=roster.filter(s=>(!f.className||s.className===f.className)&&(!f.code||s.code===f.code)).sort((a,b)=>a.name.localeCompare(b.name)||a.code.localeCompare(b.code));
 return Object.fromEntries([...new Set(students.map(s=>s.className))].sort().map(className=>['Discipline '+className,[['SDMS code','Student name','Class','Conduct marks','Term maximum','Export marks','Export maximum'],...students.filter(s=>s.className===className).map(s=>{const marks=score(data,t,s);return [s.code,s.name,s.className,marks,t.max,round(marks/t.max*maximum),maximum]})]]));
}
