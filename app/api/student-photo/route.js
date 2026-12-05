import {readBytes,validatePhotoBytes} from '../../../lib/request-validation.mjs';
import {monitored} from '../../../lib/http-monitor.mjs';
import {randomUUID} from 'node:crypto';
import {user,originCheck,jsonError} from '../../../lib/auth.mjs';
import {canAcademics} from '../../../lib/access.mjs';
import {photoUrl} from '../../../lib/student-records.mjs';
async function postHandler(req){try{
 originCheck(req);const u=await user();
 if(!u||!(['Headmaster','Head of discipline'].includes(u.role)||canAcademics(u)))return Response.json({error:'School management role required.'},{status:403});
 const cloud=process.env.CLOUDINARY_CLOUD_NAME,key=process.env.CLOUDINARY_API_KEY,secret=process.env.CLOUDINARY_API_SECRET;

 if(Number(req.headers.get('content-length'))>6*1024*1024)throw Error('Photo must be under 5 MB.');
 const bytes=await readBytes(req,6*1024*1024),form=await new Request(req.url,{method:'POST',headers:req.headers,body:bytes}).formData(),file=form.get('file');
 if(!file||typeof file==='string'||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024||!file.size)throw Error('Choose a JPG, PNG or WebP photo under 5 MB.');
 validatePhotoBytes(await file.arrayBuffer(),file.type);
 if(!cloud||!key||!secret)throw Error('Configure Cloudinary credentials on the server to upload photos. You can also paste an existing Cloudinary photo URL.');
 const upload=new FormData();upload.set('file',file);upload.set('public_id','imyitwarire/students/'+randomUUID());
 const response=await fetch('https://api.cloudinary.com/v1_1/'+encodeURIComponent(cloud)+'/image/upload',{method:'POST',headers:{Authorization:'Basic '+Buffer.from(key+':'+secret).toString('base64')},body:upload,signal:AbortSignal.timeout(30000)});
 const result=await response.json();if(!response.ok)throw Error('Cloudinary could not upload the photo. Check the file and server configuration.');
 return Response.json({photoUrl:photoUrl(result.secure_url)});
 }catch(e){return jsonError(e)}}

export const POST=monitored('/api/student-photo','POST',postHandler);
