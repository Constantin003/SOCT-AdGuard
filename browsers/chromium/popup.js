const el=id=>document.getElementById(id);const fields=['sites','extra'];
async function load(){const {settings:s=defaults}=await api.storage.local.get('settings');el('enabled').checked=s.enabled;el('smart').checked=s.smart!==false;el('autoFilters').checked=s.autoFilters!==false;el('cosmetic').checked=s.cosmetic;el('cinema').checked=s.cinema!==false;fields.forEach(k=>el(k).value=s[k].join('\n'));el('customFeedUrl').value=s.customFeedUrl||'';}
async function run(op){el('save').disabled=el('sync').disabled=true;try{const settings={customFeedUrl:el('customFeedUrl').value.trim(),enabled:el('enabled').checked,smart:el('smart').checked,autoFilters:el('autoFilters').checked,cosmetic:el('cosmetic').checked,cinema:el('cinema').checked};fields.forEach(k=>settings[k]=el(k).value.split(/[\s,;]+/).filter(Boolean));const r=await api.runtime.sendMessage({op,settings});el('status').textContent=r?.error|| (r?.connected===false?'Сохранено локально. Windows не подключён.':r?.offline?'Автономный режим':'Настройки применены');await load();await readFeed();}catch(e){el('status').textContent=String(e);}finally{el('save').disabled=el('sync').disabled=false;}}
el('save').onclick=()=>run('save');el('sync').onclick=()=>run('sync');load();

el('journal').onclick=async()=>{const [t]=await api.tabs.query({active:true,currentWindow:true});if(t)await api.tabs.create({url:api.runtime.getURL('journal.html')+'?tab='+t.id});};

el('learned').onclick=()=>api.tabs.create({url:api.runtime.getURL('smart.html')});

function showCustom(r){el('customStatus').textContent=!r?.source?'SOCT: адрес не задан':('SOCT: '+(r.count||0)+' доменов · активно: '+(r.active||0)+' · '+(r.updated?'обновлено '+new Date(r.updated).toLocaleString():'не загружено')+(r.error?' · '+r.error:'')+(!r.enabled?' · выключено':''));}
function showFeed(r){showCustom(r.custom);el('filterStatus').textContent='Загружено доменов: '+(r.count||0)+' · в правилах: '+(r.active||0)+' · '+(r.updated?'обновлено '+new Date(r.updated).toLocaleString():'нет обновления')+(r.error?' · '+r.error:'');}
async function readFeed(){try{showFeed(await api.runtime.sendMessage({op:'filterStatus'}));}catch(e){el('filterStatus').textContent=String(e);}}
el('filterRefresh').onclick=async()=>{el('filterRefresh').disabled=true;el('filterStatus').textContent='Загрузка…';try{showFeed(await api.runtime.sendMessage({op:'filterRefresh'}));}catch(e){el('filterStatus').textContent=String(e);}finally{el('filterRefresh').disabled=false;}};readFeed();

el('customRefresh').onclick=async()=>{el('customRefresh').disabled=true;el('customStatus').textContent='Загрузка SOCT…';try{showCustom(await api.runtime.sendMessage({op:'customRefresh'}));}catch(e){el('customStatus').textContent=String(e);}finally{el('customRefresh').disabled=false;}};
