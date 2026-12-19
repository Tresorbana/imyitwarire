import {readBytes,validatePhotoBytes} from '../../../lib/request-validation.mjs';
import {monitored} from '../../../lib/http-monitor.mjs';
import {randomUUID} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {user,originCheck,jsonError} from '../../../lib/auth.mjs';
import {canAcademics} from '../../../lib/access.mjs';
import {photoUrl} from '../../../lib/student-records.mjs';
async function postHandler(req){try{
 originCheck(req);const u=await user();
 if(!u||!(['Headmaster','Head of discipline'].includes(u.role)||canAcademics(u)))return Response.json({error:'School management role required.'},{status:403});
 if(Number(req.headers.get('content-length'))>6*1024*1024)throw Error('Photo must be under 5 MB.');
 const bytes=await readBytes(req,6*1024*1024),form=await new Request(req.url,{method:'POST',headers:req.headers,body:bytes}).formData(),file=form.get('file');
 if(!file||typeof file==='string'||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024||!file.size)throw Error('Choose a JPG, PNG or WebP photo under 5 MB.');
 validatePhotoBytes(await file.arrayBuffer(),file.type);
 const extension={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type],id=randomUUID()+'.'+extension;
 const directory=path.join(process.cwd(),'storage','student-photos');
 await mkdir(directory,{recursive:true,mode:0o750});
 await writeFile(path.join(directory,id),Buffer.from(await file.arrayBuffer()),{flag:'wx',mode:0o640});
 return Response.json({photoUrl:photoUrl('/api/student-photo/'+id)});
 }catch(e){return jsonError(e)}}

export const POST=monitored('/api/student-photo','POST',postHandler);
