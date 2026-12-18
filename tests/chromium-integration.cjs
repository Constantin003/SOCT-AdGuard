const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const server=http.createServer((req,res)=>{res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Content-Type','text/plain');res.setHeader('Cache-Control','no-store');res.end('ok');});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'soct-test-'));const ext=path.resolve(__dirname,'../browsers/chromium');
 let ctx;
 try{
 ctx=await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--no-proxy-server','--disable-extensions-except='+ext,'--load-extension='+ext,'--host-resolver-rules=MAP film.example 127.0.0.1, MAP ads.unknown.example 127.0.0.1']});
 const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:15000});
 const page=await ctx.newPage();await page.goto('http://film.example:'+port+'/');
 const base='http://ads.unknown.example:'+port;
 const get=endpoint=>page.evaluate(async url=>{try{return (await fetch(url)).status;}catch{return 'blocked';}},base+endpoint);
 await sw.evaluate(async()=>{const s={enabled:true,smart:true,cinema:true,cosmetic:true,sites:[],extra:[]};await chrome.storage.local.set({smartSources:[]});await apply(s);});
 assert.equal(await get('/api/vast?secret=one'),200);await page.waitForTimeout(400);
 assert.equal(await get('/api/vast?secret=two'),200);
 await page.waitForTimeout(800);
 const report=await sw.evaluate(async()=>({rules:await chrome.declarativeNetRequest.getDynamicRules(),rows:(await chrome.storage.local.get('smartSources')).smartSources}));
 assert(report.rules.some(x=>x.id>=5000),JSON.stringify(report));assert(!JSON.stringify(report.rows).includes('secret'));
 assert.equal(await get('/api/vast?secret=three'),'blocked');
 assert.equal(await get('/api/vast/movie.m3u8'),200);
 const ui=await ctx.newPage();await ui.goto(sw.url().replace(/worker\.js$/,'smart.html'));await ui.getByText('Активных авто-правил: 1',{exact:false}).waitFor();
 await sw.evaluate(async()=>apply({enabled:true,smart:true,cinema:true,cosmetic:true,sites:['film.example'],extra:[]}));
 await page.reload();assert.equal(await get('/api/vast?secret=four'),200);
 await sw.evaluate(async()=>apply({enabled:true,smart:false,cinema:true,cosmetic:true,sites:[],extra:[]}));
 assert.equal(await get('/api/vast?secret=five'),200);
 await sw.evaluate(async()=>apply({enabled:true,smart:true,cinema:true,cosmetic:true,sites:[],extra:[]}));
 await ui.reload();await ui.getByText('Активных авто-правил: 1',{exact:false}).waitFor();
 ui.once('dialog',d=>d.accept());await ui.getByRole('button',{name:'Сбросить обнаруженные источники'}).click();await ui.getByText('Активных авто-правил: 0',{exact:false}).waitFor();
 assert.equal(await get('/api/vast?secret=six'),200);
 console.log('Chromium integration PASSED: live learning, network blocking, HLS, exception, disabled mode, dashboard and reset.');
 }finally{if(ctx)await ctx.close();server.close();fs.rmSync(profile,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
