import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
export function hash(password){const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(password,salt,64).toString('hex')}
export function verify(password,stored){if(typeof password!=='string'||password.length>128||typeof stored!=='string'||!/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(stored))return false;const [salt,digest]=stored.split(':');const actual=scryptSync(password,salt,64);const expected=Buffer.from(digest,'hex');return actual.length===expected.length&&timingSafeEqual(actual,expected)}
