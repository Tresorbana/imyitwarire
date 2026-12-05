// One-time release action. Preserve accounts and records, revoke existing demo sessions.
import {db} from '../lib/db.mjs';
const sql=db();
const rows=await sql`SELECT id FROM imy_staff WHERE active AND email LIKE '%@demo.school' AND NOT must_change_password`;
if(rows.length){const ids=rows.map(r=>r.id);await sql.transaction([
 sql`UPDATE imy_staff SET must_change_password=true,temporary_password_expires=now()+interval '7 days' WHERE id=ANY(${ids}::text[])`,
 sql`DELETE FROM imy_sessions WHERE staff_id=ANY(${ids}::text[])`,
 sql`INSERT INTO imy_audit(action,details) VALUES ('demo_password_rotation_required',${JSON.stringify({accounts:ids.length})}::jsonb)`
]);}
console.log('Existing demo accounts requiring password replacement:',rows.length);
