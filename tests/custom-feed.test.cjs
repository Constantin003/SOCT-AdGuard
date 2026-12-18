const assert=require('node:assert/strict'),http=require('node:http');
const F=require('../browsers/chromium/filter-feed.js'),FF=require('../browsers/firefox/filter-feed.js');
(async()=>{
 assert.equal(F.customURL('http://127.0.0.1:8765/domains.txt'),'http://127.0.0.1:8765/domains.txt');
 assert.equal(F.customURL('http://example.org/domains.txt'),'');
 assert.equal(F.customURL('https://user:secret@example.org/domains.txt'),'');
 assert.equal(F.customURL('https://example.org/domains.txt?token=abc'),'');
 assert.throws(()=>F.parseCustom('<html>not a feed</html>'));
 assert.throws(()=>F.parseCustom('# SOCT-DOMAINS v1\n*.example.com'));
 assert.deepEqual(F.parseCustom('# SOCT-DOMAINS v1\n'),[]);
 let body='# SOCT-DOMAINS v1\nwcm-ru.frontend.weborama.fr\n',status=200;
 const server=http.createServer((req,res)=>{res.writeHead(status,{'Content-Type':'text/plain'});res.end(body);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try {
  const url='http://127.0.0.1:'+server.address().port+'/domains.txt';
  let first=await F.downloadCustom(url);assert.equal(first.length,1);
  body+='cvt-s2.agl007.site\n';
  let next=await F.downloadCustom(url);assert.equal(next.length,2);assert.deepEqual(next,await FF.downloadCustom(url));
  const rules=F.rules(next,{enabled:true,autoFilters:true},7200);
  assert.equal(rules[0].id,7200);assert.equal(rules[0].condition.domainType,'thirdParty');
  assert.deepEqual(rules[0].condition.requestDomains,next);
  status=503;await assert.rejects(F.downloadCustom(url),/503/);
 }finally{await new Promise(r=>server.close(r));}
 console.log('Custom feed: live loopback HTTP, add, strict syntax, Firefox parity, failure passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
