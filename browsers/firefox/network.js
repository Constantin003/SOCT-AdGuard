// Evidence from observed VAST chain; no arbitrary URL/query data retained.
(function(g){
 const known=[
 {label:'AdPort — рекламные запросы, видео и пиксели',host:'adport.net',filter:'||adport.net^'},
 {label:'Bidster — рекламный аукцион',host:'adx.stack.bidster.net',filter:'||adx.stack.bidster.net^'},
 {label:'VAST wrapper',host:'wrapper.bracdn.online',path:'/wrapper.php',filter:'||wrapper.bracdn.online/wrapper.php^'}
 ];
 const generic='^https?://([a-z0-9-]+\\.)*(ads?|adserver|adserving|adservice|adport|adnetwork|adtech|advertising|vast|adexchange)[0-9]*\\.[a-z0-9.-]+(:[0-9]+)?/([a-z0-9._-]+/){0,6}(vast|vmap|adtag)(\\.xml)?([?#]|$)';
 const exact=new RegExp(generic,'i');
 const vast=/(?:^|\/)(?:vast|vmap|adtag)(?:\.xml)?$/i;
 const same=(a,b)=>a===b||a.endsWith('.'+b);
 function identify(raw,type){
  let u;try{u=new URL(raw);}catch{return '';}
  if(!['http:','https:'].includes(u.protocol))return '';
  if(known.some(k=>same(u.hostname,k.host)&&(!k.path||u.pathname===k.path)))return 'Известный рекламный источник';
  if(type==='xmlhttprequest'&&exact.test(u.href))return 'VAST (рекламный хост)';
  if(type==='xmlhttprequest'&&vast.test(u.pathname))return 'VAST (наблюдение)';
  return '';
 }
 function firstRule(s){return s.enabled&&s.smart!==false&&s.cinema!==false?{id:4200,priority:4,action:{type:'block'},condition:{regexFilter:generic,resourceTypes:['xmlhttprequest'],domainType:'thirdParty',isUrlFilterCaseSensitive:false}}:null;}
 function summarize(rows){
  const agg=new Map();
  for(const r of rows){
   if(!['Известный рекламный источник','VAST (рекламный хост)','VAST (наблюдение)'].includes(r.kind))continue;
   if(r.status!=='blocked'&&!/^\d{3}$/.test(r.status)&&r.status!=='error')continue;
   const key=r.host+'|'+r.kind;
   const v=agg.get(key)||{host:r.host,kind:r.kind,blocked:0,completed:0,errors:0};
   if(r.status==='blocked')v.blocked++;else if(r.status==='error')v.errors++;else v.completed++;
   agg.set(key,v);
  }
  return [...agg.values()].sort((a,b)=>b.blocked-a.blocked||b.completed-a.completed).slice(0,80);
 }
 const out={known,identify,firstRule,summarize};if(typeof module!=='undefined')module.exports=out;else g.SoctNetwork=out;
})(globalThis);
