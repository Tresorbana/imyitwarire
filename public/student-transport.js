let transportData={students:[],tickets:[],destinations:[]},transportQuery='',transportClass='',transportOffset=0,transportExtra={};
const transportMethods=['Cash','Mobile money','Bank transfer','Card','Other'];
const transportDestinations=selected=>opts([['','Choose a destination'],...(transportData.destinations||[]).map(d=>[d.id,d.name+' · '+Number(d.fee).toLocaleString()+' RWF'])],selected||'');
const destinationById=id=>(transportData.destinations||[]).find(d=>d.id===id);
async function refreshTransport(extra=transportExtra){
 transportExtra=extra;const query=new URLSearchParams({mode:'tickets',q:transportQuery,className:transportClass,limit:'100',offset:String(transportOffset),...extra});
 transportData=await api('/api/finance?'+query);const target=document.querySelector('#transportWorkspace');if(target)target.innerHTML=transportContent();
}
function transportWorkspace(){return `<section class="intro"><div><span class="eyebrow">STUDENT TRANSPORT</span><h1>Home tickets</h1><p>Choose a destination and price once, then issue tickets by class or across the school.</p></div><div class="toolbar"><button data-ticket-destination-new>Destinations &amp; prices</button></div></section><div id="transportWorkspace"><p>Loading tickets…</p></div>`}
function transportContent(){
 const classes=transportData.classes||[],students=transportData.students||[],tickets=transportData.tickets||[],destinations=transportData.destinations||[];
 const stats=[['issued','Issued'],['paid','Paid'],['unpaid','Unpaid'],['cancelled','Cancelled']].map(([key,label])=>[tickets.filter(t=>key==='issued'?t.status==='issued':key==='cancelled'?t.status==='cancelled':t.paymentStatus===key).length,label]);
 const studentRows=students.map(s=>{const ticket=tickets.find(t=>t.studentCode===s.code&&t.status==='issued');return [`<strong>${esc(s.name)}</strong><br><small>${esc(s.code)}</small>`,esc(s.className),ticket?`<span class="status-badge ${ticket.paymentStatus==='paid'?'standing':'priority'}">${esc(ticket.paymentStatus)} · ${esc(ticket.reference)}</span>`:'No ticket this term',ticket?'Issued':`<button data-ticket-for="${esc(s.code)}">Issue ticket</button>`]});
 const destinationRows=destinations.map(d=>[`<strong>${esc(d.name)}</strong>`,esc(Number(d.fee).toLocaleString())+' RWF',`<div class="row-actions"><button data-ticket-destination-edit="${esc(d.id)}">Edit</button><button data-ticket-destination-disable="${esc(d.id)}">Remove</button></div>`]);
 const ticketRows=tickets.map(t=>{
  const actions=t.status!=='issued'?'<span class="muted">Cancelled</span>':`${t.paymentStatus==='unpaid'?`<button data-ticket-payment="${esc(t.id)}" data-amount="${esc(t.amount)}">Mark paid</button>`:''}${t.verifiedAt?'<span class="status-badge standing">Verified</span>':`<button data-ticket-verify="${esc(t.id)}">Verify</button>`}<button data-ticket-cancel="${esc(t.id)}">Cancel</button>`;
  return [esc(t.reference),`<strong>${esc(t.studentName)}</strong><br><small>${esc(t.studentCode)} · ${esc(t.className)}</small>`,esc(t.destination),`${esc(Number(t.amount).toLocaleString())} RWF<br><small>${esc(t.paymentStatus)}${t.paymentMethod!=='Unpaid'?' · '+esc(t.paymentMethod):''}</small>`,`${esc(String(t.issuedAt).slice(0,10))}<br><small>${esc(t.issuedBy)}</small>`,`<div class="ticket-actions">${actions}</div>`];
 });
 const classOptions=[['','Entire school ('+(transportData.totalStudents||0)+')'],...classes.map(name=>[name,name+' ('+(transportData.studentCounts?.[name]||0)+')'])];
 const bulkDisabled=destinations.length?'':'disabled';
 return `<section class="ticket-bulk panel"><div class="section-heading"><div><h2>Issue tickets in bulk</h2><p>Apply one destination and its set price to a whole class or the entire school. Existing tickets are skipped.</p></div></div><form id="ticketBulkForm"><div class="form-grid"><label>Students<select name="className">${opts(classOptions)}</select></label><label>Destination<select name="destinationId" required>${transportDestinations()}</select></label><label>Payment<select name="paymentStatus"><option value="unpaid">Unpaid</option><option value="paid">Paid</option></select></label><label data-ticket-method-wrap hidden>Payment method<select name="paymentMethod">${opts(transportMethods)}</select></label></div><div class="ticket-bulk-summary"><span>Fee per student <strong data-ticket-fee>Choose a destination</strong></span><span>Students in batch <strong data-ticket-count>${transportData.totalStudents||0}</strong></span><button class="primary" ${bulkDisabled}>Issue tickets</button></div><p class="muted">For different destinations, issue a separate batch for each class and destination.</p><p id="formStatus" role="status"></p></form></section>
 <section class="portal-stats ticket-stats">${stats.map(([n,label])=>`<article><strong>${n}</strong><span>${label}</span></article>`).join('')}</section>
 ${panel('Destinations and prices',`<div class="toolbar ticket-destination-heading"><p>Set each route price once. The fee fills in automatically when issuing tickets.</p><button data-ticket-destination-new>Add destination</button></div>${table(['Destination','Fee','Actions'],destinationRows)}`)}
 ${panel('Find a student',`<form id="transportFilter" class="portal-filters ticket-filters"><label class="ticket-search"><span>Student or ticket</span><input name="q" type="search" value="${esc(transportQuery)}" placeholder="Name, student ID or reference"></label><label><span>Class</span><select name="className">${opts([['','All classes'],...classes],transportClass)}</select></label><label><span>Destination</span><select name="destinationId">${opts([['','All destinations'],...destinations.map(d=>[d.id,d.name])],transportExtra.destinationId||'')}</select></label><label><span>Payment</span><select name="paymentStatus">${opts([['','All payments'],['paid','Paid'],['unpaid','Unpaid']],transportExtra.paymentStatus||'')}</select></label><label><span>Ticket status</span><select name="ticketStatus">${opts([['','All tickets'],['issued','Issued'],['cancelled','Cancelled']],transportExtra.ticketStatus||'')}</select></label><label><span>Issued from</span><input name="from" type="date" value="${esc(transportExtra.from||'')}"></label><label><span>Issued to</span><input name="to" type="date" value="${esc(transportExtra.to||'')}"></label><button class="primary">Search</button></form>${table(['Student','Class','Ticket status','Action'],studentRows)}<div class="toolbar ticket-pagination"><button data-ticket-page="-100" ${transportOffset===0?'disabled':''}>Previous students</button><span>Students ${students.length?transportOffset+1:0}–${transportOffset+students.length}</span><button data-ticket-page="100" ${transportData.hasMoreStudents?'':'disabled'}>Next students</button></div>`)}
 ${panel('Ticket records',table(['Reference','Student','Destination','Fee and payment','Issued','Actions'],ticketRows))}<div class="toolbar ticket-pagination"><button data-ticket-offset="-100" ${transportOffset===0?'disabled':''}>Previous tickets</button><span>${tickets.length} records on this page</span><button data-ticket-offset="100" ${transportData.hasMoreTickets?'':'disabled'}>Next tickets</button></div>`;
}
function ticketFeePreview(form){const destination=destinationById(form?.elements?.destinationId?.value);const target=form?.querySelector('[data-ticket-fee]');if(target)target.textContent=destination?Number(destination.fee).toLocaleString()+' RWF':'Choose a destination';const countTarget=form?.querySelector('[data-ticket-count]');if(countTarget&&form.elements.className){const className=form.elements.className.value;countTarget.textContent=className?(transportData.studentCounts?.[className]||0):transportData.totalStudents||0}}
function ticketForm(code=''){
 if(!transportData.destinations?.length){notice('Add a destination and price before issuing tickets.');destinationForm();return}
 show(`<h2>Issue home ticket</h2><form id="ticketForm"><label>Student<select name="code" required>${opts([['','Choose student'],...transportData.students.map(s=>[s.code,s.name+' · '+s.code+' · '+s.className])],code)}</select></label><label>Destination<select name="destinationId" required>${transportDestinations()}</select></label><p class="ticket-price-preview">Ticket fee <strong data-ticket-fee>Choose a destination</strong></p><div class="form-grid"><label>Payment status<select name="paymentStatus"><option value="unpaid">Unpaid</option><option value="paid">Paid</option></select></label><label data-ticket-method-wrap hidden>Payment method<select name="paymentMethod">${opts(transportMethods)}</select></label></div><label>Notes (optional)<textarea name="notes" maxlength="500" rows="2"></textarea></label><p id="formStatus" role="status"></p><button class="primary">Issue ticket</button></form>`);
}
function destinationForm(id=''){
 const destination=destinationById(id)||{};
 show(`<h2>${id?'Edit':'Add'} destination</h2><form id="ticketDestinationForm">${id?`<input type="hidden" name="id" value="${esc(id)}">`:''}<label>Destination / home location<input name="name" value="${esc(destination.name||'')}" required maxlength="120" placeholder="e.g. Huye"></label><label>Transport fee (RWF)<input name="fee" type="number" min="0" max="100000000" step="1" value="${esc(destination.fee??'')}" required></label><p>Students choosing this destination will get this fee automatically.</p><p id="formStatus" role="status"></p><button class="primary">Save destination</button></form>`);
}
document.addEventListener('click',async e=>{
 const issue=e.target.closest('[data-ticket-new],[data-ticket-for]'),verify=e.target.closest('[data-ticket-verify]'),cancel=e.target.closest('[data-ticket-cancel]'),pay=e.target.closest('[data-ticket-payment]'),page=e.target.closest('[data-ticket-page]'),offset=e.target.closest('[data-ticket-offset]'),newDestination=e.target.closest('[data-ticket-destination-new]'),editDestination=e.target.closest('[data-ticket-destination-edit]'),disableDestination=e.target.closest('[data-ticket-destination-disable]');
 try{
  if(page){transportOffset=Math.max(0,transportOffset+Number(page.dataset.ticketPage));await refreshTransport();return}
  if(offset){transportOffset=Math.max(0,transportOffset+Number(offset.dataset.ticketOffset));await refreshTransport();return}
  if(newDestination){destinationForm();return}
  if(editDestination){destinationForm(editDestination.dataset.ticketDestinationEdit);return}
  if(disableDestination){const d=destinationById(disableDestination.dataset.ticketDestinationDisable);if(!d||!window.confirm(`Remove ${d.name} from the destination list? Existing tickets are retained.`))return;await api('/api/finance',{method:'POST',body:JSON.stringify({action:'ticketDestinationDisable',id:d.id})});await refreshTransport();notice('Destination removed.');return}
  if(issue){if(!transportData.students.length)await refreshTransport();ticketForm(issue.dataset.ticketFor||'');return}
  if(pay){show(`<h2>Mark ticket as paid</h2><p>The saved destination fee is ${Number(pay.dataset.amount||0).toLocaleString()} RWF.</p><form id="ticketPayment"><input type="hidden" name="id" value="${esc(pay.dataset.ticketPayment)}"><label>Payment method<select name="paymentMethod">${opts(transportMethods)}</select></label><p id="formStatus" role="status"></p><button class="primary">Mark as paid</button></form>`);return}
  if(cancel){if(!window.confirm('Cancel this ticket? Its history will be retained.'))return;await api('/api/finance',{method:'POST',body:JSON.stringify({action:'ticketCancel',id:cancel.dataset.ticketCancel,reason:'Cancelled by authorized staff'})});await refreshTransport();notice('Ticket cancelled.');return}
  if(verify){await api('/api/finance',{method:'POST',body:JSON.stringify({action:'ticketVerify',id:verify.dataset.ticketVerify})});await refreshTransport();notice('Ticket verified.')}
 }catch(error){notice(error.message)}
});
document.addEventListener('change',e=>{
 if(e.target.name==='paymentStatus'){
  const form=e.target.form,method=form?.querySelector('[data-ticket-method-wrap]');if(method)method.hidden=e.target.value!=='paid';
 }
 if(e.target.name==='destinationId'||e.target.name==='className')ticketFeePreview(e.target.form);
});
document.addEventListener('submit',async e=>{
 const form=e.target;
 if(form.id==='transportFilter'){
  e.preventDefault();const f=Object.fromEntries(new FormData(form));transportQuery=f.q||'';transportClass=f.className||'';transportOffset=0;transportExtra=Object.fromEntries(Object.entries(f).filter(([k,v])=>v&&['destinationId','paymentStatus','ticketStatus','from','to'].includes(k)));await refreshTransport();return;
 }
 if(!['ticketForm','ticketPayment','ticketBulkForm','ticketDestinationForm'].includes(form.id))return;
 e.preventDefault();const values=Object.fromEntries(new FormData(form)),button=form.querySelector('button.primary');if(button)button.disabled=true;
 try{
  if(form.id==='ticketBulkForm'){
   const className=values.className||'',count=className?(transportData.studentCounts?.[className]||0):transportData.totalStudents||0,destination=destinationById(values.destinationId);if(!destination)throw Error('Choose a destination first.');
   const target=className?`class ${className}`:'the entire school';if(!window.confirm(`Issue ${destination.name} tickets for ${count} students in ${target}? Existing tickets will be skipped.`))return;
   const result=await api('/api/finance',{method:'POST',body:JSON.stringify({action:'ticketBulkIssue',...values})});await refreshTransport();notice(`${result.issued} tickets issued; ${result.skipped} existing tickets skipped.`);return;
  }
  const action={ticketForm:'ticketIssue',ticketPayment:'ticketPayment',ticketDestinationForm:'ticketDestinationSave'}[form.id];const result=await api('/api/finance',{method:'POST',body:JSON.stringify({action,...values})});modal.close();await refreshTransport();notice(form.id==='ticketDestinationForm'?'Destination price saved.':form.id==='ticketPayment'?'Ticket marked as paid.':'Ticket issued: '+result.reference);
 }catch(error){message(error.message,form)}finally{if(button)button.disabled=false}
});
