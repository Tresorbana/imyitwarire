import {randomUUID} from 'node:crypto';
import {monitored} from '../../../lib/http-monitor.mjs';
import {db} from '../../../lib/db.mjs';
import {user,originCheck,jsonError} from '../../../lib/auth.mjs';
import {readJson} from '../../../lib/request-validation.mjs';

const financeRoles=['Bursar','Headmaster'];
const ticketRoles=['Patron','Matron','Headmaster','Head of discipline'];
const methods=['Cash','Mobile money','Bank transfer','Card','Other'];
const fail=(message,status=400)=>Object.assign(Error(message),{status});
const validText=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=n;
async function getHandler(req){try{
 const u=await user();if(!u)return Response.json({error:'Sign in required.'},{status:401});
 const url=new URL(req.url),mode=url.searchParams.get('mode')||'finance',sql=db(),schoolId=u.schoolId;
 const q=(url.searchParams.get('q')||'').trim().slice(0,100),className=(url.searchParams.get('className')||'').slice(0,40),limit=Math.min(100,Math.max(1,Number(url.searchParams.get('limit'))||50)),offset=Math.min(100000,Math.max(0,Number(url.searchParams.get('offset'))||0));
 if(mode==='tickets'){
  if(!ticketRoles.includes(u.role))return Response.json({error:'Transport ticket access denied.'},{status:403});
  const [school]=await sql`SELECT data FROM imy_school WHERE school_id=${schoolId}`;if(!school)throw fail('School records are not initialized.',503);
  const destinationId=(url.searchParams.get('destinationId')||'').slice(0,80),destination=(url.searchParams.get('destination')||'').trim().slice(0,160),ticketStatus=url.searchParams.get('ticketStatus')||'',paymentStatus=url.searchParams.get('paymentStatus')||'',from=url.searchParams.get('from')||'0001-01-01',to=url.searchParams.get('to')||'9999-12-31';
  if(from&&!/^\d{4}-\d{2}-\d{2}$/.test(from)||to&&!/^\d{4}-\d{2}-\d{2}$/.test(to))throw fail('Use valid issue date filters.');
  const roster=school.data.students||[],classes=school.data.classes||[],matchingStudents=roster.filter(s=>(!className||s.className===className)&&(!q||[s.name,s.code,s.className].join(' ').toLowerCase().includes(q.toLowerCase()))),students=matchingStudents.slice(offset,offset+limit).map(s=>({code:s.code,name:s.name,className:s.className}));
  const [destinations,tickets]=await Promise.all([
   sql`SELECT id,name,fee,active FROM imy_transport_destinations WHERE school_id=${schoolId} AND active=true ORDER BY name`,
   sql`SELECT t.id,t.student_code AS "studentCode",t.student_name AS "studentName",t.class_name AS "className",t.destination,t.destination_id AS "destinationId",t.trip_key AS "tripKey",t.amount,t.payment_method AS "paymentMethod",t.payment_status AS "paymentStatus",t.status,t.receipt_no AS "reference",t.issued_at AS "issuedAt",t.paid_at AS "paidAt",t.notes,t.verified_at AS "verifiedAt",u.name AS "issuedBy" FROM imy_transport_tickets t JOIN imy_staff u ON u.id=t.issued_by AND u.school_id=t.school_id WHERE t.school_id=${schoolId} AND (${className}='' OR t.class_name=${className}) AND (${q}='' OR t.student_name ILIKE ${'%'+q+'%'} OR t.student_code ILIKE ${'%'+q+'%'} OR t.class_name ILIKE ${'%'+q+'%'} OR t.destination ILIKE ${'%'+q+'%'}) AND (${destinationId}='' OR t.destination_id=${destinationId}) AND (${destination}='' OR t.destination ILIKE ${'%'+destination+'%'}) AND (${ticketStatus}='' OR t.status=${ticketStatus}) AND (${paymentStatus}='' OR t.payment_status=${paymentStatus}) AND t.issued_at::date>=${from}::date AND t.issued_at::date<=${to}::date ORDER BY t.issued_at DESC LIMIT ${limit} OFFSET ${offset}`
  ]);
  const studentCounts=Object.fromEntries(classes.map(c=>[c.name,roster.filter(s=>s.className===c.name).length]));
  return Response.json({students,tickets,destinations,classes:classes.map(c=>c.name),studentCounts,totalStudents:roster.length,limit,offset,hasMoreStudents:matchingStudents.length>offset+students.length,hasMoreTickets:tickets.length===limit},{headers:{'Cache-Control':'no-store'}});
 }
 if(!financeRoles.includes(u.role))return Response.json({error:'Bursar access required.'},{status:403});
 const termId=(url.searchParams.get('termId')||'').slice(0,40),category=(url.searchParams.get('category')||'').slice(0,80),status=(url.searchParams.get('status')||'').slice(0,12);
 const [cats,summary,charges,payments]=await Promise.all([
  sql`SELECT id,name FROM imy_finance_categories WHERE school_id=${schoolId} AND active=true ORDER BY name`,
  sql`SELECT count(*)::int AS charges,COALESCE(sum(c.amount),0)::numeric AS expected,COALESCE(sum(p.paid),0)::numeric AS collected,COALESCE(sum(c.amount-p.paid),0)::numeric AS outstanding,count(*) FILTER(WHERE p.paid=0)::int AS unpaid,count(*) FILTER(WHERE p.paid>0 AND p.paid<c.amount)::int AS partial,count(*) FILTER(WHERE p.paid>=c.amount)::int AS settled FROM imy_finance_charges c LEFT JOIN LATERAL (SELECT COALESCE(sum(amount) FILTER(WHERE reversed_at IS NULL),0) AS paid FROM imy_finance_payments WHERE charge_id=c.id) p ON true WHERE c.school_id=${schoolId} AND (${termId}='' OR c.term_id=${termId}) AND (${category}='' OR c.category_id=${category})`,
  sql`SELECT c.id,c.student_code AS "studentCode",c.class_name AS "className",c.term_id AS "termId",cat.name AS category,c.description,c.amount,c.created_at AS "createdAt",COALESCE(p.paid,0)::numeric AS paid,GREATEST(c.amount-COALESCE(p.paid,0),0)::numeric AS balance,CASE WHEN COALESCE(p.paid,0)=0 THEN 'unpaid' WHEN p.paid<c.amount THEN 'partial' ELSE 'paid' END AS status FROM imy_finance_charges c JOIN imy_finance_categories cat ON cat.id=c.category_id LEFT JOIN LATERAL (SELECT sum(amount) FILTER(WHERE reversed_at IS NULL) AS paid FROM imy_finance_payments WHERE charge_id=c.id AND school_id=${schoolId}) p ON true WHERE c.school_id=${schoolId} AND (${termId}='' OR c.term_id=${termId}) AND (${category}='' OR c.category_id=${category}) AND (${className}='' OR c.class_name=${className}) AND (${status}='' OR CASE WHEN COALESCE(p.paid,0)=0 THEN 'unpaid' WHEN p.paid<c.amount THEN 'partial' ELSE 'paid' END=${status}) AND (${q}='' OR c.student_code ILIKE ${'%'+q+'%'} OR c.description ILIKE ${'%'+q+'%'}) ORDER BY c.created_at DESC LIMIT ${limit} OFFSET ${offset}`,
  sql`SELECT p.id,p.receipt_no AS receipt,p.charge_id AS "chargeId",c.student_code AS "studentCode",c.class_name AS "className",cat.name AS category,p.amount,p.method,p.paid_at AS "paidAt",p.reversed_at AS "reversedAt",p.reversal_reason AS "reversalReason",s.name AS "recordedBy" FROM imy_finance_payments p JOIN imy_finance_charges c ON c.id=p.charge_id AND c.school_id=p.school_id JOIN imy_finance_categories cat ON cat.id=c.category_id JOIN imy_staff s ON s.id=p.recorded_by WHERE p.school_id=${schoolId} ORDER BY p.paid_at DESC LIMIT ${limit}`
 ]);
 const schoolData=await sql`SELECT data->'school' AS school,data->'classes' AS classes,data->'terms' AS terms FROM imy_school WHERE school_id=${schoolId}`;
 return Response.json({school:schoolData[0]?.school,categories:cats,summary:summary[0],charges,payments,classes:schoolData[0]?.classes||[],terms:schoolData[0]?.terms||[],offset,limit,hasMoreCharges:charges.length===limit},{headers:{'Cache-Control':'no-store'}});
 }catch(e){return jsonError(e,e.status||400)}}

async function postHandler(req){try{
 originCheck(req);const u=await user();if(!u)return Response.json({error:'Sign in required.'},{status:401});const f=await readJson(req,1000000),sql=db(),schoolId=u.schoolId;
 if(f.action?.startsWith('ticket')){
  if(!ticketRoles.includes(u.role))throw fail('Transport ticket access denied.',403);
  if(f.action==='ticketDestinationSave'){
   const name=String(f.name||'').trim(),fee=Number(f.fee);if(name.length<2||name.length>120||!Number.isFinite(fee)||fee<0||fee>100000000)throw fail('Enter a destination name and a fee from 0 to 100,000,000 RWF.');
   if(f.id){const rows=await sql.transaction([sql`UPDATE imy_transport_destinations SET name=${name},fee=${fee},active=true,updated_at=now() WHERE id=${f.id} AND school_id=${schoolId} RETURNING id`,sql`INSERT INTO imy_audit(staff_id,action,details) SELECT ${u.id},'transport.destination_updated',${JSON.stringify({destinationId:f.id,name,fee})}::jsonb WHERE EXISTS(SELECT 1 FROM imy_transport_destinations WHERE id=${f.id} AND school_id=${schoolId})`]);if(!rows[0].length)throw fail('Destination not found for this school.',404);return Response.json({ok:true,id:f.id});}
   const id=randomUUID();await sql.transaction([sql`INSERT INTO imy_transport_destinations(id,school_id,name,fee,created_by) VALUES (${id},${schoolId},${name},${fee},${u.id})`,sql`INSERT INTO imy_audit(staff_id,action,details) VALUES (${u.id},'transport.destination_created',${JSON.stringify({destinationId:id,name,fee})}::jsonb)`]);return Response.json({ok:true,id});
  }
  if(f.action==='ticketDestinationDisable'){
   const rows=await sql.transaction([sql`UPDATE imy_transport_destinations SET active=false,updated_at=now() WHERE id=${f.id} AND school_id=${schoolId} AND active=true RETURNING id,name`,sql`INSERT INTO imy_audit(staff_id,action,details) SELECT ${u.id},'transport.destination_disabled',${JSON.stringify({destinationId:f.id})}::jsonb WHERE EXISTS(SELECT 1 FROM imy_transport_destinations WHERE id=${f.id} AND school_id=${schoolId} AND active=false)`]);if(!rows[0].length)throw fail('Destination not found for this school.',404);return Response.json({ok:true});
  }
  if(f.action==='ticketIssue'){
   if(!validText(f.code,40)||!validText(f.destinationId,80)||!['unpaid','paid'].includes(f.paymentStatus)||f.paymentStatus==='paid'&&!methods.includes(f.paymentMethod)||String(f.notes||'').length>500)throw fail('Choose a student, destination and payment status.');
   const [{data}]=await sql`SELECT data FROM imy_school WHERE school_id=${schoolId}`;const student=data?.students.find(s=>s.code===String(f.code).trim().toUpperCase());if(!student)throw fail('Student is not enrolled at this school.');
   const [destination]=await sql`SELECT id,name,fee FROM imy_transport_destinations WHERE id=${f.destinationId} AND school_id=${schoolId} AND active=true`;if(!destination)throw fail('Choose an active destination for this school.');
   const paid=f.paymentStatus==='paid',tripKey=String(data.active||'school-year'),id=randomUUID(),reference='TR-'+randomUUID().replaceAll('-','').slice(0,12).toUpperCase(),paidAt=paid?new Date().toISOString():null,paymentMethod=paid?f.paymentMethod:'Unpaid';
   await sql.transaction([sql`INSERT INTO imy_transport_tickets(id,school_id,student_code,student_name,class_name,destination_id,destination,trip_key,amount,payment_method,payment_status,status,receipt_no,issued_by,paid_at,notes) VALUES (${id},${schoolId},${student.code},${student.name},${student.className},${destination.id},${destination.name},${tripKey},${destination.fee},${paymentMethod},${f.paymentStatus},'issued',${reference},${u.id},${paidAt},${String(f.notes||'').trim()})`,sql`INSERT INTO imy_audit(staff_id,action,details) VALUES (${u.id},'transport.ticket_issued',${JSON.stringify({ticketId:id,studentCode:student.code,termId:tripKey,destinationId:destination.id,amount:Number(destination.fee),paymentStatus:f.paymentStatus})}::jsonb)`]);
   return Response.json({ok:true,id,reference,amount:Number(destination.fee),destination:destination.name});
  }
  if(f.action==='ticketBulkIssue'){
   const className=String(f.className||'').trim(),paid=f.paymentStatus==='paid';if(className&&!validText(className,40))throw fail('Choose a valid class.');
   if(!validText(f.destinationId,80)||!['unpaid','paid'].includes(f.paymentStatus)||paid&&!methods.includes(f.paymentMethod))throw fail('Choose a destination and payment status.');
   const [{data}]=await sql`SELECT data FROM imy_school WHERE school_id=${schoolId}`;if(!data)throw fail('School records are not initialized.',503);if(className&&!(data.classes||[]).some(c=>c.name===className))throw fail('Choose a valid class.');const [destination]=await sql`SELECT id,name,fee FROM imy_transport_destinations WHERE id=${f.destinationId} AND school_id=${schoolId} AND active=true`;if(!destination)throw fail('Choose an active destination for this school.');
   const targets=(data.students||[]).filter(s=>!className||s.className===className);if(!targets.length)throw fail('No students matched the selected class.');if(targets.length>5000)throw fail('Bulk issuance is limited to 5,000 students per request.');
   const tripKey=String(data.active||'school-year'),paymentMethod=paid?f.paymentMethod:'Unpaid',paidAt=paid?new Date().toISOString():null,rows=targets.map(student=>({id:randomUUID(),code:student.code,name:student.name,class_name:student.className,destination_id:destination.id,destination:destination.name,trip_key:tripKey,amount:Number(destination.fee),payment_method:paymentMethod,payment_status:f.paymentStatus,receipt_no:'TR-'+randomUUID().replaceAll('-','').slice(0,12).toUpperCase(),issued_by:u.id,paid_at:paidAt}));
   const inserted=await sql`WITH candidates AS (SELECT * FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS x(id text,code text,name text,class_name text,destination_id text,destination text,trip_key text,amount numeric,payment_method text,payment_status text,receipt_no text,issued_by text,paid_at timestamptz)),created AS (INSERT INTO imy_transport_tickets(id,school_id,student_code,student_name,class_name,destination_id,destination,trip_key,amount,payment_method,payment_status,status,receipt_no,issued_by,paid_at) SELECT id,${schoolId},code,name,class_name,destination_id,destination,trip_key,amount,payment_method,payment_status,'issued',receipt_no,issued_by,paid_at FROM candidates ON CONFLICT(school_id,student_code,trip_key) DO NOTHING RETURNING id,student_code) INSERT INTO imy_audit(staff_id,action,details) SELECT ${u.id},'transport.tickets_bulk_issued',jsonb_build_object('count',(SELECT count(*) FROM created),'className',${className}::text,'destinationId',${destination.id}::text,'amount',${Number(destination.fee)}::numeric,'paymentStatus',${f.paymentStatus}::text,'termId',${tripKey}::text) WHERE EXISTS(SELECT 1 FROM created) RETURNING details->>'count' AS count`;
   const issued=Number(inserted[0]?.count||0);return Response.json({ok:true,issued,skipped:targets.length-issued,destination:destination.name,amount:Number(destination.fee)});
  }
  if(f.action==='ticketVerify'){
   const rows=await sql`WITH ticket AS (UPDATE imy_transport_tickets SET verified_by=${u.id},verified_at=now() WHERE id=${f.id} AND school_id=${schoolId} AND status='issued' RETURNING id,student_code) INSERT INTO imy_audit(staff_id,action,details) SELECT ${u.id},'transport.ticket_verified',jsonb_build_object('ticketId',id,'studentCode',student_code) FROM ticket RETURNING id`;
   if(!rows.length)throw fail('Ticket is missing, cancelled or belongs to another school.',404);return Response.json({ok:true});
  }
  if(f.action==='ticketPayment'){
   if(!methods.includes(f.paymentMethod))throw fail('Choose a valid payment method.');
   const rows=await sql`WITH ticket AS (UPDATE imy_transport_tickets SET payment_method=${f.paymentMethod},payment_status='paid',paid_at=now() WHERE id=${f.id} AND school_id=${schoolId} AND status='issued' AND payment_status='unpaid' RETURNING id,student_code,amount,receipt_no) INSERT INTO imy_audit(staff_id,action,details) SELECT ${u.id},'transport.ticket_payment_recorded',jsonb_build_object('ticketId',id,'studentCode',student_code,'amount',amount,'method',${f.paymentMethod}::text,'reference',receipt_no) FROM ticket RETURNING details->>'reference' AS reference`;
   if(!rows.length)throw fail('Ticket is missing, already paid, cancelled or belongs to another school.',409);return Response.json({ok:true,reference:rows[0].reference});
  }
  if(f.action==='ticketCancel'){
   const rows=await sql`WITH ticket AS (UPDATE imy_transport_tickets SET status='cancelled' WHERE id=${f.id} AND school_id=${schoolId} AND status='issued' RETURNING id,student_code) INSERT INTO imy_audit(staff_id,action,details) SELECT ${u.id},'transport.ticket_cancelled',jsonb_build_object('ticketId',id,'studentCode',student_code,'reason',${String(f.reason||'').slice(0,300)}::text) FROM ticket RETURNING id`;if(!rows.length)throw fail('Ticket is missing, cancelled or belongs to another school.',404);return Response.json({ok:true});
  }
 }
 if(!financeRoles.includes(u.role))throw fail('Bursar access required.',403);
 if(f.action==='category'){
  if(!validText(f.name,80))throw fail('Enter a category name of up to 80 characters.');const id=randomUUID();const result=await sql.transaction([sql`INSERT INTO imy_finance_categories(id,school_id,name,created_by) VALUES (${id},${schoolId},${f.name.trim()},${u.id}) RETURNING id`,sql`INSERT INTO imy_audit(staff_id,action,details) SELECT ${u.id},'finance.category_created',${JSON.stringify({categoryId:id,name:f.name.trim()})}::jsonb WHERE EXISTS(SELECT 1 FROM imy_finance_categories WHERE id=${id} AND school_id=${schoolId})`]);return Response.json({ok:true,id:result[0][0]?.id});
 }
 if(f.action==='charge'){
  if(!validText(f.categoryId,80)||!validText(f.description,200)||!validText(f.termId,40)||!Number.isFinite(Number(f.amount))||Number(f.amount)<=0||Number(f.amount)>100000000)throw fail('Complete the category, term, description and positive amount.');
  const [{data}]=await sql`SELECT data FROM imy_school WHERE school_id=${schoolId}`,[cat]=await sql`SELECT id FROM imy_finance_categories WHERE id=${f.categoryId} AND school_id=${schoolId} AND active=true`;if(!cat)throw fail('Fee category not found.');
  let targets;if(Array.isArray(f.studentCodes)){if(!f.studentCodes.length||f.studentCodes.length>2000)throw fail('Choose 1–2,000 students.');const wanted=new Set(f.studentCodes);targets=data.students.filter(s=>wanted.has(s.code));if(targets.length!==wanted.size)throw fail('One or more selected students are not enrolled at this school.');}else if(validText(f.className,40))targets=data.students.filter(s=>s.className===f.className);else throw fail('Choose a class or students.');
  if(!targets.length)throw fail('No students matched the selection.');const rows=targets.map(s=>({id:randomUUID(),code:s.code,class_name:s.className}));
  const created=await sql`WITH inserted AS (INSERT INTO imy_finance_charges(id,school_id,student_code,class_name,term_id,category_id,description,amount,created_by) SELECT x.id,${schoolId},x.code,x.class_name,${f.termId},${f.categoryId},${f.description.trim()},${Number(f.amount)},${u.id} FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS x(id text,code text,class_name text) RETURNING id) INSERT INTO imy_audit(staff_id,action,details) SELECT ${u.id},'finance.charges_created',${JSON.stringify({count:targets.length,categoryId:f.categoryId,termId:f.termId,amount:Number(f.amount)})}::jsonb WHERE (SELECT count(*) FROM inserted)=${targets.length} RETURNING id`;
  if(!created.length)throw fail('The charge batch could not be saved.');return Response.json({ok:true,count:targets.length});
 }
 if(f.action==='payment'){
  const amount=Number(f.amount);if(!validText(f.chargeId,80)||!Number.isFinite(amount)||amount<=0||amount>100000000||!methods.includes(f.method))throw fail('Enter a valid payment amount and payment method.');
  const id=randomUUID(),receipt='RC-'+randomUUID().replaceAll('-','').slice(0,12).toUpperCase();
  const tx=await sql.transaction([sql`SELECT id FROM imy_finance_charges WHERE id=${f.chargeId} AND school_id=${schoolId} FOR UPDATE`,sql`WITH charge AS (SELECT c.id,c.amount-COALESCE((SELECT sum(amount) FROM imy_finance_payments WHERE charge_id=c.id AND school_id=${schoolId} AND reversed_at IS NULL),0) AS balance FROM imy_finance_charges c WHERE c.id=${f.chargeId} AND c.school_id=${schoolId}), inserted AS (INSERT INTO imy_finance_payments(id,school_id,charge_id,amount,method,receipt_no,recorded_by) SELECT ${id},${schoolId},charge.id,${amount},${f.method},${receipt},${u.id} FROM charge WHERE ${amount}<=charge.balance AND charge.balance>0 RETURNING id,receipt_no) SELECT * FROM inserted`,sql`INSERT INTO imy_audit(staff_id,action,details) SELECT ${u.id},'finance.payment_recorded',${JSON.stringify({paymentId:id,chargeId:f.chargeId,amount,receipt})}::jsonb WHERE EXISTS(SELECT 1 FROM imy_finance_payments WHERE id=${id} AND school_id=${schoolId})`]);
  if(!tx[0].length||!tx[1].length)throw fail('Payment exceeds the outstanding balance or the charge is unavailable.',409);return Response.json({ok:true,id,receipt});
 }
 if(f.action==='reverse'){
  if(typeof f.reason!=='string'||f.reason.trim().length<5||f.reason.length>300)throw fail('Provide a reversal reason (5–300 characters).');const rows=await sql`WITH reversed AS (UPDATE imy_finance_payments SET reversed_at=now(),reversal_reason=${f.reason.trim()},reversed_by=${u.id} WHERE id=${f.paymentId} AND school_id=${schoolId} AND reversed_at IS NULL RETURNING id,charge_id,amount) INSERT INTO imy_audit(staff_id,action,details) SELECT ${u.id},'finance.payment_reversed',jsonb_build_object('paymentId',id,'chargeId',charge_id,'amount',amount,'reason',${f.reason.trim()}) FROM reversed RETURNING id`;if(!rows.length)throw fail('Payment was already reversed or does not exist for this school.',404);return Response.json({ok:true});
 }
 throw fail('Unknown finance action.');
 }catch(e){if(e.code==='23505')return Response.json({error:'That ticket already exists for this student and trip, or the receipt reference conflicts.'},{status:409});return jsonError(e,e.status||400)}}

export const GET=monitored('/api/finance','GET',getHandler);
export const POST=monitored('/api/finance','POST',postHandler);
