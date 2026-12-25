// node shot.cjs out.png "page.html?query" [w] [h] [wait ms]
const P=process.env.HOME+'/.npm/_npx/e41f203b7505f1fb/node_modules/playwright';const{chromium}=require(P),fs=require('fs'),http=require('http'),path=require('path');
const R='/Users/anandpatil/Documents/Projects/web/game/llm-game/node_modules/three/',B=__dirname+'/page/';const TY={js:'text/javascript',html:'text/html',json:'application/json',jpg:'image/jpeg',png:'image/png',glb:'model/gltf-binary'};
(async()=>{const sv=http.createServer((q,s)=>{const f=path.normalize(B+decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(B)||!fs.existsSync(f)){s.writeHead(404);return s.end()}s.writeHead(200,{'content-type':TY[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(s)}).listen(0,'127.0.0.1');await new Promise(q=>sv.on('listening',q));const port=sv.address().port;
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
const jobs=[];const a=process.argv.slice(2);for(let i=0;i<a.length;i+=5)jobs.push(a.slice(i,i+5));
for(const[out,url,w,h,wait]of jobs){const p=await b.newPage({viewport:{width:+w||1280,height:+h||800},deviceScaleFactor:1});p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>/GL Driver|stall|GPU/.test(m.text())||console.log(m.text().slice(0,1800)));
await p.route('https://cdn.jsdelivr.net/npm/three@0.187.0/**',r=>r.fulfill({path:R+r.request().url().split('three@0.187.0/')[1],contentType:'text/javascript'}));await p.route('https://fonts.*/**',r=>r.abort());
await p.goto('http://127.0.0.1:'+port+'/'+url);try{await p.waitForFunction(()=>document.title==='ok',{timeout:90000})}catch(e){console.log('timeout',url)}await p.waitForTimeout(+wait||200);await p.addStyleTag({content:'header,#ui,#st,#who,#load{display:none!important}'});await p.screenshot({path:__dirname+'/out/'+out});console.log(out);await p.close()}
await b.close();sv.close()})()
