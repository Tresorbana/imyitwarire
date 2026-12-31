import {db} from './db.mjs';
export async function persistSchool(revision,next,u,action='school.updated',details={}){
 const sql=db(),audit={...details,revision:revision+1,incidentCount:next.incidents.length,studentCount:next.students.length};
 const [rows]=await sql.transaction([
  sql`WITH changed AS (UPDATE imy_school SET data=${JSON.stringify(next)}::jsonb,revision=revision+1 WHERE school_id=${u.schoolId} AND revision=${revision} RETURNING revision) INSERT INTO imy_audit(staff_id,action,details) SELECT ${u.id},${action},${JSON.stringify(audit)}::jsonb FROM changed RETURNING details`
 ]);
 return rows.length>0;
}
