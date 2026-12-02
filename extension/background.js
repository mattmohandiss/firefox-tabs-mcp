/* Only tab metadata; no content scripts, history, cookies, or password access. */
const snapshots = new Map();
let pending = null, busy = false, lastError = '', lastContact = null;
const settings = async () => (await browser.storage.local.get('config')).config;
const validURL = v => {try { const u=new URL(v); return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password; } catch {return false;}};
const eligible = tab => !tab.incognito && Number.isInteger(tab.id) && validURL(tab.url);
const sanitized = (value,full) => {const u=new URL(value);if(!full){u.search='';u.hash='';}return u.href;};
async function post(c,path,body){
  const res=await fetch(c.origin+path,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+c.token},body:JSON.stringify(body),redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(8000)});
  if(!res.ok)throw new Error('Bridge returned HTTP '+res.status);return res.json();
}
async function report(c,job,status,result){await post(c,'/device/result',{job_id:job.id,status,result});}
function clearSnapshots(){for(const [key,s] of snapshots)if(Date.now()-s.created>300000)snapshots.delete(key);while(snapshots.size>1000)snapshots.delete(snapshots.keys().next().value);}
async function list(c,args){
  clearSnapshots();const q=(args.query??'').toLowerCase();const all=(await browser.tabs.query({})).filter(eligible).filter(t=>!q||((t.title??'')+' '+sanitized(t.url,c.includeQuery)).toLowerCase().includes(q));
  const offset=args.offset??0,limit=Math.min(args.limit??50,100);
  return {total:all.length,offset,next_offset:offset+limit<all.length?offset+limit:null,tabs:all.slice(offset,offset+limit).map(t=>{
    const token=crypto.randomUUID();snapshots.set(token,{id:t.id,url:t.url,created:Date.now()});
    return {tab_token:token,id:t.id,title:(t.title??'').slice(0,1000),url:sanitized(t.url,c.includeQuery).slice(0,4096),active:!!t.active,pinned:!!t.pinned,window_id:t.windowId??null,last_accessed:t.lastAccessed??null};
  })};
}
async function poll(){
 if(busy)return;busy=true;
 try {
  const c=await settings();if(!c?.enabled)return;
  if(pending){if(Date.now()>pending.job.expires_at)pending=null;else return;}
  const {job}=await post(c,'/device/poll',{});lastContact=Date.now();lastError='';if(!job)return;
  if(Date.now()>job.expires_at)return;
  if(job.operation==='list_tabs'){
    let result;try{result=await list(c,job.args);}catch(e){await report(c,job,'failed',{error:String(e.message)});return;}
    await report(c,job,'completed',result);return;
  }
  if(!c.allowWrites){await report(c,job,'rejected',{reason:'Remote tab changes disabled in Firefox'});return;}
  if(job.operation==='open_tab'&&validURL(job.args.url))pending={job,display:{operation:'Open tab',url:job.args.url}};
  else if(job.operation==='close_tab'){
    clearSnapshots();const s=snapshots.get(job.args.tab_token);if(!s){await report(c,job,'failed',{error:'Snapshot expired; list tabs again'});return;}
    const t=await browser.tabs.get(s.id).catch(()=>null);if(!t||!eligible(t)||t.url!==s.url){await report(c,job,'failed',{error:'Tab no longer matches the snapshot'});return;}
    pending={job,display:{operation:'Close tab',title:t.title??'',url:t.url}};
  }else if(job.operation==='close_tabs'){
    clearSnapshots();const tokens=job.args.tab_tokens;
    if(!Array.isArray(tokens)||tokens.length<1||tokens.length>100||new Set(tokens).size!==tokens.length){await report(c,job,'rejected',{reason:'Invalid bulk selection'});return;}
    const selected=[], skipped=[];const ids=new Set();
    for(const token of tokens){const s=snapshots.get(token);const t=s?await browser.tabs.get(s.id).catch(()=>null):null;
      if(!t||!eligible(t)||t.url!==s.url||t.active||t.pinned||ids.has(t.id)){skipped.push({tab_token:token,reason:'Unavailable, changed, protected or duplicate'});continue;}
      ids.add(t.id);selected.push({token,id:t.id,title:t.title??'',url:t.url});
    }
    if(!selected.length){await report(c,job,'failed',{error:'No eligible tabs',skipped});return;}
    pending={job,selected,skipped,display:{operation:'Close '+selected.length+' tabs',tabs:selected.map(({title,url})=>({title,url})),skipped_count:skipped.length}};
  }else await report(c,job,'rejected',{reason:'Unsupported operation'});
 }catch(e){lastError=String(e.message);}finally{busy=false;}
}
async function decide(id,approved){
 if(busy||!pending||pending.job.id!==id)return {error:'No matching pending action'};
 const item=pending;pending=null;busy=true;
 try{
   const c=await settings();const job=item.job;if(!c?.enabled||Date.now()>job.expires_at)return {error:'Request expired or bridge disconnected'};
   if(!approved||!c.allowWrites){await report(c,job,'rejected',{reason:'Rejected locally'});return {ok:true};}
   let result;
   try{
    if(job.operation==='open_tab'){if(!validURL(job.args.url))throw new Error('Invalid URL');const tab=await browser.tabs.create({url:job.args.url,active:true});result={opened:true,id:tab.id};}
    else if(job.operation==='close_tab'){
      clearSnapshots();const s=snapshots.get(job.args.tab_token);if(!s)throw new Error('Snapshot expired');const tab=await browser.tabs.get(s.id);if(!eligible(tab)||tab.url!==s.url)throw new Error('Tab changed; refusing to close');
      await browser.tabs.remove(s.id);snapshots.delete(job.args.tab_token);result={closed:true,id:s.id};
    }else if(job.operation==='close_tabs'){
      const closed=[],skipped=[...item.skipped];
      for(const entry of item.selected){
        if(Date.now()>job.expires_at){skipped.push({tab_token:entry.token,reason:'Request expired'});continue;}
        try{const t=await browser.tabs.get(entry.id);const s=snapshots.get(entry.token);
          if(!s||Date.now()-s.created>300000||!eligible(t)||t.url!==entry.url||t.active||t.pinned)throw new Error('Tab changed or protected');
          await browser.tabs.remove(entry.id);snapshots.delete(entry.token);closed.push(entry.id);
        }catch(e){skipped.push({tab_token:entry.token,reason:String(e.message)});}
      }
      result={closed_count:closed.length,closed_ids:closed,skipped_count:skipped.length,skipped};
    }else throw new Error('Unknown action');
   }catch(e){await report(c,job,'failed',{error:String(e.message)});return {error:String(e.message)};}
   try{await report(c,job,'completed',result);}catch{lastError='Action executed locally but acknowledgement failed; do not retry without checking.';return {error:lastError};}
   return {ok:true};
 }catch(e){lastError=String(e.message);return {error:lastError};}finally{busy=false;}
}
function start(){browser.alarms.create('poll',{periodInMinutes:0.5});void poll();}
browser.runtime.onStartup.addListener(start);browser.runtime.onInstalled.addListener(start);
browser.alarms.onAlarm.addListener(a=>{if(a.name==='poll')void poll();});
browser.storage.onChanged.addListener(changes=>{if(changes.config){pending=null;snapshots.clear();void poll();}});
browser.tabs.onRemoved.addListener(id=>{for(const [token,s] of snapshots)if(s.id===id)snapshots.delete(token);});
browser.tabs.onUpdated.addListener((id,change)=>{if(change.url!==undefined)for(const [token,s] of snapshots)if(s.id===id)snapshots.delete(token);});
browser.runtime.onMessage.addListener((msg,sender)=>{
 if(sender.id!==browser.runtime.id)return undefined;
 if(msg.type==='poll')return poll().then(()=>({lastContact,lastError,pending:pending?{id:pending.job.id,...pending.display}:null}));
 if(msg.type==='status')return Promise.resolve({lastContact,lastError,pending:pending?{id:pending.job.id,...pending.display}:null});
 if(msg.type==='decide')return decide(msg.id,msg.approved===true);
});
start();
