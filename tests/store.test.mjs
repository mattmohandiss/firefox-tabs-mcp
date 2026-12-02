import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {MemoryJobStore,RedisJobStore,newJob,JOB_TTL,JOB_RETENTION,MAX_JOBS} from '../server/store.mjs';
import {makeServer} from '../server/index.mjs';
import {once} from 'node:events';
const config={agentToken:'a'.repeat(43),devices:{android:'b'.repeat(43),desktop:'c'.repeat(43)}};
test('independent HTTP handlers share durable job interface; only one competing poll claims a job',async t=>{
 const store=new MemoryJobStore();const servers=[1,2].map(()=>makeServer(config,{store,waitMs:0}));
 for(const server of servers){server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(r=>server.close(r)));}
 const post=async(i,path,token,body)=>{const r=await fetch('http://127.0.0.1:'+servers[i].address().port+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,body:await r.json()};};
 const call=async(i,name,args)=>JSON.parse((await post(i,'/mcp',config.agentToken,{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})).body.result.content[0].text);
 const job=await call(0,'list_tabs',{device:'android'});assert.equal(job.status,'pending');
 const polls=await Promise.all([0,1].map(i=>post(i,'/device/poll',config.devices.android,{})));assert.equal(polls.filter(p=>p.body.job).length,1);assert.equal(polls.find(p=>p.body.job).body.job.id,job.job_id);
 assert.equal((await post(1,'/device/result',config.devices.desktop,{job_id:job.job_id,status:'completed',result:{tabs:[]}})).status,409);
 assert.equal((await post(1,'/device/result',config.devices.android,{job_id:job.job_id,status:'completed',result:{tabs:[]}})).status,200);
 assert.deepEqual((await call(0,'get_job',{job_id:job.job_id})).result,{tabs:[]});
});
test('Redis transport uses authenticated HTTPS, preserves empty arrays, and fails closed on upstream errors',async()=>{
 let requests=[];const store=new RedisJobStore({url:'https://redis.example',token:'test-only',namespace:'unit',fetchImpl:async(url,opts)=>{requests.push({url,opts});const command=JSON.parse(opts.body);return {ok:true,json:async()=>({result:command[0]==='GET'?JSON.stringify({id:'job',status:'completed',createdAt:Date.now(),result_json:'{"tabs":[]}'}):command[0]==='MGET'?['123',null]:1})};}});
 assert.equal(await store.create(newJob('list_tabs',{device:'android'})),true);assert.deepEqual((await store.get('job')).result,{tabs:[]});assert.deepEqual(await store.contacts(['android','desktop']),[123,null]);assert.equal(requests[0].opts.headers.Authorization,'Bearer test-only');assert.equal(JSON.parse(requests[0].opts.body)[0],'EVAL');assert.equal(requests[0].opts.redirect,'error');
 const broken=new RedisJobStore({url:'https://redis.example',token:'test',namespace:'unit',fetchImpl:async()=>({ok:false})});await assert.rejects(broken.get('job'),/unavailable/);assert.throws(()=>new RedisJobStore({url:'http://redis.example',token:'test',namespace:'unit'}),/Invalid Redis/);
});
const real=!!(process.env.REDIS_TEST_REST_URL&&process.env.REDIS_TEST_REST_TOKEN);
test('real Redis: separate instances, atomic claims, result arrays and fixed TTL',{skip:!real},async()=>{
 const namespace='test-'+randomUUID();const cfg={url:process.env.REDIS_TEST_REST_URL,token:process.env.REDIS_TEST_REST_TOKEN,namespace};const a=new RedisJobStore(cfg),b=new RedisJobStore(cfg);const job=newJob('list_tabs',{device:'android'});
 assert.equal(await a.create(job),true);assert.equal(await b.poll('desktop'),null);const polls=await Promise.all([a.poll('android'),b.poll('android')]);assert.equal(polls.filter(Boolean).length,1);assert.equal(await a.complete('desktop',job.id,'completed',{}),false);assert.equal(await b.complete('android',job.id,'completed',{tabs:[]}),true);assert.deepEqual((await a.get(job.id)).result,{tabs:[]});assert.equal(await a.complete('android',job.id,'completed',{}),false);const ttl=await a.command(['PTTL',a.key(job.id)]);assert.ok(ttl>0&&ttl<=JOB_RETENTION);
});
