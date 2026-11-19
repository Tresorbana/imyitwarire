import {score,round} from './domain.mjs';
export const defaultPolicy={warningPct:50,reviewPct:25,repeatCount:3};
export function studentSummary(data,t,student){
 const roster=t.roster||data.students,s=roster.find(s=>s.code===student.code)||student;
 const cases=data.incidents.filter(c=>c.term===t.id&&c.members.includes(s.code));
 const balance=score(data,t,s),pct=round(balance/t.max*100),policy=data.disciplinePolicy||defaultPolicy;
 const priority=pct<=policy.reviewPct,support=pct<=policy.warningPct||cases.length>=policy.repeatCount;
 return {balance,maximum:t.max,percentage:pct,incidents:cases.length,pending:cases.filter(c=>!c.signed).length,lastIncident:cases.map(c=>c.date).sort().at(-1)||null,indicator:priority?'Priority review':support?'Needs support':'Good standing',reason:priority?'Remaining marks meet the management review threshold.':support?(pct<=policy.warningPct?'Remaining marks meet the support threshold.':'Repeated incidents in this term need follow-up.'):'No configured support threshold has been reached.',suspensionReview:priority};
}
export function validateAcademicRows(rows,data,termId){
 if(!data.terms.some(t=>t.id===termId))throw Error('Select a valid term.');
 if(!Array.isArray(rows)||!rows.length||rows.length>2000)throw Error('Import between 1 and 2,000 rows at a time.');
 const roster=data.terms.find(t=>t.id===termId).roster||data.students,seen=new Set();
 const numeric=v=>(typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v));
 return rows.map((r,i)=>{const studentCode=String(r.studentCode||'').trim().toUpperCase(),subject=String(r.subject||'').trim(),assessment=String(r.assessment||'').trim(),value=Number(r.score),maximum=Number(r.maximum);if(!roster.some(s=>s.code===studentCode)||!subject||subject.length>80||!assessment||assessment.length>80||!numeric(r.score)||!numeric(r.maximum)||maximum<=0||value<0||value>maximum)throw Error('Row '+(i+2)+': check student code, subject, assessment and score/maximum.');const key=[studentCode,subject,assessment].join('\0');if(seen.has(key))throw Error('Duplicate assessment for '+studentCode+' in this workbook.');seen.add(key);return {studentCode,subject,assessment,score:value,maximum}});
}
