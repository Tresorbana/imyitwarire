import {monitored} from '../../../lib/http-monitor.mjs';
import {readJson} from '../../../lib/request-validation.mjs';
import {db} from '../../../lib/db.mjs';
import {user,originCheck,jsonError} from '../../../lib/auth.mjs';
import {validateChange} from '../../../lib/domain.mjs';
import {persistSchool} from '../../../lib/persist.mjs';
import {isDiscipline} from '../../../lib/access.mjs';
async function getHandler(){try{const u=await user();if(!u)return Response.json({error:'Sign in required.'},{status:401});if(!isDiscipline(u))return Response.json({error:'Discipline staff only.'},{status:403});const sql=db();const [row]=await sql`SELECT data,revision FROM imy_school WHERE school_id=${u.schoolId}`;if(!row)throw Error('This account is not linked to an active school. Ask the Supervisor to set up a school.');const sanctions=await sql`SELECT student_code,kind,start_date,end_date,notes FROM imy_sanctions WHERE school_id=${u.schoolId} ORDER BY created_at DESC`;const carePresence=await sql`SELECT data->>'code' AS code,data->>'kind' AS kind,data->>'status' AS status,data->>'expectedReturn' AS "expectedReturn" FROM imy_student_care WHERE school_id=${u.schoolId} AND data->>'status' IN ('arrived','departed')`;return Response.json({...row,sanctions,carePresence},{headers:{'Cache-Control':'no-store'}})}catch(e){return jsonError(e,503)}}
async function putHandler(req){try{
 originCheck(req);const u=await user();if(!u)return Response.json({error:'Sign in required.'},{status:401});
 if(!isDiscipline(u))return Response.json({error:'Discipline staff only.'},{status:403});
 const {data,revision}=await readJson(req,10000000);
 const sql=db();const [old]=await sql`SELECT data,revision FROM imy_school WHERE school_id=${u.schoolId}`;if(old.revision!==revision)return Response.json({error:'Another officer saved changes. Reload and try again.'},{status:409});
 const next=validateChange(old.data,data,u);next.active=next.terms.find(t=>!t.roster).id;
 if(!await persistSchool(revision,next,u))return Response.json({error:'Another officer saved changes. Reload and try again.'},{status:409});
 return Response.json({data:next,revision:revision+1});
 }catch(e){return jsonError(e)}}

export const GET=monitored('/api/state','GET',getHandler);
export const PUT=monitored('/api/state','PUT',putHandler);
