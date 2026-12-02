const $=id=>document.getElementById(id);let current=null;
async function load(){const {config:c}=await browser.storage.local.get('config');if(c){for(const k of ['origin','token'])$(k).value=c[k]??'';for(const k of ['enabled','includeQuery','allowWrites'])$(k).checked=!!c[k];}await refresh();}
async function refresh(poll=false){try{const s=await browser.runtime.sendMessage({type:poll?'poll':'status'});if(!s)return;$('status').textContent=s.lastError|| (s.lastContact?'Last contact: '+new Date(s.lastContact).toLocaleTimeString():'No bridge contact yet.');current=s.pending;$('request').hidden=!current;if(current)$('details').textContent=[current.operation,current.title,current.url,...(current.tabs??[]).map((t,i)=>(i+1)+'. '+t.title+'\n'+t.url),current.skipped_count?'Skipped before approval: '+current.skipped_count:''].filter(Boolean).join('\n\n');}catch(e){$('status').textContent=e.message;}}
$('save').onclick=async()=>{try{
 const raw=$('origin').value.trim(),u=new URL(raw);if(u.origin!==raw.replace(/\/$/,'')||!(u.protocol==='https:'||(['localhost','127.0.0.1'].includes(u.hostname)&&u.protocol==='http:')))throw new Error('Use an HTTPS origin (no path); HTTP is only allowed on loopback.');
 const c={origin:u.origin,token:$('token').value.trim(),enabled:$('enabled').checked,includeQuery:$('includeQuery').checked,allowWrites:$('allowWrites').checked};
 if(c.enabled&&c.token.length<32)throw new Error('Enter the device credential from your private server configuration.');
 if(c.enabled&&!(await browser.permissions.request({origins:[u.origin+'/*']})))throw new Error('Bridge host permission denied');
 await browser.storage.local.set({config:c});$('status').textContent='Settings saved';await refresh(true);
 }catch(e){$('status').textContent=e.message;}};
$('poll').onclick=()=>refresh(true);
for(const [id,approved] of [['approve',true],['reject',false]])$(id).onclick=async()=>{if(!current)return;const r=await browser.runtime.sendMessage({type:'decide',id:current.id,approved});await refresh();if(r?.error)$('status').textContent=r.error;};
void load();setInterval(()=>refresh(true),3000);
