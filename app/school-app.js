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
  <header className="startup-header"><a className="startup-brand" href="/" aria-label="Imyitwarire home"><span className="startup-mark" aria-hidden="true"><img className="brand-image" src="/imyitwarire-logo.png" alt=""/></span><span>Imyitwarire<small>School discipline</small></span></a><span className="startup-edition">SCHOOL WORKSPACE <i aria-hidden="true"/></span></header>
  <section className="startup-content" aria-labelledby="startup-title"><div className="startup-copy"><p className="startup-eyebrow">STUDENT SUPPORT · SCHOOL RECORDS · FAMILY FOLLOW-UP</p><h1 id="startup-title">A clearer picture of every student.</h1><p className="startup-description">One thoughtful workspace for student conduct, academic progress and the conversations that help students move forward.</p><div className="startup-status" role={error?'alert':'status'} aria-live="polite"><span className={error?'startup-status-icon startup-status-error':'startup-spinner'} aria-hidden="true">{error?'!':''}</span><span><strong>{error?'The workspace needs another moment.':'Preparing your school workspace'}</strong><small>{error?'Refresh the page to try again. '+error:'Loading your records and school tools…'}</small></span>{error&&<button className="startup-retry" onClick={()=>window.location.reload()}>Refresh</button>}</div><div className="startup-footnote"><span className="startup-lock" aria-hidden="true">✓</span> Your school records stay protected</div></div>
   <div className="startup-visual" aria-hidden="true"><div className="startup-orbit startup-orbit-one"/><div className="startup-orbit startup-orbit-two"/><div className="startup-preview"><div className="preview-top"><span className="preview-dot"/><span className="preview-label">STUDENT OVERVIEW</span><span className="preview-menu">•••</span></div><div className="preview-student"><span className="preview-avatar">A</span><span><b>Student profile</b><small>Conduct · learning · support</small></span><span className="preview-state">IN GOOD STANDING</span></div><div className="preview-rule"/><div className="preview-metrics"><div><small>CONDUCT</small><b>32 <em>/ 40</em></b><span className="preview-meter"><i/></span></div><div><small>ACADEMIC PROGRESS</small><b>On track</b><span className="preview-subjects"><i/> Mathematics <i/> English</span></div></div><div className="preview-footer"><span className="preview-footer-icon">↗</span><span><b>Family follow-up</b><small>Clear updates. Helpful conversations.</small></span><span className="preview-arrow">→</span></div></div><div className="startup-float startup-float-one"><span>✓</span> Student records</div><div className="startup-float startup-float-two"><span>↗</span> Weekly progress</div></div>
  </section><footer className="startup-footer"><span>IMYITWARIRE</span><span>Conduct with care. Progress with purpose.</span></footer>
 </main>}<div ref={root}/></>;
}
