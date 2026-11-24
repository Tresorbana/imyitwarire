import {cookies} from 'next/headers';
import {db} from '../../../lib/db.mjs';
import {user,session,verify,tokenHash,originCheck,jsonError} from '../../../lib/auth.mjs';
export async function GET(){try{return Response.json({user:await user(true)})}catch{return Response.json({error:'Database unavailable. Check server configuration and run npm run seed.'},{status:503})}}
export async function POST(req){try{
 originCheck(req);const {email,password}=await req.json();if(typeof email!=='string'||typeof password!=='string'||password.length>128)throw Error('Email and password required.');
 const sql=db(),key=email.trim().toLowerCase();
 const [attempt]=await sql`INSERT INTO imy_login_attempts(key,count,expires) VALUES (${key},1,now()+interval '15 minutes') ON CONFLICT(key) DO UPDATE SET count=CASE WHEN imy_login_attempts.expires<now() THEN 1 ELSE imy_login_attempts.count+1 END, expires=CASE WHEN imy_login_attempts.expires<now() THEN now()+interval '15 minutes' ELSE imy_login_attempts.expires END RETURNING count`;
 if(attempt.count>20)return Response.json({error:'Too many attempts. Try again in 15 minutes.'},{status:429});
 const [u]=await sql`SELECT * FROM imy_staff WHERE email=${key} AND active=true`;
 if(!u||!verify(password,u.password))return Response.json({error:'Check your email and password.'},{status:401});
 if(u.must_change_password&&u.temporary_password_expires&&new Date(u.temporary_password_expires)<=new Date())return Response.json({error:'Temporary password expired. Ask the Headmaster to reset it.'},{status:401});
 await session(u);await sql`DELETE FROM imy_login_attempts WHERE key=${key}`;return Response.json({user:{id:u.id,name:u.name,email:u.email,role:u.role,mustChangePassword:u.must_change_password,deductionLimit:u.deduction_limit===null?null:Number(u.deduction_limit)}});
 }catch(e){return jsonError(e)}}
export async function DELETE(req){try{originCheck(req);const jar=await cookies(),token=jar.get('imy_session')?.value;if(token){const sql=db();await sql`DELETE FROM imy_sessions WHERE token=${tokenHash(token)}`}jar.delete('imy_session');return Response.json({ok:true})}catch(e){return jsonError(e)}}
