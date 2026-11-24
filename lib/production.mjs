// Only remove the exact original sample roster when it has no recorded history.
// Any changed student, extra class or archived term makes automatic removal stop.
export function removePristineSamples(data,hasPortalHistory=false){
 const expected=[['RCA-26031','Uwase Ariane','S1A','+250780000001'],['RCA-26042','Mugisha Kevin','S1B','+250780000002'],['RCA-26057','Ishimwe Diane','S2A','+250780000003']];
 const present=data.students.some(s=>expected.some(([code])=>s.code===code));
 if(!present)return {data,removed:false};
 if(hasPortalHistory||data.terms.length!==1||data.terms[0].roster||data.incidents.length||data.moves.length||data.notices.length||data.students.length!==expected.length||!expected.every(([code,name,className,phone])=>data.students.some(s=>s.code===code&&s.name===name&&s.className===className&&s.phone===phone))||data.classes.length!==3||!['S1A','S1B','S2A'].every(name=>data.classes.some(c=>c.name===name&&!c.patron)))throw Error('Sample records have been changed or have history. Automatic removal stopped to preserve school records.');
 const next=structuredClone(data);next.students=[];next.classes=[];next.terms[0].bases={};
 if(next.school.name==='Rwanda Community Academy')next.school={name:'',location:'',phone:'',email:'',motto:''};
 const defaults={'Late arrival':4,'Missed sports':10,'Uniform violation':2};next.offenses=next.offenses.filter(o=>!(defaults[o.name]===o.points&&!o.punishment&&!o.description));
 return {data:next,removed:true};
}
