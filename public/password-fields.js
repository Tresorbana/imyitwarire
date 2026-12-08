// Enhance existing and dynamically rendered password fields without changing form values.
(()=>{
 const eye='<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>';
 const hiddenEye='<path d="m3 3 18 18M10.6 5.1A12 12 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.1 3.8M6.3 6.3A18 18 0 0 0 2 12s3.5 7 10 7a12 12 0 0 0 5.7-1.5M10 10a3 3 0 0 0 4 4"/>';
 function update(button,visible){const label=visible?'Hide password':'Show password';button.setAttribute('aria-label',label);button.setAttribute('title',label);button.setAttribute('aria-pressed',String(visible));button.innerHTML=`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${visible?hiddenEye:eye}</svg>`;}
 function enhance(root){
  const inputs=[...(root.matches?.('input[type="password"]')?[root]:[]),...(root.querySelectorAll?.('input[type="password"]')||[])];
  for(const input of inputs){if(input.closest('.password-field'))continue;const wrapper=document.createElement('span');wrapper.className='password-field';input.before(wrapper);wrapper.append(input);input.classList.add('password-input');const button=document.createElement('button');button.type='button';button.className='password-toggle';update(button,false);wrapper.append(button);}
 }
 document.addEventListener('click',event=>{const button=event.target.closest('.password-toggle');if(!button)return;event.preventDefault();const input=button.parentElement.querySelector('input');const visible=input.type==='password';input.type=visible?'text':'password';update(button,visible);});
 enhance(document.body);
 new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node.nodeType===Node.ELEMENT_NODE)enhance(node)}).observe(document.body,{childList:true,subtree:true});
})();
