import {db} from '../lib/db.mjs';
import {initializeCare} from '../lib/care-db.mjs';
const sql=db();
await initializeCare(sql);
await sql.transaction([
 sql`ALTER TABLE imy_staff DROP CONSTRAINT IF EXISTS imy_staff_role_check`,
 sql`ALTER TABLE imy_staff ADD CONSTRAINT imy_staff_role_check CHECK(role IN ('Headmaster','Head of discipline','Patron','Matron','Dean of studies','Teacher','Parent','Nurse','Supervisor'))`
]);
console.log('Nurse and home-leave schema ready. Existing school records preserved.');
