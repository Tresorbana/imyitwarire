import {isDiscipline,requireRole} from './access.mjs';
const manager=u=>['Headmaster','Head of discipline'].includes(u?.role);
const note=(v,optional=false)=>{if(optional&&v==null)v='';if(typeof v!=='string'||(!optional&&!v.trim())||v.length>1000)throw Error(optional?'The reason must be text of up to 1,000 characters.':'Enter a note of up to 1,000 characters.');return v.trim()};
function amount(v){if((typeof v!=='string'&&typeof v!=='number')||String(v).trim()===''||!Number.isSafeInteger(Number(v))||Number(v)<=0||Number(v)>1000000000)throw Error('Enter a positive whole amount in RWF (up to 1,000,000,000).');return Number(v)}
export function walletBalance(wallet){return wallet.entries.reduce((n,e)=>n+e.delta,0)}
export function createWallet(f,u,student,custodian,id,entryId,now=new Date()){
 requireRole(isDiscipline(u));requireRole(custodian&&isDiscipline(custodian)&&custodian.active!==false&&(custodian.id===u.id||manager(u)));
 if(!student)throw Error('Choose a registered student.');
 const wallet={id,code:student.code,custodianId:custodian.id,custodianName:custodian.name,currency:'RWF',entries:[],history:[],createdAt:now.toISOString()};
 return changeWallet(wallet,{action:'deposit',amount:f.amount,note:f.note,requestId:f.requestId},u,entryId,now);
}
export function changeWallet(old,f,u,id,now=new Date()){
 requireRole(isDiscipline(u));requireRole(old.custodianId===u.id||manager(u));
 if(typeof f.requestId!=='string'||!/^[a-zA-Z0-9-]{8,80}$/.test(f.requestId))throw Error('Missing transaction reference. Reopen the form.');
 if(old.entries.some(e=>e.requestId===f.requestId)||old.history.some(e=>e.requestId===f.requestId))return structuredClone(old);
 const wallet=structuredClone(old),at=now.toISOString(),meta={by:u.name,actorId:u.id,at,requestId:f.requestId};
 if(f.action==='edit')wallet.history.push({...meta,note:note(f.note),action:'account note'});
 else if(['deposit','withdraw'].includes(f.action)){
  const value=amount(f.amount);wallet.entries.push({...meta,id,type:f.action,delta:f.action==='deposit'?value:-value,note:note(f.note,f.action==='withdraw')});
 }else if(f.action==='correct'){
  const original=wallet.entries.find(e=>e.id===f.entryId&&['deposit','withdraw'].includes(e.type));
  if(!original||wallet.entries.some(e=>e.reverses===original.id))throw Error('Only an uncorrected deposit or withdrawal can be corrected.');
  const value=amount(f.amount),reason=note(f.note);
  wallet.entries.push({...meta,id:id+':reversal',type:'reversal',delta:-original.delta,note:reason,reverses:original.id});
  wallet.entries.push({...meta,id,type:original.type,delta:original.type==='deposit'?value:-value,note:reason,replaces:original.id});
 }else throw Error('Unknown money operation.');
 if(!Number.isSafeInteger(walletBalance(wallet))||walletBalance(wallet)<0)throw Error('This transaction exceeds the student balance. No changes saved.');
 return wallet;
}
