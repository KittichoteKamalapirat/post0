const platforms=['instagram','tiktok','youtube','facebook','threads','linkedin','x']
const subjects=['Lifestyle','Travel','Food','Beauty','Fitness','Gaming']
const screens=['live','calendar','compose','schedule','channels','done']
const images={}
const ready=Promise.all([...platforms,...subjects,...screens,'gull','connected','agenda','detail'].map(async key=>{
 const img=new Image()
 img.src=key==='gull'?'media/SeagullPoses.png':'media/'+key+(subjects.includes(key)?'.jpg':platforms.slice(0,3).includes(key)?'.svg':platforms.includes(key)?'.png':'.webp')
 await img.decode()
 if(key==='gull'){
  // Match SeagullMascot.flying and FlyingPoseMask in PostizRootView.
  const tile=Math.round(img.width/3),d=Math.round(tile*1.1)
  const pose=document.createElement('canvas')
  pose.width=pose.height=d
  const ctx=pose.getContext('2d'),h=tile*.85
  ctx.translate(0,(d-h)/2)
  ctx.beginPath()
  ctx.moveTo(0,0);ctx.lineTo(d,0);ctx.lineTo(d,h);ctx.lineTo(d*.1,h)
  ctx.lineTo(d*.1,h*.5);ctx.lineTo(0,h*.36);ctx.closePath();ctx.clip()
  ctx.drawImage(img,d/2-1.51*tile,h/2-.55*tile,3*tile,3*tile)
  images[key]=pose
  document.querySelector('header img').src=pose.toDataURL()
 }else images[key]=img
}))
const sets=[
 ['Studio','Quiet color, bold type, and the app up close.',[
 'One post.\nSeven platforms.','See your month\nat a glance.','Turn photos into\na carousel.','Pick the time.\nPost0 posts it.','Choose where\nto share.','See what\nwent live.']],
 ['Air Mail','Follow the seagull from creation to delivery.',[
 'Post once.\nReach seven.','Plan the\nwhole month.','Swipe through\nyour photos.','Schedule now.\nGo live later.','Pick your\nchannels.','Check every\ndelivery.']],
 ['Creator Diary','Creator photography with details pulled from the app.',[
 'One post,\nseven platforms.','A month\nin view.','Tell it in\nphotos.','Set a time.\nThen log off.','Your posts,\nyour channels.','See it\nlive.']],
 ['Social planner','Buffer-inspired pastels, tilted cover and floating platform icons.',[
 'One post.\nSeven social\nplatforms.','See your posts on\none calendar','Create a carousel\nfrom your photos','Schedule posts\nwith Post0 Pro','Connect your\nsocial accounts','Check what went\nlive on each channel']],
 ['Bold type','Later-inspired headlines, oversized details and playful stickers.',[
 'Post once.\nShow up on\nseven platforms.','See your\nwhole month\nin one place.','More photos.\nOne swipeable\npost.','Pick a time.\nLeave the rest\nto Post0 Pro.','Choose where\nyour next post\ngoes live.','See which\nposts made\nit out.']],
 ['Editorial','Planoly-inspired serif highlights and soft blue backgrounds.',[
 'One post,\nseven\nplatforms.','Your month,\nbeautifully\nplanned.','One story,\nmany\nphotos.','Your post,\nright on\ntime.','Your work,\nyour\nchannels.','See what’s\nalready\nlive.']],
 ['Color wave','Metricool-inspired color blocking with a continuous ribbon.',[
 'Write once.\nPublish across\nseven platforms.','See every post\non one calendar.','Turn a photo set\ninto a carousel.','Schedule ahead\nwith Post0 Pro.','Pick the channels\nfor each post.','Check what’s live\nacross accounts.']],
 ['Direct','What you can do with Post0.',[
 'One post.\nSeven platforms.','See your month\nat a glance.','Turn photos into\na carousel.','Choose when\nyour post goes live.','Pick where\nto post.','See what went\nlive and where.']],
 ['Creator problems','What gets in the way when you post across apps.',[
 'Still posting\napp by app?','Spot gaps in your\nposting schedule.','Pick your photos\njust once.','Post while\nyou sleep.','Stop switching\naccounts.','Did it go live\non TikTok?']],
 ['Opening lines','Same cover, six headlines. Pick the one that makes you want to swipe.',[
 'Still posting\napp by app?','One post.\nSeven platforms.','One post.\nAll your channels.','Schedule across\nyour socials.','Post to all your\naccounts at once.','Uploading that\nvideo again?']]
]
function draw(canvas,set,i,scale=1.5){
 canvas.width=440*scale;canvas.height=956*scale
 const c=canvas.getContext('2d',{alpha:false})
 c.scale(scale,scale)
 const box=(x,y,w,h,r,fill)=>{c.beginPath();c.roundRect(x,y,w,h,r);if(fill){c.fillStyle=fill;c.fill()}}
 function shade(blur=24,y=12,alpha=.18){c.shadowColor='rgba(15,23,33,'+alpha+')';c.shadowBlur=blur*scale;c.shadowOffsetY=y*scale}
 function isolated(fn){c.save();fn();c.restore()}
 function type(t,x,y,size,weight,color,align='left',family='"Helvetica Neue",Arial,sans-serif',spacing=-.05,width=388){
  c.font=weight+' '+size+'px '+family;c.fillStyle=color;c.textAlign=align;c.letterSpacing=spacing*size+'px';c.fillText(t,x,y,width)
 }
 function photo(key,x,y,w,h,r=0){
  const im=images[key],s=Math.max(w/im.width,h/im.height)
  isolated(()=>{box(x,y,w,h,r);c.clip();c.drawImage(im,x+(w-im.width*s)/2,y+(h-im.height*s)/2,im.width*s,im.height*s)})
 }
 function icon(name,x,y,d){
  isolated(()=>{shade(10,4,.15);box(x-d/2,y-d/2,d,d,d/2,'white')})
  const w=d*.59;isolated(()=>{box(x-w/2,y-w/2,w,w,w*.18);c.clip();c.drawImage(images[name],x-w/2,y-w/2,w,w)})
 }
 function logos(y){platforms.forEach((name,j)=>icon(name,49+j*57,y,50))}
 function device(key,x,y,w,deg=0){
  isolated(()=>{
   c.translate(x,y);c.rotate(deg*Math.PI/180);c.scale(w/402,w/402)
   isolated(()=>{shade(36,18,.26);box(-201,0,402,859,63,'#898989')})
   box(-199,2,398,855,61,'#161616')
   isolated(()=>{box(-191,10,382,839,54);c.clip();c.drawImage(images[key],-191,10,382,839)})
   box(-52,23,104,28,16,'#070707')
  })
 }
 function cut(key,top,bottom,x,y,w,rotate=0,left=0,right=402){
  const img=images[key],s=img.width/402,h=w*(bottom-top)/(right-left)
  isolated(()=>{c.translate(x,y);c.rotate(rotate*Math.PI/180)
   isolated(()=>{shade(28,13,.23);box(-w/2,-3,w,h+6,21,'#fff')})
   box(-w/2,0,w,h,19);c.clip()
   c.drawImage(img,left*s,top*s,(right-left)*s,(bottom-top)*s,-w/2,0,w,h)
  })
 }
 function drawGull(...args){
  isolated(()=>{c.globalCompositeOperation='multiply';c.drawImage(images.gull,...args)})
 }
 const lines=sets[set][2][i].split('\n')
 if(set===9)i=0
 if(set>=3&&set<=6){
  const ink='#191820',key=screens[i]
  function panel(x,y,w,deg=0){
   isolated(()=>{c.translate(x,y);c.rotate(deg*Math.PI/180)
    const h=w*874/402
    isolated(()=>{shade(25,12,.21);box(-w/2-2,-2,w+4,h+4,w*.093,ink)})
    box(-w/2,0,w,h,w*.09);c.clip();c.drawImage(images[key],-w/2,0,w,h)
   })
  }
  if(set===3){
   box(0,0,440,956,0,['#bdf1ae','#ffbcb2','#d3c3ff','#fbefd7','#ade0ff','#ffe69d'][i])
   lines.forEach((t,j)=>type(t,i?220:24,(i?86:92)+j*(i?48:68),i?44:66,500,ink,i?'center':'left','"Avenir Next",Arial',-.055))
   if(!i){
    panel(181,356,395,-14)
    ;[[40,320],[147,291],[278,267],[402,325],[397,489],[34,622],[67,829]].forEach(([x,y],j)=>icon(platforms[j],x,y,59))
   }else{
    panel(220,188,329)
    if(i===4)logos(327)
    if(i===5)cut('live',188,318,220,724,357,-4,16,386)
   }
  }else if(set===4){
   box(0,0,440,956,0,'#fff9ef')
   isolated(()=>{c.translate(220,779);c.rotate(i%2?.42:-.42);box(-410,-164,820,660,0,'#7351f4')})
   lines.forEach((t,j)=>type(t,220,100+j*54,56,950,'#0d0b0b','center','"Avenir Next","Arial Black",Arial',-.06))
   panel(220,317,352)
   if(i===0){logos(315);cut('done',348,596,220,573,382,-4,19,383)}
   if(i===1)cut('agenda',235,452,220,677,389,3,18,384)
   if(i===2)for(let j=0;j<3;j++)isolated(()=>{c.translate(91+j*129,794);c.rotate((j-1)*.13);shade();box(-70,-86,140,172,16,'white');c.shadowColor='transparent';photo(['Travel','Food','Lifestyle'][j],-65,-81,130,162,12)})
   if(i===3)cut('schedule',337,772,220,470,366,-3,18,384)
   if(i===4)cut('channels',255,814,220,351,373,0,14,388)
   if(i===5)drawGull(247,731,178,178)
   if(i!==0)icon(['','instagram','tiktok','youtube','linkedin','threads'][i],i%2?369:71,318,81)
  }else if(set===5){
   const g=c.createLinearGradient(0,0,440,956);g.addColorStop(0,'#465f98');g.addColorStop(1,'#9fbde8');box(0,0,440,956,0,g)
   lines.forEach((t,j)=>{
    if(j===1){c.font='italic 51px Georgia,serif';c.letterSpacing='0px';let w=c.measureText(t).width+28;box(220-w/2,102,w,62,2,'#fffaf0')}
    type(t,220,88+j*61,51,j===1?'italic 400':400,j===1?'#334668':'white','center','Georgia,serif',-.035)
   })
   type(['CROSS-POST WITH POST0','CONTENT CALENDAR','PHOTO CAROUSELS','SCHEDULING WITH PRO','PICK YOUR ACCOUNTS','PUBLISHING HISTORY'][i],220,260,14,600,'white','center','Arial',.15)
   device(key,220,321,364)
   if(!i){box(12,426,416,73,18,'white');logos(462)}
   if(i===1)cut('agenda',235,452,220,715,389,0,18,384)
   if(i===4)cut('connected',323,552,220,372,390,0,22,380)
   if(i===5)cut('live',188,318,220,789,390,0,16,386)
  }else{
   const bg=['#271a30','#fd90ce','#655de7','#e5ff53','#271a30','#fd90ce'][i],fg=[0,2,4].includes(i)?'white':ink,accent=fg==='white'?'#e5ff53':'#442a95'
   box(0,0,440,956,0,bg)
   type('Post0',28,63,34,850,fg)
   lines.forEach((t,j)=>type(t,27,134+j*45,44,j?750:400,j?accent:fg))
   for(let x=-12;x<459;x+=15)isolated(()=>{const a=(x/440+i)*Math.PI;c.translate(x,337+51*Math.sin(a));c.rotate(.36*Math.cos(a));box(-5,-48,10,96,1,accent)})
   device(key,220,324,360)
   if(!i){box(12,409,416,70,18,"white");logos(444)}
   if(i===4)cut('channels',255,814,220,369,368,0,14,388)
  }
  return
 }
 if(set===0||set>=7){
  box(0,0,440,956,0,'#faf9f5')
  for(const [x,y,r,color] of [[40,60,405,['#c3dafa','#cceddf','#ffddc0','#dfd6fc','#f9cfba','#c1ebd6'][i]],[412,845,550,['#f7cab9','#c4dafa','#fbd4e5','#b6defa','#ffe0a4','#eae1a9'][i]]]){
   let g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,color+'00');box(0,0,440,956,0,g)
  }
  if(set>=7){
   const bird=(x,y,d)=>isolated(()=>{drawGull(x-d/2,y-d/2,d,d)})
   lines.forEach((t,j)=>type(t,220,102+j*59,57,750,'#191919','center'))
   if(i===0){
    isolated(()=>{
     c.strokeStyle='#42557770';c.lineWidth=2.5;c.setLineDash([5,10]);c.lineCap='round'
     c.beginPath();c.moveTo(-10,307);c.bezierCurveTo(80,323,99,206,48,235);c.bezierCurveTo(8,271,101,345,169,287);c.stroke()
    })
    bird(218,255,187)
    logos(375)
    device('live',220,430,385)
   }else if(i===4){
    cut('channels',255,814,220,226,366,0,14,388)
    bird(338,854,153)
   }else{
    device(screens[i],220,224,383)
    if(i===1)cut('agenda',235,452,220,676,378,-3,18,384)
    if(i===3)bird(346,830,146)
   }
   return
  }
  type(['POST0','CALENDAR','CAROUSELS','SCHEDULING  ·  PRO','CHANNELS','PUBLISHED'][i],220,69,15,700,'#454742','center','Arial',.16)
  lines.forEach((line,j)=>type(line,220,142+j*55,54,750,'#181917','center'))
  if(!i)logos(261)
  if(i!==4)device(screens[i],220,i===0?326:265,376)
  if(i===4){cut('channels',255,812,220,270,376,0,15,387);logos(891)}
  if(i===1)cut('agenda',235,452,220,690,369,-3,18,384)
  if(i===5)cut('live',188,318,220,780,367,2,16,386)
 }else if(set===1){
  const sky=c.createLinearGradient(0,0,0,956);sky.addColorStop(0,'#0443c6');sky.addColorStop(1,'#1276ef');box(0,0,440,956,0,sky)
  const yellow='#ffdf63',inv=i===2||i===4
  isolated(()=>{c.setLineDash([6,12]);c.lineCap='round';c.lineWidth=3;c.strokeStyle=yellow;c.beginPath();c.moveTo(-5,555);c.bezierCurveTo(170,i%2?925:235,255,i%2?180:855,445,555);c.stroke()})
  if(!i){
   drawGull(20,260,248,248)
   platforms.forEach((n,j)=>icon(n,215+Math.cos((j-3)*.39)*160,467+Math.sin((j-3)*.39)*158,56))
   device('live',203,655,355,-6)
  }else if(inv){
   device(screens[i],219,i===4?-167:-54,357,i===4?4:-4)
  }else{
   device(screens[i],219,290,364,i===3?4:-4)
   if(i===1)cut('agenda',235,452,220,685,370,3,18,384)
   if(i===5)drawGull(250,685,176,176)
  }
  const y=inv?805:105
  lines.forEach((t,j)=>type(t,25,y+j*62,62,900,j?yellow:'white','left','"Avenir Next",Arial,sans-serif',-.064))
  if(i===3)type('POST0 PRO',29,221,15,800,'white','left','Arial',.15)
 }else{
  photo(subjects[i],0,0,440,956)
  const g=c.createLinearGradient(0,0,0,956);g.addColorStop(0,'#000000aa');g.addColorStop(.36,'#00000000');g.addColorStop(.56,'#0000001f');g.addColorStop(1,'#000000b0');box(0,0,440,956,0,g)
  type(['POST0','CALENDAR','CAROUSELS','POST0 PRO','CHANNELS','PUBLISHED'][i],27,56,15,700,'white','left','Arial',.17)
  lines.forEach((t,j)=>type(t,24,135+j*64,j?70:66,j?'italic 500':'750',j?'#fff3be':'white','left',j?'Georgia,serif':'"Helvetica Neue",Arial',-.056))
  if(i===0){logos(572);cut('done',347,597,220,644,382,-3,18,385)}
  if(i===1)device('calendar',228,454,362,7)
  if(i===2)device('compose',212,446,351,-7)
  if(i===3)cut('schedule',337,772,220,414,370,-3,18,384)
  if(i===4)cut('channels',255,814,220,355,346,3,14,388)
  if(i===5)cut('live',188,741,220,362,376,-3,13,389)
 }
}
