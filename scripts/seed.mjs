import {initialize,db} from '../lib/db.mjs';
import {seed} from '../lib/seed.mjs';
import {randomBytes,scryptSync,randomUUID} from 'node:crypto';
await initialize();const sql=db();
await sql`INSERT INTO imy_school(id,data) VALUES (1,${JSON.stringify(seed)}::jsonb) ON CONFLICT(id) DO NOTHING`;
const password=process.env.SEED_DEMO_PASSWORD;if(!password||password.length<12)throw Error('Set SEED_DEMO_PASSWORD to at least 12 characters.');
for(const [prefix,role] of [['headmaster','Headmaster'],['discipline','Head of discipline'],['patron','Patron'],['matron','Matron'],['dos','Dean of studies'],['teacher','Teacher'],['parent','Parent']]){
 const salt=randomBytes(16).toString('hex'),digest=salt+':'+scryptSync(password,salt,64).toString('hex');
 await sql`INSERT INTO imy_staff(id,name,email,role,password) VALUES (${randomUUID()},${role},${prefix+'@demo.school'},${role},${digest}) ON CONFLICT(email) DO NOTHING`;
}
const [school]=await sql`SELECT data FROM imy_school WHERE id=1`;
if(school.data.students.some(s=>s.code==='RCA-26031'))await sql`INSERT INTO imy_family_links(staff_id,student_code) SELECT id,'RCA-26031' FROM imy_staff WHERE email='parent@demo.school' ON CONFLICT DO NOTHING`;
console.log('Database ready. Seven demo roles created if absent; demo parent linked to sample RCA-26031 if present. Existing records and passwords preserved.');
