import {recordActor} from '../../../lib/security-context.mjs';
import {clientHash} from '../../../lib/http-monitor.mjs';
import {createHash} from 'node:crypto';
import {hash as makeHash} from '../../../lib/password.mjs';
const dummyHash=makeHash('invalid login placeholder');
import {monitored} from '../../../lib/http-monitor.mjs';
import {readJson} from '../../../lib/request-validation.mjs';
import {expireParentAccess} from '../../../lib/parent-issues-db.mjs';
import {cookies} from 'next/headers';
import {db} from '../../../lib/db.mjs';
import {user,session,verify,tokenHash,originCheck,jsonError} from '../../../lib/auth.mjs';
async function getHandler(){try{await expireParentAccess(db());return Response.json({user:await user(true)})}catch{return Response.json({error:'Database unavailable. Check server configuration and run npm run seed.'},{status:503})}}
async function postHandler(req){try{
 originCheck(req);const {email,password}=await readJson(req,16000);if(typeof email!=='string'||email.length>200||!email.trim()||typeof password!=='string'||password.length>128)throw Error('Email and password required.');
 const sql=db(),key='account:'+createHash('sha256').update(email.trim().toLowerCase()).digest('hex');await expireParentAccess(sql);
 const ipKey='client:'+clientHash(req);const [clientAttempt]=await sql`INSERT INTO imy_login_attempts(key,count,expires) VALUES (${ipKey},1,now()+interval '15 minutes') ON CONFLICT(key) DO UPDATE SET count=CASE WHEN imy_login_attempts.expires<now() THEN 1 ELSE imy_login_attempts.count+1 END,expires=CASE WHEN imy_login_attempts.expires<now() THEN now()+interval '15 minutes' ELSE imy_login_attempts.expires END RETURNING count`;if(clientAttempt.count>200)return Response.json({error:'Too many sign-in attempts. Try again in 15 minutes.'},{status:429});
 const [attempt]=await sql`INSERT INTO imy_login_attempts(key,count,expires) VALUES (${key},1,now()+interval '15 minutes') ON CONFLICT(key) DO UPDATE SET count=CASE WHEN imy_login_attempts.expires<now() THEN 1 ELSE imy_login_attempts.count+1 END, expires=CASE WHEN imy_login_attempts.expires<now() THEN now()+interval '15 minutes' ELSE imy_login_attempts.expires END RETURNING count`;
 if(attempt.count>20)return Response.json({error:'Too many attempts. Try again in 15 minutes.'},{status:429});
 const [u]=await sql`SELECT u.*,pa.issue_id AS "parentIssueId",pi.student_code AS "parentStudentCode",pa.expires_at AS "parentAccessExpiresAt" FROM imy_staff u JOIN imy_schools sch ON sch.id=u.school_id LEFT JOIN imy_parent_access pa ON pa.staff_id=u.id LEFT JOIN imy_parent_issues pi ON pi.id=pa.issue_id WHERE u.email=${email.trim().toLowerCase()} AND u.active=true AND (u.role='Supervisor' OR sch.active=true) AND (pa.staff_id IS NULL OR (pa.expires_at>now() AND pa.revoked_at IS NULL AND pi.status='open'))`;
 const verified=verify(password,u?.password||dummyHash);if(!u||!verified)return Response.json({error:'Check your email and password.'},{status:401});
 if(u.must_change_password&&u.temporary_password_expires&&new Date(u.temporary_password_expires)<=new Date())return Response.json({error:'Temporary password expired. Ask the Headmaster to reset it.'},{status:401});
 recordActor(u);await session(u);await sql`DELETE FROM imy_login_attempts WHERE key=${key}`;return Response.json({user:{id:u.id,name:u.name,email:u.email,role:u.role,schoolId:u.school_id,parentAccess:u.parentIssueId?{issueId:u.parentIssueId,code:u.parentStudentCode,expiresAt:u.parentAccessExpiresAt,issueStatus:'open'}:null,mustChangePassword:u.must_change_password,deductionLimit:u.deduction_limit===null?null:Number(u.deduction_limit)}});
 }catch(e){return jsonError(e)}}
async function deleteHandler(req){try{originCheck(req);const jar=await cookies(),token=jar.get('imy_session')?.value;if(token){const sql=db();await sql`DELETE FROM imy_sessions WHERE token=${tokenHash(token)}`}jar.delete('imy_session');return Response.json({ok:true})}catch(e){return jsonError(e)}}

export const GET=monitored('/api/auth','GET',getHandler);
export const POST=monitored('/api/auth','POST',postHandler);
export const DELETE=monitored('/api/auth','DELETE',deleteHandler);
