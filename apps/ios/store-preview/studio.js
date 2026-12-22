const $=s=>document.querySelector(s)
const colors=[['Current','#1C754A'],['Mint','#34C759'],['Jade','#0B966A'],['Sage','#56816C'],['Teal','#00877F'],['Ink','#222222'],['Plain check','#222222'],['Airbnb red study','#FF385C'],['Notion blue study','#2383E2']]
const storeKey='post0.store.v1.'
const read=k=>localStorage.getItem(storeKey+k)||''
const write=(k,v)=>localStorage.setItem(storeKey+k,v)
let left=0,right=2,active=0
const label=n=>'ABCDEFGHIJ'[Math.floor(n/6)]+' · '+String(n%6+1).padStart(2,'0')
const fields=Array.from({length:sets.length*6},(_,i)=>'shot'+i)
function cards(){
 const mode=$('#scope').value, parent=$('#sets')
 parent.replaceChildren();parent.className=mode
 sets.forEach(([name,description,titles],s)=>{
  if(mode==="competitors"&&(s<3||s>6))return
  if(mode==="headlines"&&(s<7||s>8))return
  if(mode.length===1&&'abcdefghij'[s]!==mode)return
  const section=document.createElement('div');section.className='set'
  section.innerHTML='<div class="row"><h2><i>'+'ABCDEFGHIJ'[s]+'</i>'+name+'</h2><p>'+description+'</p></div><div class="grid"></div>'
  if(s>=3&&s<=6){
   const link=document.createElement('a')
   link.href='https://apps.apple.com/us/app/'+["buffer-plan-schedule-posts/id490474324","later-social-media-scheduler/id784907999","planoly-social-media-planner/id1014568284","metricool/id1072510529"][s-3]
   link.textContent='View reference ↗'
   link.target='_blank'
   section.querySelector('.row').append(link)
  }
  parent.append(section)
  titles.slice(0,mode==='covers'?1:mode==='first'?3:6).forEach((title,i)=>{
   const n=6*s+i,article=document.createElement('article')
   article.dataset.index=n
   article.innerHTML='<button aria-label="Enlarge '+label(n)+'"><canvas></canvas></button><textarea placeholder="Feedback" aria-label="Feedback '+label(n)+'"></textarea>'
   const area=article.querySelector('textarea')
   area.value=read(fields[n]);area.oninput=()=>write(fields[n],area.value)
   article.querySelector('button').onclick=()=>enlarge(n)
   section.querySelector('.grid').append(article);draw(article.querySelector('canvas'),s,i)
  })
 })
}
function enlarge(n){

 active=(n+fields.length)%fields.length;draw($('#large'),Math.floor(active/6),active%6,3);$('#name').textContent=label(active)
 if(!$('dialog').open)$('dialog').showModal()
}
function move(step){
 const visible=[...document.querySelectorAll('article')].map(a=>Number(a.dataset.index))
 enlarge(visible[(visible.indexOf(active)+step+visible.length)%visible.length])
}
$('#prev').onclick=()=>move(-1)
$('#next').onclick=()=>move(1)
$('#close').onclick=()=>$('dialog').close()
document.onkeydown=e=>{if($('dialog').open&&['ArrowLeft','ArrowRight'].includes(e.key))move(e.key==='ArrowLeft'?-1:1)}
$('#save').onclick=()=>$('#large').toBlob(blob=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Post0-'+label(active).replace(' · ','-')+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)})
$('#scope').onchange=cards
function check(n){
 const [name,color]=colors[n],div=document.createElement('div');div.className='sample'
 div.innerHTML='<b>'+name+'</b><canvas aria-label="'+name+' channel preview"></canvas>'
 const cv=div.querySelector('canvas');cv.width=1206;cv.height=2622;const g=cv.getContext('2d');g.scale(3,3);g.drawImage(images.connected,0,0,402,874)
 if(n!==0)for(const y of [360.5,437.3,513.9]){
  g.fillStyle='white';g.fillRect(340,y-11,22,22)
  const plain=n===6
  if(!plain){g.fillStyle=color;g.beginPath();g.arc(351,y,8.5,0,2*Math.PI);g.fill()}
  g.save();g.translate(351,y);if(plain)g.scale(1.55,1.55)
  g.strokeStyle=plain?color:'white';g.lineCap=g.lineJoin='round';g.lineWidth=1.65
  g.beginPath();g.moveTo(-3.2,0);g.lineTo(-.6,3);g.lineTo(3.4,-3.2);g.stroke();g.restore()
 }
 return div
}
function compare(){
 $('.phones').replaceChildren(check(left),check(right))
 document.querySelectorAll('#swatches button').forEach((b,i)=>b.setAttribute('aria-pressed',i===right))
 const channels=colors[right][1].slice(1).match(/../g).map(k=>parseInt(k,16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
 const contrast=1.05/(.05+.2126*channels[0]+.7152*channels[1]+.0722*channels[2])
 $('#contrast').textContent='Contrast on white · '+contrast.toFixed(2)+':1'+(contrast<3?' · Low contrast':'')
}
colors.forEach(([name,color],i)=>{
 const b=document.createElement('button')
 b.innerHTML='<svg viewBox="0 0 24 24">'+(i===6?'':'<circle cx="12" cy="12" r="11" fill="'+color+'"/>')+'<path d="M7.6 12.2l3 3.4 5.7-7" stroke="'+(i===6?color:'white')+'" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'+name+'<code>'+color+'</code>'
 $('#swatches').append(b);b.onclick=()=>{right=i;compare()}
})
$('#pin').onclick=()=>{left=right;compare()}
$('#swap').onclick=()=>{[left,right]=[right,left];compare()}
$('#notes').value=read('notes');$('#notes').oninput=()=>write('notes',$('#notes').value)
async function copy(){
 const notes=fields.map((k,i)=>read(k).trim()?label(i)+' · '+sets[Math.floor(i/6)][2][i%6].replace('\n',' ')+'\n'+read(k):'').filter(Boolean)
 if(!$('#checks').hidden||read('notes'))notes.push('Channel checks · '+colors[left].join(' ')+' vs '+colors[right].join(' ')+'\n'+read('notes'))
 const text=['Post0 iOS review',...notes].join('\n\n')
 if(!notes.length){$('#copy').textContent='No notes yet';setTimeout(()=>$('#copy').textContent='Copy feedback',1700);return}
 try{await navigator.clipboard.writeText(text);$('#copy').textContent='Copied';$('#status').textContent='Feedback copied.';setTimeout(()=>$('#copy').textContent='Copy feedback',1600)}catch{prompt('Copy your feedback',text)}
}
$('#copy').onclick=$('#copyBottom').onclick=copy
function route(){
 const checks=location.hash==='#checks'
 $('#store').hidden=checks;$('#checks').hidden=!checks
 document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash===(checks?'#checks':'#store')))
 if(checks)compare();else {
  $('#scope').value=location.hash==='#opening'?'j':location.hash==='#headlines'?'headlines':location.hash==='#competitors'?'competitors':'all'
  cards()
 }
 window.scrollTo(0,0)
}
ready.then(()=>{window.onhashchange=route;route()}).catch(e=>{$('#status').textContent='Could not load preview images.';console.error(e)})
