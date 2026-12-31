// A class sheet accepts any subject; values are never restricted to sample subjects.
let marksGridDraft=null;
function marksGridSetup(){
 if(identity.role==='Teacher'){if(!portalData.assignments.length){notice('Ask the Headmaster to assign your subjects and classes first.');return}dialogForm('marksGridSetup','My class marks sheet',`<label>Class & subject<select name="assignment">${opts(portalData.assignments.map((a,i)=>[String(i),a.className+' ? '+a.subject]))}</select></label>${field('Assessment','assessment','','text','required maxlength="80"')}${field('Maximum','maximum','','number','required min="0.01" max="10000" step="0.01"')}<p>Blank scores are skipped. Only assigned classes and subjects are available.</p>`,'Open marks sheet');return;}

 const subjects=[...new Set(portalData.marks.map(r=>r.subject))];
 dialogForm('marksGridSetup','Class marks sheet',`<label>Class<select name="className" required>${opts(portalData.classes.map(c=>c.name))}</select></label>${field('Subject','subject','','text','required maxlength="80" list="knownSubjects"')}<datalist id="knownSubjects">${subjects.map(s=>`<option value="${esc(s)}"></option>`).join('')}</datalist>${field('Assessment','assessment','','text','required maxlength="80"')}${field('Maximum','maximum','','number','required min="0.01" max="10000" step="0.01"')}<p>Enter any subject. Existing scores appear in the sheet. Blank scores are skipped.</p>`,'Open marks sheet');
}
document.addEventListener('click',e=>{if(e.target.closest('[data-bulk="open"]'))marksGridSetup()});
document.addEventListener('submit',async e=>{
 const id=e.target.getAttribute('id');if(!['marksGridSetup','marksGridEntry','marksGridCommit'].includes(id))return;e.preventDefault();
 const f=Object.fromEntries(new FormData(e.target)),button=e.submitter||e.target.querySelector('button.primary');button.disabled=true;
 try{
 if(id==='marksGridSetup'){
  if(identity.role==='Teacher'){const assignment=portalData.assignments[Number(f.assignment)];if(!assignment)throw Error('Select an assigned class and subject.');Object.assign(f,assignment)}
  marksGridDraft={...f,termId:portalData.active};
  const students=portalData.students.filter(s=>s.className===f.className);if(!students.length)throw Error('Register students in this class first.');
  dialogForm('marksGridEntry','Class marks sheet',`<p>${esc(f.className)} · ${esc(f.subject)} · ${esc(f.assessment)} / ${esc(f.maximum)}</p>`+table(['Student','Code','Score'],students.map(s=>{const old=portalData.marks.find(r=>r.student_code===s.code&&r.subject===f.subject&&r.assessment===f.assessment);return [esc(s.name),esc(s.code),`<input type="number" name="score:${esc(s.code)}" aria-label="${esc(s.name)}" min="0" max="${esc(f.maximum)}" step="0.01" value="${esc(old?.score??'')}">`]}))+'<p>Blank scores are skipped. Review before saving.</p>','Review marks');modal.classList.add('wide-dialog');
 }
 if(id==='marksGridEntry'){
  const draft=marksGridDraft;
  const rows=Object.entries(f).filter(([key,value])=>key.startsWith('score:')&&value.trim()!=='').map(([key,score])=>({studentCode:key.slice(6),subject:draft.subject,assessment:draft.assessment,maximum:draft.maximum,score}));
  if(!rows.length)throw Error('Enter at least one score.');
  const result=await api('/api/portal',{method:'POST',body:JSON.stringify({action:'academicPreview',termId:draft.termId,rows})});
  marksGridDraft={...draft,rows:result.rows};
  dialogForm('marksGridCommit','Review academic marks',`<p>Matching assessments will be updated.</p>`+table(['Code','Subject','Assessment','Score','Maximum'],result.rows.map(r=>[r.studentCode,r.subject,r.assessment,r.score,r.maximum].map(esc))),'Save marks');
 }
 if(id==='marksGridCommit'){
  if(!marksGridDraft?.rows)throw Error('Review marks before saving.');
  await api('/api/portal',{method:'POST',body:JSON.stringify({action:'academicImport',termId:marksGridDraft.termId,rows:marksGridDraft.rows})});
  marksGridDraft=null;await loadPortal(portalData.active);modal.close();renderPortal();notice('Changes saved.');
 }
 }catch(error){e.target.querySelector('#formStatus').textContent=error.message}finally{button.disabled=false}
});
