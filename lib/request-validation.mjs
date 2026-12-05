export class RequestError extends Error{constructor(message,status=400){super(message);this.status=status}}
const forbiddenKeys=new Set(['__proto__','prototype','constructor']);
export function validateJson(value,depth=0){
 if(depth>30)throw new RequestError('Request nesting is too deep.');
 if(value&&typeof value==='object'){
  if(Array.isArray(value)&&value.length>20000)throw new RequestError('Too many items in the request.');
  for(const [key,item] of Object.entries(value)){if(forbiddenKeys.has(key))throw new RequestError('Reserved object keys are not allowed.');validateJson(item,depth+1)}
 }
 return value;
}
export async function readBytes(req,maximum){
 const length=req.headers.get('content-length');if(length!==null&&(!/^\d+$/.test(length)||Number(length)>maximum))throw new RequestError('Request exceeds the size limit.',413);
 if(!req.body)return new Uint8Array();const reader=req.body.getReader(),parts=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>maximum){await reader.cancel();throw new RequestError('Request exceeds the size limit.',413)}parts.push(value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.byteLength}return bytes;
}
export async function readJson(req,maximum=2000000){
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||''))throw new RequestError('Use application/json for this request.',415);
 let value;try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBytes(req,maximum)))}catch(e){if(e instanceof RequestError)throw e;throw new RequestError('Invalid JSON request.');}
 if(!value||typeof value!=='object'||Array.isArray(value))throw new RequestError('Send a JSON object.');return validateJson(value);
}
export function validDate(value){return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value}
export function safeKey(value){return typeof value==='string'&&!forbiddenKeys.has(value)}
export function validatePhotoBytes(bytes,type){
 const b=new Uint8Array(bytes);const png=b.length>=24&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v),jpeg=b.length>=4&&b[0]===255&&b[1]===216&&b[2]===255,webp=b.length>=16&&String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP';
 if(!(type==='image/png'&&png||type==='image/jpeg'&&jpeg||type==='image/webp'&&webp))throw new RequestError('The image content does not match its JPG, PNG or WebP file type.');
}
