import {timingSafeEqual} from 'node:crypto';
import {db} from '../../../../lib/db.mjs';
import {sendWhatsAppTemplate,whatsappStatus} from '../../../../lib/whatsapp.mjs';
import {studentSummary} from '../../../../lib/student-summary.mjs';

function authorized(req){
 const expected=process.env.WHATSAPP_WEEKLY_CRON_SECRET||'',provided=(req.headers.get('authorization')||'').replace(/^Bearer\s+/i,'');
 if(!expected||!provided)return false;
 const a=Buffer.from(expected),b=Buffer.from(provided);return a.length===b.length&&timingSafeEqual(a,b);
}
function kigaliDate(date=new Date()){
 return new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Kigali',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
}
function mondayOf(date){const d=new Date(`${date}T12:00:00+02:00`),day=(d.getUTCDay()+6)%7;d.setUTCDate(d.getUTCDate()-day);return d.toISOString().slice(0,10)}
function weeklySummary(data,term,student,marks,weekStart){
 const rows=marks.filter(r=>r.student_code===student.code),subjects=[...new Set(rows.map(r=>r.subject))].map(subject=>{const group=rows.filter(r=>r.subject===subject),score=group.reduce((n,r)=>n+Number(r.score),0),max=group.reduce((n,r)=>n+Number(r.maximum),0);return {subject,percentage:max?Math.round(score/max*100):null}}).filter(s=>s.percentage!==null);
 const avg=subjects.length?Math.round(subjects.reduce((n,s)=>n+s.percentage,0)/subjects.length):null;
 const updated=rows.filter(r=>r.updated_on>=weekStart).length;
 const cases=data.incidents.filter(c=>c.members.includes(student.code)&&c.date>=weekStart).length;
 const conduct=studentSummary(data,term,student);
 return `${term.name}: ${avg===null?'no recorded marks yet':`average ${avg}% across ${subjects.length} subjects`}; ${updated} assessment${updated===1?'':'s'} updated this week; conduct ${conduct.balance}/${conduct.maximum}, ${conduct.incidents} term incident${conduct.incidents===1?'':'s'} (${cases} this week); ${conduct.indicator}.`;
}
export async function POST(req){
 if(!authorized(req))return Response.json({error:'Unauthorized.'},{status:401});
 const status=whatsappStatus();if(!status.configured||!status.weeklyTemplateConfigured)return Response.json({error:'WhatsApp API and approved weekly report template are not configured.'},{status:503});
 const sql=db(),today=kigaliDate(),weekStart=mondayOf(today);
 const schools=await sql`SELECT s.id AS school_id,d.data FROM imy_schools s JOIN imy_school d ON d.school_id=s.id WHERE s.active=true`;
 let sent=0,skipped=0,failed=0;
 for(const {school_id,data} of schools){
  const term=data.terms.find(t=>t.id===data.active);if(!term){skipped++;continue}
  const marks=await sql`SELECT student_code,subject,score,maximum,to_char(updated_at AT TIME ZONE 'Africa/Kigali','YYYY-MM-DD') AS updated_on FROM imy_academics WHERE school_id=${school_id} AND term_id=${term.id}`;
  for(const student of data.students){
   const phone=String(student.phone||'').trim();if(!/^\+[1-9]\d{7,14}$/.test(phone)){skipped++;continue}
   const claim=await sql`INSERT INTO imy_whatsapp_weekly_deliveries(school_id,student_code,week_start,phone,status) VALUES (${school_id},${student.code},${weekStart},${phone},'pending') ON CONFLICT(school_id,student_code,week_start) DO UPDATE SET phone=excluded.phone,status='pending',error=NULL,provider_id=NULL,created_at=now(),sent_at=NULL WHERE imy_whatsapp_weekly_deliveries.status='failed' OR (imy_whatsapp_weekly_deliveries.status='pending' AND imy_whatsapp_weekly_deliveries.created_at<now()-interval '30 minutes') RETURNING student_code`;
   if(!claim.length){skipped++;continue}
   try{
    const result=await sendWhatsAppTemplate({to:phone,template:process.env.WHATSAPP_WEEKLY_TEMPLATE,language:process.env.WHATSAPP_TEMPLATE_LANGUAGE||'en',parameters:[data.school.name,student.name,weeklySummary(data,term,student,marks,weekStart)]});
    await sql`UPDATE imy_whatsapp_weekly_deliveries SET status='sent',provider_id=${result.providerId},sent_at=now(),error=NULL WHERE school_id=${school_id} AND student_code=${student.code} AND week_start=${weekStart}`;sent++;
   }catch(error){await sql`UPDATE imy_whatsapp_weekly_deliveries SET status='failed',error=${String(error.message||'WhatsApp send failed').slice(0,500)} WHERE school_id=${school_id} AND student_code=${student.code} AND week_start=${weekStart}`;failed++}
  }
 }
 return Response.json({ok:failed===0,weekStart,sent,skipped,failed});
}
