import {randomUUID,createHash} from 'node:crypto';
import {after} from 'next/server';
import {db} from './db.mjs';
import {requestContext} from './security-context.mjs';
import {RequestError} from './request-validation.mjs';
export function eventCategory(status,route,method){return status===401?'authentication_rejected':status===403?'access_denied':status===429?'rate_limited':status===409?'record_conflict':status===413?'oversized_request':status>=500?'server_error':status>=400?'invalid_request':route==='/api/auth'&&method==='POST'?'login_succeeded':'request'}
export function clientHash(req){return createHash('sha256').update((process.env.SECURITY_LOG_SALT||process.env.DATABASE_URL||'development')+'|'+(req?.headers.get('x-vercel-forwarded-for')||req?.headers.get('x-real-ip')||'unavailable').split(',')[0]).digest('hex').slice(0,32)}
export function monitored(route,method,handler){return async function(req,context){
 if(requestContext.getStore())return handler(req,context);
 const current={requestId:randomUUID(),actorId:null,actorRole:null},started=performance.now();
 return requestContext.run(current,async()=>{
  let response;try{const length=req?.headers.get('content-length');if(length!==null&&length!==undefined&&(!/^\d+$/.test(length)||Number(length)>12000000))throw new RequestError('Request exceeds the size limit.',413);response=await handler(req,context)}catch(e){response=Response.json({error:e instanceof RequestError?e.message:'The request could not be completed. Contact school support.'},{status:e instanceof RequestError?e.status:500})}
  const duration=Math.round((performance.now()-started)*100)/100,status=response.status,category=eventCategory(status,route,method);
  response.headers.set('X-Request-Id',current.requestId);response.headers.set('Cache-Control','no-store');response.headers.set('Server-Timing','app;dur='+duration);
  const event={requestId:current.requestId,actorId:current.actorId,actorRole:current.actorRole,category,severity:status>=500?'error':status===401||status===403||status===429?'warning':'info',route,method,status,duration,client:clientHash(req),details:current.errorKind?{errorKind:current.errorKind}:{}};
  after(async()=>{try{const sql=db();await sql`INSERT INTO imy_security_events(request_id,actor_id,actor_role,category,severity,route,method,status,duration_ms,client_hash,details) VALUES (${event.requestId},${event.actorId},${event.actorRole},${event.category},${event.severity},${event.route},${event.method},${event.status},${event.duration},${event.client},${JSON.stringify(event.details)}::jsonb)`}catch{console.error('security_event_write_failed',current.requestId)}});
  return response;
 });
}}
