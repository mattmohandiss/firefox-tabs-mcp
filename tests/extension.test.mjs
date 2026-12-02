import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const code=readFileSync(new URL('../extension/background.js',import.meta.url),'utf8');
async function harness(){let job=null, result=null, handler;const tabs=[{id:1,url:'https://example.org/a?secret=x#private',title:'Example',active:true},{id:2,url:'https://private.example',title:'Private',incognito:true},{id:3,url:'about:config',title:'Internal'}];const config={enabled:true,allowWrites:true,includeQuery:false,origin:'https://bridge.example',token:'x'};const event=()=>({addListener(){}});const browser={runtime:{id:'test',onStartup:event(),onInstalled:event(),onMessage:{addListener(fn){handler=fn}}},storage:{local:{get:async()=>({config})},onChanged:event()},alarms:{create(){},onAlarm:event()},tabs:{query:async()=>tabs,get:async id=>{const tab=tabs.find(t=>t.id===id);if(!tab)throw Error('Missing');return tab;},create:async({url})=>{const t={id:99,url};tabs.push(t);return t;},remove:async id=>tabs.splice(tabs.findIndex(t=>t.id===id),1),onRemoved:event(),onUpdated:event()}};const fetch=async(url,opt)=>({ok:true,json:async()=>{if(url.endsWith('/poll')){const j=job;job=null;return {job:j};}result=JSON.parse(opt.body);return {ok:true};}});vm.runInNewContext(code,{browser,fetch,URL,Date,Map,crypto:webcrypto,AbortSignal,console});await new Promise(r=>setTimeout(r,0));const send=msg=>handler(msg,{id:'test'});return {tabs,config,async request(operation,args){job={id:crypto.randomUUID(),operation,args,expires_at:Date.now()+10000};result=null;return send({type:'poll'});},get result(){return result;},send};}
test('tab list redacts query/fragment and excludes private/internal tabs; closing requires local approval and matching snapshot',async()=>{const h=await harness();await h.request('list_tabs',{});assert.equal(h.result.result.total,1);const tab=h.result.result.tabs[0];assert.equal(tab.url,'https://example.org/a');const s=await h.request('close_tab',{tab_token:tab.tab_token});assert.equal(s.pending.operation,'Close tab');assert.equal(h.tabs.length,3);h.tabs[0].url='https://changed.example';await h.send({type:'decide',id:s.pending.id,approved:true});assert.equal(h.result.status,'failed');assert.equal(h.tabs.length,3);});
test('open requires approval; writes disabled rejects request',async()=>{const h=await harness();let s=await h.request('open_tab',{url:'https://example.net'});assert.equal(h.tabs.length,3);await h.send({type:'decide',id:s.pending.id,approved:false});assert.equal(h.result.status,'rejected');assert.equal(h.tabs.length,3);s=await h.request('open_tab',{url:'https://example.net'});await h.send({type:'decide',id:s.pending.id,approved:true});assert.equal(h.result.status,'completed');assert.equal(h.tabs.length,4);h.config.allowWrites=false;await h.request('open_tab',{url:'https://example.net'});assert.equal(h.result.status,'rejected');});

test('500 mobile tabs can be searched and paginated without omissions in a stable snapshot',async()=>{
 const h=await harness();h.tabs.length=0;
 for(let i=0;i<500;i++)h.tabs.push({id:i+1,title:i%10===0?'Quantum paper '+i:'Article '+i,url:'https://example.org/article/'+i+'?secret=hidden',lastAccessed:1000+i});
 const ids=new Set();let offset=0;
 do{
  await h.request('list_tabs',{offset,limit:100});const page=h.result.result;
  assert.equal(page.total,500);assert.equal(page.tabs.length,100);
  for(const tab of page.tabs){assert.ok(!ids.has(tab.id));ids.add(tab.id);assert.ok(!tab.url.includes('secret'));assert.equal(tab.last_accessed,999+tab.id);}
  offset=page.next_offset;
 }while(offset!==null);
 assert.equal(ids.size,500);
 await h.request('list_tabs',{query:'QUANTUM',limit:100});const result=h.result.result;
 assert.equal(result.total,50);assert.equal(result.tabs.length,50);assert.equal(result.next_offset,null);
 assert.ok(result.tabs.every(t=>t.title.startsWith('Quantum paper')));
});

test('bulk approval skips active/pinned and changed tabs and reports exact outcome',async()=>{const h=await harness();h.tabs.length=0;for(let i=1;i<=5;i++)h.tabs.push({id:i,title:'Tab '+i,url:'https://example.org/'+i,active:i===1,pinned:i===2});await h.request('list_tabs',{});const tokens=h.result.result.tabs.map(t=>t.tab_token);const s=await h.request('close_tabs',{tab_tokens:tokens});assert.equal(s.pending.tabs.length,3);assert.equal(s.pending.skipped_count,2);assert.equal(h.tabs.length,5);h.tabs[2].url='https://changed.example';await h.send({type:'decide',id:s.pending.id,approved:true});assert.equal(h.result.status,'completed');assert.equal(h.result.result.closed_count,2);assert.equal(h.result.result.skipped_count,3);assert.equal(h.tabs.length,3);});
