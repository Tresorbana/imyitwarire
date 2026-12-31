let supervisorData,supervisorView='overview';
async function loadSupervisor(){supervisorData=await api('/api/supervisor');portalData=supervisorData}
function supervisorSchoolCard(s){return `<article class="supervisor-school-card"><header><div class="supervisor-school-heading"><h3>${esc(s.name)}</h3><span class="supervisor-school-id">${esc(s.id)}</span></div>${s.active?'<span class="status-badge standing">Active</span>':'<span class="status-badge priority">Suspended</span>'}</header><dl class="supervisor-school-metrics"><div><dt>Students</dt><dd>${s.students}</dd></div><div><dt>Classes</dt><dd>${s.classes}</dd></div><div><dt>Active staff</dt><dd>${s.activeStaff}</dd></div></dl><div class="supervisor-school-actions"><button data-supervisor-edit="${esc(s.id)}">Edit</button><button data-supervisor-admin="${esc(s.id)}" aria-label="Add administrator to ${esc(s.name)}">Add admin</button><button data-supervisor-status="${esc(s.id)}" data-school-name="${esc(s.name)}" data-active="${!s.active}">${s.active?'Suspend':'Reactivate'}</button><button class="danger" data-supervisor-delete="${esc(s.id)}">Delete</button></div></article>`}
function renderSupervisor(){
 const d=supervisorData,shell=document.querySelector('.shell');shell.classList.add('portal-shell');const tabs=[['overview','Overview','overview'],['schools','Schools','classes'],['security','Security signals','cases'],['audit','Audit history','codebook']];
 const nav=([id,label,symbol])=>`<button class="nav ${supervisorView===id?'active':''}" data-supervisor-view="${id}" aria-label="${esc(label)}">${icon(symbol)}<span>${esc(label)}</span></button>`;
 document.querySelector('aside').innerHTML=`<div class="brand"><span class="logo">${icon('brand')}</span>Imyitwarire</div>${sidebarRole('Supervisor')}<nav class="app-sidebar-menu" aria-label="Platform administration">${tabs.map(nav).join('')}</nav>${sidebarProfileActions()}`;
 document.querySelector('.mobile-tabs')?.remove();const mobile=document.createElement('nav');mobile.className='mobile-tabs supervisor-mobile-tabs';mobile.style.setProperty('--mobile-tab-count',tabs.length);mobile.setAttribute('aria-label','Platform administration');mobile.innerHTML=tabs.map(nav).join('');shell.append(mobile);
 const heading=`<div class="school-strip"><div class="school-context"><strong>Platform administration</strong><small>${esc(identity.name)} · Supervisor</small></div></div><section class="intro portal-intro"><div><span class="eyebrow">CONFIDENTIAL PLATFORM CONTROL</span><h1>School management</h1><p>Create schools, manage administrators and control school access.</p></div><div class="toolbar"><button data-supervisor-refresh>${icon('calendar')} Refresh</button><button class="primary" data-supervisor-create>Create school</button></div></section>`;
 let content='';
 if(supervisorView==='overview')content=pStats([[d.summary.schools,'Schools','classes'],[d.summary.active,'Active schools','overview'],[d.schools.reduce((n,s)=>n+s.students,0),'Students across schools','students'],[d.schools.reduce((n,s)=>n+s.activeStaff,0),'Active staff accounts','account']])+panel('Schools',table(['School','Status','Students','Classes','Active staff','Manage'],d.schools.slice(0,10).map(s=>[esc(s.name),s.active?'Active':'Suspended',s.students,s.classes,s.activeStaff,`<button data-supervisor-edit="${esc(s.id)}">Manage</button>`])));
 if(supervisorView==='schools'){
  const adminRows=d.administrators.map(a=>[
   esc(a.schoolName),esc(a.name),esc(a.email),a.active?'Active':'Suspended',a.mustChangePassword?'Change required':'Set',
   `<div class="row-actions"><button data-admin-status="${esc(a.id)}" data-school="${esc(a.schoolId)}" data-active="${!a.active}">${a.active?'Suspend':'Reactivate'}</button><button data-admin-reset="${esc(a.id)}" data-school="${esc(a.schoolId)}">Reset password</button></div>`
  ]);
  content=panel('Schools',`<p>Create or update a school, suspend/reactivate access, and add school administrators.</p><div class="supervisor-school-list">${d.schools.length?d.schools.map(supervisorSchoolCard).join(''):'<div class="supervisor-empty">No schools have been added yet.</div>'}</div>`)+panel('School administrators',table(['School','Administrator','Email','Status','Password setup','Actions'],adminRows));
 }
 if(supervisorView==='security')content=panel('Security and error events',`<p>Rejected requests and errors are review signals. No passwords or session tokens are displayed.</p>${table(['Time','Request ID','Role','Route','Category','Status'],d.events.filter(e=>e.status>=400).map(e=>[esc(careDate(e.created_at)),esc(e.request_id),esc(e.actor_role||'Unauthenticated'),esc(e.method+' '+e.route),esc(e.category),e.status]))}`);
 if(supervisorView==='audit')content=panel('Sensitive platform and school actions',table(['Time','Actor','Role','Action','Details'],d.audit.map(a=>[esc(careDate(a.created_at)),esc(a.actor),esc(a.role),esc(a.action),`<span class="notice-copy">${esc(JSON.stringify(a.details))}</span>`])));
 main.innerHTML=heading+content;const crumb=document.querySelector('#crumb');if(crumb)crumb.textContent='Supervisor';
}
function supervisorDialog(title,fields,action,submit='Save'){modal.innerHTML=`<div class="dialog-top"><button data-supervisor-close aria-label="Close">×</button></div><h2>${esc(title)}</h2><form id="supervisorAction"><input type="hidden" name="action" value="${esc(action)}">${fields}<p id="formStatus" role="status"></p><button class="primary">${esc(submit)}</button></form>`;if(!modal.open)modal.showModal()}
function schoolFields(s={},mode='create'){if(mode==='admin')return `<input type="hidden" name="schoolId" value="${esc(s.id)}"><div class="form-grid"><label>Administrator name<input name="name" required maxlength="120"></label><label>Administrator email<input name="email" type="email" required maxlength="200"></label><label>Temporary password<input name="password" type="password" minlength="12" maxlength="128" required autocomplete="new-password"></label></div><p class="muted">The administrator must set a new password on first sign-in.</p>`;return `${s.id?`<input type="hidden" name="schoolId" value="${esc(s.id)}">`:''}<div class="form-grid"><label>School name<input name="name" value="${esc(s.name||'')}" required maxlength="160"></label>${mode==='create'?`<label>School ID<input name="schoolId" required pattern="[a-z0-9][a-z0-9-]{1,62}" placeholder="e.g. kigali-academy"></label>`:''}<label>Location<input name="location" value="${esc(s.location||'')}" maxlength="160"></label><label>Phone<input name="phone" value="${esc(s.phone||'')}" maxlength="40"></label><label>Contact email<input name="contactEmail" type="email" value="${esc(s.email||'')}" maxlength="200"></label><label>Motto<input name="motto" value="${esc(s.motto||'')}" maxlength="160"></label>${mode==='create'?`<label>Administrator name<input name="adminName" required maxlength="120"></label><label>Administrator email<input name="adminEmail" type="email" required maxlength="200"></label><label>Temporary password<input name="adminPassword" type="password" minlength="12" maxlength="128" required autocomplete="new-password"></label>`:''}</div>${mode==='create'?'<p class="muted">The administrator must set a new password on first sign-in.</p>':''}`}
document.addEventListener('click',async e=>{const tab=e.target.closest('[data-supervisor-view]'),refresh=e.target.closest('[data-supervisor-refresh]'),create=e.target.closest('[data-supervisor-create]'),close=e.target.closest('[data-supervisor-close]'),edit=e.target.closest('[data-supervisor-edit]'),admin=e.target.closest('[data-supervisor-admin]'),status=e.target.closest('[data-supervisor-status]'),adminStatus=e.target.closest('[data-admin-status]'),adminReset=e.target.closest('[data-admin-reset]'),deleteSchool=e.target.closest('[data-supervisor-delete]');if(close){modal.close();return}try{
 if(tab){supervisorView=tab.dataset.supervisorView;renderSupervisor();return}if(refresh){await loadSupervisor();renderSupervisor();return}if(create){supervisorDialog('Create school',schoolFields({},'create'),'createSchool','Create school');return}
 if(edit){const s=supervisorData.schools.find(x=>x.id===edit.dataset.supervisorEdit);if(s)supervisorDialog('Update school',schoolFields(s,'edit'),'updateSchool','Save school');return}
 if(deleteSchool){const s=supervisorData.schools.find(x=>x.id===deleteSchool.dataset.supervisorDelete);if(s)supervisorDialog('Delete school',`<input type="hidden" name="schoolId" value="${esc(s.id)}"><p>Deleting <strong>${esc(s.name)}</strong> permanently removes its school records, staff accounts, student data and school activity.</p><label>Type <strong>${esc(s.name)}</strong> to confirm<input name="confirmName" required autocomplete="off"></label><p class="muted">Supervisor accounts are preserved. School users will lose access immediately.</p>`,'deleteSchool','Delete school');return}
 if(admin){const s=supervisorData.schools.find(x=>x.id===admin.dataset.supervisorAdmin);if(s)supervisorDialog('Add school administrator',schoolFields(s,'admin'),'createAdmin','Create administrator');return}
 if(status){const active=status.dataset.active==='true';if(!active&&!window.confirm(`Suspend ${status.dataset.schoolName}? School users will be signed out and blocked from signing in until it is reactivated.`))return;await api('/api/supervisor',{method:'POST',body:JSON.stringify({action:'setSchoolStatus',schoolId:status.dataset.supervisorStatus,active})});await loadSupervisor();renderSupervisor();notice(active?'School reactivated.':'School suspended.');}
 if(adminStatus){await api('/api/supervisor',{method:'POST',body:JSON.stringify({action:'setAdminStatus',schoolId:adminStatus.dataset.school,adminId:adminStatus.dataset.adminStatus,active:adminStatus.dataset.active==='true'})});await loadSupervisor();renderSupervisor();notice('Administrator account updated.');}
 if(adminReset)supervisorDialog('Reset administrator password',`<input type="hidden" name="schoolId" value="${esc(adminReset.dataset.school)}"><input type="hidden" name="adminId" value="${esc(adminReset.dataset.adminReset)}"><label>Temporary password<input name="password" type="password" minlength="12" maxlength="128" required autocomplete="new-password"></label><p>The account will require a password change at next sign-in. Existing sessions will be revoked.</p>`,'resetAdminPassword','Reset password');
 }catch(error){notice(error.message)}});
document.addEventListener('submit',async e=>{
 if(e.target.id!=='supervisorAction')return;
 e.preventDefault();
 const form=e.target;
 if(form.dataset.submitting==='true')return;
 form.dataset.submitting='true';
 const button=e.submitter||form.querySelector('button.primary');
 if(button)button.disabled=true;
 try{
  const values=Object.fromEntries(new FormData(form)),action=values.action;
  let saved=false;
  try{
   await api('/api/supervisor',{method:'POST',body:JSON.stringify(values)});
   saved=true;
  }catch(error){
   if(!error.status||error.status>=500){
    try{
     await loadSupervisor();
     if(action==='createSchool')saved=supervisorData.schools.some(s=>s.id===values.schoolId&&s.name===values.name);
     else if(action==='deleteSchool')saved=!supervisorData.schools.some(s=>s.id===values.schoolId);
     else if(action==='updateSchool')saved=supervisorData.schools.some(s=>s.id===values.schoolId&&s.name===values.name);
     else if(action==='createAdmin')saved=supervisorData.administrators.some(a=>a.schoolId===values.schoolId&&a.email.toLowerCase()===values.email.toLowerCase());
    }catch{}
   }
   if(!saved)throw error;
  }
  if(!saved)throw Error('The request could not be confirmed. Refresh the school list before trying again.');
  modal.close();
  const success=action==='createSchool'?'School created.':action==='deleteSchool'?'School deleted.':action==='createAdmin'?'Administrator created.':action==='updateSchool'?'School settings saved.':'Supervisor action saved.';
  try{await loadSupervisor();supervisorView='schools';renderSupervisor();notice(success)}catch{notice(success+' Refresh the school list to see the latest details.')}
 }catch(error){message(error.message,form)}
 finally{delete form.dataset.submitting;if(button?.isConnected)button.disabled=false}
});
