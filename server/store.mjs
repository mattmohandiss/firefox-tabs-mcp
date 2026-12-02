import {randomUUID} from 'node:crypto';
export const JOB_TTL=180_000;
export const JOB_RETENTION=360_000;
export const MAX_JOBS=50;
export const terminal=new Set(['completed','rejected','failed','expired']);
const copy=value=>structuredClone(value);
function expire(j,now){if(j&&!terminal.has(j.status)&&now-j.createdAt>=JOB_TTL){j.status='expired';delete j.args;}return j;}
export class MemoryJobStore {
 constructor({clock=Date.now}={}){this.clock=clock;this.jobs=new Map();this.seen=new Map();}
 cleanup(){const now=this.clock();for(const [id,j] of this.jobs){if(now-j.createdAt>=JOB_RETENTION)this.jobs.delete(id);else expire(j,now);}for(const [id,t] of this.seen)if(now-t>=JOB_RETENTION)this.seen.delete(id);}
 async create(j){this.cleanup();if(this.jobs.size>=MAX_JOBS)return false;this.jobs.set(j.id,copy(j));return true;}
 async get(id){this.cleanup();return copy(this.jobs.get(id)??null);}
 async poll(device){this.cleanup();this.seen.set(device,this.clock());const j=[...this.jobs.values()].find(x=>x.device===device&&x.status==='pending');if(!j)return null;j.status='delivered';return copy(j);}
 async complete(device,id,status,result){this.cleanup();this.seen.set(device,this.clock());const j=this.jobs.get(id);if(!j||j.device!==device||j.status!=='delivered')return false;j.status=status;j.result=copy(result);delete j.args;return true;}
 async contacts(devices){this.cleanup();return devices.map(id=>this.seen.get(id)??null);}
}
// All keys are under one dedicated Redis namespace. A job has a fixed physical TTL;
// delivery and completion change its status atomically and never extend its lifetime.
const LUA_CREATE=`
local now=tonumber(ARGV[1]); local retention=tonumber(ARGV[2]);
redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',now-retention)
if redis.call('ZCARD',KEYS[1])>=tonumber(ARGV[3]) then return 0 end
if not redis.call('SET',KEYS[2],ARGV[4],'PX',retention,'NX') then return 0 end
redis.call('ZADD',KEYS[1],now,ARGV[5]); redis.call('PEXPIRE',KEYS[1],retention)
return 1`;
const LUA_POLL=`
local now=tonumber(ARGV[1]); local ttl=tonumber(ARGV[2]); local retention=tonumber(ARGV[3]);
redis.call('SET',KEYS[2],ARGV[1],'PX',retention)
redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',now-retention)
for _,id in ipairs(redis.call('ZRANGE',KEYS[1],0,-1)) do
 local key=ARGV[4]..id; local raw=redis.call('GET',key)
 if raw then
  local job=cjson.decode(raw)
  if job.device==ARGV[5] and job.status=='pending' and now-job.createdAt<ttl then
   job.status='delivered'; local encoded=cjson.encode(job)
   redis.call('SET',key,encoded,'KEEPTTL'); return encoded
  end
 end
end
return false`;
const LUA_COMPLETE=`
local now=tonumber(ARGV[1]); local ttl=tonumber(ARGV[2]); local retention=tonumber(ARGV[3]);
redis.call('SET',KEYS[2],ARGV[1],'PX',retention)
local raw=redis.call('GET',KEYS[1]); if not raw then return 0 end
local job=cjson.decode(raw)
if job.device~=ARGV[4] or job.status~='delivered' or now-job.createdAt>=ttl then return 0 end
job.status=ARGV[5]; job.result_json=ARGV[6]; job.args=nil
redis.call('SET',KEYS[1],cjson.encode(job),'KEEPTTL'); return 1`;
export class RedisJobStore {
 constructor({url,token,namespace,clock=Date.now,fetchImpl=fetch}={}){
  const parsed=new URL(url);if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.search||parsed.hash||parsed.pathname!=='/'||typeof token!=='string'||!token||!/^[-_a-zA-Z0-9]{1,64}$/.test(namespace??''))throw Error('Invalid Redis REST configuration');
  this.url=parsed.origin;this.token=token;this.clock=clock;this.fetch=fetchImpl;this.prefix='ftm:{'+namespace+'}:';
 }
 async command(args){let r;try{r=await this.fetch(this.url,{method:'POST',headers:{Authorization:'Bearer '+this.token,'Content-Type':'application/json'},body:JSON.stringify(args),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(6000)});}catch{throw Error('Job store unavailable');}if(!r.ok)throw Error('Job store unavailable');const body=await r.json();if(body.error||!Object.hasOwn(body,'result'))throw Error('Job store command failed');return body.result;}
 eval(script,keys,args){return this.command(['EVAL',script,keys.length,...keys,...args.map(String)]);}
 key(id){return this.prefix+'job:'+id;}
 contact(id){return this.prefix+'seen:'+id;}
 async create(j){return Number(await this.eval(LUA_CREATE,[this.prefix+'index',this.key(j.id)],[j.createdAt,JOB_RETENTION,MAX_JOBS,JSON.stringify(j),j.id]))===1;}
 async get(id){const raw=await this.command(['GET',this.key(id)]);if(raw==null)return null;const j=expire(JSON.parse(raw),this.clock());if(Object.hasOwn(j,'result_json')){j.result=JSON.parse(j.result_json);delete j.result_json;}return j;}
 async poll(device){const raw=await this.eval(LUA_POLL,[this.prefix+'index',this.contact(device)],[this.clock(),JOB_TTL,JOB_RETENTION,this.prefix+'job:',device]);return raw?JSON.parse(raw):null;}
 async complete(device,id,status,result){return Number(await this.eval(LUA_COMPLETE,[this.key(id),this.contact(device)],[this.clock(),JOB_TTL,JOB_RETENTION,device,status,JSON.stringify(result??null)]))===1;}
 async contacts(devices){return (await this.command(['MGET',...devices.map(id=>this.contact(id))])).map(v=>v==null?null:Number(v));}
}
export function newJob(operation,args,clock=Date.now){return {id:randomUUID(),device:args.device,operation,args:{...args},status:'pending',createdAt:clock()};}
