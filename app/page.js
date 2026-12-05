import {headers} from 'next/headers';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import SchoolApp from './school-app';
export const dynamic='force-dynamic';
export default async function Page(){
 const nonce=(await headers()).get('x-nonce')||'';
 const html=await readFile(path.join(process.cwd(),'dist/index.html'),'utf8');
 const style=html.match(/<style>([\s\S]*?)<\/style>/)[1];
 const body=html.match(/<body>([\s\S]*?)<script/)[1];
 return <><style dangerouslySetInnerHTML={{__html:style}}/><link rel="stylesheet" href="/theme.css"/><link rel="stylesheet" href="/workspace.css"/><SchoolApp markup={body} nonce={nonce}/></>;
}
