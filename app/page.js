import {headers} from 'next/headers';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import SchoolApp from './school-app';
export const dynamic='force-dynamic';
export default async function Page(){
 const nonce=(await headers()).get('x-nonce')||'';
 const publicDir=path.join(process.cwd(),'public');
 const html=await readFile(path.join(process.cwd(),'dist/index.html'),'utf8');
 const assetFiles=['theme.css','workspace.css','i18n.js','workbook.js','password-fields.js','account.js','portals.js','portal-workspace.js','student-care.js','academic-tools.js','student-money.js','parent-issues.js','supervisor.js','bursar.js','student-transport.js','school.js','student-camera.js','term-reports.js','marks-grid.js','sw.js'];
 const assetContents=await Promise.all(assetFiles.map(file=>readFile(path.join(publicDir,file))));
 const assetVersion=createHash('sha256').update(Buffer.concat(assetContents)).digest('hex').slice(0,12);
 const style=html.match(/<style>([\s\S]*?)<\/style>/)[1];
 const body=html.match(/<body>([\s\S]*?)<script/)[1];
 return <><style dangerouslySetInnerHTML={{__html:style}}/><link rel="stylesheet" href={`/theme.css?v=${assetVersion}`}/><link rel="stylesheet" href={`/workspace.css?v=${assetVersion}`}/><SchoolApp markup={body} nonce={nonce} assetVersion={assetVersion}/></>;
}
