const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 let text='# SOCT-DOMAINS v1\nads1.example.com\n',status=200;
 const server=http.createServer((req,res)=>{res.writeHead(req.url==='/domains.txt'?status:200,{'Access-Control-Allow-Origin':'*','Content-Type':'text/plain','Cache-Control':'no-store'});res.end(req.url==='/domains.txt'?text:'ok');});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'soct-feed-')),ext=path.resolve(__dirname,'../browsers/chromium');let ctx;
 try {
 ctx=await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--no-proxy-server','--disable-extensions-except='+ext,'--load-extension='+ext,'--host-resolver-rules=MAP film.example.org 127.0.0.1, MAP ads1.example.com 127.0.0.1, MAP ads2.example.net 127.0.0.1']});
 const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:15000});
 // Abort reliance on external AdAway in this isolated test.
 await sw.evaluate(async port=>{await chrome.storage.local.set({filterFeed:{domains:[],updated:Date.now(),attempt:Date.now()}});await apply({enabled:true,autoFilters:true,smart:false,cinema:false,sites:[],extra:[],customFeedUrl:'http://127.0.0.1:'+port+'/domains.txt'});},port);
 const page=await ctx.newPage();await page.goto('http://film.example.org:'+port+'/');
 const get=host=>page.evaluate(async url=>{try{return(await fetch(url)).status;}catch{return 'blocked';}},'http://'+host+':'+port+'/asset');
 const refresh=()=>sw.evaluate(()=>enqueue(()=>refreshCustom(true)));
 let result=await refresh();assert.equal(result.active,1,JSON.stringify(result));assert.equal(await get('ads1.example.com'),'blocked');assert.equal(await get('ads2.example.net'),200);
 text+='ads2.example.net\n';result=await refresh();assert.equal(result.active,2);assert.equal(await get('ads2.example.net'),'blocked');
 status=503;result=await refresh();assert.equal(result.active,2);assert(result.error.includes('503'));assert.equal(await get('ads2.example.net'),'blocked');
 status=200;text='# SOCT-DOMAINS v1\nads2.example.net\n';result=await refresh();assert.equal(result.active,1);assert.equal(await get('ads1.example.com'),200);
 await sw.evaluate(async()=>{const {settings}=await chrome.storage.local.get('settings');await apply({...settings,sites:['film.example.org']});});await page.reload();assert.equal(await get('ads2.example.net'),200);
 console.log('PASS: Chromium actual network blocking, live feed addition/removal, failure cache, exception.');
 }finally{if(ctx)await ctx.close();server.close();fs.rmSync(profile,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
