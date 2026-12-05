import {db} from '../lib/db.mjs';
const sql=db();
const roles=await sql`SELECT role,active,count(*)::int AS count FROM imy_staff GROUP BY role,active`;
const [accounts]=await sql`SELECT count(*) FILTER(WHERE active AND email LIKE '%@demo.school')::int AS active_demo_accounts,count(*) FILTER(WHERE active AND role='Headmaster' AND email NOT LIKE '%@demo.school')::int AS real_administrators FROM imy_staff`;
const duplicates=await sql`SELECT data->>'kind' AS kind,count(*)::int AS count FROM imy_student_care WHERE (data->>'kind'='home' AND data->>'status' IN ('pending','approved','departed')) OR (data->>'kind'='visit' AND data->>'status'='arrived') GROUP BY data->>'code',data->>'kind' HAVING count(*)>1`;
console.log(JSON.stringify({roles,accounts,duplicateCareRecords:duplicates,configured:{sms:!!(process.env.TWILIO_ACCOUNT_SID&&process.env.TWILIO_AUTH_TOKEN&&process.env.TWILIO_SMS_FROM),whatsapp:!!process.env.TWILIO_WHATSAPP_FROM,photos:!!(process.env.CLOUDINARY_CLOUD_NAME&&process.env.CLOUDINARY_API_KEY&&process.env.CLOUDINARY_API_SECRET),publicUrl:!!process.env.APP_URL}},null,2));
