import {db} from '../lib/db.mjs';
import {initializeWorkflows} from '../lib/school-workflows-db.mjs';
await initializeWorkflows(db());
console.log('Teacher assignments and student money register ready. Existing records preserved.');
