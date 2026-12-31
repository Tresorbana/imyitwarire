import {randomUUID} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {db} from '../lib/db.mjs';
import {validatePhotoBytes} from '../lib/request-validation.mjs';

const sql=db(),directory=path.join(process.cwd(),'storage','student-photos');
const extensions={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
await mkdir(directory,{recursive:true,mode:0o750});
const schools=await sql`SELECT school_id AS id,revision,data FROM imy_school ORDER BY school_id`;
let moved=0;
for(const school of schools){
 const data=school.data||{},allStudents=[...(data.students||[]),...(data.terms||[]).flatMap(term=>term.roster||[])],urls=[...new Set(allStudents.map(student=>student.photoUrl).filter(value=>typeof value==='string'&&value.startsWith('https://res.cloudinary.com/')))];
 if(!urls.length)continue;
 const replacements=new Map();
 for(const source of urls){
  const url=new URL(source);
  if(url.protocol!=='https:'||url.hostname!=='res.cloudinary.com'||url.username||url.password||url.port)throw Error('Refusing to download an untrusted photo host.');
  const response=await fetch(url,{signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error('Could not download an existing student photo from Cloudinary (HTTP '+response.status+').');
  const type=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase(),extension=extensions[type];
  if(!extension)throw Error('An existing photo is not JPEG, PNG or WebP.');
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(!bytes.length||bytes.byteLength>5*1024*1024)throw Error('An existing photo is empty or exceeds 5 MB.');
  validatePhotoBytes(bytes,type);
  const id=randomUUID()+'.'+extension;
  await writeFile(path.join(directory,id),bytes,{flag:'wx',mode:0o640});
  replacements.set(source,'/api/student-photo/'+id);
 }
 for(const student of allStudents)if(replacements.has(student.photoUrl))student.photoUrl=replacements.get(student.photoUrl);
 const [updated]=await sql.transaction([sql`UPDATE imy_school SET data=${JSON.stringify(data)}::jsonb,revision=revision+1 WHERE school_id=${school.id} AND revision=${school.revision} RETURNING school_id`]);
 if(!updated.length)throw Error('School '+school.id+' changed during photo migration. Files were saved; rerun after reconciling the latest school record.');
 moved+=replacements.size;
 console.log('Migrated',replacements.size,'photo(s) for school',school.id);
}
console.log('Local photo migration complete:',moved,'photo(s).');
