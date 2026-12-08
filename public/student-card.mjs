export function studentCardCode(value){
 if(typeof value!=='string')throw Error('Scan or enter the student code printed on the card.');
 const code=value.trim().toUpperCase();
 if(!code||code.length>40||/[\u0000-\u001f<>"'{}]/.test(code)||/^[A-Z][A-Z0-9+.-]*:/.test(code))throw Error('Use a card containing the student code, not a website link or other content.');
 return code;
}
