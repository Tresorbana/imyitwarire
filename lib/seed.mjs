// Production setup has no students, classes, offenses or invented school identity.
export function initialSchool(env){
 const maximum=Number(env.TERM_MAXIMUM||100);if(!Number.isFinite(maximum)||maximum<=0||maximum>10000)throw Error('TERM_MAXIMUM must be between 0 and 10000.');
 return {active:'term1',school:{name:env.SCHOOL_NAME?.trim()||'',location:env.SCHOOL_LOCATION||'',phone:env.SCHOOL_PHONE||'',email:env.SCHOOL_EMAIL||'',motto:env.SCHOOL_MOTTO||''},classes:[],terms:[{id:'term1',name:env.TERM_NAME?.trim()||'Term 1',year:env.ACADEMIC_YEAR?.trim()||new Intl.DateTimeFormat('en',{timeZone:'Africa/Kigali',year:'numeric'}).format(new Date()),max:maximum,bases:{}}],students:[],incidents:[],moves:[],notices:[],offenses:[{name:'Other',points:null}],templates:{SMS:'{student}: {incident}. {score}/{maximum}.',WhatsApp:'{student} ({class}): {incident}. {score}/{maximum}.'}};
}
