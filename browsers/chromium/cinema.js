// Recognize explicit ad UI, including an overlay which has no accessible video element.
// Never click a countdown, remove the video element or simulate an ad completion.
const cinemaApi=globalThis.browser||chrome;
let cinemaSettings=null, lastSignal=0, episode=null, clearSince=0;
const playing=v=>!!v&&!v.paused&&!v.ended&&v.readyState>=2&&v.currentTime>0;
const clicked=new WeakMap();
function visible(e){
 if(!e||!e.isConnected)return false;
 const r=e.getBoundingClientRect(),s=getComputedStyle(e);
 return r.width>0&&r.height>0&&r.bottom>0&&r.right>0&&r.top<innerHeight&&r.left<innerWidth&&s.visibility==='visible'&&s.display!=='none'&&Number(s.opacity)>0;
}
function labels(e){return [e.innerText||e.textContent,e.getAttribute('aria-label'),e.getAttribute('title')];}
function clickable(e){
 const actual=e.closest('button,[role="button"],a,[tabindex]')||e;
 if(!visible(actual)||actual.closest('[disabled],[aria-disabled="true"],[inert]')||getComputedStyle(actual).pointerEvents==='none')return null;
 if(actual.matches('button,[role="button"],a,[tabindex]')||getComputedStyle(actual).cursor==='pointer')return actual;
 return null;
}
function scanAd(){
 const nodes=Array.from(document.querySelectorAll('button,[role="button"],a,[aria-label],[title],div,span,p,label')).slice(0,16000);
 const markers=[],skips=[];
 for(const e of nodes){
  // Read small controls/labels or explicit accessible names, not whole containers.
  if(e.childElementCount>2&&!e.matches('button,[role="button"],[aria-label]'))continue;
  if((e.textContent||'').length>140&&!e.hasAttribute('aria-label'))continue;
  const preliminary=[e.textContent,e.getAttribute('aria-label'),e.getAttribute('title')];
  if(!preliminary.some(t=>SoctCinema.marker(t)||SoctCinema.skip(t)))continue;
  if(!visible(e))continue;
  const texts=labels(e);
  if(texts.some(SoctCinema.marker))markers.push(e);
  // Visible countdown takes priority over a static aria-label such as "Skip ad".
  const state=texts.some(t=>SoctCinema.skip(t)==='countdown')?'countdown':texts.some(t=>SoctCinema.skip(t)==='ready')?'ready':'';
  if(state)skips.push({el:e,state});
 }
 for(const item of skips){
  for(let root=item.el.parentElement,depth=0;root&&depth<12;root=root.parentElement,depth++){
   if(!markers.some(m=>root.contains(m)))continue;
   // Do not use unrelated labels anywhere on a large document.
   if(root===document.body&&!(markers.filter(m=>!markers.some(n=>n!==m&&m.contains(n))).length<=3&&skips.filter(m=>!skips.some(n=>n!==m&&m.el.contains(n.el))).length<=4))break;
   const videos=Array.from(root.querySelectorAll('video')).filter(visible);
   return {state:item.state,button:clickable(item.el),video:videos.length===1?videos[0]:null};
  }
 }
 return null;
}
function send(m){try{Promise.resolve(cinemaApi.runtime.sendMessage(m)).catch(()=>{});}catch{}}
function direct(v){try{const u=new URL(v?.currentSrc||'');return ['http:','https:'].includes(u.protocol)?u.origin+u.pathname:'';}catch{return '';}}
function sourceHost(v){try{return new URL(v?.currentSrc||'').hostname||'';}catch{return '';}}
function scanCinema(){
 if(!cinemaSettings?.enabled||cinemaSettings.cinema===false){episode=null;clearSince=0;return;}
 const now=Date.now(),ad=scanAd();
 if(ad){
  clearSince=0;
  if(!episode){episode={src:playing(ad.video)?direct(ad.video):'',video:ad.video,ambiguous:false};send({op:'adEvent',kind:'detected',sourceHost:sourceHost(ad.video),state:ad.state});}
  else if(playing(ad.video)){const src=direct(ad.video);if(episode.src&&src&&src!==episode.src)episode.ambiguous=true;if(!episode.src)episode.src=src;episode.video=ad.video;}
  if(now-lastSignal>1200){lastSignal=now;send({op:'adVisible',visible:true});}
  const b=ad.button;
  if(ad.state==='ready'&&b&&now-(clicked.get(b)||0)>2200){
   // Recheck the actual control in case a child has a generic accessible name.
   if([b,...(b.parentElement?[b.parentElement]:[])].some(x=>labels(x).some(t=>SoctCinema.skip(t)==='countdown')))return;
   clicked.set(b,now);b.click();send({op:'adEvent',kind:'skip',sourceHost:sourceHost(ad.video),state:'ready'});
  }
  return;
 }
 if(!episode)return;
 if(!clearSince){clearSince=now;send({op:'adVisible',visible:false});}
 if(now-clearSince<2800)return;
 const vs=Array.from(document.querySelectorAll('video')).filter(v=>visible(v)&&!v.paused&&!v.ended&&v.readyState>=2&&v.currentTime>0);
 if(vs.length===1&&episode.src&&!episode.ambiguous){
  const film=direct(vs[0]);
  if(film&&film!==episode.src){send({op:'adMediaConfirmed',ad:episode.src,film});episode=null;return;}
 }
 if(now-clearSince>15000||!episode.src)episode=null;
}
async function refreshCinema(){try{const r=await cinemaApi.runtime.sendMessage({op:'frameSettings'});cinemaSettings=r?.settings||null;}catch{cinemaSettings=null;}}
cinemaApi.storage.onChanged.addListener((c,a)=>{if(a==='local'&&c.settings)refreshCinema();});
refreshCinema();setInterval(scanCinema,500);
