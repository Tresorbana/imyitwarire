export function photoUrl(value='') {
 if(typeof value!=='string'||value.length>1000)throw Error('Invalid student photo URL.');
 if(!value.trim())return '';
 const local=value.trim().match(/^\/api\/student-photo\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:jpg|png|webp))$/i);
 if(local)return '/api/student-photo/'+local[1].toLowerCase();
 throw Error('Upload the photo to this server before saving it to a student profile.');
}
export function studentDetails(raw) {
 const attendance=raw.attendance||'At school';
 if(!['At school','Absent','Left school'].includes(attendance))throw Error('Choose a valid school attendance status.');
 const supportNote=raw.supportNote||'';
 if(typeof supportNote!=='string'||supportNote.length>1000)throw Error('Support notes must be at most 1,000 characters.');
 return {photoUrl:photoUrl(raw.photoUrl||''),attendance,supportNote:supportNote.trim()};
}
