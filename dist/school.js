const main=document.querySelector('#main'),modal=document.querySelector('#modal'),toast=document.querySelector('#toast');
const esc=xmlText;
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Kigali',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const key='imyitwarire-school-v2';
const seed={active:'term1',terms:[{id:'term1',name:'Term 1',year:'2026–2027',max:40,bases:{S1A:32.3,S1B:30,S2A:40}}],students:[
 {code:'RCA-26031',name:'Uwase Ariane',className:'S1A',phone:'+250780000001'},
 {code:'RCA-26042',name:'Mugisha Kevin',className:'S1B',phone:'+250780000002'},
 {code:'RCA-26057',name:'Ishimwe Diane',className:'S2A',phone:'+250780000003'}
],incidents:[],moves:[],notices:[],offenses:[{name:'Late arrival',points:4},{name:'Missed sports',points:10},{name:'Uniform violation',points:2},{name:'Other',points:null}],templates:{
 SMS:'Hello, {student} had {points} mark(s) deducted for {incident}. Conduct balance: {score}/{maximum}.',
 WhatsApp:'Hello, {student} ({class}) had {points} mark(s) deducted for {incident} on {date}. Conduct balance: {score}/{maximum}.'
}};
const legacy=JSON.parse(localStorage.getItem('imyitwarire-v1')||'null');
if(legacy){
 seed.terms.push({id:'legacy',name:'Original demo term',year:'2026–2027',max:100,bases:{}});
 for(const [code,name,className] of legacy.students)if(!seed.students.some(s=>s.code===code))seed.students.push({code,name,className,phone:''});
 seed.terms.at(-1).roster=legacy.students.map(([code,name,className])=>({code,name,className,phone:''}));
 for(const [code,category,points,date,signed,notes] of legacy.cases){
   const [,,className]=legacy.students.find(s=>s[0]===code);
   seed.incidents.push({id:crypto.randomUUID(),term:'legacy',scope:'student',target:code,className,category,points,date,signed,notes,officer:'Original demo',members:[code]});
 }
}
const data=JSON.parse(localStorage.getItem(key)||JSON.stringify(seed));
const save=()=>localStorage.setItem(key,JSON.stringify(data));
const term=()=>data.terms.find(t=>t.id===data.active);
const termCases=()=>data.incidents.filter(c=>c.term===term().id);
const role=()=>identity.role||'Patron';
const manage=()=>['Headmaster','Head of discipline'].includes(role());
const find=code=>data.students.find(s=>s.code===code);
const roster=()=>term().roster||data.students;
const enrolled=(person)=>roster().find(s=>s.code===person.code)||person;
const classNames=()=>[...new Set([...roster().map(s=>s.className),...Object.keys(term().bases),...termCases().map(c=>c.className)])].sort();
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
let page='overview', flash, cameraStream, cameraRun=0, importPlan, filters={};
function notice(message){clearTimeout(flash);toast.textContent=message;toast.hidden=false;flash=setTimeout(()=>toast.hidden=true,3800)}
function stopCamera(){cameraRun++;cameraStream?.getTracks().forEach(t=>t.stop());cameraStream=null}
modal.addEventListener('close',stopCamera);
function show(html){
 stopCamera();modal.innerHTML=`<div class="dialog-top">${button('close','<span class="sr-only">Close</span>','','close')}</div>`+html;if(!modal.open)modal.showModal();
}
function setNav(){
 const links=[['overview','Overview'],['students','Students'],['cases','Incidents'],['notifications','Notices'],['reports','Reports'],['settings','School']];
 document.querySelector('aside').innerHTML=`<div class="brand"><span class="logo">${icon('brand')}</span>Imyitwarire</div>${links.map(([id,label])=>`<button class="nav ${page===id?'active':''}" data-page="${id}" ${page===id?'aria-current="page"':''}>${icon(id==='settings'?'account':id)}<span>${label}</span></button>`).join('')}<button class="account-button" data-auth="profile" aria-label="My account">${icon('account')}</button>`;
}
function render(){
 setNav();
 const t=term();
 main.innerHTML=`<div class="school-strip"><div><strong>${esc(role())}</strong><small> &middot; Sample school workspace</small></div><label>Viewing term <select id="termSelect">${opts(data.terms.map(t=>[t.id,t.year+' · '+t.name]),t.id)}</select></label></div>`;
 const screens={overview,students,cases,notifications,reports,settings};
 main.insertAdjacentHTML('beforeend',screens[page]());
}
function overview(){
 const list=termCases(), signed=list.filter(c=>c.signed).length;
 const percentage=list.length?Math.round(signed/list.length*100):0;
 const averages=classNames().map(k=>[k,classScore(k),roster().filter(s=>s.className===k)]);
 const mean=roster().length?round(roster().reduce((n,s)=>n+score(s),0)/roster().length):0;
 return `<section class="intro"><div><h1>Discipline overview</h1><p>${esc(term().name)} · Conduct marks out of ${term().max}</p></div><div class="toolbar">${button('scan','Scan student card','scan','scan')} ${button('incident','Record incident','primary','plus')}</div></section>
 <section class="summary"><div><div class="summary-labels"><span>Case acknowledgment</span><span>${signed} signed · ${list.length-signed} pending</span></div><div class="scorestrip" aria-label="${percentage}% signed"><span class="done" style="width:${percentage}%"></span><span class="pending" style="width:${list.length?100-percentage:0}%"></span></div></div><div class="stats">${[[roster().length,'Students'],[list.length,'Incidents'],[mean,'Average marks']].map(([n,s])=>`<div><b>${n}</b><small>${s}</small></div>`).join('')}</div></section>
 <div class="board school-board"><section class="panel timeline"><h2>Activity log</h2><small>Recent incidents</small>${list.slice(0,5).map(c=>`<article class="timeline-item"><time>${esc(c.date.slice(5))}</time><div><strong>${esc(c.category)}</strong><small>${esc(c.className)} · −${c.points} marks</small></div></article>`).join('')||'<p>No incidents this term.</p>'}</section>
 ${panel('Class marks',table(['Class','Shared marks','Student average'],averages.map(([k,n,m])=>[esc(k),n+'/'+term().max,m.length?round(m.reduce((a,s)=>a+score(s),0)/m.length)+'/'+term().max:'—'])))}
 <section class="panel dark"><h2>Acknowledgments</h2><strong class="big">${percentage}%</strong><small>${signed} of ${list.length} cases signed</small><div class="dots" aria-hidden="true">${Array.from({length:50},(_,i)=>`<i class="${(i*17)%50<Math.round(percentage/2)?'on':''}"></i>`).join('')}</div></section>
 ${panel('Incident breakdown',`<div class="bars">${[...new Set([...data.offenses.map(o=>o.name),...list.map(c=>c.category)])].map(name=>{const n=list.filter(c=>c.category===name).length;return `<div class="bar"><span>${esc(name)}</span><div class="track"><div class="fill" style="width:${100*n/Math.max(1,list.length)}%"></div></div><b>${n}</b></div>`}).join('')}</div>`)}
 ${panel('Conduct scores',`<div class="class-panel"><div class="ring" style="--part:${100*mean/term().max}%"><span>${mean}<small>/ ${term().max} avg.</small></span></div></div>`)}</div>`;
}
function students(){
 return panel('Student directory',`<div class="line"><input id="studentSearch" aria-label="Search students" placeholder="Search name, code, class or phone"><div class="toolbar">${button('scan','Scan card','','scan')}${manage()?button('student','Add student','primary','plus')+button('import','Upload Excel','','reports')+button('move','Move students'):''}</div></div><div id="studentList">${studentTable('')}</div>`);
}
function studentTable(query){
 return table(['Student','Class','Parent phone','Marks'],roster().filter(s=>[s.name,s.code,s.className,s.phone].join(' ').toLowerCase().includes(query.toLowerCase())).map(s=>[profileButton(s),esc(s.className),esc(s.phone||'—'),score(s)+'/'+term().max]));
}
function cases(){
 return panel('Incident register',`<div class="line"><input id="caseSearch" aria-label="Search incidents" placeholder="Search student, class, offense or staff"><div class="toolbar">${button('incident','Record incident','primary','plus')}</div></div><div id="caseList">${caseTable()}</div>`);
}
function caseTable(query=''){
 return table(['Subject','Incident','Marks','Date','Recorded by','Acknowledgment'],termCases().filter(c=>[c.target,find(c.target)?.name,c.category,c.className,c.officer,c.notes,c.date].join(' ').toLowerCase().includes(query.toLowerCase())).map(c=>[
 c.scope==='student'&&find(c.target)?profileButton(find(c.target)):esc(c.target)+' <small>Whole class</small>',
 esc(c.category)+(c.notes?`<br><small class="case-notes">${esc(c.notes)}</small>`:''),
 `<span class="bad">−${c.points}</span>`,esc(c.date),esc(c.officer),
 c.signed?'<span class="chip green">Signed</span>':`<button class="chip amber" data-sign="${esc(c.id)}">Mark signed</button>`
 ]));
}
function notifications(){
 return panel('Parent notices',`<div class="line"><p class="muted">SMS and WhatsApp drafts for recorded deductions.</p>${manage()?button('templates','Edit templates'):''}</div>${table(['Channel','Recipient','Message','Status'],data.notices.filter(n=>n.term===term().id).map(n=>[esc(n.channel),esc(n.name)+'<br><small>'+esc(n.phone)+'</small>',`<span class="notice-copy">${esc(n.message)}</span>`,'<span class="chip amber">Preview</span>']))}`);
}
function reports(){
 const selected=(name,value)=>filters[name]===value?'selected':'';
 return panel('Reports and term exports',`<form id="reportForm"><div class="form-grid">
 <label>Report type<select name="type"><option value="incidents">Incident register</option><option value="scores" ${selected('type','scores')}>Student scores / bulletin</option><option value="classes" ${selected('type','classes')}>Class summary</option><option value="notices" ${selected('type','notices')}>Parent notices</option><option value="moves" ${selected('type','moves')}>Transfers, repeats and promotions</option><option value="term" ${selected('type','term')}>Full term workbook</option></select></label>
 <label>From date<input type="date" name="from" value="${esc(filters.from||'')}"></label><label>To date<input type="date" name="to" value="${esc(filters.to||'')}"></label>
 <label>Class<select name="className"><option value="">All classes</option>${opts(classNames(),filters.className)}</select></label>
 <label>Offense<select name="category"><option value="">All offenses</option>${opts([...new Set([...data.offenses.map(o=>o.name),...termCases().map(c=>c.category)])],filters.category)}</select></label>
 <label>Recorded by<select name="officer"><option value="">All staff</option>${opts([...new Set(termCases().map(c=>c.officer))],filters.officer)}</select></label>
 <label>Acknowledgment<select name="ack"><option value="">Any status</option>${opts([['signed','Signed'],['pending','Pending']],filters.ack)}</select></label>
 <label>Search<input name="q" placeholder="Name, student code, class or notes" value="${esc(filters.q||'')}"></label>
 </div><p class="muted">Date filters apply to incidents, notices and moves. Offense, staff and acknowledgment filters apply to incidents. Student and class scores reflect the selected term. After a move, the destination class supplies the opening mark and recorded deductions stay with the student. Full term exports include every row for that term.</p><p id="formStatus" role="status"></p><div class="toolbar"><button name="format" value="preview">Preview</button><button name="format" value="excel" class="primary">${icon('reports')} Download Excel</button><button name="format" value="pdf">Print / Save PDF</button></div></form><div id="reportPreview"></div>`);
}
function settings(){
 const t=term();
 return panel('School settings',`<p class="muted">Headmaster → Head of discipline → Patrons and matrons. All four roles can record deductions.</p>
 <div class="toolbar">${manage()?button('term','New term','primary','plus')+button('scale','Edit term marks')+button('classmark','Set class marks')+button('offense','Manage offenses')+button('templates','Message templates'):''}</div>
 <h3>Term marks</h3><p>${esc(t.year)} · ${esc(t.name)} · ${t.max} maximum marks${t.roster?' · Archived roster':''}</p>
 <h3>Offense defaults</h3>${table(['Offense','Default deduction'],data.offenses.map(o=>[esc(o.name),o.points??'Entered at recording']))}`);
}
function profile(code){
 const s=roster().find(s=>s.code===code)||find(code);
 if(!s){notice('Student record unavailable');return}
 show(`<h2>${esc(s.name)}</h2><p class="muted">${esc(s.code)} · ${esc(s.className)} · Parent ${esc(s.phone||'—')}</p><div class="line"><strong>Conduct balance</strong><span class="chip">${score(s)}/${term().max}</span></div><h3>Incident history</h3>${table(['Date','Incident','Marks'],termCases().filter(c=>c.members.includes(code)).map(c=>[esc(c.date),esc(c.category)+(c.scope==='class'?' · Class-wide':''),'-'+c.points]))}<div class="toolbar profile-actions">${!term().roster?'<button class="primary" data-incident="'+esc(code)+'">Record incident</button>':''}${manage()?'<button data-edit="'+esc(code)+'">Edit student</button>':''}</div>`);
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
 <div class="form-grid"><label>Apply deduction to<select name="scope">${opts([['student','One student'],['class','Whole class']])}</select></label>
 <label id="studentTarget">Student<select name="student">${opts([['','Select a student'],...data.students.map(s=>[s.code,s.name+' · '+s.className])],code)}</select></label>
 <label id="classTarget" hidden>Class<select name="className">${opts(classNames())}</select></label>
 <label>Offense<select name="category">${opts(data.offenses.map(o=>o.name))}</select></label>
 ${field('Custom offense','custom','','text','maxlength="80" disabled')}
 ${field('Marks to deduct','points',data.offenses[0].points,'number','required min="0.01" step="0.01"')}
 ${field('Incident date','date',today(),'date','required max="'+today()+'"')}</div>
 <label>Incident notes<textarea name="notes" rows="3" maxlength="500" required></textarea></label>
 <small>Change the suggested deduction if the incident calls for a different amount.</small>`,'Save deduction');
}
function studentForm(code=''){
 const s=find(code)||{};
 dialogForm('studentForm',code?'Edit student':'Add student',`
 <input type="hidden" name="original" value="${esc(code)}">
 ${field('Student name','name',s.name)}${field('Student code / SDMS ID','code',s.code,'text',code?'required readonly':'required maxlength="40"')}
 ${field('Class','className',s.className,'text',code?'required readonly':'required maxlength="30"')}
 ${field('Parent phone','phone',s.phone,'tel','placeholder="+250..."')}`);
}
function scan(){
 dialogForm('scanForm','Scan student card',`<p class="muted">Use your phone camera, a scanner, or enter the student code.</p>${field('Card code','code','','text','required autofocus placeholder="RCA-26031"')}
 <button type="button" data-action="camera">${icon('camera')} Use camera</button><video id="video" hidden muted playsinline></video>`,'Find student');
}
function lookup(code){const s=roster().find(s=>s.code===code.trim().toUpperCase());if(!s)throw Error('No student in this term matches that code.');profile(s.code)}
async function startCamera(){
 if(!window.BarcodeDetector||!navigator.mediaDevices?.getUserMedia)throw Error('Camera QR scanning is unavailable in this browser. Enter the card code instead.');
 stopCamera();const attempt=cameraRun,detector=new BarcodeDetector({formats:['qr_code']});
 const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});
 if(attempt!==cameraRun){stream.getTracks().forEach(t=>t.stop());return}
 cameraStream=stream;const video=document.querySelector('#video');video.srcObject=stream;video.hidden=false;await video.play();
 async function frame(){
   if(attempt!==cameraRun)return;
   let codes=[];
   try{codes=await detector.detect(video)}catch{}
   if(attempt!==cameraRun)return;
   if(codes.length){stopCamera();video.hidden=true;try{lookup(codes[0].rawValue)}catch(e){message(e.message)};return}
   setTimeout(frame,220);
 }
 frame();
}
function admin(action){
 const t=term();
 if(!manage())throw Error('This action requires the Headmaster or Head of discipline.');
 if(action==='student')studentForm();
 if(action==='term')dialogForm('termForm','Create term',`<p class="muted">Creating a term archives the current open term and snapshots its roster. New term marks start at the configured maximum.</p>${field('Academic year','year',t.year)}${field('Term name','name','Term '+(data.terms.length+1))}${field('Maximum marks','max',40,'number','required min="0.01" step="0.01"')}`);
 if(action==='scale')dialogForm('scaleForm','Edit term marks',field('Maximum marks','max',t.max,'number','required min="0.01" step="0.01"'));
 if(action==='classmark')dialogForm('classmarkForm','Set class opening marks',`<p class="muted">Enter the class baseline before deductions recorded in this term.</p><label>Class<select name="className" required>${opts(classNames())}</select></label>${field('Opening marks','marks',base(classNames()[0]),'number','required min="0" step="0.01"')}`);
 if(action==='offense')dialogForm('offenseForm','Add or update offense',`<label>Offense name<input name="name" list="offenseNames" required maxlength="80"><datalist id="offenseNames">${data.offenses.map(o=>`<option value="${esc(o.name)}">`).join('')}</datalist></label>${field('Suggested marks (optional)','points','','number','min="0.01" step="0.01"')}`);
 if(action==='templates')dialogForm('templatesForm','Parent message templates',`<p class="muted">Fields you can insert: {student}, {class}, {points}, {incident}, {score}, {maximum}, {date}.</p>${Object.entries(data.templates).map(([channel,body])=>`<label>${channel}<textarea name="${channel}" required rows="4" maxlength="1000">${esc(body)}</textarea></label>`).join('')}`);
 if(action==='import'){
   importPlan=null;
   show(`<h2>Import students from Excel</h2><p class="muted">Use the first worksheet. Required columns are Name, Code and Class. Store Parent phone as text to retain the + or leading zeros.</p>${button('template','Download Excel template','','reports')}<form id="importForm"><label>Excel workbook<input type="file" name="file" accept=".xlsx" required></label><p id="formStatus" role="status"></p><button class="primary">Review import</button></form>`);
 }
 if(action==='move')dialogForm('moveForm','Move students',`<p class="muted">Choose students, or leave the selection empty and pick a source class. For year-end moves, archive the previous term by creating the new term first.</p><label>Students (optional)<select name="codes" multiple size="5">${opts(data.students.map(s=>[s.code,s.name+' · '+s.className]))}</select></label><div class="form-grid"><label>Source class<select name="source"><option value="">Choose class</option>${opts([...new Set(data.students.map(s=>s.className))])}</select></label><label>Move type<select name="type">${opts(['Class transfer','Promotion','Repeat year'])}</select></label>${field('Destination class','destination')}${field('Effective date','date',today(),'date','required max="'+today()+'"')}</div>`,'Save movement');
}
function message(text,form){
 const status=form?.querySelector('#formStatus')||modal.querySelector('#formStatus');
 if(status)status.textContent=text;else notice(text);
}
function requireOpen(){if(term().roster)throw Error('Select the current open term to make this change.')}
function parentDrafts(c,members){
 for(const person of members.filter(s=>s.phone)){
   const fields={student:person.name,class:person.className,points:c.points,incident:c.category,score:score(person),maximum:term().max,date:c.date};
   for(const [channel,body] of Object.entries(data.templates)){
     data.notices.unshift({term:c.term,incident:c.id,date:c.date,className:person.className,code:person.code,name:person.name,phone:person.phone,channel,message:body.replace(/\{(\w+)\}/g,(whole,key)=>fields[key]??whole)});
   }
 }
}
function studentValues(raw){
 const name=String(raw.name??'').trim(),code=String(raw.code??'').trim().toUpperCase(),className=String(raw.className??'').trim().toUpperCase(),phone=String(raw.phone??'').trim().replace(/[ ()-]/g,'');
 if(!name||!code||!className)throw Error('Name, code and class are required.');
 if(phone&&!/^\+?\d{8,15}$/.test(phone))throw Error('Parent phone must contain 8–15 digits and may start with +.');
 return {name,code,className,phone};
}
async function reviewImport(file){
 const rows=await readWorkbook(file);
 const header=(rows.shift()||[]).map(s=>String(s??'').toLowerCase().replace(/[^a-z0-9]/g,''));
 const aliases={name:['name','fullname','studentname','names'],code:['code','studentcode','sdmsid','sdmscode'],className:['class','classname'],phone:['parentphone','parentphonenumber','phone','guardianphone']};
 const columns=Object.fromEntries(Object.entries(aliases).map(([key,names])=>[key,header.findIndex(h=>names.includes(h))]));
 if(['name','code','className'].some(k=>columns[k]<0))throw Error('Add Name, Code and Class headers in the first row.');
 const plan=[], errors=[], seen=new Set();
 rows.forEach((row,i)=>{
   if(!row.some(v=>String(v??'').trim()))return;
   try{
     const s=studentValues(Object.fromEntries(Object.entries(columns).map(([key,index])=>[key,row[index]])));
     if(seen.has(s.code)||find(s.code))throw Error('Student code already exists: '+s.code);
     seen.add(s.code);plan.push(s);
   }catch(e){errors.push('Row '+(i+2)+': '+e.message)}
 });
 importPlan=plan;
 show(`<h2>Review student import</h2><p>${plan.length} ready to add · ${errors.length} skipped</p>${errors.length?`<ul>${errors.slice(0,20).map(e=>`<li>${esc(e)}</li>`).join('')}</ul>`:''}${table(['Name','Code','Class','Parent phone'],plan.slice(0,12).map(s=>[s.name,s.code,s.className,s.phone].map(esc)))}${plan.length?button('commitImport','Import '+plan.length+' students','primary'):''}`);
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
  'Student moves':[['Date','Type','Student code','Student','From','To','Recorded by'],...data.moves.filter(m=>m.term===t.id&&dates(m.date)&&(sameClass(m.from)||sameClass(m.to))&&matches(m.code,m.name,m.from,m.to,m.type)).map(m=>[m.date,m.type,m.code,m.name,m.from,m.to,m.staff])]
 };
}
function runReport(format,values){
 const t=term();
 if(values.type!=='term'&&values.from&&values.to&&values.from>values.to)throw Error('Start date must come before end date.');
 filters=values;
 const titles={incidents:'Incidents',scores:'Student scores',classes:'Class summary',notices:'Parent notices',moves:'Student moves'};
 let sheets=reportData(values,values.type==='term');
 if(values.type!=='term'){const title=titles[values.type];sheets={[title]:sheets[title]}}
 const metadata=[['Imyitwarire discipline report'],['System-generated'],['Academic year',t.year],['Term',t.name],['Maximum marks',t.max],['Generated on',today()],['Generated by',identity.name]];
 if(values.type!=='term')metadata.push(['From',values.from||'Any'],['To',values.to||'Any'],['Class',values.className||'All'],['Offense',values.category||'All'],['Staff',values.officer||'All'],['Acknowledgment',values.ack||'Any'],['Search',values.q||'']);
 if(format==='excel'){download(workbook({Report:metadata,...sheets}),'imyitwarire-'+values.type+'-'+today()+'.xlsx');return}
 const html=metadata.map(([k,v])=>`<div><strong>${esc(k)}</strong> ${esc(v||'')}</div>`).join('')+Object.entries(sheets).map(([title,[headers,...rows]])=>`<h3>${esc(title)}</h3>`+table(headers,rows.map(row=>row.map(esc)))).join('');
 const preview=document.querySelector('#reportPreview');
 preview.innerHTML=html;
 if(format==='pdf')window.print();
}
function saveIncident(f){
 requireOpen();
 const scope=f.scope, subject=scope==='student'?find(f.student):null;
 const members=scope==='class'?data.students.filter(s=>s.className===f.className):subject?[subject]:[];
 const points=round(Number(f.points)), category=f.category==='Other'?f.custom.trim():f.category;
 if(!members.length||!category||!f.notes.trim())throw Error('Choose a subject, enter an offense and add incident notes.');
 if(!Number.isFinite(points)||points<=0||points>term().max)throw Error('Enter a deduction between 0.01 and '+term().max+'.');
 if(scope==='class'&&points>classScore(f.className))throw Error('Deduction exceeds the remaining shared class marks.');
 if(scope==='student'&&points>score(subject))throw Error('Deduction exceeds the student’s remaining marks.');
 const c={id:crypto.randomUUID(),term:term().id,scope,target:subject?.code||f.className,className:subject?.className||f.className,category,points,date:f.date,signed:false,notes:f.notes.trim(),officer:identity.name,members:members.map(s=>s.code)};
 data.incidents.unshift(c);parentDrafts(c,members);
}
function persistForm(id,f,form){
 if(id==='incidentForm'){saveIncident(f);return}
 if(!manage())throw Error('This change requires a school management role.');
 if(['studentForm','scaleForm','classmarkForm','moveForm'].includes(id))requireOpen();
 if(id==='studentForm'){
   const s=studentValues(f),existing=find(s.code);
   if(existing&&existing.code!==f.original)throw Error('That student code is already registered.');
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
   if(!name||name.toLowerCase()==='other')throw Error('Use a named offense. Other is entered when recording an incident.');
   if(points!==null&&(!Number.isFinite(points)||points<=0))throw Error('Enter a positive deduction or leave it blank.');
   const item=data.offenses.find(o=>o.name.toLowerCase()===name.toLowerCase());
   if(item)item.points=points;else data.offenses.splice(-1,0,{name,points});
 }
 if(id==='templatesForm'){
   if(!f.SMS.trim()||!f.WhatsApp.trim())throw Error('Enter both message templates.');
   data.templates={SMS:f.SMS,WhatsApp:f.WhatsApp};
 }
 if(id==='moveForm'){
   const picked=new FormData(form).getAll('codes'),destination=f.destination.trim().toUpperCase();
   const people=data.students.filter(s=>picked.length?picked.includes(s.code):s.className===f.source);
   if(!people.length||!destination)throw Error('Select students or a source class and enter the destination.');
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
   if(b.dataset.page){page=b.dataset.page;render();window.scrollTo(0,0);return}
   if(b.dataset.student){profile(b.dataset.student);return}
   if(b.dataset.incident){incident(b.dataset.incident);return}
   if(b.dataset.edit&&manage()){requireOpen();studentForm(b.dataset.edit);return}
   if(b.dataset.sign){
     requireOpen();
     const c=termCases().find(c=>c.id===b.dataset.sign);
     if(c){c.signed=true;c.signedBy=identity.name;c.signedOn=today();save();render();notice('Acknowledgment recorded.')}
     return;
   }
   const action=b.dataset.action;
   if(!action)return;
   if(action==='close'){modal.close();return}
   if(action==='incident'){incident();return}
   if(action==='scan'){scan();return}
   if(action==='camera'){await startCamera();return}
   if(action==='template'){
     download(workbook({Students:[['Name','Code','Class','Parent phone'],['Sample Student','NEW-001','S1A','+250780000001']]}),'student-import-template.xlsx');return;
   }
   if(action==='commitImport'){
     requireOpen();
     if(!manage()||!importPlan||importPlan.some(s=>find(s.code)))throw Error('Review the workbook again before importing.');
     const count=importPlan.length;data.students.push(...importPlan);importPlan=null;save();modal.close();render();notice(count+' students imported.');return;
   }
   admin(action);
 }catch(error){message(error.message)}
});
document.addEventListener('input',e=>{
 if(e.target.id==='studentSearch')document.querySelector('#studentList').innerHTML=studentTable(e.target.value);
 if(e.target.id==='caseSearch')document.querySelector('#caseList').innerHTML=caseTable(e.target.value);
});
document.addEventListener('change',e=>{
 const control=e.target;
 if(control.id==='termSelect'){data.active=control.value;save();filters={};render();return}
 const form=control.form;
 if(form?.id!=='incidentForm')return;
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
 if(form.id==='authForm')return;
 e.preventDefault();
 const f=Object.fromEntries(new FormData(form));
 try{
   if(form.id==='scanForm'){lookup(f.code);return}
   if(form.id==='reportForm'){runReport(e.submitter?.value||'preview',f);return}
   if(form.id==='importForm'){requireOpen();if(!manage())throw Error('This action requires a school management role.');await reviewImport(f.file);return}
   persistForm(form.id,f,form);save();modal.close();render();
   notice(form.id==='incidentForm'?'Deduction saved. Parent previews are available for students with a phone number.':'Changes saved.');
 }catch(error){message(error.message,form)}
});
startAccount();
