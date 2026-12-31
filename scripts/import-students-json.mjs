import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {initialize,db} from '../lib/db.mjs';

const file=process.argv[2];
if(!file)throw Error('Usage: node --env-file=.env.production scripts/import-students-json.mjs /secure/path/students.json');
const payload=JSON.parse(await readFile(resolve(file),'utf8'));
if(payload.targetSchoolId!=='240449')throw Error('Import refused: target school ID must be 240449.');
if(!Array.isArray(payload.students)||payload.students.length!==326||!Array.isArray(payload.classes)||payload.classes.length!==12)throw Error('Import refused: expected exactly 326 students and 12 classes.');
if(new Set(payload.students.map(s=>s.code)).size!==payload.students.length)throw Error('Import refused: duplicate student codes found.');
const classNames=new Set(payload.classes.map(c=>c.name));
if(payload.students.some(s=>!s.code||!s.name||!classNames.has(s.className)))throw Error('Import refused: invalid student row or class mapping.');
await initialize();
const sql=db();
const school=(await sql`SELECT id,name FROM imy_schools WHERE id='240449'`)[0];
if(!school||!school.name.toLowerCase().includes('mubiligi'))throw Error('Import refused: school 240449 is missing or is not the Mubiligi school.');
const existing=(await sql`SELECT data FROM imy_school WHERE school_id='240449'`)[0];
if(!existing)throw Error('Import refused: Mubiligi school data row is missing.');
if((existing.data.students||[]).length||(existing.data.classes||[]).length)throw Error('Import refused: target already has students or classes; stop and review before replacing anything.');
const data={...existing.data,classes:payload.classes,students:payload.students};
const removals=await sql`SELECT id,name FROM imy_schools WHERE (id='0204018' AND name='Groupe Scholaire Officiel de Butare') OR (id='111222' AND name='Wazaaa') ORDER BY id`;
if(removals.length!==2)throw Error('Import refused: expected the exact Groupe Scolaire and Wazaaa school records before deleting them.');
await sql.transaction([
 sql`UPDATE imy_school SET data=${JSON.stringify(data)}::jsonb,revision=revision+1 WHERE school_id='240449'`,
 ...['0204018','111222'].flatMap(schoolId=>[
  sql`UPDATE imy_staff SET school_id=NULL WHERE role='Supervisor' AND school_id=${schoolId}`,
  sql`DELETE FROM imy_parent_access WHERE school_id=${schoolId}`,
  sql`DELETE FROM imy_parent_comments WHERE school_id=${schoolId}`,
  sql`DELETE FROM imy_parent_issues WHERE school_id=${schoolId}`,
  sql`DELETE FROM imy_teacher_reports WHERE school_id=${schoolId}`,
  sql`DELETE FROM imy_academics WHERE school_id=${schoolId}`,
  sql`DELETE FROM imy_finance_payments WHERE school_id=${schoolId}`,
  sql`DELETE FROM imy_finance_charges WHERE school_id=${schoolId}`,
  sql`DELETE FROM imy_finance_categories WHERE school_id=${schoolId}`,
  sql`DELETE FROM imy_transport_tickets WHERE school_id=${schoolId}`,
  sql`DELETE FROM imy_transport_destinations WHERE school_id=${schoolId}`,
  sql`DELETE FROM imy_scans WHERE school_id=${schoolId}`,
  sql`DELETE FROM imy_sanctions WHERE school_id=${schoolId}`,
  sql`DELETE FROM imy_teacher_assignments WHERE school_id=${schoolId}`,
  sql`DELETE FROM imy_family_links WHERE school_id=${schoolId}`,
  sql`DELETE FROM imy_student_wallets WHERE school_id=${schoolId}`,
  sql`DELETE FROM imy_student_care WHERE school_id=${schoolId}`,
  sql`DELETE FROM imy_delivery WHERE school_id=${schoolId}`,
  sql`DELETE FROM imy_whatsapp_weekly_deliveries WHERE school_id=${schoolId}`,
  sql`DELETE FROM imy_sessions WHERE staff_id IN (SELECT id FROM imy_staff WHERE school_id=${schoolId} AND role<>'Supervisor')`,
  sql`DELETE FROM imy_audit WHERE staff_id IN (SELECT id FROM imy_staff WHERE school_id=${schoolId} AND role<>'Supervisor') OR details->>'schoolId'=${schoolId}`,
  sql`DELETE FROM imy_security_events WHERE details->>'schoolId'=${schoolId} OR actor_id IN (SELECT id FROM imy_staff WHERE school_id=${schoolId} AND role<>'Supervisor')`,
  sql`DELETE FROM imy_staff WHERE school_id=${schoolId} AND role<>'Supervisor'`,
  sql`DELETE FROM imy_school WHERE school_id=${schoolId}`,
  sql`DELETE FROM imy_schools WHERE id=${schoolId}`
 ])
]);
const check=(await sql`SELECT jsonb_array_length(data->'students')::int AS students,jsonb_array_length(data->'classes')::int AS classes FROM imy_school WHERE school_id='240449'`)[0];
if(check.students!==326||check.classes!==12)throw Error('Import verification failed: '+JSON.stringify(check));
const remaining=await sql`SELECT id,name FROM imy_schools ORDER BY id`;
if(remaining.length!==1||remaining[0].id!=='240449')throw Error('School verification failed: '+JSON.stringify(remaining));
console.log(JSON.stringify({schoolId:school.id,school:school.name,students:check.students,classes:check.classes,removedSchools:removals,remainingSchools:remaining.length,sourceSchoolCode:payload.sourceSchoolCode}));
process.exit(0);
