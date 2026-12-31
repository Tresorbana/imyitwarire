import {monitored} from '../../../lib/http-monitor.mjs';
import {readJson} from '../../../lib/request-validation.mjs';
import {db} from '../../../lib/db.mjs';
import {user,isManager,originCheck,jsonError} from '../../../lib/auth.mjs';
import {planPromotion} from '../../../lib/promotion.mjs';
import {persistSchool} from '../../../lib/persist.mjs';
async function postHandler(req){try{
 originCheck(req);const u=await user();if(!u||!isManager(u))return Response.json({error:'Management role required.'},{status:403});
 const {input,revision,mode}=await readJson(req);if(!['preview','commit'].includes(mode))throw Error('Choose preview or commit.');
 const sql=db(),[old]=await sql`SELECT data,revision FROM imy_school WHERE school_id=${u.schoolId}`;
 if(old.revision!==revision)return Response.json({error:'School records changed. Reload before reviewing promotion.'},{status:409});
 const {next,summary}=planPromotion(old.data,input,u);
 if(mode==='preview')return Response.json({summary});
 if(!await persistSchool(revision,next,u,'school.promotion',{year:summary.year,promoted:summary.promoted,repeating:summary.repeating}))return Response.json({error:'School records changed. Review promotion again.'},{status:409});
 return Response.json({data:next,revision:revision+1,summary});
 }catch(e){return jsonError(e)}}

export const POST=monitored('/api/promotions','POST',postHandler);
