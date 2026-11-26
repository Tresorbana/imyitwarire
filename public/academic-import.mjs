const aliases={code:['code','student code','sdms id','kode','kode y’umunyeshuri'],subject:['subject','matière','matiere','isomo'],assessment:['assessment','évaluation','evaluation','isuzuma'],score:['score','note','amanota'],maximum:['maximum','max','amanota ntarengwa']};
const normalize=v=>String(v??'').trim().toLowerCase();
export function parseAcademicWorkbook(workbook,{assessment='',maximum='',subject='',className='',students=[]}={}){
 if(!Array.isArray(workbook)||workbook.length<2)throw Error('The workbook must contain headers and at least one student row.');
 const headers=workbook[0].map(normalize),column=key=>headers.findIndex(h=>aliases[key].includes(h)),code=column('code');
 if(code<0){
  const name=headers.findIndex(h=>['name','student name','names','nom','nom complet','amazina'].includes(h)),classColumn=headers.findIndex(h=>['class','classe','ishuri'].includes(h));
  if(name<0)throw Error('Include Code, or Name and Class columns identifying registered students.');
  const resolved=workbook.slice(1).filter(row=>row.some(v=>String(v??'').trim())).map((row,i)=>{const matches=students.filter(s=>normalize(s.name)===normalize(row[name])&&(!(row[classColumn]||className)||normalize(s.className)===normalize(row[classColumn]||className)));if(matches.length!==1)throw Error('Row '+(i+2)+': name is missing, unknown or ambiguous. Add a Code column or the registered class to identify the student.');return [matches[0].code,...row]});
  return parseAcademicWorkbook([['Code',...workbook[0]],...resolved],{assessment,maximum,subject,className,students});
 }
 const scoreColumn=column('score');
 if(scoreColumn>=0&&column('subject')<0&&subject&&assessment&&String(maximum).trim())return workbook.slice(1).filter(row=>row[scoreColumn]!=null&&String(row[scoreColumn]).trim()!=='').map(row=>({studentCode:String(row[code]??'').trim(),subject,assessment,score:row[scoreColumn],maximum}));
 const rows=workbook.slice(1).filter(row=>row.some(v=>String(v??'').trim()));
 if(rows.length>2000)throw Error('Choose between 1 and 2,000 students.');
 if(['subject','assessment','score','maximum'].every(key=>column(key)>=0))return rows.filter(row=>row[column('score')]!=null&&String(row[column('score')]).trim()!=='').map(row=>Object.fromEntries(['studentCode','subject','assessment','score','maximum'].map(key=>[key,row[column(key==='studentCode'?'code':key)]??''])));
 if(['subject','score'].some(key=>column(key)>=0))throw Error('Required columns: Code, Subject, Assessment, Score, Maximum.');
 if(!assessment.trim()||!String(maximum).trim()||!Number.isFinite(Number(maximum))||Number(maximum)<=0)throw Error('For a subject-column report, enter an assessment name and maximum.');
 const metadata=new Set(['name','student','student name','nom','nom complet','amazina','class','classe','ishuri','total','average','moyenne','rank','position','percentage','parent phone']);
 const subjects=workbook[0].map((label,index)=>({subject:String(label??'').trim(),index})).filter(({subject,index})=>index!==code&&subject&&!metadata.has(normalize(subject)));
 if(!subjects.length)throw Error('Add at least one subject column.');
 const result=[];
 for(const row of rows)for(const {subject,index} of subjects){const score=row[index];if(score==null||String(score).trim()==='')continue;result.push({studentCode:String(row[code]??'').trim(),subject,assessment:assessment.trim(),score,maximum})}
 if(result.length>2000)throw Error('Import at most 2,000 assessment scores at a time.');
 if(!result.length)throw Error('Enter at least one score.');
 return result;
}
