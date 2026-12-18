// Reversible cosmetic filtering. Do not remove video/player elements.
const a=globalThis.browser||chrome;
let style;
function render(s){
 const host=location.hostname;
 const off=s?.enabled===false||s?.cosmetic===false||(s?.sites||[]).some(x=>host===x||host.endsWith('.'+x));
 if(off){style?.remove();style=null;return;}
 if(!style){style=document.createElement('style');style.textContent='ins.adsbygoogle, iframe[src*="doubleclick.net"], iframe[src*="googlesyndication.com"], [data-ad-slot]:not(video):not(:has(video)) {display:none!important}';(document.head||document.documentElement).append(style);}
}
a.storage.local.get('settings').then(x=>render(x.settings));
a.storage.onChanged.addListener((c,area)=>{if(area==='local'&&c.settings)render(c.settings.newValue);});
