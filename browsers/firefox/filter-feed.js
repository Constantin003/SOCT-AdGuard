// Only data rules (hosts), never remote JavaScript. Bounded downloads and parser.
(function(g){
 const URL_STRING='https://raw.githubusercontent.com/AdAway/adaway.github.io/master/hosts.txt';
 const MAX=20000, MAX_BYTES=4*1024*1024, PERIOD=24*60*60*1000;
 const domain=/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9]{2,63}$/;
 const reject=new Set(['localhost.localdomain','localdomain.localdomain','adaway.org','raw.githubusercontent.com','github.com','com.au','co.uk','co.nz','co.jp','co.in','com.br','co.za','com.cn','com.ru','com.uz','co.kr','org.uk','net.au','github.io']);
 function valid(h){return h.length<=253&&domain.test(h)&&!/^\d+(?:\.\d+){3}$/.test(h)&&!reject.has(h)&&!h.endsWith('.local')&&!h.endsWith('.localhost')&&!h.endsWith('.invalid')&&!h.endsWith('.test')&&!h.endsWith('.lan')&&!h.endsWith('.internal');}
 function parse(text){
  if(typeof text!=='string'||text.length>MAX_BYTES)throw Error('Размер списка превышен');
  const result=new Set();
  for(const raw of text.split(/\r?\n/)){
   const line=raw.split('#',1)[0].trim();if(!line)continue;
   const [ip,...hosts]=line.split(/\s+/);
   if(!['0.0.0.0','127.0.0.1','::','::1'].includes(ip))continue;
   for(const token of hosts){const h=token.toLowerCase().replace(/\.$/,'');if(valid(h))result.add(h);if(result.size>=MAX)return [...result];}
  }
  return [...result];
 }
 const CUSTOM_PERIOD=5*60*1000, CUSTOM_MAX=5000;
 function customURL(value){
  if(typeof value!=='string'||!value.trim()||value.length>2048)return '';
  try{const u=new URL(value.trim());if(u.username||u.password||u.hash||u.search)return '';
   if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(u.hostname)))return '';
   return u.href;
  }catch{return '';}
 }
 function parseCustom(text){
  if(typeof text!=='string'||text.length>MAX_BYTES)throw Error('Размер списка превышен');
  const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/);
  if(lines.shift()?.trim()!=='# SOCT-DOMAINS v1')throw Error('Нужен заголовок # SOCT-DOMAINS v1');
  const out=new Set();
  for(const raw of lines){
   const h=raw.split('#',1)[0].trim().toLowerCase().replace(/\.$/,'');
   if(!h)continue;
   if(!valid(h))throw Error('Некорректный домен в списке');
   out.add(h);if(out.size>CUSTOM_MAX)throw Error('Слишком много доменов');
  }
  return [...out];
 }
 function rules(domains,s,base=7000){
  if(!s.enabled||s.autoFilters===false)return [];
  const list=[...new Set((Array.isArray(domains)?domains:[]).filter(x=>typeof x==='string'&&valid(x)))].slice(0,MAX);
  const out=[];for(let i=0;i<list.length;i+=200)out.push({id:base+i/200,priority:1,action:{type:'block'},condition:{requestDomains:list.slice(i,i+200),domainType:'thirdParty',resourceTypes:['script','image','stylesheet','font','object','xmlhttprequest','ping','media','websocket','sub_frame','other']}});
  return out;
 }
 async function readText(url,fetcher){
  const ctl=new AbortController(), timer=setTimeout(()=>ctl.abort(),20000);
  try{
   const r=await fetcher(url,{credentials:'omit',cache:'no-store',redirect:'error',signal:ctl.signal});
   if(!r.ok)throw Error('HTTP '+r.status);
   if(Number(r.headers.get('content-length')||0)>MAX_BYTES)throw Error('Список слишком большой');
   if(!r.body)throw Error('Нет тела ответа');
   const reader=r.body.getReader();let total=0;const decoder=new TextDecoder('utf-8',{fatal:true});let text='';
   try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_BYTES)throw Error('Список слишком большой');text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}finally{try{await reader.cancel();}catch{}}
   return text;
  }finally{clearTimeout(timer);}
 }
 async function download(fetcher=fetch){const domains=parse(await readText(URL_STRING,fetcher));if(domains.length<100)throw Error('Список слишком короткий или неверный');return domains;}
 async function downloadCustom(url,fetcher=fetch){const u=customURL(url);if(!u)throw Error('Некорректный URL списка');return parseCustom(await readText(u,fetcher));}
 const out={URL:URL_STRING,parse,rules,download,PERIOD,MAX,customURL,parseCustom,downloadCustom,CUSTOM_PERIOD,CUSTOM_MAX};if(typeof module!=='undefined')module.exports=out;else g.SoctFeed=out;
})(globalThis);
