import {db} from '../lib/db.mjs';
import {initializeSecurity} from '../lib/security-db.mjs';
await initializeSecurity(db());console.log('Security monitoring schema and supervisor role ready.');
