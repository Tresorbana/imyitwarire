export function profileFields(input){
 const name=typeof input.name==='string'?input.name.trim():'';
 const email=typeof input.email==='string'?input.email.trim().toLowerCase():'';
 if(!name||name.length>120)throw Error('Enter your full name (up to 120 characters).');
 if(email.length>200||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Enter a valid email address.');
 const password=input.password||'';
 if(typeof password!=='string'||(password&&(password.length<12||password.length>128)))throw Error('New password must contain 12 to 128 characters.');
 if(typeof input.currentPassword!=='string'||!input.currentPassword||input.currentPassword.length>128)throw Error('Enter your current password to save account changes.');
 return {name,email,password,currentPassword:input.currentPassword};
}
