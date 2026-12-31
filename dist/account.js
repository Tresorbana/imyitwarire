const iconPaths={
brand:'<path d="M12 22s7-3 7-9V5l-7-3-7 3v8c0 6 7 9 7 9Z"/><path d="m9 12 2 2 4-4"/>',
overview:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
students:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m1-15a3 3 0 0 1 0 6m5 9v-2a4 4 0 0 0-3-4"/>',
cases:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M9 10h6m-6 4h6m-6 4h4"/>',
notifications:'<path d="M21 11a7 7 0 0 1-7 7H9l-5 3v-6a7 7 0 0 1-1-4V9a7 7 0 0 1 7-7h4a7 7 0 0 1 7 7Z"/><path d="M8 9h8m-8 4h5"/>',
reports:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
scan:'<path d="M3 8V4a1 1 0 0 1 1-1h4m8 0h4a1 1 0 0 1 1 1v4m0 8v4a1 1 0 0 1-1 1h-4m-8 0H4a1 1 0 0 1-1-1v-4M3 12h18"/>',
plus:'<path d="M12 5v14M5 12h14"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',
account:'<circle cx="12" cy="8" r="3"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
camera:'<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="3"/>'
};
const icon=name=>`<svg class="ui-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name]}</svg>`;
const accountScreen=document.querySelector('#accountScreen');
const appShell=document.querySelector('.shell');
const accountKey='imyitwarire-demo-accounts';
const sessionKey='imyitwarire-demo-session';
const demoIdentity={name:'Head of discipline',email:'',role:'Head of discipline'};
const mockUsers=[
 ['headmaster','Headmaster'],['discipline','Head of discipline'],['patron','Patron'],['matron','Matron']
].map(([name,role])=>({name:role,email:name+'@demo.school',role}));
const mockPassword='Imyitwarire26!';
let accountMode='login', identity;
const accounts=()=>JSON.parse(localStorage.getItem(accountKey)||'[]');
async function passwordHash(password,salt){
 const encoder=new TextEncoder();
 const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:encoder.encode(salt),iterations:600000,hash:'SHA-256'},key,256);
 return [...new Uint8Array(bits)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
}
function auth(mode){
 accountMode=mode;
 const signup=mode==='signup';
 appShell.hidden=true;
 accountScreen.hidden=false;
 accountScreen.innerHTML=`<section class="auth-cover"><div class="auth-brand">${icon('brand')} Imyitwarire</div><div><p>DISCIPLINE OFFICE</p><h1>Every student.<br>Every record.</h1><p>Find student records, track conduct scores and prepare bulletin exports.</p></div><div class="auth-illustration"><span>${icon('scan')}</span><span>${icon('cases')}</span><span>${icon('reports')}</span></div></section><section class="auth-content"><h2>${signup?'Create your account':'Sign in'}</h2><p class="muted">Use sample data and a test password for this browser-only demo.</p><form id="authForm">${signup?'<label>Full name<input name="name" required maxlength="80" autocomplete="name"></label>':''}<label>Email address<input name="email" type="email" required autocomplete="username" maxlength="160"></label><label>Password<input name="password" type="password" required minlength="8" maxlength="128" autocomplete="${signup?'new-password':'current-password'}"></label><p id="authError" role="status"></p><button class="primary">${signup?'Create demo account':'Sign in'}</button></form><div class="demo-roles"><strong>Try a staff role</strong><div>${mockUsers.map((user,i)=>`<button type="button" data-mock="${i}">${esc(user.role)}</button>`).join('')}</div><small>Mock password for every role <code>${mockPassword}</code></small></div><button class="secondary-auth" data-auth="${signup?'login':'signup'}">${signup?'Already have an account? Sign in':'New here? Create an account'}</button></section>`;
}
function enter(user){
 identity=user;
 sessionStorage.setItem(sessionKey,user.email||'demo');
 accountScreen.hidden=true;
 appShell.hidden=false;
 page='overview';
 render();
}
function startAccount(){
 const active=sessionStorage.getItem(sessionKey);
 const user=active==='demo'?demoIdentity:[...mockUsers,...accounts()].find(entry=>entry.email===active);
 if(user)enter(user);else auth('login');
}
document.addEventListener('click',event=>{
 const roleButton=event.target.closest('[data-mock]');
 if(roleButton){enter(mockUsers[Number(roleButton.dataset.mock)]);return}
 const action=event.target.closest('[data-auth]')?.dataset.auth;
 if(action==='demo')enter(demoIdentity);
 if(action==='login'||action==='signup')auth(action);
 if(action==='signout'){
   sessionStorage.removeItem(sessionKey);
   modal.close();
   auth('login');
 }
 if(action==='profile')show(`<h2>My account</h2><p><strong>${esc(identity.name)}</strong></p><p class="muted">${identity.email?esc(identity.email):'Demo session'}</p><p>${esc(identity.role||'Patron')}</p><button class="primary" data-auth="signout">Sign out</button>`);
});
document.addEventListener('submit',async event=>{
 const form=event.target;
 if(form.id!=='authForm')return;
 event.preventDefault();
 const signup=accountMode==='signup', data=new FormData(form);
 const email=data.get('email').trim().toLowerCase(), password=data.get('password');
 const error=form.querySelector('#authError'), submit=form.querySelector('button');
 const mock=mockUsers.find(user=>user.email===email);
 const account=accounts().find(user=>user.email===email);
 submit.disabled=true;
 try{
   if(signup){
     const name=data.get('name').trim();
     if(!name){error.textContent='Enter your full name.';return}
     if(account||mock){error.textContent='An account with this email already exists in this browser.';return}
     const salt=crypto.randomUUID(), hash=await passwordHash(password,salt);
     const current=accounts();
     if(current.some(user=>user.email===email)){error.textContent='An account with this email already exists in this browser.';return}
     const user={name,email,salt,hash,role:'Patron'};
     localStorage.setItem(accountKey,JSON.stringify([...current,user]));
     if(form.isConnected)enter(user);
   }else if(mock&&password===mockPassword){
     enter(mock);
   }else if(account&&await passwordHash(password,account.salt)===account.hash){
     if(form.isConnected)enter(account);
   }else error.textContent='Check your email and password, or create a demo account in this browser.';
 }catch{error.textContent='The account could not be opened. Try again or explore the demo.'}
 finally{submit.disabled=false}
});
