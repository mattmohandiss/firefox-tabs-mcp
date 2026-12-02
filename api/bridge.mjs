import {makeHandler} from '../server/index.mjs';
import {RedisJobStore} from '../server/store.mjs';
// No in-memory fallback: a missing database or credentials must fail closed.
let handler;
export default async function bridge(req,res){
 try{
  if(!handler){
   const config=JSON.parse(process.env.FTM_CONFIG_JSON??'null');
   const store=new RedisJobStore({url:process.env.UPSTASH_REDIS_REST_URL,token:process.env.UPSTASH_REDIS_REST_TOKEN,namespace:process.env.FTM_REDIS_NAMESPACE});
   handler=makeHandler(config,{store,waitMs:0});
  }
  const u=new URL(req.url,'https://bridge.invalid');
  const path=u.pathname==='/api/bridge'?u.searchParams.get('route'):u.pathname;
  if(!['/mcp','/device/poll','/device/result','/health'].includes(path)){res.statusCode=404;res.end();return;}
  await handler(req,res,path);
 }catch{res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({error:'Bridge not configured'}));}
}
