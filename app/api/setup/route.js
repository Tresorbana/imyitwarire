import {monitored} from '../../../lib/http-monitor.mjs';
import {db} from '../../../lib/db.mjs';
import {user,originCheck,jsonError} from '../../../lib/auth.mjs';
import {removePristineSamples} from '../../../lib/production.mjs';
async function postHandler(req){try{
 originCheck(req);const u=await user();if(!u||u.role!=='Headmaster')return Response.json({error:'Headmaster required.'},{status:403});
 if(u.email.toLowerCase().endsWith('@demo.school'))throw Error('Update your own email in My account before retiring demo accounts.');
 const sql=db(),[{data,revision}]=await sql`SELECT data,revision FROM imy_school WHERE school_id=${u.schoolId}`;
 const [history]=await sql`SELECT EXISTS(SELECT 1 FROM imy_academics WHERE school_id=${u.schoolId} UNION ALL SELECT 1 FROM imy_scans WHERE school_id=${u.schoolId} UNION ALL SELECT 1 FROM imy_teacher_reports WHERE school_id=${u.schoolId} UNION ALL SELECT 1 FROM imy_parent_comments WHERE school_id=${u.schoolId} UNION ALL SELECT 1 FROM imy_sanctions WHERE school_id=${u.schoolId} UNION ALL SELECT 1 FROM imy_student_care WHERE school_id=${u.schoolId} UNION ALL SELECT 1 FROM imy_student_wallets WHERE school_id=${u.schoolId} UNION ALL SELECT 1 FROM imy_parent_issues WHERE school_id=${u.schoolId}) AS present`;
 const cleaned=removePristineSamples(data,history.present);
 // One statement protects the revision, retires accounts, revokes sessions and
 // records an audit entry; a conflict cannot leave a partial cleanup behind.
 const rows=await sql`WITH changed AS (UPDATE imy_school SET data=${JSON.stringify(cleaned.data)}::jsonb,revision=revision+1 WHERE school_id=${u.schoolId} AND revision=${revision} RETURNING id), retired AS (UPDATE imy_staff SET active=false WHERE school_id=${u.schoolId} AND email LIKE '%@demo.school' AND EXISTS(SELECT 1 FROM changed) RETURNING id), revoked AS (DELETE FROM imy_sessions WHERE staff_id IN (SELECT id FROM retired) RETURNING staff_id), unlinked AS (DELETE FROM imy_family_links WHERE school_id=${u.schoolId} AND staff_id IN (SELECT id FROM retired) RETURNING staff_id) INSERT INTO imy_audit(staff_id,action,details) SELECT ${u.id},'school.demo_retired',${JSON.stringify({samplesRemoved:cleaned.removed})}::jsonb FROM changed RETURNING id`;
 if(!rows.length)return Response.json({error:'School records changed. Refresh before saving.'},{status:409});
 return Response.json({ok:true,samplesRemoved:cleaned.removed});
 }catch(e){return jsonError(e)}}

export const POST=monitored('/api/setup','POST',postHandler);
