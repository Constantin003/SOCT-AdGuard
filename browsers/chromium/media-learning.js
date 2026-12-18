// Learn only separately observed, direct video sources; no full URL/query retention.
(function(g){
 const TTL=7*86400000, MAX=60;
 const domain=/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9]{2,63}$/;
 const suffix=h=>h.split('.').slice(-2).join('.');
 const safePath=/^\/[a-zA-Z0-9._/-]{1,160}\.(?:mp4|webm|mov|png)$/i;
 function parse(x){try{const u=new URL(x);if(!['http:','https:'].includes(u.protocol)||!domain.test(u.hostname)||u.port||!safePath.test(u.pathname)||u.pathname.includes('..')||u.pathname.split('/').some(v=>v.length>64)||/\/(?:auth|token|license|manifest|playlist|segment|drm|key)(?:\/|$)/i.test(u.pathname))return null;return {host:u.hostname,path:u.pathname};}catch{return null;}}
 function observe(rows,{ad,film,initiator,top},now=Date.now()){
  const a=parse(ad);let f;try{f=new URL(film);}catch{return rows;}
  if(!['http:','https:'].includes(f.protocol)||!domain.test(f.hostname)||!domain.test(initiator)||!domain.test(top))return rows;
  const live=rows.filter(r=>now-r.last<TTL);
  // If a previously identified ad path becomes main video, revoke that rule.
  const clean=live.filter(r=>!(r.host===f.hostname&&r.path===f.pathname&&r.initiator===initiator));
  if(!a||suffix(a.host)===suffix(f.hostname)||suffix(a.host)===suffix(initiator)||suffix(a.host)===suffix(top))return clean;
  const key=JSON.stringify([a.host,a.path,initiator]);
  const old=clean.find(r=>r.key===key);
  if(old&&now-old.last<15000)return clean;
  const item={...a,initiator,top,key,hits:Math.min(9,(old?.hits||0)+1),last:now};
  return [item,...clean.filter(r=>r.key!==key)].slice(0,MAX);
 }
 function rules(rows,s,now=Date.now()){
  if(!s.enabled||s.smart===false||s.cinema===false)return [];
  const esc=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const excluded=(...hosts)=>(s.sites||[]).some(x=>hosts.some(h=>h===x||h.endsWith('.'+x)));
  return rows.filter(r=>r.hits>=2&&now-r.last<TTL&&domain.test(r.initiator)&&domain.test(r.top)&&parse('https://'+r.host+r.path)&&!excluded(r.host,r.initiator,r.top)).map((r,i)=>({id:6000+i,priority:4,action:{type:'block'},condition:{regexFilter:'^https?://'+esc(r.host)+esc(r.path)+'([?#]|$)',isUrlFilterCaseSensitive:true,domainType:'thirdParty',resourceTypes:['media'],initiatorDomains:[r.initiator]}}));
 }
 const out={observe,rules,TTL};if(typeof module!=='undefined')module.exports=out;else g.SoctMedia=out;
})(globalThis);
