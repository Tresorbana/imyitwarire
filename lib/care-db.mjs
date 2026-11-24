export async function initializeCare(sql){
 await sql`CREATE TABLE IF NOT EXISTS imy_student_care (id TEXT PRIMARY KEY, revision INTEGER NOT NULL DEFAULT 0, data JSONB NOT NULL)`;
 await sql`CREATE INDEX IF NOT EXISTS imy_student_care_student_idx ON imy_student_care ((data->>'code'))`;
}
