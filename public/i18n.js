// Shared localization boundary for the legacy DOM views, including dialogs.
// Original text stays in WeakMaps so switching languages never translates a
// translation or changes the value submitted by a select element.
(() => {
 const supported=['en','fr','rw'];
 let language='en',catalog={};
 try{language=localStorage.getItem('imy-language')||'en'}catch{}
 if(!supported.includes(language))language='en';
 const textSources=new WeakMap(),attributeSources=new WeakMap();
 const attributes=['placeholder','aria-label','title'];
 const translate=value=>{
  const key=value.trim(),entry=catalog[key];
  if(language==='en')return value;
  if(entry)return value.replace(key,entry[language]||key);
  // Numeric interpolation keeps names and school-authored content intact.
  for(const [pattern,translations] of Object.entries(catalog)){
   if(!pattern.includes('{n}'))continue;
   const expression=pattern.split('{n}').map(part=>part.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('([0-9]+(?:\\.[0-9]+)?)');
   const match=key.match(new RegExp('^'+expression+'$'));
   if(match){let i=1;return value.replace(key,(translations[language]||pattern).replaceAll('{n}',()=>match[i++]))}
  }
  if(value.includes(' · '))return value.split(' · ').map(translate).join(' · ');
  return value;
 };
 window.imyTranslate=value=>translate(String(value));
 window.imyLanguage=()=>language;
 function process(root){
  if(root.nodeType===Node.TEXT_NODE){
   if(root.parentElement?.closest('script,style,textarea,[data-no-translate]'))return;
   const stored=textSources.get(root);
   const source=stored&&root.nodeValue===stored.rendered?stored.source:root.nodeValue;
   if(!source?.trim())return;
   const rendered=translate(source);
   if(root.parentElement?.tagName==='OPTION'&&!root.parentElement.hasAttribute('value'))root.parentElement.value=source;
   textSources.set(root,{source,rendered});if(root.nodeValue!==rendered)root.nodeValue=rendered;
   return;
  }
  if(root.nodeType!==Node.ELEMENT_NODE&&root.nodeType!==Node.DOCUMENT_NODE)return;
  if(root.nodeType===Node.ELEMENT_NODE){
   if(root.matches('script,style,textarea,[data-no-translate]'))return;
   const sources=attributeSources.get(root)||{};
   for(const attr of attributes){if(!root.hasAttribute(attr))continue;const current=root.getAttribute(attr),stored=sources[attr];const source=stored&&stored.rendered===current?stored.source:current;const rendered=translate(source);sources[attr]={source,rendered};if(current!==rendered)root.setAttribute(attr,rendered)}
   attributeSources.set(root,sources);
  }
  for(const child of root.childNodes)process(child);
 }
 const control=document.createElement('label');control.className='language-picker';control.dataset.noTranslate='';
 control.innerHTML='<span>Language / Langue / Ururimi</span><select aria-label="Language / Langue / Ururimi"><option value="en">English</option><option value="fr">Français</option><option value="rw">Ikinyarwanda</option></select>';
 const select=control.querySelector('select');select.value=language;
 function apply(){document.documentElement.lang=language;process(document.body);window.dispatchEvent(new CustomEvent('imy-language',{detail:language}))}
 select.addEventListener('change',()=>{language=select.value;try{localStorage.setItem('imy-language',language)}catch{}apply()});
 document.body.append(control);
 function placeControl(){const authSlot=document.querySelector('#accountScreen:not([hidden]) .auth-language-slot');const shellAside=document.querySelector('.shell:not([hidden])>aside');const schoolStrip=document.querySelector('.shell:not([hidden]) #main .school-strip');const target=authSlot||shellAside||schoolStrip||document.body;if(target===shellAside){const actions=shellAside.querySelector('.sidebar-actions');if(control.parentElement!==shellAside||control.nextElementSibling!==actions)shellAside.insertBefore(control,actions||null)}else if(control.parentElement!==target)target.append(control)}
 const observer=new MutationObserver(records=>{for(const record of records){if(record.type==='childList'){for(const node of record.addedNodes)process(node)}else process(record.target)}placeControl()});
 observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attributes});
 fetch('/translations.json').then(r=>{if(!r.ok)throw Error('Language catalog unavailable');return r.json()}).then(data=>{catalog=data;apply()}).catch(()=>{document.documentElement.lang='en';select.value='en';language='en'});
})();
