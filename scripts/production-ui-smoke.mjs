import assert from 'node:assert/strict';
import {seed} from '../tests/fixtures/school.mjs';
const targets=await(await fetch('http://localhost:9225/json/list')).json();
const ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl),pending=new Map(),errors=[];let seq=0;
await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text)};
const cdp=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
async function evaluate(expression){const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value}
async function until(expression){for(let i=0;i<160;i++){if(await evaluate(expression))return;await new Promise(r=>setTimeout(r,200))}throw Error('Timed out: '+expression)}
try{
 await cdp('Runtime.enable');await cdp('Page.enable');
 await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`try{localStorage.removeItem('imy-language')}catch{}const realFetch=window.fetch;window.fetch=(url,options)=>String(url)==='/api/auth'?Promise.resolve(new Response(JSON.stringify({user:null}),{headers:{'Content-Type':'application/json'}})):realFetch(url,options);`});
 await cdp('Page.navigate',{url:'http://127.0.0.1:3010'});
 await until("!!document.querySelector('#authForm') && !!window.imyLanguage");
 await until("window.imyTranslate('Students')==='Students'");
 assert.equal(await evaluate("document.body.innerText.includes('Mock credentials')"),false);
 await evaluate("document.querySelector('.language-picker select').value='fr';document.querySelector('.language-picker select').dispatchEvent(new Event('change',{bubbles:true}))");
 await until("document.querySelector('#authForm button').textContent==='Se connecter'");
 assert.equal(await evaluate("document.documentElement.lang"),'fr');
 await evaluate("document.querySelector('.language-picker select').value='rw';document.querySelector('.language-picker select').dispatchEvent(new Event('change',{bubbles:true}))");
 await until("document.querySelector('#authForm button').textContent==='Injira'");
 // Mock records in memory only: browser checks never write to the database.
 await evaluate(`identity={id:'qa',name:'QA User',email:'qa@school.rw',role:'Dean of studies'};portalData={active:'term1',terms:[{id:'term1',name:'Term 1',year:'2026',maximum:40,archived:false}],school:${JSON.stringify(seed.school)},students:${JSON.stringify(seed.students)},classes:${JSON.stringify(seed.classes)},marks:[],reports:[],comments:[],moves:[],offenses:[]};accountScreen.hidden=true;appShell.hidden=false;renderPortal();`);
 await evaluate("document.querySelector('[data-bulk=open]').click()");
 await until("!!document.querySelector('#marksGridSetup')");
 await evaluate("document.querySelector('#marksGridSetup [name=subject]').value='Physics';document.querySelector('#marksGridSetup [name=assessment]').value='Final';document.querySelector('#marksGridSetup [name=maximum]').value=60;document.querySelector('#marksGridSetup').requestSubmit()");
 await until("!!document.querySelector('#marksGridEntry')");
 assert.equal(await evaluate("document.querySelector('#marksGridEntry input[type=number]').max"),'60');
 await evaluate("window.qaWrites=[];api=async(url,options={})=>{const body=JSON.parse(options.body||'{}');qaWrites.push({url,body});if(body.action==='academicPreview')return {rows:body.rows,count:body.rows.length};return {ok:true}};document.querySelector('#marksGridEntry input[type=number]').value=0;document.querySelector('#marksGridEntry').requestSubmit()");
 await until("!!document.querySelector('#marksGridCommit')");
 assert.equal(await evaluate("qaWrites[0].body.rows[0].score"),'0');
 assert.equal(await evaluate("qaWrites[0].body.rows[0].maximum"),'60');
 await evaluate("modal.close();document.querySelector('[data-auth=profile]').click()");
 await until("!!document.querySelector('#selfProfile [name=currentPassword]')");
 assert.equal(await evaluate("document.querySelector('#selfProfile [name=email]').value"),'qa@school.rw');
 // Implicit option values must stay stable when labels are translated.
 await evaluate("modal.close();const x=document.createElement('select');x.id='implicitOption';x.innerHTML='<option>Students</option>';document.body.append(x)");
 await until("document.querySelector('#implicitOption option').textContent==='Abanyeshuri'");
 assert.equal(await evaluate("document.querySelector('#implicitOption').value"),'Students');
 await evaluate("document.querySelector('.language-picker select').value='en';document.querySelector('.language-picker select').dispatchEvent(new Event('change',{bubbles:true}))");
 await until("document.querySelector('#implicitOption option').textContent==='Students'");
 await evaluate(`data=${JSON.stringify(seed)};identity.role='Headmaster';for(const screen of ['overview','students','cases','classes','codebook','notifications','inbox','reports','staff','settings']){page=screen;render()}data.school={name:'',location:'',phone:'',email:'',motto:''};schoolForm()`);
 assert.ok(await evaluate("!!document.querySelector('#schoolForm [name=termName]') && !!document.querySelector('#schoolForm [name=max]')"));
 await evaluate("modal.close();data.school.name='Real school';identity.role='Dean of studies';renderPortal()");
 await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
 assert.deepEqual(errors,[]);console.log('Browser checks passed: login EN/FR/RW, DOS class sheet, editable profile, option values, mobile width; no runtime exceptions.');
}catch(e){console.log(await evaluate("({modal:document.querySelector('#modal')?.innerHTML,loaded:typeof marksGridSetup})"));console.log(errors);throw e}finally{ws.close()}
