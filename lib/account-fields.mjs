import {teachingAssignments} from './academics.mjs';
import {accountRoles} from './access.mjs';
export function accountFields(f,data){
 if(!accountRoles.includes(f.role))throw Error('Choose a valid account role.');
 const deductionLimit=f.deductionLimit===''||f.deductionLimit==null?null:Number(f.deductionLimit);
 if(deductionLimit!==null&&(!Number.isFinite(deductionLimit)||deductionLimit<=0||deductionLimit>10000))throw Error('Mark limit must be positive, or blank for no additional limit.');
 const studentCodes=f.role==='Parent'?[...new Set(Array.isArray(f.studentCodes)?f.studentCodes:[])]:[];
 if(studentCodes.some(code=>!data.students.some(s=>s.code===code)))throw Error('Select registered students for the parent account.');
 return {deductionLimit,studentCodes,assignments:f.role==='Teacher'?teachingAssignments(f.assignments,data):[]};
}
