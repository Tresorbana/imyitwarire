export function photoUrl(value='') {
 if(typeof value!=='string'||value.length>1000)throw Error('Invalid student photo URL.');
 if(!value.trim())return '';
 let url;try{url=new URL(value.trim())}catch{throw Error('Use a Cloudinary image URL.');}
 if(url.protocol!=='https:'||url.hostname!=='res.cloudinary.com'||!/^\/[^/]+\/image\/upload\//.test(url.pathname)||url.username||url.password||url.port)throw Error('Use an HTTPS Cloudinary image upload URL.');
 return url.href;
}
export function studentDetails(raw) {
 const attendance=raw.attendance||'At school';
 if(!['At school','Absent','Left school'].includes(attendance))throw Error('Choose a valid school attendance status.');
 const supportNote=raw.supportNote||'';
 if(typeof supportNote!=='string'||supportNote.length>1000)throw Error('Support notes must be at most 1,000 characters.');
 return {photoUrl:photoUrl(raw.photoUrl||''),attendance,supportNote:supportNote.trim()};
}
