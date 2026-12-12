export const disciplineRoles=['Headmaster','Head of discipline','Patron','Matron'];
export const accountRoles=[...disciplineRoles,'Dean of studies','Teacher','Parent','Nurse','Bursar'];
export const isDiscipline=u=>!!u&&disciplineRoles.includes(u.role);
export const canScan=u=>isDiscipline(u)||u?.role==='Dean of studies';
export const canAcademics=u=>['Headmaster','Dean of studies'].includes(u?.role);
export function requireRole(ok){if(!ok){const e=Error('This account does not have permission for this action.');e.status=403;throw e;}}
