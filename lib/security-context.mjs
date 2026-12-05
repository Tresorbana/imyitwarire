import {AsyncLocalStorage} from 'node:async_hooks';
export const requestContext=new AsyncLocalStorage();
export function recordActor(user){const context=requestContext.getStore();if(context&&user){context.actorId=user.id;context.actorRole=user.role}}
export function recordFailure(error){const context=requestContext.getStore();if(context)context.errorKind=error?.name||'Error'}
