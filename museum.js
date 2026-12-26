/* 黄苗子艺术馆 · 仅从专用资源桶读取已发布的场景数据。 */
(async()=>{
'use strict';
const base='https://huangmiaozi.cn-nb2.rains3.com/';
const home='https://misaka16180.github.io/huang-miaozi-art-museum/';
const guide=document.querySelector('#loadmsg'),meter=document.querySelector('#load b');
function message(title,body,link){
 const pane=document.getElementById('load');
 pane.replaceChildren();
 const heading=document.createElement('h2'),small=document.createElement('p'),a=document.createElement('a');
 heading.textContent=title;small.textContent=body;a.textContent=link?'进入艺术馆 ↗':'重新加载';a.href=home+location.hash;
 if(link){a.target='_blank';a.rel='noopener'}
 pane.append(heading,small,a);pane.classList.add('notice');
}
if(self!==top||location.origin!==new URL(home).origin){
 message('黄苗子艺术馆','请在艺术馆的独立页面中参观。',true);
 return
}
if(!window.DecompressionStream||!window.createImageBitmap){
 message('请使用新版浏览器','请用新版 Chrome、Edge 或 Safari 打开艺术馆，确保已开启图形加速。');
 return
}
const pending=new Map(),sleep=ms=>new Promise(r=>setTimeout(r,ms));
// The byte counter includes compressed scene resources, including local cache hits.
const $id=x=>document.getElementById(x),kb=n=>n<1000000?(n/1e3).toFixed(0)+' KB':(n/1e6).toFixed(1)+' MB';
const indexFile=["med6765729bb2c-0817.bin", "pPuyegRXeRQ2TZpE7vN0Pcx+pvdpmGUEKmOW3LA2Jhk=", 121497],deviceFile=["rig-ad79974431928de7.bin", "rXmXRDGSjedSYGQyhUVHj5Zl70VQ2TvCdzLeMkaj3WI=", 7048];
let totalRead=0,completed=0,batch=new Map(),first=true,scheduled=false,entered=false,hideTimer,blinkTimer,shown=false;
function schedule(){
 if(!scheduled){scheduled=true;requestAnimationFrame(paintStatus)}
}
function setGroup(k){
 if(k==='index'||k==='rig')return '场景索引';
 if(/^light|^z/.test(k))return '环境光影';
 if(/^original/.test(k))return '画心底图';
 if(/^art/.test(k))return '作品预览';
 if(/^mini/.test(k))k=k.slice(4);
 if(k==='ground'||k==='g0')return '石材地坪';
 if(/^k[0-3]$/.test(k))return '入口石雕';
 if(k==='m0'||k==='slips')return '书画与展签';
 if(k==='m1')return '材质纹理';
 if(/^tree/.test(k))return '庭院树冠';
 if(/^y/.test(k))return '庭院与回廊';
 return ({g1:'长墙书画',g2:'窗廊与展柱',g3:'尽端书法墙',g4:'中厅展板',g5:'序厅展墙',g6:'报告席与书案',g7:'窗边茶几',g8:'器物与柜架',g9:'入口门窗',g12:'开馆海报',g13:'木格栅与灯具'})[k]||'场景细节'
}
function track(k,file){
 const name=file[0];
 if(!batch.has(name))batch.set(name,{key:k,group:setGroup(k),received:0,len:file[2],state:0});
 return batch.get(name)
}
function paintStatus(){
 scheduled=false;
 if(!batch.size)return;
 const all=[...batch.values()],len=all.reduce((s,p)=>s+p.len,0),got=all.reduce((s,p)=>s+p.received,0),done=all.filter(p=>p.state===2).length;
 const pending=all.filter(p=>p.state===1).sort((a,b)=>b.len-a.len);
 const name=(pending[0]||all.find(p=>!p.state))?.group;
 const failed=all.some(p=>p.state===3);
 if(first){
  if($id('load').classList.contains('notice'))return;
  const pct=entered?100:firstPlan?Math.min(99,Math.floor(got/len*100)):0;
  $id('percentage').textContent=pct;
  meter.style.width=pct+'%';
  guide.textContent=entered?'可以进入':failed?'部分资源未能读取':name?'载入'+name:'生成首帧';
  $id('transfer').textContent=kb(got)+(firstPlan?' / '+kb(len):'');
  $id('partNo').textContent=firstPlan?done+' / '+all.length+' 项':'校验目录';
  for(const el of document.querySelectorAll('#pipeline span')){
   const ids=all.filter(p=>p.stage===el.dataset.key);
   el.dataset.state=ids.length&&ids.every(p=>p.state===2)?'ok':ids.some(p=>p.state)?'now':'';
  }
 }else{
  const el=$id('stream');
  if(!pending.length&&!shown&&!failed){batch.clear();clearTimeout(blinkTimer);blinkTimer=null;return}
  if(!shown&&!failed){if(!blinkTimer)blinkTimer=setTimeout(()=>{blinkTimer=null;if(batch.size){shown=true;schedule()}},180);return}
  el.hidden=false;
  const over=!pending.length;
  $id('streamZone').textContent=$id('zone').textContent;
  $id('streamName').textContent=over?(failed?'部分细节读取失败':'细节已就绪'):(name||'细节');
  $id('streamSize').textContent=over&&!failed?kb(got):kb(got)+' / '+kb(len);
  $id('streamBar').style.width=(got/len*100)+'%';
  clearTimeout(hideTimer);
  if(over){batch.clear();hideTimer=setTimeout(()=>{el.hidden=true;shown=false},failed?3600:900)}
 }
}
let firstPlan=false;
const flow=window.flow={
 plan(groups){
  for(const [stage,ids] of Object.entries(groups))for(const k of ids)track(k,filesIndex[k]).stage=stage;
  firstPlan=true;schedule()
 },
 finish(){
  entered=true;paintStatus();first=false;
  for(const [key,a]of batch)if(a.state!==1)batch.delete(key);
  schedule()
 },
 canRefine(k){const n=filesIndex['original'+k]?.[2];return n>0&&n<=5100000},
 size(k){return kb(filesIndex[k]?.[2]||0)},
 stats(){return kb(totalRead)+' · '+completed+' 项'}
};
let filesIndex;
// This database belongs only to the museum. AES keys stay in the browser's key store
// as non-extractable CryptoKey objects. Each authenticated payload binds the content digest.
const vault=window.sceneCache=(()=>{
 const domain='hmz-roam-2',enc=new TextEncoder();
 let db,key,saved=0,found=0,hits=0,generation=0,sticky=false,mode='开启中',writing=0,used=new Map();
 const active=new Set();
 const total=460*1024*1024;
 const changed=()=>{window.dispatchEvent(new Event('cachechange'));const badge=$id('localRead');if(badge)badge.textContent=hits?'本地命中 '+kb(found):mode==='不可用'?'仅在线读取':'本地加密缓存'};
 const result=q=>new Promise((resolve,reject)=>{q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});
 const ended=t=>new Promise((resolve,reject)=>{t.oncomplete=resolve;t.onabort=()=>reject(t.error||Error('存储已取消'))});
 const limited=(p,ms)=>new Promise((resolve,reject)=>{
  let clock=setTimeout(()=>reject(Error('缓存超时')),ms);
  p.then(v=>{clearTimeout(clock);resolve(v)},e=>{clearTimeout(clock);reject(e)})
 });
 const read=(s,id)=>result(db.transaction(s).objectStore(s).get(id));
 async function init(){
  const op=indexedDB.open(domain,1);
  op.onupgradeneeded=()=>{
   const d=op.result;d.createObjectStore('keys');d.createObjectStore('data');d.createObjectStore('lengths')
  };
  db=await result(op);
  db.onversionchange=()=>{db.close();mode='不可用';changed()};
  key=await read('keys','device');
  if(!key){
   const fresh=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
   const t=db.transaction('keys','readwrite'),s=t.objectStore('keys'),q=s.get('device');
   q.onsuccess=()=>{if(!q.result)s.put(fresh,'device')};
   await ended(t);
   key=await read('keys','device')
  }
  if(!key||key.extractable||key.algorithm.name!=='AES-GCM')throw Error('密钥存储不可用');
  const store=db.transaction('lengths').objectStore('lengths');
  const [keys,sizes]=await Promise.all([result(store.getAllKeys()),result(store.getAll())]);
  keys.forEach((k,i)=>{used.set(k,sizes[i]);saved+=sizes[i]});
  mode='已启用';
  navigator.storage?.persisted?.().then(v=>{sticky=v;changed()}).catch(()=>{});
  changed();return true
 }
 const ready=limited(init(),2300).catch(()=>{mode='不可用';changed();return false});
 function params(id,iv){return {name:'AES-GCM',iv,additionalData:enc.encode(domain+'|'+id),tagLength:128}}
 async function erase(id){
  const t=db.transaction(['data','lengths'],'readwrite');
  for(const k of ['data','lengths'])t.objectStore(k).delete(id);
  await ended(t);saved-=used.get(id)||0;used.delete(id)
 }
 async function get(file){
  const [,id,n]=file;
  if(!(await ready)||!used.has(id))return null;
  try{
   const q=await limited(read('data',id),1800);
   if(!q){saved-=used.get(id)||0;used.delete(id);return null}
   const plain=await crypto.subtle.decrypt(params(id,q.iv),key,q.cipher);
   if(plain.byteLength!==n)throw Error('缓存文件长度异常');
   hits++;found+=n;changed();return new Uint8Array(plain)
  }catch(e){
   if(e.name==='OperationError')try{await erase(id)}catch{}
   return null
  }
 }
 async function put(file,bytes){
  const id=file[1],epoch=generation,n=file[2];
  if(!(await ready)||used.has(id)||active.has(id)||epoch!==generation)return;
  if(saved+n>total){mode='空间已满';changed();return}
  active.add(id);writing++;
  try{
   const iv=crypto.getRandomValues(new Uint8Array(12));
   const cipher=await crypto.subtle.encrypt(params(id,iv),key,bytes);
   if(epoch!==generation)return;
   const t=db.transaction(['data','lengths'],'readwrite');
   t.objectStore('data').put({iv,cipher},id);t.objectStore('lengths').put(n,id);
   await ended(t);
   if(epoch===generation){used.set(id,n);saved+=n;mode='已启用'}
  }catch(e){mode=e.name==='QuotaExceededError'?'本机空间不足':'暂不能写入'}
  finally{active.delete(id);writing--;changed()}
 }
 async function clear(){
  if(!await ready)return false;
  generation++;
  const t=db.transaction(['data','lengths'],'readwrite');
  t.objectStore('data').clear();t.objectStore('lengths').clear();await ended(t);
  saved=hits=found=0;used.clear();mode='已启用';changed();return true
 }
 async function persist(){
  if(navigator.storage?.persist)sticky=await navigator.storage.persist();
  changed();return sticky
 }
 function keep(files){
  const ids=new Set(files.map(f=>f[1]));
  ready.then(ok=>{if(ok)for(const id of used.keys())if(!ids.has(id))erase(id).catch(()=>{})})
 }
 return {get,put,clear,persist,keep,stats:()=>({mode,sticky,saved:kb(saved),found:kb(found),hits,entries:used.size,writing})}
})();

async function request(file,key){
 const rec=track(key,file);rec.state=1;
 if(!first)clearTimeout(hideTimer);
 schedule();
 const [name,hash,len]=file;
 const local=await vault.get(file);
 if(local){completed++;totalRead+=len;rec.received=len;rec.state=2;schedule();return local}
 const url=base+name;
 for(let n=0;n<3;n++){
  const ctl=new AbortController(),cancel=setTimeout(()=>ctl.abort(),Math.max(25000,Math.round(len/95)));
  try{
   const res=await fetch(url,{referrerPolicy:'strict-origin',credentials:'omit',mode:'cors',
    cache:'no-store',signal:ctl.signal});
   if(!res.ok)throw Object.assign(Error('资源未能读取 ('+res.status+')'),{status:res.status});
   const data=new Uint8Array(len);let offset=0;
   if(res.body){
    const reader=res.body.getReader();
    while(true){
     const part=await reader.read();if(part.done)break;
     data.set(part.value,offset);offset+=part.value.byteLength;
     rec.received=Math.max(rec.received,offset);schedule()
    }
   }else{const blob=await res.arrayBuffer();offset=blob.byteLength;data.set(new Uint8Array(blob))}
   if(offset!==len)throw Error('资源大小有误');
   const digest=await crypto.subtle.digest('SHA-256',data);
   if(btoa(String.fromCharCode(...new Uint8Array(digest)))!==hash)throw Error('资源完整性校验未通过');
   vault.put(file,data).catch(()=>{});
   completed++;totalRead+=len;rec.received=len;rec.state=2;schedule();
   return data
  }catch(e){
   if(n===2||e.status===403||e.status===404){rec.state=3;schedule();throw e}
   await sleep((n+1)*600+Math.random()*180);
  }finally{clearTimeout(cancel)}
 }
}
try{
 const unpack=async(file,key)=>new Response(new Blob([await request(file,key)]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
 const [data,devices]=await Promise.all([unpack(indexFile,'index'),unpack(deviceFile,'rig')]);
 window.SYS=devices;
 const files=filesIndex=data.objects;
 vault.keep([indexFile,deviceFile,...Object.values(files)]);
 // Never weld backboards with their frames. All articulated groups use their exact vertex order.
 for(const k of ['g4',...Object.keys(SYS.parts)])delete data.LOW.meshes[k];
 data.FLOOR.items.find(a=>a.k==='L04'&&a.kind==='label').pos[1]-=.067;
 for(const k of ['MUSEUM','SLIPS','CAMPUS','FLOOR','LOW'])window[k]=data[k];
 window.PORTABLE=false;
 window.assetURL=k=>base+files[k][0];
 window.binary=k=>{
  if(!pending.has(k)){
   const p=request(files[k],k).finally(()=>pending.delete(k));
   pending.set(k,p);
  }
  return pending.get(k)
 };
 guide.textContent='整理分区';
 /* Real hinge and optical axes in metres. The state here is local to this visit. */
(()=>{
'use strict';
const {lights,windows,pivots}=SYS;
const controls={
 gallery:[100,4000,96,100,100,100,100],
 reading:[116,4800,67,105,105,104,72],
 dusk:[102,3050,26,98,78,108,36],
 night:[86,3450,0,100,75,115,0],
 sun:[0,5300,100,100,100,100,100]
};
const defaults=()=>({
 env:controls.gallery.slice(),preset:'gallery',watts:lights.map(()=>100),mode:'auto',
 sash:windows.map(()=>0),cab:[0,0],ac:[0,0,0,0,0,0],tv:false,slide:'P4f2',
 drawing:0,torch:0
});
const state=defaults(),angles=new Float32Array(pivots.flat()),values=state.env.slice();
const response=new Float32Array(lights.length).fill(1);
const order=lights.map((_,i)=>i).sort((a,b)=>lights[a][4]-lights[b][4]);
const lut=new Float32Array(256*12);
for(let row=0;row<52;row++){
 const first=order.findIndex(i=>lights[i][4]>=row-2.68),end=order.findIndex(i=>lights[i][4]>row+3.68);
 lut[row*12+8]=first<0?order.length:first;lut[row*12+9]=end<0?order.length:end
}
let refresh=true,trip=0,fanTime=0;
angles[7]=1.5095;angles[11]=-1.5095;
function tick(dt,eye){
 let changed=false,lit=false;
 function ease(a,b,s=8,epsilon=.001){
  if(a===b)return a;changed=true;
  return Math.abs(a-b)<epsilon?b:a+(b-a)*(1-Math.exp(-s*dt))
 }
 const dx=Math.abs(eye[0]-3.7372),dz=Math.abs(eye[2]-44.7534);
 const auto=state.mode==='auto';
 if(auto&&dx<2.25&&dz<2.38)trip=.93;
 else trip=auto?Math.max(0,trip-dt):0;
 // A user already in the clear opening is protected even in manual mode.
 const open=state.mode==='open'||trip>0||dx<1.85&&dz<.205;
 const target=open?0:1.5095;
 const old=angles[7],now=angles[7]=Math.fround(old+Math.sign(target-old)*Math.min((open?2.1:1.45)*dt,Math.abs(target-old)));
 angles[11]=-now;
 if(old!==now)changed=true;
 room.beam=ease(room.beam,state.torch*.01,20,.005);
 for(let i=0;i<7;i++)values[i]=ease(values[i],state.env[i],12,.07);
 for(let i=0;i<lights.length;i++){
  const goal=state.watts[i]*values[0]*values[3+lights[i][1]]*.000001;
  if(Math.abs(response[i]-goal)<.000001)continue;
  response[i]=ease(response[i],goal,14,.002);lit=true
 }
 const turn=(i,a)=>{const k=i*4+3;if(Math.abs(angles[k]-a)>1e-6)angles[k]=ease(angles[k],a,7)};
 state.sash.forEach((n,i)=>turn(3+i,n*Math.PI/180*(i%2?-1:1)));
 state.cab.forEach((n,i)=>turn(21+i,n*1.473*(i?1:-1)));
 fanTime+=dt;
 state.ac.forEach((level,i)=>{
  const a=level===2?.64+.44*Math.sin(fanTime*1.55+i):level===1?.72:0;
  for(let j=0;j<4;j++){
   const id=i*4+23+j;
   if(level!==2||Math.hypot(eye[0]-pivots[id][0],eye[2]-pivots[id][2])<7)turn(id,a*(j<2?1:-1))
  }
 });
 for(let j=0;j<3;j++)turn(48+j,(state.env[3+j]&&state.env[0]?1:-1)*.085);
 if(lit||refresh){
  order.forEach((i,r)=>{
   const [,group,x,y,z,a,b,c]=lights[i];
   lut.set([x,y,z,response[i],a,b,c,group],r*12);
   lut[(i+60)*12+8]=r;
   lut[(i+60)*12+10]=response[i];lut[(i+60)*12+11]=group;
  });
  room.version++;refresh=false
 }
 return changed
}
window.room={state,beam:0,angles,defaults,controls,values,lut,version:0,tick,response};
})();
;
/* Museum walk • WebGL 2 deferred renderer. metre coordinates match the native study. */
(()=>{
'use strict';
window.HMZ={data:MUSEUM};

async function bytes(path,k){
 if(k.endsWith('.lite'))return binary('light'+k.slice(0,-5));
 return binary(path.startsWith('z/')?'z'+k:k)
}
async function get(k,p=''){
 const stream=new Blob([await bytes(p+k,k)]).stream().pipeThrough(new DecompressionStream('gzip'));
 return new Uint8Array(await new Response(stream).arrayBuffer())
}
const geoV=`#version 300 es
layout(location=0) in vec3 xyz;
layout(location=1) in vec3 norm;
layout(location=2) in float material;
layout(location=3) in vec3 rgb;
layout(location=4) in float pick;
layout(location=5) in vec2 tex;
uniform vec3 eye,rt,up,fw,origin,span;
uniform vec2 tang;
out vec3 N,C;
out vec2 U;
layout(location=6) in float part;
uniform vec4 rig[51];
mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
void movePart(inout vec3 P,inout vec3 n){
 int i=int(part);
 if(i<=0||i>=51||i==47)return;
 vec4 q=rig[i];
 if(i<=2){P.x+=q.w;return;}
 vec3 t=P-q.xyz;mat2 r=turn(q.w);
 if(i<=22){t.xz=r*t.xz;n.xz=r*n.xz;}
 else if((i<=46&&i%2==1)||(i>=48&&i!=50)){t.yz=r*t.yz;n.yz=r*n.yz;}
 else{t.xy=r*t.xy;n.xy=r*n.xy;}
 P=t+q.xyz;
}
flat out vec3 info;
void main(){
 vec3 P=origin+xyz*span,n=norm;movePart(P,n);vec3 p=P-eye;float z=dot(p,fw);
 gl_Position=vec4(vec2(dot(p,rt),dot(p,up))/tang,1.00125078*z-.10006254,z);
 N=n;C=rgb;U=tex*(material>=5.?1./4095.:1.);info=vec3(material,pick,part);if(part==47.)U=vec2((4.7625-P.x)/1.904,(2.1995-P.y)/1.072);
}`;
const geoF=`#version 300 es
precision highp float;
in vec3 N,C;in vec2 U;
flat in vec3 info;uniform float displayRatio;uniform sampler2D displayArt;
uniform sampler2D art,wood,slips,focusArt,signs;
uniform float fullArt;
uniform vec4 crop;
layout(location=0)out vec4 albedo;
layout(location=1)out vec4 normal;
void main(){
 vec3 n=normalize(N);vec2 en=n.xy/(abs(n.x)+abs(n.y)+abs(n.z)+.000001);
 if(n.z<0.)en=(1.-abs(en.yx))*mix(vec2(-1.),vec2(1.),step(vec2(0.),en));
 vec3 c=C;
 int m=int(round(info.x));
 if(m==1){
  if(abs(info.y-fullArt)<.2){
   vec2 q=(U-crop.xy)/crop.zw;
   vec2 dim=vec2(textureSize(focusArt,0));
   vec2 px=1.42/dim;
   c=texture(focusArt,q,-.59).rgb;
   // A small bounded luminance correction for the optical and mip filters.
   // This only affects the wall preview, never the archival image in the reader.
   vec3 surround=.25*(texture(focusArt,q+px,-.59).rgb+texture(focusArt,q-px,-.59).rgb+
    texture(focusArt,q+vec2(px.x,-px.y),-.59).rgb+texture(focusArt,q+vec2(-px.x,px.y),-.59).rgb);
   float roll=1.-smoothstep(1.6,4.,max(length(dFdx(q)*dim),length(dFdy(q)*dim)));
   float d=dot(c-surround,vec3(.25,.62,.13));
   c+=roll*clamp(.59*d,-.056,.056)*smoothstep(.005,.035,abs(d));
  }
  else c=texture(art,U,-.38).rgb;
 }
 if(m==2)c*=texture(wood,U,-.25).rgb;
 if(m==3)c=texture(slips,U,-.5).rgb;
 if(m==18)c=texture(signs,U,-.15).rgb;
 if(m==4)c*=mix(1.,.56,U.x);
 int type=m;
  if(info.z>=316.)type=27;
  if(info.z==47.&&displayRatio>0.){
   vec2 q=(U-.5)*max(vec2(1.),vec2(1.776/displayRatio,displayRatio/1.776))+.5;
   vec3 sampleColor=texture(displayArt,clamp(q,vec2(0.),vec2(1.))).rgb;
   c=any(greaterThan(abs(q-.5),vec2(.5)))?vec3(.031,.043,.052):sampleColor;
   type=26;
  }
  albedo=vec4(c,float(type)/255.);
 normal=vec4(en*.5+.5,info.y/255.,mod(info.z,256.)/255.);
}`;
// Use the same rig for glass, frame and handle. Depth comes from the opaque pass.
const glassV=`#version 300 es
layout(location=0) in vec3 xyz;
layout(location=1) in vec3 norm;
layout(location=5) in vec2 tex;
uniform vec3 eye,rt,up,fw;
uniform vec2 tang;
layout(location=6) in float part;
uniform vec4 rig[51];
mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
void movePart(inout vec3 P,inout vec3 n){
 int i=int(part);
 if(i<=0||i>=51||i==47)return;
 vec4 q=rig[i];
 if(i<=2){P.x+=q.w;return;}
 vec3 t=P-q.xyz;mat2 r=turn(q.w);
 if(i<=22){t.xz=r*t.xz;n.xz=r*n.xz;}
 else if((i<=46&&i%2==1)||(i>=48&&i!=50)){t.yz=r*t.yz;n.yz=r*n.yz;}
 else{t.xy=r*t.xy;n.xy=r*n.xy;}
 P=t+q.xyz;
}
out vec2 U;out vec3 N,D;flat out float tag;
void main(){
 vec3 P=xyz,n=norm;movePart(P,n);D=P-eye;N=n;U=tex;tag=part;
 float z=dot(D,fw);
 gl_Position=vec4(vec2(dot(D,rt),dot(D,up))/tang,1.00125078*z-.10006254,z);
}`;
const glassF=`#version 300 es
precision highp float;
in vec2 U;in vec3 N,D;flat in float tag;
uniform sampler2D zTex;
uniform vec2 px;
uniform float daylight;
uniform int pickGlass;
layout(location=0)out vec4 result;layout(location=1)out vec4 which;
void main(){
 if(pickGlass==1){which=vec4(0.,0.,0.,tag/255.);return;}
 if(gl_FragCoord.z>texelFetch(zTex,ivec2(gl_FragCoord.xy),0).x+.000001)discard;
 vec3 V=normalize(D);float f=pow(1.-abs(dot(N,V)),4.);
 vec3 R=reflect(V,N);
 vec2 a=min(U,1.-U);
 float rim=1.-smoothstep(0.,.004,min(a.x,a.y));
 float shine=smoothstep(.55,.94,sin(dot(normalize(R),vec3(4.9,3.8,.15))+1.75));
 float sky=smoothstep(-.39,.62,R.y);
 vec3 col=mix(vec3(.19,.30,.33),vec3(.90,.963,1.),sky*.75+shine*.25);
 result=vec4(col*(.4+.6*daylight),.069+.22*f+.05*shine+.42*rim);
}`;
const quad=`#version 300 es
out vec2 uv;
void main(){
 uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 gl_Position=vec4(uv*2.-1.,0.,1.);
}`;
const lighting=`#version 300 es
precision highp float;
precision highp sampler2DArray;
precision highp usampler2DArray;
in vec2 uv;
out vec4 result;
uniform sampler2D baseTex,normTex,zTex,paving,skyLight,campusPrint;
uniform sampler2DArray light;
uniform usampler2DArray shadow;
uniform vec4 probe[5];
uniform vec3 eye,rt,up,fw;
uniform vec2 tang,px;
uniform int views;
uniform float picked;
float viewz(vec2 q){return .05003127/(1.00062539-texture(zTex,q).r);}
vec2 sphere(vec3 d){
 return vec2(.5+.159154943*atan(d.x,-d.z),.5-.318309886*atan(d.y,max(.00001,length(d.xz))));
}
vec2 testShadow(vec3 d,int i){
 vec3 a=abs(d);vec3 s;int face;
 if(a.x>=max(a.y,a.z)){face=d.x>0.?0:1;s=d.yzx;}
 else if(a.y>=a.z){face=d.y>0.?2:3;s=d.zxy;}
 else{face=d.z>0.?4:5;s=d.xyz;}
 float t=max(.001,abs(s.z));
 ivec2 ip=ivec2(clamp(128.*(s.xy/t+1.),0.,255.));
 ip.y+=256*face;
 float z=float(texelFetch(shadow,ivec3(ip,i),0).r)/512.;
 return vec2(t,z);
}
float hash(vec2 q){return fract(52.982*fract(dot(q,vec2(.06711056,.00583715))));}
float sat(float x){return clamp(x,0.,1.);}
vec3 normalAt(vec2 st){
 vec2 e=texture(normTex,st).xy*2.-1.;
 vec3 n=vec3(e,1.-abs(e.x)-abs(e.y));
 n.xy+=mix(vec2(1.),vec2(-1.),step(vec2(0.),e))*max(0.,-n.z);
 return normalize(n);
}
// Sorted light lists in one-metre bays overlap by the full support of each beam.
// Each emitter is the lens or diffuser of an actual fitting in the Blender scene.
uniform highp sampler2D photometry;
uniform vec4 sceneLight;
uniform vec3 lampColor;uniform float middleCircuit,windowCircuit;
uniform int analysis,fast;
// A visitor light is attached to the camera and only illuminates the first visible surface.
float handheld(vec3 v,vec3 n,float z){
 if(sceneLight.x<.001||z>9.)return 0.;
 float axis=dot(-v,fw);
 float spot=.38*smoothstep(.87,.981,axis)+.62*smoothstep(.941,.9995,axis);
 float falloff=(1.-smoothstep(5.,9.,z))/(1.+.097*z*z);
 return sceneLight.x*spot*falloff*(.42+.58*max(.0,dot(n,v)));
}
vec3 skyTint(){return mix(vec3(.112,.153,.242),vec3(1.),sceneLight.y);}
vec4 lut(int r,int c){return texelFetch(photometry,ivec2(c,r),0);}
float emitLight(vec3 p,vec3 n){
 vec2 span=lut(clamp(int(floor(p.z)),0,51),2).xy;
 float energy=0.;
 for(int j=int(span.x);j<int(span.y);j++){
  vec4 l=lut(j,0);if(l.w<.001)continue;
  vec3 d=p-l.xyz;float d2=dot(d,d);
  if(d2>16.||abs(d.z)>2.68||d.y>.01)continue;
  vec4 axis=lut(j,1);
  float fall=(1.-smoothstep(1.68,2.68,abs(d.z)))*(1.-smoothstep(9.,16.,d2));
  if(axis.w>2.5){
   d.x-=clamp(d.x,-.55,.55);
   energy+=l.w*fall*.120*(.34+.66*max(0.,dot(n,normalize(-d))))/(1.+.42*dot(d,d));
  }else{
   vec3 dir=d*inversesqrt(.00001+d2);
   float cosine=dot(dir,axis.xyz);
   if(cosine<.826)continue;
   float cone=.27*smoothstep(.826,.964,cosine)+.73*smoothstep(.911,.994,cosine);
   float diff=max(.0,dot(n,-dir));
   energy+=l.w*fall*cone*(.07+.93*diff)*.62/(1.+.30*d2);
  }
 }
 return min(1.22,energy);
}
vec3 technical(vec3 p,vec3 n,float z,float ao,float actor){
 vec2 s=vec2(textureSize(zTex,0));
 float edge=0.;
 for(int i=0;i<4;i++){
  vec2 uv2=uv+vec2(i==0?1.:i==1?-1.:0.,i==2?1.:i==3?-1.:0.)/s;
  edge=max(edge,max(.62*(1.-dot(n,normalAt(uv2))*dot(n,normalAt(uv2))),smoothstep(.001,.016,abs(viewz(uv2)-z)/max(.1,z))));
 }
 vec3 Q=p*2.;
 vec3 g=abs(fract(Q-.5)-.5)/max(fwidth(Q),vec3(.0001));
 g+=100.*smoothstep(.92,.98,abs(n));
 float grid=1.-min(1.,min(g.x,min(g.y,g.z)));
 vec3 hue=actor>0.?vec3(1.,.733,.374):vec3(.434,.916,.938);
 float wash=dot(n,vec3(.3,.5,.2));
 return (vec3(.037,.091,.116)+hue*(.076+.088*wash+.077*grid)+hue*edge*.90)*ao;
}
vec3 outside(vec3 ray){
 vec3 d=normalize(ray);
 float h=smoothstep(-.05,.8,d.y);
 vec3 air=mix(vec3(.915,.918,.90),vec3(.54,.69,.814),pow(h,.34));
 air=mix(air,vec3(.756,.776,.755),smoothstep(.01,.20,-d.y));
 float halo=pow(max(0.,dot(d,normalize(vec3(.355,1.,-.232)))),15.);
 return mix(air,vec3(1.,.977,.924),halo*.61);
}
float seam(vec2 v,float size){
 vec2 q=abs(fract(v+.5)-.5),a=fwidth(v)*.67+.0002;
 vec2 b=1.-smoothstep(vec2(.0),vec2(size)+a,q);
 b*=min(vec2(1.),size/a);
 return max(b.x,b.y);
}
vec3 campus(vec3 p,vec3 n,vec3 v,vec3 c,int m,float z,float ao){
 vec3 L=normalize(vec3(.355,1.,-.232));
 vec2 h=(p.xz+vec2(16.,6.))/vec2(54.,72.);
 float sh=texture(skyLight,h).r;
 float rnd=hash(floor(p.xz*630.0)+p.y);
 float direct=max(.0,dot(n,L));
 float sky=.55+.45*n.y;
 float rad=1.+.035*rnd;
 bool inside=p.x<8.8&&p.z<54.;
 if(m==6){
  vec3 a=normalize(vec3(.32,1.,.18));
  float leaf=abs(dot(n,a));
  float lift=smoothstep(.03,3.4,p.y);
  float thin=pow(max(.0,dot(-v,L)),5.);
  c=c*(.79+.36*leaf+.22*lift+.24*thin)*vec3(1.016,1.039,.978);
  c+=vec3(.098,.102,.066)*leaf*lift*lift+.055*thin;
  c*=mix(1.,ao,.47);
 }else{
  float grade=.742+.21*sky+.186*direct;
  float floorSun=1.-smoothstep(.1,1.9,p.y);
  grade*=mix(1.,.092+.97*sh,floorSun);
  if(m==7){
   vec2 t=p.xz*vec2(2.48,2.48);
   float w=seam(t,.011);
   float pick=hash(floor(t));
   vec3 im=texture(campusPrint,vec2(.003,.254)+fract(p.xz/3.2)*vec2(.492,.491)).rgb;
   c=mix(c,im,.52)+vec3((pick-.5)*.056);
   c*=1.-.172*w;
  }else if(m==8||m==9){
   vec2 t=p.xz/(m==8?.392:.602);
   float w=seam(t,.006);
   c*=1.-.17*w+.044*(hash(floor(t))-.5);
   if(m==9)c=mix(c,texture(campusPrint,vec2(.504,.254)+fract(p.xz*1.63)*vec2(.486,.486)).rgb,.23);
  }else if(m==10){
   float f=pow(1.-abs(dot(n,v)),4.);
   c=mix(c,vec3(.623,.701,.774),.052+.33*f+.15*smoothstep(2.,17.,p.y));
   grade+=.08;
  }else if(m==11){
   return vec3(.99,.982,.964);
  }else if(m==12){
   vec2 r=vec2((abs(n.x)>abs(n.z)?p.z:p.x)*4.2,p.y*12.);
   r.x+=.5*mod(floor(r.y),2.);
   c+=.044*seam(r,.012)+.037*(hash(floor(r))-.5);
  }else if(m==13){
   c*=.92+.23*rnd;
  }else if(m==14){
   grade+=.065; c*=vec3(1.04,1.006,.97);
  }else if(m==16){
   vec2 r=p.xz/.6;float grout=seam(r,.003);
   c*=1.-.14*grout+.018*(hash(floor(r))-.5);
   grade*=1.17;
   c+=.055*pow(1.-abs(dot(n,v)),4.);
  }else if(m==19)c*=.83+.25*direct+.12*rnd;
  if(inside&&m!=16)grade*=.963;
  c*=grade*mix(1.,ao,.81)*rad;
 }
 float depth=length(p-eye);
 float haze=(.195*smoothstep(5.,38.,depth)+.36*smoothstep(37.,75.,depth));
 c=mix(c,vec3(.79,.836,.87),haze);
 return c;
}
void main(){
 vec2 sx=(uv*2.-1.)*tang;
 vec3 ray=fw+rt*sx.x+up*sx.y;
 float z=viewz(uv);
 if(z>70.){result=vec4(analysis==1?vec3(.022,.069,.096):outside(ray)*skyTint(),1.);return;}
 vec3 P=eye+ray*z,V=normalize(-ray),N=normalAt(uv);
 if(dot(N,V)<0.)N=-N;
 vec4 base=texture(baseTex,uv);
 int m=int(round(base.a*255.));vec2 meta=round(texture(normTex,uv).ba*255.);float sel=meta.x,actor=meta.y;
 bool stone=m==4;bool paint=m==1;bool tile=P.y<.014 && P.x>-.01 && P.z>0. && P.x<8.85 && P.z<49.58 && m!=4;
 float rnd=hash(gl_FragCoord.xy);
 // Horizon samples in world units keep contact darkening local at all focal lengths.
 vec2 spiral=vec2(cos(rnd*6.28318),sin(rnd*6.28318));
 float occ=0.;
 int samples=fast>1?2:(fast==1?5:9);
 for(int i=0;i<9;i++){
  if(i>=samples)break;
  float radius=(float(i)+.85)/float(samples);
  vec2 delta=spiral*radius*min(.05/(z*tang),px*64.);
  spiral=mat2(-.7374,.6755,-.6755,-.7374)*spiral;
  float nz=viewz(uv+delta);
  vec3 D=ray*(nz-z)+2.*nz*(rt*delta.x*tang.x+up*delta.y*tang.y);
  float dl=length(D);
  occ+=sat((dot(N,D)-min(z*.00032,.0018))/(dl+.0001)-.065)*(1.-smoothstep(.02,.22,dl));
 }
 float ao=max(.48,1.-occ*(1.224/float(samples)));
 float sun=max(0.,dot(N,normalize(vec3(.72,.54,.49))));
 vec3 c=base.rgb*(.88+.13*N.y+.18*sun);
 if(analysis==1){result=vec4(technical(P,N,z,ao,actor),1.);return;}
  if(m>=5&&m<26){
   c=campus(P,N,V,base.rgb,m,z,ao);
   if(m==16&&P.x>=0. && P.x<8.8 && P.z<49.48)c=mix(c,texture(paving,P.xz/vec2(9.,50.)).rgb,.77);
   result=vec4(c*(skyTint()+vec3(.94,.91,.825)*handheld(V,N,z)),1.);return;
 }
 if(tile){
  vec3 ground=texture(paving,P.xz/vec2(9.,50.)).rgb;
  vec3 tint=(m==2?base.rgb-vec3(.63):vec3(-.09));
  vec2 cell=abs(fract((P.xz-vec2(.556,.288))/vec2(.601,.600))-.5);
  float pitch=clamp(2.*z*tang.x*px.x,.0005,.042);
  float line=min(.45,.00145/pitch)*smoothstep(.497-pitch*1.65,.50,max(cell.x,cell.y));
  c=ground+.065*clamp(tint,vec3(-.18),vec3(.18))-.069*line;
 }else if(stone){
  float l=max(0.,dot(N,normalize(vec3(-.47,.7,.63))));
  c=base.rgb*(.91+.5*l+.19*N.y)+.036*sun+.033*pow(1.-sat(dot(N,V)),3.);
  c+=(rnd-.5)*.025;
 }else if(m==3){
  c=base.rgb*(.95+.06*sun);
 }else{
  vec3 I=vec3(.0);float W=0.;
  vec2 dx=vec2(dFdx(P.x+P.y+P.z),dFdy(P.x+P.y+P.z));
  float footprint=clamp(z*2.*tang.y*px.y,.00001,.2);
  for(int i=0;i<5;i++){
   if(i>=views)break;
   vec3 d=P-probe[i].xyz;int slot=int(probe[i].w);
   float d2=max(.0001,dot(d,d));vec3 dir=d*inversesqrt(d2);
   float side=dot(N,-dir);
   if(side<.052)continue;
   vec2 tz=testShadow(d,slot);
   float eps=.004+tz.x*(.006+.008/side);
   float good=1.-smoothstep(eps*.48,eps*1.52,abs(tz.x-tz.y));
   if(good<.008)continue;
   vec3 delta=eye-probe[i].xyz;
   float w=good*side*(.25+.75*side)*(.28+.72*sat(-dot(V,dir)))/((.85+d2)*(.74+dot(delta,delta)));
   float lod=clamp(log2(131.*footprint*inversesqrt(d2)),0.,3.);
   vec3 col=textureLod(light,vec3(sphere(d),float(slot)),lod).rgb;
   if(!tile&&P.y<3.14&&!paint){
     float df=length(col-base.rgb);
     w*=mix(1.,.035,smoothstep(.34,.7,df));
   }
   I+=w*col;W+=w;
  }
  I/=max(W,.0000001);
  float trust=smoothstep(.000002,.00068,W);
  if(paint){
   float grain=dot(I,vec3(.25,.6,.15));
   c=base.rgb*(.948+.075*sun);
   // Never reproject a baked frame or reflection onto a work.
   c=base.rgb*(.941+.064*sun);
  }else{
   float avg=dot(base.rgb,vec3(.33));
   float diff=length(I-base.rgb);
   float sim=1.-smoothstep(.165,.58,diff);
   float f=mix(.15,.93,sim);
   if(P.y>3.1)f=.42+.51*sim;
   if(avg<.23)f*=.8;
   if(P.y<.85&&P.y>.02&&P.z<40.7&&P.z>3.85)f*=.64;
   if(P.y>.309&&P.y<.422&&P.z>30.&&P.z<38.&&P.x>1.6&&P.x<6.)f*=.05;
   float baked=actor>0.?0.:min(1.,.18+sceneLight.z);
   if(P.y>.15&&P.y<3.12&&dot(N.xz,N.xz)>.74&&avg>.31){
    float spill=P.x<.55?sceneLight.w:(P.x>6.55?windowCircuit:middleCircuit);
    baked*=mix(.32,1.,min(1.,spill));
   }
   c=mix(c,I,trust*f*baked);
   if(P.y<.8&&P.y>.3&&N.y>.7&&avg<.47){
    c+=.045*pow(max(0.,dot(reflect(-V,N),normalize(vec3(.5,.8,-.5)))),8.);
   }
  }
 }
  c*=mix(1.,ao,stone?1.0:(tile?.56:.77));
 float day=sceneLight.y;
 if(P.z<45.17&&P.x>-.48&&P.x<8.93){
  float windowLight=smoothstep(.3,8.75,P.x);
  float energy=emitLight(P,N);
  vec3 ambient=vec3(.091,.119,.191)+vec3(.51,.485,.43)*day+day*windowLight*vec3(.092,.116,.154);
  // Low daylight increases diffuse bounce and eye adaptation, keeping paper legible at night.
  float night=1.-smoothstep(.02,.83,day);
  float bounce=sceneLight.z*(.211+night*((paint||m==3)?.53:.235));
  vec3 lightMix=ambient+lampColor*(bounce+energy*(paint?.77:1.));
  lightMix+=vec3(.96,.935,.87)*handheld(V,N,z);
  // Roll off the highlights instead of whitening paper or ink.
  c*=lightMix;
  c=min(c,vec3(.856))+vec3(.144)*(1.-exp(-max(c-.856,vec3(0.))*6.944));
  if(actor>=60.&&m==27){
   vec2 spec=lut(int(actor),2).zw;
   float b=clamp(spec.x,0.,1.35);
   vec3 lensOff=vec3(.107,.111,.116)*(.32+day);
   vec3 lensOn=lampColor*(.87+.16*b);
   if(spec.y<2.5){
    int row=int(lut(int(actor),2).x);
    vec3 axis=lut(row,1).xyz,d=P-lut(row,0).xyz;
    float rad=length(d-axis*dot(axis,d))*30.4;
    float stripes=cos(rad*63.)*(1.-smoothstep(.014,.066,fwidth(rad)));
    float rim=smoothstep(.72,.95,rad);
    lensOff+=vec3(.068,.074,.085)*(.64+.23*stripes+.56*rim);
    lensOn*=1.19-.28*rad-.26*rim+.037*stripes;
    lensOn+=vec3(.072*(1.-smoothstep(.0,.62,rad)));
   }
   c=mix(lensOff,lensOn,sqrt(min(1.,b)));
  }
  if(m==26)c=base.rgb;
 }else c*=skyTint()+vec3(.96,.935,.87)*handheld(V,N,z);

 if(sel>.5&&abs(picked-sel)<.2)c+=vec3(.016,.011,.003);
 c=mix(c,vec3(.77,.739,.69),smoothstep(8.,48.,z)*.17*sceneLight.y);
 result=vec4(clamp(c,0.,1.),1.);
}`;
const finish=`#version 300 es
precision highp float;
in vec2 uv;out vec4 result;
uniform sampler2D col;
uniform vec2 px;
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
void main(){
 vec3 c=texture(col,uv).rgb;
 vec3 a=texture(col,uv+px*vec2(1.,1.)).rgb;
 vec3 b=texture(col,uv+px*vec2(-1.,1.)).rgb;
 vec3 d=texture(col,uv+px*vec2(1.,-1.)).rgb;
 vec3 e=texture(col,uv-px).rgb;
 vec2 q=vec2(lum(a+b-d-e),lum(b+e-a-d));
 float amp=length(q);
 vec2 s=q/(amp+.0001)*px*.66;
 vec3 mid=.5*(texture(col,uv+s).rgb+texture(col,uv-s).rgb);
 c=mix(c,mid,.76*smoothstep(.115,.65,amp));
 vec3 avg=.25*(a+b+d+e);
 c+=clamp((c-avg)*.16,-.018,.018);
 c+=max(vec3(0.),avg-.84)*.11;
 vec2 p=uv-.5;
 c=clamp((c-.45)*1.058+.451,0.,1.)*vec3(1.014,1.002,.988);
 c*=1.-dot(p,p)*.19;
 result=vec4(c,1.);
}`;
function engine(cv,invalidate){
 const gl=cv.getContext('webgl2',{alpha:false,depth:false,antialias:false,stencil:false,powerPreference:'high-performance',preserveDrawingBuffer:false});
 if(!gl||gl.getParameter(gl.MAX_TEXTURE_SIZE)<4096||!window.DecompressionStream)throw Error('WebGL 2 未启用');
 const g=gl,T=g.TEXTURE_2D,A=g.TEXTURE_2D_ARRAY,F=g.FRAMEBUFFER,C0=g.COLOR_ATTACHMENT0;
 const ext=g.getExtension('WEBGL_debug_renderer_info'),soft=ext&&/swiftshader|llvmpipe|basic render/i.test(g.getParameter(ext.UNMASKED_RENDERER_WEBGL));
 const low=soft||innerWidth<800||navigator.maxTouchPoints>0||g.getParameter(g.MAX_TEXTURE_SIZE)<8192;
 const cap=low?6:9; const travel=new Set(),todo=new Set(); let loadingCount=0;
 function program(v,f,bindings){
  const p=g.createProgram();
  for(const [type,src] of [[g.VERTEX_SHADER,v],[g.FRAGMENT_SHADER,f]]){
   const h=g.createShader(type);g.shaderSource(h,src);g.compileShader(h);
   if(!g.getShaderParameter(h,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(h));
   g.attachShader(p,h);g.deleteShader(h)
  }
  g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));
  const l={id:p};g.useProgram(p);
  for(const k of 'eye fw rt up tang px probe[0] views picked fullArt crop origin span rig[0] displayRatio sceneLight lampColor middleCircuit windowCircuit analysis fast daylight zTex pickGlass'.split(' '))l[k]=g.getUniformLocation(p,k);
  for(let [k,i] of Object.entries(bindings))g.uniform1i(g.getUniformLocation(p,k),i);
  return l
 }
 const geom=program(geoV,geoF,{art:0,wood:1,slips:2,focusArt:10,signs:13,displayArt:14}),shade=program(quad,lighting,{baseTex:3,normTex:4,zTex:5,light:6,shadow:7,paving:11,skyLight:12,campusPrint:13,photometry:15}),aa=program(quad,finish,{col:8});
 const an=g.getExtension('EXT_texture_filter_anisotropic');
 const gpu={},objects=[];
 function bind(i,mode=T,mag=g.NEAREST,min=mag){
  g.activeTexture(g.TEXTURE0+i);
  if(!gpu[i])gpu[i]=g.createTexture();
  g.bindTexture(mode,gpu[i]);
  g.texParameteri(mode,g.TEXTURE_MAG_FILTER,mag);g.texParameteri(mode,g.TEXTURE_MIN_FILTER,min);
  g.texParameteri(mode,g.TEXTURE_WRAP_S,i==6?g.REPEAT:g.CLAMP_TO_EDGE);
  g.texParameteri(mode,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);
 }
  const glass=program(glassV,glassF,{zTex:5});
 const verts=[];
 for(const [id,ax,x,y,z,X,Y,Z] of SYS.panes){
  const u=ax===0;for(const i of [0,1,2,2,1,3]){
   const a=i&1,b=i>>1;
   verts.push(u?x:a?X:x,b?Y:y,u&&a?Z:z,u?1:0,0,u?0:1,a,b,id);
  }
 }
 const windows=g.createVertexArray();g.bindVertexArray(windows);upload(g.ARRAY_BUFFER,new Float32Array(verts));
 for(const [k,n,o] of [[0,3,0],[1,3,3],[5,2,6],[6,1,8]]){
  g.enableVertexAttribArray(k);g.vertexAttribPointer(k,n,g.FLOAT,false,36,o*4)
 }
 g.bindVertexArray(null);
 function glassPass(eye,fw,rt,up,tx,ty,pick){
  uniforms(glass,eye,fw,rt,up,tx,ty);
  g.uniform4fv(glass['rig[0]'],room.angles);g.uniform1f(glass.daylight,room.values[2]*.01);
  g.uniform1i(glass.pickGlass,+pick);g.uniform1i(glass.zTex,pick?0:5);
  if(pick){g.enable(g.DEPTH_TEST);g.depthMask(false);g.drawBuffers([g.NONE,C0+1]);g.colorMask(false,false,false,true)}
  else{g.enable(g.BLEND);g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ZERO,g.ONE)}
  g.bindVertexArray(windows);g.drawArrays(g.TRIANGLES,0,verts.length/9);g.bindVertexArray(null);
  if(pick){g.disable(g.DEPTH_TEST);g.depthMask(true);g.drawBuffers([C0,C0+1]);g.colorMask(true,true,true,true)}
  else g.disable(g.BLEND);
 }
 let version=-1;
 bind(15);g.texStorage2D(T,1,g.RGBA32F,3,256);
 bind(14,T,g.LINEAR,g.LINEAR_MIPMAP_LINEAR);
 g.texImage2D(T,0,g.RGBA8,1,1,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));
 let shownKey='',requested='',displayRatio=0;
 async function display(key){
  requested=key;
  if(!key||shownKey===key)return;
  try{
   const bmp=await createImageBitmap(new Blob([await binary('art'+key)]));
   if(requested===key){
    bind(14,T,g.LINEAR,g.LINEAR_MIPMAP_LINEAR);g.texImage2D(T,0,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,bmp);g.generateMipmap(T);
    shownKey=key;displayRatio=bmp.width/bmp.height;cv.dataset.screen=key;invalidate();
   }
   bmp.close();
  }catch(err){if(requested===key){room.state.tv=false;window.dispatchEvent(new Event('slide-error'));invalidate()}}
 }
 function lightUniforms(){
  if(version!==room.version){
   bind(15);g.texSubImage2D(T,0,0,0,3,256,g.RGBA,g.FLOAT,room.lut);version=room.version;
  }
  const [power,kelvin,day]=room.values;
  let sum=0;for(const v of room.response)sum+=v;
  const avg=sum/room.response.length;
  const warm=Math.max(0,Math.min(1,(5350-kelvin)/2650)),cool=Math.max(0,(kelvin-5200)/1300);
  g.uniform4f(shade.sceneLight,room.beam,day/100,avg,power*room.values[3]*.0001);
  g.uniform1f(shade.windowCircuit,power*room.values[4]*.0001);
  g.uniform1f(shade.middleCircuit,power*room.values[5]*.0001);
  g.uniform3f(shade.lampColor,1.064-.246*cool+.10*warm,1-.082*warm,.983-.42*warm+.12*cool);
  g.uniform1i(shade.analysis,room.state.drawing);
 }
 bind(6,A,g.LINEAR,g.LINEAR_MIPMAP_LINEAR);
 g.texStorage3D(A,4,g.RGBA8,1024,512,cap);
 g.texParameteri(A,g.TEXTURE_MAX_LEVEL,3);
 bind(7,A);
 g.texStorage3D(A,1,g.R16UI,256,1536,cap);
 // Keep a stable output canvas, reuse the moving and still render targets.
 const targets=new Map();
 let width=0,height=0,def,post;
 function resize(w,h,outW,outH){
  if(cv.width!==outW||cv.height!==outH){cv.width=outW;cv.height=outH}
  g.viewport(0,0,w,h);
  if(width===w&&height===h)return;
  width=w;height=h;
  const key=w+'x'+h,slots=[3,4,5,8];
  if(targets.has(key)){
   const q=targets.get(key);targets.delete(key);targets.set(key,q);def=q.def;post=q.post;
   for(const i of slots){gpu[i]=q.tex[i];g.activeTexture(g.TEXTURE0+i);g.bindTexture(T,gpu[i])}
   return
  }
  def=g.createFramebuffer();post=g.createFramebuffer();
  const tex={};
  for(const slot of slots){
   const Z=slot==5;
   gpu[slot]=tex[slot]=g.createTexture();
   bind(slot,T,slot==8?g.LINEAR:g.NEAREST);
   g.texImage2D(T,0,Z?g.DEPTH_COMPONENT24:g.RGBA8,w,h,0,Z?g.DEPTH_COMPONENT:g.RGBA,Z?g.UNSIGNED_INT:g.UNSIGNED_BYTE,null);
   g.bindFramebuffer(F,slot===8?post:def);
   g.framebufferTexture2D(F,Z?g.DEPTH_ATTACHMENT:C0+(slot==4?1:0),T,gpu[slot],0);
  }
  g.bindFramebuffer(F,def);g.drawBuffers([C0,C0+1]);
  if(g.checkFramebufferStatus(F)!==g.FRAMEBUFFER_COMPLETE)throw Error('图形缓冲区错误');
  targets.set(key,{def,post,tex});
  while(targets.size>2){
   const [k,q]=targets.entries().next().value;
   for(const t of Object.values(q.tex))g.deleteTexture(t);
   g.deleteFramebuffer(q.def);g.deleteFramebuffer(q.post);targets.delete(k)
  }
 }
 let fullId=0,wanted=0,fullSize=0,decoding=false,refineAt=0,refineTimer=0,asked=0,level='',retryAt=0;
 // The preview is a separate encoding of the mounted picture. Only replace it with
 // the same registered photograph. Defer large transfers until the gaze settles.
 function detail(index,camera,height){
  const it=FLOOR.items[index-1];
  if(!it||it.kind!=='art'||!FLOOR.high[it.k]){
   wanted=asked=0;clearTimeout(refineTimer);refineTimer=0;return
  }
  const d=Math.hypot(...camera.eye.map((v,i)=>it.pos[i]-v));
  const span=height*Math.max(it.w,it.h)/Math.max(.01,2*d*camera.tan);
  const target=span>865&&d<4.9&&flow.canRefine(it.k)&&!navigator.connection?.saveData;
  if(wanted!==index){
   wanted=index;retryAt=0;clearTimeout(refineTimer);refineTimer=0;refineAt=performance.now()+355;
  }
  if(!target){clearTimeout(refineTimer);refineTimer=0}
  if(target&&!(index===fullId&&level==='original')){
   if(!refineTimer)refineTimer=setTimeout(()=>{
    refineTimer=0;if(wanted===index){asked=2;develop()}
   },Math.max(0,refineAt-performance.now()))
  }
  if(index!==fullId){asked=1;develop()}
 }
 async function develop(){
  const index=wanted,it=FLOOR.items[index-1];
  if(!it||decoding||!asked||performance.now()<retryAt)return;
  const mode=asked===2?'original':'art';asked=0;
  if(index===fullId&&(mode==='art'||level==='original'))return;
  decoding=true;
  try{
   const key=mode+it.k;
   const raw=await bytes('works/'+key,key);
   if(wanted!==index)return;
   const size=MUSEUM.art.find(v=>v.id===it.k).shape;
   const maxSize=Math.min(low?3600:5120,g.getParameter(g.MAX_TEXTURE_SIZE));
   const f=mode==='original'?Math.min(1,maxSize/Math.max(...size),Math.sqrt((low?6400000:12500000)/(size[0]*size[1]))):1;
   const opts=f<1?{resizeWidth:Math.round(size[0]*f),resizeHeight:Math.round(size[1]*f),resizeQuality:'high'}:{};
   const bmp=await createImageBitmap(new Blob([raw],{type:'image/webp'}),opts);
   try{
    if(index!==wanted)return;
    bind(10,T,g.LINEAR,g.LINEAR_MIPMAP_LINEAR);
    g.texImage2D(T,0,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,bmp);
    g.generateMipmap(T);
    if(an)g.texParameterf(T,an.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(low?4:8,g.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    fullId=index;level=mode;fullSize=[bmp.width,bmp.height];cv.dataset.high=it.k;cv.dataset.level=level;
    cv.dataset.paper=fullSize.join('×');invalidate();
   }finally{bmp.close()}
  }catch(e){if(index===wanted)retryAt=performance.now()+12500;console.warn('画面细节未加载',e)}
  finally{decoding=false;if(asked||wanted!==index)develop()}
 }
 bind(10);g.texImage2D(T,0,g.RGBA8,1,1,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array([250,245,226,255]));
 async function atlas(id,data){
  let bitmap=await createImageBitmap(new Blob([data]),{colorSpaceConversion:'none'});
  if(bitmap.height>g.getParameter(g.MAX_TEXTURE_SIZE)){
   const old=bitmap;bitmap=await createImageBitmap(old,{resizeHeight:4096,resizeWidth:744});old.close();
  }
  bind(id,T,g.LINEAR,g.LINEAR_MIPMAP_LINEAR);
  g.texImage2D(T,0,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,bitmap);bitmap.close();
  g.generateMipmap(T);
  if(an)g.texParameterf(T,an.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(low?2:8,g.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
 }
  const scenery=new Map(),details=new Set(),loaded=new Set();
 const inOne=!!window.PORTABLE;
 const plants=Object.keys(CAMPUS.models).filter(a=>a.startsWith('tree'));
 const exterior=Object.keys(CAMPUS.models).filter(a=>!a.startsWith('detail'));
 const slotIndex=(k)=>k.startsWith('detail')?'tree'+k.slice(6):k;
// Mesh decoding never touches the DOM. Binary lookup and presentation stay on the main thread.
 async function unpackScene({input,id,nv,nf,b,w}){
  const stream=new Blob([input]).stream().pipeThrough(new DecompressionStream('gzip'));
  const raw=new Uint8Array(await new Response(stream).arrayBuffer());
  if(w){
   const q=raw;
  const oldSize=nv*w;
  if(q.length!==oldSize+4*nf)throw Error('外景数据不完整 '+id);
  const vertices=new Uint8Array(nv*20),idx=new Uint32Array(nf);
  let fields=new Uint8Array(16);
  for(let i=0,v=0;i<nv;i++,v+=20){
   for(let j=0;j<w;j++)fields[j]+=q[i+j*nv];
   vertices[v]=fields[0];vertices[v+1]=fields[1];vertices[v+2]=fields[2];vertices[v+3]=fields[3];vertices[v+4]=fields[4];vertices[v+5]=fields[5];
   vertices[v+6]=fields[6];vertices[v+7]=fields[7];vertices[v+8]=fields[8];vertices[v+9]=fields[9];
   vertices[v+10]=fields[10];vertices[v+11]=fields[11];vertices[v+12]=fields[12];
   if(w===16){
    vertices[v+14]=fields[13];vertices[v+15]=fields[15]&15;
    vertices[v+16]=fields[14];vertices[v+17]=fields[15]>>4;
   }
  }
  for(let j=0,cur=0;j<nf;j++){
   let p=j+oldSize;idx[j]=cur+=q[p]|q[p+nf]<<8|q[p+2*nf]<<16|q[p+3*nf]<<24
  }


   return {vertices,idx}
  }
  if(raw.length!==24*nv+4*nf)throw Error(id+' 网格长度不符');
  const whole=new Uint8Array(raw.length),ofs=24*nv;
  for(let j=0;j<24;j++){
   let v=0,off=j*nv;
   for(let i=j;i<ofs;i+=24)whole[i]=v+=raw[off++]
  }
  const faces=new Uint32Array(whole.buffer,ofs,nf);
  for(let j=0,cur=0;j<nf;j++){
   let p=ofs+j;
   faces[j]=cur+=raw[p]|raw[p+nf]<<8|raw[p+2*nf]<<16|raw[p+3*nf]<<24;
  }

  // Index-only motion proxy. Never weld vertices or change the depth of a painting.
  if(!b)return {whole};
  const xyz=new Float32Array(whole.buffer,0,nv*6),alternate=new Uint32Array(nf);
  const lod=[];let n=0;
  for(const [start,length] of b){
   const from=n;
   for(let i=start;i<start+length;i+=3){
    const j=faces[i]*6,k=faces[i+1]*6,l=faces[i+2]*6;
    const x=xyz[k]-xyz[j],y=xyz[k+1]-xyz[j+1],z=xyz[k+2]-xyz[j+2],u=xyz[l]-xyz[j],v=xyz[l+1]-xyz[j+1],w=xyz[l+2]-xyz[j+2];
    const a=y*w-z*v,c=z*u-x*w,d=x*v-y*u;
    const area4=a*a+c*c+d*d,off=j*4;
    // Small joint returns on the masonry are occluded by the main backing.
    // Keep structural walls intact. Never thin the printed panels or their labels.
    if((id==='g1'||id==='g2')&&whole[off+15]===0&&whole[off+16]===114&&whole[off+17]===110&&whole[off+18]===105&&area4<.000016)continue;
    if(whole[off+19]||area4>5.76e-9||Math.max(x*x+y*y+z*z,u*u+v*v+w*w)>.012){
     alternate[n++]=faces[i];alternate[n++]=faces[i+1];alternate[n++]=faces[i+2]
    }
   }
   lod.push([from,n-from])
  }
  return {whole,lod,reduced:alternate.slice(0,n)}
 }
 function workerMain(){
  self.onmessage=async e=>{
   try{
    const obj=await unpackScene(e.data);
    self.postMessage(obj,Object.values(obj).filter(ArrayBuffer.isView).map(v=>v.buffer))
   }catch(e){self.postMessage({error:String(e)})}
  }
 }
 const work=[],queue=[];let workerURL;
 try{
  workerURL=URL.createObjectURL(new Blob([unpackScene.toString(),'\n(',workerMain.toString(),')()'],{type:'text/javascript'}));
  for(let i=0;i<2;i++)work.push({w:new Worker(workerURL),job:null});
 }catch{}
 if(workerURL)URL.revokeObjectURL(workerURL);
 function scheduleJobs(){
  if(!work.length){for(const job of queue.splice(0))unpackScene(job.data).then(job.ok,job.fail);return}
  for(const slot of work){
   if(slot.job||!queue.length)continue;
   const job=slot.job=queue.shift();
   slot.w.onmessage=e=>{slot.job=null;if(e.data.error)job.fail(Error(e.data.error));else job.ok(e.data);scheduleJobs()};
   slot.w.onerror=e=>{e.preventDefault();slot.w.terminate();work.splice(work.indexOf(slot),1);queue.unshift(job);scheduleJobs()};
   // Keep a private copy until a successful decode so a failed worker can fall back safely.
   slot.w.postMessage(job.data);
  }
 }
 async function decoded(id,nv,nf,b=null,w=0){
  const data={id,nv,nf,b,w,input:await binary(id)};
  return new Promise((ok,fail)=>{queue.push({data,ok,fail});scheduleJobs()})
 }
 async function outdoor(id){
  if(loaded.has(id))return;
  loaded.add(id);
  const key=id.startsWith("mini")?id.slice(4):id;const m=id===key?CAMPUS.models[key]:LOW.trees[key],w=m.leaf?13:16;
  const {nv,nf,b,lo,span}=m;
  const {vertices,idx}=await decoded(id,nv,nf,null,w);
  const vao=g.createVertexArray();g.bindVertexArray(vao);
  const vert=upload(g.ARRAY_BUFFER,vertices),tri=upload(g.ELEMENT_ARRAY_BUFFER,idx);
  [[3,g.UNSIGNED_SHORT,true,0],[3,g.BYTE,true,6],[1,g.UNSIGNED_BYTE,false,9],[3,g.UNSIGNED_BYTE,true,10],[2,g.UNSIGNED_SHORT,false,14]].forEach(([n,t,u,k],i)=>{
   const j=i===4?5:i;g.enableVertexAttribArray(j);g.vertexAttribPointer(j,n,t,u,20,k)
  });
  g.bindVertexArray(null);scenery.set(id,{vao,b,lo,span,id,vert,tri});invalidate()
 }
 let detailBusy=false;
 function treeDetail(eye,quality){
  if(!quality||detailBusy||inOne||loadingCount||!window.allowLeaves)return;
  let picks=[];
  for(const k of plants){
   const id='detail'+k.slice(4),m=CAMPUS.models[id];if(!m)continue;
   let dx=Math.max(0,eye[0]-m.lo[0]-m.span[0],m.lo[0]-eye[0]),dz=Math.max(0,eye[2]-m.lo[2]-m.span[2],m.lo[2]-eye[2]);
   const d=Math.hypot(dx,dz);
   if(d<(soft?3.3:low?5:11))picks.push({id,d})
  }
  const keep=picks.sort((a,b)=>a.d-b.d).slice(0,soft?1:low?2:4).map(a=>a.id);
  for(let [id,o] of scenery)if(id.startsWith('detail')&&!keep.includes(id)){
   g.deleteVertexArray(o.vao);g.deleteBuffer(o.vert);g.deleteBuffer(o.tri);scenery.delete(id);loaded.delete(id)
  }
  let k=keep.find(id=>!loaded.has(id));
  if(k){
   detailBusy=true;
   outdoor(k).catch(e=>console.warn('树冠细节',e)).finally(()=>{detailBusy=false;invalidate()})
  }
 }
 async function yard(){
  const m=await get('ynav','garden/');
  window.pathMap=m;
  await Promise.all([get('ysun','garden/').then(b=>atlas(12,b)),get('yprint','garden/').then(b=>atlas(13,b))]);
  if(PORTABLE){for(const id of exterior)await outdoor(id)}
  else await Promise.all(['ybeam','ygate','ywalk','yfa','yfloor','minitree155','minitree156'].map(outdoor))
 }
 function streaming(eye,quality){
  if(PORTABLE||loading)return;
  const [x,h,z]=eye;
  const outside=x>8.6||z>49.48||x<0;
  const inside=x<8.8&&z<45.3;
  const need=[];
  function add(k){
   if(k.startsWith('mini')&&(travel.has(k.slice(4))||scenery.has(k.slice(4))))return;
   if(!travel.has(k)&&!scenery.has(k)&&!todo.has(k))need.push(k)
  }
  if(inside||outside||(z<48.78)){
   for(const k of ['g4','g6','g7','g8'])add(LOW.meshes[k]?'mini'+k:k);
   add('ysport')
  }
  if(x>5.2&&z>37||outside)add('ydrain');
  if(z<41.6||outside||x>5.4||z>49.48){
   const options=[];
   for(const id of plants){
    const m=CAMPUS.models[id];
    const d=Math.hypot(Math.max(0,x-m.lo[0]-m.span[0],m.lo[0]-x),Math.max(0,z-m.lo[2]-m.span[2],m.lo[2]-z));
    options.push([id,d])
   }
   options.sort((a,b)=>a[1]-b[1]);
   for(const [k,d] of options)if(d<24||outside)add('mini'+k);
   if(quality)for(const [k,d] of options.slice(0,4))if(d<9)add(k);
  }
  if(quality){
   if(window.allowLeaves){
    for(const id of Object.keys(LOW.meshes))add(id);
   }
   if(z>43&&z<47.45&&x<8.9)add('g9');
   if(z>43.1&&z<47.6)for(let i=0;i<4;i++)if(Math.abs(x-[.36,1.94,5.53,7.13][i])<1.7)add('k'+i);
   if(inside){
    if(x<2.8)add('g1');if(x>4.8)add('g2');
    if(z<25&&z>5)add('g4');
    if(z>28&&z<40||z>10&&z<18)add('g6');
    if(z<7)add('g8');
    if(h>2.0)add('g13');
   }
  }
  for(const id of need){
   if(loadingCount>=(quality?3:1))break;
   todo.add(id);loadingCount++;
   const plain=id.replace(/^mini/,'');
   (FLOOR.meshes[plain]?mesh(id):outdoor(id)).catch(e=>{console.warn('部分模型未加载',e);const hint=document.getElementById('toast');hint.textContent='部分模型未能下载，请检查资源连接后刷新';hint.hidden=false;}).finally(()=>{loadingCount--;invalidate()})
  }

 }
 function drawYard(eye,visible,quality){
  let tc=0;
  for(const id of exterior){
   const o=quality&&window.allowLeaves&&scenery.get('detail'+id.slice(4))&&id.startsWith('tree')?scenery.get('detail'+id.slice(4)):scenery.get(id)||scenery.get("mini"+id);
   if(!o)continue;
   const {lo,span,b}=o;
   g.bindVertexArray(o.vao);
   g.uniform3fv(geom.origin,lo);g.uniform3fv(geom.span,span);
   let start=-1,end=0;
   for(const r of b){
    if(!visible(r))continue;
    if(eye[0]>.1&&eye[0]<8.47&&eye[2]>.1&&eye[2]<44.75){
     if(r[3]>3.65&&r[2]>8.63){
      const t=(8.57-eye[0])/Math.max(.01,r[5]-eye[0]);
      if(eye[1]+t*(r[3]-eye[1])>3.58)continue;
     }
     if(r[5]<-.09&&eye[2]<40&&r[7]<44.9)continue;
    }
    if(start>=0&&end!==r[0]){g.drawElements(g.TRIANGLES,end-start,g.UNSIGNED_INT,start*4);start=-1}
    if(start<0)start=r[0];end=r[0]+r[1];tc+=r[1]
   }
   if(start>=0)g.drawElements(g.TRIANGLES,end-start,g.UNSIGNED_INT,start*4)
  }
  treeDetail(eye,quality);
  return tc
 }

 const centers=MUSEUM.stations.map(({id,pos})=>({id,p:[pos[0],pos[2],-pos[1]],slot:-1,d:999}));
 const bank=new Array(cap).fill(null);
 const initialSamples=[];let busy=0,active=[],loading=false;
 async function probe(o,slot){
  busy++;bank[slot]=o;o.slot=-2;
  try{
   const k=o.id+'.lite';
   const [z,im]=await Promise.all([get(o.id,'z/'),bytes('light/'+k,k).then(b=>createImageBitmap(new Blob([b],{type:'image/webp'}),{colorSpaceConversion:'none'}))]);
   const data=new Uint16Array(z.buffer);
   if(data.length!==393216||im.width!==1024||im.height!==512)throw Error('采样大小错误');
   for(let j=0;j<data.length;j+=256)for(let i=j+1;i<j+256;i++)data[i]+=data[i-1];
   g.activeTexture(g.TEXTURE7);
   g.texSubImage3D(A,0,0,0,slot,256,1536,1,g.RED_INTEGER,g.UNSIGNED_SHORT,data);
   g.activeTexture(g.TEXTURE6);
   g.texSubImage3D(A,0,0,0,slot,1024,512,1,g.RGBA,g.UNSIGNED_BYTE,im);
   im.close();
   // Upload mip levels for the incoming layer only.
   const read=g.createFramebuffer();
   g.bindFramebuffer(F,read);
   for(let l=1;l<=3;l++){
    const a=1024>>l,b=512>>l;
    const tmp=g.createTexture();
    g.activeTexture(g.TEXTURE9);g.bindTexture(T,tmp);
    g.texStorage2D(T,1,g.RGBA8,a,b);
    g.framebufferTextureLayer(F,C0,gpu[6],l-1,slot);
    const dest=g.createFramebuffer();g.bindFramebuffer(g.DRAW_FRAMEBUFFER,dest);
    g.framebufferTexture2D(g.DRAW_FRAMEBUFFER,C0,T,tmp,0);
    g.blitFramebuffer(0,0,a*2,b*2,0,0,a,b,g.COLOR_BUFFER_BIT,g.LINEAR);
    g.bindFramebuffer(F,dest);g.activeTexture(g.TEXTURE6);
    g.copyTexSubImage3D(A,l,0,0,slot,0,0,a,b);
    g.deleteFramebuffer(dest);g.deleteTexture(tmp);g.bindFramebuffer(F,read)
   }
   g.bindFramebuffer(F,null);g.deleteFramebuffer(read);o.slot=slot;
  }catch(e){console.error(e);bank[slot]=null;o.slot=-3}
  busy--;invalidate();
 }
 function update(eye,init=false,moving=false){
  for(const o of centers){
   let [x,h,z]=o.p;o.d=(x-eye[0])**2+(z-eye[2])**2+(h-eye[1])**2;
   if((z>45.21)!==(eye[2]>45.21))o.d+=5;
   if((z>40.94)!==(eye[2]>40.94)&&x>1.7&&x<5.8)o.d+=3;
  }
  centers.sort((a,b)=>a.d-b.d);
  active=centers.filter(o=>o.slot>=0).slice(0,soft?3:5);
  if(!loading||init){
   for(const o of centers.slice(0,init?4:Math.min(cap-1,6))){
    if(busy>=(moving?1:2)&&!init)break;
    if(o.slot!==-1)continue;
    let i=bank.indexOf(null);
    if(i<0){
     const last=centers.findLast(v=>v.slot>=0);
     if(!last||last.d<o.d+.25)break;i=last.slot;last.slot=-1
    }
    const task=probe(o,i);if(init)initialSamples.push(task)
   }
   active=active.filter(o=>o.slot>=0)
  }
  return centers[0].id
 }
 function upload(target,b){const id=g.createBuffer();g.bindBuffer(target,id);g.bufferData(target,b,g.STATIC_DRAW);return id}
 async function mesh(id){
  const key=id.startsWith("mini")?id.slice(4):id;const {nv,nf,b}=key===id?FLOOR.meshes[key]:LOW.meshes[key];const compact=['g1','g2','g4','g8','g9','g13','g6','g7'].includes(key);
  const {whole,lod,reduced}=await decoded(id,nv,nf,compact?b:null);
  const ofs=24*nv,faces=new Uint32Array(whole.buffer,ofs,nf);
  const vao=g.createVertexArray();g.bindVertexArray(vao);
  const source=SYS.parts[id];let bounds=b;
  if(source){
   const part=new Uint16Array(nv),pf=new Float32Array(whole.buffer,0,nv*6);
   for(const [start,n,index] of source){
    if(index===57){
     for(let i=start;i<start+n;i++)pf[6*i+1]-=.067
    }else part.fill(index,start,start+n)
   }
   upload(g.ARRAY_BUFFER,part);g.enableVertexAttribArray(6);g.vertexAttribPointer(6,1,g.UNSIGNED_SHORT,false,2,0);
   bounds=b.map(a=>{
    const v=a.slice(),dx=id==='g9'?1.52:id==='g2'||id==='g8'?.62:.01;
    v[2]-=dx;v[5]+=dx;v[3]-=.09;v[6]+=.05;
    if(id==='g2'||id==='g8'){v[4]-=.62;v[7]+=.62}
    return v
   })
  }
  upload(g.ARRAY_BUFFER,whole.subarray(0,ofs));const original=upload(g.ELEMENT_ARRAY_BUFFER,faces),far=lod?upload(g.ELEMENT_ARRAY_BUFFER,reduced):null;
  [[3,g.FLOAT,false,0],[3,g.BYTE,true,12],[1,g.UNSIGNED_BYTE,false,15],[3,g.UNSIGNED_BYTE,true,16],[1,g.UNSIGNED_BYTE,false,19],[2,g.UNSIGNED_SHORT,true,20]].forEach(([n,t,u,k],i)=>{
   g.enableVertexAttribArray(i);g.vertexAttribPointer(i,n,t,u,24,k)
  });
  g.bindVertexArray(null);objects.push({vao,id,b:bounds,lod,original,far});travel.add(id);invalidate();
 }
 async function start(eye,progress){
  loading=true;update(eye,true);

  let count=0;
  const ids=Object.keys(FLOOR.meshes).filter(k=>k!=='g11'&&(PORTABLE||!['g7','g8'].includes(k)||!!location.hash));
  const tasks=[yard,()=>binary('ground').then(b=>atlas(11,b)),()=>binary('slips').then(b=>atlas(2,b)),...([0,1].map(i=>()=>binary('m'+i).then(b=>atlas(i,b)))),...ids.map(k=>()=>mesh(LOW.meshes[k]?'mini'+k:k))];
  flow.plan({
   geometry:ids.map(k=>LOW.meshes[k]?'mini'+k:k),
   media:['ground','m0','m1','slips'],
   garden:['ynav','ysun','yprint','ybeam','ygate','ywalk','yfa','yfloor','minitree155','minitree156'],
   light:centers.slice(0,4).flatMap(({id})=>['z'+id,'light'+id])
  });
  const total=tasks.length;
  async function next(){while(tasks.length){await tasks.shift()();progress(++count/total)}}
  await Promise.all(Array.from({length:low?4:6},next));
  await Promise.all(initialSamples);loading=false;update(eye);
  const err=g.getError();if(err)throw Error('WebGL '+err);

 }
 function uniforms(p,eye,forward,right,up,x,y){
  g.useProgram(p.id);
  g.uniform3fv(p.eye,eye);g.uniform3fv(p.fw,forward);g.uniform3fv(p.rt,right);g.uniform3fv(p.up,up);g.uniform2f(p.tang,x,y);
 }
 let lastActor=0,lastPick=-1,prev=-10;
  // Fetch the previous reticle sample only once its GPU fence has signalled.
 const pbo=g.createBuffer(),pack=g.PIXEL_PACK_BUFFER,pixel=new Uint8Array(4);
 g.bindBuffer(pack,pbo);g.bufferData(pack,4,g.STREAM_READ);g.bindBuffer(pack,null);
 let fence=null;
 function reticle(w,h,pickNow,quality){
  let fresh=false;
  if(fence){
   const status=g.clientWaitSync(fence,0,0);
   if(status!==g.TIMEOUT_EXPIRED){
    if(status!==g.WAIT_FAILED){
     g.bindBuffer(pack,pbo);g.getBufferSubData(pack,0,pixel);g.bindBuffer(pack,null);fresh=!quality
    }
    g.deleteSync(fence);fence=null
   }
  }
  if(pickNow&&(quality||!fence)){
   g.readBuffer(C0+1);
   if(quality){g.readPixels(w>>1,h>>1,1,1,g.RGBA,g.UNSIGNED_BYTE,pixel);fresh=true}
   else{
    g.bindBuffer(pack,pbo);g.readPixels(w>>1,h>>1,1,1,g.RGBA,g.UNSIGNED_BYTE,0);
    fence=g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE,0);g.bindBuffer(pack,null)
   }
   g.readBuffer(C0)
  }
  if(fresh){lastPick=pixel[2];lastActor=pixel[3]}
  return fresh
 }
 function draw(camera,w,h,pickNow,quality,outW=w,outH=h,fast=0){
  resize(w,h,outW,outH);
  const {eye,yaw,pitch,tan}=camera;
  const near=update(eye,false,!quality);streaming(eye,quality);
  const c=Math.cos(yaw),s=Math.sin(yaw),l=Math.cos(pitch),u=Math.sin(pitch);
  const fw=[s*l,u,-c*l],rt=[c,0,s],up=[-s*u,l,c*u],tx=tan*w/h,ty=tan;
  let count=0;
  const planes=[fw];
  for(let r of [1,-1])planes.push(fw.map((a,i)=>a*tx+r*rt[i]),fw.map((a,i)=>a*ty+r*up[i]));
  function visible(a){
   if((eye[2]>41.08&&a[7]<40.75)||(eye[2]<40.75&&a[4]>41.08)){
    const t0=(40.91-eye[2])/(a[4]-eye[2]),t1=(40.91-eye[2])/(a[7]-eye[2]);
    const lx=a[2]-eye[0],rx=a[5]-eye[0];
    if(eye[0]+Math.min(t0*lx,t1*lx)>1.85 && eye[0]+Math.max(t0*rx,t1*rx)<5.663 && a[6]<3.68 && a[3]>-.05)return false;
   }
   for(const v of planes)if((a[v[0]>0?5:2]-eye[0])*v[0]+(a[v[1]>0?6:3]-eye[1])*v[1]+(a[v[2]>0?7:4]-eye[2])*v[2]<-.008)return false;
   return true
  }
  g.bindFramebuffer(F,def);
  g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);g.enable(g.DEPTH_TEST);
  uniforms(geom,eye,fw,rt,up,tx,ty);
  g.uniform4fv(geom['rig[0]'],room.angles);
  g.uniform1f(geom.displayRatio,room.state.tv&&shownKey===room.state.slide?displayRatio:0);
  g.uniform1f(geom.fullArt,fullId||-9);
  g.uniform4fv(geom.crop,fullId?FLOOR.high[FLOOR.items[fullId-1].k].slice(1):[0,0,1,1]);
  g.uniform3f(geom.origin,0,0,0);g.uniform3f(geom.span,1,1,1);
  for(const o of objects){
   if(o.id.startsWith("mini")&&travel.has(o.id.slice(4))&&!(fast&&o.id.startsWith('minik')))continue;
   if(fast&&o.id.startsWith('k')&&travel.has('mini'+o.id))continue;
   g.bindVertexArray(o.vao);
   let start=-1,end=0,which=null;
   for(let i=0;i<o.b.length;i++){
    const a=o.b[i];if(!visible(a))continue;
    let dist=Math.max(0,eye[2]-a[7],a[4]-eye[2],eye[0]-a[5],a[2]-eye[0]);
    const reduce=!!o.far&&fast>0&&(dist>(fast===2?1.75:9.5)||fast===2&&o.id==='g9'&&dist>.6);
    const range=reduce?o.lod[i]:a;const src=reduce?o.far:o.original;
    if(!range[1])continue;
    if(start>=0&&(end!==range[0]||src!==which)){g.drawElements(g.TRIANGLES,end-start,g.UNSIGNED_INT,start*4);start=-1}
    if(src!==which){g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,src);which=src}
    if(start<0)start=range[0];end=range[0]+range[1];count+=range[1];
   }
   if(start>=0)g.drawElements(g.TRIANGLES,end-start,g.UNSIGNED_INT,start*4)
  }
  count+=drawYard(eye,visible,quality);
  g.bindVertexArray(null);g.disable(g.DEPTH_TEST);
  glassPass(eye,fw,rt,up,tx,ty,true);
  const fresh=reticle(w,h,pickNow,quality);
  if(fresh&&quality)detail(lastPick,camera,h);
  if(!quality&&(refineTimer||fresh&&lastPick!==wanted)){clearTimeout(refineTimer);refineTimer=0;if(fresh&&lastPick!==wanted)wanted=asked=0}
  g.bindFramebuffer(F,post);
  uniforms(shade,eye,fw,rt,up,tx,ty);
  lightUniforms();g.uniform1i(shade.fast,fast);g.uniform2f(shade.px,1/w,1/h);g.uniform1f(shade.picked,0);
  const probes=active.filter(a=>a.slot>=0).slice(0,fast>1?1:fast?3:5);
  g.uniform1i(shade.views,probes.length);
  if(probes.length)g.uniform4fv(shade['probe[0]'],probes.flatMap(o=>[...o.p,o.slot]));
  g.drawArrays(g.TRIANGLES,0,3);
  if(!room.state.drawing)glassPass(eye,fw,rt,up,tx,ty,false);
  g.bindFramebuffer(F,null);g.viewport(0,0,outW,outH);
  if(soft&&fast===2){
   g.bindFramebuffer(g.READ_FRAMEBUFFER,post);
   g.blitFramebuffer(0,0,w,h,0,0,outW,outH,g.COLOR_BUFFER_BIT,g.LINEAR);
   g.bindFramebuffer(g.READ_FRAMEBUFFER,null);
  }else{
   g.useProgram(aa.id);g.uniform2f(aa.px,1/w,1/h);g.drawArrays(g.TRIANGLES,0,3);
  }
  cv.dataset.faces=count/3;
  return {near,fresh,actor:lastActor,id:lastPick,faces:count/3,probes:probes.length}
 }
 function at(u,v){
  const b=new Uint8Array(4);
  g.bindFramebuffer(g.READ_FRAMEBUFFER,def);g.readBuffer(C0+1);
  g.readPixels(Math.min(width-1,Math.max(0,Math.floor(width*u))),Math.min(height-1,Math.max(0,Math.floor(height*(1-v)))),1,1,g.RGBA,g.UNSIGNED_BYTE,b);
  g.readBuffer(C0);g.bindFramebuffer(g.READ_FRAMEBUFFER,null);return b[3]
 }
 return {draw,at,start,display,soft,low,gl:g,travel,scenery,work}
}
window.makeWalk=engine;
})();
;
/* 黄苗子艺术馆 / First person walkthrough */
(()=>{
'use strict';
const $=x=>document.querySelector(x),pi=Math.PI,R=pi/180,lim=(x,l,h)=>Math.max(l,Math.min(h,x)),two=n=>String(n).padStart(2,'0'),esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const icon=n=>'<svg><use href="#'+n+'"/></svg>',button=(a,t,cl='')=>'<button data-act="'+esc(a)+'" class="'+cl+'">'+t+'</button>';

// Exterior navigation uses the actual tiled surfaces, planters and posts.
const outdoorViews=[
 {id:'arcade',name:'门前回廊',pos:[10.11,-50.46,1.59],yaw:69,pitch:0},
 {id:'garden',name:'内院球台',pos:[16.09,-27.75,1.59],yaw:-42,pitch:-5},
 {id:'island',name:'绿岛树阵',pos:[14.56,-6.44,1.59],yaw:59,pitch:1.6}
];
const gardenMode=(x,z)=>z>=47.15||x>8.52||x<.24&&z>45.1;
function exteriorHeight(x,z){
 const u=Math.floor((x+6)*24),v=Math.floor((z+2)*24);
 return !window.pathMap||u<0||v<0||u>=960||v>=1392 ?0:window.pathMap[960*v+u]
}
function access(x,z){
 if(gardenMode(x,z)){
  if(z<47.15&&x>8.4&&x<9.1)return false;
  return !!exteriorHeight(x,z)
 }
 return validRoom(x,z)
}
function altitude(x,z){
 if(!gardenMode(x,z))return 0;
 const val=exteriorHeight(x,z);return val?(val-182)/450:0
}
function step(x,z,dx,dz){
 const a=x+dx,b=z+dz;
 if(!gardenMode(x,z)&&!gardenMode(a,b)){
  const moved=push(a,b);
  return moved
 }
 if(access(a,b))return [a,b];
 if(access(a,z))return [a,z];
 if(access(x,b))return [x,b];
 return [x,z]
}
function outsideLocation(x,z){
 if(x>=9&&z<47.25)return z<11?8:7;
 return z>49.63||x>8.54||x<0?6:-1
}

const cv=$('#scene'),panel=$('#panel'),body=$('#content'),plan=MUSEUM.plan,points=MUSEUM.stations.concat(outdoorViews),items=FLOOR.items,by=(key,kind='art')=>items.find(a=>a.k===key&&a.kind===kind),station=k=>points.find(p=>p.id===k),art=k=>MUSEUM.art.find(a=>a.id===k),slip=k=>SLIPS.find(a=>a.key===k),code=a=>a.kind+'-'+a.k;
const names=['门廊','序厅','报告席','中厅','书案区','尽端展区','门前回廊','内院球台','绿岛树阵'],jumps=['entry','intro','forum','gourd','westpass','poem','arcade','garden','island'],previews=['enter','greeting','forum','paper','study','finale','twin','colonnade','pan'];
const area=d=>d>45.06?0:d>40.9?1:d>26?2:d>17.68?3:d>7.12?4:5;
const camera={eye:[3.57,1.53,49.36],yaw:.043,pitch:.036,tan:.62};
let motor,ready=false,dirty=true,wasMoving=false,lastTime=0,lastMove=0,lastPick=0,force=false,live=null,phase=0,speedX=0,speedZ=0,viewHeight=1.53,zoom=1,focus=false,still=true,quality=0,soft=false;
let keys=new Set(),stick=[0,0],drag=null,touch=false,scale=1,zone=-1,mode='',ret=null,cur=null,cat='art',query='',fromGallery=false,toastTimer,lastHover=-1,localId='entry',lock=false;
const touchable=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
let visited=new Set(),collected=new Set();
try{const old=JSON.parse(localStorage.getItem('hmz.walk.1'));if(old){visited=new Set(old.z);collected=new Set(old.i)}}catch{}
function store(){try{localStorage.setItem('hmz.walk.1',JSON.stringify({z:[...visited],i:[...collected]}))}catch{}}
function toast(s,duration=2300){const x=$('#toast');x.hidden=false;x.textContent=s;clearTimeout(toastTimer);toastTimer=setTimeout(()=>x.hidden=true,duration)}
function invalidate(){dirty=true;if(mode==='map')sectorStatus()}
const edges=[],solid=[];
// Spatial controls. No paused backdrop; every setting updates the same walk camera.
const desk=$('#desk'),S=room.state,lights=SYS.lights,win=SYS.windows;
const circuits=['长墙射灯','窗侧射灯','中区与横轨','顶棚灯带'],devices=['入口感应门','外开窗','器具柜','空调风叶','展厅屏幕'];
const presets={gallery:'日常',reading:'阅画',dusk:'暖暮',night:'夜展',sun:'自然光'};
const memory=[100,4000,100,100,100,100,100],uses=lights.map(()=>100);
const lampSets=circuits.map((_,j)=>lights.map((l,i)=>l[1]===j?i:-1).filter(i=>i>=0));
const shows=MUSEUM.art.filter(o=>FLOOR.high[o.id]&&!['FOYER','PREFACE','OPENING','PLAQUE'].includes(o.id));
let tab='light',chosen=lights.findIndex(l=>l[1]===0&&l[4]>21),sashIdx=6,fanIdx=2,slideAuto=false,slideTimer=0,deviceIdx=0,perLamp=false;
const act=(key,name,active=false,hint='')=>'<button type="button" data-ui="'+key+'" aria-pressed="'+!!active+'"'+(hint?' title="'+hint+'" aria-label="'+hint+'"':'')+'>'+name+'</button>';
const options=(a,selected,caption)=>a.map(i=>'<option value="'+i+'" '+(i===selected?'selected':'')+'>'+esc(caption(i))+'</option>').join('');
const select=(key,label,items)=>'<select aria-label="'+label+'" data-select="'+key+'">'+items+'</select>';
const jumpBtn=k=>act('locate.'+k,icon('scope')+'定位',false,'前往'+(devices[k]||'选中灯具'));
const row=(label,content)=>'<section class="uirow"><span>'+label+'</span>'+content+'</section>';
const split=(name,btn)=>'<section class="split"><strong>'+name+'</strong>'+btn+'</section>';
const flip=(key,on,label)=>act(key,'<i></i>',on,label).replace('<button ','<button class="flip" ');
const range=(key,name,v,lo,hi,step=1,suffix='%')=>'<label class="slider"><span>'+name+'</span><input type="range" data-range="'+key+'" aria-label="'+name+'" min="'+lo+'" max="'+hi+'" step="'+step+'" value="'+v+'"><output>'+v+suffix+'</output></label>';
function powerChange(arr,index,mem){
 if(arr[index]>0){mem[index]=arr[index];arr[index]=0}
 else arr[index]=mem[index]||100
}
function showDesk(on=true){
 if(on){
  stop();if(document.pointerLockElement)document.exitPointerLock();document.body.classList.remove('quiet');paintDesk();
 }else if(!mode&&ready)cv.focus({preventScroll:true});
 desk.hidden=!on;document.body.classList.toggle('controls',on);
 $('[data-act=desk]').setAttribute('aria-expanded',on);
 force=dirty=true;
}
let torchLevel=85;
function toggleTorch(){
 if(S.torch){torchLevel=S.torch;S.torch=0}else S.torch=torchLevel;
 torchStatus();dirty=true
}
function torchStatus(){
 const bar=$('#scopeBar');
 bar.hidden=!S.torch;
 bar.innerHTML='<button title="关闭随身灯 B" aria-label="关闭随身灯">'+icon('bulb')+'随身灯 '+S.torch+'% '+icon('x')+'</button>';
 bar.onclick=()=>{toggleTorch();if(!desk.hidden)paintDesk(true)}
}
let cacheTimer=0,confirmClear=false;
function reportCache(){
 const node=$('#localData');if(!node)return;
 const s=sceneCache.stats();
 node.innerHTML=[['缓存状态',s.mode],['本机已存',s.saved+' · '+s.entries+' 项'],['本次复用',s.found+' · '+s.hits+' 项'],['正在写入',s.writing+' 项'],['保留方式',s.sticky?'持久存储':'由浏览器管理']].map(([a,b])=>row(a,'<b>'+b+'</b>')).join('')
}
window.addEventListener('cachechange',()=>{if(!desk.hidden&&tab==='cache'&&!cacheTimer)cacheTimer=setTimeout(()=>{cacheTimer=0;reportCache()},160)});
async function cacheAction(what){
 try{
  if(what==='keep'){
   const ok=await sceneCache.persist();
   toast(ok?'浏览器已允许持久存储':'未获持久存储许可，仍可使用普通缓存')
  }else if(what==='clear'){
   if(!confirmClear){confirmClear=true;paintDesk(true);return}
   const ok=await sceneCache.clear();
   toast(ok?'已清除展馆的本地场景缓存':'当前浏览器未启用缓存')
  }
 }catch{toast('未能完成缓存操作')}
 confirmClear=false;if(!desk.hidden)paintDesk(true)
}
// Use object URLs only for the lifetime of the visible image. Originals and thumbnails
// follow the same verified, encrypted path as geometry, not a second plain HTTP cache.
async function localPicture(img,k){
 try{
  const data=await binary(k);
  if(!img.isConnected)return;
  const url=URL.createObjectURL(new Blob([data],{type:'image/webp'}));
  const release=()=>URL.revokeObjectURL(url);
  img.addEventListener('load',release,{once:true});img.addEventListener('error',release,{once:true});img.src=url
 }catch{img.onerror?.(new Event('error'))}
}
let thumbs;
function watchGallery(){
 thumbs?.disconnect();
 const nodes=document.querySelectorAll('.wall img[data-art]');
 if(!window.IntersectionObserver){for(const pic of nodes)localPicture(pic,pic.dataset.art);return}
 thumbs=new IntersectionObserver(rows=>{
  for(const entry of rows)if(entry.isIntersecting){
   const pic=entry.target;thumbs.unobserve(pic);localPicture(pic,pic.dataset.art)
  }
 },{root:body,rootMargin:'170px'});
 for(const pic of nodes)thumbs.observe(pic)
}
function paintDesk(preserve=false){
 const scroll=preserve?$('.well')?.scrollTop||0:0,li=lights[chosen],g=li[1];
 let section='';
 if(tab==='light'){
  const settings=S.env;
  section='<div class="segments palettes">'+Object.entries(presets).map(([k,t])=>act('preset.'+k,'<i></i>'+t,k===S.preset)).join('')+'</div>'+
  split('馆内照明',flip('env.0',settings[0]>0,'馆内照明总开关'))+
  range('env.0','亮度',settings[0],0,150)+range('env.1','色温',settings[1],2700,6500,50,' K')+range('env.2','天光',settings[2],0,120)+
  '<div class="torch">'+flip('torch',S.torch>0,'随身灯开关 B')+range('torch','随身灯 B',S.torch,0,125)+'</div>'+
  '<hr>'+split('灯具回路',act('individual',perLamp?'收起单灯':'单灯调节',perLamp))+
  '<div class="circuits">'+circuits.map((name,j)=>'<div>'+flip('env.'+(j+3),settings[3+j]>0,name+'开关')+range('env.'+(j+3),name,settings[3+j],0,150)+'</div>').join('')+'</div>';
  if(perLamp)section+='<section class="perLamp">'+row(select('lightGroup','灯具回路',options([0,1,2,3],g,i=>circuits[i]))+select('light','灯号',options(lampSets[g],chosen,i=>lights[i][0])),jumpBtn(5))+
   row(flip('single',S.watts[chosen]>0,'所选灯具开关'),range('single','单灯',S.watts[chosen],0,150))+
   '<p>'+(!settings[0]||!settings[g+3]?'请先打开总开关和所选回路。':'沿轨道选灯，也可抬头对准灯筒按 E。')+'</p></section>';
  else section+='<p>点击灯筒可单独开关，也能用准星对准后按 E。</p>';
 }else if(tab==='hardware'){
  const device=(i,content)=>'<section class="device" data-device="'+i+'">'+split(devices[i],jumpBtn(i))+content+'</section>';
  section=device(0,'<div class="segments">'+['auto','open','shut'].map((k,i)=>act('door.'+k,['感应','常开','关闭'][i],S.mode===k)).join('')+'</div><p id="doorReadout"></p>')+
   device(1,row(select('win','选择窗扇',options(win.map((_,i)=>i),sashIdx,i=>'窗扇 '+win[i])),act('allwindows.1','全开')+act('allwindows.0','全关'))+range('sash','开度',S.sash[sashIdx],0,68,1,'°'))+
   device(2,'<div class="segments">'+['左扇','右扇'].map((name,i)=>act('cab.'+i,name+(S.cab[i]?'已开':'已关'),S.cab[i])).join('')+act('cab.2',S.cab.every(Boolean)?'全部关':'全部开')+'</div>')+
   device(3,row(select('fan','选择空调',options(S.ac.map((_,i)=>i),fanIdx,i=>'空调 '+two(i+1))),act('allfans','同步六台'))+'<div class="segments">'+['收起','定向','扫风'].map((v,i)=>act('fan.'+i,v,S.ac[fanIdx]===i)).join('')+'</div>')+
   device(4,row(flip('tv',S.tv,'展厅屏幕开关'),select('slide','屏幕画作',options(shows.map(a=>a.id),S.slide,i=>art(i).title)))+'<div class="segments">'+act('slide.-1','上一幅')+act('autoplay',slideAuto?'停止轮播':'轮播',slideAuto)+act('slide.1','下一幅')+'</div>')+
   '<p>交互根据场景中可见的机构模拟。图录里的画作也能投到展厅屏幕上。</p>';
 }else if(tab==='cache'){
  section=split('场景缓存','<small>AES-GCM 256</small>')+'<div class="telemetry" id="localData"></div><p>已访问的模型、画作和光照会分块加密，保存在这个浏览器中。再次进入时，只读取缺少或更新过的资源。加载进度也包含从本机读取的部分。</p><hr>'+
  '<div class="segments">'+act('cache.keep',sceneCache.stats().sticky?'已持久保存':'申请持久保存',sceneCache.stats().sticky)+act('cache.clear',confirmClear?'确认清除':'清除缓存')+(confirmClear?act('cache.cancel','取消'):'')+'</div>'+
  '<p>清除只移除本机的展馆资源，下次访问会重新加载。隐私模式、清理站点数据或存储空间不足都可能让缓存失效。首页仍需访问网络。</p><p>缓存密钥由浏览器保存。加密保护本地文件，浏览器显示时仍会解密。</p>';
 }else{
  section=split('渲染视图','<small>WEBGL 2</small>')+'<div class="segments">'+act('draw.0','实景',!S.drawing)+act('draw.1','结构视图',S.drawing)+'</div><p>结构视图会勾勒模型边缘，以琥珀色标出可交互部件。网格间距约 0.5 米。</p>'+
  split('画面精度','')+'<div class="segments">'+['自动','流畅','精细'].map((v,i)=>act('quality.'+i,v,i===quality)).join('')+'</div>'+
  row('行走起伏',flip('steady',!still,'行走起伏'))+
  '<hr>'+split('区域模型','<small>09</small>')+'<section id="sectors">'+coverage()+'</section><p>点选可前往。基础表示部分模型仍用轻量版，精细表示该区主要模型已载入精细版。</p><hr>'+split('实时渲染','<small>LIVE</small>')+'<div class="telemetry" id="telemetry"></div><p>'+(soft?'浏览器正在用软件绘制。建议开启硬件加速并重启浏览器。':'')+'三角面数按本帧送入渲染器的几何统计。资源大小包含从浏览器缓存读取的场景数据。</p>';
 }
 desk.innerHTML='<header><span><i></i>场景控制</span><span>'+act('reset','重置场景')+act('close',icon('x'),false,'关闭控制面板')+'</span></header>'+
  '<div class="tabs">'+[['light','bulb','灯光'],['hardware','sliders','设备'],['analysis','cube','渲染'],['cache','disks','缓存']].map(([k,i,name])=>act('tab.'+k,icon(i)+name,tab===k)).join('')+'</div><div class="well">'+section+'</div>';
 $('.well').scrollTop=scroll;desk.querySelectorAll('input').forEach(rangePaint);telemetry();reportCache()
}
function rangePaint(el){
 const [type,index]=el.dataset.range.split('.');
 el.nextElementSibling.textContent=el.value+(type==='sash'?'°':index==='1'?' K':'%');
 el.style.setProperty('--pct',((el.value-el.min)/(el.max-el.min))*100+'%')
}
const sectors=[
 ['g9','g12','k0','k1','k2','k3'],['g5','g9','g13'],['g1','g6','g13'],['g4','g1','g2','g13'],['g6','g7','g1','g2'],['g3','g8','g13'],
 ['ywalk','yfa','ybeam','ygate','yfloor'],['ywalk','ysport','ydrain','yfloor'],['ydrain','yfloor','yfa',...Object.keys(CAMPUS.models).filter(k=>k.startsWith('tree')&&CAMPUS.models[k].lo[2]<11)]
];
function resources(i){
 const keys=sectors[i];let done=0,full=0;
 for(const id of keys){
  const test=k=>motor.travel.has(k)||motor.scenery.has(k);
  if(test(id)){done++;full++}else if(test('mini'+id))done++
 }
 const phase=done===keys.length?full===done?'精细':'基础':done?'已载 '+done+'/'+keys.length:'待载入';
 return '<span data-phase="'+(done===keys.length?1:0)+'">'+phase+'</span>'
}
function coverage(){
 return '<div class="coverage">'+names.map((name,i)=>'<button data-ui="sector.'+i+'" class="'+(i===zone?'here':'')+'">'+name+resources(i)+'</button>').join('')+'</div>'
}
function sectorStatus(){
 document.querySelectorAll('[data-model]').forEach(el=>el.innerHTML=resources(+el.dataset.model));
}
function telemetry(){
 const t=$('#telemetry'),q=$('#doorReadout');
 if(q){
  const n=Math.round(100*(1-room.angles[7]/1.5095));
  q.textContent=(S.mode==='auto'?'靠近时自动打开':S.mode==='shut'&&n>0?'门槛处防夹保护':'手动控制')+'  ·  开度 '+n+'%';
 }
 if(t){
  const section=$('#sectors'),html=coverage();
  if(section.dataset.prev!==html){section.innerHTML=html;section.dataset.prev=html}
 }
 if(t)t.innerHTML=[['当前区域',names[zone]||'门廊'],['可见三角面',Number(cv.dataset.faces||0).toLocaleString()],['渲染分辨率',cv.width+' × '+cv.height],['渲染方式',soft?'软件渲染':'WebGL 2'],['最近移动帧率',movingFPS?movingFPS+' FPS':'移动后显示'],['场景资源',flow.stats()],['光照采样',cv.dataset.samples||'0'],['点亮灯具',room.response.filter(x=>x>.002).length+' / '+lights.length],['视点高度',camera.eye[1].toFixed(2)+' m'],['垂直视角',Math.round(2*Math.atan(camera.tan)/R)+'°']].map(([k,v])=>row(k,'<b>'+v+'</b>')).join('');
}
desk.oninput=e=>{
 const el=e.target;if(!el.dataset.range)return;
 const [k,n]=el.dataset.range.split('.'),value=+el.value;
 if(k==='torch'){S.torch=value;torchStatus()}
 else if(k==='sash')S.sash[sashIdx]=value;
 else if(k==='single')S.watts[chosen]=value;
 else{S.env[n]=value;S.preset='';desk.querySelectorAll('.palettes button').forEach(b=>b.setAttribute('aria-pressed','false'))}
 const sw=desk.querySelector('button[data-ui="'+el.dataset.range+'"]');sw?.setAttribute('aria-pressed',String(value>0));
 rangePaint(el);dirty=true
};
function broadcast(id,auto=false){
 slideAuto=auto;slideTimer=0;S.slide=id;S.tv=true;motor.display(id);dirty=true;
}
function advance(inc,auto=false){
 const idx=shows.findIndex(a=>a.id===S.slide);broadcast(shows[(idx+shows.length+inc)%shows.length].id,auto)
}
desk.onchange=e=>{
 const k=e.target.dataset.select;if(!k)return;const v=e.target.value;
 if(k==='win')sashIdx=+v;
 if(k==='fan')fanIdx=+v;
 if(k==='light')chosen=+v;
 if(k==='lightGroup')chosen=lampSets[+v][0];
 if(k==='slide')broadcast(v);
 paintDesk(true);dirty=true
};
function seePart(i){
 const look=(x,z,h,P)=>{[x,z]=free(x,z);relocate(x,z,h,Math.atan2(P[0]-x,z-P[2]),Math.atan2(P[1]-h,Math.hypot(P[0]-x,P[2]-z)))};
 if(i===0)relocate(3.737,48.2,1.55,0,.012);
 if(i===1){
  const p=SYS.pivots[3+sashIdx],d=sashIdx%2?-.225:.225;
  look(10.35,p[2]+d,1.54,[8.72,1.56,p[2]+d]);
 }
 if(i===2)look(5.78,2.43,.73,[6.92,.485,2.335]);
 if(i===3){const p=SYS.pivots[23+4*fanIdx];look(p[0],p[2]+1,1.72,[p[0],p[1],p[2]-.4])}
 if(i===4)look(3.81,38.49,1.57,[3.81,1.66,40.793]);
 if(i===5){
  const [,group,x,y,z,dx,dy,dz]=lights[chosen];
  look(x+.46*dx,z+.46*dz+(group===3?.36:0),2.64,[x,y,z]);
  zoom=1.7;
 }
 if(innerWidth<760||innerHeight<520)showDesk(false);
}
function changeDoor(mode){
 const near=Math.abs(camera.eye[2]-44.7534)<.5&&Math.abs(camera.eye[0]-3.7372)<1.88;
 if(mode==='shut'&&near){toast('请先离开门槛，感应门会保持开启');return}
 S.mode=mode
}
function channel(n){
 powerChange(S.env,n,memory);S.preset='';if(n>=3&&S.env[n]&&!S.env[0])S.env[0]=memory[0]||100
}
function lamp(i){
 const group=lights[i][1]+3;
 if(!S.env[0]||!S.env[group]||!S.watts[i]){
  S.env[0] ||= memory[0]||100;S.env[group] ||= memory[group]||100;S.watts[i] ||=uses[i]||100;
 }else powerChange(S.watts,i,uses);
 S.preset='';
}
function resetSetting(){
 Object.assign(S,room.defaults());uses.fill(100);memory.fill(100);slideAuto=false;still=true;quality=0;window.allowLeaves=false;
 motor.display('');perLamp=false;torchLevel=85;torchStatus();toast('已恢复初始灯光、设备和画质')
}
desk.onclick=e=>{
 const b=e.target.closest('[data-ui]');if(!b)return;
 const [k,v]=b.dataset.ui.split('.'),n=+v;
 switch(k){
 case 'close':showDesk(false);return;
 case 'tab':tab=v;confirmClear=false;break;
 case 'cache':cacheAction(v);return;
 case 'sector':jump(jumps[n]);showDesk(false);return;
 case 'locate':seePart(n);return;
 case 'preset':S.env=room.controls[v].slice();S.preset=v;S.watts.fill(100);break;
 case 'env':channel(n);break;
 case 'torch':toggleTorch();break;
 case 'individual':perLamp=!perLamp;break;
 case 'single':lamp(chosen);break;
 case 'door':changeDoor(v);break;
 case 'allwindows':S.sash.fill(68*n);break;
 case 'cab':if(n===2)S.cab.fill(+!S.cab.every(Boolean));else S.cab[n]=1-S.cab[n];break;
 case 'fan':S.ac[fanIdx]=n;break;
 case 'allfans':S.ac.fill(S.ac[fanIdx]);toast('六台空调已同步');break;
 case 'tv':if(!S.tv)broadcast(S.slide);else{S.tv=false;slideAuto=false;motor.display('')}break;
 case 'slide':advance(n);break;
 case 'autoplay':if(slideAuto)slideAuto=false;else broadcast(S.slide,true);break;
 case 'draw':S.drawing=n;break;
 case 'quality':quality=n;window.allowLeaves=quality===2;break;
 case 'steady':still=!still;break;
 case 'reset':resetSetting();break;
 }
 force=dirty=true;paintDesk(k!=='tab');
 if(k==='individual'&&perLamp)$('.well').scrollTop=$('.well').scrollHeight
};
window.addEventListener('slide-error',()=>{toast('屏幕画面暂未载入，请稍后重试');slideAuto=false;if(!desk.hidden)paintDesk(true)});
function deviceName(i){
 if(i<=2)return (room.angles[7]>.73?'打开':'关闭')+'感应门';
 if(i<=20)return (S.sash[i-3]?'关窗':'开窗')+' · '+win[i-3];
 if(i<=22)return (S.cab[i-21]?'关':'开')+(i===21?'左':'右')+'柜门';
 if(i===47)return S.tv?'关闭展厅屏幕':'点亮展厅屏幕';
 if(i>=48&&i<=50)return '切换'+circuits[i-48];
 if(i<60)return '调节空调风叶 · '+two(1+fanNo(i));
 const j=i-60,l=lights[j];return (S.watts[j]&&S.env[l[1]+3]&&S.env[0]?'关灯':'开灯')+' · '+l[0]
}
function fanNo(i){return i>=51?i-51:Math.floor((i-23)/4)}
function operate(i){
 if(i<=2){changeDoor(room.angles[7]>.73?'open':'shut');if(S.mode==='open')toast('感应门常开 · 可在设备面板恢复感应')}
 else if(i<=20){sashIdx=i-3;S.sash[sashIdx]=S.sash[sashIdx]?0:68}
 else if(i<=22)S.cab[i-21]=1-S.cab[i-21];
 else if(i===47){if(!S.tv)broadcast(S.slide);else{S.tv=false;slideAuto=false;motor.display('')}}
 else if(i>=48&&i<=50){channel(i-45);toast(circuits[i-48]+(S.env[i-45]?'已开启':'已关闭'))}
 else if(i<60){fanIdx=fanNo(i);S.ac[fanIdx]=(S.ac[fanIdx]+1)%3;toast('空调 '+two(fanIdx+1)+' · '+['收起','定向','扫风'][S.ac[fanIdx]])}
 else{chosen=i-60;lamp(chosen);toast(lights[chosen][0]+' · '+(S.watts[chosen]?'已点亮':'已熄灭'))}
 if(!desk.hidden)paintDesk(true);force=dirty=true;
}
// Sweep a walking radius against each moving leaf in plan.
function clearSwing(x,z){
 const cab=x>6.05&&x<7.16&&z>1.69&&z<3.12;
 const sash=x>8.78&&x<9.61&&z<44.58;
 if(!cab&&!sash)return [x,z];
 let touched=false;
 for(let i=cab?21:3;i<=(cab?22:20);i++){
  const k=i*4,X=room.angles[k],Z=room.angles[k+2],a=room.angles[k+3];
  if(Math.abs(Z-z)>.79||!a)continue;
  const side=i%2?1:-1;
  const length=cab?.405:Math.abs(SYS.panes[i-1][7]-SYS.panes[i-1][4])+.085;
  const u=Math.sin(a)*side,v=Math.cos(a)*side;
  const t=lim((x-X)*u+(z-Z)*v,0,length),dx=x-X-u*t,dz=z-Z-v*t,d=Math.hypot(dx,dz);
  if(d>.00001&&d<.183){touched=true;x+=dx*(.183/d-1);z+=dz*(.183/d-1)}
 }
 if(!touched)return [x,z];
 if(cab&&z>1.86&&z<3.0)x=Math.min(x,6.747);
 return [sash?Math.max(8.9,x):x,z]
}
function doorCollision(x,z){
 if(Math.abs(z-44.7534)<.212&&x>.495&&x<6.98&&Math.abs(x-3.7372)>1.5095-room.angles[7]-radius)
  z=44.7534+(camera.eye[2]<44.7534?-.212:.212);
 return [x,z]
}
function roomFrame(dt){
 if(room.tick(dt,camera.eye))dirty=true;
 if(slideAuto&&S.tv&&(slideTimer+=dt)>9){advance(1,true);if(!desk.hidden)paintDesk(true)}
}

function edge(x,z,a,b,w=0,kind=0){edges.push({x,z,a,b,w,kind,dx:a-x,dz:b-z,len:(a-x)**2+(b-z)**2})}
function rect(x,z,a,b,kind=0){
 solid.push([x,z,a,b]);edge(x,z,x,b,0,kind);edge(x,b,a,b,0,kind);edge(a,b,a,z,0,kind);edge(a,z,x,z,0,kind)
}
function poly(v,w=0,kind=1){v.forEach(([x,z],i)=>edge(x,z,...v[(i+1)%v.length],w,kind))}
for(const r of plan.walls)rect(...r);
for(const p of Object.values(plan.panels))edge(...p[0],...p[1],.094,2);
for(const p of plan.desks)poly(p,.008);
for(const [x,z] of plan.chairs)edge(x,z,x,z,.124,3);
for(const t of items.filter(a=>a.kind==='stone'))edge(t.pos[0],t.pos[2]-.065,t.pos[0],t.pos[2]+.09,.162,4);
rect(7.12,47.25,8.72,49.6);rect(8.18,45.1,8.8,45.88);rect(5.46,44.5,5.76,45.23);rect(1.68,44.5,2.02,45.23);
rect(7.27,.18,7.79,1.99);rect(7.72,4.86,8.59,6.05);rect(8.04,41.42,8.57,43.85);
edge(2.62,5.52,4.94,5.52,.099,1);
const radius=.173;
function push(x,z){
 for(let j=0;j<5;j++){
  let hit=false;
  x=lim(x,.285,8.36);z=lim(z,.305,49.375);
  for(const e of edges){
   if(z>Math.max(e.z,e.b)+.65||z<Math.min(e.z,e.b)-.65||x>Math.max(e.x,e.a)+.65||x<Math.min(e.x,e.a)-.65)continue;
   const t=e.len?lim(((x-e.x)*e.dx+(z-e.z)*e.dz)/e.len,0,1):0;
   const dx=x-e.x-t*e.dx,dz=z-e.z-t*e.dz,d=Math.hypot(dx,dz),r=radius+e.w;
   if(d<r&&d>1e-8){x+=dx*(r/d-1);z+=dz*(r/d-1);hit=true}
  }
  if(!hit)break
 }
 return doorCollision(lim(x,.285,8.36),lim(z,.305,49.375))
}
function valid(x,z){return access(x,z)}
function validRoom(x,z){
 if(x<.26||z<.28||x>8.39||z>49.4||solid.some(([a,b,c,d])=>x>a&&x<c&&z>b&&z<d))return false;
 for(const v of plan.desks){
  let inside=false;
  for(let i=0,j=v.length-1;i<v.length;j=i++){
   const [a,b]=v[i],[c,d]=v[j];if((b>z)!=(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside
  }
  if(inside)return false
 }
 const [a,b]=push(x,z);return Math.hypot(a-x,b-z)<.004
}
function free(x,z){
 if(valid(x,z))return [x,z];
 for(let i=1;i<=60;i++)for(let r=0;r<28;r++){
  let X=x+Math.sin(r*pi/14)*i*.045,Z=z+Math.cos(r*pi/14)*i*.045;
  if(valid(X,Z))return [X,Z]
 }
 return [3.57,49.36]
}
function relocate(x,z,h,y,p){
 stop();[x,z]=free(x,z);
 viewHeight=h;camBase=h+altitude(x,z);lift=vertical=queued=landed=0;camera.eye=[x,camBase,z];camera.yaw=y;camera.pitch=p;phase=0;zoom=1;force=true;dirty=true;setTarget(null);lastMove=performance.now();zone=-1;resume()
}
function jump(k){
 if(k==='entry')return relocate(3.57,49.36,1.53,.043,.036);
 const p=station(k);if(!p)return;
 relocate(p.pos[0],-p.pos[1],p.pos[2],p.yaw*R,p.pitch*R)
}
function face(t){
 let [a,h,b]=t.pos,x,z,y=1.54;
 if(t.kind==='stone'){x=a+(a<1?.35:a>6?-.3:0);z=b+1.15;y=.86}
 else if(t.kind==='seat'){
  const q=plan.chairs.reduce((u,v)=>(u[0]-a)**2+(u[1]-b)**2<(v[0]-a)**2+(v[1]-b)**2?u:v);
  x=a-Math.sin(q[2])*.282;z=b-Math.cos(q[2])*.282;y=.564
 }else{
  const k=t.k.replace(/_2$/,''),s=station(MUSEUM.best[k])||station('intro');x=s.pos[0];z=-s.pos[1];y=s.pos[2];
  if(t.kind==='label'){
   const d=Math.hypot(x-a,z-b);x=a+(x-a)*.74/d;z=b+(z-b)*.74/d;y=h+.12
  }
 }
 [x,z]=free(x,z);
 relocate(x,z,y,Math.atan2(a-x,z-b),Math.atan2(h-y,Math.hypot(a-x,b-z)));
 if(t.kind==='label'||t.kind==='seat')zoom=1.75;
 if(t.kind==='art'&&t.k==='P6b1'){
  const dist=Math.hypot(a-x,b-z,h-y),aspect=innerWidth/innerHeight;
  zoom=lim(Math.min(aspect*.88/t.w,.81/t.h)*2*dist*(aspect<1?.82:.615),.82,3)
 }
}
function mapDraw(canvas,small){
 const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,[x,H,z]=camera.eye,angle=camera.yaw;
 ctx.resetTransform();ctx.clearRect(0,0,w,h);ctx.save();
 ctx.translate(w/2,h/2);
 if(small){ctx.beginPath();ctx.arc(0,0,w*.463,0,pi*2);ctx.clip();ctx.rotate(-angle)}
 else ctx.rotate(pi/2);
 const s=small?w/(zone>=6?15:10.1):w/57;
 ctx.scale(s,s);ctx.translate(small?-x:-14.65,small?-z:-26.2);
 if(window.pathMap){
  if(!window.pathLayer){
   let c=document.createElement('canvas');c.width=960;c.height=1392;let g=c.getContext('2d'),im=g.createImageData(960,1392);
   for(let i=0;i<pathMap.length;i++)if(pathMap[i]){
    const j=i*4;im.data[j]=194;im.data[j+1]=205;im.data[j+2]=173;im.data[j+3]=small?88:67
   }
   g.putImageData(im,0,0);window.pathLayer=c
  }
  ctx.drawImage(window.pathLayer,-6,-2,40,58);
  ctx.fillStyle='#94ad75b0';ctx.lineWidth=.045;ctx.strokeStyle='#bcd7a36a';
  for(const [a,b,w,d]of [[18.9,16.9,2.7,6.2],[26,36,2.45,10.6],[25,12,1.4,10],[11.36,37.8,2.02,9.1],[18,5.1,.92,.86],[21.4,3.2,1.06,.86]]){
   ctx.beginPath();ctx.ellipse(a,b,w,d,0,0,Math.PI*2);ctx.fill();ctx.stroke()
  }
  ctx.fillStyle='#d1b088bd';ctx.fillRect(12.49,23.84,1.54,2.72);ctx.fillRect(15,13.2,.96,1.3);
  if(!small){
   ctx.strokeStyle='#bcb3a188';ctx.lineWidth=.16;ctx.strokeRect(28.98,-.08,4.08,47.51);
   ctx.strokeRect(8.68,47.55,20.3,5.17);
   for(let d=.1;d<47;d+=4.88)ctx.fillRect(29.15,d,.34,.38)
  }
 }
 ctx.strokeStyle=small?'#f8edcf28':'#f5deb51c';ctx.lineWidth=.018;
 for(let a=0;a<9;a++){ctx.beginPath();ctx.moveTo(a,0);ctx.lineTo(a,49.53);ctx.stroke()}
 for(let b=0;b<50;b++){ctx.beginPath();ctx.moveTo(0,b);ctx.lineTo(8.616,b);ctx.stroke()}
 ctx.lineCap='round';ctx.lineJoin='round';
 ctx.strokeStyle='#efead4aa';ctx.lineWidth=.085;ctx.strokeRect(.07,.07,8.49,49.4);
 ctx.fillStyle='#e0d5bd7a';
 for(const [a,b,c,d] of solid)ctx.fillRect(a,b,c-a,d-b);
 for(const e of edges){
  ctx.strokeStyle=['#eee5d8a8','#e6d4b0ad','#f1d6a6d9','#f4e8cb99','#f1cc8e'][e.kind];
  ctx.lineWidth=[.04,.065,.14,.32,.28][e.kind];
  ctx.beginPath();ctx.moveTo(e.x,e.z);ctx.lineTo(e.a,e.b+.00001);ctx.stroke()
 }
 if(!small){
  for(const t of items.filter(a=>a.kind==='art')){
   ctx.fillStyle=collected.has(code(t))?'#e07a4d':'#d5c398';
   ctx.beginPath();ctx.arc(t.pos[0],t.pos[2],.088,0,pi*2);ctx.fill()
  }
  for(let i=0;i<9;i++){
   const r=station(jumps[i]),xx=i===0?3.57:r.pos[0],zz=i===0?49.08:-r.pos[1];
   ctx.save();ctx.translate(xx,zz);ctx.rotate(-pi/2);
   ctx.fillStyle=visited.has(i)?'#b05238':'#29261f';ctx.strokeStyle='#f2dcb3';ctx.beginPath();ctx.arc(0,0,.54,0,pi*2);ctx.fill();ctx.stroke();ctx.fillStyle='#fff7de';ctx.font='bold .6px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(i+1),0,.015);ctx.restore()
  }
 }
 ctx.translate(x,z);ctx.rotate(angle);
 let max=small?4.7:2.45;
 const g=ctx.createRadialGradient(0,0,.2,0,0,max);
 g.addColorStop(0,'#ffe3a2ac');g.addColorStop(1,'#feda8600');
 ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(0,0);const F=Math.atan(camera.tan*innerWidth/innerHeight);
 ctx.arc(0,0,max,-pi/2-F,-pi/2+F);ctx.closePath();ctx.fill();
 ctx.beginPath();ctx.moveTo(0,-.64);ctx.lineTo(.39,.41);ctx.lineTo(0,.25);ctx.lineTo(-.39,.41);ctx.closePath();ctx.fillStyle='#ffdc90';ctx.strokeStyle='#4c3622';ctx.lineWidth=.06;ctx.stroke();ctx.fill();ctx.restore();
 if(small){
  ctx.translate(w/2,h/2);ctx.strokeStyle='#fff8e89c';ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(0,0,w*.478,0,2*pi);ctx.stroke();
  for(let a=0;a<32;a++){
   const d=a%8===0?13:a%4===0?8:4;ctx.lineWidth=a%8?1.7:3;
   ctx.beginPath();ctx.moveTo(0,-w*.47);ctx.lineTo(0,-w*.47+d);ctx.stroke();ctx.rotate(pi/16)
  }
 }
}
function compass(){
 let c=$('#compass canvas'),g=c.getContext('2d'),yaw=camera.yaw/R;
 g.clearRect(0,0,c.width,c.height);g.save();g.translate(340,17);g.textAlign='center';g.textBaseline='top';g.font='500 21px "Segoe UI", "Microsoft YaHei"';
 const f=g.createLinearGradient(-336,0,336,0);
 for(let [k,v] of [[0,'#fff1d600'],[.3,'#fff4da96'],[.5,'#fff4dbe6'],[.7,'#fff4da96'],[1,'#fff1d600']])f.addColorStop(k,v);
 g.fillStyle=f;g.fillRect(-335,20,670,1.7);
 for(let j=Math.floor(yaw/5)-13;j<Math.floor(yaw/5)+14;j++){
  let x=(j*5-yaw)*5.25,h=j%9?j%3?6:12:18;
  g.fillRect(x-1,20-h,2,h);
  if(j%9===0){const i=(j/9%8+8)%8;g.fillText(['尽端','窗侧','窗廊','窗侧','门廊','墙侧','长墙','墙侧'][i],x,39)}
 }
 g.fillStyle='#ffe3a1';g.beginPath();g.moveTo(0,34);g.lineTo(-7,22);g.lineTo(7,22);g.closePath();g.fill();g.restore()
}
function hud(){
 let i=outsideLocation(camera.eye[0],camera.eye[2]);if(i<0)i=area(camera.eye[2]);
 if(i!==zone){
  zone=i;const fresh=!visited.has(i);visited.add(i);store();
  $('#zone').textContent=names[i];$('#whereNum').textContent='AREA  '+two(i+1)+'  /  09';
  $('#progress').innerHTML=names.map((_,k)=>'<i class="'+(visited.has(k)?'y':'')+'"></i>').join('');
  if(fresh&&visited.size===9)toast('已走遍馆内六区与室外三处')
 }
 mapDraw($('#radar'),true);compass()
}
function title(t){
 if(t.kind==='stone')return ['左抱鼓石','左麒麟','右麒麟','右抱鼓石'][+t.k[1]-1];
 if(t.kind==='seat')return t.k+'  ·  椅背资产签';
 if(t.kind==='label')return '展签  ·  '+slip(t.k).name;
 return art(t.k)?.title||t.k
}
function setTarget(t){
 if(t?.kind==='device'&&t.index===live?.index&&t.name===live?.name)return;
 if(t===live)return;live=t;
 $('#aim').classList.toggle('found',!!t);$('#target').hidden=!t;
 $('#target').classList.toggle('deviceAim',t?.kind==='device');
 $('#target').classList.toggle('artAim',t?.kind==='art');
 $('#target use').setAttribute('href',t?.kind==='device'?'#sliders':'#zoom');
 $('#target span').textContent=t?.kind==='device'?t.name:t?'细看  '+title(t):''
}
function withinReach(actor){
 if(actor>=1&&actor<=SYS.lights.length+59&&actor!==57&&actor!==58&&actor!==59){
  const d=actor>=60?lights[actor-60].slice(2,5):actor<=2?[3.737,1.53,44.7534]:
    actor===47?[3.81,1.63,40.793]:actor>=51?SYS.pivots[23+4*(actor-51)]:SYS.pivots[actor];
  if(Math.hypot(d[0]-camera.eye[0],d[1]-camera.eye[1],d[2]-camera.eye[2])<(actor<=2?5.65:actor>=60?5.8:actor===47?5.4:4.25)){
   return true
  }
 }
 return false;
}
function detect(id,actor){
 if(withinReach(actor))return setTarget({kind:'device',index:actor,name:deviceName(actor)});
 const [x,h,z]=camera.eye;
 let o=items[id-1];
 if(o&&Math.hypot(x-o.pos[0],h-o.pos[1],z-o.pos[2])>(o.kind==='seat'?2.4:o.kind==='stone'?5.9:o.k==='A00'?9:6.5)*Math.sqrt(zoom))o=null;
 if(!o&&z>27&&z<38.7){
  const yaw=camera.yaw,pitch=camera.pitch;
  let best=2.38;
  for(let a of items){
   if(a.kind!=='seat')continue;
   let dx=a.pos[0]-x,dy=a.pos[1]+.13-h,dz=a.pos[2]-z,w=dx*Math.sin(yaw)-dz*Math.cos(yaw);
   if(w<.01||w>best)continue;
   if(Math.abs(dx*Math.cos(yaw)+dz*Math.sin(yaw))<.215&&Math.abs(dy-w*Math.tan(pitch))<.22){o=a;best=w}
  }
 }
 setTarget(o||null)
}
function stop(){
 keys.clear();stick=[0,0];drag=null;speedX=speedZ=0;focus=false;$('#touchMove span').style.transform='';
}
function crouch(){viewHeight=viewHeight<1.08?1.58:.69;dirty=true;$('#touchBtns button').textContent=viewHeight<1.08?'起':'蹲'}
function rotate(dx,dy,f=.0025){
 camera.yaw+=dx*f/Math.pow(zoom,.75);camera.pitch=lim(camera.pitch-dy*f/Math.pow(zoom,.75),-1.542,1.542);dirty=true;lastMove=performance.now()
}
// Camera base follows the floor. Ballistic displacement is integrated separately.
let lift=0,vertical=0,queued=0,landed=0,camBase=1.53,frameEMA=16.67,frameN=0;
let lastHUD=0,controlsRead=0,profile=0,startFrames=0,frameTotal=0,movingFPS=0;
function leap(){
 if(!ready||mode||viewHeight>2.75)return;
 if(lift<=0||vertical<-.9&&lift<.23){queued=.125;dirty=true}
}
function airborne(dt){
 if(lift===0&&queued>0){vertical=3.04;queued=0}
 queued=Math.max(0,queued-dt);
 if(!vertical&&!lift)return false;
 lift+=vertical*dt-4.905*dt*dt;vertical-=9.81*dt;
 const maxRise=Math.max(0,2.94-viewHeight);
 if(lift>maxRise){lift=maxRise;vertical=Math.min(0,vertical)}
 if(lift<=0){lift=vertical=0;landed=still?0:.115}
 return true
}
function cadence(ms){
 if(ms>0&&ms<400){
  frameEMA+=(Math.min(ms,95)-frameEMA)*.12;
  if(++frameN>=28){
   // Hysteresis avoids switching motion resolutions on isolated slow frames.
   if(frameEMA>33&&profile<2)profile++;else if(frameEMA<20&&profile>0)profile--;
   frameN=0
  }
 }
 startFrames++;frameTotal+=ms;
 if(frameTotal>=550){movingFPS=Math.round(startFrames*1000/frameTotal);startFrames=frameTotal=0}
}
function remember(){
 if(!ready)return;
 try{sessionStorage.setItem('hmz.pose.2',JSON.stringify([location.hash,camera.eye[0],camera.eye[2],viewHeight,camera.yaw,camera.pitch,zoom]))}catch{}
}
function rejoin(){
 if(performance.getEntriesByType('navigation')[0]?.type!=='reload')return false;
 try{
  const [route,x,z,h,y,p,m]=JSON.parse(sessionStorage.getItem('hmz.pose.2')||'[]');
  if(location.hash!==route||![x,z,h,y,p,m].every(Number.isFinite)||!valid(x,z))return false;
  relocate(x,z,lim(h,.24,3.01),y,lim(p,-1.542,1.542));zoom=lim(m,.82,5);
  return true
 }catch{return false}
}
addEventListener('pagehide',remember);
function frame(now){
 requestAnimationFrame(frame);
 if(!ready||mode||document.hidden){lastTime=now;return}
 const rawMS=now-lastTime;
 if(wasMoving)cadence(rawMS);
 let dt=lim(rawMS/1000,.001,soft?.118:.06);lastTime=now;
 const k=key=>+keys.has(key), forward=k('KeyW')+k('ArrowUp')-k('KeyS')-k('ArrowDown')-stick[1],side=k('KeyD')-k('KeyA')+stick[0];
 const turn=k('ArrowRight')-k('ArrowLeft'),tilt=k('KeyR')-k('KeyV');
 if(turn||tilt)rotate(turn,-tilt,1.64*dt);
 if(k('KeyQ')||k('KeyZ'))viewHeight=lim(viewHeight+(k('KeyQ')-k('KeyZ'))*dt*1.45,.24,3.01);
 let [x,h,z]=camera.eye,run=k('ShiftLeft')||k('ShiftRight'),gain=focus?.49:viewHeight<1?.92:run?3.48:1.84;
 const v=gain/Math.max(1,Math.hypot(forward,side)),a=1-Math.exp(-dt*15);
 let c=Math.cos(camera.yaw),s=Math.sin(camera.yaw);
 speedX+=((c*side+s*forward)*v-speedX)*a;speedZ+=((s*side-c*forward)*v-speedZ)*a;
 let speed=Math.hypot(speedX,speedZ);
 if(speed<.015){speed=0;speedX=speedZ=0}
 let steps=Math.max(1,Math.ceil(speed*dt/.05));
 if(speed>0)for(let i=0;i<steps;i++)[x,z]=step(x,z,dt*speedX/steps,dt*speedZ/steps);
 phase+=dt*speed*4.7;
 const goal=altitude(x,z)+viewHeight+(still?0:.009*Math.sin(phase*2)*Math.min(speed,2));
 const flight=airborne(dt);
 camBase+=(goal-camBase)*(1-Math.exp(-dt*14));
 landed=Math.max(0,landed-dt);h=camBase+lift-.017*Math.sin(pi*landed/.115);
 const want=(innerWidth<innerHeight?.82:.615)/(focus?Math.max(zoom,2.25):zoom);
 camera.tan+=(want-camera.tan)*(1-Math.exp(-dt*16));
 const moving=flight||landed>0||speed>0||turn||tilt||Math.abs(want-camera.tan)>.0003||Math.abs(camBase-goal)>.00045;
 [x,z]=clearSwing(x,z);camera.eye=[x,h,z];
 roomFrame(dt);
 if(moving){lastMove=now;dirty=true}
 const active=now-lastMove<315;
 if(wasMoving!==active){dirty=true;force=true;wasMoving=active;frameN=0;startFrames=frameTotal=0;if(!active)remember()}
 if(!dirty&&!force)return;
 const pick=force||(!active&&now-lastPick>200)||now-lastPick>(soft?310:138);
 render(pick,active);if(pick)lastPick=now;
}
function render(pick,active){
 const w=innerWidth,h=innerHeight;
 const cap=soft?(quality===1?520000:quality===2?1650000:960000):quality===1?1024000:quality===2?5800000:motor.low?1640000:3300000;
 const speedMode=soft||quality===1||profile===2?2:profile===1||motor.low?1:0;
 const movingCap=soft?151000:quality===1?572000:speedMode===2?640000:speedMode===1?963000:quality===2?2240000:1660000;
 const full=Math.min(Math.max(devicePixelRatio,1.14),Math.sqrt(cap/w/h));
 const sc=active?Math.min(full,Math.sqrt(movingCap/w/h)):full;
 const q=motor.draw(camera,Math.max(1,Math.round(w*sc)),Math.max(1,Math.round(h*sc)),pick,!active,
  Math.max(1,Math.round(w*full)),Math.max(1,Math.round(h*full)),active?(speedMode===2?2:1):0);localId=q.near;
 if(q.fresh)detect(q.id,q.actor);
 if(live?.kind==='art'){
  const info=$('#artSignal'),full=cv.dataset.high===live.k&&cv.dataset.level==='original';
  const label=full?cv.dataset.paper:'预览';
  if(info.textContent!==label){info.textContent=label;info.classList.toggle('loaded',full)}
 }
 const time=performance.now();
 if(!active||time-lastHUD>48||zone<0){hud();lastHUD=time}
 cv.dataset.samples=q.probes;
 if(!desk.hidden&&(!active||time-controlsRead>250)){telemetry();controlsRead=time}
 dirty=false;force=false;cv.dataset.view=localId;
}
function inspect(){if(!ready||mode)return;render(true,false);if(live?.kind==='device')operate(live.index);else if(live)reader(live);else toast('请对准展品、门窗、灯具或屏幕后按 E')}
function lockMouse(){
 if(!cv.requestPointerLock||touchable)return;
 try{const r=cv.requestPointerLock();r?.catch(()=>toast('拖动鼠标即可环视'))}catch{}
}
document.addEventListener('pointerlockchange',()=>{
 lock=document.pointerLockElement===cv;stop();
 if(!mode&&lock){$('#guide').innerHTML='<span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 行走</span><i></i><span><kbd>Shift</kbd> 加速</span><i></i><span><kbd>E</kbd> 细看</span><i></i><span><kbd>Esc</kbd> 释放鼠标</span>'}
 else $('#guide').innerHTML=guide
});
const guide=$('#guide').innerHTML;
cv.oncontextmenu=e=>e.preventDefault();
cv.onpointerdown=e=>{
 if(mode||!ready)return;cv.focus({preventScroll:true});
 if(e.button===2){focus=true;dirty=true;return}
 if(e.button!==0)return;
 if(lock){if(live)inspect();return}
 cv.setPointerCapture(e.pointerId);
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,dist:0}
};
cv.onpointermove=e=>{
 if(mode||!ready)return;
 if(lock){rotate(e.movementX,e.movementY);return}
 if(!drag||drag.id!==e.pointerId)return;
 let dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 drag.dist+=Math.hypot(dx,dy);drag.x=e.clientX;drag.y=e.clientY;
 rotate(dx,dy,(e.pointerType==='touch'?2.54:2.3)/Math.min(innerWidth,innerHeight))
};
cv.onpointerup=e=>{
 if(e.button===2){focus=false;dirty=true;return}
 if(!drag||drag.id!==e.pointerId||mode)return;
 const tap=drag.dist<5;drag=null;
 if(tap){
  const part=motor.at(e.clientX/innerWidth,e.clientY/innerHeight);
  if(withinReach(part))return operate(part);
  if(e.pointerType==='mouse'&&desk.hidden)lockMouse();
  if(e.pointerType==='touch'&&live&&live.kind!=='device')inspect()
 }
};
cv.onpointercancel=()=>{drag=null;focus=false;dirty=true};
cv.onwheel=e=>{e.preventDefault();zoom=lim(zoom*Math.exp(-e.deltaY*.00153),.82,5);dirty=true};
const pad=$('#touchMove');
function padDrag(e){
 const r=pad.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2,q=Math.max(32,Math.hypot(x,y));stick=[x/q,y/q];$('#touchMove span').style.transform='translate('+32*x/q+'px,'+32*y/q+'px)'
}
pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);padDrag(e)};
pad.onpointermove=e=>{if(pad.hasPointerCapture(e.pointerId))padDrag(e)};
pad.onpointerup=pad.onpointercancel=()=>{stick=[0,0];$('#touchMove span').style.transform=''};
window.addEventListener('blur',stop);window.addEventListener('resize',()=>{dirty=true;force=true;if(mode==='map')drawMap()});
document.addEventListener('visibilitychange',()=>{stop();dirty=true});
const labelNames={art:'书画与陈列',label:'作品展签',stone:'门前石刻',seat:'椅背纸签'};
function subset(){
 return items.filter(a=>a.kind===cat&&(!query||(title(a)+' '+a.k+' '+names[area(a.pos[2])]).toLowerCase().includes(query.toLowerCase()))).sort((a,b)=>cat==='seat'||cat==='stone'?a.k.localeCompare(b.k):b.pos[2]-a.pos[2])
}
function open(m,t,html){
 if(!desk.hidden)showDesk(false);
 stop();if(document.pointerLockElement)document.exitPointerLock();
 mode=m;panel.hidden=false;panel.dataset.mode=m;$('#panel h1').textContent=t;
 $('#return span').textContent=m==='read'&&fromGallery?'返回图录':'返回漫游';body.innerHTML=html;body.scrollTop=0;panel.focus({preventScroll:true})
}
function resume(){
 $('#touchBtns button').textContent=viewHeight<1.08?'起':'蹲';
 mode='';panel.hidden=true;body.replaceChildren();cv.focus({preventScroll:true});fromGallery=false;force=dirty=true;ret=null;cur=null;
}
function back(){
 if(mode==='read'&&fromGallery)gallery(true);else resume()
}
function drawMap(){const c=$('#blueprint');if(c)mapDraw(c,false)}
function map(){
 open('map','展馆地图','<div class="inner"><small>EXPLORATION　 /　足迹 '+two(visited.size)+' / 09</small><h2>选择落脚点</h2><canvas id="blueprint" width="2280" height="1656"></canvas><div class="dest">'+names.map((n,i)=>button('jump.'+i,'<small>0'+(i+1)+'　'+(zone===i?'当前位置':visited.has(i)?'到过':'未到达')+'</small><span>'+n+'</span><b data-model="'+i+'">'+resources(i)+'</b>')).join('')+'</div><p class="text">各区显示主要模型的载入状态，行走时会继续补充精细模型与光照。点击平面图上的空地自由落脚，或按数字键 1 至 9 前往馆内及庭院。金色箭头表示你的位置与朝向，橙色圆点表示已细看的书画。</p></div>');
 drawMap();
 $('#blueprint').onclick=e=>{
  let b=e.currentTarget.getBoundingClientRect(),z=26.2-(e.clientX-b.x-b.width/2)*57/b.width,x=14.65+(e.clientY-b.y-b.height/2)*57/b.width;
  let i=jumps.findIndex(k=>Math.hypot(x-station(k).pos[0],z+station(k).pos[1])<.89);
  if(i!==-1)jump(jumps[i]);else {const [a,b]=free(x,z);if(Math.hypot(x-a,z-b)>2.08){body.querySelector('h2').textContent='请选择可通行的浅色区域';return}relocate(a,b,1.59,camera.yaw,0)}
 }
}
function thumb(a){return a.kind==='art'?'mini'+a.k:'small'+a.kind+a.k}
let scroll=0;
function gallery(keep=false){
 if(!keep){scroll=0;query=''}
 open('gallery','馆藏与细节','<div class="inner"><div class="choice">'+Object.keys(labelNames).map(k=>button('cat.'+k,labelNames[k]+'　'+items.filter(a=>a.kind===k).length,cat===k?'active':'')).join('')+'<input placeholder="搜索名称、编号或展区" aria-label="检索图录" value="'+esc(query)+'"></div><div class="wall"></div></div>');
 function list(){
  $('.wall').innerHTML=subset().map(a=>button('read.'+a.kind+'.'+a.k,'<div class="mat"><img decoding="async" data-art="'+thumb(a)+'" alt=""></div><small>'+names[area(a.pos[2])]+'　/　'+a.k+(collected.has(code(a))?'　· 已阅':'')+'</small><span>'+esc(title(a))+'</span>')).join('')||'<p class="text">没有匹配的条目</p>';watchGallery()
 }
 list();$('.choice input').oninput=e=>{query=e.target.value.trim();list()};body.scrollTop=scroll
}
let scalePhoto,nativePhoto;
function reader(o,idx=0){
 if(!o)return;
 if(mode==='gallery'){fromGallery=true;scroll=body.scrollTop}
 if(!fromGallery){cat=o.kind;query=''}
 cur=o;collected.add(code(o));store();
 let k=o.k,url='',note='',options=[],more='',num=items.indexOf(o),zoneTxt=names[area(o.pos[2])];
 if(o.kind==='art'){
  const r=art(k);note=r.note||r.basis;const usePlate=!PORTABLE&&flow.canRefine(k)&&!navigator.connection?.saveData;
  options.push(['作品全貌',(usePlate?'original':'art')+k],['带框细看','frame'+k]);
  for(const l of SLIPS.filter(q=>q.key===k||q.key===k+'_2'))options.push([l.key===k?'作品展签':'另一张展签','label'+l.key]);
  if(!PORTABLE&&!usePlate)options.push(['原尺寸图 · '+flow.size('original'+k),'original'+k]);
  if(k==='P6b1')note='下方题记起首可辨「紫藤一名」。现场角签印有《梅石图》，暂用画面内容作检索名。未找到可核实为同一幅的官方扫描件。';
 }else if(o.kind==='label'){
  const l=slip(k);
  note=[l.status,l.kind,l.dimensions,l.year].filter(Boolean).join('　')+'。'+(l.note||'');
  options=[['签面','label'+k],['对应作品','art'+k.replace(/_2$/,'')]];

 }else if(o.kind==='stone'){
  const i=+k[1];note='可绕到石刻背面观察轮廓。可切换局部、正面、侧面和背面图。局部浅纹与背面为近似重建。';
  options=['全貌','局部','正面','侧面','背面'].map((n,j)=>[n,'stone'+two(1+i+j*4)]);

 }else{
  note='椅号用于馆内定位。纸签依照实拍版式复排，条形码仅作外观示意，不能用于识别资产编号。';
  options=[['复排版','card'+k],['椅背近景','back'+k]];

 }
 if(idx>=options.length)idx=0;
 const [label,src]=options[idx],readyTitle=title(o);
 const plate=o.kind==='art',source=plate?(['L06','I00b','I05b','P4f2','P5b2','P6a1'].includes(k)?'现场影像与公开图版配准':k==='P6b1'?'现场多帧合成':'现场影像重建'):'';
 const byline=plate?'<div class="plateInfo"><div>'+source+'</div><div>画面底图　'+art(k).shape.join(' × ')+' px</div><div id="plateLevel">读取中…</div></div>':'';
 open('read',labelNames[o.kind],'<div class="reader"><div class="viewer"><small id="photoStat">载入图像…</small><img id="photo" alt="'+esc(readyTitle)+'">'+button('prev',icon('back'),'pager')+button('next',icon('back'),'pager next')+'<div class="zoomtools">'+button('minus','−')+button('reset','适应窗口')+button('native','1∶1')+button('plus','＋')+'</div></div><div class="bio"><small>'+zoneTxt+'　 /　 '+k+'</small><h2>'+esc(readyTitle)+'</h2><div class="switcher">'+options.map(([n],j)=>button('photo.'+j,n,j===idx?'active':'')).join('')+'</div>'+byline+'<p>'+esc(note)+'</p><div class="tools">'+button('go',icon('pin')+'前往现场','em')+(o.kind==='art'&&shows.some(s=>s.id===k)?button('cast','投到展厅屏幕'):'')+'</div><p>滚轮或双指放大，拖动查看局部。<br>按 ← → 切换，Esc 返回漫游。</p></div></div>');
 const box=$('.viewer'),img=$('#photo');let scale=1,x=0,y=0;let touches=new Map();
 function fix(){const X=Math.max(0,(img.clientWidth*scale-box.clientWidth*.86)/2),Y=Math.max(0,(img.clientHeight*scale-box.clientHeight*.8)/2);x=lim(x,-X,X);y=lim(y,-Y,Y);img.style.transform='translate('+x+'px,'+y+'px) scale('+scale+')'}
 scalePhoto=(s,dx=0,dy=0)=>{const sc=s?lim(scale*s,1,22):1;x=dx+(x-dx)*sc/scale;y=dy+(y-dy)*sc/scale;scale=sc;fix()};
 const photoStat=$('#photoStat');
 let showing=src,available=false,atNative=false;
 nativePhoto=()=>{
  if(!available){atNative=true;return}
  const ratio=img.naturalWidth/(Math.max(1,img.clientWidth)*Math.max(.5,devicePixelRatio));
  x=y=0;scale=lim(ratio,.2,28);fix()
 };
 img.onload=()=>{
  if(!img.isConnected)return;
  available=true;photoStat.hidden=true;fix();
  if(atNative)nativePhoto();
  const badge=$('#plateLevel');
  if(badge){
   const title=showing.startsWith('original')?'底图':showing.startsWith('art')?'预览':showing.startsWith('label')?'展签':'装裱';
   badge.textContent='正在看　'+title+' · '+img.naturalWidth+' × '+img.naturalHeight+' px';
   if(showing===('art'+k)&&showing!==src)badge.textContent+='（暂用预览）'
  }
 };
 img.onerror=()=>{
  if(!img.isConnected)return;
  if(showing.startsWith('original')){
   showing='art'+k;photoStat.textContent='底图暂不可用，读取预览…';localPicture(img,showing);return
  }
  photoStat.textContent='图片未载入，请切换视图或重新打开';
  const badge=$('#plateLevel');if(badge)badge.textContent='读取未完成'
 };localPicture(img,src);
 box.onwheel=e=>{e.preventDefault();const r=box.getBoundingClientRect();scalePhoto(Math.exp(-e.deltaY*.0019),e.clientX-r.x-r.width/2,e.clientY-r.y-r.height/2)};
 box.ondblclick=e=>{if(!e.target.closest('button'))scalePhoto(scale>1?0:2.5)};
 box.onpointerdown=e=>{if(e.target.closest('button'))return;box.setPointerCapture(e.pointerId);touches.set(e.pointerId,[e.clientX,e.clientY])};
 box.onpointermove=e=>{
  const prev=touches.get(e.pointerId);if(!prev)return;
  const a=e.clientX,b=e.clientY;
  if(touches.size===2){
   const q=Array.from(touches).find(p=>p[0]!==e.pointerId)[1];scalePhoto(Math.hypot(q[0]-a,q[1]-b)/Math.max(1,Math.hypot(q[0]-prev[0],q[1]-prev[1])))
  }else{x+=a-prev[0];y+=b-prev[1];fix()}
  touches.set(e.pointerId,[a,b])
 };
 box.onpointerup=box.onpointercancel=e=>touches.delete(e.pointerId)
}
function cycle(n){const a=subset();reader(a[(a.indexOf(cur)+n+a.length)%a.length])}
function help(){
 const keys=[['前后左右','W A S D'],['加速','Shift'],['跳跃','空格'],['拖动环视','鼠标 / 触屏'],['锁定 / 释放鼠标','单击画面 / Esc'],['转身 / 抬头低头','← → / R V'],['蹲下 / 起身','C'],['升高 / 降低视点','Q / Z'],['变焦 / 临时放大','滚轮 / 右键'],['看展品或操作设备','E'],['场景控制','L'],['随身灯','B'],['地图 / 图录','M / G'],['展馆与庭院','1 – 9'],['隐藏界面 / 全屏','H / F'],['前往内院球台','P'],['回到门口','Home']];
 open('help','漫游设置','<div class="inner keys"><small>HUANG MIAOZI ART MUSEUM</small><h2>操作说明</h2><dl>'+keys.map(([a,b])=>'<div><dt>'+a+'</dt><dd>'+b+'</dd></div>').join('')+'</dl><div class="choice">'+['自动画质','流畅','精细'].map((k,i)=>button('qualitySet.'+i,k,i===quality?'active':'')).join('')+button('steady',still?'步行起伏已关':'步行起伏已开')+'</div><p class="text">按 L 或点右上角的「控制」调节光线、开关设备或切换渲染视图。按 B 开关随身灯，光束会跟随视线。选「设备」里的「定位」可前往操作点。对准灯具、墙面开关、门窗、空调或屏幕按 E，在触屏上可直接点提示。灯效、开合幅度及回路分配均为模拟。</p><p class="text">触屏用左侧摇杆移动，在右侧滑动环视。靠近画框、纸签或石刻，点按中央提示即可细看。通过图录可直达各物件。按 7 到回廊，8 到球台，9 到庭院绿岛。外廊及庭院可步行，校舍内部没有拍摄依据。</p><p class="text">在画前停留即可载入细节，数字显示墙上贴图的实际像素。大图及省流模式下，按 E 后可选「原尺寸图」，再点「1∶1」查看像素。底图尺寸指本项目保存的文件，实际细节受拍摄和反光限制。精细画质将加载全精度馆内几何和附近的树冠细节，使用移动网络时请留意流量。</p><p class="text">本馆依照全景影像重建，尺寸与遮挡处为估计。书画、展签及器物按已有现场资料整理。庭院、外廊及对楼可见面来自三维工程。远端校舍仅重建外立面，树木和器械为参考视频拟合。可在图录中查阅单件资料。</p></div>')
}
async function full(){
 try{
  if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else toast('此浏览器暂不支持全屏，可横屏浏览')
 }catch{toast('可使用浏览器自带的全屏功能')}
}
function action(command){
 const [a,b,c]=command.split('.');
 switch(a){
 case 'desk':if(ready&&!mode)showDesk(desk.hidden);break;
 case 'cast':broadcast(cur.k);seePart(4);tab='hardware';toast('已投到展厅屏幕，可按 L 换画');break;
 case 'return':back();break;
 case 'close':resume();break;
 case 'map':map();break;
 case 'gallery':gallery();break;
 case 'help':help();break;
 case 'quality':jump('garden');break;
 case 'inspect':inspect();break;
 case 'read':reader(by(c,b));break;
 case 'cat':cat=b;gallery();break;
 case 'prev':cycle(-1);break;
 case 'next':cycle(1);break;
 case 'photo':reader(cur,+b);break;
 case 'go':face(cur);break;
 case 'native':nativePhoto();break;
 case 'minus':scalePhoto(.67);break;
 case 'plus':scalePhoto(1.55);break;
 case 'reset':scalePhoto(0);break;
 case 'jump':jump(jumps[+b]);break;
 case 'full':full();break;
 case 'leap':leap();break;
 case 'crouch':crouch();break;
 case 'zoom':zoom=zoom<1.25?2:zoom<2.5?4:1;dirty=true;break;
 case 'qualitySet':quality=+b;window.allowLeaves=!PORTABLE&&quality===2;dirty=true;help();break;
 case 'steady':still=!still;help();break;
 }
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b){b.blur();action(b.dataset.act)}});
window.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey||!ready)return;
 if(e.code==='Escape'){
  if(!desk.hidden){showDesk(false);e.preventDefault()}else if(mode){e.preventDefault();resume()}else if(!lock){document.body.classList.remove('quiet');zoom=1;dirty=true}
  return
 }
 if(e.code==='Space'&&!mode&&!['INPUT','SELECT','BUTTON'].includes(e.target.tagName)){e.preventDefault();if(!e.repeat)leap();return}
 if(e.code==='KeyL'&&!e.repeat&&!mode){showDesk(desk.hidden);return}
 if(['INPUT','SELECT'].includes(e.target.tagName)&&(!desk.hidden&&/^Arrow|^Home|^End/.test(e.code)||mode))return;
 let k=e.code;
 if(mode==='read'&&['ArrowLeft','ArrowRight'].includes(k)){cycle(k==='ArrowLeft'?-1:1);return}
 if(k==='KeyF'&&!e.repeat){e.preventDefault();full();return}
 if((!mode||mode==='map')&&/^Digit[1-9]$/.test(k)){jump(jumps[+k[5]-1]);return}
 if((!mode||mode==='map'||mode==='gallery'||mode==='help')&&!e.repeat){
  const m={KeyM:'map',KeyG:'gallery',Slash:'help',F1:'help'}[k];
  if(m){e.preventDefault();action(mode===m?'close':m);return}
 }
 if(mode)return;
 if(['KeyA','KeyD','KeyW','KeyS','KeyQ','KeyZ','KeyR','KeyV','ShiftLeft','ShiftRight','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(k)){
  keys.add(k);dirty=true;e.preventDefault();return
 }
 if(e.repeat)return;
 switch(k){
 case 'KeyB':toggleTorch();if(!desk.hidden)paintDesk(true);break;
  case 'KeyC':crouch();break;
 case 'Home':e.preventDefault();jump('entry');break;
 case 'KeyE':inspect();break;
 case 'KeyP':action('quality');break;
 case 'KeyH':if(!desk.hidden)showDesk(false);document.body.classList.toggle('quiet');break;
 case 'Digit0':zoom=1;dirty=true;break;
 case 'Equal':zoom=lim(zoom*1.3,.82,5);dirty=true;break;
 case 'Minus':zoom=lim(zoom/1.3,.82,5);dirty=true;break;
 }
});
window.addEventListener('keyup',e=>keys.delete(e.code));
function fallback(e){
 ready=false;desk.hidden=true;$('#cover').hidden=true;
 const msg=e.status===403?'资源访问被拒绝，请在普通浏览窗口打开网页并允许发送网站来源。':'请确认网络畅通，浏览器已开启图形加速并支持 WebGL 2。';
 open('fallback','无法载入漫游','<div class="inner"><h2>黄苗子艺术馆</h2><p class="text">'+msg+'</p><p class="text">'+esc(String(e).slice(0,130))+'</p></div>');
 $('#panel>header').innerHTML='<span>未载入三维场景</span><a href="" class="pill">重新打开</a>';
 console.warn('walk fallback',String(e))
}
async function init(){
 try{
  motor=makeWalk(cv,invalidate);soft=motor.soft;
  cv.onwebglcontextlost=e=>{e.preventDefault();fallback('图形设备连接中断')};
  room.tick(.1,camera.eye);await motor.start(camera.eye,()=>{});
  ready=true;force=true;
  const route=location.hash.slice(1).split('/');
  if(!rejoin()){
   if(jumps.includes(route[0]))jump(route[0]);
   if(route[0]==='see'&&by(route[2],route[1]))face(by(route[2],route[1]));
  }
  flow.finish();render(true,false);requestAnimationFrame(frame);
  $('#cover').className='done';setTimeout(()=>$('#cover').hidden=true,500);
  cv.focus({preventScroll:true});document.body.dataset.ready='1';
 }catch(e){fallback(e)}
}
init()
})();
}catch(e){
 console.error('展馆加载失败',e);
 message('未能载入展馆',e.status===403?'资源服务拒绝了访问。请从艺术馆网页直接进入，允许浏览器发送网站来源。':'请检查网络连接。如果使用了限制跨站资源的隐私模式，可使用普通浏览窗口打开。');
}
})();