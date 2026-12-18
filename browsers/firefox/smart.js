// Local heuristic engine. No remote requests, content inspection or raw URL retention.
(function(root){
 const TTL=7*24*60*60*1000, LIMIT=120;
 const domain=/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9]{2,63}$/;
 const hostAd=/^(?:ad|ads|adserver|adserving|adservice|adport|adexchange|adx|adnetwork|adtech|advertising|vast|preroll|tracker|tracking|analytics)(?:[0-9]+)?$/i;
 const endpoint=/^\/(?:api\/|v[1-3]\/|video\/|player\/){0,2}(?:vast(?:\.xml)?|vmap(?:\.xml)?|adtag(?:\.xml)?|adserver|adservice|ads\/request|ads\/serve|ads\/video|ads|ad|advertisement|advertisements|getads|get-ad|video-ads|ad-break|adrequest|ad-request|preroll|pre-roll|midroll|mid-roll|ad-video|ad-impression|impr-trck|prgr-trk)(?=\/|$)/i;
 const protectedPath=/(?:\.(?:m3u8|mpd|ts|m4s|cmfv|cmfa|aac|key)(?:$|\/)|\/(?:license|licence|drm|widevine|fairplay|playready|manifest|playlist|segment|segments|auth|login|token|payment|checkout)(?:\/|$))/i;
 const types=['xmlhttprequest','media','image','ping','other'];
 function matches(h,d){return h===d||h.endsWith('.'+d);}
 function excluded(s,...hosts){return (s.sites||[]).some(d=>hosts.some(h=>matches(h,d)));}
 function classify({url,initiator,top,type,adVisible=false}){
  let u;try{u=new URL(url);}catch{return null;}
  const host=u.hostname;
  if(!['http:','https:'].includes(u.protocol)||!domain.test(host)||!domain.test(initiator)||!domain.test(top)||!types.includes(type)||matches(host,initiator)||matches(initiator,host)||protectedPath.test(u.pathname))return null;
  const match=u.pathname.match(endpoint)?.[0]||'';
  const prefix=match===u.pathname?match:'';
  const namedHost=host.split('.').slice(0,-1).some(x=>hostAd.test(x));
  // Opaque video may be an ad or the movie itself: diagnostics only.
  if(!prefix && !(adVisible && (type==='media'||namedHost)))return null;
  return {host,initiator,prefix,type,namedHost,adVisible:!!adVisible};
 }
 function score(e){return (e.prefix?3:0)+(e.namedHost?3:0)+(e.adVisible?2:0)+(e.hits>=2?2:0);}
 function eligible(e){return !!e.prefix && (e.namedHost||e.adVisible) && e.hits>=2 && score(e)>=7;}
 function observe(rows,event,now=Date.now()){
  const live=rows.filter(e=>now-e.last<TTL);
  const key=JSON.stringify([event.host,event.initiator,event.prefix,event.type]);
  const old=live.find(e=>e.key===key);
  const e={...event,key,hits:Math.min(999,(old?.hits||0)+1),adVisible:!!(event.adVisible||old?.adVisible),last:now,first:old?.first||now};
  e.score=score(e);e.learned=eligible(e);
  return [e,...live.filter(x=>x.key!==key)].slice(0,LIMIT);
 }
 function rules(rows,settings,now=Date.now()){
  if(!settings.enabled||settings.smart===false)return [];
  const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  return rows.filter(e=>now-e.last<TTL&&eligible(e)&&domain.test(e.host)&&domain.test(e.initiator)&&types.includes(e.type)&&endpoint.test(e.prefix)&&e.prefix===e.prefix.match(endpoint)?.[0]&&!excluded(settings,e.host,e.initiator)).map((e,i)=>({
   id:5000+i,priority:4,action:{type:'block'},condition:{regexFilter:'^https?://'+esc(e.host)+'(:[0-9]+)?'+esc(e.prefix)+'([?#]|$)',initiatorDomains:[e.initiator],domainType:'thirdParty',resourceTypes:[e.type],isUrlFilterCaseSensitive:false}
  }));
 }
 const out={classify,observe,score,eligible,rules,excluded,TTL};
 if(typeof module!=='undefined')module.exports=out;else root.SoctSmart=out;
})(globalThis);
