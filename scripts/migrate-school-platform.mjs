import {db,initialize} from '../lib/db.mjs';

await initialize();
const sql=db();
const [school]=await sql`SELECT data FROM imy_school WHERE school_id='default'`;
if(school?.data?.school){
 await sql`UPDATE imy_schools SET name=${school.data.school.name||'School'} WHERE id='default'`;
 await sql`INSERT INTO imy_audit(action,details) VALUES ('migration.school_tenancy_initialized',${JSON.stringify({schoolId:'default',legacyDataPreserved:true})}::jsonb)`;
}
console.log('School tenancy, fee ledger and destination-priced transport tickets are ready. Existing school data and ticket history are retained.');
