import {validDate} from './request-validation.mjs';
import {randomUUID} from 'node:crypto';
import {validateChange} from './domain.mjs';
export function planPromotion(old,input,u){
 if(!['Headmaster','Head of discipline'].includes(u.role))throw Error('A management role is required for promotion.');
 const year=String(input.year||'').trim(),name=String(input.name||'').trim(),max=Number(input.max),date=String(input.date||'');
 if(!year||year.length>40||!name||name.length>80||!Number.isFinite(max)||max<=0||max>10000)throw Error('Enter an academic year, term name and positive maximum.');
 if(old.terms.some(t=>t.year===year&&t.name.toLowerCase()===name.toLowerCase()))throw Error('That academic year and term already exist.');
 if(!validDate(date)||date>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Kigali'}).format(new Date()))throw Error('Choose a valid movement date, up to today.');
 const sourceNames=[...new Set(old.students.map(s=>s.className))];
 if(!Array.isArray(input.mappings)||!Array.isArray(input.repeaters))throw Error('Choose destination classes and repeaters.');
 const mapping=new Map();for(const item of input.mappings){const from=String(item.from||''),to=String(item.to||'').trim().toUpperCase();if(!sourceNames.includes(from)||mapping.has(from)||!to||to.length>30)throw Error('Each source class needs one valid destination.');mapping.set(from,to)}
 const assignmentMap=new Map();if(input.studentAssignments!==undefined){if(!Array.isArray(input.studentAssignments)||input.studentAssignments.length!==old.students.length)throw Error('Upload one destination class for every current student.');for(const item of input.studentAssignments){const code=String(item.code||'').trim().toUpperCase(),to=String(item.className||'').trim().toUpperCase();if(!old.students.some(s=>s.code===code)||assignmentMap.has(code)||!to||to.length>30||!/^[A-Z0-9][A-Z0-9 ._-]*$/.test(to))throw Error('The placement workbook has an unknown or duplicate student code, or an invalid destination class.');assignmentMap.set(code,to)}if(old.students.some(s=>!assignmentMap.has(s.code)))throw Error('The placement workbook must include every current student exactly once.')}else if(sourceNames.some(k=>!mapping.has(k)))throw Error('Select a destination for every enrolled class.');
 const repeaters=new Set(input.repeaters);if([...repeaters].some(code=>!old.students.some(s=>s.code===code)))throw Error('A repeating student is not enrolled.');
 if(!old.students.length)throw Error('Add students before promoting a year.');
 const next=structuredClone(old),open=next.terms.find(t=>!t.roster);if(!open)throw Error('No open term found.');
 open.roster=structuredClone(old.students);
 const newTerm={id:randomUUID(),name,year,max,bases:{}};next.terms.push(newTerm);next.active=newTerm.id;
 const rows=[],newClasses=[];
 for(const s of next.students){
  const from=s.className,to=repeaters.has(s.code)?from:(assignmentMap.size?assignmentMap.get(s.code):mapping.get(from)),type=repeaters.has(s.code)?'Repeat year':to===from?'Unchanged':'Promotion';
  if(!next.classes.some(c=>c.name===to)){const level=to.match(/^S(\d)/i)?.[1];next.classes.push({name:to,level:level?'Senior '+level:'',patron:''});newClasses.push(to)}
  rows.push({code:s.code,name:s.name,from,to,type});
  if(type!=='Unchanged')next.moves.unshift({term:newTerm.id,type,date,code:s.code,name:s.name,from,to,staff:u.name});
  s.className=to;
 }
 validateChange(old,next,u);
 return {next,summary:{year,name,max,date,rows,newClasses,promoted:rows.filter(r=>r.type==='Promotion').length,repeating:rows.filter(r=>r.type==='Repeat year').length,unchanged:rows.filter(r=>r.type==='Unchanged').length}};
}
