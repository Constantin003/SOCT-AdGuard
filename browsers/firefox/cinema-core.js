// Pure parser for visible player labels, shared by both browsers.
(function(g){
 const clean=s=>String(s||'').replace(/\s+/g,' ').trim();
 const marker=s=>/^(?:реклама|advertisement|ad)(?:\s*:?\s*\d+\s*\/\s*\d+)?$/iu.test(clean(s));
 const skip=s=>{s=clean(s);if(/^(?:пропустить(?:\s+(?:рекламу|ролик))?|skip(?:\s+(?:ads?|advertisement))?)$/iu.test(s))return 'ready';if(/^(?:пропустить(?:\s+(?:рекламу|ролик))?(?:\s+через)?|skip(?:\s+(?:ads?|advertisement))?(?:\s+in)?)\s*[:(]?\s*\d+(?:\s*(?:сек(?:унд[уы]?)?\.?|с|s|sec(?:onds?)?))?\)?$/iu.test(s))return 'countdown';return '';};
 const api={clean,marker,skip};if(typeof module!=='undefined')module.exports=api;else g.SoctCinema=api;
})(globalThis);
