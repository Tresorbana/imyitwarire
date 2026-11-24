import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
export function hash(password){const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(password,salt,64).toString('hex')}
export function verify(password,stored){const [salt,digest]=stored.split(':');const actual=scryptSync(password,salt,64);const expected=Buffer.from(digest,'hex');return actual.length===expected.length&&timingSafeEqual(actual,expected)}
