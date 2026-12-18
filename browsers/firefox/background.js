// Browser-native filtering, no proxy or TLS interception.
const api = globalThis.browser || chrome;
const HOST = 'com.soct.adguard';
const defaults = {enabled:true, cosmetic:true, cinema:true, smart:true, autoFilters:true, customFeedUrl:"https://raw.githubusercontent.com/Constantin003/SOCT-AdGuard/main/filters/domains.txt", sites:[], extra:[]};
const movieRules=[{id:4001,priority:5,action:{type:"block"},condition:{urlFilter:"||hg.korotinushka.org/frag.png",initiatorDomains:["tazaromikaz.link","kinohit.org"],resourceTypes:["media","xmlhttprequest","other"]}},{id:4002,priority:5,action:{type:"block"},condition:{urlFilter:"||beloboka.link^",initiatorDomains:["tazaromikaz.link","kinohit.org"],resourceTypes:["xmlhttprequest"]}}];

let queue = Promise.resolve();
function normalize(list) {return [...new Set((Array.isArray(list)?list:[]).map(x=>String(x).trim().toLowerCase()).filter(x=>/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/.test(x)))].slice(0,500);}
async function apply(raw,feedOverride,customOverride) {
 const s={enabled:raw.enabled!==false,cosmetic:raw.cosmetic!==false,cinema:raw.cinema!==false,smart:raw.smart!==false,autoFilters:raw.autoFilters!==false,customFeedUrl:SoctFeed.customURL(raw.customFeedUrl??defaults.customFeedUrl),sites:normalize(raw.sites),extra:normalize(raw.extra)};
 const d=api.declarativeNetRequest;
 const rules=[];
 const feed=feedOverride||((await api.storage.local.get("filterFeed")).filterFeed||{});
 rules.push(...SoctFeed.rules(feed.domains,s));
 const custom=customOverride||((await api.storage.local.get("customFeed")).customFeed||{});
 if(s.customFeedUrl&&custom.source===s.customFeedUrl)rules.push(...SoctFeed.rules(custom.domains,s,7200));
 const learned=(await api.storage.local.get('smartSources')).smartSources||[];
 rules.push(...SoctSmart.rules(learned,s));
 rules.push(...SoctMedia.rules((await api.storage.local.get("mediaSources")).mediaSources||[],s));
 if(s.enabled){
 if(s.cinema)rules.push(...movieRules);
 const vast=SoctNetwork.firstRule(s);
 if(vast){let supported=true;if(d.isRegexSupported){try{supported=(await d.isRegexSupported({regex:vast.condition.regexFilter,isCaseSensitive:false})).isSupported;}catch{supported=false;}}if(supported)rules.push(vast);}
 s.sites.forEach((x,i)=>rules.push({id:1000+i,priority:100,action:{type:'allowAllRequests'},condition:{requestDomains:[x],resourceTypes:['main_frame','sub_frame']}}));
 s.sites.forEach((x,i)=>rules.push({id:1500+i,priority:100,action:{type:'allow'},condition:{requestDomains:[x]}}));
 s.sites.forEach((x,i)=>rules.push({id:2000+i,priority:100,action:{type:'allow'},condition:{initiatorDomains:[x]}}));
 s.extra.forEach((x,i)=>rules.push({id:3000+i,priority:2,action:{type:'block'},condition:{urlFilter:'||'+x+'^'}}));
 }
 await d.updateDynamicRules({removeRuleIds:(await d.getDynamicRules()).map(r=>r.id),addRules:rules});
 await d.updateEnabledRulesets({enableRulesetIds:s.enabled?['ads']:[],disableRulesetIds:s.enabled?[]:['ads']});
 await api.storage.local.set({settings:s});
 await api.action.setBadgeText({text:s.enabled?'ON':'OFF'});
 return s;
}
async function sync(){
 try {const r=await api.runtime.sendNativeMessage(HOST,{op:'get'});if(!r.ok)throw Error(r.error);const local=(await api.storage.local.get('settings')).settings||defaults;const s=await apply({...r.settings,smart:r.settings.smart??local.smart??true,autoFilters:r.settings.autoFilters??local.autoFilters??true});await sendSmartReport(s);return s;}
 catch(e){const {settings}=await api.storage.local.get('settings');await apply(settings||defaults);return {offline:true,error:String(e)};}
}
function enqueue(fn){const task=queue.then(fn);queue=task.catch(console.error);return task;}
api.runtime.onInstalled.addListener(()=>{api.alarms.create('sync',{periodInMinutes:1});api.alarms.create('filters',{periodInMinutes:60});api.alarms.create('customFilters',{periodInMinutes:5});enqueue(async()=>{await sync();await refreshCustom(false);});enqueue(()=>refreshFeed(false));});
api.runtime.onStartup.addListener(()=>{api.alarms.create('sync',{periodInMinutes:1});api.alarms.create('filters',{periodInMinutes:60});api.alarms.create('customFilters',{periodInMinutes:5});enqueue(async()=>{await sync();await refreshCustom(false);});enqueue(()=>refreshFeed(false));});
api.alarms.onAlarm.addListener(a=>{if(a.name==='sync')enqueue(sync);if(a.name==='filters')enqueue(()=>refreshFeed(false));if(a.name==='customFilters')enqueue(()=>refreshCustom(false));});
api.runtime.onMessage.addListener((m,sender,reply)=>{
 if(sender.id!==api.runtime.id) return false;
 if(m.op==='frameSettings' && sender.tab){
  api.storage.local.get('settings').then(({settings:s=defaults})=>{
   const hosts=[sender.tab.url,sender.url].map(u=>{try{return new URL(u).hostname;}catch{return '';}});
   const excluded=!hosts[0]||(s.sites||[]).some(x=>hosts.some(h=>h===x||h.endsWith('.'+x)));
   reply({settings:{enabled:s.enabled!==false&&!excluded,cinema:s.cinema!==false}});
  },()=>reply({settings:{enabled:false}}));return true;
 }
 if(m.op==='adVisible' && sender.tab){
  if(m.visible===true) adMarkers.set(sender.tab.id+':'+sender.frameId,Date.now()+3500);
  else adMarkers.delete(sender.tab.id+':'+sender.frameId);
  return false;
 }
 if(m.op==='adEvent'&&sender.tab&&['detected','skip'].includes(m.kind)){
  const frame=hostname(sender.url), host=/^[a-z0-9.-]{1,253}$/i.test(m.sourceHost||'')?m.sourceHost:frame;
  appendJournal({tabId:sender.tab.id,time:Date.now(),host:host||frame,kind:m.kind==='skip'?'Автопропуск':'Реклама обнаружена',status:m.state==='ready'?'кнопка доступна':'таймер'});
  return false;
 }
 if(m.op==='adMediaConfirmed'&&sender.tab){
  enqueue(async()=>{
   const s=(await api.storage.local.get('settings')).settings||defaults;
   const initiator=hostname(sender.url),top=hostname(sender.tab.url);
   if(!s.enabled||s.smart===false||s.cinema===false||!top||!initiator||SoctSmart.excluded(s,top,initiator,hostname(m.ad)))return;
   const old=(await api.storage.local.get('mediaSources')).mediaSources||[];
   const rows=SoctMedia.observe(old,{ad:m.ad,film:m.film,initiator,top});
   await api.storage.local.set({mediaSources:rows});
   if(JSON.stringify(SoctMedia.rules(old,s))!==JSON.stringify(SoctMedia.rules(rows,s)))await apply(s);
   if(rows!==old)appendJournal({tabId:sender.tab.id,time:Date.now(),host:hostname(m.ad),kind:'Отдельное видео',status:'смена источника после рекламы'});
  }).then(()=>reply({ok:true}),e=>reply({error:String(e)}));return true;
 }
 if(!sender.url?.startsWith(api.runtime.getURL(''))) return false;
 if(m.op==='filterStatus'){enqueue(feedStatus).then(reply,e=>reply({error:String(e)}));return true;}
 if(m.op==='customRefresh'){enqueue(async()=>{const status=await refreshCustom(true);await sendSmartReport((await api.storage.local.get('settings')).settings||defaults);return status;}).then(reply,e=>reply({error:String(e)}));return true;}
 if(m.op==='filterRefresh'){enqueue(()=>refreshFeed(true)).then(reply,e=>reply({error:String(e)}));return true;}
 if(m.op==='smartReport'){enqueue(async()=>{const s=(await api.storage.local.get('settings')).settings||defaults;const rows=await loadSources();const media=((await api.storage.local.get('mediaSources')).mediaSources||[]).filter(r=>Date.now()-r.last<SoctMedia.TTL);const actual=await api.declarativeNetRequest.getDynamicRules();return {rows,network:await networkReport(actual),media:media.map(({host,initiator,hits})=>({host,initiator,hits})),mediaActive:actual.filter(r=>r.id>=6000&&r.id<7000).length,active:actual.filter(r=>r.id>=5000&&r.id<6000).length,enabled:s.enabled&&s.smart!==false};}).then(reply,e=>reply({error:String(e)}));return true;}
 if(m.op==='smartReset'){enqueue(async()=>{await api.storage.local.set({smartSources:[],mediaSources:[]});const s=(await api.storage.local.get('settings')).settings||defaults;await apply(s);await sendSmartReport(s);return {ok:true};}).then(reply,e=>reply({error:String(e)}));return true;}
 if(m.op==='journal')journalRead(m.tabId).then(reply,e=>reply({error:String(e)}));
 else if(m.op==='clearJournal')journalClear(m.tabId).then(()=>reply({ok:true}),e=>reply({error:String(e)}));
 else if(m.op==='sync')enqueue(sync).then(reply,e=>reply({error:String(e)}));
 else if(m.op==='save')enqueue(async()=>{let connected=false;try{const r=await api.runtime.sendNativeMessage(HOST,{op:'set',settings:m.settings});connected=r.ok===true;}catch{} const s=await apply(m.settings);if(connected)await sendSmartReport(s);return {ok:true,connected};}).then(reply,e=>reply({error:String(e)}));
 else return false;
 return true;
});

// Local, bounded diagnostic journal: no query strings, cookies or headers.
const journalStore=api.storage.session||api.storage.local;
let journalQueue=Promise.resolve();
function journalJob(fn){const t=journalQueue.then(fn);journalQueue=t.catch(()=>{});return t;}
function journalRead(id){return journalJob(async()=>{const k='journal';const x=(await journalStore.get(k))[k]||[];return {rows:x.filter(r=>r.tabId===id)};});}
function journalClear(id){return journalJob(async()=>{const x=(await journalStore.get('journal')).journal||[];await journalStore.set({journal:x.filter(r=>r.tabId!==id)});});}
async function networkReport(actual){const x=await journalJob(async()=>((await journalStore.get('journal')).journal||[]));const enabled=api.declarativeNetRequest.getEnabledRulesets?(await api.declarativeNetRequest.getEnabledRulesets()).includes('ads'):false;return {knownEnabled:enabled,knownRules:SoctNetwork.known.length,genericActive:actual.some(r=>r.id===4200),sources:SoctNetwork.summarize(x)};}
function appendJournal(row){journalJob(async()=>{const x=(await journalStore.get('journal')).journal||[];x.push(row);await journalStore.set({journal:x.slice(-300)});});}
function record(d,status){if(d.tabId<0)return;let u;try{u=new URL(d.url);}catch{return;}if(!['http:','https:'].includes(u.protocol))return;const network=SoctNetwork.identify(d.url,d.type);const candidate=u.hostname==='hg.korotinushka.org'||u.hostname==='beloboka.link';const hls=/\.(m3u8|ts|m4s)$/i.test(u.pathname);if(!network&&!candidate&&!hls&&!['media','main_frame','sub_frame'].includes(d.type)&&status!=='blocked')return;const row={tabId:d.tabId,time:Date.now(),host:u.hostname,kind:network||(candidate?'candidate':hls?'HLS':d.type),status};appendJournal(row);}
if(api.webRequest.onBeforeRequest)api.webRequest.onBeforeRequest.addListener(d=>{if(d.type==='media'||SoctNetwork.identify(d.url,d.type))record(d,'начало загрузки');},{urls:['<all_urls>']});
api.webRequest.onCompleted.addListener(d=>record(d,String(d.statusCode)),{urls:['<all_urls>']});
api.webRequest.onErrorOccurred.addListener(d=>record(d,/BLOCKED|NS_ERROR_BLOCKED/i.test(d.error)?'blocked': 'error'),{urls:['<all_urls>']});
api.tabs.onRemoved.addListener(id=>journalClear(id));
// Only close new tabs targeting explicitly blocked domains, never arbitrary popups.
const popupCandidates=new Map();
api.webNavigation.onCreatedNavigationTarget.addListener(d=>{popupCandidates.set(d.tabId,{source:d.sourceTabId,time:Date.now()});checkPopup(d.tabId,d.url);});
api.tabs.onUpdated.addListener((id,change)=>{if(change.url)checkPopup(id,change.url);});
api.tabs.onRemoved.addListener(id=>popupCandidates.delete(id));
async function checkPopup(id,url){const item=popupCandidates.get(id);if(!item)return;if(Date.now()-item.time>15000){popupCandidates.delete(id);return;}try{const u=new URL(url);const {settings:s=defaults}=await api.storage.local.get('settings');if(!s.enabled||!s.cinema)return;const source=await api.tabs.get(item.source);const host=new URL(source.url).hostname;const match=(h,x)=>h===x||h.endsWith('.'+x);if((s.sites||[]).some(x=>match(host,x)||match(u.hostname,x)))return;if((s.extra||[]).some(x=>match(u.hostname,x))||(['kinohit.org','tazaromikaz.link'].some(x=>match(host,x))&&['korotinushka.org','beloboka.link'].some(x=>match(u.hostname,x)))){await api.tabs.remove(id);popupCandidates.delete(id);}}catch{}}


// Observations are processed serially with settings and DNR changes.
const adMarkers=new Map();
function hostname(u){try{return new URL(u).hostname;}catch{return '';}}
async function loadSources(){return ((await api.storage.local.get('smartSources')).smartSources||[]).filter(e=>Date.now()-e.last<SoctSmart.TTL);}
async function sendSmartReport(s){
 try {const rows=await loadSources();await api.runtime.sendNativeMessage(HOST,{op:'report',rows:rows.map(({host,initiator,prefix,type,namedHost,adVisible,hits,last,score,learned})=>({host,initiator,prefix,type,namedHost,adVisible,hits,last,score,learned})),active:(await api.declarativeNetRequest.getDynamicRules()).filter(r=>r.id>=5000&&r.id<6000).length,media:((await api.storage.local.get('mediaSources')).mediaSources||[]).filter(r=>Date.now()-r.last<SoctMedia.TTL).map(({host,initiator,hits})=>({host,initiator,hits})),mediaActive:(await api.declarativeNetRequest.getDynamicRules()).filter(r=>r.id>=6000&&r.id<7000).length,network:await networkReport(await api.declarativeNetRequest.getDynamicRules()),filters:await feedStatus()});}catch{}
}
function analyzeRequest(d){
 if(d.tabId<0||d.statusCode<200||d.statusCode>=400)return;
 const initiator=(hostname(d.initiator)||hostname(d.originUrl)||hostname(d.documentUrl));
 const adVisible=(adMarkers.get(d.tabId+':'+d.frameId)||0)>Date.now();
 // Cheap pre-filter before reading storage or asking for tab metadata.
 const preliminary=SoctSmart.classify({url:d.url,initiator,top:initiator,type:d.type,adVisible});
 if(!preliminary)return;
 enqueue(async()=>{
  const s=(await api.storage.local.get('settings')).settings||defaults;
  if(!s.enabled||s.smart===false)return;
  let top;try{top=hostname((await api.tabs.get(d.tabId)).url);}catch{return;}
  if(!top||SoctSmart.excluded(s,top,initiator,preliminary.host))return;
  const event=SoctSmart.classify({url:d.url,initiator,top,type:d.type,adVisible});
  if(!event)return;
  const old=await loadSources(), rows=SoctSmart.observe(old,event);
  const before=SoctSmart.rules(old,s), after=SoctSmart.rules(rows,s);
  await api.storage.local.set({smartSources:rows});
  // Rule ids are reassigned deterministically from the current rows.
  if(JSON.stringify(before)!==JSON.stringify(after))await apply(s);
 });
}
api.webRequest.onCompleted.addListener(analyzeRequest,{urls:['<all_urls>']});
api.tabs.onRemoved.addListener(id=>{for(const k of adMarkers.keys())if(k.startsWith(id+':'))adMarkers.delete(k);});
api.webNavigation.onCommitted.addListener(d=>{if(d.frameId===0){for(const k of adMarkers.keys())if(k.startsWith(d.tabId+':'))adMarkers.delete(k);}else adMarkers.delete(d.tabId+':'+d.frameId);});

async function feedStatus(){const x=(await api.storage.local.get('filterFeed')).filterFeed||{};const s=(await api.storage.local.get('settings')).settings||defaults;const actual=await api.declarativeNetRequest.getDynamicRules();return {enabled:s.autoFilters!==false,count:(x.domains||[]).length,active:actual.filter(r=>r.id>=7000&&r.id<7200).reduce((n,r)=>n+(r.condition.requestDomains||[]).length,0),updated:x.updated||0,attempt:x.attempt||0,error:x.error||'',source:SoctFeed.URL,custom:await customStatus()};}
async function refreshFeed(force){
 const s=(await api.storage.local.get('settings')).settings||defaults;
 const old=(await api.storage.local.get('filterFeed')).filterFeed||{};
 if(!s.enabled||s.autoFilters===false)return {...await feedStatus(),error:'Обновление фильтров отключено'};
 const now=Date.now();if(!force&&(now-(old.updated||0)<SoctFeed.PERIOD||now-(old.attempt||0)<3600000))return feedStatus();
 try{const domains=await SoctFeed.download();const next={domains,updated:Date.now(),attempt:now,error:''};try{await apply(s,next);await api.storage.local.set({filterFeed:next});}catch(e){try{await apply(s,old);}catch{}throw e;}return feedStatus();}
 catch(e){await api.storage.local.set({filterFeed:{...old,attempt:now,error:String(e).slice(0,300)}});return feedStatus();}
}

async function customStatus(){
 const s=(await api.storage.local.get('settings')).settings||defaults;
 const x=(await api.storage.local.get('customFeed')).customFeed||{};
 const source=SoctFeed.customURL(s.customFeedUrl), same=!!source&&source===x.source;
 const actual=await api.declarativeNetRequest.getDynamicRules();
 return {source,enabled:!!source&&s.enabled&&s.autoFilters!==false,count:same?(x.domains||[]).length:0,active:actual.filter(r=>r.id>=7200&&r.id<7300).reduce((n,r)=>n+(r.condition.requestDomains||[]).length,0),updated:same?x.updated||0:0,error:same?x.error||'':''};
}
async function refreshCustom(force){
 const s=(await api.storage.local.get('settings')).settings||defaults,source=SoctFeed.customURL(s.customFeedUrl);
 if(!source||!s.enabled||s.autoFilters===false)return customStatus();
 const cached=(await api.storage.local.get('customFeed')).customFeed||{};
 const old=cached.source===source?cached:{source,domains:[]},now=Date.now();
 if(!force&&now-(old.attempt||0)<SoctFeed.CUSTOM_PERIOD)return customStatus();
 try{
  const domains=await SoctFeed.downloadCustom(source);
  const next={source,domains,updated:Date.now(),attempt:now,error:''};
  try{await apply(s,undefined,next);await api.storage.local.set({customFeed:next});}catch(e){try{await apply(s,undefined,old);}catch{}throw e;}
 }catch(e){await api.storage.local.set({customFeed:{...old,source,attempt:now,error:String(e).slice(0,300)}});}
 return customStatus();
}
