const assert=require('node:assert/strict');
const F=require('../browsers/chromium/filter-feed.js');
const FF=require('../browsers/firefox/filter-feed.js');
(async()=>{
 const input='# header\n0.0.0.0 localhost\n127.0.0.1 ADS.foo.example ads.foo.example # comment\n:: ad.server.example\n8.8.8.8 not.blocked.example\n0.0.0.0 raw.githubusercontent.com\n0.0.0.0 co.uk\n0.0.0.0 *.invalid.example\n<script>alert(1)</script>\n';
 const domains=F.parse(input);assert.deepEqual(domains,['ads.foo.example','ad.server.example']);assert.deepEqual(FF.parse(input),domains);
 const settings={enabled:true,autoFilters:true};
 const rules=F.rules(domains,settings);assert.equal(rules.length,1);assert.equal(rules[0].id,7000);assert.equal(rules[0].condition.domainType,'thirdParty');assert(!rules[0].condition.resourceTypes.includes('main_frame'));
 assert.deepEqual(F.rules(domains,{...settings,autoFilters:false}),[]);assert.deepEqual(F.rules(domains,{...settings,enabled:false}),[]);
 const big=Array.from({length:450},(_,i)=>'0.0.0.0 ad'+i+'.example.com').join('\n');
 const result=await F.download(async(url,options)=>{assert.equal(url,F.URL);assert.equal(options.credentials,'omit');return new Response(big)});
 assert.equal(result.length,450);assert.equal(F.rules(result,settings).length,3);
 await assert.rejects(F.download(async()=>new Response('bad data')),/короткий/);
 await assert.rejects(F.download(async()=>new Response('failed',{status:503})),/503/);
 assert.equal(F.parse(Array.from({length:21000},(_,i)=>'0.0.0.0 a'+i+'.example.com').join('\n')).length,F.MAX);
 console.log('Filter feed parser, limits, grouping, disabled mode, failed download tests passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
