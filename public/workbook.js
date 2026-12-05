const utf8=new TextEncoder(), decode=new TextDecoder();
const xmlText=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function crc32(bytes){
 let crc=-1;
 for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
 return ~crc>>>0;
}
function makeZip(files){
 const entries=[], local=[], directory=[];
 let offset=0, size=0;
 for(const [name,body] of Object.entries(files)){
   const key=utf8.encode(name), value=utf8.encode(body), crc=crc32(value);
   const h=new Uint8Array(30+key.length), d=new DataView(h.buffer);
   d.setUint32(0,0x04034b50,true);d.setUint16(4,20,true);d.setUint32(14,crc,true);d.setUint32(18,value.length,true);d.setUint32(22,value.length,true);d.setUint16(26,key.length,true);h.set(key,30);
   const c=new Uint8Array(46+key.length), v=new DataView(c.buffer);
   v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint32(16,crc,true);v.setUint32(20,value.length,true);v.setUint32(24,value.length,true);v.setUint16(28,key.length,true);v.setUint32(42,offset,true);c.set(key,46);
   entries.push(name);local.push(h,value);directory.push(c);offset+=h.length+value.length;size+=c.length;
 }
 const end=new Uint8Array(22), e=new DataView(end.buffer);
 e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);e.setUint32(12,size,true);e.setUint32(16,offset,true);
 return new Blob([...local,...directory,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
const sheetNamespace='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relNamespace='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const packageNamespace='http://schemas.openxmlformats.org/package/2006/relationships';
function workbook(sheets,{localize=false}={}){
 if(localize&&window.imyTranslate){const t=window.imyTranslate;sheets=Object.fromEntries(Object.entries(sheets).map(([name,rows])=>[t(name).slice(0,31),rows.map((row,i)=>row.map((cell,j)=>i===0||j===0&&['Report','Report details'].includes(name)?t(cell):cell))]));}
 const files={}, names=Object.keys(sheets);
 files['[Content_Types].xml']='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+names.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>';
 files['_rels/.rels']='<Relationships xmlns="'+packageNamespace+'"><Relationship Id="rId1" Type="'+relNamespace+'/officeDocument" Target="xl/workbook.xml"/></Relationships>';
 files['xl/workbook.xml']='<workbook xmlns="'+sheetNamespace+'" xmlns:r="'+relNamespace+'"><sheets>'+names.map((n,i)=>'<sheet name="'+xmlText(n)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>';
 files['xl/_rels/workbook.xml.rels']='<Relationships xmlns="'+packageNamespace+'">'+names.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+relNamespace+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'</Relationships>';
 names.forEach((name,i)=>{
   files['xl/worksheets/sheet'+(i+1)+'.xml']='<worksheet xmlns="'+sheetNamespace+'"><sheetData>'+sheets[name].map(row=>'<row>'+row.map(cell=>typeof cell==='number'?'<c><v>'+cell+'</v></c>':'<c t="inlineStr"><is><t xml:space="preserve">'+xmlText(cell)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>';
 });
 return makeZip(files);
}
async function readWorkbook(file){
 if(file.size>5000000)throw Error('Choose an Excel workbook under 5 MB.');
 const bytes=new Uint8Array(await file.arrayBuffer()), view=new DataView(bytes.buffer);
 let end=bytes.length-22;
 while(end>=Math.max(0,bytes.length-65557)&&view.getUint32(end,true)!==0x06054b50)end--;
 if(end<Math.max(0,bytes.length-65557))throw Error('Choose an .xlsx workbook.');
 const entries=new Map();
 let position=view.getUint32(end+16,true);
 for(let i=0;i<view.getUint16(end+10,true);i++){
   if(view.getUint32(position,true)!==0x02014b50)throw Error('Invalid workbook archive.');
   const length=view.getUint16(position+28,true);
   const name=decode.decode(bytes.subarray(position+46,position+46+length));
   entries.set(name,{method:view.getUint16(position+10,true),size:view.getUint32(position+20,true),offset:view.getUint32(position+42,true),expanded:view.getUint32(position+24,true)});
   position+=46+length+view.getUint16(position+30,true)+view.getUint16(position+32,true);
 }
 async function xml(path){
   const entry=entries.get(path);
   if(!entry)return null;
   if(entry.expanded>12000000)throw Error('Workbook sheet is too large.');
   const start=entry.offset+30+view.getUint16(entry.offset+26,true)+view.getUint16(entry.offset+28,true);
   let content=bytes.slice(start,start+entry.size);
   if(entry.method===8){const reader=new Blob([content]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),chunks=[];let size=0;while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>12000000){await reader.cancel();throw Error('Workbook sheet is too large.')}chunks.push(value)}content=new Uint8Array(size);let offset=0;for(const chunk of chunks){content.set(chunk,offset);offset+=chunk.length}}else if(entry.method!==0)throw Error('Unsupported workbook compression.');
   const source=decode.decode(content);if(/<!DOCTYPE|<!ENTITY/i.test(source))throw Error('Workbook XML entities are not allowed.');const doc=new DOMParser().parseFromString(source,'application/xml');
   if(doc.querySelector('parsererror'))throw Error('Invalid workbook XML.');
   return doc;
 }
 const meta=await xml('xl/workbook.xml'), rels=await xml('xl/_rels/workbook.xml.rels');
 const id=meta?.getElementsByTagNameNS('*','sheet')[0]?.getAttributeNS(relNamespace,'id');
 const target=[...(rels?.getElementsByTagNameNS('*','Relationship')||[])].find(r=>r.getAttribute('Id')===id)?.getAttribute('Target');
 const sheet=target&&await xml(new URL(target,'https://workbook.local/xl/workbook.xml').pathname.slice(1));
 if(!sheet)throw Error('No worksheet found.');
 const shared=await xml('xl/sharedStrings.xml');
 const strings=[...(shared?.getElementsByTagNameNS('*','si')||[])].map(n=>[...n.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join(''));
 return [...sheet.getElementsByTagNameNS('*','row')].map(row=>{
   const cells=[];
   for(const cell of row.getElementsByTagNameNS('*','c')){
     const reference=cell.getAttribute('r')?.match(/^[A-Z]+/)?.[0];
     const index=reference?[...reference].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1:cells.length;
     if(index<0||index>1000)throw Error('Workbook has too many columns.');
     const value=cell.getElementsByTagNameNS('*','v')[0]?.textContent;
     const type=cell.getAttribute('t');
     cells[index]=type==='s'?strings[Number(value)]:type==='inlineStr'?[...cell.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join(''):value||'';
   }
   return cells;
 });
}
