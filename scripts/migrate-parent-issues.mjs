import {db} from '../lib/db.mjs';
import {initializeParentIssues} from '../lib/parent-issues-db.mjs';
await initializeParentIssues(db());
console.log('Issue-linked parent access ready. Existing family accounts and comments preserved.');
