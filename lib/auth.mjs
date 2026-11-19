import {randomBytes,scryptSync,timingSafeEqual,createHash} from 'node:crypto';
import {cookies} from 'next/headers';
import {db} from './db.mjs';
export function hash(password){const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(password,salt,64).toString('hex')}
export function verify(password,stored){const [salt,digest]=stored.split(':');const actual=scryptSync(password,salt,64);const expected=Buffer.from(digest,'hex');return actual.length===expected.length&&timingSafeEqual(actual,expected)}
export const tokenHash=t=>createHash('sha256').update(t).digest('hex');
export const isManager=u=>['Headmaster','Head of discipline'].includes(u.role);
export async function user(){const token=(await cookies()).get('imy_session')?.value;if(!token)return null;const sql=db();const [u]=await sql`SELECT u.id,u.name,u.email,u.role,u.deduction_limit AS "deductionLimit" FROM imy_sessions s JOIN imy_staff u ON u.id=s.staff_id WHERE s.token=${tokenHash(token)} AND s.expires>now() AND u.active=true`;if(u&&u.deductionLimit!==null)u.deductionLimit=Number(u.deductionLimit);return u||null}
export async function session(u){const token=randomBytes(32).toString('hex');const sql=db();await sql`INSERT INTO imy_sessions(token,staff_id,expires) VALUES (${tokenHash(token)},${u.id},now()+interval '12 hours')`;(await cookies()).set('imy_session',token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/',maxAge:43200})}
export function originCheck(req){const origin=req.headers.get('origin');const host=req.headers.get('host')||new URL(req.url).host;const protocol=req.headers.get('x-forwarded-proto')||new URL(req.url).protocol.slice(0,-1);if(origin&&origin!==protocol+'://'+host)throw Error('Cross-origin request rejected.')}
export const jsonError=(e,status=400)=>Response.json({error:e.message},{status});
