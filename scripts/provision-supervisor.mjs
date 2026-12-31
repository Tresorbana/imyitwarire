import {randomUUID} from 'node:crypto';
import {db,initialize} from '../lib/db.mjs';
import {hash} from '../lib/password.mjs';
const email=String(process.env.SUPERVISOR_EMAIL||'').trim().toLowerCase(),password=process.env.SUPERVISOR_PASSWORD||'';
if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<8||password.length>128)throw Error('Configure SUPERVISOR_EMAIL and an initial SUPERVISOR_PASSWORD of 8–128 characters.');
await initialize();const sql=db(),[existing]=await sql`SELECT id,role FROM imy_staff WHERE email=${email}`;
if(existing&&existing.role!=='Supervisor')throw Error('That address belongs to a different role. Provisioning stopped.');
if(!existing){await sql.transaction([sql`INSERT INTO imy_staff(id,name,email,role,password,school_id,must_change_password,temporary_password_expires) VALUES (${randomUUID()},'School Supervisor',${email},'Supervisor',${hash(password)},NULL,true,now()+interval '7 days')`,sql`INSERT INTO imy_audit(action,details) VALUES ('supervisor.provisioned',${JSON.stringify({initialPasswordChangeRequired:true})}::jsonb)`]);}
console.log(existing?'Supervisor already exists; credentials were not reset.':'Supervisor provisioned. Initial password must be changed at first login; it expires in seven days.');
