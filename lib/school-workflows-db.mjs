export async function initializeWorkflows(sql){
 await sql`CREATE TABLE IF NOT EXISTS imy_teacher_assignments (staff_id TEXT NOT NULL REFERENCES imy_staff(id),class_name TEXT NOT NULL,subject TEXT NOT NULL,PRIMARY KEY(staff_id,class_name,subject))`;
 await sql`CREATE TABLE IF NOT EXISTS imy_student_wallets (id TEXT PRIMARY KEY,student_code TEXT NOT NULL,custodian_id TEXT NOT NULL REFERENCES imy_staff(id),revision INTEGER NOT NULL DEFAULT 0,data JSONB NOT NULL,UNIQUE(student_code,custodian_id))`;
}
