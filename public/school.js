const main=document.querySelector('#main'),modal=document.querySelector('#modal'),toast=document.querySelector('#toast');
const esc=xmlText;
const stableJson=value=>Array.isArray(value)?'['+value.map(stableJson).join(',')+']':value&&typeof value==='object'?'{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+stableJson(value[key])).join(',')+'}':JSON.stringify(value);
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Kigali',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
let studentCarePresence=[],studentSanctions=[], directoryFilters={className:'',status:'',sort:'name'}, data, revision, deliveries=[], providerConfigured=false,staffRows=[],staffFilters={},promotionDraft;
async function loadData(){const result=await api('/api/state');data=result.data;studentSanctions=result.sanctions||[];studentCarePresence=result.carePresence||[];revision=result.revision;await Promise.all([loadDeliveries(),loadInboxCounts(),...(manage()?[refreshStaff()]:[])])}
async function refreshStaff(){staffRows=await api('/api/staff?'+new URLSearchParams({termId:data.active,...staffFilters}))}
async function loadDeliveries(){try{const result=await api('/api/notices');deliveries=result.deliveries;providerConfigured=result.configured}catch{}}
async function save(){const viewing=data.active,baseRevision=revision,intended=structuredClone(data);try{const result=await api('/api/state',{method:'PUT',body:JSON.stringify({data,revision})});data=result.data;revision=result.revision;data.active=viewing}catch(error){try{const latest=await api('/api/state');data=latest.data;revision=latest.revision;data.active=viewing;if(revision>baseRevision&&stableJson(data)===stableJson(intended))return {recovered:true}}catch{}render();throw error}}
const term=()=>data.terms.find(t=>t.id===data.active);
const termCases=()=>data.incidents.filter(c=>c.term===term().id);
const role=()=>identity.role||'Patron';
const manage=()=>['Headmaster','Head of discipline'].includes(role());
const find=code=>data.students.find(s=>s.code===code);
const roster=()=>term().roster||data.students;
const enrolled=(person)=>roster().find(s=>s.code===person.code)||person;
const classNames=()=>[...new Set([...roster().map(s=>s.className),...(term().roster?[]:data.classes.map(c=>c.name)),...Object.keys(term().bases),...termCases().map(c=>c.className)])].sort();
const round=n=>Math.round((n+Number.EPSILON)*100)/100;
const base=k=>term().bases[k]??term().max;
const score=s=>{
 const person=enrolled(s);
 const openingClass=person.className;
 return round(Math.max(0,base(openingClass)-termCases().filter(c=>c.members.includes(s.code)).reduce((n,c)=>n+c.points,0)));
};
const classScore=k=>round(Math.max(0,base(k)-termCases().filter(c=>c.scope==='class'&&c.target===k).reduce((n,c)=>n+c.points,0)));
const opts=(list,selected='')=>list.map(item=>{const [value,label]=Array.isArray(item)?item:[item,item];return `<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(label)}</option>`}).join('');
const button=(action,label,style='',symbol='')=>`<button class="${style}" data-action="${action}">${symbol?icon(symbol)+' ':''}${label}</button>`;
const table=(headers,rows)=>`<div class="table" tabindex="0" role="region" aria-label="Records"><table><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.length?rows.map(row=>`<tr>${row.map((v,i)=>`<td data-label="${esc(headers[i])}">${v}</td>`).join('')}</tr>`).join(''):`<tr><td colspan="${headers.length}">No records found.</td></tr>`}</tbody></table></div>`;
const profileButton=s=>`<button class="link" data-student="${esc(s.code)}">${esc(s.name)}</button><br><small>${esc(s.code)}</small>`;
const panel=(title,content)=>`<section class="panel"><h2>${title}</h2>${content}</section>`;
let page='overview', flash, importPlan, filters={};
function notice(message){clearTimeout(flash);toast.textContent=message;toast.hidden=false;flash=setTimeout(()=>toast.hidden=true,3800)}
function show(html){
 if(typeof parentInvitationShown!=='undefined')parentInvitationShown=null;
 modal.classList.remove('wide-dialog','student-details');modal.innerHTML=`<div class="dialog-top">${button('close','<span class="sr-only">Close</span>','','close')}</div>`+html;if(!modal.open)modal.showModal();
}
function setNav(){
 const links=[['overview','Overview'],['students','Students'],['cases','Incidents'],...(['Headmaster','Head of discipline','Patron','Matron'].includes(role())?[['tickets','Home tickets']]:[]),['reports','Reports']];
 const primaryIds=links.map(([id])=>id),moreActive=!primaryIds.includes(page);
 const navButton=([id,label])=>`<button class="nav ${page===id?'active':''}" data-page="${id}" aria-label="${label}" title="${label}" ${page===id?'aria-current="page"':''}>${icon(id==='settings'?'account':id)}<span>${label}</span></button>`;
 document.querySelector('aside').innerHTML=`<div class="brand"><span class="logo">${icon('brand')}</span>Imyitwarire</div><nav class="desktop-nav" aria-label="Main navigation">${links.map(navButton).join('')}<button class="nav ${moreActive?'active':''}" data-action="more" aria-label="More school tools" title="More school tools">${icon('more')}<span>More</span></button></nav><button class="account-button" data-auth="profile" aria-label="My account">${icon('account')}</button>`;
 let tabs=document.querySelector('.mobile-tabs');if(!tabs){tabs=document.createElement('nav');tabs.className='mobile-tabs';tabs.setAttribute('aria-label','Main navigation');document.querySelector('.shell').append(tabs)}
 const showTickets=['Headmaster','Head of discipline','Patron','Matron'].includes(role());tabs.classList.toggle('with-tickets',showTickets);
 tabs.innerHTML=[['overview','Overview'],['students','Students'],['cases','Incidents'],...(showTickets?[['tickets','Tickets']]:[]),['reports','Reports']].map(navButton).join('')+`<button class="nav ${moreActive?'active':''}" data-action="more" aria-label="More school tools" title="More">${icon('more')}</button>`;
}
function render(){
 document.querySelector('.shell').classList.remove('portal-shell');
 setNav();
 const t=term();
 main.innerHTML=`<div class="school-strip"><div class="school-context"><strong>${esc(data.school.name)}</strong><small>${esc(role())}</small></div><label class="term-switch">${icon('calendar')}<span><small>Academic period${t.roster?' · Archived':''}</small><select id="termSelect" aria-label="Academic year and term">${opts(data.terms.map(t=>[t.id,t.year+' · '+t.name]),t.id)}</select></span></label></div>`;
 const screens={overview,students,cases,notifications,reports,settings,classes,codebook,staff:staffPage,inbox,care:careWorkspace,money:moneyWorkspace,parentIssues:parentIssuesWorkspace,tickets:transportWorkspace};
 main.insertAdjacentHTML('beforeend',screens[page]());if(page==='tickets')refreshTransport().catch(e=>{const target=document.querySelector('#transportWorkspace');if(target)target.textContent=e.message});if(page==='parentIssues')refreshParentIssues().catch(e=>{const target=document.querySelector('#parentIssuesRegister');if(target)target.textContent=e.message});if(page==='money')refreshMoney().catch(e=>{const target=document.querySelector('#moneyRecords');if(target)target.textContent=e.message});if(page==='care')refreshCare().catch(e=>{const target=document.querySelector('#careRecords');if(target)target.textContent=e.message});
 const crumb=document.querySelector('#crumb');if(crumb)crumb.textContent=({overview:'Overview',students:'Students',cases:'Incidents',notifications:'Notices',reports:'Reports',settings:'School',classes:'Classes',codebook:'Codebook',staff:'Staff',inbox:'Inbox'})[page]||'School';
 const chip=document.querySelector('header .chip');if(chip)chip.textContent=t.year+' · '+t.name;
}
function overview(){
 const list=termCases(), signed=list.filter(c=>c.signed).length;
 const percentage=list.length?Math.round(signed/list.length*100):0;
 const averages=classNames().map(k=>[k,classScore(k),roster().filter(s=>s.className===k)]);
 const mean=roster().length?round(roster().reduce((n,s)=>n+score(s),0)/roster().length):0;
 return `${pendingInboxBanner()}<section class="intro"><div><h1>Discipline overview</h1><p>${esc(term().name)} · Conduct marks out of ${term().max}</p></div><div class="toolbar">${button('findStudent','Find student','','students')}<button data-student-scan>${icon('scan')} Scan card</button> ${button('incident','Record incident','primary','plus')}</div></section>
 <section class="summary"><div><div class="summary-labels"><span>Case acknowledgment</span><span>${signed} signed · ${list.length-signed} pending</span></div><div class="scorestrip" aria-label="${percentage}% signed"><span class="done" style="width:${percentage}%"></span><span class="pending" style="width:${list.length?100-percentage:0}%"></span></div></div><div class="stats">${[[roster().length,'Students'],[list.length,'Incidents'],[mean,'Average marks']].map(([n,s])=>`<div><b>${n}</b><small>${s}</small></div>`).join('')}</div></section>
 <div class="board school-board"><section class="panel timeline"><h2>Activity log</h2><small>Recent incidents</small>${list.slice(0,5).map(c=>`<article class="timeline-item"><time>${esc(c.date.slice(5))}</time><div><strong>${esc(c.category)}</strong><small>${esc(c.className)} · −${c.points} marks</small></div></article>`).join('')||'<p>No incidents this term.</p>'}</section>
 ${panel('Class marks',table(['Class','Shared marks','Student average'],averages.map(([k,n,m])=>[esc(k),n+'/'+term().max,m.length?round(m.reduce((a,s)=>a+score(s),0)/m.length)+'/'+term().max:'—'])))}
 <section class="panel dark"><h2>Acknowledgments</h2><strong class="big">${percentage}%</strong><small>${signed} of ${list.length} cases signed</small><div class="dots" aria-hidden="true">${Array.from({length:50},(_,i)=>`<i class="${(i*17)%50<Math.round(percentage/2)?'on':''}"></i>`).join('')}</div></section>
 ${panel('Incident breakdown',`<div class="bars">${[...new Set([...data.offenses.map(o=>o.name),...list.map(c=>c.category)])].map(name=>{const n=list.filter(c=>c.category===name).length;return `<div class="bar"><span>${esc(name)}</span><div class="track"><div class="fill" style="width:${100*n/Math.max(1,list.length)}%"></div></div><b>${n}</b></div>`}).join('')}</div>`)}
 <section class="panel conduct-panel"><h2>Conduct scores</h2><div class="conduct-score"><div class="ring" style="--part:${100*mean/term().max}%"><div><strong>${mean}</strong><span>out of ${term().max}</span></div></div><div class="conduct-caption"><strong>${round(100*mean/term().max)}%</strong><span>School average</span><small>${roster().length} students · ${esc(term().name)}</small></div></div></section></div>`;
}
function students(){
 return panel('Student directory',`<div class="line"><input id="studentSearch" aria-label="Search students" placeholder="Search name, code, class or phone"><div class="toolbar">${button('findStudent','Find student','','students')}<button data-student-scan>${icon('scan')} Scan card</button>${manage()?button('student','Add student','primary','plus')+button('import','Upload Excel','','reports')+button('move','Move students'):''}</div></div><div class="form-grid"><label>Class folder<select id="directoryClass">${opts([['','All classes'],...classNames()],directoryFilters.className)}</select></label><label>Status<select id="directoryStatus">${opts([['','All statuses'],'Good standing','Needs support','Priority review','Suspended','Absent','Left school','Home leave','Overdue return','With nurse'],directoryFilters.status)}</select></label><label>Sort<select id="directorySort">${opts([['name','Name A-Z'],['marks','Lowest conduct marks'],['incidents','Most incidents'],['className','Class']],directoryFilters.sort)}</select></label></div><div id="studentList">${studentTable('')}</div>`);
}
function attendanceStatus(s){const home=studentCarePresence.find(r=>r.code===s.code&&r.kind==='home'&&r.status==='departed');if(home)return new Date(home.expectedReturn)<new Date()?'Overdue return':'Home leave';if(studentCarePresence.some(r=>r.code===s.code&&r.kind==='visit'&&r.status==='arrived'))return 'With nurse';const active=studentSanctions.find(r=>r.student_code===s.code&&String(r.start_date).slice(0,10)<=today()&&String(r.end_date).slice(0,10)>=today()&&['Suspension','Weekend suspension','Absent'].includes(r.kind));return active?(active.kind==='Absent'?'Absent':'Suspended'):(s.attendance||'At school')}
function conductStatus(s){const p=data.disciplinePolicy||{warningPct:50,reviewPct:25,repeatCount:3},pct=score(s)/term().max*100;return pct<=p.reviewPct?'Priority review':pct<=p.warningPct||termCases().filter(c=>c.members.includes(s.code)).length>=p.repeatCount?'Needs support':'Good standing'}
function studentPhoto(s){return s.photoUrl&&/^https:\/\/res\.cloudinary\.com\//.test(s.photoUrl)?`<img class="student-photo" src="${esc(s.photoUrl)}" alt="${esc(s.name)}" loading="lazy" referrerpolicy="no-referrer">`:`<span class="student-avatar">${esc(s.name[0]||'?')}</span>`}
function classFolderCards(groups,attribute){return groups.length?`<div class="class-folder-grid" aria-label="Class folders">${groups.map(g=>`<article class="class-folder-card"><button class="class-folder-open" ${attribute}="${esc(g.name)}" aria-label="Open class ${esc(g.name)}"><span class="class-folder-icon">${icon('folder')}</span><span><strong>${esc(g.name)}</strong><small>${g.count} student${g.count===1?'':'s'}</small></span><span class="folder-open-label">Open folder</span></button>${g.detail?'<p>'+esc(g.detail)+'</p>':''}${g.actions?'<div class="toolbar">'+g.actions+'</div>':''}</article>`).join('')}</div>`:'<p>No classes registered in this term.</p>'}
function classDisciplineExports(name,count){return count?`<button data-conduct-export="excel" data-class="${esc(name)}">Discipline marks Excel</button><button data-conduct-export="pdf" data-class="${esc(name)}">Discipline marks PDF</button>`:''}
function studentTable(query){
 const rows=roster().filter(s=>query.toLowerCase().split(/\s+/).every(q=>[s.name,s.code,s.className,s.phone].join(' ').toLowerCase().includes(q))&&(!directoryFilters.className||s.className===directoryFilters.className)&&(!directoryFilters.status||[attendanceStatus(s),conductStatus(s)].includes(directoryFilters.status))).sort((a,b)=>directoryFilters.sort==='marks'?score(a)-score(b):directoryFilters.sort==='incidents'?termCases().filter(c=>c.members.includes(b.code)).length-termCases().filter(c=>c.members.includes(a.code)).length:String(a[directoryFilters.sort]).localeCompare(String(b[directoryFilters.sort])));
 const heading=`<p class="muted">${rows.length} students found</p>`;
 if(!directoryFilters.className&&!query.trim()&&!directoryFilters.status)return heading+'<p>Open a class folder to see its students. Search by name, student code or class across all folders.</p>'+classFolderCards(classNames().map(name=>{const people=rows.filter(s=>s.className===name),c=data.classes.find(c=>c.name===name);return {name,count:people.length,detail:c?.level||'',actions:classDisciplineExports(name,people.length)}}),'data-directory-folder');
 const breadcrumb=directoryFilters.className?`<nav class="folder-breadcrumb" aria-label="Class folder"><button data-directory-folder="">All classes</button><span aria-hidden="true">/</span><strong>${esc(directoryFilters.className)}</strong></nav>`:'';
 return breadcrumb+heading+classNames().filter(k=>directoryFilters.className?k===directoryFilters.className:rows.some(s=>s.className===k)).map(k=>{const group=rows.filter(s=>s.className===k);return `<section class="class-folder-content"><h3>${esc(k)}</h3><div class="toolbar">${classDisciplineExports(k,roster().filter(s=>s.className===k).length)}</div>${table(['Student / code','Parent phone','Marks','Support indicator','School status'],group.map(s=>[studentPhoto(s)+profileButton(s),esc(s.phone||'-'),score(s)+'/'+term().max,studentIndicator(s),esc(attendanceStatus(s))]))}</section>`}).join('');
}
function cases(){
 return `<section class="panel case-register"><h2>Incident register</h2><div class="line"><input id="caseSearch" aria-label="Search incidents" placeholder="Search student, class, offense or staff"><div class="toolbar">${button('incident','Record incident','primary','plus')}</div></div><div id="caseList">${caseTable()}</div></section>`;
}
function caseTable(query=''){
 return table(['Subject','Incident','Marks','Date','Recorded by','Acknowledgment'],termCases().filter(c=>[c.target,find(c.target)?.name,c.category,c.className,c.officer,c.notes,c.date].join(' ').toLowerCase().includes(query.toLowerCase())).map(c=>[
 c.scope==='student'&&find(c.target)?profileButton(find(c.target)):esc(c.target)+' <small>Whole class</small>',
 esc(c.category)+`<br><button data-parent-issue="create" data-code="${esc(c.members[0]||'')}" data-parent-incident="${esc(c.id)}">Request parent comment</button>`+(c.notes?`<br><small class="case-notes">${esc(c.notes)}</small>`:''),
 `<span class="${c.points?'bad':'chip'}">${c.points?'Deducted '+c.points:esc(c.response||'Incident only')+' - no marks deducted'}</span>`,esc(c.date),esc(c.officer),
 c.signed?'<span class="chip green">Signed</span>':`<button class="chip amber" data-sign="${esc(c.id)}">Mark signed</button>`
 ]));
}
function notifications(){
 return panel('Parent notices',`<div class="line"><p class="muted">${providerConfigured?'Select Send to submit this WhatsApp template message.':'WhatsApp messages are ready as drafts. Configure the WhatsApp API and approved notice template on the server to send.'}</p>${manage()?button('templates','Edit WhatsApp template'):''}</div>${table(['Channel','Recipient','Message','Status'],data.notices.filter(n=>n.term===term().id).map(n=>{const d=deliveries.find(d=>d.id===n.id);return [esc(n.channel),esc(n.name)+'<br><small>'+esc(n.phone)+'</small>',`<span class="notice-copy">${esc(n.message)}</span>`,`<span class="chip">${esc(d?.status||'Draft')}</span>${d?.error?'<small>'+esc(d.error)+'</small>':''}${(!d||d.status==='failed')&&n.id&&n.channel==='WhatsApp'?'<button data-send="'+esc(n.id)+'" '+(!providerConfigured?'disabled':'')+'>Send WhatsApp</button>':''}`]}))}`);
}
function reports(){
 const selected=(name,value)=>filters[name]===value?'selected':'';
 return studentTermReportPanel()+panel('Reports and term exports',`<button data-conduct-export="excel">Export class discipline marks for Urubuto / CAMIS</button><form id="reportForm"><div class="form-grid">
 <label>Report type<select name="type"><option value="incidents">Incident register</option><option value="scores" ${selected('type','scores')}>Student scores / bulletin</option><option value="classes" ${selected('type','classes')}>Class summary</option><option value="notices" ${selected('type','notices')}>Parent notices</option><option value="moves" ${selected('type','moves')}>Transfers, repeats and promotions</option><option value="offenses" ${selected('type','offenses')}>Offense analysis</option>${manage()?`<option value="staff" ${selected('type','staff')}>Staff performance</option>`:''}<option value="codebook" ${selected('type','codebook')}>School discipline codebook</option><option value="risk" ${selected('type','risk')}>At-risk students (below 50%)</option><option value="repeat" ${selected('type','repeat')}>Repeat incidents by student</option><option value="pending" ${selected('type','pending')}>Pending acknowledgments</option><option value="term" ${selected('type','term')}>Full term workbook</option></select></label>
 <label>From date<input type="date" name="from" value="${esc(filters.from||'')}"></label><label>To date<input type="date" name="to" value="${esc(filters.to||'')}"></label>
 <label>Class<select name="className"><option value="">All classes</option>${opts(classNames(),filters.className)}</select></label>
 <label>Offense<select name="category"><option value="">All offenses</option>${opts([...new Set([...data.offenses.map(o=>o.name),...termCases().map(c=>c.category)])],filters.category)}</select></label>
 <label>Recorded by<select name="officer"><option value="">All staff</option>${opts([...new Set(termCases().map(c=>c.officer))],filters.officer)}</select></label>
 ${manage()?`<label>Staff performance report for<select name="staffId"><option value="">All staff in your team</option>${opts(staffRows.map(s=>[s.id,s.name+' · '+s.role]),filters.staffId)}</select></label>`:''}
 <label>Acknowledgment<select name="ack"><option value="">Any status</option>${opts([['signed','Signed'],['pending','Pending']],filters.ack)}</select></label>
 <label>Search<input name="q" placeholder="Name, student code, class or notes" value="${esc(filters.q||'')}"></label>
 </div><p class="muted">Date filters apply to incidents, notices and moves. Offense, staff and acknowledgment filters apply to incidents. Student and class scores reflect the selected term. After a move, the destination class supplies the opening mark and recorded deductions stay with the student. Full term exports include every row for that term.</p><p id="formStatus" role="status"></p><div class="toolbar"><button name="format" value="preview">Preview</button><button name="format" value="excel" class="primary">${icon('reports')} Download Excel</button><button name="format" value="pdf">Download PDF</button></div></form><div id="reportPreview"></div>`);
}
function settings(){
 const t=term();
 return panel('School settings',`<p class="muted">Headmaster → Head of discipline → Patrons and matrons. All four roles can record deductions.</p>
 <div class="toolbar">${manage()?button('term','End term & start next','primary','plus')+button('scale','Edit term marks')+button('classmark','Set class marks')+button('offense','Manage offenses')+button('templates','Message templates'):''}</div>
 <h3>School identity</h3><p><strong>${esc(data.school.name)}</strong><br>${esc(data.school.location)}<br>${esc(data.school.phone)} · ${esc(data.school.email)}</p><div class="toolbar">${manage()?button('school','Edit school profile')+button('staffList','Manage staff')+(identity.role==='Headmaster'?'<button data-production="retire">Remove demo setup</button>':''):''}${manage()?button('backup','Export complete school data'):''}</div><h3>Term marks</h3><p>${esc(t.year)} · ${esc(t.name)} · ${t.max} maximum marks${t.roster?' · Archived roster':''}</p>
 <h3>Offense defaults</h3>${table(['Offense','Default deduction'],data.offenses.map(o=>[esc(o.name),o.points??'Entered at recording']))}`);
}
function profile(code){
 const s=roster().find(s=>s.code===code)||find(code);
 if(!s){notice('Student record unavailable');return}
 show(`${studentPhoto(s)}<h2>${esc(s.name)}</h2>${studentIndicator(s)}<p>${esc(attendanceStatus(s))}</p><p class="notice-copy">${esc(s.supportNote||'')}</p><p class="muted">${esc(s.code)} · ${esc(s.className)} · Parent ${esc(s.phone||'—')}</p><div class="line"><strong>Conduct balance · ${esc(term().name)}</strong><span class="chip">${score(s)}/${term().max}</span></div><section class="student-history"><div class="line"><h3>Past incidents</h3><label class="history-filter">Show<select id="historyScope" data-code="${esc(code)}" aria-label="Incident history period"><option value="all">All terms</option><option value="current">Selected term</option></select></label></div><div id="studentHistory">${studentHistory(code)}</div></section><h3>Academic performance</h3><div id="profilePerformance" data-code="${esc(code)}">Loading performance...</div><h3>Nurse visits &amp; home leave</h3><div id="profileCareHistory" data-code="${esc(code)}">Loading visit and leave history...</div><div class="toolbar profile-actions"><button data-parent-issue="create" data-code="${esc(code)}">Contact parent / signal issue</button><button data-money-profile="${esc(code)}">Student money account</button><button data-conduct-export="excel" data-code="${esc(code)}">Discipline marks Excel</button><button data-conduct-export="pdf" data-code="${esc(code)}">Discipline marks PDF</button>${!term().roster?'<button class="primary" data-incident="'+esc(code)+'">Record incident</button>':''}${manage()&&!term().roster?`<button data-portal="sanction" data-code="${esc(code)}">Record management action</button>`:''}<button data-profile-details="${esc(code)}">Academic marks &amp; management actions</button>${button('findStudent','Find another student','','students')}${manage()?'<button data-edit="'+esc(code)+'">Edit profile &amp; picture</button>':''}</div>`);
 modal.classList.add('wide-dialog');careProfileHistory(code);loadProfilePerformance(code);
}
function studentHistory(code,scope='all'){
 const records=data.incidents.filter(c=>c.members.includes(code)&&(scope!=='current'||c.term===term().id)).sort((a,b)=>b.date.localeCompare(a.date));
 if(!records.length)return '<p class="history-empty">No past incidents recorded '+(scope==='current'?'in the selected term.':'across any term.')+'</p>';
 return `<p class="muted">${records.length} incident${records.length===1?'':'s'} · Newest first. Includes whole-class incidents affecting this student.</p>`+table(['Date / term','Incident / notes','Deduction','Recorded by','Acknowledgment'],records.map(c=>{const t=data.terms.find(t=>t.id===c.term);return [esc(c.date)+`<br><small>${esc(t?t.year+' · '+t.name:'Unknown term')} · ${esc(c.className)}</small>`,`<strong>${esc(c.category)}</strong>${c.scope==='class'?'<br><span class="chip">Whole class</span>':''}<br><span class="notice-copy">${esc(c.notes||'')}</span>`,`<span class="${c.points?'bad':'chip'}">${c.points?'Deducted '+c.points:esc(c.response||'Incident only')+' - no marks deducted'}</span><br><small>Term maximum: ${esc(t?.max??'—')}</small>`,esc(c.officer),c.signed?'<span class="chip green">Signed</span>':'<span class="chip amber">Pending</span>']}));
}
function dialogForm(id,title,contents,label='Save'){
 show(`<h2>${title}</h2><form id="${id}">${contents}<p id="formStatus" role="status"></p><button class="primary">${label}</button></form>`);
}
function field(label,name,value='',type='text',attrs='required'){
 return `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${attrs}></label>`;
}
function incident(code=''){
 if(term().roster){notice('This term is archived');return}
 dialogForm('incidentForm','Record incident',`
 <div class="form-grid"><label>Response<select name="response">${opts(['Deduction','Incident only','Warning'])}</select></label><label>Apply to<select name="scope">${opts([['student','One student'],['class','Whole class']])}</select></label>
 <label id="studentTarget">Student<select name="student">${opts([['','Select a student'],...data.students.map(s=>[s.code,s.name+' · '+s.className])],code)}</select></label>
 <label id="classTarget" hidden>Class<select name="className">${opts(classNames())}</select></label>
 <label>Offense<select name="category">${opts(data.offenses.map(o=>o.name))}</select></label>
 ${field('Custom offense','custom','','text','maxlength="80" disabled')}
 ${field('Marks to deduct','points',data.offenses[0].points,'number','required min="0.01" step="0.01"')}
 ${field('Incident date','date',today(),'date','required max="'+today()+'"')}</div>
 <label>Incident notes<textarea name="notes" rows="3" maxlength="500" required></textarea></label>
 <small>Change the suggested deduction if the incident calls for a different amount.</small><section class="student-history" id="incidentStudentHistory" ${code?'':'hidden'}><h3>Past incidents · all terms</h3><div id="incidentHistoryContent">${code?studentHistory(code):''}</div></section>`,'Save incident');
}
function studentForm(code=''){
 const s=find(code)||{};
 dialogForm('studentForm',code?'Edit student':'Add student',`
 <input type="hidden" name="original" value="${esc(code)}">
 <p>Student codes stay on each student record. Excel marks uploads can use names and classes without codes.</p>${field('Student name','name',s.name)}${field('Student code / SDMS ID','code',s.code,'text',code?'required readonly':'required maxlength="40"')}
 ${field('Class','className',s.className||directoryFilters.className,'text',code?'required readonly':'required maxlength="30"')}
 ${field('Parent phone','phone',s.phone,'tel','placeholder="+250..."')}${studentDetailFields(s)}`);
}
function studentLookup(){dialogForm('studentLookupForm','Find student',`<p>Search by name, code or class. Choose a matching student to open the profile.</p>${field('Name, code or class','code','','search','required autofocus')}`,'Find student')}
async function lookup(code){if(!portalRole()){const viewing=data.active;await loadData();if(data.terms.some(t=>t.id===viewing))data.active=viewing;}const people=portalRole()?portalData.students:roster(),exact=people.find(s=>s.code===code.trim().toUpperCase());if(exact){await showStudentDetails(exact.code);return}const words=code.trim().toLowerCase().split(/\s+/),matches=people.filter(s=>words.every(w=>[s.name,s.code,s.className].join(' ').toLowerCase().includes(w)));if(!matches.length)throw Error('No student matches this name, code or class.');if(matches.length===1){await showStudentDetails(matches[0].code);return}show('<h2>Select a student</h2>'+table(['Name','Class','Code','Open'],matches.map(s=>[esc(s.name),esc(s.className),esc(s.code),`<button data-lookup="${esc(s.code)}">View student</button>`])))}
function admin(action){
 const t=term();
 if(!manage())throw Error('This action requires the Headmaster or Head of discipline.');
 if(action==='student')studentForm();
 if(action==='school')schoolForm();
 if(action==='class')classForm();
 if(action==='staff')staffForm();
 if(action==='term')dialogForm('termForm','End term & start next',`<p class="muted">This closes the current open term and creates the next one. The old roster, conduct marks, academic results and incidents remain available in the archived term. New conduct marks start at the next term maximum.</p>${field('Academic year','year',t.year)}${field('Term name','name','Term '+(data.terms.length+1))}${field('Maximum marks','max',t.max,'number','required min="0.01" step="0.01"')}`);
 if(action==='scale')dialogForm('scaleForm','Edit term marks',field('Academic year','year',t.year)+field('Term name','name',t.name)+field('Maximum marks','max',t.max,'number','required min="0.01" step="0.01"'));
 if(action==='classmark')dialogForm('classmarkForm','Set class opening marks',`<p class="muted">Enter the class baseline before deductions recorded in this term.</p><label>Class<select name="className" required>${opts(classNames())}</select></label>${field('Opening marks','marks',base(classNames()[0]),'number','required min="0" step="0.01"')}`);
 if(action==='offense')offenseForm();
 if(action==='templates')dialogForm('templatesForm','WhatsApp parent message',`<p class="muted">Draft preview fields: {student}, {class}, {points}, {incident}, {score}, {maximum}, {date}. The approved WhatsApp template name is configured on the server.</p><label>WhatsApp<textarea name="WhatsApp" required rows="4" maxlength="1000">${esc(data.templates.WhatsApp||'')}</textarea></label>`);
 if(action==='import'){
   importPlan=null;
   show(`<h2>Import students from Excel</h2><p class="muted">Use the first worksheet. Required columns are Name, Code and Class. Photo URL is optional; use a Cloudinary image upload URL and check the preview. Store Parent phone as text to retain the + or leading zeros.</p>${button('template','Download Excel template','','reports')}<form id="importForm"><label>Excel workbook<input type="file" name="file" accept=".xlsx" required></label><p id="formStatus" role="status"></p><button class="primary">Review import</button></form>`);
 }
 if(action==='move')dialogForm('moveForm','Move students',`<p class="muted">Choose individual students below, or select a source class to move everyone in it.</p><section class="move-student-picker"><div class="move-picker-heading"><label for="moveStudentSearch">Students <small>(optional)</small></label><span class="move-selected-count" data-move-count>0 selected</span></div><input id="moveStudentSearch" type="search" placeholder="Search by student or class" autocomplete="off"><div class="move-student-list">${data.students.map(s=>`<label class="move-student-option" data-move-student="${esc((s.name+' '+s.code+' '+s.className).toLowerCase())}"><input type="checkbox" name="codes" value="${esc(s.code)}"><span><strong>${esc(s.name)}</strong><small>${esc(s.code)} · ${esc(s.className)}</small></span></label>`).join('')}</div><small class="move-picker-hint">Select any students to move them together.</small></section><div class="form-grid"><label>Source class<select name="source"><option value="">Choose class</option>${opts([...new Set(data.students.map(s=>s.className))])}</select></label><label>Move type<select name="type">${opts(['Class transfer','Promotion','Repeat year'])}</select></label>${field('Destination class','destination')}${field('Effective date','date',today(),'date','required max="'+today()+'"')}</div>`,'Save movement');
}
function message(text,form){
 const status=form?.querySelector('#formStatus')||modal.querySelector('#formStatus');
 if(status)status.textContent=text;else notice(text);
}
function requireOpen(){if(term().roster)throw Error('Select the current open term to make this change.')}
function parentDrafts(c,members){
 for(const person of members.filter(s=>s.phone)){
   const fields={student:person.name,class:person.className,points:c.points,incident:c.category,score:score(person),maximum:term().max,date:c.date};
   const body=data.templates.WhatsApp;
   data.notices.unshift({term:c.term,incident:c.id,date:c.date,className:person.className,code:person.code,name:person.name,phone:person.phone,channel:'WhatsApp',message:body.replace(/\{(\w+)\}/g,(whole,key)=>fields[key]??whole)});
 }
}
function studentValues(raw){
 const photoUrl=String(raw.photoUrl||'').trim(),attendance=raw.attendance||'At school',supportNote=raw.supportNote||'';if(photoUrl&&!/^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(photoUrl))throw Error('Use a Cloudinary image upload URL.');
 const name=String(raw.name??'').trim(),code=String(raw.code??'').trim().toUpperCase(),className=String(raw.className??'').trim().toUpperCase(),phone=String(raw.phone??'').trim().replace(/[ ()-]/g,'');
 if(!name||!code||!className)throw Error('Name, code and class are required.');
 if(phone&&!/^\+?\d{8,15}$/.test(phone))throw Error('Parent phone must contain 8–15 digits and may start with +.');
 return {name,code,className,phone,photoUrl,attendance,supportNote};
}
async function reviewImport(file){
 const rows=await readWorkbook(file);
 const header=(rows.shift()||[]).map(s=>String(s??'').toLowerCase().replace(/[^a-z0-9]/g,''));
 const aliases={name:['name','fullname','studentname','names'],code:['code','studentcode','sdmsid','sdmscode'],className:['class','classname'],photoUrl:['photourl','photo','cloudinaryurl'],phone:['parentphone','parentphonenumber','phone','guardianphone']};
 const columns=Object.fromEntries(Object.entries(aliases).map(([key,names])=>[key,header.findIndex(h=>names.includes(h))]));
 if(['name','code','className'].some(k=>columns[k]<0))throw Error('Add Name, Code and Class headers in the first row.');
 const plan=[], errors=[], seen=new Set();
 rows.forEach((row,i)=>{
   if(!row.some(v=>String(v??'').trim()))return;
   try{
     const s=studentValues(Object.fromEntries(Object.entries(columns).map(([key,index])=>[key,row[index]])));
     if(seen.has(s.code)||find(s.code))throw Error('Student code already exists: '+s.code);
     if(!data.classes.some(c=>c.name===s.className))throw Error('Unknown class '+s.className+'. Create it in Classes first.');
     seen.add(s.code);plan.push(s);
   }catch(e){errors.push('Row '+(i+2)+': '+e.message)}
 });
 importPlan=plan;
 show(`<h2>Review student import</h2><p>${plan.length} ready to add · ${errors.length} skipped</p>${errors.length?`<ul>${errors.slice(0,20).map(e=>`<li>${esc(e)}</li>`).join('')}</ul>`:''}${table(['Name','Code','Class','Parent phone','Photo'],plan.slice(0,12).map(s=>[...[s.name,s.code,s.className,s.phone].map(esc),studentPhoto(s)]))}${plan.length?button('commitImport','Import '+plan.length+' students','primary'):''}`);
}
function download(blob,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function reportData(filters,all=false){
 const f=all?{}:filters,t=term();
 const matches=(...items)=>!f.q||items.join(' ').toLowerCase().includes(f.q.toLowerCase());
 const dates=d=>(!f.from||d>=f.from)&&(!f.to||d<=f.to);
 const sameClass=k=>!f.className||k===f.className;
 const records=termCases().filter(c=>dates(c.date)&&sameClass(c.className)&&(!f.category||c.category===f.category)&&(!f.officer||c.officer===f.officer)&&(!f.ack||c.signed===(f.ack==='signed'))&&matches(c.target,find(c.target)?.name,c.category,c.className,c.officer,c.notes));
 const people=roster().filter(s=>sameClass(s.className)&&matches(s.code,s.name,s.className,s.phone));
 return {
  Incidents:[['Date','Scope','Subject code or class','Student','Class','Offense','Deduction','Staff','Acknowledgment','Notes','Affected student codes'],...records.map(c=>[c.date,c.scope,c.target,c.scope==='student'?find(c.target)?.name||'':'',c.className,c.category,c.points,c.officer,c.signed?'Signed':'Pending',c.notes,c.members.join(', ')])],
  'Student scores':[['Code','Name','Class','Conduct marks','Maximum','Parent phone'],...people.map(s=>[s.code,s.name,s.className,score(s),t.max,s.phone])],
  'Class summary':[['Class','Opening marks','Current shared marks','Average student marks','Maximum','Student count'],...classNames().filter(k=>sameClass(k)&&matches(k)).map(k=>{const group=roster().filter(s=>s.className===k);return [k,base(k),classScore(k),group.length?round(group.reduce((n,s)=>n+score(s),0)/group.length):'',t.max,group.length]})],
  'Parent notices':[['Date','Student code','Name','Class','Parent phone','Channel','Status','Message'],...data.notices.filter(n=>n.term===t.id&&dates(n.date)&&sameClass(n.className)&&matches(n.name,n.code,n.phone,n.message)).map(n=>[n.date,n.code,n.name,n.className,n.phone,n.channel,'Preview',n.message])],
  'Offense analysis':[['Offense','Incidents','Total deductions'],...[...new Set(records.map(c=>c.category))].map(k=>[k,records.filter(c=>c.category===k).length,round(records.filter(c=>c.category===k).reduce((n,c)=>n+c.points,0))])],
  'At-risk students':[['Code','Name','Class','Score','Maximum'],...people.filter(s=>score(s)/t.max<.5).map(s=>[s.code,s.name,s.className,score(s),t.max])],
  'Repeat incidents':[['Code','Name','Class','Incidents in range','Term score','Maximum'],...people.filter(s=>records.filter(c=>c.members.includes(s.code)).length>1).map(s=>[s.code,s.name,s.className,records.filter(c=>c.members.includes(s.code)).length,score(s),t.max])],
  'Pending acknowledgments':[['Date','Subject','Offense','Staff','Notes'],...records.filter(c=>!c.signed).map(c=>[c.date,c.target,c.category,c.officer,c.notes])],
  'Student moves':[['Date','Type','Student code','Student','From','To','Recorded by'],...data.moves.filter(m=>m.term===t.id&&dates(m.date)&&(sameClass(m.from)||sameClass(m.to))&&matches(m.code,m.name,m.from,m.to,m.type)).map(m=>[m.date,m.type,m.code,m.name,m.from,m.to,m.staff])]
 };
}
async function runReport(format,values){
 const t=term();
 if(values.type!=='term'&&values.from&&values.to&&values.from>values.to)throw Error('Start date must come before end date.');
 filters=values;
 const titles={incidents:'Incidents',scores:'Student scores',classes:'Class summary',notices:'Parent notices',moves:'Student moves',offenses:'Offense analysis',staff:'Staff activity',risk:'At-risk students',repeat:'Repeat incidents',pending:'Pending acknowledgments'};
 let sheets=reportData(values,values.type==='term');
 if(values.type==='codebook'){sheets={'School discipline codebook':[['Offense','Default marks deducted','Punishment / response','Guidance'],...data.offenses.filter(o=>!values.q||[o.name,o.punishment,o.description].join(' ').toLowerCase().includes(values.q.toLowerCase())).map(o=>[o.name,o.points??'Case-by-case',o.punishment||'Determined by the discipline office',o.description||'Marks may be adjusted to the circumstances.'])]}}
 else if(values.type==='staff'){const staff=await api('/api/staff?'+new URLSearchParams({termId:t.id,...values}));sheets={'Staff performance':staffSheetRows(staff)}}
 else if(values.type!=='term'){const title=titles[values.type];sheets={[title]:sheets[title]}}else{sheets['Term configuration']=[['Academic year','Term','Maximum'],[t.year,t.name,t.max]];sheets['Offense defaults']=[['Offense','Default marks','Punishment','Guidance'],...data.offenses.map(o=>[o.name,o.points??'Adjustable',o.punishment||'',o.description||''])];sheets['Message templates']=[['Channel','Template'],...Object.entries(data.templates)];}
 const metadata=[['School',data.school.name],['Location',data.school.location],['Contacts',data.school.phone+' · '+data.school.email],['Imyitwarire discipline report'],['System-generated'],['Academic year',t.year],['Term',t.name],['Maximum marks',t.max],['Generated on',today()],['Generated by',identity.name]];
 if(values.type!=='term')metadata.push(['From',values.from||'Any'],['To',values.to||'Any'],['Class',values.className||'All'],['Offense',values.category||'All'],['Staff',values.officer||'All'],['Acknowledgment',values.ack||'Any'],['Search',values.q||'']);
 if(format==='excel'){download(workbook({Report:metadata,...sheets},{localize:true}),'imyitwarire-'+values.type+'-'+today()+'.xlsx');return}
 const html=`<div class="report-letterhead"><span class="report-seal">${icon('brand')}</span><div><h2>${esc(data.school.name)}</h2><p>${esc(data.school.location)} · ${esc(data.school.phone)}<br>${esc(data.school.email)}</p></div></div>`+metadata.map(([k,v])=>`<div><strong>${esc(k)}</strong> ${esc(v||'')}</div>`).join('')+Object.entries(sheets).map(([title,[headers,...rows]])=>`<h3>${esc(title)}</h3>`+table(headers,rows.map(row=>row.map(esc)))).join('');
 const preview=document.querySelector('#reportPreview');
 if(preview)preview.innerHTML=html;
 if(format==='pdf')await exportPdf(sheets,metadata,values);
}
function saveIncident(f){
 requireOpen();
 const scope=f.scope, subject=scope==='student'?find(f.student):null;
 const members=scope==='class'?data.students.filter(s=>s.className===f.className):subject?[subject]:[];
 const points=f.response&&f.response!=='Deduction'?0:round(Number(f.points)), category=f.category==='Other'?f.custom.trim():f.category;
 if(!members.length||!category||!f.notes.trim())throw Error('Choose a subject, enter an offense and add incident notes.');
 if(!Number.isFinite(points)||points<0||points>term().max)throw Error('Enter marks between 0 and '+term().max+'.');
 if(scope==='class'&&points>classScore(f.className))throw Error('Deduction exceeds the remaining shared class marks.');
 if(scope==='student'&&points>score(subject))throw Error('Deduction exceeds the student’s remaining marks.');
 const c={id:crypto.randomUUID(),term:term().id,scope,target:subject?.code||f.className,className:subject?.className||f.className,category,response:f.response||'Deduction',points,date:f.date,signed:false,notes:f.notes.trim(),officer:identity.name,members:members.map(s=>s.code)};
 data.incidents.unshift(c);parentDrafts(c,members);
}
function persistForm(id,f,form){
 if(id==='incidentForm'){saveIncident(f);return}
 if(id==='schoolForm'){if(!manage())throw Error('Management role required.');if(f.year!==undefined){const t=term();if(t.roster)throw Error('Choose the current open term.');if(!f.year.trim()||!f.termName.trim()||!Number.isFinite(Number(f.max))||Number(f.max)<=0)throw Error('Enter a term name, academic year and positive maximum.');Object.assign(t,{year:f.year.trim(),name:f.termName.trim(),max:Number(f.max)})}data.school=Object.fromEntries(['name','location','phone','email','motto'].map(k=>[k,f[k].trim()]));return}
 if(id==='classForm'){if(!manage())throw Error('Management role required.');requireOpen();const name=f.name.trim().toUpperCase();if(data.classes.some(c=>c.name===name))throw Error('Class already exists.');data.classes.push({name,level:f.level.trim(),patron:f.patron.trim()});return}
 if(id==='classEditForm'){if(!manage())throw Error('Management role required.');requireOpen();Object.assign(data.classes.find(c=>c.name===f.name),{level:f.level.trim(),patron:f.patron.trim()});return}
 if(!manage())throw Error('This change requires a school management role.');
 if(['studentForm','scaleForm','classmarkForm','moveForm'].includes(id))requireOpen();
 if(id==='studentForm'){
   const s=studentValues(f),existing=find(s.code);
   if(existing&&existing.code!==f.original)throw Error('That student code is already registered.');
   if(!data.classes.some(c=>c.name===s.className))throw Error('Create this class in Classes first.');
   if(existing)Object.assign(existing,s);else data.students.push(s);
 }
 if(id==='termForm'){
   const open=data.terms.find(t=>!t.roster),max=Number(f.max);
   const name=f.name.trim(),year=f.year.trim();
   if(!name||!year||!Number.isFinite(max)||max<=0)throw Error('Enter a term name, academic year and positive maximum.');
   if(data.terms.some(t=>t.name.toLowerCase()===name.toLowerCase()&&t.year===year))throw Error('That term already exists.');
   if(open)open.roster=structuredClone(data.students);
   const t={id:crypto.randomUUID(),name,year,max,bases:{}};
   data.terms.push(t);data.active=t.id;
 }
 if(id==='scaleForm'){
  if(!f.name?.trim()||!f.year?.trim())throw Error('Enter a term name, academic year and positive maximum.');term().name=f.name.trim();term().year=f.year.trim();
   const max=Number(f.max);
   if(!Number.isFinite(max)||max<=0||Object.values(term().bases).some(n=>n>max)||termCases().some(c=>c.points>max))throw Error('The maximum must cover existing class marks and recorded deductions.');
   term().max=max;
 }
 if(id==='classmarkForm'){
   const n=Number(f.marks);
   if(!classNames().includes(f.className)||!Number.isFinite(n)||n<0||n>term().max)throw Error('Choose a class and enter marks within this term’s maximum.');
   term().bases[f.className]=n;
 }
 if(id==='offenseForm'){
   const name=f.name.trim(),points=f.points?Number(f.points):null;
   if(!name)throw Error('Enter an offense name.');
   if(points!==null&&(!Number.isFinite(points)||points<=0))throw Error('Enter a positive deduction or leave it blank.');
   const item=data.offenses.find(o=>o.name.toLowerCase()===name.toLowerCase());
   if(item&&!f.original)throw Error('This offense already exists. Use Edit in the codebook.');
   const values={name,points:name==='Other'?null:points,punishment:f.punishment.trim(),description:f.description.trim()};
   if(item)Object.assign(item,values);else data.offenses.splice(Math.max(0,data.offenses.length-1),0,values);
 }
 if(id==='templatesForm'){
   if(!f.WhatsApp.trim())throw Error('Enter the WhatsApp draft message.');
   data.templates={...data.templates,WhatsApp:f.WhatsApp};
 }
 if(id==='moveForm'){
   const picked=new FormData(form).getAll('codes'),destination=f.destination.trim().toUpperCase();
   const people=data.students.filter(s=>picked.length?picked.includes(s.code):s.className===f.source);
   if(!people.length||!destination)throw Error('Select students or a source class and enter the destination.');
   if(!data.classes.some(c=>c.name===destination))throw Error('Create the destination in Classes first.');
   for(const s of people){
     if(s.className===destination&&f.type!=='Repeat year')continue;
     data.moves.unshift({term:term().id,type:f.type,date:f.date,code:s.code,name:s.name,from:s.className,to:destination,staff:identity.name});
     s.className=destination;
   }
 }
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 try{
   if(b.dataset.page){if(b.dataset.page==='staff'){if(!manage())throw Error('Management role required.');await refreshStaff()}if(b.dataset.page==='inbox')await loadPortal(data.active);page=b.dataset.page;if(modal.open)modal.close();render();window.scrollTo(0,0);return}
   if(b.dataset.directoryFolder!==undefined){directoryFilters.className=b.dataset.directoryFolder;page='students';if(modal.open)modal.close();render();return}
   if(b.dataset.student){profile(b.dataset.student);return}
   if(b.dataset.incident){incident(b.dataset.incident);return}
   if(b.dataset.edit&&manage()){requireOpen();studentForm(b.dataset.edit);return}
   if(b.dataset.sign){
     requireOpen();
     const c=termCases().find(c=>c.id===b.dataset.sign);
     if(c){c.signed=true;c.signedBy=identity.name;c.signedOn=today();await save();render();notice('Acknowledgment recorded.')}
     return;
   }
   if(b.dataset.classedit){classForm(b.dataset.classedit);return}
   if(b.dataset.staffedit){await editStaff(b.dataset.staffedit);return}
   if(b.dataset.offenseedit){if(!manage())throw Error('Management role required.');offenseForm(b.dataset.offenseedit);return}
   if(b.dataset.staffreport){await runReport(b.dataset.staffreport,{type:'staff',...staffFilters,staffId:b.dataset.staffid||''});return}
   if(b.dataset.send){b.disabled=true;try{await api('/api/notices',{method:'POST',body:JSON.stringify({id:b.dataset.send})});await loadDeliveries();render();notice('Message submitted to provider.')}finally{b.disabled=false}return}
   const action=b.dataset.action;
   if(!action)return;
   if(action==='more'){moreNavigation();return}
   if(action==='promotion'){if(!manage())throw Error('Management role required.');promotionForm();return}
   if(action==='promotionBack'){promotionForm(promotionDraft?.input);return}
   if(action==='promotionCommit'){await commitPromotion(b);return}
   if(action==='promotionTemplate'){download(workbook({Placements:[['Student Code','Name','Current Class','New Class'],...data.students.map(s=>[s.code,s.name,s.className,''])]}),'promotion-class-placements.xlsx');return}
   if(action==='codebookExcel'||action==='codebookPdf'){await runReport(action==='codebookExcel'?'excel':'pdf',{type:'codebook',q:document.querySelector('#codebookSearch')?.value||''});return}
   if(action==='staffList'){await showStaff();return}
   if(action==='backup'){if(!manage())throw Error('Management role required to export the school backup.');const portals=await api('/api/portal?export=1');download(new Blob([JSON.stringify({systemGenerated:true,school:data.school,exportedAt:new Date().toISOString(),data,portals},null,2)],{type:'application/json'}),'school-backup-'+today()+'.json');return}
   if(action==='close'){modal.close();return}
   if(action==='incident'){incident();return}
   if(action==='findStudent'){studentLookup();return}
   if(action==='template'){
     download(workbook({Students:[['Name','Code','Class','Parent phone','Photo URL']]}),'student-import-template.xlsx');return;
   }
   if(action==='commitImport'){
     requireOpen();
     if(!manage()||!importPlan||importPlan.some(s=>find(s.code)))throw Error('Review the workbook again before importing.');
     const count=importPlan.length;data.students.push(...importPlan);importPlan=null;await save();modal.close();render();notice(count+' students imported.');return;
   }
   admin(action);
 }catch(error){message(error.message)}
});
document.addEventListener('input',e=>{
 if(e.target.id==='studentSearch')document.querySelector('#studentList').innerHTML=studentTable(e.target.value);
 if(e.target.id==='caseSearch')document.querySelector('#caseList').innerHTML=caseTable(e.target.value);
 if(e.target.id==='codebookSearch')document.querySelector('#codebookList').innerHTML=codebookTable(e.target.value);
 if(e.target.id==='repeaterSearch'){for(const row of modal.querySelectorAll('[data-repeatname]'))row.hidden=!row.dataset.repeatname.includes(e.target.value.toLowerCase())}
});
document.addEventListener('change',async e=>{
 const control=e.target;
 if(control.id==='historyScope'){document.querySelector('#studentHistory').innerHTML=studentHistory(control.dataset.code,control.value);return}
 if(control.id==='termSelect'){data.active=control.value;filters={};try{if(manage())await refreshStaff();render()}catch(e){notice(e.message)}return}
 const form=control.form;
 if(form?.getAttribute('id')!=='incidentForm')return;
 if(control.name==='student'||control.name==='scope'){
   const code=form.elements.student.value,showHistory=form.elements.scope.value==='student'&&!!code;
   form.querySelector('#incidentStudentHistory').hidden=!showHistory;
   form.querySelector('#incidentHistoryContent').innerHTML=showHistory?studentHistory(code):'';
 }
 if(control.name==='scope'){
   form.querySelector('#studentTarget').hidden=control.value!=='student';
   form.querySelector('#classTarget').hidden=control.value!=='class';
 }
 if(control.name==='category'){
   const other=control.value==='Other', custom=form.elements.custom;
   custom.disabled=!other;custom.required=other;
   form.elements.points.value=data.offenses.find(o=>o.name===control.value)?.points??'';
 }
});
document.addEventListener('submit',async e=>{
 const form=e.target;
 if(!form.getAttribute('id')||form.getAttribute('id')==='authForm'||form.getAttribute('id')==='studentScanForm'||form.getAttribute('id')==='selfProfile'||form.getAttribute('id').startsWith('care')||form.getAttribute('id').startsWith('money')||form.getAttribute('id').startsWith('parentTools')||form.getAttribute('id').startsWith('academicTools')||form.getAttribute('id').startsWith('marksGrid')||form.getAttribute('id').startsWith('portal'))return;
 e.preventDefault();
 if(form.dataset.submitting==='true')return;form.dataset.submitting='true';const submitButton=e.submitter||form.querySelector('button[type="submit"],button.primary');if(submitButton)submitButton.disabled=true;
 const f=Object.fromEntries(new FormData(form));
 try{
   if(form.getAttribute('id')==='studentLookupForm'){const submit=form.querySelector('button.primary');submit.disabled=true;try{await lookup(f.code)}finally{submit.disabled=false}return}
   if(form.getAttribute('id')==='reportForm'){await runReport(e.submitter?.value||'preview',f);return}
   if(form.getAttribute('id')==='staffFilterForm'){staffFilters={from:f.from,to:f.to};await refreshStaff();render();return}
   if(form.getAttribute('id')==='promotionForm'){await reviewPromotion(form,f);return}
   if(form.getAttribute('id')==='importForm'){requireOpen();if(!manage())throw Error('This action requires a school management role.');await reviewImport(f.file);return}
   if(form.getAttribute('id')==='staffEditForm'){await api('/api/staff/'+encodeURIComponent(f.id),{method:'PATCH',body:JSON.stringify({...f,assignments:readTeachingAssignments(form),studentCodes:new FormData(form).getAll('studentCodes'),active:f.active==='true'})});modal.close();if(f.id===identity.id){await api('/api/auth',{method:'DELETE'});auth();notice('Account updated. Sign in again.')}else{await showStaff();notice('Staff account updated.')}return}
   if(form.getAttribute('id')==='staffForm'){await api('/api/staff',{method:'POST',body:JSON.stringify({...f,assignments:readTeachingAssignments(form),studentCodes:new FormData(form).getAll('studentCodes')})});modal.close();await showStaff();notice('Staff account created.');return}
   persistForm(form.getAttribute('id'),f,form);await save();modal.close();render();
   notice(form.getAttribute('id')==='incidentForm'?'Incident saved. Parent previews are available for students with a phone number.':'Changes saved.');
 }catch(error){message(error.message,form)}finally{delete form.dataset.submitting;if(submitButton?.isConnected)submitButton.disabled=false}
});
function classes(){
 const t=term();return `${manage()?`<section class="promotion-callout"><div><span class="eyebrow">READY FOR THE NEXT YEAR?</span><h2>Promote a whole year in one go.</h2><p>Choose destination classes, mark repeaters and review. We preserve the old term for you.</p></div>${button('promotion','Start promotion','primary','promotion')}</section>`:''}`+panel('Class folders',`<div class="line"><p>Open a class folder to see students and their profiles. Student codes stay with their records.</p><div class="toolbar">${manage()&&!t.roster?button('class','Add class','primary','plus')+button('classmark','Set class marks')+button('move','Transfer students'):''}</div></div>${classFolderCards(classNames().map(name=>{const c=data.classes.find(c=>c.name===name)||{},count=roster().filter(s=>s.className===name).length;return {name,count,detail:[c.level,c.patron||'No patron / matron assigned','Opening marks '+base(name)+'/'+t.max,'Shared balance '+classScore(name)+'/'+t.max].filter(Boolean).join(' | '),actions:(manage()&&!t.roster?`<button data-classedit="${esc(name)}">Edit class</button>`:'')+classDisciplineExports(name,count)}}),'data-directory-folder')}`)
}
function schoolForm(){const setup=!data.school.name;dialogForm('schoolForm',setup?'Set up your school':'School profile',field('School name','name',data.school.name,'text','required maxlength="160"')+field('Location / address','location',data.school.location,'text','maxlength="200"')+field('School phone','phone',data.school.phone,'tel','maxlength="200"')+field('School email','email',data.school.email,'email','maxlength="200"')+field('Motto','motto',data.school.motto,'text','maxlength="200"')+(setup?'<h3>Term configuration</h3>'+field('Academic year','year',term().year,'text','required maxlength="40"')+field('Term name','termName',term().name,'text','required maxlength="80"')+field('Maximum marks','max',term().max,'number','required min="0.01" max="10000" step="0.01"')+'<p>Save your school details, then create classes, add staff and register students.</p>':''))}

function classForm(name=''){const c=data.classes.find(c=>c.name===name)||{};dialogForm(name?'classEditForm':'classForm',name?'Edit class':'Create class',field('Class name','name',c.name||'','text','required maxlength="30" '+(name?'readonly':''))+field('Level','level',c.level||'','text','maxlength="80"')+field('Assigned patron / matron','patron',c.patron||'','text','maxlength="120"'))}
function staffForm(){dialogForm('staffForm','Create account',field('Full name','name')+field('Email address','email','','email')+`<label>Role<select name="role">${opts(accountRoleChoices().filter(role=>role!=='Parent'))}</select></label>`+accountExtraFields()+'<p class="muted">Parent credentials are issued from Parent follow-up for a specific issue and expire automatically. Staff profiles can be edited after creation.</p>'+field('Temporary password','password','','password','required minlength="12" maxlength="128" autocomplete="new-password"'))}
async function showStaff(){await refreshStaff();page='staff';if(modal.open)modal.close();render()}
async function editStaff(id){const staff=await api('/api/staff'),u=staff.find(u=>u.id===id);dialogForm('staffEditForm','Edit user profile',`<input type="hidden" name="id" value="${esc(id)}">`+field('Full name','name',u.name)+field('Email address','email',u.email,'email')+`<label>Role<select name="role">${opts(accountRoleChoices(),u.role)}</select></label><label>Account status<select name="active">${opts([['true','Active'],['false','Disabled']],String(u.active))}</select></label>`+accountExtraFields(u)+field('New password (leave blank to keep current)','password','','password','minlength="12" maxlength="128" autocomplete="new-password"')+'<p class="muted">Updating an account signs that staff member out of all devices.</p>')}
async function exportPdf(sheets,metadata,values){
 const response=await fetch('/api/reports',{method:'POST',headers:{'Content-Type':'application/json','X-App-Language':window.imyLanguage?.()||'en'},body:JSON.stringify({type:values.type,filters:values,termId:term().id})});
 if(!response.ok){const result=await response.json();throw Error(result.error||'Could not create PDF.');}
 download(await response.blob(),'conduct-'+values.type+'-'+today()+'.pdf');
}

function moreNavigation(){show(`<h2>More school tools</h2><p class="muted">Open the tools you use less often.</p><nav class="more-grid" aria-label="More navigation">${[['classes','Classes'],['codebook','Discipline codebook'],['notifications','Parent notices'],['inbox','Teacher & family inbox'],['parentIssues','Parent follow-up'],['care','Nurse & home leave'],['money','Student money'],...(manage()?[['staff','Staff & accounts']]:[]),['settings','School settings']].map(([id,label])=>`<button data-page="${id}">${icon(id==='settings'?'account':id)}<span>${label}</span></button>`).join('')}</nav>`)}
function offenseForm(name=''){
 const o=data.offenses.find(o=>o.name===name)||{};
 dialogForm('offenseForm',name?'Edit offense':'Add offense',`<input name="original" type="hidden" value="${esc(name)}">`+field('Offense name','name',o.name||'','text',`required maxlength="80" ${name?'readonly':''}`)+field('Suggested marks (blank means case-by-case)','points',o.points??'','number',`min="0.01" step="0.01" ${name==='Other'?'disabled':''}`)+`<label>Punishment / disciplinary response<textarea name="punishment" rows="2" maxlength="500" placeholder="e.g. Written warning and guidance">${esc(o.punishment||'')}</textarea></label><label>Guidance / circumstances<textarea name="description" rows="3" maxlength="1000" placeholder="Explain how this rule is applied">${esc(o.description||'')}</textarea></label><p class="muted">Saved defaults guide staff. The deduction can still be adjusted when recording an incident.</p>`);
}
function codebook(){return `<section class="intro"><div><span class="eyebrow">SCHOOL RULES</span><h1>Discipline codebook</h1><p>A shared reference for offenses and disciplinary responses.</p></div>${manage()?button('offense','Add offense','primary','plus'):''}</section>`+panel('Registered offenses',`<div class="line"><input id="codebookSearch" aria-label="Search offense codebook" placeholder="Search offenses or punishments"><div class="toolbar">${button('codebookExcel','Excel','','reports')}${button('codebookPdf','Download codebook PDF','primary','codebook')}</div></div><div id="codebookList">${codebookTable('')}</div><p class="muted">Suggested deductions can be adjusted for the circumstances. “Other” covers incidents that need an individual decision.</p>`)}
function codebookTable(q){return table(['Offense','Suggested deduction','Punishment / response','Guidance',...(manage()?['Manage']:[])],data.offenses.filter(o=>[o.name,o.punishment,o.description].join(' ').toLowerCase().includes(q.toLowerCase())).map(o=>[esc(o.name),o.points===null?'<span class="chip">Case-by-case</span>':`<span class="deduction">${o.points} marks</span>`,`<span class="notice-copy">${esc(o.punishment||'Determined by the discipline office')}</span>`,`<span class="notice-copy">${esc(o.description||'Use an appropriate response for the circumstances.')}</span>`,...(manage()?[`<button data-offenseedit="${esc(o.name)}">Edit</button>`]:[])]))}
function staffSheetRows(rows){return [['Staff member','Role','Account','Incidents','Signed','Pending','Acknowledged %','Students involved','Last incident'],...rows.map(s=>[s.name,s.role,s.active?'Active':'Disabled',s.incidents,s.signed,s.pending,s.acknowledgment,s.students,s.lastActivity||'No activity'])]}
function staffPage(){
 if(!manage())return panel('Staff','A management role is required.');
 return `<section class="intro"><div><span class="eyebrow">YOUR TEAM</span><h1>Staff & performance</h1><p>${identity.role==='Headmaster'?'Manage your school team and review staff activity.':'Monitor and manage patrons and matrons.'}</p></div>${button('staff','Add staff member','primary','plus')}</section><div class="team-stats">${[[staffRows.length,'Team members'],[staffRows.filter(s=>s.active).length,'Active accounts'],[staffRows.reduce((n,s)=>n+s.incidents,0),'Recorded incidents'],[staffRows.reduce((n,s)=>n+s.pending,0),'Pending acknowledgments']].map(([n,label])=>`<div><strong>${n}</strong><span>${label}</span></div>`).join('')}</div>`+panel('Team activity',`<form id="staffFilterForm" class="staff-filters"><label>From<input type="date" name="from" value="${esc(staffFilters.from||'')}"></label><label>To<input type="date" name="to" value="${esc(staffFilters.to||'')}"></label><button class="primary">Apply dates</button><button type="button" data-staffreport="pdf">${icon('reports')} Team PDF</button><button type="button" data-staffreport="excel">Team Excel</button></form><p class="muted">Activity for ${esc(term().name)}. Acknowledgments show follow-through; deduction totals are not a staff ranking.</p>${table(['Staff member','Role','Account','Incidents','Follow-through','Last activity','Manage / report'],staffRows.map(s=>[`<strong>${esc(s.name)}</strong><br><small>${esc(s.email)}</small>`,esc(s.role),`<span class="chip ${s.active?'green':''}">${s.active?'Active':'Disabled'}</span>`,s.incidents,`${s.signed} signed · ${s.pending} pending<br><small>${s.acknowledgment}% acknowledged · ${s.students} students</small>`,esc(s.lastActivity||'No activity'),`<div class="row-actions"><button data-staffedit="${esc(s.id)}">Edit account</button><button data-staffreport="pdf" data-staffid="${esc(s.id)}">PDF report</button></div>`]))}`);
}
function promotionForm(previous){
 const open=data.terms.find(t=>!t.roster),year=open.year.replace(/\d{4}/g,y=>String(Number(y)+1));
 const sources=[...new Set(data.students.map(s=>s.className))].sort();
 const suggest=k=>k.replace(/^S([1-5])(?=\D|$)/i,(_,n)=>'S'+(Number(n)+1));
 const defaults=previous||{year,name:'Term 1',max:open.max,date:today(),repeaters:[],mappings:sources.map(from=>({from,to:suggest(from)}))};
 dialogForm('promotionForm','Promote students',`<p class="muted">Set up the new year, assign students to their shuffled classes, then review every placement before saving.</p><div class="form-grid">${field('New academic year','year',defaults.year)}${field('Starting term','name',defaults.name)}${field('New term maximum','max',defaults.max,'number','required min="0.01" max="10000" step="0.01"')}${field('Movement date','date',defaults.date,'date','required max="'+today()+'"')}</div><section class="promotion-upload"><div><h3>Upload shuffled class placements</h3><p>Use one row per existing student. Keep the student code unchanged and fill in the new class. This keeps each student’s record and history.</p></div><button type="button" data-action="promotionTemplate">Download placement template</button><label>Completed Excel workbook<input type="file" name="assignmentFile" accept=".xlsx"></label>${previous?.studentAssignments?.length?`<input type="hidden" name="studentAssignments" value="${esc(JSON.stringify(previous.studentAssignments))}"><small>Previously reviewed student placements are saved for this review.</small>`:'<small>Upload a workbook to mix students between classes. Leave it empty to use the class-by-class defaults below.</small>'}</section><details class="promotion-defaults" ${previous?.studentAssignments?.length?'':'open'}><summary>Class-by-class placement defaults</summary><p class="muted">Use these defaults when all students in a class move together.</p><datalist id="promotionClasses">${[...new Set([...data.classes.map(c=>c.name),...sources.map(suggest)])].map(k=>`<option value="${esc(k)}">`).join('')}</datalist><div class="promotion-mappings">${sources.map(from=>`<label><span><strong>${esc(from)}</strong><small>${data.students.filter(s=>s.className===from).length} students</small></span>${icon('arrow')}<input aria-label="Destination for ${esc(from)}" data-promote-from="${esc(from)}" value="${esc(defaults.mappings.find(m=>m.from===from)?.to||suggest(from))}" list="promotionClasses" required maxlength="30"></label>`).join('')}</div></details><details class="repeaters"><summary>Any students repeating a year? <small>Select exceptions</small></summary><input type="search" id="repeaterSearch" placeholder="Find a repeating student" aria-label="Find a repeating student"><div class="repeater-list">${data.students.map(s=>`<label data-repeatname="${esc((s.name+' '+s.code+' '+s.className).toLowerCase())}"><input type="checkbox" name="repeaters" value="${esc(s.code)}" ${defaults.repeaters.includes(s.code)?'checked':''}><span>${esc(s.name)}<small>${esc(s.code)} · ${esc(s.className)} → stays in ${esc(s.className)}</small></span></label>`).join('')}</div></details><p class="promotion-note">The current term will be archived with its original roster. New term scores start fresh.</p>`,'Review promotion');modal.classList.add('wide-dialog');
}
async function reviewPromotion(form,f){
 let studentAssignments=[];const prior=form.elements.studentAssignments?.value;
 if(form.elements.assignmentFile?.files?.[0]){const rows=await readWorkbook(form.elements.assignmentFile.files[0]),header=(rows.shift()||[]).map(v=>String(v??'').toLowerCase().replace(/[^a-z0-9]/g,'')),codeColumn=header.findIndex(v=>['studentcode','code','sdmsid','sdmscode'].includes(v)),classColumn=header.findIndex(v=>['newclass','destinationclass','assignedclass','classplacement'].includes(v));if(codeColumn<0||classColumn<0)throw Error('The placement workbook needs Student Code and New Class columns.');studentAssignments=rows.filter(row=>row.some(v=>String(v??'').trim())).map((row,index)=>{const code=String(row[codeColumn]??'').trim().toUpperCase(),className=String(row[classColumn]??'').trim().toUpperCase();if(!code||!className)throw Error('Complete the student code and new class on every populated row (row '+(index+2)+').');return {code,className}})}else if(prior){try{studentAssignments=JSON.parse(prior)}catch{throw Error('Reopen the placement workbook and review it again.')}}
 const input={year:f.year,name:f.name,max:Number(f.max),date:f.date,mappings:[...form.querySelectorAll('[data-promote-from]')].map(el=>({from:el.dataset.promoteFrom,to:el.value})),repeaters:new FormData(form).getAll('repeaters'),...(studentAssignments.length?{studentAssignments}:{})};
 const button=form.querySelector('button.primary');button.disabled=true;
 try{const {summary}=await api('/api/promotions',{method:'POST',body:JSON.stringify({input,revision,mode:'preview'})});promotionDraft={input,revision};show(`<h2>Review promotion</h2><p>${esc(summary.year)} · ${esc(summary.name)} · ${summary.max} maximum marks</p><div class="team-stats">${[[summary.promoted,'Promoting'],[summary.repeating,'Repeating'],[summary.unchanged,'Staying in place']].map(([n,label])=>`<div><strong>${n}</strong><span>${label}</span></div>`).join('')}</div>${summary.newClasses.length?`<p>New classes: <strong>${summary.newClasses.map(esc).join(', ')}</strong></p>`:''}${table(['Student','From','To','Action'],summary.rows.map(r=>[esc(r.name)+'<br><small>'+esc(r.code)+'</small>',esc(r.from),esc(r.to),esc(r.type)]))}<p class="promotion-note">Saving archives the current term and starts the new term. Review every destination before continuing.</p><p id="formStatus" role="status"></p><div class="toolbar">${buttonMarkup('promotionBack','Back')}${buttonMarkup('promotionCommit','Confirm promotion','primary')}</div>`);modal.classList.add('wide-dialog')}finally{button.disabled=false}
}
function buttonMarkup(action,label,style=''){return `<button data-action="${action}" class="${style}">${label}</button>`}
async function commitPromotion(b){if(!promotionDraft)throw Error('Review promotion first.');b.disabled=true;try{const result=await api('/api/promotions',{method:'POST',body:JSON.stringify({...promotionDraft,mode:'commit'})});data=result.data;revision=result.revision;promotionDraft=null;await refreshStaff();modal.close();page='classes';render();notice('Promotion complete. Previous term records are preserved.')}finally{b.disabled=false}}

window.__imyReady=startAccount();

function studentDetailFields(s){return `<div>${studentPhoto({...s,name:s.name||'Student'})}<label>Upload student photo<input type="file" data-photo-upload accept="image/jpeg,image/png,image/webp"></label><small data-photo-status role="status">JPG, PNG or WebP, up to 5 MB.</small><button type="button" data-student-media="photo">${icon('camera')} Take student photo</button><div data-student-camera-panel hidden><video autoplay muted playsinline aria-label="Student photo camera"></video><div class="toolbar"><button type="button" data-student-media="capture">Take photo</button><button type="button" data-student-media="stop">Cancel camera</button></div></div></div>`+field('Cloudinary photo URL','photoUrl',s.photoUrl||'','url','maxlength="1000" placeholder="https://res.cloudinary.com/.../image/upload/..."')+`<label>School status<select name="attendance">${opts(['At school','Absent','Left school'],s.attendance||'At school')}</select></label><label>Support / follow-up notes<textarea name="supportNote" maxlength="1000">${esc(s.supportNote||'')}</textarea></label>`}
document.addEventListener('change',e=>{const key={directoryClass:'className',directoryStatus:'status',directorySort:'sort'}[e.target.id];if(key){directoryFilters[key]=e.target.value;document.querySelector('#studentList').innerHTML=studentTable(document.querySelector('#studentSearch').value)}if(e.target.name==='response'&&e.target.form?.id==='incidentForm'){const input=e.target.form.elements.points;input.disabled=e.target.value!=='Deduction';input.required=!input.disabled;}if(e.target.name==='codes'&&e.target.form?.id==='moveForm'){const count=e.target.form.querySelector('[data-move-count]');if(count)count.textContent=e.target.form.querySelectorAll('[name="codes"]:checked').length+' selected';}if(e.target.form?.id==='moveForm'&&(e.target.name==='source'||e.target.name==='type')&&e.target.form.elements.type.value==='Promotion'){const match=e.target.form.elements.source.value.match(/^S([1-5])([A-Za-z]*)$/i);if(match)e.target.form.elements.destination.value='S'+(Number(match[1])+1)+match[2].toUpperCase();}});
document.addEventListener('input',e=>{if(e.target.id!=='moveStudentSearch')return;const query=e.target.value.trim().toLowerCase();e.target.form.querySelectorAll('[data-move-student]').forEach(row=>{row.hidden=!row.dataset.moveStudent.includes(query)})});

document.addEventListener('change',async e=>{if(!e.target.matches('[data-photo-upload]')||!e.target.files[0])return;try{await uploadStudentPhoto(e.target.form,e.target.files[0])}catch(error){e.target.form.querySelector('[data-photo-status]').textContent=error.message}finally{e.target.value=''}});

document.addEventListener('click',async e=>{const b=e.target.closest('[data-profile-details]');if(!b)return;try{await showStudentDetails(b.dataset.profileDetails)}catch(error){notice(error.message)}});

document.addEventListener('click',async e=>{const b=e.target.closest('[data-lookup]');if(!b)return;try{await lookup(b.dataset.lookup)}catch(error){notice(error.message)}});
