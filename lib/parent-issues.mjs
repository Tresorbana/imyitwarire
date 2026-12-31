export function issueFields(f,data){
 const student=data.students.find(s=>s.code===f.code);if(!student)throw Error('Choose a registered student.');
 const incidentId=f.incidentId||null;
 if(incidentId&&!data.incidents.some(c=>c.id===incidentId&&c.members.includes(student.code)))throw Error('Choose an incident involving this student.');
 if(!['Comment requested','Announcement'].includes(f.kind))throw Error('Choose a parent follow-up type.');
 for(const [key,max] of [['title',160],['message',2000],['recipientName',120]])if(typeof f[key]!=='string'||!f[key].trim()||f[key].length>max)throw Error('Enter the title, school message and parent name within the displayed limits.');
 const hours=Number(f.hours);if(!Number.isInteger(hours)||hours<1||hours>168)throw Error('Temporary access must expire in 1 to 168 hours.');
 const phone=String(f.phone||student.phone||'').trim();if(phone&&!/^\+?\d{8,15}$/.test(phone))throw Error('Enter a valid parent phone number.');
 if(f.delivery==='WhatsApp'&&!/^\+[1-9]\d{7,14}$/.test(phone))throw Error('For WhatsApp, enter the parent phone in international format, for example +250780000001.');
 if(!['manual','WhatsApp'].includes(f.delivery)||f.delivery==='WhatsApp'&&!phone)throw Error('Choose credential delivery and add a phone number for WhatsApp.');
 return {code:student.code,incidentId,kind:f.kind,title:f.title.trim(),message:f.message.trim(),recipientName:f.recipientName.trim(),phone,hours,delivery:f.delivery};
}
export function parentAccessActive(access,now=new Date()){
 return !!access&&access.issueStatus==='open'&&!access.revokedAt&&Number.isFinite(Date.parse(access.expiresAt))&&new Date(access.expiresAt)>now;
}
export function scopedParentComment(input,access,now=new Date()){
 if(!parentAccessActive(access,now))throw Error('This parent invitation has expired or was resolved.');
 if(input.issueId&&input.issueId!==access.issueId||input.code&&input.code!==access.code)throw Error('This login is limited to the invited issue.');
 if(typeof input.body!=='string'||!input.body.trim()||input.body.length>1500)throw Error('Enter a comment of up to 1,500 characters.');
 return {body:input.body.trim(),issueId:access.issueId,code:access.code};
}
export function credentialMessage({school,student,login,password,expiresAt,url}){
 return `${school}: you are invited to a school follow-up for ${student}. Open ${url}. Login: ${login} Password: ${password} Access ends ${new Date(expiresAt).toLocaleString('en-GB',{timeZone:'Africa/Kigali'})} Kigali time, or when the issue is resolved. Keep these credentials private.`;
}
