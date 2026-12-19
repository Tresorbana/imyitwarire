import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {user} from '../../../../lib/auth.mjs';
import {db} from '../../../../lib/db.mjs';

const photoPattern=/^([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.(jpg|png|webp)$/i;
const types={jpg:'image/jpeg',png:'image/png',webp:'image/webp'};

export async function GET(_request,{params}){
 try{
  const id=(await params).id,match=photoPattern.exec(id||''),account=await user();
  if(!match||!account||account.role==='Supervisor')return new Response(null,{status:404});
  const sql=db(),[school]=await sql`SELECT data FROM imy_school WHERE school_id=${account.schoolId}`;
  if(!school)return new Response(null,{status:404});
  const data=school.data||{},students=[...(data.students||[]),...(data.terms||[]).flatMap(term=>term.roster||[])];
  let allowed=students;
  if(account.role==='Parent'){
   const codes=account.parentAccess?.code?[account.parentAccess.code]:(await sql`SELECT student_code AS code FROM imy_family_links WHERE staff_id=${account.id}`).map(row=>row.code);
   allowed=students.filter(student=>codes.includes(student.code));
  }
  const expected='/api/student-photo/'+match[1].toLowerCase()+'.'+match[2].toLowerCase();
  if(!allowed.some(student=>student.photoUrl===expected))return new Response(null,{status:404});
  const file=await readFile(path.join(process.cwd(),'storage','student-photos',match[1].toLowerCase()+'.'+match[2].toLowerCase()));
  return new Response(file,{headers:{'Content-Type':types[match[2].toLowerCase()],'Content-Length':String(file.length),'Cache-Control':'private, max-age=3600','X-Content-Type-Options':'nosniff'}});
 }catch{return new Response(null,{status:404})}
}
