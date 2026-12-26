const {chromium}=require('/opt/node-tools/node_modules/playwright-core');const fs=require('fs');
const P=JSON.parse(fs.readFileSync('/tmp/rpaths.json'));fs.mkdirSync('/tmp/rnd',{recursive:true});
(async()=>{const b=await chromium.launch({executablePath:require('child_process').execSync('which google-chrome').toString().trim(),args:['--no-sandbox']});
const p=await b.newPage({viewport:{width:1920,height:1080}});
await p.setContent(`<html><body style="margin:0;background:transparent"><svg id=s width=1920 height=1080 viewBox="-12.4 0 1368.8 768"><path id=p fill="#000" fill-rule="evenodd"/></svg></body></html>`);
for(let i=0;i<P.length;i++){await p.evaluate(d=>document.getElementById('p').setAttribute('d',d),P[i]);await p.screenshot({path:`/tmp/rnd/f${String(i).padStart(3,'0')}.png`,omitBackground:true});}
await b.close();})();
