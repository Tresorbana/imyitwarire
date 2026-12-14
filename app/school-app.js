'use client';
import {useEffect,useRef,useState} from 'react';

// The existing school UI owns this DOM subtree. Mount it after hydration, then
// load its dependent scripts in order. React never reconciles mutated markup.
export default function SchoolApp({markup,nonce}){
 const root=useRef(null),[ready,setReady]=useState(false),[error,setError]=useState('');
 useEffect(()=>{
  if(!window.__imyHost){const host=document.createElement('div');host.innerHTML=markup;window.__imyHost=host;}
  root.current.replaceChildren(window.__imyHost);
  if(!window.__imyBoot)window.__imyBoot=(async()=>{
   for(const src of ['/i18n.js','/workbook.js','/password-fields.js','/account.js','/portals.js','/portal-workspace.js','/student-care.js','/academic-tools.js','/student-money.js','/parent-issues.js','/supervisor.js','/bursar.js','/student-transport.js','/school.js','/student-camera.js','/term-reports.js','/marks-grid.js'])await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=src;script.nonce=nonce;script.onload=resolve;script.onerror=()=>reject(Error('Unable to load the school workspace. Refresh to retry.'));document.body.append(script)});
   await window.__imyReady;
  })();
  let mounted=true;
  window.__imyBoot.then(()=>{if(mounted)setReady(true)},e=>{if(mounted)setError(e.message)});
  return ()=>{mounted=false};
 },[markup,nonce]);
 return <>{(!ready||error)&&<main className={'app-startup'+(error?' has-error':'')}>
  <header className="startup-header"><a className="startup-brand" href="/" aria-label="Imyitwarire home"><img className="brand-image startup-mark" src="/imyitwarire-logo.png" alt=""/><span>Imyitwarire</span></a></header>
  <section className="startup-content" aria-labelledby="startup-title"><div className="startup-loading" role={error?'alert':'status'} aria-live="polite"><span className="startup-spinner" aria-hidden="true"/><div className="startup-loading-copy"><h1 id="startup-title">{error?'Unable to open the workspace':'Opening your discipline office…'}</h1><p>{error?error:'Loading your school records and tools.'}</p>{error&&<button className="startup-retry" onClick={()=>window.location.reload()}>Refresh page</button>}</div></div></section>
 </main>}<div ref={root}/></>;
}
