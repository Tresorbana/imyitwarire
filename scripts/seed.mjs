import {initialize,db} from '../lib/db.mjs';
import {initialSchool} from '../lib/seed.mjs';
import {hash} from '../lib/password.mjs';
import {randomUUID} from 'node:crypto';
import {profileFields} from '../lib/profile.mjs';
// Validate configuration before making any database changes.
const data=initialSchool(process.env);
const admin=profileFields({name:process.env.ADMIN_NAME,email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD,currentPassword:'setup'});
if(!admin.password)throw Error('Configure ADMIN_PASSWORD (12 to 128 characters).');
await initialize();const sql=db();
await sql.transaction([
 sql`INSERT INTO imy_schools(id,name) VALUES ('default',${data.school.name||'School'}) ON CONFLICT(id) DO UPDATE SET name=CASE WHEN imy_schools.name='School' THEN excluded.name ELSE imy_schools.name END`,
 sql`INSERT INTO imy_school(id,school_id,data) VALUES (1,'default',${JSON.stringify(data)}::jsonb) ON CONFLICT(school_id) DO NOTHING`,
 sql`INSERT INTO imy_staff(id,name,email,role,password) SELECT ${randomUUID()},${admin.name},${admin.email},'Headmaster',${hash(admin.password)} WHERE NOT EXISTS (SELECT 1 FROM imy_staff WHERE role='Headmaster' AND active=true AND email NOT LIKE '%@demo.school') ON CONFLICT(email) DO NOTHING`
]);
console.log('School initialized. Existing records and administrator accounts preserved. Sign in to configure classes, staff and students.');
