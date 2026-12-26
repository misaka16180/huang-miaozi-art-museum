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
 if(k==='archiveA00')return '原尺寸图 · 登香山西城楼';
 if(k==='fieldA00')return '现场合成 · 登香山西城楼';
 if(k==='console9')return '报告席一体机';
 if(k.startsWith('field'))return '现场合成';
 if(k.startsWith('edition'))return '期刊封面';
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

// A record lives past the progress toast. Files that fail remain addressable until a real retry succeeds.
const ledger=new Map(),faults=new Map(),samples=[],staged=new Set();
let inbound=0,stamp=0,starting=performance.now(),lastByte=starting,nextUpdate=0;
const tick=()=>performance.now();
const safe=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const landscape={ynav:'庭院通行图',ysun:'庭院光照',yprint:'校园图文与地面',ywalk:'门前铺地与步道',ysport:'球台与球网',ydrain:'庭院排水和树池',ybeam:'回廊立柱与梁',ygate:'入口门架',yfloor:'庭院铺装',yfa:'对楼立面'};
function title(k){
 const key=k.replace(/^mini/,'');
 if(/^card|^smallseat|^back/.test(k))return (k.startsWith('back')?'椅背近景':'椅背纸签')+' · '+k.replace(/^(card|smallseat|back)/,'');
 if(/^stone|^smallstone/.test(k))return '石刻资料 · '+k.replace(/^(stone|smallstone)/,'');
 if(k==='slips')return '展签材质';
 if(k==='m0')return '书画图集';
 if(k==='rig')return '场景设备';
 if(/^label|^smalllabel/.test(k)){
  const id=k.replace(/^(label|smalllabel)/,'');
  const title=window.SLIPS?.find(l=>l.key===id)?.name;
  if(title)return '展签 · '+title
 }
 let name=landscape[key]||setGroup(k);
 if(/^(?:mini)?(?:detail|tree)\d+/.test(k))name=(key.startsWith('detail')?'树冠枝叶 ':'庭院树木 ')+key.replace(/\D/g,'');
 if(/^k[0-3]$/.test(key))name=['入口左抱鼓石','入口左麒麟','入口右麒麟','入口右抱鼓石'][+key[1]];
 if(/^(light|z)/.test(key))name=key.startsWith('z')?'遮挡采样':'环境光照';
 if(/^mini/.test(k))name+=' · 基础';
 if(/^(art|original|frame|mini|label|smalllabel)/.test(k)){
  const a=window.MUSEUM?.art.find(v=>v.id===k.replace(/^(art|original|frame|mini|label|smalllabel)/,''));
  if(a)name=(k.startsWith('label')?'展签':k.startsWith('original')?'底图':'书画')+' · '+a.title
 }
 return name
}
function track(k,file){
 const name=file[0];
 let r=ledger.get(k);
 if(!r){r={key:k,file:name,group:title(k),received:0,len:file[2],state:0,attempt:0,elapsed:0};ledger.set(k,r)}
 batch.set(name,r);
 return r
}
function pulse(bytes){
 const now=tick();if(!bytes)return;
 inbound+=bytes;lastByte=now;
 const q=samples.at(-1);
 if(q&&now-q[0]<110)q[1]+=bytes;else samples.push([now,bytes]);
 while(samples.length>30)samples.shift();
}
function stats(){
 const now=tick();while(samples.length&&now-samples[0][0]>2400)samples.shift();
 const rate=samples.reduce((a,d)=>a+d[1],0)/Math.max(.68,Math.min(2.4,(now-starting)/1000));
 const active=Array.from(ledger.values()).filter(r=>r.state===1).sort((a,b)=>a.mark-b.mark);
 const net=active.filter(q=>q.phase==='net'),slow=net.find(p=>now-p.mark>3800);
 const speed=!navigator.onLine?'已离线':rate>0&&(net.length||now-lastByte<1100)?kb(rate)+'/s':net.length?'等待响应':active.length?'本地读取':'网络空闲';
 return {speed,net:kb(inbound),active,slow,pending:net.length,building:[...staged].filter(k=>ledger.get(k)?.state===2),issues:[...faults.values()],now,rate,local:vault.stats(),ready:completed}
}
function reason(e){
 if(e.status===403)return 'HTTP 403 · 来源校验未通过或访问受限';
 if(e.status===404)return 'HTTP 404 · 未找到文件';
 if(e.status)return 'HTTP '+e.status+' · 资源服务未完成请求';
 if(e.name==='AbortError'||e.idle)return '连续 12 秒未收到数据';
 if(!navigator.onLine||e.message==='offline')return '设备离线';
 if(e.message?.includes('校验')||e.message?.includes('长度'))return '文件校验失败或传输不完整';
 if(e.name==='TypeError'&&/fetch|network|load|stream/i.test(e.message))return '连接中断或浏览器拦截';
 if(e.name==='EncodingError'||/decode|图像|解码/i.test(e.message||''))return '图片解码失败';
 if(e.name==='RangeError'||e.name==='QuotaExceededError')return '设备可用空间不足';
 return '资源读取失败'
}
function issue(k,e,again){
 const id=e.asset||k,old=faults.get(id);
 const r=ledger.get(id);
 if(r){r.state=3;r.abort=null;r.phase='error'}
 const fault={key:id,group:title(id),cause:reason(e),file:r?.file||'',attempt:r?.attempt||1,len:r?.len||0,at:Date.now(),again:again||old?.again};
 faults.set(id,fault);schedule();return fault
}
function retry(k,action){
 const f=faults.get(k);
 if(!f){ledger.get(k)?.abort?.();return}
 faults.delete(k);schedule();
 Promise.resolve().then(action||f.again||(()=>window.binary(k))).catch(e=>issue(k,e,action||f.again))
}
function retryAll(){for(const k of [...faults.keys()])retry(k)}
async function required(k,fn){
 while(true){
  try{return await fn()}catch(e){await new Promise(resolve=>issue(k,e,resolve))}
 }
}
window.addEventListener('online',()=>{if(faults.size)retryAll();schedule()});
window.addEventListener('offline',schedule);
function refreshNotice(s){
 const problem=s.issues[0],stuck=s.slow,rec=problem||stuck;
 const msg=rec?rec.group+' · '+(problem?problem.cause:'已等待 '+Math.floor((s.now-stuck.mark)/1000)+' 秒'):'';
 if(first){
  $id('liveRate').textContent=s.speed;
  $id('phaseHint').textContent=!navigator.onLine?'已离线，恢复网络后将继续':s.active.some(r=>r.phase==='retry')?'连接中断，正在重试':staged.size&&!s.active.length?'正在解码并创建三维场景':s.pending?'下载中 · '+s.pending+' 项':s.active.length?'校验与解密':'准备场景';
  const err=$id('loadIssue');err.hidden=!rec;
  if(rec){
   $id('loadWhy').textContent=msg+'   /   '+rec.key+(s.issues.length>1?' 等 '+s.issues.length+' 项':'');
   $id('loadAgain').onclick=()=>problem?retryAll():retry(rec.key)
  }
 }
 const badge=$id('warning');badge.hidden=first||!rec;
 if(rec&&!first){
  $id('problemName').textContent=rec.group+(s.issues.length>1?' 等 '+s.issues.length+' 项':'');
  $id('problemWhy').textContent=problem?problem.cause:'连接等待 '+Math.floor((s.now-stuck.mark)/1000)+' s';
 }
 if(!first&&window.onStreamChange&&s.now>=nextUpdate){window.onStreamChange(s);nextUpdate=s.now+170}
}
function paintStatus(){
 scheduled=false;
 if(first&&$id('load').classList.contains('notice'))return;
 const s=stats();refreshNotice(s);
 if(!batch.size)return;
 const all=[...batch.values()],len=all.reduce((t,p)=>t+p.len,0),got=all.reduce((t,p)=>t+p.received,0),done=all.filter(p=>p.state===2).length;
 const pending=all.filter(p=>p.state===1).sort((a,b)=>b.len-a.len);
 const name=(pending[0]||all.find(p=>!p.state))?.group;
 if(first){
  const pct=entered?100:firstPlan?Math.min(99,Math.floor(got/len*100)):0;
  $id('percentage').textContent=pct;
  meter.style.width=pct+'%';
  guide.textContent=entered?'可以进入':name?'载入'+name:staged.size?'组装模型':'生成首帧';
  $id('transfer').textContent=kb(got)+(firstPlan?' / '+kb(len):'');
  $id('partNo').textContent=firstPlan?done+' / '+all.length+' 项':'校验目录';
  for(const el of document.querySelectorAll('#pipeline span')){
   const list=all.filter(p=>p.stage===el.dataset.key);
   el.dataset.state=list.length&&list.every(p=>p.state===2)?'ok':list.some(p=>p.state)?'now':'';
  }
 }else{
  const el=$id('stream');
  if(!pending.length&&!shown){batch.clear();clearTimeout(blinkTimer);blinkTimer=null;return}
  if(!shown){if(!blinkTimer)blinkTimer=setTimeout(()=>{blinkTimer=null;if(batch.size){shown=true;schedule()}},260);return}
  const over=!pending.length;
  el.hidden=!!(s.issues.length||s.slow);
  $id('streamZone').textContent=$id('zone').textContent;
  $id('streamName').textContent=over?'读取完成':pending[0].phase==='retry'?'自动重试 '+pending[0].attempt+'/3':name||'细节';
  $id('streamSize').textContent=over?kb(got):Math.floor(100*got/Math.max(1,len))+'%  ·  '+s.speed;
  $id('streamBar').style.width=(got/Math.max(1,len)*100)+'%';
  clearTimeout(hideTimer);
  if(over){batch.clear();hideTimer=setTimeout(()=>{el.hidden=true;shown=false},800)}
 }
}
setInterval(()=>{if(first||batch.size||faults.size||$id('atlasLive')||$id('photoStat')&&!$id('photoStat').hidden)schedule()},390);
let firstPlan=false;
const flow=window.flow={
 network:stats,issue,retry,retryAll,required,ledger,failed:k=>faults.has(k),label:title,format:kb,
 waiting:k=>{staged.add(k);schedule()},built:k=>{staged.delete(k);schedule()},
 fileSize:k=>filesIndex?.[k]?.[2]||0,
 plan(groups){
  for(const [stage,ids] of Object.entries(groups))for(const k of ids)track(k,filesIndex[k]).stage=stage;
  firstPlan=true;schedule()
 },
 finish(){
  entered=true;paintStatus();first=false;
  for(const [key,a]of batch)if(a.state!==1)batch.delete(key);
  schedule()
 },
 canRefine(k){const n=filesIndex['original'+k]?.[2];return n>0&&n<=6100000},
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
 if(!file)throw Object.assign(Error('文件不在目录'),{asset:key,status:404});
 const rec=track(key,file),[name,hash,len]=file;
 if(faults.has(key)&&!first)faults.delete(key);
 if(!first)clearTimeout(hideTimer);
 Object.assign(rec,{state:1,phase:'cache',mark:tick(),attempt:0,received:0});
 schedule();
 function finish(data,local){
  faults.delete(key);completed++;totalRead+=len;
  Object.assign(rec,{received:len,state:2,phase:local?'cache':'done',mark:tick(),abort:null});schedule();return data
 }
 const local=await vault.get(file);
 if(local)return finish(local,true);
 const url=base+name;
 for(let n=0;n<3;n++){
  const ctl=new AbortController();let manual=false,idle=false;
  Object.assign(rec,{phase:'net',attempt:n+1,mark:tick(),received:0,abort:()=>{manual=true;ctl.abort()}});
  const watch=setInterval(()=>{if(tick()-rec.mark>=12000){idle=true;ctl.abort()}},550);
  try{
   if(!navigator.onLine)throw TypeError('offline');
   const res=await fetch(url,{referrerPolicy:'strict-origin',credentials:'omit',mode:'cors',cache:'no-store',signal:ctl.signal});
   if(!res.ok)throw Object.assign(Error('资源未能读取 ('+res.status+')'),{status:res.status});
   const data=new Uint8Array(len);let offset=0;
   function append(chunk){
    if(offset+chunk.length>len)throw Error('文件长度有误');
    data.set(chunk,offset);offset+=chunk.byteLength;rec.received=offset;rec.mark=tick();pulse(chunk.byteLength);
    if(tick()-stamp>55||offset===len){schedule();stamp=tick()}
   }
   if(res.body){
    const reader=res.body.getReader();
    while(true){const part=await reader.read();if(part.done)break;append(part.value)}
   }else append(new Uint8Array(await res.arrayBuffer()));
   if(offset!==len)throw Error('文件长度有误');
   rec.phase='check';rec.abort=null;
   const digest=await crypto.subtle.digest('SHA-256',data);
   if(btoa(String.fromCharCode(...new Uint8Array(digest)))!==hash)throw Error('资源完整性校验未通过');
   vault.put(file,data).catch(()=>{});
   return finish(data,false)
  }catch(e){
   rec.abort=null;clearInterval(watch);
   if(manual){n=-1;continue}
   if(n===2||e.status===403||e.status===404||!navigator.onLine){
    issue(key,e);throw Object.assign(e,{asset:key,idle})
   }
   rec.phase='retry';rec.mark=tick();schedule();await sleep(500*(n+1)+Math.random()*240)
  }finally{clearInterval(watch)}
 }
}
try{
 const unpack=async(file,key)=>new Response(new Blob([await request(file,key)]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
 const [data,devices]=await Promise.all([required('index',()=>unpack(indexFile,'index')),required('rig',()=>unpack(deviceFile,'rig'))]);
 window.SYS=devices;
 const files=filesIndex=data.objects;
 const library={"files":{"originalA00":["ze6c7a7cc02669-000.webp","/3Q2aCvICk4nm+tDwUDQXJnyjIL3G0r9pi8JHsgTGeo=",5186062],"artA00":["ze6c7a7cc02669-001.webp","lOjiuu46AHzhFp/N+Wi2jmAHvFszxQZParZMPgOz2HM=",139348],"originalI00b":["ze6c7a7cc02669-002.webp","8Fx/+ppMvnXnnvQZMhiOyf3Dnbl33+cJoq4tEAeEDdE=",2406368],"artI00b":["ze6c7a7cc02669-003.webp","/6l4YTb0CW/VwJJqCjMkEOmV7p8LgyflpD/kNjJIw0s=",302550],"originalI01a":["ze6c7a7cc02669-004.webp","eKS0Z/94xsnyK5FQIaOc930vitWi1HzIyqyBVKgmums=",3413754],"artI01a":["ze6c7a7cc02669-005.webp","p9y0V3cCT92Jd+TwlVIty0/x1Af+CZBmlmnwsxqWZYY=",488598],"originalI01b":["ze6c7a7cc02669-006.webp","pS9HkvpX76xWT/zaaoU89C8gLWICKP5yVhqkCXCGjJU=",955418],"artI01b":["ze6c7a7cc02669-007.webp","r6BYObVH9FbK7I8SxqlrjDmhPg68V568S5iXV93c59o=",214588],"originalI02a":["ze6c7a7cc02669-008.webp","zXHQIAHl49kCJFXnxGEc7KJheV0Q5MWYRtoY8x1dbwc=",392434],"artI02a":["ze6c7a7cc02669-009.webp","KDHIvvx2/1qWyg5k6HjdAPdnpmTcOCMMhURJXGorsCk=",228096],"originalI02b":["ze6c7a7cc02669-010.webp","a+sWiCp8Fh2BBgn0mK5ulpGfQDJKx1xRRG3hdND0wRA=",1293788],"artI02b":["ze6c7a7cc02669-011.webp","YJxrILkYdwA3VrIeyOt3za2FmPov8FlXRgZoYky2HnY=",130552],"originalI03a":["ze6c7a7cc02669-012.webp","5Ugm3ESNfxSnSYcCRFC6n+dVX3A8Z84ADYxCvaetHlk=",502524],"artI03a":["ze6c7a7cc02669-013.webp","QoBXKFgbhXNSdMxEqVee2WEokbut1m87BCexm+HFwsI=",80276],"originalI05b":["ze6c7a7cc02669-014.webp","Z/6BQSj9VE5S53wpnv7YVfeIG7HviknxK0sm0RiR0Vs=",4119990],"artI05b":["ze6c7a7cc02669-015.webp","eCRAib9VGGwTHxJwwLh1fTbaibM+S8qVK/X1Sj3SM5U=",263108],"originalI06a":["ze6c7a7cc02669-016.webp","qG0BbbGgt/pa/CqWdkkfjVP3khjzAql2iFwJW42ErBA=",897704],"artI06a":["ze6c7a7cc02669-017.webp","X+31lat33+7yeP1hOpq+kE/pCzAcEyo0sXaFWmn3ytM=",124804],"originalI06b":["ze6c7a7cc02669-018.webp","5u5Dp59uDPvOGtFUKEc6jWqHVAJs6idF7eBEvIR1Qvg=",1464258],"artI06b":["ze6c7a7cc02669-019.webp","l0aQzwR7E/PdaU2cACRBH5KEzv47013JyiYUD1iVTkw=",167824],"originalI07a":["ze6c7a7cc02669-020.webp","B1Mb+N3IR3VyxeXMcy4S0BjYAvq9cRTd+m8W4NKgu3c=",2063278],"artI07a":["ze6c7a7cc02669-021.webp","OrrmujGjWF/6+decwfUMp0O4aF2lgYRpGQ38dvaRVrw=",253730],"originalI07b":["ze6c7a7cc02669-022.webp","qRlTbX+4TJ/L+W64JBFOjqa3a04TRA8X02is2dsW0eM=",2244430],"artI07b":["ze6c7a7cc02669-023.webp","1inTtWsMr2NP2q1oyrCZiW+L1kOUiPR9QILh8seFa4c=",106806],"originalI08a":["ze6c7a7cc02669-024.webp","Xgs/PvNzv16IXq4m/5E7Y6iZefzrxQFGRwxNpmiFHmo=",937516],"artI08a":["ze6c7a7cc02669-025.webp","LezLAwBt7hq5qOuZ799ai6iK1kMpT83iSLqH0oOPs1g=",120050],"originalI08b":["ze6c7a7cc02669-026.webp","lt3bBkG5+2dZJNksjGUjrWf9nOA+qNaAydTnX+utHH0=",2682106],"artI08b":["ze6c7a7cc02669-027.webp","EAuAD/8O0qcEjrbOp4U+RceBoY4TQtGPsldKqNcurWE=",322630],"originalI09a":["ze6c7a7cc02669-028.webp","FQyu3HfI//m+1cB7BmolT1jrCzacBVoTyftJlQ83Kgo=",2302868],"artI09a":["ze6c7a7cc02669-029.webp","Z7ktkz0az0EYpacINKDBPMl1jtp9g/6HrENryDLd7Eg=",475210],"originalI09b":["ze6c7a7cc02669-030.webp","ozcvgaeVVtRZWLkwZBxfnQ8oeLCBC6GVGGGl8vKzRPc=",1559452],"artI09b":["ze6c7a7cc02669-031.webp","7ZLEappURnBZEtYGdONRpswC3A7S2ysNlg3uFG4yTXo=",129476],"originalI10a":["ze6c7a7cc02669-032.webp","9wwos42jI5ZFixdE+MreK/WvvYgX5uxWWdfpMOlrDAY=",677932],"artI10a":["ze6c7a7cc02669-033.webp","G3oPs7YUhl1qRbchnGUJXETHWrEXpaHWXID7YFq3nT0=",82894],"originalL01":["ze6c7a7cc02669-034.webp","9lGKX7k+GWfW9pTj2ZXcpahv2FyNhcJFh7SKiN3nvMU=",1069774],"artL01":["ze6c7a7cc02669-035.webp","mtAx+nuq4yd7eDVUNv2WU7TfW7Q1xZxerQc10eSCqLI=",113138],"originalL02":["ze6c7a7cc02669-036.webp","XsTwj6J+DhO1Tx77hqHVkNfphZUziqT/GLAqWeZyLqc=",764770],"artL02":["ze6c7a7cc02669-037.webp","H3FOSUnspKg0epC+eLAnpzdkhETU+2aqFDt9d51wZzM=",259850],"originalL03":["ze6c7a7cc02669-038.webp","BuW+DD2RDP0Eg0rsDvonBKpycPGXXl3AMIy60ClxC+s=",956464],"artL03":["ze6c7a7cc02669-039.webp","+QfGvYlaQdT5mp87PD27jIyvfL67PU/pCAiQz394of4=",118126],"originalL04":["ze6c7a7cc02669-040.webp","A4BTYMBnog2JqEu90sPV32m5LPplK/veS1HFOyMLdWc=",269510],"artL04":["ze6c7a7cc02669-041.webp","UU4wuV9Q0BUoAMzElrwLsGecbk+BDaZDfx9ZpqhYQLM=",205362],"originalL05":["ze6c7a7cc02669-042.webp","LFj6B40MXNjlm+vp6sUvR2PdR4+/LHEdtRCkw4OAouQ=",759680],"artL05":["ze6c7a7cc02669-043.webp","EBfxchIBS3Rs+t2HA9BUOdhR+9urhroVZRSvw3Ph2oQ=",81286],"originalL06":["ze6c7a7cc02669-044.webp","29Au4UOt6a/VL8BLCV0DUiYQmmF/x0+NPGYDsxRbyH0=",357446],"artL06":["ze6c7a7cc02669-045.webp","+PjMGkY6LaGhYpAPWu/l7kD95Me9Ges7cd58Ro4LMmw=",276024],"originalL07":["ze6c7a7cc02669-046.webp","iadFopRULdoHdaw7pqemekWaX9xF9u755qqX1WZaxYU=",2011004],"artL07":["ze6c7a7cc02669-047.webp","ZhvHh3NHEXPB8omn0DPrnDRXbJFYlX0v84MGI3XAmZY=",89914],"originalL08":["ze6c7a7cc02669-048.webp","ErV+g7WSz2aYAO1UDr1MJaTb6Agrr1eFVPG3pFi29DY=",869526],"artL08":["ze6c7a7cc02669-049.webp","XigEa31iKnCQq1QYU2XyBSUN6tye2iy/tDrbfmgH80g=",122208],"originalL09":["ze6c7a7cc02669-050.webp","rq7CRBiBFfS+U+4xfJ2cOTwzEF0VV5eUeQNRPJNmUNc=",667382],"artL09":["ze6c7a7cc02669-051.webp","w1Ga290DxwerLfyH1M9hVMl0qKpSkj7mKnE8sAKxL+4=",191682],"originalL10":["ze6c7a7cc02669-052.webp","kXQHFn8Qoz3VjXCzfMvbDIB5pZXKOhOTJDh2zhQwIDI=",222072],"artL10":["ze6c7a7cc02669-053.webp","svB+M3YIt0hg8jvBHspwIEmvYsd98OBopFBCoABSmr8=",129944],"originalL11":["ze6c7a7cc02669-054.webp","vsRL+A4ss984Htu6bhZWh+hN+KAD8c19k6gPOZcS7Ng=",990110],"artL11":["ze6c7a7cc02669-055.webp","vFY0aFEp4mocKdA3+qbI/x++MMgarwhiwq7Gsp9Q7Ak=",348440],"originalL12":["ze6c7a7cc02669-056.webp","fOE5xLn2YcgO7QuONjIa7u8Vg3kykKA+Up1AL8sodmE=",406072],"artL12":["ze6c7a7cc02669-057.webp","lkFA7F9DnS0sHDz8rujZ+hsYkW+dDZznxwQA9tPtMEc=",151536],"originalL13":["ze6c7a7cc02669-058.webp","Cl047V21BSBn+5ffQjg9/9DV6CBnQsFHN3YmKKtzR5Q=",1091396],"artL13":["ze6c7a7cc02669-059.webp","B1kyDaKwixknjHdRTmjFC/elVnGMd3EFX80K3HFA5kY=",250560],"originalL14":["ze6c7a7cc02669-060.webp","XVvw6LZCnXp+eF0UPFb4z8QyO7Wi4j8Y0uBFZ3CDBSo=",539252],"artL14":["ze6c7a7cc02669-061.webp","ywW/saqrmOCvxu6zLqovltWXj6Ww/e1ML5iAhCvzeFk=",306616],"originalL15":["ze6c7a7cc02669-062.webp","bc1ChDWFs0niTGYx+PNt8Sr3DrJWbAqUDHaFZP9Nt4s=",1941214],"artL15":["ze6c7a7cc02669-063.webp","aPbRtp8xKIfup1/fL+B5ZfDVRABf30XlTNYavgr/3dY=",255524],"originalL16":["ze6c7a7cc02669-064.webp","qYbgDjh04r3MPHPtqKaz1KJcSN+5BzCEqkJqeJkiqUs=",605734],"artL16":["ze6c7a7cc02669-065.webp","Sg2xGYKLD/gstTdlaWW+L7wvd9du1RX4gMljc+Iiy+Y=",460588],"originalL17":["ze6c7a7cc02669-066.webp","KCZrRFqPOqYQjTNL6qwxamFSV5TLbt+iiZTGcrFSc2o=",1901086],"artL17":["ze6c7a7cc02669-067.webp","o+rZB3comUJk53AdAebnPIqFxSEgZVfytrEdem0aheQ=",295108],"originalL18":["ze6c7a7cc02669-068.webp","oOuL5JWnj45Ssy3a9u4RImTobuhtRy8Udfl9KTriDzw=",1624486],"artL18":["ze6c7a7cc02669-069.webp","M+idijWvQ4owIE0nxZNER30ELIrfaMcpkcYiChfSjwI=",129526],"originalL19":["ze6c7a7cc02669-070.webp","D72fR6kEBkKMXsSKjLEpYtR3ZUBhGH2zV7lNtMAzJYs=",581374],"artL19":["ze6c7a7cc02669-071.webp","xk5uznYQpgiFbrC0rA7CnDY/0+N069dh3nbTpVG4V08=",445272],"originalL20":["ze6c7a7cc02669-072.webp","l2YxFx12yYCAPlmyBckLbAl9IluLzbobT3byf/vDqvI=",639420],"artL20":["ze6c7a7cc02669-073.webp","c9EcLohbEGIWVzOUYXylHjHxUz5P7SbggjlslEtEiAs=",339924],"originalL21":["ze6c7a7cc02669-074.webp","dzUjrGe/ORrE/4nZSo2AOb7uNRGDmmVEks3ui6q2ypY=",1776702],"artL21":["ze6c7a7cc02669-075.webp","RnAat5NBQjcYzB2olqJcmvFbhSjAYXy3r1swQ8Os2do=",183900],"originalL22":["ze6c7a7cc02669-076.webp","OiHVJrJldFHgghgbcyRWxINSrjUZDLMsFMnD/P4SZBk=",532256],"artL22":["ze6c7a7cc02669-077.webp","ZrAkvHhMZq2RAJTtp6M97uuxgXUwFsWa15Fw2Dg/Lno=",356174],"originalL23":["ze6c7a7cc02669-078.webp","3OsD3xBfPcz8wONbUl/P/w0Dos7TPLA5RLG2lAd0p6A=",694402],"artL23":["ze6c7a7cc02669-079.webp","obOvcmXXSGhB3RZj3xfYw2l/tDNenNopkHXc2rItBlM=",479466],"originalL24":["ze6c7a7cc02669-080.webp","WHwWv0nUjBiHgDpzCnCqQweRIECHUZFVQ8zK5xkXHeg=",929074],"artL24":["ze6c7a7cc02669-081.webp","QcFjK3yHSn6OsYiKgA5qcQloDRNOSsoyaiJyaqIdR3Q=",136554],"originalL25":["ze6c7a7cc02669-082.webp","YKVv8YOJFT50SVnAzwa9FvRwa7i6+hbuYsK0Md0717I=",901150],"artL25":["ze6c7a7cc02669-083.webp","fPtqa3Fg3G2NKhD266gOg3RgGSd/5kAzIe0D35Q65E0=",91668],"originalP1b1":["ze6c7a7cc02669-084.webp","h6nBJSCOQgtBgnWTGKk3XZCstz2KzkroBbbCtZYSmD8=",415792],"artP1b1":["ze6c7a7cc02669-085.webp","LR8f3HPv5DK324vnK9rB7AyTcanosi/dSIaVFSESV5w=",114328],"originalP1b2":["ze6c7a7cc02669-086.webp","MvJii/chNsUhlPF47UftSIpNZeVdsBSNZOxCQ4tsfi8=",1185124],"artP1b2":["ze6c7a7cc02669-087.webp","c0/bpMnOJnZfrtwrKwCjDeF+dIqpTcj3zLoVglBB7Js=",246812],"originalP1f1":["ze6c7a7cc02669-088.webp","N71LoAEbtQjiT4kQqUNh7xuWf1oORhvPDuV6AwoW2SM=",722476],"artP1f1":["ze6c7a7cc02669-089.webp","Vqa7NbHK8H2aSW0CxRIGVRENDnx7bgxUyG4eCJ7Y1ro=",144444],"originalP2b1":["ze6c7a7cc02669-090.webp","GrWFe41Ki9Xz0PpvBwizOfFh3whM3719dHsZxpLqw7w=",219036],"artP2b1":["ze6c7a7cc02669-091.webp","U6SvqU5el4HNmYQXIL6F1/zj1pKjawP1fkvd6iRXS9k=",153408],"originalP2b2":["ze6c7a7cc02669-092.webp","QJeOyX4JS0+Wa0s8hPQU4cIg+dEVPqwXeKlPdsN5WGE=",481508],"artP2b2":["ze6c7a7cc02669-093.webp","L1nVvZ7YIedHmbweaS6XoCOjEDm6WuCXy2DAXmD1ygI=",271048],"originalP3b1":["ze6c7a7cc02669-094.webp","MMKMdE9vNkkcDknjoQw7fvH5Fhteyn/SEjhYvvZFEb0=",636990],"artP3b1":["ze6c7a7cc02669-095.webp","VD/TBSsQMN718PfIVJTExE7+221MJlG+hAbpW3ec//Y=",79056],"originalP3b2":["ze6c7a7cc02669-096.webp","Lqu3yjiNK3f80lD5At+fnDAEKQjyJZxeVu4hs83YaHQ=",955568],"artP3b2":["ze6c7a7cc02669-097.webp","e8oXRr3IvWT2hrB3AXXDsotxfPtFE0+nkloF7czAAJw=",102862],"originalP3f1":["ze6c7a7cc02669-098.webp","Sdn2hHvXkfVjvVFjScBbWJyp/NqMZM8LRe1hlkeiZhU=",710898],"artP3f1":["ze6c7a7cc02669-099.webp","3fX7xd2ol7JJVfbpwO5JKN+I1vJvWJmCjmJ9OG0s6Zo=",83944],"originalP3f2":["ze6c7a7cc02669-100.webp","IXKJBTTO9fCaOML3b1zzogwkCoKRfAJjV0FgzOqpGMs=",1963406],"artP3f2":["ze6c7a7cc02669-101.webp","8zFjlTtKNmSaDVKWI30gUai/+9S92cKajQAYypd8UZ0=",95138],"originalP4b1":["ze6c7a7cc02669-102.webp","6dgCjGjXhVD3SSPJGoXM2Jhqg9CoXo9Cca8Uh9fNMl4=",2304066],"artP4b1":["ze6c7a7cc02669-103.webp","RzJjpS8Zey6UVu04EpJniNS8ONsW4Av094of9whzdcQ=",107748],"originalP4f1":["ze6c7a7cc02669-104.webp","Yjz6qB/tPWGVB3DvPN+98V0c99P1vsQbHihjhSUvqaU=",1401222],"artP4f1":["ze6c7a7cc02669-105.webp","ZlT3aKhigvogeOVc1leBCNjc6RJxPttpn9MjSr0qQSc=",72620],"originalP4f2":["ze6c7a7cc02669-106.webp","3dDzYScWyR9RV9hCMvvS4XqoERYQetghx1/pZF9Kaw4=",1512744],"artP4f2":["ze6c7a7cc02669-107.webp","OOww6p6zSScsL5xTaPJAsj5jgXcksaC4PTq8WH4pWzA=",175274],"originalP5a1":["ze6c7a7cc02669-108.webp","5tEaQ+THWieJv+k2dYwPjfdxv5t4sl8tjgkphFdHVJ4=",3402492],"artP5a1":["ze6c7a7cc02669-109.webp","xS0xKiNBiIOLd/eDOhyQga3cBa+I5mvMvZabKeSjXqw=",226578],"originalP5a2":["ze6c7a7cc02669-110.webp","z37FtEsWQhqnOV7KtCZdBimRWbdlbUh9ysEwaZWgbB4=",1177562],"artP5a2":["ze6c7a7cc02669-111.webp","b+9mW+sVHqY7PTs/FmRhUm7Y2kzo75z02Vq7hUgOs2g=",112920],"originalP5b1":["ze6c7a7cc02669-112.webp","6Lex7KXC50HI9cTFs/B7Ofst+M3frgq6PEuKK9j6Eos=",977996],"artP5b1":["ze6c7a7cc02669-113.webp","EMh06HEqtaQdmODMlgjujDTcbaTx58eavnlKk0dwJMM=",81732],"originalP5b2":["ze6c7a7cc02669-114.webp","tw+rALU8Myf1KTftWNLyzHqYiAYrONmZD6/SdqWdaSk=",2334208],"artP5b2":["ze6c7a7cc02669-115.webp","4r//bLwc329dEZX1RqyKpSjTq5yu+1zn5gxjMKCQnCA=",122674],"originalP6a1":["ze6c7a7cc02669-116.webp","EkOM/LtVLztQnS2MQ3B+wYWF5S8wj4F030aKDVPx3Rc=",5660972],"artP6a1":["ze6c7a7cc02669-117.webp","c4wEKQDM2X+kpy3ogY87stibTWPkUCMtn4x12ELNAJQ=",304512],"originalP6a2":["ze6c7a7cc02669-118.webp","ncIyd5HvxbuvhhJYGCY+8h6vgDYkJCqYg/n5kryl+oA=",1460936],"artP6a2":["ze6c7a7cc02669-119.webp","lbyU39V9DhvBGGdKktJDeo4s6vgMm6OgBH+6e4ltsTE=",254768],"originalP6b1":["ze6c7a7cc02669-120.webp","AyPjQZ2euqAdXBYncrMFNYWmmB1X91Vjsofw7nW4KbA=",536116],"artP6b1":["ze6c7a7cc02669-121.webp","PzpUhxFyNk6GZzKSRkEodnEIX9QeiDPI3yIDM60zP88=",163370],"originalR00":["ze6c7a7cc02669-122.webp","2mdBsR5eNp/d/H3bzcaAI33WkywEOR6b/76IDzcCC4k=",466532],"artR00":["ze6c7a7cc02669-123.webp","I/QXAyV9R9eZ2yy8iUfk+CqaqWe7je3IUghM2l1QJ9k=",58604],"originalR01":["ze6c7a7cc02669-124.webp","pmZ07TPxBK7B/+qFvjlQV1R4D92qyyGzwASq2DG5S3g=",813918],"artR01":["ze6c7a7cc02669-125.webp","PuJIDeXcJrlPpTxbMcfV2zCRietHtwRtmja1Ne9O8p0=",92784],"originalR02":["ze6c7a7cc02669-126.webp","cXV44tIi9A8Fey1KU4wpQlbIdjMP/iz+cdi6UJFLZK0=",466968],"artR02":["ze6c7a7cc02669-127.webp","BF1j8B04ZYZrt8EoqI3NopehxFf4mkWYEC02Hd9tz4s=",58606],"originalR03":["ze6c7a7cc02669-128.webp","dI0CRMB4hzkJFJ7t3OU2jHmGaET0oGemygAfvReqccA=",1035028],"artR03":["ze6c7a7cc02669-129.webp","DERKHT6D4biqpyDuRyPoL7HpO9RCgCVpQa54vj9h+60=",104068],"originalR04":["ze6c7a7cc02669-130.webp","nUzZJCA6rAnn3BpHcf+gY8/h9r7a5W56E4z3syDllFI=",1088568],"artR04":["ze6c7a7cc02669-131.webp","/PlCUVzfCaahz7UbTGUlvP4Aqf+qXoJYowAY9u9Vcg0=",112550],"originalR05":["ze6c7a7cc02669-132.webp","/6dOKqR0phPScjueuZRV64/OdEh8ZERi7pzM6/r6QGs=",999346],"artR05":["ze6c7a7cc02669-133.webp","9VQcstAAA1TXOlyZAo7drM63C7DfarmKXc2WwPGAgtQ=",108830],"originalR06":["ze6c7a7cc02669-134.webp","R8H/hcgXjIAOvhm8bNvHCn+ZYr7RkG/M+s4xWB9HWQw=",778114],"artR06":["ze6c7a7cc02669-135.webp","Ce0zQvaPqSbvUPSU/J61Nh5M9CUxW76r9nej7P4MN8k=",90034],"originalR07":["ze6c7a7cc02669-136.webp","4WOMToFvFfNtf5gGJCK49Y+TPBFNy1lw5U2VUqMCpoA=",1079754],"artR07":["ze6c7a7cc02669-137.webp","G6bxupxsWFVCBNrE4m/Tkc8LvkgGw0h/fgiBf38dSRQ=",138500],"originalR08":["ze6c7a7cc02669-138.webp","+irm1vyVXee0as2OAB/afwGELLD7aYdqRMu3DZj8b10=",1854012],"artR08":["ze6c7a7cc02669-139.webp","rMgCSSFJNUyu4jvBgauccf7M76Mv3d79oL1dNYbP8BA=",363162],"editionP2f1":["ze6c7a7cc02669-140.webp","UHeSPCVoYXVX1inbO52l04myyvmsHLaaAg6gy8P3QSY=",367098],"editionP2f2":["ze6c7a7cc02669-141.webp","XD8e8nk14tZmWpQ9pSOHtNITh4R9XUugJngRdFsiLgE=",291798],"video720":["ze6c7a7cc02669-142.mp4","TWBkrnh3aNJLnxW3/Znv6q/9QqVCE/37QXSxg4q2lqY=",42152329],"video1080":["ze6c7a7cc02669-143.mp4","/HPjZsRU1iMEx726eWWx3AQ96sQVUn63ysqn6AaFplw=",81789322],"console9":["panel-745f9d30784b2155.bin","dF+dMHhLIVXWocZy2bXwICnheNVsDmNur7QfYWYwISw=",183469]},"meta":{"A00":["《黄苗子艺术馆》折页 · PDF 第 8 页",[9600,3989],[[5148,1992]],null,"从右端读到最左边，会发现一行细小的落款。重阳这天，黄苗子写下家乡前辈何沛雨的诗，署名“九十二叟苗子”。退后几步，再看看整面墙上，哪些字的墨线连在了一起？"],"I00b":["展品移交表 · 序号 71",[4288,4291],[[2365,3028]],null,"右边的鱼像要游出水面，左边的水打了个旋。黄苗子在题款里交代了两个字各自的来历。一个取自古代青铜器上的字，一个取自汉瓦，他又按自己的意思改了形。"],"I01a":["展品移交表 · 序号 67",[3985,3979],[[2706,2419]],null,"辛弃疾的《摸鱼儿》写满了这张纸，最后几行小字才轮到书写者自己。黄苗子特意记下，端午过了两天，他在下雨的窗边写了这首词。"],"I01b":["展品移交表 · 序号 79",[2899,2899],[[1829,1894]],null,"这两句取自左思《咏史》。先读右边“振衣”的动作，再读到左边的“流”字。试着在那几根垂直的长线里，找出水往下走的样子。"],"I02a":["《黄苗子卷·绘画集》 · PDF 第 159 页",[1782,1779],[[827,841]],"墨荷","这张《墨荷》题的是一首秋荷诗，开头就写雨声。落款却是癸未年春。画家笔下的季节，和他提笔写诗的季节，隔着好几个月。"],"I02b":["《黄苗子卷·绘画集》 · PDF 第 108–109 页",[5293,2775],[[2482,1848]],"枫叶","题识只有“枫叶荻花秋瑟瑟”七个字。把画拉远些，看看几处暖色在长长的留白里，怎样把目光从一边带到另一边。"],"I03a":["《黄苗子卷·书法集》 · PDF 第 128–129 页",[3653,1907],[[2180,1129]],"吴雯诗句","从右侧沿着扇弧向左读，每两字一组，跟着扇骨的方向微微倾斜。题款写的是“吴莲洋”，莲洋是诗人吴雯的号。《书法集》将这件扇面列为隶书。"],"I05b":["展品移交表 · 序号 66",[2903,4878],[[2346,3546]],null,"“十万狂花如梦寐”出自龚自珍的词。题款写明落笔时节是深冬。把“花”字上下两部分分开看，哪些笔画弯成了枝蔓？"],"I06a":["展品移交表 · 序号 81",[2730,4023],[[1676,2480]],"草书元稹《离思》","“曾经沧海难为水”一路写下来，最后却牵出一段邻里旧事。黄苗子想起，十年前他也曾给邻居赵三先生写过这首诗。《书法集》将此幅著录为草书。"],"I06b":["展品移交表 · 序号 80",[2415,3557],[[1791,2249]],null,"四个大字里，哪个最难认？黄苗子把“地”字的写法单独解释了一遍。右列从“天”读到“地”，再看底下那一行小字，正是他留下的提示。"],"I07a":["展品移交表 · 序号 53",[2515,3711],[[1791,2457]],"花枝春满，天心月明","看左边月牙似的线条，再往下看那个圆形。红纸左下方有书写者自己的小字注释。《书法集》据此题作“花枝春满，天心月明”，并注明是弘一法师句。"],"I07b":["展品移交表 · 序号 74",[2390,5095],[[822,4076],[822,4092]],null,"黄苗子在来甘室写下这副对联，题款说明文字集自琅琊台刻石。上下联开头都有重复的字，找找两个“曰”和两个“於”，各自写得一样吗？"],"I08a":["展品移交表 · 序号 77",[1950,3754],[[1334,2480]],null,"刘长卿诗里的水和天连成了一片，纸上的字却一笔一笔分得很开。从黑底上找那几道亮色的竖线，再找点在字旁的红印。"],"I08b":["《黄苗子艺术馆》折页 · PDF 第 6 页",[2739,4020],[[2143,2557]],"荷花","白花朝左边开，后面铺着大片荷叶。黄苗子在安晚寄庐录下了龚自珍的两首诗。《绘画集》题作《荷花》，邻近展签写作《墨荷》，这里分别保留两种记录。"],"I09a":["展品移交表 · 序号 49",[2199,3254],[[1370,1824]],"海月天风","从右上角的“海”往下读。第二个字外边一弯，里面有一点，《书法集》将它释作“月”。再看看左下角的“风”，两个字的弧线有什么不同？"],"I09b":["展品移交表 · 序号 46",[2152,4292],[[816,3307],[819,3307]],null,"右幅最下方，一个椭圆里横着一道，是“日”。左幅“月”字却像半弯的弓。两行之间的题款把这八个字又写了一遍。"],"I10a":["展品移交表 · 序号 45",[1814,3600],[[674,2756],[664,2756]],"草书薛嵎诗句","这副联写的是宋人薛嵎的诗。黄苗子在边款中说，他偶然见到王华莹书写的对联，心里喜欢，便也学着写了一回。"],"L01":["展品移交表 · 序号 56",[2092,4033],[[1679,3376]],null,"这一幅写谭嗣同的诗。先看大字末尾单独落在左边的“神”，再看它下面的细笔题记。题记把写作时间记在己卯年秋天。"],"L02":["《黄苗子卷·绘画集》 · PDF 第 180 页",[2401,2392],[[1342,1602]],null,"试着从红莲看到圆阔的叶，再沿细梗往下找石头。红花和石头各占一角。小小的题款把创作地点记作北京，日期是 3 月 4 日。"],"L03":["展品移交表 · 序号 44",[1731,3328],[[709,2756],[708,2756]],null,"“一千里”铺开的是平地，“十二层”叠起的是高楼。看左边“层”字里一排排横画，再看右边“草”字向两侧舒展的笔画。此联写于安晚寄庐。"],"L04":["《黄苗子卷·绘画集》 · PDF 第 141 页",[1452,1444],[[827,988]],null,"从荷叶最浓的地方往右看，密密的小字写的是辛弃疾《鹧鸪天》。题款落在庚辰年岁末。几行细字和大片浓墨，哪一边在画面里占得更重？"],"L05":["展品移交表 · 序号 55",[2283,4419],[[1789,3376]],null,"左边只有一行小字，道出了这八个大字的来由。黄苗子为庆祝香港回归写下这件作品。再往旁边看，印章里还有一枚与家乡有关的“烟雨山民”。"],"L06":["《黄苗子卷·绘画集》 · PDF 第 138 页",[1194,1187],[[852,905]],"鹳鱼石斧","鹳、鱼、石斧，题款像一张看图清单。先看长喙衔住的鱼，再比一比鹳腿和石斧长柄的方向。落款把时间地点写得很清楚，2000 年 4 月，布里斯班。"],"L07":["展品移交表 · 序号 83",[2578,4973],[[1014,4205],[1009,4192]],null,"相见时好像没什么事，一旦不来，又时时惦念。这份情意分在两幅纸上。馆内展签写“相见本无事”，《书法集》录作“相见亦无事”。不妨放大看右幅的第三字。"],"L08":["展品移交表 · 序号 48",[3139,1615],[[2480,1340]],null,"读到中间的小字，能看见黄苗子在和自己开玩笑。上句取自李白，下句来自杜甫。他发现把两位诗人的句子写在了一起，索性把这件趣事也记在纸上。"],"L09":["展品移交表 · 序号 59",[2554,2557],[[1791,1772]],null,"右边是“仁者”，左边长长的一列只放了一个“寿”。沿着寿字中段反复回转的横线读下去，看看一个字怎样撑起半张纸。"],"L10":["《黄苗子卷·绘画集》 · PDF 第 115 页",[1633,1634],[[827,793]],null,"这幅画的蓝色，让你想到了什么器物？题识里有答案。黄苗子四月在“雪梨”作画时，借用了明代青花瓷的画法。再看蓝色荷叶之间，纸的白也成了画的一部分。"],"L11":["展品移交表 · 序号 57",[2159,2155],[[1791,1783]],null,"和长墙上的 L13 一样，这里写的也是陆游《书愤》里的楼船与铁马。找一找“马”字，曲线在这里绕了几道弯？换到 L13，再看它怎样变得方正。"],"L12":["《黄苗子卷·绘画集》 · PDF 第 135 页",[2121,2116],[[932,859]],"金鱼和猫","先把目光留在猫的脑袋上，再顺着它低头的方向找鱼。黄苗子把这场相遇称作“水墨游戏”，落款写在千禧年的春天。"],"L13":["展品移交表 · 序号 58",[2755,2726],[[1791,1794]],"隶书陆游《书愤》句","楼船、夜雪、铁马、秋风，两句诗分成四列。先看“马”字下方并排的几笔，再与 L11 的篆书对读。这一幅比那一幅早写了三年。"],"L14":["《黄苗子卷·绘画集》 · PDF 第 107 页",[1805,1773],[[827,825]],null,"画里刚下过一场雨。题识说这幅画取意于陆游的诗。沿着细长的荷梗往上看，几片叶子各自向哪边倾斜？"],"L15":["展品移交表 · 序号 60",[3677,3674],[[2480,2438]],null,"题款把落笔的日子写作“百花生日”。从右上角的“江”读起，三根长长的水旁笔画几乎把纸面分开，左侧的线条却转成了一连串的弯。"],"L16":["《黄苗子卷·绘画集》 · PDF 第 158 页",[1451,1446],[[827,976]],"红荷蜻蜓","左上方的红荷最抢眼，画题里还有一位小小的主角。沿细梗找找蜻蜓。画上的八字题句“所谓伊人，在水一方”，又把视线带回水面。"],"L17":["《黄苗子艺术馆》折页 · PDF 第 5 页",[3256,1481],[[2784,1242]],"空山无人","“空山无人，水流花开”取自司空图《诗品》。画家把大字也放进了风景。先读一遍，再把横幅缩小，看看文字和山的轮廓如何相接。"],"L18":["展品移交表 · 序号 63 / 《黄苗子卷·书法集》",[2085,4932],[[821,4086],[387,1896]],null,"风把雨声约住，月把花影移来。黄苗子在款中说明，这副联集自前人诗句。右边写耳朵听见的，左边写眼睛看见的。"],"L19":["《黄苗子卷·绘画集》 · PDF 第 134 页",[1438,1434],[[864,859]],"拓墨荷花","左上角那片大荷叶，得用多少笔才能画出这些叶脉？题记里说，有一年秋天，朋友们聚在万荷堂，拿真荷叶往纸上拓着玩。他顺着这些印痕完成了画。再往下看，白荷花旁边，藏着几只蜻蜓？"],"L20":["《黄苗子卷·绘画集》 · PDF 第 193 页",[1883,1865],[[827,986]],null,"画面被几块鲜亮的色彩分开。先找人的动作，再找与之呼应的动物。黄苗子把日期也写进了画里。找到题款，就能读出那天是 2 月 22 日。"],"L21":["展品移交表 · 序号 65",[4067,4028],[[3292,3434]],null,"这四个字写在甲申年新春。右列两个字都有水旁，试着找找重复的笔形。现场展签作“澹泊明志”，《书法集》题作“淡泊明志”。"],"L22":["《黄苗子卷·绘画集》 · PDF 第 194 页",[1591,1556],[[827,981]],null,"画面底部，一个小人，一株庄稼，反复排成一行。题记说，画家从古代象形文字中找来这些形象，把它们排成了农耕劳作的场面。画成那天正是除夕。"],"L23":["《黄苗子卷·绘画集》 · PDF 第 128 页",[1590,1575],[[856,851]],"彩墨红白荷","先找红荷，再找白荷，哪一朵更容易从深色荷叶里跳出来？画上还题了一首谈画的小诗，陈老莲、八大、青藤的名字都藏在里面。"],"L24":["展品移交表 · 序号 64",[2208,4253],[[878,3543],[878,3543]],null,"十五年前，黄苗子和黄般若在太湖小蓬莱山馆见过这副联。后来重游，旧联已经不见了。他凭记忆写下月光里的兰叶和夜潮边的芦花，寄给当年同行的朋友。"],"L25":["《黄苗子艺术馆》折页 · PDF 第 5 页",[2998,5752],[[1487,2623]],null,"《魔》刊在第 67 期《上海漫画》上。《绘画集》特别注明，这件早期习作模仿了比亚兹莱的同名作品。先看橙红色的块面，再看留白勾出的轮廓。"],"P1b1":["《黄苗子卷·绘画集》 · PDF 第 111 页",[2490,2483],[[1419,1429]],"水墨白荷","黄苗子在题识里写明取的是渔洋诗意，诗的末句落在一朵白莲上。先找最浓的一笔墨，再找莲花，看看画家为白色留下了多少地方。"],"P1b2":["展品移交表 · 序号 54",[2806,2799],[[1791,1681]],null,"橙红底上，四个字安排得像一方大印。真正的印章却小得多。找找靠右的一抹红，《书法集》把这枚印读作“苗子”。"],"P1f1":["《黄苗子卷·绘画集》 · PDF 第 150–151 页",[3074,1819],[[2233,1197]],"荷塘","荷塘画完了，谁又添了一笔？黄苗子在题诗后特意补记，蜻蜓是孙女姗姗添的。沿着荷梗往上找，看看那几笔轻巧的翅膀，落在荷叶的哪一边。"],"P2b1":["《黄苗子卷·绘画集》 · PDF 第 195 页",[1298,1295],[[827,983]],null,"把大块的色彩暂时放在一旁，看上方的面孔和下方跪着的人形。题记说，黄苗子把甲骨文和殷周器物上的金文凑在一起，画成了这幅《祭祀图》。"],"P2b2":["《黄苗子卷·绘画集》 · PDF 第 192 页",[1830,1827],[[827,978]],"梅石图","石头旁边，瓶里插着梅枝。黄苗子题了前人的诗句“山家除夕无他事，插了梅花便过年”，又记下过了这一夜，自己就九十七岁了。"],"P3b1":["展品移交表 · 序号 62",[1948,3752],[[1324,2756]],"草书谭嗣同《画兰》句","“一天风雨写离骚”几个字里，风雨仿佛跟着墨线落下来。黄苗子写的是谭嗣同《画兰》里的两句诗。画旁展签写着“万紫千红总是春”，那句诗在另一幅作品 P4f1 中可以找到。"],"P3b2":["展品移交表 · 序号 82",[2458,4737],[[1716,3477]],null,"最后一列的小字交代了书写缘由。为了纪念孙中山先生诞辰一百二十周年，黄苗子写下了于右任的诗。再往前读，几列大字之间留出的空白忽宽忽窄。"],"P3f1":["展品移交表 · 序号 50",[3204,1130],[[2480,878]],null,"“大雪压青松”从横幅最右侧起笔，写到最后一个“时”字，这首五言诗已经分成了好几列。读的时候，诗句的停顿和笔锋换行的位置相同吗？"],"P3f2":["展品移交表 · 序号 68",[2380,5048],[[859,3940],[856,3927]],null,"上联的湖天有“万顷”，下联的花开满“一洲”。两幅各写五个字。看看靠近下端的“月”和“花”，一个收拢，一个向两边伸开。"],"P4b1":["展品移交表 · 序号 84",[5844,3009],[[3307,2467]],null,"长弧线和短横搭在一起，像一条小船。读到底下的小字，能找到两个年份。黄苗子记下 1997 年在德国展览时写了这幅字，次年才添题。"],"P4f1":["展品移交表 · 序号 47",[2275,4535],[[1590,3169]],null,"七个字分两列，右边四个，左边三个。多出来的位置留给细字和印章。题款称朱熹为“朱晦庵”，落笔的人又笑称自己是“九二老汉”。"],"P4f2":["《黄苗子卷·绘画集》 · PDF 第 152–153 页",[4599,2285],[[3307,1677]],"葫芦","黄苗子只留下简短的纪年和署名，藤蔓却绕了半幅画。挑一只葫芦，从它上方的蒂开始追踪墨线，看能不能一路找到藤的另一头。"],"P5a1":["展品移交表 · 序号 70",[4945,2929],[[3307,2242]],"春雨","右边的“春”像在发芽，左边的“雨”落下墨点。再看左下的题款，黄苗子写了“戊子雨窗”。两个字读完，像也看见了那扇窗。"],"P5a2":["《黄苗子卷·绘画集》 · PDF 第 112–113 页",[4582,3101],[[2760,2033]],null,"树枝从画面一侧探出，细枝一路分叉，直到和字迹挨在一起。题款说，壬申年六月，黄苗子偶然想起“白石翁”，便作了这幅梅花。"],"P5b1":["展品移交表 · 序号 52",[2251,4344],[[849,3564],[856,3560]],null,"“上善若水”和“仁者乐山”分别引自《老子》和《论语》。每幅下边都留了一段小字，把来处写给读者看。落款时，黄苗子自署九十一岁。"],"P5b2":["展品移交表 · 序号 85",[2107,4971],[[808,4018],[807,4019]],null,"这副金色对联集自古乐府。找找两边开头的“千”和“五”，再往下找“万”和“四”。这副联写于布里斯本，开年的祝福里藏着一串数目字。"],"P6a1":["展品移交表 · 序号 76",[3475,5295],[[3175,4649]],null,"把下方的小字和上方四个大字对读。题款里是“菩提本无树”，正文却只写了“菩提无树”。少了一个字，两列刚好相对。"],"P6a2":["《黄苗子卷·绘画集》 · PDF 第 142 页",[2737,4186],[[1172,392],[1172,1140]],"国殇","上方题字节取屈原《国殇》的结句。顺着文字往下看，几块明亮的颜色把形象隔开。再退远一点，看看这些形象怎样聚成一个整体。"],"P6b1":["《黄苗子卷·绘画集》 · PDF 第 146–147 页",[2604,1545],[[1890,1248]],"紫藤（之一）","藤蔓也能用草书来写。黄苗子在画下记了一位朋友的建议，试试拿书法来作画。顺着左侧的粗藤走到右边，墨线在什么地方忽然变得像发丝一样细？"],"R00":["展品移交表 · 序号 51",[3171,1146],[[2126,614]],null,"题款中藏着一件工具。写杜甫这两句诗时，黄苗子用的是茅龙笔。把横幅放大，看看墨线在哪儿忽然分成几丝，又在哪里聚在了一起。"],"R01":["《黄苗子艺术馆》折页 · PDF 第 6 页",[2819,5382],[[1446,2317]],null,"先看像箭头一样的叶子，再找停在叶尖的小蜻蜓。题款用唐人诗句把茨菰的叶与莲花写在了一起。放大后，蜻蜓细长的腹部和叶梗差不多细。"],"R02":["展品移交表 · 序号 61",[2277,4356],[[1405,2756]],"临《奉橘帖》","第一句说要送三百枚橘子。字写得不多，黄苗子在末尾加了一个“临”字，说明自己是在对照前人的字帖学写。"],"R03":["《黄苗子卷·绘画集》 · PDF 第 118 页",[2768,5288],[[1383,2229]],null,"题款把松与石分开赞美，一句写松的坚贞，一句写石的长寿。旁边还抄录了石涛谈习画的一段话。把松枝和山石的外轮廓连起来看，哪里断开了？"],"R04":["《黄苗子卷·绘画集》 · PDF 第 124 页",[2806,5358],[[1449,2312]],"鱼鸟","水鸟低下头，眼睛朝着画面下方。找找水里的鱼，再抬眼读左上方的两个字。题款写的是“涉江”，画集给它的题名却从这一鸟一鱼说起。"],"R05":["展品移交表 · 序号 73",[3125,5888],[[1665,2682]],"隶书《庄子》句","这件小幅写于三月。沿着右侧一列往下看，每个字的横画都向两边展开。换到最左边的题款，字忽然小了下来，正文出处也在那里。"],"R06":["展品移交表 · 序号 72",[3109,5919],[[1663,2670]],null,"“日月光华，旦复旦兮”八个字中，“旦”出现了两次。试着从图画般的线条里认出它们。作者在下面用小字说明，这是他试着模仿甲骨文字的写法。"],"R07":["《黄苗子卷·绘画集》 · PDF 第 122 页",[2792,5374],[[1421,2316]],"荷花蜻蜓","画上方两个大字从右往左读作“静观”。《绘画集》以《荷花蜻蜓》为题。黄苗子说，画是在布里斯本闲时作的，回京后又请朋友金涛装裱。"],"R08":["展品移交表 · 序号 78",[1995,3825],[[1206,2480]],null,"短笛的声音，怎么会把花吹红？黄苗子把老舍的诗句写在斑驳的底色上。从右列的“短笛吹红”读到左列的“一树花”，声音就有了颜色。"],"P2f1":["《黄苗子卷·绘画集》 · PDF 第 50 页",null,[[1100,1474]],"《小说》半月刊第六期封面画","这张脸原先出现在《小说》半月刊第六期。沿着额前的弧线看，黑、黄两色在脸的两边层层展开。切到“期刊封面”，看看画面还给刊名留下了多少地方。"],"P2f2":["《黄苗子卷·绘画集》 · PDF 第 60 页",null,[[1110,1422]],"《小说》半月刊第十三期封面画","这是《小说》半月刊第十三期的封面人物。先看眼角和嘴唇上的几笔红，再看衣襟上连成一片的红。切到“期刊封面”，就能把馆内截取的人物放回原来的版面。"]},"guide":{"L19":{"date":"1999年","kind":"绘画","book":"绘画集","page":128,"pdf":134,"seals":"未休居、老苗、苗子、肖形印"},"P1f1":{"date":"2002年","kind":"绘画","book":"绘画集","page":145,"pdf":151,"seals":"未休居、肖形印、老苗、来甘室、黄苗子"},"L12":{"date":"2000年","kind":"绘画","book":"绘画集","page":129,"pdf":135,"seals":"黄、苗子、寿者"},"P6b1":{"date":"2002年","kind":"绘画","book":"绘画集","page":141,"pdf":147,"seals":"放怀、未休居、苗子、黄氏、肖形印、苗子词翰、安晚堂","context":"现场左下的展签写着《梅石图》。画上另题“紫藤一名葛藤”，《绘画集》收为《紫藤（之一）》。"},"L10":{"date":"1994年","kind":"纸本镜心","book":"绘画集","page":109,"pdf":115,"seals":"甲戌、黄、苗叟"},"P2b2":{"date":"2010年","kind":"绘画","book":"绘画集","page":186,"pdf":192,"seals":"肖形印、黄、苗子"},"P2f1":{"date":"1934年8月发表","kind":"期刊封面","book":"绘画集","page":45,"pdf":51,"seals":""},"P2f2":{"date":"1934年12月发表","kind":"期刊封面","book":"绘画集","page":55,"pdf":61,"seals":""},"L25":{"date":"1929年8月发表","kind":"漫画","book":"绘画集","page":8,"pdf":14,"seals":""},"L14":{"date":"20世纪90年代","kind":"绘画","book":"绘画集","page":101,"pdf":107,"seals":"世外、苗子、无梦庵"},"I02b":{"date":"20世纪90年代","kind":"绘画","book":"绘画集","page":103,"pdf":109,"seals":"未休居、苗子私玺"},"P1b1":{"date":"1992年","kind":"绘画","book":"绘画集","page":105,"pdf":111,"seals":"世外、壬申、苗子"},"P5a2":{"date":"1992年","kind":"绘画","book":"绘画集","page":107,"pdf":113,"seals":"世外、苗叟、壬申"},"R03":{"date":"1994年","kind":"绘画","book":"绘画集","page":113,"pdf":119,"seals":"黄、苗子、无梦庵"},"R01":{"date":"1994年","kind":"绘画","book":"绘画集","page":115,"pdf":121,"seals":"世外、苗子手画、苗子手札"},"R07":{"date":"1994年","kind":"绘画","book":"绘画集","page":117,"pdf":123,"seals":"甲戌、苗子、世外、苗子长年、苗子","context":"转角处另有一张同名展签，按现场位置陈列。"},"R04":{"date":"1994年","kind":"绘画","book":"绘画集","page":119,"pdf":125,"seals":"世外、甲戌、肖形印、苗子"},"L23":{"date":"1995年","kind":"纸本镜心","book":"绘画集","page":122,"pdf":128,"seals":"肖形印、未休居、苗子"},"L06":{"date":"2000年","kind":"绘画","book":"绘画集","page":132,"pdf":138,"seals":"黄苗子、肖形印"},"L04":{"date":"2000年","kind":"绘画","book":"绘画集","page":135,"pdf":141,"seals":"来甘室、元押印、黄苗子"},"P6a2":{"date":"2000年","kind":"绘画","book":"绘画集","page":137,"pdf":143,"seals":"未休居、气象万千、苗子之印、苗子、黄氏"},"L17":{"date":"2001年","kind":"绘画","book":"绘画集","page":139,"pdf":145,"seals":"未休居、黄苗子印、气象万千"},"P4f2":{"date":"2003年","kind":"绘画","book":"绘画集","page":147,"pdf":153,"seals":"未休居、苗子、苗子大年、肖形印"},"I08b":{"date":"2003年","kind":"绘画","book":"绘画集","page":151,"pdf":157,"seals":"吉祥、苗子、黄、三蜕书屋，肖形印"},"L16":{"date":"2003年","kind":"绘画","book":"绘画集","page":152,"pdf":158,"seals":"癸未、苗子、肖形印"},"I02a":{"date":"2003年","kind":"绘画","book":"绘画集","page":153,"pdf":159,"seals":"未休居、苗子、癸未、苗子"},"L02":{"date":"2007年","kind":"绘画","book":"绘画集","page":175,"pdf":181,"seals":"苗子"},"L20":{"date":"2010年","kind":"绘画","book":"绘画集","page":187,"pdf":193,"seals":"苗子手写","context":"现场展签未标明年份，创作日期据《绘画集》的题识补入。"},"L22":{"date":"2010年","kind":"绘画","book":"绘画集","page":188,"pdf":194,"seals":"黄、苗子"},"P2b1":{"date":"2010年","kind":"绘画","book":"绘画集","page":189,"pdf":195,"seals":"未休居、苗子、苗子手写","context":"画上题作“祭祀图”。馆内另一张展签作“祭司图”，保留原位。"},"A00":{"date":"2005年","kind":"草书","book":"书法集","page":181,"pdf":191,"seals":"苗子大年","context":"书法墙采用馆方折页图版与现场装裱。切换“现场合成”可对照拍摄画面。"},"I00b":{"date":"20世纪90年代","kind":"篆书","book":"书法集","page":63,"pdf":73,"seals":"苗子"},"I01a":{"date":"1981年","kind":"楷书","book":"书法集","page":22,"pdf":32,"seals":"赏心、黄生、雷父"},"I01b":{"date":"2004年","kind":"篆书","book":"书法集","page":135,"pdf":145,"seals":"甲申、寿者、老苗"},"I03a":{"date":"2001年","kind":"隶书扇面","book":"书法集","page":119,"pdf":129,"seals":"小虎尾轩、黄、苗子","context":"现场展签的复排文字作“篆书扇面”，书体依《书法集》著录。"},"I05b":{"date":"1984年","kind":"篆书","book":"书法集","page":37,"pdf":47,"seals":"放怀、芳嘉、黄氏、苗子"},"I06a":{"date":"1999年","kind":"草书","book":"书法集","page":111,"pdf":121,"seals":"苗子、无梦庵、己卯"},"I06b":{"date":"1999年","kind":"篆书","book":"书法集","page":109,"pdf":119,"seals":"未休居、己卯、肖形印、苗子、黄"},"I07a":{"date":"2003年","kind":"篆书","book":"书法集","page":126,"pdf":136,"seals":"来甘室、癸未、黄苗子、老苗笔墨","context":"旧版按“华枝春满，天心月圆”收录。题名依《书法集》释文。"},"I07b":{"date":"1991年","kind":"隶书联","book":"书法集","page":65,"pdf":75,"seals":"世外、黄苗子"},"I08a":{"date":"1982年","kind":"篆书","book":"书法集","page":27,"pdf":37,"seals":"未休居、黄、苗子"},"I09a":{"date":"20世纪80年代","kind":"篆书","book":"书法集","page":20,"pdf":30,"seals":"苗子大年、气象万千、肖形印"},"I09b":{"date":"2004年","kind":"篆书联","book":"书法集","page":129,"pdf":139,"seals":"未休居、肖形印、苗子"},"I10a":{"date":"1988年","kind":"草书","book":"书法集","page":51,"pdf":61,"seals":"苗子"},"L01":{"date":"1999年","kind":"篆书","book":"书法集","page":107,"pdf":117,"seals":"苗子、无梦庵、未休居"},"L03":{"date":"2001年","kind":"隶书联","book":"书法集","page":121,"pdf":131,"seals":"未休居、安晚、苗子"},"L05":{"date":"1997年","kind":"篆书","book":"书法集","page":91,"pdf":101,"seals":"老苗无恙、烟雨山民"},"L07":{"date":"2010年","kind":"草书联","book":"书法集","page":161,"pdf":171,"seals":"未休居、苗子"},"L08":{"date":"21世纪初","kind":"篆书","book":"书法集","page":115,"pdf":125,"seals":"墨戏、安晚、苗子"},"L09":{"date":"2005年","kind":"篆书","book":"书法集","page":139,"pdf":149,"seals":"烟雨山民、苗子"},"L11":{"date":"2009年","kind":"篆书","book":"书法集","page":157,"pdf":167,"seals":"墨戏、苗子"},"L13":{"date":"2006年","kind":"隶书","book":"书法集","page":148,"pdf":158,"seals":"嗜好与俗殊酸咸、未休居、纹章、肖形印、苗子长寿"},"L15":{"date":"1984年","kind":"篆书","book":"书法集","page":38,"pdf":48,"seals":"来甘室、落红不是无情物、苗子"},"L18":{"date":"1991年","kind":"楷书联","book":"书法集","page":69,"pdf":79,"seals":"来甘室、祥禾、苗子","context":"移交表将尺寸列为 136 × 27 厘米，分两条。"},"L21":{"date":"2004年","kind":"篆书","book":"书法集","page":127,"pdf":137,"seals":"甲申、苗子"},"L24":{"date":"1948年","kind":"楷书联","book":"书法集","page":7,"pdf":17,"seals":"苗子手写、回风宧、黄祖耀"},"P1b2":{"date":"2009年","kind":"篆书","book":"书法集","page":156,"pdf":166,"seals":"苗子"},"P3b1":{"date":"1998年","kind":"草书","book":"书法集","page":93,"pdf":103,"seals":"苗子、未休居"},"P3b2":{"date":"1986年","kind":"草书","book":"书法集","page":39,"pdf":49,"seals":"烟雨山民、苗子"},"P3f1":{"date":"1987年","kind":"行草","book":"书法集","page":47,"pdf":57,"seals":"墨戏、苗子"},"P3f2":{"date":"1982年","kind":"篆书联","book":"书法集","page":25,"pdf":35,"seals":"望湖楼、黄苗子"},"P4b1":{"date":"1997年","kind":"篆书","book":"书法集","page":92,"pdf":102,"seals":"苗子、黄苗子"},"P4f1":{"date":"2005年","kind":"篆书","book":"书法集","page":138,"pdf":148,"seals":"未休居、嗜好与俗殊酸咸、苗子"},"P5a1":{"date":"2008年","kind":"篆书","book":"书法集","page":155,"pdf":165,"seals":"未休居、苗子之玺"},"P5b1":{"date":"2004年","kind":"篆书联","book":"书法集","page":131,"pdf":141,"seals":"未休居、放怀、嗜好与俗殊酸咸、安晚、苗子之印、老苗笔墨"},"P5b2":{"date":"1991年","kind":"隶书联","book":"书法集","page":75,"pdf":85,"seals":"来甘室、世外、苗子"},"P6a1":{"date":"21世纪头十年","kind":"篆书","book":"书法集","page":164,"pdf":174,"seals":"未休居、肖形印"},"R00":{"date":"1999年","kind":"草书","book":"书法集","page":99,"pdf":109,"seals":"小虎尾轩、峻极逾鲲、苗子"},"R02":{"date":"20世纪90年代","kind":"行书","book":"书法集","page":59,"pdf":69,"seals":"苗子"},"R05":{"date":"1994年","kind":"隶书","book":"书法集","page":81,"pdf":91,"seals":"甲戌、黄、老苗"},"R06":{"date":"1994年","kind":"甲骨文","book":"书法集","page":79,"pdf":89,"seals":"苗子私玺、甲戌、长洲烟雨、黄"},"R08":{"date":"1982年","kind":"篆书","book":"书法集","page":30,"pdf":40,"seals":"墨戏、苗子"}},"compact":{"originalA00":["hmz-fd35d4552855ac68a9.webp","/TXUVShVrGipzA/4EJAGGYlVQALOU0gRIWHJdkjRdpY=",1671862],"fieldA00":["hmz-6d50af6c8034806382.webp","bVCvbIA0gGOCuxgfVRS/46G8P93nX1IkGLBF5W8o6O0=",540564]}};
 for(const [key,r]of Object.entries(library.files)){
  if(key.startsWith('original'))files['field'+key.slice(8)]=files[key];
  files[key]=r
 }
 // Avoid ever decoding the 38 MP sheet on entry on a touch device.
 // Both cache and integrity checks use the actual object's digest.
 const pocket=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0||Math.min(innerWidth,innerHeight)<600;
 if(pocket){
  files.archiveA00=files.originalA00;
  Object.assign(files,library.compact)
 }
 data.MUSEUM.plates=library.meta;
 for(let a of data.MUSEUM.art){
  const row=library.meta[a.id];if(!row)continue;
  a.alias=a.title;
  a.guide=library.guide[a.id];
  if(row[1])a.shape=pocket&&a.id==='A00'?[3600,1496]:row[1];
  if(row[3])a.title=row[3];
  if(row[4])a.note=row[4]
 }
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
// Ranges are tied to the two immutable LODs in this release. See bind13.py.
const furniture={"g2":[[314587,1488,238],[316075,1488,239],[321787,1488,240],[323275,1488,241],[608966,20,238],[608986,20,239],[609006,20,240],[609026,20,241]],"g6":[[0,5612,201],[5612,5612,202],[11224,5613,203],[16837,5615,204],[22452,5614,205],[28066,5613,206],[33679,5614,207],[39293,5612,208],[44905,5615,209],[50520,5614,210],[56134,5614,211],[61748,5613,212],[67361,5608,213],[72969,5614,216],[78583,5615,217],[84198,5608,218],[89806,5613,219],[95419,5612,220],[101031,5609,221],[106640,5613,222],[112253,5615,223],[117868,5614,224],[123482,5615,225],[129097,5614,226],[134711,5615,227],[140326,5614,228],[145940,5615,229],[151555,5608,230],[157163,5612,231],[162775,5615,232],[168390,5615,233],[174005,5614,234],[179619,5614,235],[185233,5614,236],[190847,5614,237],[196461,5615,238],[202076,5613,239],[207689,5614,240],[213303,5614,241],[218917,5612,242],[224529,5611,243],[230140,5611,244],[235751,5614,245],[241365,5614,246],[246979,5614,247],[252593,5614,248],[258207,1240,214],[259447,1240,215],[260687,1240,249],[261927,1240,250],[263167,1240,251],[264407,1240,252],[265647,1240,253],[266887,1240,254],[281343,4,201],[281347,4,202],[281351,4,203],[281355,4,204],[281359,4,205],[281363,4,206],[281367,4,207],[281371,4,208],[281375,4,209],[281379,4,210],[281383,4,211],[281387,4,212],[281391,4,213],[281395,4,216],[281399,4,217],[281403,4,218],[281407,4,219],[281411,4,220],[281415,4,221],[281419,4,222],[281423,4,223],[281427,4,224],[281431,4,225],[281435,4,226],[281439,4,227],[281443,4,228],[281447,4,229],[281451,4,230],[281455,4,231],[281459,4,232],[281463,4,233],[281467,4,234],[281471,4,235],[281475,4,236],[281479,4,237],[281483,4,238],[281487,4,239],[281491,4,240],[281495,4,241],[281499,4,242],[281503,4,243],[281507,4,244],[281511,4,245],[281515,4,246],[281519,4,247],[281523,4,248],[281527,4,214],[281531,4,215],[281535,4,249],[281539,4,250],[281543,4,251],[281547,4,252],[281551,4,253],[281555,4,254]],"minig6":[[0,1574,201],[1574,1549,202],[3123,1565,203],[4688,1602,204],[6290,1567,205],[7857,1597,206],[9454,1557,207],[11011,1549,208],[12560,1550,209],[14110,1591,210],[15701,1573,211],[17274,1575,212],[18849,1573,213],[20422,1584,216],[22006,1591,217],[23597,1586,218],[25183,1565,219],[26748,1573,220],[28321,1567,221],[29888,1547,222],[31435,1578,223],[33013,1558,224],[34571,1587,225],[36158,1578,226],[37736,1577,227],[39313,1598,228],[40911,1593,229],[42504,1565,230],[44069,1586,231],[45655,1578,232],[47233,1569,233],[48802,1596,234],[50398,1571,235],[51969,1553,236],[53522,1543,237],[55065,1576,238],[56641,1603,239],[58244,1596,240],[59840,1547,241],[61387,1573,242],[62960,1568,243],[64528,1550,244],[66078,1557,245],[67635,1591,246],[69226,1557,247],[70783,1599,248],[72382,507,214],[72889,506,215],[73395,514,249],[73909,528,250],[74437,520,251],[74957,499,252],[75456,523,253],[75979,505,254],[79820,4,214],[79824,4,215],[79828,4,249],[79832,4,250],[79836,4,251],[79840,4,252],[79844,4,253],[79848,4,254]],"names":["C11","C12","C13","C14","C21","C22","C23","C24","C25","C26","C31","C32","C33","C34","C35","C36","C41","C42","C43","C44","C45","C46","C47","C51","C52","C53","C54","C55","C56","C61","C62","C63","C64","C65","C66","C71","C72","C73","C74","C75","C76","C81","C82","C83","C84","C85","C86","C91","C92","C93","C94","B1","B2","B3"]};
SYS.parts.g2.push(...furniture.g2);
const hinges=[[8.6544,14.522,14.6163,15.4124],[8.6544,16.502,15.6098,16.4080],
 [8.6542,18.562,18.6565,19.452],[8.6542,20.538,19.6494,20.4432]];
for(const [i,[x,z,a,b]] of hinges.entries()){
 pivots.push([x,0,z,0]);
 SYS.panes.push([238+i,0,x,.086,a,x,i<2?3.036:3.04,b])
}
pivots.push([0,0,0,0]); // B2: along the window wall
const controls={
 gallery:[100,4000,96,100,100,100,100],
 reading:[116,4800,67,105,105,104,72],
 dusk:[102,3050,26,98,78,108,36],
 night:[86,3450,0,100,75,115,0],
 sun:[0,5300,100,100,100,100,100]
};
const defaults=()=>({
 env:controls.gallery.slice(),preset:'gallery',watts:lights.map(()=>100),mode:'auto',
 side:[false,false],sash:windows.map(()=>0),cab:[0,0],ac:[0,0,0,0,0,0],tv:false,slide:'P4f2',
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
function tick(dt,eye,guided=false){
 let changed=false,lit=false;
 function ease(a,b,s=8,epsilon=.001){
  if(a===b)return a;changed=true;
  return Math.abs(a-b)<epsilon?b:a+(b-a)*(1-Math.exp(-s*dt))
 }
 const dx=Math.abs(eye[0]-3.7372),dz=Math.abs(eye[2]-44.7534);
 const auto=state.mode==='auto';
 // Egress and anti-pinch ranges both exceed the collision skin (.212 m).
 const leaving=eye[2]<=44.7534&&dx<1.81&&dz<1.52;
 if((auto||guided)&&dx<2.25&&dz<2.62||leaving)trip=.96;
 else trip=Math.max(0,trip-dt);
 const open=state.mode==='open'||trip>0||dx<1.85&&dz<.42;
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
window.room={state,furniture,hinges,beam:0,angles,defaults,controls,values,lut,version:0,tick,response};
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
uniform vec4 rig[56];
mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
void movePart(inout vec3 P,inout vec3 n){
 int i=int(part);
 if(i==242){P.z+=rig[55].w;return;}
 if(i>=238&&i<=241)i-=187;
 else if(i<=0||i>=51||i==47)return;
 vec4 q=rig[i];
 if(i<=2){P.x+=q.w;return;}
 vec3 t=P-q.xyz;mat2 r=turn(q.w);
 if(i<=22||i>=51){t.xz=r*t.xz;n.xz=r*n.xz;}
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
// Only the A00 plate from the gallery foldout has a green paper cast.
// Match its neutral patches to the registered capture (215/231/214 -> 224/224/222).
// The overview atlas and the field capture already use the on-site paper.
const scrollId=FLOOR.items.findIndex(o=>o.k==='A00'&&o.kind==='art')+1;
const geoF=`#version 300 es
precision highp float;
in vec3 N,C;in vec2 U;
flat in vec3 info;uniform float displayRatio;uniform sampler2D displayArt;
uniform sampler2D art,wood,slips,focusArt,signs,fascia;
uniform float fullArt;
uniform bool scrollOnScreen;
vec3 galleryPaper(vec3 c){
 return c+vec3(.55,-.42,.50)*max(0.,c.g-c.r);
}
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
   if(abs(fullArt-${scrollId}.0)<.2){c=galleryPaper(c);surround=galleryPaper(surround);}
   float roll=1.-smoothstep(1.6,4.,max(length(dFdx(q)*dim),length(dFdy(q)*dim)));
   float d=dot(c-surround,vec3(.25,.62,.13));
   c+=roll*clamp(.59*d,-.056,.056)*smoothstep(.005,.035,abs(d));
  }
  else c=texture(art,U,-.38).rgb;
 }
 if(m==2)c*=texture(wood,U,-.25).rgb;
 if(m==3)c=texture(slips,U,-.5).rgb;
 if(m==18)c=texture(signs,U,-.15).rgb;
 if(m==29)c=texture(fascia,U,-.36).rgb;
 if(m==4)c*=mix(1.,.56,U.x);
 int type=m;
  if(info.z>=316.)type=27;
  if(info.z==47.&&displayRatio>0.){
   vec2 q=(U-.5)*max(vec2(1.),vec2(1.776/displayRatio,displayRatio/1.776))+.5;
   vec3 sampleColor=texture(displayArt,clamp(q,vec2(0.),vec2(1.))).rgb;
   if(scrollOnScreen)sampleColor=galleryPaper(sampleColor);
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
uniform vec4 rig[56];
mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
void movePart(inout vec3 P,inout vec3 n){
 int i=int(part);
 if(i==242){P.z+=rig[55].w;return;}
 if(i>=238&&i<=241)i-=187;
 else if(i<=0||i>=51||i==47)return;
 vec4 q=rig[i];
 if(i<=2){P.x+=q.w;return;}
 vec3 t=P-q.xyz;mat2 r=turn(q.w);
 if(i<=22||i>=51){t.xz=r*t.xz;n.xz=r*n.xz;}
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
uniform highp sampler2D zTex;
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
// The floor atlas contains the old seating layout and both closed door rails.
// Rebuild only these small patches in gallery coordinates. The main view and
// the map use the same contact model, with the actual rig pose (not its target).
const bayFloorGL=`
uniform vec3 movingBay; // B03 hinge angle, B04 hinge angle, B2 travel in metres
float seatShade(vec2 d,float slope,vec2 feet,float key){
 // Project the diffuse daylight away from the window, with a tighter core
 // beneath the seat. Leg centres are measured on the mesh at floor level.
 vec2 local=d+slope*vec2(d.y,-d.x);
 vec2 corner=abs(local)-feet;
 float radius=length(corner);
 float contact=.29*(1.-smoothstep(.012,.05,radius))+.13*(1.-smoothstep(.018,.106,radius));
 vec2 under=max(abs(local)-feet*.65,vec2(0.));
 vec2 soft=max(abs(local+vec2(.203,.047))-feet*.62,vec2(0.));
 float shade=.118*exp2(-dot(under,under)*26.)+.104*key*exp2(-dot(soft,soft)*18.);
 return 1.-contact-shade;
}
vec3 bayPaving(vec2 p,vec3 baked){
 if(p.x<6.9||p.x>8.86||p.y<14.33||p.y>21.14)return baked;
 bool tea=p.y>17.9;
 float l=tea?19.55:15.512;
 float fromMid=abs(p.y-l);
 if(!tea&&(fromMid>1.16||p.x<8.32))return baked;
 float angle=tea?movingBay.y:movingBay.x;
 float light=sin(angle);
 vec3 floorColor=baked;
 if(tea){
  // Low-frequency daylight fitted from clear floor samples on either side
  // of the furniture. Preserve the original grout grid and tile variation.
  float blend=smoothstep(6.91,7.32,p.x)*smoothstep(17.94,18.15,p.y)*(1.-smoothstep(20.99,21.135,p.y));
  float reach=smoothstep(7.055,8.48,p.x);
  float jamb=smoothstep(17.935,18.90,p.y)*(1.-smoothstep(20.36,21.18,p.y));
  float value=mix(.632,.735,reach)+(.021+.034*light)*jamb-.097*(1.-jamb);
  value-=.071*smoothstep(7.16,7.45,p.x)*(1.-smoothstep(0.,.20,1.598-fromMid));
  vec2 cell=floor((p-vec2(.556,.288))/vec2(.601,.600));
  value+=.01*(fract(dot(cell,vec2(.371,.618)))-.5);
  // Use just the fine-scale surface variation from nearby empty porcelain.
  vec2 uvTile=(p-vec2(1.803,0.))/vec2(9.,50.);
  vec3 grain=clamp(textureLod(paving,uvTile,0.).rgb-textureLod(paving,uvTile,2.).rgb,vec3(-.021),vec3(.021));
  vec3 clean=vec3(value)+vec3(-.026,.004,.026)+grain*.53;
  float key=.74+.26*light;
  clean*=seatShade(p-vec2(7.852,18.493),.0181,vec2(.274,.220),key);
  clean*=seatShade(p-vec2(7.8459,19.3386),.0334,vec2(.317,.213),key);
  clean*=seatShade(p-vec2(7.863,20.02+movingBay.z),-.021,vec2(.274,.220),key);
  floorColor=mix(baked,clean,blend);
 }
 if(p.x>8.32&&fromMid<1.16){
  float opening=1.-smoothstep(.961,1.073,fromMid);
  float rail=smoothstep(8.32,8.52,p.x)*opening;
  float level=(tea?.768:.808)-.102*smoothstep(.59,1.03,fromMid);
  vec3 sill=vec3(level)+vec3(-.027,.005,.029);
  floorColor=mix(floorColor,sill,rail);
  // Closest point on the mirrored, outward-swinging leaf. Only the
  // stationary frame darkens the jamb when the doors are fully open.
  vec2 offset=vec2(p.x-8.654,(tea?.988:.990)-fromMid);
  vec2 axis=vec2(light,cos(angle));
  float dist=length(offset-axis*clamp(dot(axis,offset),0.,.99));
  float shade=.28*(1.-smoothstep(.034,.088,dist))+.13*(1.-smoothstep(.024,.19,dist));
  floorColor*=1.-shade*opening;
 }
 return floorColor;
}`;
const lighting=`#version 300 es
precision highp float;
precision highp sampler2DArray;
precision highp usampler2DArray;
in vec2 uv;
out vec4 result;
uniform sampler2D baseTex,normTex,paving,skyLight,campusPrint;
${bayFloorGL}
// DEPTH_COMPONENT24 is nonlinear. A mediump sampler can round adjacent distances
// to the same half-float before viewz unprojects them, striping AO and relighting.
uniform highp sampler2D zTex;
uniform sampler2DArray light;
uniform usampler2DArray shadow;
uniform vec4 probe[5];
uniform vec3 eye,rt,up,fw;
uniform vec2 tang,px;
uniform int views;
uniform float picked;
highp float viewz(highp vec2 q){return .05003127/(1.00062539-texture(zTex,q).r);}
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
uniform vec3 lampColor;uniform float middleCircuit,windowCircuit,displayOn;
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
// The probe panoramas include the wooden frames. Keep their silhouettes off the
// backing, and anchor penumbrae to the mounted works instead of the viewpoint.
vec2 frameContact(vec3 p,vec3 n){
 int bay=p.x<1.45?0:(p.x<6.45?1:2);
 vec2 span=lut(256+clamp(int(floor(p.z)),0,45),bay).xy;
 vec2 weight=vec2(0.);
 for(int i=int(span.x);i<int(span.y);i++){
  vec4 f=lut(i,0),ax=lut(i,1);
  vec3 r=vec3(ax.x,0.,ax.y),u=lut(i,2).xyz,normal=cross(r,u);
  vec3 v=p-f.xyz;float gap=-dot(v,normal);
  if(dot(n,normal)<.74||gap<-.014||gap>.19)continue;
  vec2 xy=vec2(dot(v,r),dot(v,u));
  // The wood projects about 32 mm outside the print, with a little more
  // shadow below the bottom rail. Retain local depth occlusion at the seam.
  vec2 edge=max(abs(xy+vec2(0.,.009))-vec2(f.w,ax.z)-.032,0.);
  float d=length(edge);
  float shade=.23*(1.-smoothstep(0.,.075,d))+.09*(1.-smoothstep(.01,.14,d));
  weight=max(weight,vec2(1.-smoothstep(.085,.245,d),shade));
 }
 return weight;
}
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
 // Real front-panel geometry has its own finish so the low-frequency light probes
 // cannot put the old photographed keys back on top of the new ones.
 if(m>=28&&m<=30){
   float rim=pow(1.-sat(dot(N,V)),3.);
   float metal=pow(max(0.,dot(reflect(-V,N),normalize(vec3(.24,.58,-.78)))),18.);
   vec3 roomTint=vec3(.115)+sceneLight.y*vec3(.493,.519,.535)+lampColor*(.328*sceneLight.z+.095*middleCircuit);
   vec3 c2=base.rgb*(roomTint+handheld(V,N,z))*(.925+.09*N.y)+(.087*rim+.14*metal)*roomTint;
   if(m==30)c2=displayOn>0.?vec3(.154,.977,.84):vec3(.87,.186,.081);
   result=vec4(c2*mix(.75,1.,ao),1.);return;
 }
 if(actor==47.&&abs(P.z-40.793)<.036&&abs(P.x-3.8105)<.966&&abs(P.y-1.6635)<.554){
   // Satin anti-glare glass. Project reflected rays into the actual ceiling and track light positions.
   vec3 R=reflect(-V,vec3(0,0,-1));
   float day=sceneLight.y,shine=pow(1.-abs(V.z),3.);
   vec3 glass=vec3(.054,.063,.074)*(.24+.59*day+.43*sceneLight.z);
   float edge=smoothstep(.85,.99,max(abs(P.x-3.8105)/.954,abs(P.y-1.6635)/.540));
   float tilt=clamp(.78*R.y+.23,0.,1.);
   glass+=vec3(.081,.094,.108)*(tilt*day+.64*shine);
   vec3 bounce=vec3(0.);
   if(R.y>.005){
    vec2 hit=P.xz+R.xz*((3.382-P.y)/R.y);
    float lobe=smoothstep(0.,.29,R.y);
    float row=clamp(floor((38.77-hit.y)/3.248+.5),0.,9.);
    vec2 lens=vec2(hit.x-3.0475,hit.y-38.77+row*3.248);
    float off=clamp(floor(lens.x/2.575+.5),-1.,1.);
    lens.x-=off*2.575;
    float size=1.+row*.36;
    vec2 v=max(abs(lens)-vec2(.38,.015),vec2(0.))/(vec2(.115,.175)*size);
    int id=222+int(off)-int(row)*3;
    float power=lut(id,2).z;
    bounce+=vec3(.63,.824,1.)*power*lobe*(.145*exp(-dot(v,v)*.38)+.071*exp(-dot(v,v)*.035))/(1.+row*.35);
    for(int i=127;i<=131;i++){
     vec4 bulb=lut(int(lut(i,2).x),0);
     vec3 d=normalize(bulb.xyz-P)-R;
     float e=dot(d,d);
     bounce+=lampColor*bulb.w*(.12*exp(-e*24.)+.33*exp(-e*167.));
    }
    float pitch=abs(fract((hit.y-.18)*7.5)-.5);
    glass+=lampColor*.013*sceneLight.z*lobe*smoothstep(.0,.4,pitch)*R.y;
   }
   float rail=1.-smoothstep(.0,.04,abs(R.y+.035));
   float chairX=abs(fract((P.x+R.x*3.)*1.59)-.5);
   glass+=vec3(.024,.012,.007)*(1.-smoothstep(.2,.45,chairX))*rail*sceneLight.z;
   glass+=vec3(.105,.119,.136)*day*smoothstep(.15,.91,R.x)*(1.-smoothstep(.22,.65,abs(R.y)));
   float dust=hash(floor(P.xy*997.))-.5;
   glass+=(.024*dust+.016*sin(P.x*28.+P.y*3.)*cos(P.y*12.))*(.15+tilt+length(bounce)*.42);
   glass=(glass+bounce)*(1.-.18*edge)+.158*handheld(V,N,z);
   if(m==26)glass=base.rgb+.081*glass;
   result=vec4(glass,1.);return;
 }
  if(m>=5&&m<26){
   c=campus(P,N,V,base.rgb,m,z,ao);
   if(m==16&&P.x>=0. && P.x<8.8 && P.z<49.48)c=mix(c,bayPaving(P.xz,texture(paving,P.xz/vec2(9.,50.)).rgb),.77);
   result=vec4(c*(skyTint()+vec3(.94,.91,.825)*handheld(V,N,z)),1.);return;
 }
 if(tile){
  vec3 ground=bayPaving(P.xz,texture(paving,P.xz/vec2(9.,50.)).rgb);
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
 }else if(paint){
  c=base.rgb*(.941+.064*sun);
 }else if(m==31){
  // All fine detail on a cloth partition (wires, catches, seams) is geometry.
  // Projecting RGB onto this surface would stamp the photographed frame twice.
  c=base.rgb*(.83+.085*sun+.055*N.y);
 }else if(m==32){
  // Satin finish on the actual moulding. Keep the bevel lit without projecting
  // highlights or an adjacent canvas across the mitre.
  float sheen=pow(max(0.,dot(reflect(-V,N),normalize(vec3(.35,.86,.38)))),18.);
  c=base.rgb*(.79+.105*N.y+.14*sun)+vec3(.067,.053,.039)*sheen;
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
  // Across a freestanding display wall a probe can see the opposite edge of the screen.
  // Preserve the actual surface, including every brick joint. Re-light the reveal locally.
  float reveal=(1.-smoothstep(.6,1.38,P.x))*smoothstep(38.72,40.12,P.z)*(1.-smoothstep(44.49,44.95,P.z));
  float head=(1.-smoothstep(1.5,2.95,abs(P.z-40.9)))*(1.-smoothstep(.17,.65,abs(P.x-1.84)));
  float masonry=(1.-smoothstep(.013,.055,length(base.rgb-vec3(114.,110.,105.)/255.)))*step(.05,P.y);
  trust*=1.-max(max(reveal,head),masonry*.91);
  float avg=dot(base.rgb,vec3(.33));
  float diff=length(I-base.rgb);
  float sim=1.-smoothstep(.165,.58,diff);
  float f=mix(.15,.93,sim);
  f=mix(f,.42+.51*sim,smoothstep(3.04,3.20,P.y));
  f*=mix(.8,1.,smoothstep(.20,.26,avg));
  f*=1.-.36*(1.-smoothstep(.54,1.06,P.y))*smoothstep(.02,.12,P.y)*smoothstep(3.5,4.1,P.z)*(1.-smoothstep(40.25,41.1,P.z));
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
 // On the window side, retain the brick and timber textures but remove the
 // colour spill just behind the real frames. Use a softer, stable contact term.
 if((m==31||((m==2||m==0)&&P.x>6.45&&P.x<8.9))&&abs(N.y)<.32&&P.y>.23&&P.y<2.97&&P.z<45.){
  vec2 contact=frameContact(P,N);
  if(m!=31)c=mix(c,base.rgb*(.88+.13*N.y+.18*sun),contact.x);
  ao=mix(ao,1.-contact.y,contact.x*.84);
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
  if(paint&&sel==${scrollId}.0){
   // The floor-to-ceiling sheet catches overlapping pools from the entire rail.
   // Diffuse them in daylight without cancelling the controls or the torch.
   vec3 beam=mix(lampColor,vec3(dot(lampColor,vec3(.26,.62,.12))),.55*day);
   lightMix=ambient+beam*(bounce+energy*.46);
  }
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
  if(m<26&&P.x>2.819&&P.x<4.802&&P.z>40.778&&P.z<40.857&&P.y>1.036&&P.y<2.232&&actor!=47.)c=mix(c,min(c,vec3(.18,.184,.192)),.89);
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
  for(const k of 'eye fw rt up tang px probe[0] views picked fullArt crop origin span rig[0] displayRatio scrollOnScreen sceneLight lampColor displayOn middleCircuit windowCircuit analysis fast daylight zTex pickGlass movingBay'.split(' '))l[k]=g.getUniformLocation(p,k);
  for(let [k,i] of Object.entries(bindings))g.uniform1i(g.getUniformLocation(p,k),i);
  return l
 }
 const geom=program(geoV,geoF,{art:0,wood:1,slips:2,focusArt:10,signs:13,displayArt:14,fascia:9}),shade=program(quad,lighting,{baseTex:3,normTex:4,zTex:5,light:6,shadow:7,paving:11,skyLight:12,campusPrint:13,photometry:15}),aa=program(quad,finish,{col:8});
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
 bind(15);g.texStorage2D(T,1,g.RGBA32F,3,768);
 bind(14,T,g.LINEAR,g.LINEAR_MIPMAP_LINEAR);
 g.texImage2D(T,0,g.RGBA8,1,1,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));
 let shownKey='',requested='',displayRatio=0;
 // HIKVISION rail. A single optional mesh and print sheet fetched only around the lecture area.
 bind(9,T,g.LINEAR,g.LINEAR_MIPMAP_LINEAR);
 g.texImage2D(T,0,g.RGBA8,1,1,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));
 let rail=null,loadingRail=false;
 async function makeRail(){
  if(loadingRail||rail)return;
  loadingRail=true;
  try{
   const raw=await get('console9'),header=new DataView(raw.buffer,raw.byteOffset,8),len=header.getUint32(0,true);
   if(len%168||len+header.getUint32(4,true)+8!==raw.byteLength)throw Error('面板数据不完整');
   const blob=new Blob([raw.subarray(len+8)],{type:'image/webp'});
   const bmp=await createImageBitmap(blob,g.getParameter(g.MAX_TEXTURE_SIZE)<8192?{resizeWidth:4096,resizeHeight:149,resizeQuality:'high'}:{});
   bind(9,T,g.LINEAR,g.LINEAR_MIPMAP_LINEAR);g.texImage2D(T,0,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,bmp);g.generateMipmap(T);bmp.close();
   if(an)g.texParameterf(T,an.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,g.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
   const vao=g.createVertexArray();g.bindVertexArray(vao);
   g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,raw.subarray(8,8+len),g.STATIC_DRAW);
   for(let [j,n,off]of [[0,3,0],[1,3,3],[2,1,6],[3,3,7],[4,1,10],[5,2,11],[6,1,13]]){
    g.enableVertexAttribArray(j);g.vertexAttribPointer(j,n,g.FLOAT,false,56,off*4)
   }
   g.bindVertexArray(null);rail={vao,n:len/56};cv.dataset.panel='ready';invalidate()
  }catch(err){flow.issue('console9',err,makeRail)}finally{loadingRail=false}
 }
 let movie=null,stamp=-1,filmFrame=false,videoW=0,videoH=0;
 function film(v){
  if(movie===v)return;
  movie=v;stamp=-1;filmFrame=false;videoW=videoH=0;shownKey='';requested='';invalidate()
 }
 function uploadFilm(){
  if(!movie||movie.readyState<2||!movie.videoWidth)return;
  const t=movie.currentTime;
  if(t===stamp&&filmFrame)return;
  const w=movie.videoWidth,h=movie.videoHeight;
  bind(14,T,g.LINEAR,g.LINEAR);
  if(videoW!==w||videoH!==h){
   g.texImage2D(T,0,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,movie);videoW=w;videoH=h
  }else g.texSubImage2D(T,0,0,0,g.RGBA,g.UNSIGNED_BYTE,movie);
  stamp=t;displayRatio=w/h;filmFrame=true;cv.dataset.screen='movie-'+h
 }
 async function display(key){
  if(movie)film(null);
  requested=key;
  if(!key||shownKey===key)return;
  try{
   const bmp=await createImageBitmap(new Blob([await binary('art'+key)]));
   if(requested===key){
    bind(14,T,g.LINEAR,g.LINEAR_MIPMAP_LINEAR);g.texImage2D(T,0,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,bmp);g.generateMipmap(T);
    shownKey=key;displayRatio=bmp.width/bmp.height;cv.dataset.screen=key;invalidate();
   }
   bmp.close();
  }catch(err){flow.issue('art'+key,err,async()=>{await binary('art'+key);if(requested===key){room.state.tv=true;display(key)}});if(requested===key){room.state.tv=false;window.dispatchEvent(new Event('slide-error'));invalidate()}}
 }
 function passBay(p){
  const a=room.angles;g.uniform3f(p.movingBay,a[51*4+3],a[53*4+3],a[55*4+3]);
 }
 function lightUniforms(){
  uploadFrames();
  passBay(shade);
  if(version!==room.version){
   bind(15);g.texSubImage2D(T,0,0,0,3,256,g.RGBA,g.FLOAT,room.lut);version=room.version;
  }
  const [power,kelvin,day]=room.values;
  let sum=0;for(const v of room.response)sum+=v;
  const avg=sum/room.response.length;
  const warm=Math.max(0,Math.min(1,(5350-kelvin)/2650)),cool=Math.max(0,(kelvin-5200)/1300);
  g.uniform4f(shade.sceneLight,room.beam,day/100,avg,power*room.values[3]*.0001);
  g.uniform1f(shade.displayOn,room.state.tv?1:0);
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
 // A verified file can still exceed a mobile decoder's memory budget.
 // Keep the last usable texture and do not retry a bad upgrade every frame.
 const previewOnly=new Set();
 async function wallBitmap(raw,opts,size){
  const blob=new Blob([raw],{type:'image/webp'});
  try{return await createImageBitmap(blob,opts)}
  catch(e){
   // Some WebViews reject bitmap options but can display the same WebP as an image.
   // Never expand an oversized source here to work around the resize limit.
   if(opts.resizeWidth||size[0]*size[1]>6500000)throw e;
   const img=new Image(),url=URL.createObjectURL(blob);
   try{
    await new Promise((ok,fail)=>{img.onload=ok;img.onerror=()=>fail(e);img.src=url});
    return img
   }finally{URL.revokeObjectURL(url)}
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
  const target=!previewOnly.has(it.k)&&span>(MUSEUM.plates?.[it.k]?.[1]?540:865)&&d<4.9&&flow.canRefine(it.k)&&!navigator.connection?.saveData;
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
  if(mode==='original'&&previewOnly.has(it.k))return;
  let received=false;
  decoding=true;
  try{
   const key=mode+it.k;
   if(flow.failed(key))return;
   const raw=await bytes('works/'+key,key);received=true;
   if(wanted!==index)return;
   const size=MUSEUM.art.find(v=>v.id===it.k).shape;
   const maxSize=Math.min(low?3600:5120,g.getParameter(g.MAX_TEXTURE_SIZE));
   const f=mode==='original'?Math.min(1,maxSize/Math.max(...size),Math.sqrt((low?6400000:12500000)/(size[0]*size[1]))):1;
   const opts=f<1?{resizeWidth:Math.round(size[0]*f),resizeHeight:Math.round(size[1]*f),resizeQuality:'high'}:{};
   const bmp=await wallBitmap(raw,opts,mode==='original'?size:[1500,1500]);
   try{
    if(index!==wanted)return;
    const before=gpu[10];
    try{
     gpu[10]=null;bind(10,T,g.LINEAR,g.LINEAR_MIPMAP_LINEAR);
     g.texImage2D(T,0,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,bmp);
     g.generateMipmap(T);
     if(an)g.texParameterf(T,an.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(low?4:8,g.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
     if(g.getError()!==g.NO_ERROR)throw Error('图像纹理分配失败')
    }catch(e){
     g.deleteTexture(gpu[10]);gpu[10]=before;g.bindTexture(T,before);throw e
    }
    g.deleteTexture(before);
    fullId=index;level=mode;fullSize=[bmp.width,bmp.height];cv.dataset.high=it.k;cv.dataset.level=level;
    cv.dataset.paper=fullSize.join('×');invalidate();
   }finally{bmp.close?.()}
  }catch(e){
   if(received&&index!==wanted)return;
   if(received&&mode==='original'&&index===fullId){
    previewOnly.add(it.k);clearTimeout(refineTimer);refineTimer=0;asked=0;
    invalidate();return
   }
   if(index===wanted)retryAt=performance.now()+12500;
   flow.issue(mode+it.k,e,async()=>{
    await binary(mode+it.k);retryAt=0;
    if(index===wanted){asked=mode==='original'?2:1;develop()}invalidate()
   })
  }
  finally{decoding=false;if(asked||wanted!==index)develop()}
 }
 bind(10);g.texImage2D(T,0,g.RGBA8,1,1,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array([250,245,226,255]));
 let plateAtlasSize;
 function proof(k){
  const uv=FLOOR.high[k];
  if(!uv||!gpu[0]||!plateAtlasSize||g.isContextLost())return null;
  const [w,h]=plateAtlasSize,rect=uv.slice(1).map((v,i)=>Math.round(v*(i%2?h:w)));
  const [x,y,W,H]=rect;if(W<2||H<2||x<0||y<0||x+W>w||y+H>h)return null;
  // The artwork atlas is already on the GPU. Read only the visible plate, once on open.
  const old=g.getParameter(g.READ_FRAMEBUFFER_BINDING),pb=g.getParameter(g.PIXEL_PACK_BUFFER_BINDING);
  const f=g.createFramebuffer();
  try{
   g.bindFramebuffer(g.READ_FRAMEBUFFER,f);
   g.framebufferTexture2D(g.READ_FRAMEBUFFER,C0,T,gpu[0],0);
   if(g.checkFramebufferStatus(g.READ_FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)return null;
   g.bindBuffer(g.PIXEL_PACK_BUFFER,null);
   const pixels=new Uint8Array(4*W*H);
   g.readPixels(x,y,W,H,g.RGBA,g.UNSIGNED_BYTE,pixels);
   const c=document.createElement('canvas');c.width=W;c.height=H;
   c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer),W,H),0,0);
   return c
  }finally{
   g.bindBuffer(g.PIXEL_PACK_BUFFER,pb);g.bindFramebuffer(g.READ_FRAMEBUFFER,old);g.deleteFramebuffer(f)
  }
 }
 async function atlas(id,data){
  let bitmap=await createImageBitmap(new Blob([data]),{colorSpaceConversion:'none'});
  if(bitmap.height>g.getParameter(g.MAX_TEXTURE_SIZE)){
   const old=bitmap;bitmap=await createImageBitmap(old,{resizeHeight:4096,resizeWidth:744});old.close();
  }
  if(id===0)plateAtlasSize=[bitmap.width,bitmap.height];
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
 async function unpackScene({input,id,nv,nf,b,w,lo,span}){
  const normals={};
  // The plan has its own index list. It reuses the original vertices, UVs and articulated parts.
  function horizon(v,indices){
   if(id==='g13'||id.startsWith('detail')||id.startsWith('tree'))return new Uint32Array(0);
   const short=!!w, stride=short?10:6;
   const coord=short?new Uint16Array(v.buffer):new Float32Array(v.buffer,0,nv*6);
   const sx=short?span[0]/65535:1,sy=short?span[1]/65535:1,sz=short?span[2]/65535:1,dy=short?lo[1]:0;
   const tree=id.startsWith('minitree'),end=tree?10.1:short?3.18:2.46;
   const threshold=tree?.000018:short?.000056:id==='g6'||id==='minig6'?.00000088:.000019;
   const out=new Uint32Array(indices.length);let n=0;
   for(let i=0;i<indices.length;i+=3){
    const a=indices[i]*stride,b=indices[i+1]*stride,c=indices[i+2]*stride;
    const x=coord[a],y=coord[a+1],z=coord[a+2];
    const above=dy+Math.min(y,coord[b+1],coord[c+1])*sy>end;
    const tag=short?0:v[a*4+19];
    if(above&&!tag)continue;
    const ax=(coord[b]-x)*sx,ay=(coord[b+1]-y)*sy,az=(coord[b+2]-z)*sz,bx=(coord[c]-x)*sx,by=(coord[c+1]-y)*sy,bz=(coord[c+2]-z)*sz;
    const u=ay*bz-az*by,o=az*bx-ax*bz,r=ax*by-ay*bx;
    // Sum the unnormalised triangle normals, including the top of tall paintings.
    if(tag&&(v[a*4+15]===1||v[a*4+15]===3)){
     const n=normals[tag]??=[0,0,0];n[0]+=u;n[1]+=o;n[2]+=r
    }
    if(above||u*u+o*o+r*r<threshold)continue;
    out[n++]=indices[i];out[n++]=indices[i+1];out[n++]=indices[i+2]
   }
   return out.slice(0,n)
  }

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


   return {vertices,idx,contour:horizon(vertices,idx)}
  }
  if(raw.length!==24*nv+4*nf)throw Error(id+' 网格长度不符');
  const whole=new Uint8Array(raw.length),ofs=24*nv;
  for(let j=0;j<24;j++){
   let v=0,off=j*nv;
   for(let i=j;i<ofs;i+=24)whole[i]=v+=raw[off++]
  }
  // The indoor export uses solid RGB swatches, with no separate names for
  // the display panels and the frame profiles. Classify only those three meshes.
  if(id==='g1'||id==='g2'||id==='g4'){
   for(let i=0;i<ofs;i+=24){
    if(whole[i+15]||whole[i+19])continue;
    const rgb=whole[i+16]<<16|whole[i+17]<<8|whole[i+18];
    if(rgb===0x838791||rgb===0x80818a)whole[i+15]=31; // grey backing
    if(rgb===0x935030||rgb===0x975030||rgb===0x6f3922||rgb===0x634838)whole[i+15]=32; // wood
   }
  }
  const faces=new Uint32Array(whole.buffer,ofs,nf);
  for(let j=0,cur=0;j<nf;j++){
   let p=ofs+j;
   faces[j]=cur+=raw[p]|raw[p+nf]<<8|raw[p+2*nf]<<16|raw[p+3*nf]<<24;
  }

  // Index-only motion proxy. Never weld vertices or change the depth of a painting.
  const contour=horizon(whole,faces);
  if(!b)return {whole,contour,normals};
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
    if((id==='g1'||id==='g2')&&whole[off+15]===0&&whole[off+16]===114&&whole[off+17]===110&&whole[off+18]===105&&area4<.000016&&xyz[j+2]<39)continue;
    if(whole[off+19]||area4>5.76e-9||Math.max(x*x+y*y+z*z,u*u+v*v+w*w)>.012){
     alternate[n++]=faces[i];alternate[n++]=faces[i+1];alternate[n++]=faces[i+2]
    }
   }
   lod.push([from,n-from])
  }
  return {whole,contour,normals,lod,reduced:alternate.slice(0,n)}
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
  const m=w?(LOW.trees[id.slice(4)]||CAMPUS.models[id]):null;
  const data={id,nv,nf,b,w,lo:m?.lo,span:m?.span,input:await binary(id)};
  return new Promise((ok,fail)=>{queue.push({data,ok,fail});scheduleJobs()})
 }
 async function outdoor(id){
  if(scenery.has(id))return;
  const key=id.startsWith("mini")?id.slice(4):id;const m=id===key?CAMPUS.models[key]:LOW.trees[key],w=m.leaf?13:16;
  const {nv,nf,b,lo,span}=m;
  const {vertices,idx,contour}=await decoded(id,nv,nf,null,w);
  const vao=g.createVertexArray();g.bindVertexArray(vao);
  // Bench surfaces and their legs, dequantized against the three planter seats.
  if(id==='ysport'){
   for(const [a,b,n] of [[13064,13368,191],[177941,182537,191],[3490,3794,192],[65727,70323,192],[0,308,193],[15331,19969,193]]){
    for(let i=a;i<b;i++)vertices[i*20+13]=n
   }
  }
  const vert=upload(g.ARRAY_BUFFER,vertices),tri=upload(g.ELEMENT_ARRAY_BUFFER,idx);
  if(id==='ysport'){g.enableVertexAttribArray(4);g.vertexAttribPointer(4,1,g.UNSIGNED_BYTE,false,20,13)}
  [[3,g.UNSIGNED_SHORT,true,0],[3,g.BYTE,true,6],[1,g.UNSIGNED_BYTE,false,9],[3,g.UNSIGNED_BYTE,true,10],[2,g.UNSIGNED_SHORT,false,14]].forEach(([n,t,u,k],i)=>{
   const j=i===4?5:i;g.enableVertexAttribArray(j);g.vertexAttribPointer(j,n,t,u,20,k)
  });
  g.bindVertexArray(null);loaded.add(id);scenery.set(id,{vao,b,lo,span,id,vert,tri,mapIndex:contour.length?upload(g.ELEMENT_ARRAY_BUFFER,contour):null,mapCount:contour.length});invalidate()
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
  let k=keep.find(id=>!loaded.has(id)&&!todo.has(id)&&!flow.failed(id));
  if(k){
   detailBusy=true;
   outdoor(k).catch(e=>flow.issue(k,e,()=>preload([k]))).finally(()=>{detailBusy=false;invalidate()})
  }
 }
 async function yard(){
  const m=await stage('ynav',()=>get('ynav','garden/'));
  window.pathMap=m;
  await Promise.all(['ysun','yprint'].map((k,i)=>stage(k,async()=>atlas(12+i,await get(k,'garden/')))));
  if(PORTABLE){for(const id of exterior)await outdoor(id)}
  else await Promise.all(['ybeam','ygate','ywalk','yfa','yfloor','minitree155','minitree156'].map(k=>stage(k,()=>outdoor(k))))
 }
 function streaming(eye,quality){
  if(PORTABLE||loading)return;
  const [x,h,z]=eye;
  const outside=x>8.6||z>49.48||x<0;
  const inside=x<8.8&&z<45.3;
  const need=[];
  function add(k){
   if(k.startsWith('mini')&&(travel.has(k.slice(4))||scenery.has(k.slice(4))))return;
   if(!travel.has(k)&&!scenery.has(k)&&!todo.has(k)&&!flow.failed(k)&&!need.includes(k))need.push(k)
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
   queueAsset(id)
  }
 }
 const priority=new Set();
 function preload(ids){
  for(const k of ids)if(!travel.has(k)&&!scenery.has(k)&&!todo.has(k)&&!flow.failed(k))priority.add(k);
  pump();invalidate()
 }
 function pump(){
  while(priority.size&&loadingCount<3){
   const id=priority.values().next().value;priority.delete(id);
   if(!flow.failed(id)&&!todo.has(id)&&!travel.has(id)&&!scenery.has(id))queueAsset(id)
  }
 }
 function queueAsset(id){
  const plain=id.replace(/^mini/,'');
  todo.add(id);loadingCount++;
  flow.waiting(id);
  (FLOOR.meshes[plain]?mesh(id):outdoor(id)).catch(e=>{
   loaded.delete(id);
   flow.issue(id,e,()=>preload([id]))
  }).finally(()=>{
   flow.built(id);todo.delete(id);loadingCount--;pump();invalidate()
  })
 }
 async function stage(k,work){
  flow.waiting(k);
  try{return await flow.required(k,work)}finally{flow.built(k)}
 }
 function drawYard(eye,visible,quality,lightMotion){
  let tc=0;
  for(const id of exterior){
   const fullTree=quality&&window.allowLeaves&&id.startsWith('tree')&&scenery.get('detail'+id.slice(4));
   const small=scenery.get("mini"+id);
   const o=fullTree||(lightMotion&&small)||scenery.get(id)||small;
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
  }catch(e){
   bank[slot]=null;o.slot=-3;
   const file=e.asset||'light'+o.id;
   flow.issue(file,e,async()=>{
    await binary(file);o.slot=-1;invalidate()
   })
  }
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
 // Only actual printed surfaces are eligible. Frames, furniture and untagged walls
 // must never be promoted to a hit by proximity. Measure after placement corrections.
 const prints=[],printPlanes=[];
 function registerPrints(v,nv,normals){
  const start=printPlanes.length;
  for(const [key,n] of Object.entries(normals)){
   const id=Number(key),item=FLOOR.items[id-1];
   if(item?.kind!=='art'&&item?.kind!=='label')continue;
   const length=Math.hypot(...n),flat=Math.hypot(n[0],n[2]);
   if(flat<1e-9)continue;
   const nx=n[0]/length,ny=n[1]/length,nz=n[2]/length;
   const rx=n[2]/flat,rz=-n[0]/flat;
   const s={id,nx,ny,nz,rx,rz,ux:ny*rz,uy:flat/length,uz:-ny*rx,
    plane:nx*item.pos[0]+ny*item.pos[1]+nz*item.pos[2],
    left:Infinity,right:-Infinity,bottom:Infinity,top:-Infinity};
   prints[id]=s;printPlanes.push(s)
  }
  if(start===printPlanes.length)return;
  const points=new Float32Array(v.buffer,0,6*nv);
  for(let i=0;i<nv;i++){
   const s=prints[v[24*i+19]];if(!s)continue;
   const x=points[6*i],y=points[6*i+1],z=points[6*i+2];
   const u=s.rx*x+s.rz*z,t=s.ux*x+s.uy*y+s.uz*z;
   s.left=Math.min(s.left,u);s.right=Math.max(s.right,u);
   s.bottom=Math.min(s.bottom,t);s.top=Math.max(s.top,t)
  }
 }
 // The lighting LUT's first 256 rows remain reserved for the lamp rig.
 // Index static frame bounds by longitudinal metre and side of the gallery.
 let frameCount=-1;
 function uploadFrames(){
  if(frameCount===printPlanes.length)return;
  frameCount=printPlanes.length;
  const rows=new Float32Array(512*12),bins=Array.from({length:46*3},()=>[]);
  for(const s of printPlanes){
   const it=FLOOR.items[s.id-1];
   if(it.kind!=='art'||!/^[LRIP]\d/.test(it.k))continue;
   const [x,y,z]=it.pos,zone=x<1.45?0:x<6.45?1:2;
   const halfW=(s.right-s.left)/2,halfH=(s.top-s.bottom)/2;
   const span=Math.abs(s.rz)*halfW+Math.abs(s.uz)*halfH+.48;
   const record=[x,y,z,halfW,s.rx,s.rz,halfH,0,s.ux,s.uy,s.uz,0];
   for(let j=Math.max(0,Math.floor(z-span));j<=Math.min(45,z+span);j++)bins[3*j+zone].push(record)
  }
  let row=46;
  for(let i=0;i<bins.length;i++){
   rows[4*i]=256+row;
   for(const rec of bins[i]){rows.set(rec,row*12);row++}
   rows[4*i+1]=256+row
  }
  bind(15);g.texSubImage2D(T,0,0,256,3,row,g.RGBA,g.FLOAT,rows.subarray(0,12*row))
 }
 let frameView=null,sampleView=null;
 // Use the same pixel centre and projection as the depth-tested geometry pass.
 // Keep zero (occlusion) and all non-print IDs. A neighbouring byte is recoverable
 // only if the ray actually intersects that nearer printed surface.
 function printAt(id,view,x=view.w>>1,y=view.h>>1){
  if(!prints[id])return id;
  const {eye,fw,rt,up,tx,ty,w,h}=view;
  const a=((2*x+1)/w-1)*tx,b=((2*y+1)/h-1)*ty;
  const dx=fw[0]+rt[0]*a+up[0]*b,dy=fw[1]+up[1]*b,dz=fw[2]+rt[2]*a+up[2]*b;
  let nearest=80,hit=0;
  for(const s of printPlanes){
   const den=dx*s.nx+dy*s.ny+dz*s.nz;
   if(den>=-1e-7)continue;
   const d=(s.plane-eye[0]*s.nx-eye[1]*s.ny-eye[2]*s.nz)/den;
   if(d<.05||d>=nearest)continue;
   const X=eye[0]+dx*d,Z=eye[2]+dz*d,u=X*s.rx+Z*s.rz;
   if(u<s.left||u>s.right)continue;
   const t=X*s.ux+(eye[1]+dy*d)*s.uy+Z*s.uz;
   if(t<s.bottom||t>s.top)continue;
   nearest=d;hit=s.id
  }
  return Math.abs(hit-id)<=1?hit:0
 }
 function upload(target,b){const id=g.createBuffer();g.bindBuffer(target,id);g.bufferData(target,b,g.STATIC_DRAW);return id}
 async function mesh(id){
  const key=id.startsWith("mini")?id.slice(4):id;const {nv,nf,b}=key===id?FLOOR.meshes[key]:LOW.meshes[key];const compact=['g1','g2','g4','g8','g9','g13','g6','g7'].includes(key);
  const {whole,lod,reduced,contour,normals}=await decoded(id,nv,nf,compact?b:null);
  const ofs=24*nv,faces=new Uint32Array(whole.buffer,ofs,nf);
  const vao=g.createVertexArray();g.bindVertexArray(vao);
  const chairs=key==='g6'?room.furniture[id]:null;
  const source=SYS.parts[id]||(chairs?[]:null);let bounds=b;
  if(source){
   const part=new Uint16Array(nv),pf=new Float32Array(whole.buffer,0,nv*6);
   for(const [start,n,index] of source){
    if(index===57){
     for(let i=start;i<start+n;i++)pf[6*i+1]-=.067
    }else part.fill(index,start,start+n)
   }
   // Seat timber uses the unused pick byte range above the 174 catalogue entries.
   // The little paper labels keep their distinct IDs, including in the light LOD.
   if(chairs)for(const [start,n,index] of chairs){
    for(let i=start;i<start+n;i++)whole[24*i+19]=index;
    if(index===253)part.fill(242,start,start+n)
   }
   upload(g.ARRAY_BUFFER,part);g.enableVertexAttribArray(6);g.vertexAttribPointer(6,1,g.UNSIGNED_SHORT,false,2,0);
   bounds=b.map(a=>{
    const v=a.slice(),dx=id==='g9'?1.52:id==='g2'?1.18:id==='g8'?.62:.01;
    v[2]-=dx;v[5]+=dx;v[3]-=.09;v[6]+=.05;
    if(id==='g2'||id==='g8'){v[4]-=dx;v[7]+=dx}
    if(chairs)v[7]+=.64;
    return v
   })
  }
  registerPrints(whole,nv,normals);
  upload(g.ARRAY_BUFFER,whole.subarray(0,ofs));const original=upload(g.ELEMENT_ARRAY_BUFFER,faces),far=lod?upload(g.ELEMENT_ARRAY_BUFFER,reduced):null;
  [[3,g.FLOAT,false,0],[3,g.BYTE,true,12],[1,g.UNSIGNED_BYTE,false,15],[3,g.UNSIGNED_BYTE,true,16],[1,g.UNSIGNED_BYTE,false,19],[2,g.UNSIGNED_SHORT,true,20]].forEach(([n,t,u,k],i)=>{
   g.enableVertexAttribArray(i);g.vertexAttribPointer(i,n,t,u,24,k)
  });
  g.bindVertexArray(null);objects.push({vao,id,b:bounds,lod,original,far,mapIndex:contour.length?upload(g.ELEMENT_ARRAY_BUFFER,contour):null,mapCount:contour.length});travel.add(id);invalidate();
 }
 async function start(eye,progress){
  loading=true;update(eye,true);

  let count=0;
  const ids=Object.keys(FLOOR.meshes).filter(k=>k!=='g11'&&(PORTABLE||!['g7','g8'].includes(k)||!!location.hash));
  const tasks=[yard,...['ground','slips','m0','m1'].map((k,i)=>()=>stage(k,async()=>atlas([11,2,0,1][i],await binary(k)))),...ids.map(k=>()=>{
   const id=LOW.meshes[k]?'mini'+k:k;return stage(id,()=>mesh(id))
  })];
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
 let lastActor=0,lastPick=-1;
  // Fetch the previous reticle sample only once its GPU fence has signalled.
 const pbo=g.createBuffer(),pack=g.PIXEL_PACK_BUFFER,pixel=new Uint8Array(4);
 g.bindBuffer(pack,pbo);g.bufferData(pack,4,g.STREAM_READ);g.bindBuffer(pack,null);
 let fence=null;
 function reticle(w,h,pickNow,quality){
  let fresh=false,view=frameView;
  // A synchronous inspection supersedes pending motion samples, even on slow GPUs.
  if(fence&&quality&&pickNow){g.deleteSync(fence);fence=null;sampleView=null}
  if(fence){
   const status=g.clientWaitSync(fence,0,0);
   if(status!==g.TIMEOUT_EXPIRED){
    if(status!==g.WAIT_FAILED){
     g.bindBuffer(pack,pbo);g.getBufferSubData(pack,0,pixel);g.bindBuffer(pack,null);fresh=!quality;view=sampleView
    }
    g.deleteSync(fence);fence=null
   }
  }
  if(pickNow&&(quality||!fence)){
   g.readBuffer(C0+1);
   if(quality){g.readPixels(w>>1,h>>1,1,1,g.RGBA,g.UNSIGNED_BYTE,pixel);fresh=true}
   else{
    g.bindBuffer(pack,pbo);g.readPixels(w>>1,h>>1,1,1,g.RGBA,g.UNSIGNED_BYTE,0);
    sampleView=frameView;fence=g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE,0);g.bindBuffer(pack,null)
   }
   g.readBuffer(C0)
  }
  if(fresh){lastPick=printAt(pixel[2],view);lastActor=pixel[3]}
  // A late readback or a held hint must still be under the current reticle.
  if(prints[lastPick]&&(!fresh||view!==frameView)&&printAt(lastPick,frameView)!==lastPick){
   lastPick=lastActor=0;fresh=true
  }
  return fresh
 }
 function draw(camera,w,h,pickNow,quality,outW=w,outH=h,fast=0){
  resize(w,h,outW,outH);
  const {eye,yaw,pitch,tan}=camera;
  const near=update(eye,false,!quality);streaming(eye,quality);
  const c=Math.cos(yaw),s=Math.sin(yaw),l=Math.cos(pitch),u=Math.sin(pitch);
  const fw=[s*l,u,-c*l],rt=[c,0,s],up=[-s*u,l,c*u],tx=tan*w/h,ty=tan;
  frameView={eye:eye.slice(),fw,rt,up,tx,ty,w,h};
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
  // The two 8-bit targets contain numeric identifiers as well as colour.
  g.disable(g.DITHER);
  g.bindFramebuffer(F,def);
  g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);g.enable(g.DEPTH_TEST);
  g.activeTexture(g.TEXTURE9);g.bindTexture(T,gpu[9]);
  if(movie&&eye[2]<41&&eye[2]>17)uploadFilm();
  uniforms(geom,eye,fw,rt,up,tx,ty);
  g.uniform4fv(geom['rig[0]'],room.angles);
  g.uniform1f(geom.displayRatio,room.state.tv&&(movie?filmFrame:shownKey===room.state.slide)?displayRatio:0);
  g.uniform1i(geom.scrollOnScreen,!movie&&shownKey==='A00'?1:0);
  g.uniform1f(geom.fullArt,fullId||-9);
  g.uniform4fv(geom.crop,fullId?FLOOR.high[FLOOR.items[fullId-1].k].slice(1):[0,0,1,1]);
  g.uniform3f(geom.origin,0,0,0);g.uniform3f(geom.span,1,1,1);
  if(eye[2]<41.02&&eye[2]>22&&eye[0]<9.7){
   if(!rail&&!loadingRail&&!flow.failed('console9'))makeRail();
   if(rail){g.bindVertexArray(rail.vao);g.drawArrays(g.TRIANGLES,0,rail.n);count+=rail.n}
  }
  // Only use resident motion proxies. The detailed asset stays ready for the
  // first still frame, and doors, labels and projected art keep their geometry.
  const lightMotion=low&&fast===2;
  for(const o of objects){
   const small=o.id.startsWith('mini'),key=small?o.id.slice(4):o.id;
   const proxy=(fast&&key.startsWith('k')||lightMotion&&key==='g6')&&travel.has('mini'+key);
   if(small?travel.has(key)&&!proxy:proxy)continue;
   g.bindVertexArray(o.vao);
   let start=-1,end=0,which=null;
   for(let i=0;i<o.b.length;i++){
    const a=o.b[i];if(!visible(a))continue;
    let dist=Math.max(0,eye[2]-a[7],a[4]-eye[2],eye[0]-a[5],a[2]-eye[0]);
    const reduce=!!o.far&&fast>0&&!(o.id==='g1'&&dist<5)&&(dist>(fast===2?1.75:9.5)||fast===2&&o.id==='g9'&&dist>.6);
    const range=reduce?o.lod[i]:a;const src=reduce?o.far:o.original;
    if(!range[1])continue;
    if(start>=0&&(end!==range[0]||src!==which)){g.drawElements(g.TRIANGLES,end-start,g.UNSIGNED_INT,start*4);start=-1}
    if(src!==which){g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,src);which=src}
    if(start<0)start=range[0];end=range[0]+range[1];count+=range[1];
   }
   if(start>=0)g.drawElements(g.TRIANGLES,end-start,g.UNSIGNED_INT,start*4)
  }
  count+=drawYard(eye,visible,quality,lightMotion);
  g.bindVertexArray(null);g.disable(g.DEPTH_TEST);
  glassPass(eye,fw,rt,up,tx,ty,true);
  const fresh=reticle(w,h,pickNow,quality);
  g.enable(g.DITHER);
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
  if((soft||low)&&fast===2){
   g.bindFramebuffer(g.READ_FRAMEBUFFER,post);
   g.blitFramebuffer(0,0,w,h,0,0,outW,outH,g.COLOR_BUFFER_BIT,g.LINEAR);
   g.bindFramebuffer(g.READ_FRAMEBUFFER,null);
  }else{
   g.useProgram(aa.id);g.uniform2f(aa.px,1/w,1/h);g.drawArrays(g.TRIANGLES,0,3);
  }
  cv.dataset.faces=count/3;
  return {near,fresh,actor:lastActor,id:lastPick,faces:count/3,probes:probes.length}
 }
 function at(u,v,includeItem=false){
  const b=new Uint8Array(4);
  g.bindFramebuffer(g.READ_FRAMEBUFFER,def);g.readBuffer(C0+1);
  const x=Math.min(width-1,Math.max(0,Math.floor(width*u))),y=Math.min(height-1,Math.max(0,Math.floor(height*(1-v))));
  g.readPixels(x,y,1,1,g.RGBA,g.UNSIGNED_BYTE,b);
  g.readBuffer(C0);g.bindFramebuffer(g.READ_FRAMEBUFFER,null);
  return includeItem?{id:printAt(b[2],frameView,x,y),actor:b[3]}:b[3]
 }
  // A second, cutaway camera uses the live mesh buffers. Read back asynchronously so walking never waits on the map.
 const floorV=geoV.slice(0,geoV.indexOf('void main()'))+`
 uniform highp int overview;
 out vec3 position;
 void main(){
  vec3 P=origin+xyz*span,n=norm;movePart(P,n);
  position=P;N=n;C=rgb;U=tex;info=vec3(material,pick,part);
  vec3 delta=P-eye;
  if(overview==1){
   gl_Position=vec4(-delta.z/28.5,(delta.x-.27*P.y)/20.7,-.064*(P.y+.27*delta.x),1.);
  }else{
   float f=dot(fw,delta),s=dot(rt,delta);
   float z=eye.y+.48*f-.877*P.y;
   gl_Position=vec4(s/.717,-(.877*f+.48*P.y)/.717+.105*z,.89*z-1.32,z);
  }
 }`;
 const floorF=`#version 300 es
 precision highp float;
 in vec3 position,N,C;in vec2 U;flat in vec3 info;
 uniform sampler2D art,wood,paving,skyLight,campusPrint;
 ${bayFloorGL}
 uniform highp int tree,overview;
 out vec4 result;
 void main(){
  vec3 P=position;bool inside=P.x<8.75&&P.x>-.45&&P.z<49.73;
  if(tree==0&&P.y>(inside?2.38:2.89))discard;
  if(tree==1&&P.y>7.9)discard;
  vec3 n=normalize(N);
  vec3 color=C;int m=int(info.x+.5);
  if(m==1)color=texture(art,U).rgb;
  if(m==2)color*=texture(wood,U).rgb;
  if(m==3)color=vec3(.81,.74,.6);
  if(m==4)color*=1.28;
  if(m==11)color=vec3(.5,.68,.74);
  if(inside&&P.y<.019&&P.y>-.06&&m!=4){
   vec2 q=abs(fract((P.xz-vec2(.556,.288))/.601)-.5);
   float grout=smoothstep(.456,.495,max(q.x,q.y));
   color=bayPaving(P.xz,texture(paving,P.xz/vec2(9.,50.)).rgb)*vec3(.94,1.015,1.025)*(1.-.09*grout);
  }
  float diffuse=.55+max(dot(n,normalize(vec3(-.48,.84,-.38))),0.)*.42+.085*abs(n.y);
  if(tree==1){color=mix(color,vec3(.31,.515,.225),.29);diffuse=.66+.17*abs(n.y)+.027*P.y;}
  if(!inside&&tree==0){
   float direct=texture(skyLight,(P.xz+vec2(16.,6.))/vec2(54.,72.)).r;
   float plane=1.-smoothstep(.11,1.55,P.y);
   diffuse*=mix(1.,.49+.61*direct,plane);
   if(m==7){
    color=mix(color,texture(campusPrint,vec2(.003,.254)+fract(P.xz/3.2)*vec2(.492,.491)).rgb,.48);
   }
   if(m==7||m==8||m==9||m==16){
    vec2 t=P.xz/(m==7?.403:m==8?.392:.602);
    vec2 e=abs(fract(t+.5)-.5);
    color*=.875+.15*smoothstep(.01,.07,min(e.x,e.y))+.045*fract(sin(dot(floor(t),vec2(58.15,115.7)))*3478.);
   }
  }
  color=pow(max(color*diffuse,vec3(0.)),vec3(.87));
  color=mix(color,vec3(.05,.16,.21),overview==1?.12:.08);
  result=vec4(color,1.);
 }`;
 let chart=null,mapFence=null;
 const sheets=new Map();
 // The navigation preview is optional, even on drivers that can draw the gallery.
 function cartography(wide,eye,angle,accept){
  if(cv.dataset.flatPlan)return false;
  try{return requestPlan(wide,eye,angle,accept)}
  catch(err){
   g.bindFramebuffer(F,null);g.bindBuffer(pack,null);g.bindVertexArray(null);g.viewport(0,0,width,height);g.disable(g.DEPTH_TEST);
   cv.dataset.flatPlan='1';console.warn('实景地图不可用，已启用平面图',String(err).slice(0,96));
   return false
  }
 }
 function requestPlan(wide,eye,angle,accept){
  if(mapFence||!travel.size||g.isContextLost())return false;
  if(!chart){
   chart=program(floorV,floorF,{art:0,wood:1,paving:11,skyLight:12,campusPrint:13});
   for(const k of ['tree','overview'])chart[k]=g.getUniformLocation(chart.id,k)
  }
  const w=wide?(low?912:1368):low?192:336,h=wide?(low?662:994):w;
  if(!sheets.has(w)){
   const fb=g.createFramebuffer();g.bindFramebuffer(F,fb);
   for(const [type,slot] of [[g.RGBA8,C0],[g.DEPTH_COMPONENT24,g.DEPTH_ATTACHMENT]]){
    const a=g.createRenderbuffer();g.bindRenderbuffer(g.RENDERBUFFER,a);
    g.renderbufferStorage(g.RENDERBUFFER,type,w,h);
    g.framebufferRenderbuffer(F,slot,g.RENDERBUFFER,a)
   }
   if(g.checkFramebufferStatus(F)!==g.FRAMEBUFFER_COMPLETE){g.deleteFramebuffer(fb);throw Error('地图缓冲区不可用')}
   const p=g.createBuffer();g.bindBuffer(pack,p);g.bufferData(pack,w*h*4,g.STREAM_READ);
   const pic=new ImageData(w,h);
   sheets.set(w,{fb,p,pic,bytes:new Uint8Array(pic.data.buffer)})
  }
  const {fb,p,pic,bytes}=sheets.get(w);
  g.bindFramebuffer(F,fb);g.viewport(0,0,w,h);g.enable(g.DEPTH_TEST);
  g.clearColor(.065,.105,.123,1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
  const sy=Math.sin(angle),cx=Math.cos(angle);
  const outside=eye[0]>8.55||eye[2]>49.6;
  const radius=outside?19:11;
  const center=wide?[14.65,0,26.2]:[eye[0],outside?9.9:7.72,eye[2]];
  uniforms(chart,center,[sy,0,-cx],[cx,0,sy],[0,1,0],1,1);
  g.uniform4fv(chart['rig[0]'],room.angles);passBay(chart);
  g.uniform1i(chart.overview,wide?1:0);
  g.uniform1i(chart.tree,0);
  const drawPart=(o,yard)=>{
   if(!o.mapCount)return;
   if(!wide&&!o.b.some(r=>r[2]<eye[0]+radius&&r[5]>eye[0]-radius&&r[4]<eye[2]+radius&&r[7]>eye[2]-radius))return;
   if(yard){
    g.uniform1i(chart.tree,o.id.startsWith('minitree')?1:0);
    g.uniform3fv(chart.origin,o.lo);g.uniform3fv(chart.span,o.span)
   }
   g.bindVertexArray(o.vao);g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,o.mapIndex);
   g.drawElements(g.TRIANGLES,o.mapCount,g.UNSIGNED_INT,0);
   g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,yard?o.tri:o.original);
  };
  g.uniform3f(chart.origin,0,0,0);g.uniform3f(chart.span,1,1,1);
  for(const o of objects){
   if(o.id.startsWith('mini')&&travel.has(o.id.slice(4))&&!o.id.startsWith('minik'))continue;
   if(o.id.startsWith('k')&&travel.has('mini'+o.id))continue;
   drawPart(o,false)
  }
  for(const o of scenery.values())drawPart(o,true);
  g.bindVertexArray(null);g.disable(g.DEPTH_TEST);
  g.bindBuffer(pack,p);g.readBuffer(C0);g.readPixels(0,0,w,h,g.RGBA,g.UNSIGNED_BYTE,0);
  mapFence=g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE,0);if(!mapFence)throw Error('地图同步不可用');
  g.bindBuffer(pack,null);g.bindFramebuffer(F,null);g.viewport(0,0,width,height);
  g.flush();
  const poll=()=>{
   if(!mapFence||g.isContextLost())return;
   const check=g.clientWaitSync(mapFence,0,0);
   if(check===g.TIMEOUT_EXPIRED){requestAnimationFrame(poll);return}
   g.deleteSync(mapFence);mapFence=null;
   if(check===g.WAIT_FAILED){cv.dataset.flatPlan='1';accept(null);return}
   g.bindBuffer(pack,p);g.getBufferSubData(pack,0,bytes);g.bindBuffer(pack,null);accept(pic);
  };
  requestAnimationFrame(poll);return true
 }
 return {draw,at,start,display,film,preload,priority,todo,soft,low,gl:g,travel,scenery,work,centers,cartography,proof,previewOnly}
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

// Arched glass passages B03 and B04. Bridge only the actual door recesses
// between the indoor floor and the first valid cells of the courtyard grid.
const sideNames=['书案区','中厅'],sideZ=[15.512,19.55];
const sideAt=z=>Math.abs(z-sideZ[0])<.774?0:Math.abs(z-sideZ[1])<.774?1:-1;
const sideGap=(x,z)=>x>8.35&&x<9.41&&sideAt(z)>=0;
const leafAngle=i=>room.angles[(51+i)*4+3];
function leafDistance(i,x,z,a=leafAngle(i)){
 const [u,v]=room.hinges[i],sign=i%2?-1:1;
 const dx=Math.sin(a)*sign,dz=Math.cos(a)*sign,t=lim((x-u)*dx+(z-v)*dz,0,.99);
 return Math.hypot(x-u-dx*t,z-v-dz*t)
}
function clearLeaves(x,z){
 if(x<8.35||x>9.96||z<14.1||z>20.88)return true;
 for(let i=0;i<4;i++)if(leafDistance(i,x,z)<.232)return false;
 return true
}
function thresholdBusy(i){
 const [x,,z]=visitor?.eye||camera.eye;
 return x>8.31&&x<9.73&&Math.abs(z-sideZ[i])<1.14
}
function changeSide(i){
 if(S.side[i]&&thresholdBusy(i)){toast('请先走出门口，再关闭侧门');return}
 if(i===1&&seated?.i===52){toast('请先起身，让扶手椅移开');return}
 S.side[i]=!S.side[i];
 toast(sideNames[i]+'侧门'+(S.side[i]?(i?'开启 · 茶几右侧通行':'开启 · 通往庭院'):'关闭'));
 dirty=force=true
}
function sideTick(dt){
 const [x,,z]=visitor?.eye||camera.eye;
 let changed=false;
 for(let i=0;i<2;i++){
  // Stop before contact, including if a visitor enters a closing doorway.
  const current=leafAngle(i*2);
  if(!S.side[i]&&current>.01&&thresholdBusy(i))S.side[i]=true;
  const target=S.side[i]?1.553:0,next=Math.fround(current+lim(target-current,-dt*1.92,dt*2.32));
  if(current===next)continue;
  const blocked=[i*2,i*2+1].some(j=>{
   const n=leafDistance(j,x,z,j%2?-next:next);
   return n<.235&&n<leafDistance(j,x,z)
  });
  if(blocked)continue;
  room.angles[(51+i*2)*4+3]=next;room.angles[(52+i*2)*4+3]=-next;changed=true
 }
 // B2 sits in the way of the second opening. Slide it along the wall only
 // while nobody is using the chair or standing in its path.
 const old=room.angles[223],dest=S.side[1]?.62:0;
 const shift=Math.fround(old+lim(dest-old,-dt*.95,dt*1.1));
 const d=v=>Math.hypot(x-7.863,z-20.02-v);
 if(old!==shift&&seated?.i!==52&&!chairTop(52,x,z)&&(d(shift)>.41||d(shift)>d(old))){
  room.angles[223]=shift;plan.chairs[52][1]=20.02+shift;
  for(const part of chairEdges[52]){part.z=part.restZ+shift;part.b=part.z+part.dz}
  changed=true
 }
 if(changed)dirty=force=true
}
function across(x,z,dx,dz,feet){
 const ok=(u,v)=>{
  if(!clearLeaves(u,v))return null;
  if(u<=8.36)return push(u,v,feet);
  if(!sideGap(u,v)&&!(u>=9.33&&exteriorHeight(u,v)))return null;
  if(u<8.54){
   const [a,b]=push(u,v,feet,true);
   if(Math.hypot(a-u,b-v)>.0001)return null
  }
  return [u,v]
 };
 return ok(x+dx,z+dz)||(dx&&ok(x+dx,z))||(dz&&ok(x,z+dz))||[x,z]
}
function access(x,z){
 if(!clearLeaves(x,z))return false;
 if(sideGap(x,z)&&x>8.36){
  if(x<8.54){const [a,b]=push(x,z,0,true);if(Math.hypot(a-x,b-z)>.0001)return false}
  return true
 }
 if(gardenMode(x,z)){
  if(z<47.15&&x>8.4&&x<9.1)return false;
  return !!exteriorHeight(x,z)
 }
 return validRoom(x,z)
}
// The existing exterior grid already contains the rounded collision border of the table.
const pingTable=(x,z)=>x>12.22&&x<14.29&&z>23.55&&z<26.85&&!exteriorHeight(x,z);
function altitude(x,z){
 if(pingTable(x,z))return -.196;
 if(sideGap(x,z))return lim((x-8.68)/.66,0,1)*((exteriorHeight(9.41,z)||182)-182)/450;
 if(!gardenMode(x,z))return 0;
 const val=exteriorHeight(x,z);return val?(val-182)/450:0
}
function step(x,z,dx,dz,feet=0){
 const a=x+dx,b=z+dz;
 if((x>8.27||a>8.27)&&x<10.04&&z>14.08&&z<20.99)return across(x,z,dx,dz,feet);
 if(!gardenMode(x,z)&&!gardenMode(a,b)){
  const moved=push(a,b,feet);
  return moved
 }
 const ok=(u,v)=>access(u,v)||feet>=.754&&pingTable(u,v);
 if(ok(a,b))return [a,b];
 if(ok(a,z))return [a,z];
 if(ok(x,b))return [x,b];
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
let keys=new Set(),stick=[0,0],drag=null,touch=false,scale=1,zone=-1,mode='',cur=null,cat='art',query='',fromGallery=false,toastTimer,lastHover=-1,localId='entry',lock=false;
// Keep a single logical viewport for rendering, hit tests, joystick and photo gestures.
// Manual turns also work in a browser tab that cannot request a system orientation lock.
const layout16=$('#layout16'),baseStyle16=layout16.textContent;
let quarter=0,viewW=window.innerWidth,viewH=window.innerHeight,physicalTall=viewH>viewW;
const sideways16=()=>quarter%2===1;
function syncViewport16(){
 const w=window.innerWidth,h=window.innerHeight;
 // Drop the software turn once the device itself has changed orientation.
 if(physicalTall!==(h>w)&&quarter)setAngle16(0);
 physicalTall=h>w;
 viewW=sideways16()?h:w;viewH=sideways16()?w:h;
 const style=document.body.style;
 style.width=quarter?viewW+'px':'';
 style.height=quarter?viewH+'px':'';
 style.transform=quarter?'translate('+(quarter===1||quarter===2?w:0)+'px,'+(quarter>=2?h:0)+'px) rotate(var(--angle16))':'';
}
function setAngle16(q){
 quarter=(q+4)%4;
 const host=document.body,edges=['top','right','bottom','left'];
 if(quarter)host.dataset.turn=quarter;else delete host.dataset.turn;
 host.style.setProperty('--angle16',quarter*90+'deg');
 // Reuse the original responsive rules, including safe areas for notched screens.
 // Recompute only when the angle changes, never on an animation frame.
 let css=baseStyle16;
 if(sideways16()){
  const swap={width:'height',height:'width',landscape:'portrait',portrait:'landscape'};
  css=css.replace(/@media[^{]+/g,s=>s.replace(/\b(width|height|landscape|portrait)\b/g,k=>swap[k]))
         .replace(/(\d)([sld]?v)(w|h)\b/g,(_,n,v,d)=>n+v+(d==='w'?'h':'w'));
 }
 layout16.textContent=quarter?css.replace(/safe-area-inset-(top|right|bottom|left)/g,(_,edge)=>
   'safe-area-inset-'+edges[(edges.indexOf(edge)+quarter)%4]):css;
}
window.addEventListener('resize',syncViewport16,true);
function pointX16(e){return quarter===1?e.clientY:quarter===2?viewW-e.clientX:quarter===3?viewW-e.clientY:e.clientX}
function pointY16(e){return quarter===1?viewH-e.clientX:quarter===2?viewH-e.clientY:quarter===3?e.clientX:e.clientY}
function rect16(el){
 const r=el.getBoundingClientRect();
 if(!quarter)return r;
 const center={clientX:r.left+r.width/2,clientY:r.top+r.height/2};
 const width=sideways16()?r.height:r.width,height=sideways16()?r.width:r.height;
 const x=pointX16(center)-width/2,y=pointY16(center)-height/2;
 return {x,y,left:x,top:y,width,height}
}
function lookDelta16(dx,dy){
 if(quarter===1)rotate(dy,-dx);
 else if(quarter===2)rotate(-dx,-dy);
 else if(quarter===3)rotate(-dy,dx);
 else rotate(dx,dy)
}
const touchable=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
const thumbUI=matchMedia('(pointer:coarse)'),mobileLayout=()=>thumbUI.matches||viewW<=740;
let framing=null;
let visited=new Set(),collected=new Set();
try{const old=JSON.parse(localStorage.getItem('hmz.walk.1'));if(old){visited=new Set(old.z);collected=new Set(old.i)}}catch{}
function store(){try{localStorage.setItem('hmz.walk.1',JSON.stringify({z:[...visited],i:[...collected]}))}catch{}}
function toast(s,duration=2300){const x=$('#toast');x.hidden=false;x.textContent=s;clearTimeout(toastTimer);toastTimer=setTimeout(()=>x.hidden=true,duration)}
function invalidate(){dirty=true;if(mode==='map'){sectorStatus();drawNetwork(flow.network())}}
const edges=[],solid=[];
// The lens positions follow the three fixtures in the model. Their fields of view are simulated.
const feeds=[
 {name:'序厅 · 入口',lens:[7.08,2.82,44.56],eye:[6.84,2.79,44.38],yaw:-1.18,pitch:-.39},
 {name:'报告席 · 长墙',lens:[.544,2.7,40.51],eye:[.717,2.65,40.33],yaw:.435,pitch:-.31},
 {name:'尽端 · 书案',lens:[7.09,2.64,2.14],eye:[6.84,2.59,2.38],yaw:-2.45,pitch:-.31}
];
let watching=-1,visitor=null,scope=false,beforeScope=1,pace=1,rush=1.9,picked3D=true,customView=null,previousTap=-1e4,boost='',padBoost=false,joystickUp=-1e4;
let lookGain=1,moveSize=1,floatingPad=true,spreadKeys=false,keyLabels=false,hudOpacity=.90;
const readSetting=()=>{
 try{
  const v=JSON.parse(localStorage.getItem('hmz.tools.1')||'{}');
  if(Number.isFinite(v.hudOpacity))hudOpacity=lim(v.hudOpacity,.4,1);
  spreadKeys=v.spreadKeys===true;keyLabels=v.keyLabels===true;
  if(Number.isFinite(v.lookGain))lookGain=lim(v.lookGain,.4,2.1);
  if(Number.isFinite(v.moveSize))moveSize=lim(v.moveSize,.82,1.25);
  if(typeof v.floatingPad==='boolean')floatingPad=v.floatingPad;
  if(Number.isFinite(v.pace))pace=lim(v.pace,.45,2);
  if(Number.isFinite(v.rush))rush=lim(v.rush,1.25,2.5);
  picked3D=v.radar!==false;
  if([0,1,2].includes(v.quality)){quality=v.quality;window.allowLeaves=!PORTABLE&&quality===2}
  if(typeof v.still==='boolean')still=v.still;
  if(v.cam?.length===5&&v.cam.every(Number.isFinite)&&v.cam[0]>=-6&&v.cam[0]<34&&v.cam[2]>=-2&&v.cam[2]<56&&v.cam[1]>-.1&&v.cam[1]<4)customView=v.cam
 }catch{}
};
readSetting();
function saveTools(){try{localStorage.setItem('hmz.tools.1',JSON.stringify({quality,still,pace,rush,lookGain,moveSize,floatingPad,spreadKeys,keyLabels,hudOpacity,radar:picked3D,cam:customView}))}catch{}}
function applyHandSettings(){
 sizePad();saveTools();
 for(const el of document.querySelectorAll('.handSet [data-act^="hand."]')){
  const chosen=el.dataset.act==='hand.'+(+spreadKeys);
  el.setAttribute('aria-pressed',String(chosen))
 }
 const labels=$('.handSet [data-act=captions]');
 if(labels)labels.setAttribute('aria-pressed',String(keyLabels));
 const opacity=$('#hudOpacity');
 if(opacity)opacity.nextElementSibling.textContent=Math.round(100*hudOpacity)+'%'
}
// Exploration contains things the visitor can actually use here. Preferences have their own entry.
function gearMenu(){
 const tools='<section><small>01　/　随身</small><h2>探索工具</h2><div class="fieldKit">'+
  button('lens',icon('binoculars18')+'<span>'+(scope?'收起望远镜':'望远镜')+'</span><small>'+(mobileLayout()?'双指变焦':'按 O 切换')+'</small>')+
  button('light',icon('bulb')+'<span>随身灯</span><small>'+(S.torch?'已开启 · 点按关闭':mobileLayout()?'点亮前方':'按 B 点亮')+'</small>',S.torch?'lit':'')+
 '</div><h3>便携相机</h3><div class="portableCam">'+
  button('plant',icon('pin')+(customView?'更新机位':'放在当前位置'))+
  (customView?button('feed.3',icon('view')+'查看机位'):'')+
  '</div><p id="camNote18" role="status">'+(customView?'已保存一个机位，随时可以切回查看。':'选好角度后放下相机，走到别处也能回看这个视角。')+'</p></section>';
 const machines=feeds.map((a,i)=>button('feed.'+i,icon('cam')+'<span><small>CAM　'+two(i+1)+'</small>'+a.name+'</span>'+icon('arrow'),'feedCard')).join('');
 const cameras='<section><small>02　/　机位</small><h2>模拟监控</h2><div class="feeds">'+machines+'</div><p>从馆内的三个机位观察展厅。拖动环视，点「返回原地」继续漫游。</p></section>';
 const shortcuts='<div class="kitLinks">'+button('exit',icon(beyondDoor()?'enter9':'out')+(beyondDoor()?'入馆':'出馆'))+button('quality',icon('view')+'前往庭院')+button('intro',icon('play9')+'展厅放映')+'</div>';
 open('gear','探索','<div class="kit explorer18">'+tools+cameras+shortcuts+'</div>')
}
function chooseQuality18(n){
 quality=n;window.allowLeaves=!PORTABLE&&n===2;force=dirty=true;
 syncPrefs18();saveTools()
}
function syncPrefs18(){
 for(const el of body.querySelectorAll('[data-act^="qualitySet."]')){
  el.setAttribute('aria-pressed',String(+el.dataset.act.split('.')[1]===quality))
 }
 const hint=$('#qualityHint18');
 if(hint)hint.textContent=['根据设备性能自动调整，适合日常看展。','降低渲染分辨率，优先保证移动流畅。','提高渲染分辨率，载入更多细节。移动网络下会增加流量。'][quality];
 $('#sway18')?.setAttribute('aria-pressed',String(!still))
}
function settingsMenu(){
 const slider=(id,label,value,lo,hi,step)=>'<label class="kitRange"><span>'+label+'</span><input type="range" aria-label="'+label+'" id="'+id+'" value="'+value+'" min="'+lo+'" max="'+hi+'" step="'+step+'"><output></output></label>';
 const diagram=spread=>'<svg class="diagram" viewBox="0 0 80 42" aria-hidden="true"><rect x="2" y="2" width="76" height="38" rx="7"/><path d="M35 21h10m-5-5v10" opacity=".55"/><circle cx="15" cy="27" r="7"/><g fill="currentColor" stroke="none"><circle cx="65" cy="30" r="4"/>'+(spread?'<circle cx="22" cy="11" r="4"/><circle cx="66" cy="11" r="4.5"/>':'<circle cx="54" cy="29" r="4"/><circle cx="67" cy="18" r="4.5"/>')+'</g></svg>';
 const hands=mobileLayout()?'<div class="handSet"><header><strong>触屏按键</strong>'+button('defaultHand','还原布局')+'</header><div class="layouts">'+[0,1].map(n=>'<button data-act="hand.'+n+'" aria-pressed="'+(!!n===spreadKeys)+'">'+diagram(n)+'<b>'+(n?'多指分区':'双拇指')+'</b></button>').join('')+'</div><button class="keyNames" data-act="captions" aria-pressed="'+keyLabels+'">显示动作名称<i></i></button>'+slider('hudOpacity','不透明度',hudOpacity,.4,1,.05)+'</div>':'';
 const touch=mobileLayout()?slider('moveSize','摇杆大小',moveSize,.82,1.25,.01)+
  '<div class="modes">'+button('padMode.1','浮动摇杆',floatingPad?'lit':'')+button('padMode.0','固定摇杆',!floatingPad?'lit':'')+'</div>':'';
 const qualityBar='<div class="modes picture18" role="group" aria-label="画质">'+['自动','流畅','精细'].map((name,i)=>button('qualitySet.'+i,name)).join('')+'</div>';
 const view='<section><h2>画质与视角</h2>'+qualityBar+'<p id="qualityHint18" aria-live="polite"></p>'+
  slider('lookGain','转向灵敏度',lookGain,.4,2.1,.05)+
  '<button class="keyNames" id="sway18" data-act="steady">行走起伏<i></i></button>'+
  hands+'</section>';
 const motion='<section><h2>'+(mobileLayout()?'移动与摇杆':'移动手感')+'</h2>'+
  slider('pace','行走速度',pace,.45,2,.05)+slider('rush','加速倍率',rush,1.25,2.5,.05)+
 '<div class="modes">'+[['慢行',.55],['漫游',1],['快走',1.55]].map(([v,m])=>button('paceSet.'+Math.round(m*100),v,Math.abs(pace-m)<.022?'lit':'')).join('')+'</div>'+
  touch+'<p>'+(mobileLayout()?'左手移动，右手转向。摇杆推到外圈可冲刺，点奔跑图标可自动前进。':'按住 Shift 加速。也可以连按两次 W 或 ↑，第二次按住不放。')+'</p>'+
  button('paceSet.0',icon('system16')+'还原移动与灵敏度','resetMotion18')+'</section>';
 const extra='<div class="kitLinks">'+button('help',icon('help')+'操作说明')+button('advanced.analysis',icon('cube')+'渲染分析')+button('advanced.cache',icon('disks')+'缓存管理')+'</div>';
 open('settings','设置','<div class="kit prefs18">'+displayBar17()+view+motion+extra+'</div>');
 syncDisplay17();syncPrefs18();
 const update=()=>{
  lookGain=+$('#lookGain').value;
  $('#lookGain').nextElementSibling.textContent=Math.round(lookGain*100)+'%';
  if(hands){
   hudOpacity=+$('#hudOpacity').value;
   $('#hudOpacity').nextElementSibling.textContent=Math.round(100*hudOpacity)+'%';
   moveSize=+$('#moveSize').value;
   $('#moveSize').nextElementSibling.textContent=Math.round(moveSize*100)+'%';
   sizePad()
  }
  pace=+$('#pace').value;rush=+$('#rush').value;
  $('#pace').nextElementSibling.textContent=(1.84*pace).toFixed(2)+' m/s';
  $('#rush').nextElementSibling.textContent=rush.toFixed(2)+' ×';
  for(const el of body.querySelectorAll('[data-act^="paceSet."]')){
   const selected=Math.abs(pace-(+el.dataset.act.split('.')[1])*.01)<.023;
   el.classList.toggle('lit',selected);el.setAttribute('aria-pressed',String(selected))
  }
 };
 for(const input of body.querySelectorAll('.kitRange input'))input.oninput=()=>{update();saveTools()};update()
}
function switchMini(yes){
 if(yes&&cv.dataset.flatPlan){yes=false;toast('此设备暂用平面地图')}
 picked3D=yes;saveTools();miniAim='';force=dirty=true;
 if(mode==='map'){
  document.querySelectorAll('[data-act^="radar."]').forEach(b=>b.classList.toggle('lit',+b.dataset.act.split('.')[1]===+yes))
 }
 else toast(yes?'小地图 · 实景透视':'小地图 · 平面',1200)
}
function scopeToggle(){
 if(watching>=0)return;
 if(scope){zoom=beforeScope;scope=false}else{beforeScope=zoom;zoom=3;scope=true}
 document.body.classList.toggle('scoped',scope);
 updateOptics();dirty=true
}
function updateOptics(){
 const page=$('#observer');
 page.hidden=watching<0&&!scope;if(page.hidden){page.replaceChildren();return}
 const name=watching<0?'望远镜':watching===3?'便携相机':feeds[watching].name;
 const labels=watching<0?'OPTICS':'CAM '+two(watching+1)+' · 模拟';
 page.innerHTML='<div class="glassTicks"></div><div class="camTitle"><i></i><small>'+labels+'</small><span>'+name+'</span><b id="magRead">'+zoom.toFixed(1)+'×</b></div><div class="camKeys">'+(watching>=0?button('prevFeed','上一台')+button('nextFeed','下一台'):'')+button('optical.0','−')+button('optical.1','＋')+button('leaveFeed',icon('x')+(watching<0?'收起':'返回原地'))+'</div>'
}
function lookThrough(i){
 if(i===3&&!customView)return;
 if(rolling)stopFilm();
 const hadLock=document.pointerLockElement===cv;
 if(mode)resume();if(!desk.hidden)showDesk(false);if(scope)scopeToggle();
 if(document.pointerLockElement)document.exitPointerLock();
 stop();setTarget(null);
 if(watching<0)visitor={eye:camera.eye.slice(),h:viewHeight,yaw:camera.yaw,pitch:camera.pitch,zoom,tan:camera.tan,zone,hadLock};
 watching=i;
 const ref=i===3?{eye:customView.slice(0,3),yaw:customView[3],pitch:customView[4]}:feeds[i];
 camera.eye=[...ref.eye];camera.yaw=ref.yaw;camera.pitch=ref.pitch;zoom=1;
 camera.tan=viewW<viewH?.82:.615;
 lift=supportAt(visitor.eye[0],visitor.eye[2]);grounded=true;vertical=queued=landed=0;dirty=force=true;lastMove=-1e4;zone=-1;
 document.body.classList.remove('quiet');document.body.classList.add('watching');updateOptics()
}
function leaveFeed(restore=false){
 if(scope){scopeToggle();return}
 if(!visitor)return;
 stop();watching=-1;document.body.classList.remove('watching');
 const v=visitor;visitor=null;camera.eye=v.eye;camera.yaw=v.yaw;camera.pitch=v.pitch;camera.tan=v.tan;zoom=v.zoom;viewHeight=v.h;
 camBase=altitude(camera.eye[0],camera.eye[2])+viewHeight;camera.eye[1]=camBase+lift;
 setTarget(null);zone=-1;dirty=force=true;updateOptics();
 cv.focus({preventScroll:true});if(restore&&v.hadLock)lockMouse()
}
function feedTarget(){
 if(watching>=0)return -1;
 const ca=Math.cos(camera.yaw),sa=Math.sin(camera.yaw),cp=Math.cos(camera.pitch),sp=Math.sin(camera.pitch);
 return feeds.findIndex(f=>{
  const [x,y,z]=f.lens.map((v,i)=>v-camera.eye[i]),d=Math.hypot(x,y,z);
  if(d>5.8||d<.15)return false;
  return (sa*x-ca*z)*cp+y*sp>d*Math.cos(Math.min(.16,.139/d+.019/zoom))
 })
}
function rushTap(code,now){
 if(now-previousTap<312&&now-previousTap>24){boost=code;previousTap=-1e4}else previousTap=now
}
function aboutWalk(v,run){
 const s=$('#walkStatus');
 const out=v<.12?'':(run&&viewHeight>=1?'加速　':'')+v.toFixed(1)+' m/s';
 if(s.textContent!==out)s.textContent=out;
 document.body.classList.toggle('rushing',!!run&&v>.24&&viewHeight>=1)
}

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
const advanced18=()=>tab==='analysis'||tab==='cache';
let lastDeviceTab18='light';
function showDesk(on=true,advanced=''){
 confirmClear=false;
 if(on){
  if(!advanced18())lastDeviceTab18=tab;
  tab=advanced||lastDeviceTab18;
  stop();if(document.pointerLockElement)document.exitPointerLock();document.body.classList.remove('quiet');paintDesk();
 }else if(!mode&&ready)cv.focus({preventScroll:true});
 desk.hidden=!on;document.body.classList.toggle('controls',on);
 desk.setAttribute('aria-label',advanced18()?'高级设置':'场景控制');
 $('[data-act=desk]').setAttribute('aria-expanded',String(on&&!advanced18()));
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
  const pic=new Image();pic.src=url;
  try{await pic.decode();if(img.isConnected){pic.alt='';pic.dataset.art=k;delete img.parentElement.dataset.retry;img.replaceWith(pic)}}finally{release()}
 }catch(e){
  flow.issue(k,e,()=>img.isConnected?localPicture(img,k):binary(k));
  if(img.isConnected)img.parentElement.dataset.retry='预览未载入 · 点击查看'
 }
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
   '<section class="device"><b>庭院侧门</b>'+sideNames.map((name,i)=>row(name,act('toSide.'+i,icon('scope')+'定位')+act('side.'+i,S.side[i]?'关门':'开门',S.side[i]))).join('')+'<p>开门后可直达庭院。中厅请沿茶几右侧通行。</p></section>'+
   device(1,row(select('win','选择窗扇',options(win.map((_,i)=>i),sashIdx,i=>'窗扇 '+win[i])),act('allwindows.1','全开')+act('allwindows.0','全关'))+range('sash','开度',S.sash[sashIdx],0,68,1,'°'))+
   device(2,'<div class="segments">'+['左扇','右扇'].map((name,i)=>act('cab.'+i,name+(S.cab[i]?'已开':'已关'),S.cab[i])).join('')+act('cab.2',S.cab.every(Boolean)?'全部关':'全部开')+'</div>')+
   device(3,row(select('fan','选择空调',options(S.ac.map((_,i)=>i),fanIdx,i=>'空调 '+two(i+1))),act('allfans','同步六台'))+'<div class="segments">'+['收起','定向','扫风'].map((v,i)=>act('fan.'+i,v,S.ac[fanIdx]===i)).join('')+'</div>')+
   device(4,row(flip('tv',S.tv,'展厅屏幕开关'),select('slide','屏幕画作',options(shows.map(a=>a.id),S.slide,i=>art(i).title)))+'<div class="segments">'+act('slide.-1','上一幅')+act('autoplay',slideAuto?'停止轮播':'轮播',slideAuto)+act('slide.1','下一幅')+'</div>')+
   '<div class="segments">'+act('movie',rolling?(reel.paused?'继续影片':'暂停影片'):'放映《黄苗子简介》')+act('unit','面板特写')+'</div><p>一体机按键为模拟功能。可播放带字幕影片，也可从图录投放画作。仅播放时读取影片。</p>';
 }else if(tab==='cache'){
  section=split('场景缓存','<small>AES-GCM 256</small>')+'<div class="telemetry" id="localData"></div><p>已访问的模型、画作和光照会分块加密，保存在这个浏览器中。再次进入时，只读取缺少或更新过的资源。加载进度也包含从本机读取的部分。</p><hr>'+
  '<div class="segments">'+act('cache.keep',sceneCache.stats().sticky?'已持久保存':'申请持久保存',sceneCache.stats().sticky)+act('cache.clear',confirmClear?'确认清除':'清除缓存')+(confirmClear?act('cache.cancel','取消'):'')+'</div>'+
  '<p>清除只移除本机的展馆资源，下次访问会重新加载。隐私模式、清理站点数据或存储空间不足都可能让缓存失效。首页仍需访问网络。</p><p>缓存密钥由浏览器保存。加密保护本地文件，浏览器显示时仍会解密。</p>';
 }else{
  section=split('渲染视图','<small>WEBGL 2</small>')+'<div class="segments">'+act('draw.0','实景',!S.drawing)+act('draw.1','结构视图',S.drawing)+'</div><p>结构视图会勾勒模型边缘，以琥珀色标出可交互部件。网格间距约 0.5 米。</p>'+
  '<hr>'+split('区域模型','<small>09</small>')+'<section id="sectors">'+coverage()+'</section><p>点选可前往。基础表示部分模型仍用轻量版，精细表示该区主要模型已载入精细版。</p><hr>'+split('实时渲染','<small>LIVE</small>')+'<div class="telemetry" id="telemetry"></div><p>'+(soft?'浏览器正在用软件绘制。建议开启硬件加速并重启浏览器。':'')+'三角面数按本帧送入渲染器的几何统计。资源大小包含从浏览器缓存读取的场景数据。</p>';
 }
 const advanced=advanced18();
 const choices=advanced?[['analysis','cube','渲染分析'],['cache','disks','缓存管理']]:[['light','bulb','灯光'],['hardware','sliders','设备']];
 const top=advanced?act('prefs',icon('back')+'设置'):act('reset','重置场景');
 desk.innerHTML='<header><span><i></i>'+(advanced?'高级设置':'场景控制')+'</span><span>'+top+act('close',icon('x'),false,advanced?'关闭高级设置':'关闭控制面板')+'</span></header>'+
  '<div class="tabs">'+choices.map(([k,i,name])=>act('tab.'+k,icon(i)+name,tab===k)).join('')+'</div><div class="well">'+section+'</div>';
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
  q.textContent=(S.mode==='auto'?'靠近时自动打开':S.mode==='shut'&&n>0?'出馆感应与防夹保护':'手动控制')+'  ·  开度 '+n+'%';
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
// On-demand lecture room projection. Keep large MP4s out of the precache and let the
// native decoder request byte ranges. Only transfer decoded frames while the screen can be seen.
const reel=$('#reel'),cinema=$('#cinema'),reelInfo=$('#reelInfo'),teaser=$('#cinemaHint');
let rolling=false,reelLevel=720,filmTime=0,seekResume=null,filmNote='',reelMark=-1,reelWait=false;
const mmss=v=>two(Math.floor(v/60))+':'+two(Math.floor(v%60));
reel.volume=.6;
let filmTimer;
function showFilmUI(){
 clearTimeout(filmTimer);document.body.classList.remove('filmClear');
 if(!rolling||!mobileLayout())return;
 filmTimer=setTimeout(()=>{
  if(rolling&&!reel.paused&&!reel.ended&&!reelWait&&desk.hidden&&!mode)document.body.classList.add('filmClear')
 },3300)
}
for(const event of ['pause','ended','waiting','playing','error'])reel.addEventListener(event,showFilmUI);
for(const event of ['pointerdown','pointerup','input'])cinema.addEventListener(event,showFilmUI);
function syncFilm(){
 const on=rolling&&!mode&&watching<0&&!scope&&desk.hidden;
 if(cinema.hidden===on)showFilmUI();
 cinema.hidden=!on;
 const onScreen=live?.kind==='device'&&(live.index===47||live.index===246||
  live.index===357&&seated?.i<51&&Math.cos(camera.yaw)<-.5);
 teaser.hidden=rolling||!onScreen||!!mode||!desk.hidden||watching>=0||scope;
 $('#target').classList.toggle('feedAim',live?.index>=500);
 document.body.classList.toggle('projecting',on);
 $('#target').classList.toggle('screenAim',onScreen);
}
function meters(){
 const t=seekResume??(reel.currentTime||0),n=reel.duration||249.8;
 const playing=!reel.paused&&!reel.ended;
 if(!rolling)return;
 $('#playReel use').setAttribute('href',playing?'#pause9':'#play9');
 $('#playReel').setAttribute('aria-label',playing?'暂停影片':'继续播放');
 $('#mute9 use').setAttribute('href',!reel.volume||reel.muted?'#mute9icon':'#loud9');
 $('#gain9').value=Math.round(reel.volume*100);
 $('#def9').textContent=reelLevel+'p';
 let buffered=t;
 for(let j=0;j<reel.buffered.length;j++){
  if(reel.buffered.start(j)<=t+.35&&reel.buffered.end(j)>=t)buffered=reel.buffered.end(j)
 }
 const seek=$('#seek9');seek.max=n;seek.value=t;
 seek.style.setProperty('--done',100*t/n+'%');seek.style.setProperty('--buffer',100*buffered/n+'%');
 $('#elapsed9').textContent=mmss(t);$('#duration9').textContent=mmss(Math.round(n));
 reelInfo.textContent=filmNote||(reel.ended?'放映结束 · 可重播':reelWait?'正在缓冲…':reel.paused?(mobileLayout()?'已暂停':'已暂停 · K 继续'):mobileLayout()?'轻点画面显示控制条':'放映中 · 带字幕');
 cinema.classList.toggle('waiting',reelWait);
}
function videoTick(){
 if(rolling&&reel.readyState>=2&&reelMark!==reel.currentTime){
  reelMark=reel.currentTime;dirty=true
 }
}
function playFilm(){
 const p=reel.play();
 p?.catch(e=>{if(rolling&&e.name!=='AbortError'){
  reelWait=false;filmNote=e.name==='NotAllowedError'?'请点击播放':'播放受阻 · 点播放重试';meters()
 }})
}
function loadFilm(t=0,play=true){
 filmNote='';reelWait=true;reelMark=-1;seekResume=t;
 reel.hidden=false;reel.preload='auto';reel.src=assetURL('video'+reelLevel);
 if(play)playFilm();else reel.load();meters()
}
reel.onloadedmetadata=()=>{
 if(rolling&&seekResume!=null){if(seekResume>.01)reel.currentTime=Math.min(seekResume,reel.duration-.05);seekResume=null}
 meters()
};
reel.onwaiting=reel.onseeking=()=>{reelWait=true;meters()};
reel.oncanplay=reel.onplaying=reel.onseeked=()=>{reelWait=false;filmNote='';meters();videoTick()};
reel.onended=reel.ontimeupdate=reel.onvolumechange=reel.onpause=reel.onplay=reel.onprogress=meters;
reel.onerror=()=>{
 if(!rolling||!reel.hasAttribute('src'))return;
 reelWait=false;filmNote='未载入 · 点播放重试或换清晰度';meters()
};
function stopFilm(power=true){
 if(!rolling)return;
 filmTime=reel.ended?0:(seekResume??reel.currentTime);seekResume=null;rolling=false;reel.pause();reel.removeAttribute('src');reel.load();reel.hidden=true;
 if(seated?.lens){
  const p=seated.lens;camera.yaw=p.yaw;camera.pitch=p.pitch;zoom=p.zoom;delete seated.lens
 }
 motor.film(null);if(power)S.tv=false;syncFilm();force=dirty=true
}
function fitFrame(){
 const aspect=viewW/viewH,t=aspect<1?.82:.615;
 if(framing==='screen'){
  const z=aspect<1.16?37.816:39.31;
  camera.eye[2]=z;
  zoom=Math.min(1,t*aspect*(40.793-z)/1.09)
 }else if(framing){
  const o=framing,dist=Math.hypot(...o.pos.map((v,i)=>v-camera.eye[i]));
  if(!o.w||!o.h)return;
  const safe=mobileLayout()?lim(1-128/viewH,.57,.8):.81;
  const span=mobileLayout()?(aspect<1&&viewH<656?.72:.86):.88;
  const fit=Math.min(aspect*span/o.w,safe/o.h)*2*dist*t;
  zoom=lim(fit,aspect<1?.48:.82,o.k==='P6b1'?3:1.55)
 }
 camera.tan=t/zoom;force=dirty=true
}
function screenView(){
 relocate(3.81,viewW/viewH<1.16?37.816:39.31,1.635,pi,.021);
 framing='screen';fitFrame()
}
function playIntro(visit=false){
 if(!ready)return;
 if(!desk.hidden)showDesk(false);
 if(!rolling&&seated?.i<51){
  // Watching from a report seat shouldn't transport the viewer to the front.
  if(scope)scopeToggle();
  const [x,,z]=camera.eye,d=Math.hypot(3.81-x,40.793-z);
  seated.lens={yaw:camera.yaw,pitch:camera.pitch,zoom};
  camera.yaw=Math.atan2(3.81-x,z-40.793);camera.pitch=Math.atan2(1.6635-viewHeight,d);
  zoom=lim(d*(viewW<viewH?.49*viewW/viewH:.54),1,4.4);
 }else if(!rolling&&(visit||viewW<viewH||camera.eye[2]>40.82||camera.eye[2]<33||Math.abs(camera.eye[0]-3.81)>2.6||Math.cos(camera.yaw)>-.56)){
  screenView()
 }
 if(rolling){
  if(reel.error)loadFilm(seekResume??reel.currentTime);
  else if(reel.paused){if(reel.ended)reel.currentTime=0;playFilm()}
  else reel.pause();
  return
 }
 if(scope)scopeToggle();
 if(document.pointerLockElement)document.exitPointerLock();
 slideAuto=false;rolling=true;S.tv=true;
 document.body.classList.remove('quiet');motor.film(reel);syncFilm();loadFilm(filmTime);dirty=force=true
}
function filmAction(a){
 if(a==='movie'){playIntro(true);return}
 if(a==='reel'){playIntro();return}
 if(!rolling)return;
 if(a==='definition'){
  reelLevel=reelLevel===720?1080:720;
  const t=seekResume??reel.currentTime;loadFilm(t,!reel.paused||!!reel.error)
 }else if(a==='sound'){
  if(!reel.volume){reel.volume=.5;reel.muted=false}else reel.muted=!reel.muted
 }else if(a==='detach'){
  if(document.pointerLockElement)document.exitPointerLock();
  reel.controls=true;
  try{
   if(reel.requestFullscreen)reel.requestFullscreen().catch(()=>{reel.controls=false;toast('可按 F 放大漫游窗口')});
   else if(reel.webkitEnterFullscreen)reel.webkitEnterFullscreen();
   else{reel.controls=false;toast('可按 F 放大漫游窗口')}
  }catch{reel.controls=false}
 }else if(a==='stopFilm')stopFilm()
 meters()
}
document.addEventListener('fullscreenchange',()=>{if(document.fullscreenElement!==reel)reel.controls=false;dirty=true});
document.addEventListener('visibilitychange',()=>{if(rolling&&document.hidden)reel.pause()});
$('#seek9').oninput=e=>{if(rolling&&reel.readyState){reel.currentTime=+e.target.value;meters()}};
$('#gain9').oninput=e=>{reel.muted=false;reel.volume=+e.target.value/100;meters()};
function deckKey(i){
 if(i===247){if(rolling)stopFilm();else operate(47)}
 if(i===248){if(rolling)broadcast(S.slide);else playIntro(true)}
 if(i===250)playIntro(!rolling);
 if(i===249||i===251){
  const dir=i-250;
  if(rolling&&reel.readyState)reel.currentTime=lim(reel.currentTime+dir*10,0,reel.duration);
  else if(!rolling)advance(dir)
 }
 if(i===252||i===253){
  reel.muted=false;reel.volume=lim(reel.volume+(i===252?-.1:.1),0,1);
  toast('影片音量　'+Math.round(reel.volume*100)+'%')
 }
 dirty=force=true
}
function broadcast(id,auto=false){
 if(rolling)stopFilm(false);
 slideAuto=auto;slideTimer=0;S.slide=id;S.tv=true;motor.display(id);dirty=true;
}
// A cast is a visit to the display. The visitor and the open page are separate return targets.
const castTrail=$('#castTrail');
let visit=null,readSnapshot=null,browseLocked=false;
function startCast(){
 if(mode!=='read'||cur?.kind!=='art'||!readSnapshot)return;
 const [x,,z]=camera.eye;
 const atDisplay=Math.abs(x-3.81)<1.45&&z>=37.45&&z<40.84;
 const origin=visit&&atDisplay?visit.origin:{x,z,h:viewHeight,top:lift>0,seat:seated,yaw:camera.yaw,pitch:camera.pitch,zoom,scope,beforeScope,framed:framing?.k,locked:browseLocked};
 const next={origin,page:readSnapshot()};
 // One same-document history step, even when switching works in front of the display.
 // The URL stays shareable and returning never requires an external navigation.
 try{
  const method=visit&&history.state?.hmzCast10?'replaceState':'pushState';
  history[method]({hmzCast10:next},'')
 }catch{} // Local/embedded viewers can still use both explicit controls.
 showCast(next)
}
function showCast(next){
 const p=next?.origin,o=next?.page;
 if(!p||!o||!by(o.id)||![p.x,p.z,p.h,p.yaw,p.pitch,p.zoom].every(Number.isFinite))return false;
 visit=next;
 if(!desk.hidden)showDesk(false);
 document.body.classList.remove('quiet');
 broadcast(o.id);screenView();tab='hardware';
 const a=outsideLocation(p.x,p.z),place=names[a<0?area(p.z):a];
 $('#castPlace').textContent=place;
 $('#castHome').title='回到'+place+'的原视角 · 退格键';
 $('#castRead').title='继续细看《'+title(by(o.id))+'》';
 castTrail.hidden=false;
 return true
}
function finishCast(target,native=false){
 if(!visit)return;
 const {origin:p,page:q}=visit;
 visit=null;castTrail.hidden=true;
 if(!native&&history.state?.hmzCast10&&history.length>1)history.back();
 if(target==='stay'){cv.focus({preventScroll:true});return}
 if(!desk.hidden)showDesk(false);
 if(rolling)stopFilm();
 clearTimeout(toastTimer);$('#toast').hidden=true;
 relocate(p.x,p.z,p.h,p.yaw,p.pitch,p);
 zoom=p.zoom;camera.tan=(viewW<viewH?.82:.615)/zoom;
 if(p.framed&&mobileLayout()){framing=by(p.framed);if(framing)fitFrame()}
 if(p.scope){zoom=p.beforeScope;scopeToggle();zoom=p.zoom;updateOptics()}
 remember();
 if(target==='read'){
  cat='art';fromGallery=q.gallery;query=q.query;scroll=q.scroll;
  reader(by(q.id),q.idx,q);browseLocked=p.locked;
 }else if(p.locked&&!native&&!touchable)lockMouse()
}
addEventListener('popstate',e=>{
 if(!ready)return;
 if(e.state?.hmzCast10)showCast(e.state.hmzCast10);
 else if(visit)finishCast('read',true)
});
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
 if(i===4)screenView();
 if(i===5){
  const [,group,x,y,z,dx,dy,dz]=lights[chosen];
  look(x+.46*dx,z+.46*dz+(group===3?.36:0),2.64,[x,y,z]);
  zoom=1.7;
 }
 if(viewW<760||viewH<520)showDesk(false);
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
 if(rolling)stopFilm();
 Object.assign(S,room.defaults());uses.fill(100);memory.fill(100);slideAuto=false;
 motor.display('');perLamp=false;torchLevel=85;torchStatus();toast('已恢复初始灯光与设备')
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
 case 'side':changeSide(n);break;
 case 'toSide':showDesk(false);relocate(6.49,sideZ[n]+(n?.445:0),1.54,pi/2,-.095);return;
 case 'allwindows':S.sash.fill(68*n);break;
 case 'cab':if(n===2)S.cab.fill(+!S.cab.every(Boolean));else S.cab[n]=1-S.cab[n];break;
 case 'fan':S.ac[fanIdx]=n;break;
 case 'allfans':S.ac.fill(S.ac[fanIdx]);toast('六台空调已同步');break;
 case 'unit':showDesk(false);relocate(3.81,40.445,1.102,pi,-.06);return;
 case 'movie':playIntro(true);return;
 case 'tv':if(rolling)stopFilm();else if(!S.tv)broadcast(S.slide);else{S.tv=false;slideAuto=false;motor.display('')}break;
 case 'slide':advance(n);break;
 case 'autoplay':if(slideAuto)slideAuto=false;else broadcast(S.slide,true);break;
 case 'draw':S.drawing=n;break;
 case 'prefs':settingsMenu();return;
 case 'reset':resetSetting();break;
 }
 force=dirty=true;paintDesk(k!=='tab');
 if(k==='individual'&&perLamp)$('.well').scrollTop=$('.well').scrollHeight
};
window.addEventListener('slide-error',()=>{toast('屏幕画面暂未载入，请稍后重试');slideAuto=false;if(!desk.hidden)paintDesk(true)});
function deviceName(i){
 if(i>=238&&i<=241){const j=(i-238)>>1;return (S.side[j]?'关闭':'打开')+sideNames[j]+'侧门'}
 if(i<=2)return S.mode==='open'?'恢复自动感应':room.angles[7]>.73?'打开感应门':Math.abs(camera.eye[0]-3.7372)>1.31?'从中间通行 · 保持开启':'保持感应门开启';
 if(i<=20)return (S.sash[i-3]?'关窗':'开窗')+' · '+win[i-3];
 if(i<=22)return (S.cab[i-21]?'关':'开')+(i===21?'左':'右')+'柜门';
 if(i>=247&&i<=253)return [S.tv?'关闭一体机':'开启一体机',rolling?'切回书画':'切换到影片',rolling?'后退 10 秒':'上一幅',rolling&&!reel.paused?'暂停放映':'播放影片',rolling?'前进 10 秒':'下一幅','减小音量','增大音量'][i-247];
 if(i===47||i===246)return rolling?reel.paused?'继续放映':'暂停放映':S.tv?'关闭展厅屏幕':'点亮展厅屏幕';
 if(i>=48&&i<=50)return '切换'+circuits[i-48];
 if(i<60)return '调节空调风叶 · '+two(1+fanNo(i));
 const j=i-60,l=lights[j];return (S.watts[j]&&S.env[l[1]+3]&&S.env[0]?'关灯':'开灯')+' · '+l[0]
}
function fanNo(i){return i>=51?i-51:Math.floor((i-23)/4)}
function operate(i){
 if(i>=300&&i<357)return sit(i-300);
 if(i===357)return rise();
 if(i>=238&&i<=241){changeSide((i-238)>>1);if(!desk.hidden)paintDesk(true);return}
 if(i>=247&&i<=253){deckKey(i);return}
 if(i===246)i=47;
 if(i===47&&rolling){playIntro();return}
 if(i>=500&&i<=502){lookThrough(i-500);return}
 if(i<=2){changeDoor(S.mode==='open'?'auto':'open');toast(S.mode==='open'?'感应门常开 · 请走中间通道':'已恢复自动感应')}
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
 sideTick(dt);
 if(room.tick(dt,camera.eye,!!leaving))dirty=true;
 if(slideAuto&&S.tv&&(slideTimer+=dt)>9){advance(1,true);if(!desk.hidden)paintDesk(true)}
}

const radius=.173;
function edge(x,z,a,b,w=0,kind=0){
 const e={x,z,a,b,r:radius+w,kind,dx:a-x,dz:b-z,len:(a-x)**2+(b-z)**2};
 edges.push(e);return e
}
const closestT=(e,x,z)=>e.len?lim(((x-e.x)*e.dx+(z-e.z)*e.dz)/e.len,0,1):0;
function rect(x,z,a,b,kind=0){
 solid.push([x,z,a,b]);edge(x,z,x,b,0,kind);edge(x,b,a,b,0,kind);edge(a,b,a,z,0,kind);edge(a,z,x,z,0,kind)
}
function poly(v,w=0,kind=1){v.forEach(([x,z],i)=>edge(x,z,...v[(i+1)%v.length],w,kind))}
for(const r of plan.walls)rect(...r);
for(const p of Object.values(plan.panels))edge(...p[0],...p[1],.094,2);
plan.desks.forEach((p,i)=>poly(p,.008,10+i));
const armchair=id=>id[0]==='B'||['C34','C35','C92','C93','C94'].includes(id);
// Seat and rail heights come from the two chair meshes. Keep the old seat
// clearance for narrow aisles. Only the raised rim blocks a jump above it.
const chairEdges=plan.chairs.map(([x,z,yaw],i)=>{
 const wood=armchair(room.furniture.names[i]),c=Math.cos(yaw),s=Math.sin(yaw),parts=[];
 const at=(u,v)=>[x+u*c+v*s,z-u*s+v*c];
 function part(u,v,a,b,r,top){
  const e=edge(...at(u,v),...at(a,b),0,3);
  e.r=r;e.top=top;e.restZ=e.z;parts.push(e)
 }
 part(0,0,0,0,radius+.124,wood?.394:.428);
 if(wood){
  part(-.25,-.266,.25,-.266,.061,.68);
  for(const side of [-.25,.25])part(side,-.266,side,-.13,.057,.66)
 }else{
  part(-.12,-.236,.12,-.236,.068,.747);
  for(const side of [-1,1])part(.12*side,-.236,.247*side,-.111,.058,.73)
 }
 return parts
});
function chairTop(i,x,z){
 const parts=chairEdges[i],seat=parts[0];
 if(Math.abs(z-seat.z)>.46||Math.abs(x-seat.x)>.46)return 0;
 let y=0;
 for(const e of parts){
  const t=closestT(e,x,z),dx=x-e.x-t*e.dx,dz=z-e.z-t*e.dz;
  // Exclude the tangent point: brushing a chair on foot must not lift us.
  if(dx*dx+dz*dz<(e.r-.00001)**2)y=Math.max(y,e.top)
 }
 return y
}
function seatHeight(x,z){
 let y=0;
 for(let i=0;i<chairEdges.length;i++)y=Math.max(y,chairTop(i,x,z));
 return y
}
for(const t of items.filter(a=>a.kind==='stone'))edge(t.pos[0],t.pos[2]-.065,t.pos[0],t.pos[2]+.09,.162,4);
rect(7.12,47.25,8.72,49.6);rect(8.18,45.1,8.8,45.88);rect(5.46,44.5,5.76,45.23);rect(1.68,44.5,2.02,45.23);
rect(7.27,.18,7.79,1.99);rect(7.72,4.86,8.59,6.05);rect(8.04,41.42,8.57,43.85);
edge(2.62,5.52,4.94,5.52,.099,1);
function push(x,z,feet=0,recess=false){
 const east=recess?8.65:8.36;
 for(let j=0;j<5;j++){
  let hit=false;
  x=lim(x,.285,east);z=lim(z,.305,49.375);
  for(const e of edges){
   if(z>Math.max(e.z,e.b)+.65||z<Math.min(e.z,e.b)-.65||x>Math.max(e.x,e.a)+.65||x<Math.min(e.x,e.a)-.65)continue;
   if(e.kind>=10&&feet>=topY[e.kind-10]-.013)continue;
   if(e.kind===3&&feet>=e.top)continue;
   const t=closestT(e,x,z);
   const dx=x-e.x-t*e.dx,dz=z-e.z-t*e.dz,d=Math.hypot(dx,dz),r=e.r;
   if(d<r&&d>1e-8){x+=dx*(r/d-1);z+=dz*(r/d-1);hit=true}
  }
  if(!hit)break
 }
 return doorCollision(lim(x,.285,east),lim(z,.305,49.375))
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
 const [a,b]=push(x,z);return Math.hypot(a-x,b-z)<.004&&!seatHeight(x,z)
}
function free(x,z){
 if(valid(x,z))return [x,z];
 for(let i=1;i<=60;i++)for(let r=0;r<28;r++){
  let X=x+Math.sin(r*pi/14)*i*.045,Z=z+Math.cos(r*pi/14)*i*.045;
  if(valid(X,Z))return [X,Z]
 }
 return [3.57,49.36]
}
function relocate(x,z,h,y,p,restore=null){
 framing=null;
 if(watching>=0||scope)leaveFeed();
 stop();seated=null;
 const top=restore?.top?supportAt(x,z):0;
 if(!top)[x,z]=free(x,z);
 viewHeight=h;camBase=h+altitude(x,z);lift=top;grounded=true;vertical=queued=landed=0;camera.eye=[x,camBase+lift,z];camera.yaw=y;camera.pitch=p;phase=0;zoom=1;force=true;dirty=true;setTarget(null);lastMove=performance.now();zone=-1;resume();
 if(restore?.seat&&chairs[restore.seat.i])sit(restore.seat.i,restore.seat)
}
let leaving=0,entryHint=null;
const gateControls=[...document.querySelectorAll('[data-act="exit"]')];
function beyondDoor(){
 const [x,,z]=camera.eye;
 return z>44.7534||gardenMode(x,z)
}
function gateHint(){
 const incoming=beyondDoor();
 if(entryHint===incoming)return;
 entryHint=incoming;
 const label=incoming?'入馆':'出馆';
 for(const el of gateControls){
  el.title='从感应门'+label+' End';el.setAttribute('aria-label','从正门'+label);
  const span=el.querySelector('span');if(span)span.textContent=label;
  el.querySelector('use').setAttribute('href',incoming?'#enter9':'#out')
 }
}
function exitWalk(incoming=beyondDoor()){
 if(!ready||leaving)return;
 if(!desk.hidden)showDesk(false);
 if(rolling)stopFilm();
 const z=camera.eye[2],near=Math.abs(camera.eye[0]-3.7372)<.6;
 const start=incoming?(near&&z>=45.2&&z<49.4?z:48.55):(near&&z>42.1&&z<=44.4?z:42.62);
 relocate(3.7372,start,1.54,incoming?0:pi,-.024);
 leaving=incoming?-1:1;
 toast('正从感应门'+(incoming?'入馆':'出馆')+' · 转身或移动可接管')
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
 if(t.kind==='art'&&(t.k==='P6b1'||mobileLayout())){framing=t;fitFrame()}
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
  if(e.kind===3&&e.len)continue;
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
 ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(0,0);const F=Math.atan(camera.tan*viewW/viewH);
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
 gateHint();
 let i=outsideLocation(camera.eye[0],camera.eye[2]);if(i<0)i=area(camera.eye[2]);
 if(i!==zone){
  zone=i;const fresh=!visited.has(i)&&watching<0;if(watching<0){visited.add(i);store()}
  $('#zone').textContent=names[i];$('#whereNum').textContent='AREA  '+two(i+1)+'  /  09';
  $('#progress').innerHTML=names.map((_,k)=>'<i class="'+(visited.has(k)?'y':'')+'"></i>').join('');
  if(fresh&&visited.size===9)toast('已走遍馆内六区与室外三处')
 }
 if(watching<0&&!scope&&!document.body.classList.contains('quiet'))radar();
 if(watching>=0||scope){const r=$('#magRead');if(r)r.textContent=zoom.toFixed(1)+'×'}
 compass()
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
 const deviceIcon=t?.index>=300&&t.index<357?'seat13':t?.index===357?'stand12':t?.index>=238&&t.index<=241?'go12':t?.index<=2?'go12':t?.index>=500?'cam':t?.index>=60&&t.index<246?'bulb':'sliders';
 $('#target use').setAttribute('href','#'+(t?.kind==='device'?deviceIcon:'zoom'));
 $('#target span').textContent=t?.kind==='device'?t.name:t?'细看  '+title(t):''
}
function withinReach(actor){
 if(actor>=238&&actor<=241)return Math.hypot(camera.eye[0]-8.654,camera.eye[2]-sideZ[(actor-238)>>1])<4.2;
 if(actor>=246&&actor<=253)return Math.hypot(camera.eye[0]-3.81,camera.eye[1]-1.077,camera.eye[2]-40.79)<(actor===246?4.5:2.5);
 if(actor>=1&&actor<=SYS.lights.length+59&&actor!==57&&actor!==58&&actor!==59){
  const d=actor>=60?lights[actor-60].slice(2,5):actor<=2?[3.737,1.53,44.7534]:
    actor===47?[3.81,1.63,40.793]:actor>=51?SYS.pivots[23+4*(actor-51)]:SYS.pivots[actor];
  if(Math.hypot(d[0]-camera.eye[0],d[1]-camera.eye[1],d[2]-camera.eye[2])<(actor<=2?5.65:actor>=60?5.8:actor===47?5.4:4.25)){
   return true
  }
 }
 return false;
}
function itemInReach(id){
 const [x,h,z]=camera.eye;
 let o=items[id-1];
 if(o&&Math.hypot(x-o.pos[0],h-o.pos[1],z-o.pos[2])>(o.kind==='seat'?2.4:o.kind==='stone'?5.9:o.k==='A00'?9:6.5)*Math.sqrt(Math.max(1,zoom)))o=null;
 return o
}
// The ray at the joint between the two pulls can miss both meshes.
function openingAt(u=.5,v=.5){
 const [x,y,z]=camera.eye;
 if(x<4.48||x>12.81||z<11||z>24)return 0;
 const a=2*(u-.5)*camera.tan*viewW/viewH,b=(1-2*v)*camera.tan;
 const c=Math.cos(camera.yaw),s=Math.sin(camera.yaw),p=Math.sin(camera.pitch),q=Math.cos(camera.pitch);
 const dx=s*(q-b*p)+c*a,dz=-c*(q-b*p)+s*a;
 const d=(8.654-x)/dx;
 if(!(d>0&&d<4.15)||y+d*(p+b*q)<.04||y+d*(p+b*q)>3.07)return 0;
 const j=sideAt(z+d*dz);
 if(j<0||S.side[j]&&thresholdBusy(j))return 0;
 return 238+2*j
}
function detect(id,actor){
 if(watching>=0)return setTarget(null);
 const fi=feedTarget();
 if(fi>=0)return setTarget({kind:'device',index:500+fi,name:'监控视角 · '+feeds[fi].name});
 // Clear glazing can have no ID. Intersect only the opening from the vestibule or portico.
 if(!actor&&!id){
  const [x,h,z]=camera.eye,dist=(z-44.7534)/Math.cos(camera.yaw);
  if(z>41.17&&z<49.55&&dist>0&&dist<4.85&&Math.abs(x+Math.sin(camera.yaw)*dist-3.7372)<1.53){
   const height=h+Math.tan(camera.pitch)*dist;
   if(height>.03&&height<2.67)actor=1
  }
 }
 if(!actor&&!id)actor=openingAt();
 if(withinReach(actor))return setTarget({kind:'device',index:actor,name:deviceName(actor)});
 const [x,h,z]=camera.eye;
 const chair=chairChoice(id);
 if(chair)return setTarget(chair);
 let o=itemInReach(id);
 if(!o&&!seated&&z>27&&z<38.7){
  const yaw=camera.yaw,pitch=camera.pitch;
  let best=2.38;
  for(let a of items){
   if(a.kind!=='seat')continue;
   let dx=a.pos[0]-x,dy=a.pos[1]+.13-h,dz=a.pos[2]-z,w=dx*Math.sin(yaw)-dz*Math.cos(yaw);
   if(w<.01||w>best)continue;
   if(Math.abs(dx*Math.cos(yaw)+dz*Math.sin(yaw))<.215&&Math.abs(dy-w*Math.tan(pitch))<.22){o=a;best=w}
  }
 }
 setTarget(o||(seated?{kind:'device',index:357,name:'起身 · '+room.furniture.names[seated.i]}:null))
}
function stop(){
 leaving=0;
 previousTap=joystickUp=-1e4;padBoost=false;boost='';
 resetThumbs();aboutWalk(0,false);keys.clear();stick=[0,0];drag=null;speedX=speedZ=0;focus=false;$('#touchMove span').style.transform='';
}

const chairs=plan.chairs.concat([[15.809,16.948,-pi/2],[22.993,5.687,-1.33],[11.16,1.131,.83]]);
room.furniture.names.push('庭院长凳 01','庭院长凳 02','庭院长凳 03');
let seated=null;
function chairChoice(id){
 const i=id>=191&&id<=193?id-137:id-201,q=chairs[i];
 if(!q||seated||!grounded||lift>.01)return null;
 const d=Math.hypot(q[0]-camera.eye[0],q[1]-camera.eye[2]);
 if(d>(i<54?2.25:2.54)||i<54&&camera.eye[0]>8.64)return null;
 return {kind:'device',index:300+i,name:'坐下 · '+room.furniture.names[i]}
}
function sit(i,restore=null){
 if(seated||!chairs[i]||!restore&&!chairChoice(i<54?i+201:i+137))return;
 const [x,z,r]=chairs[i],id=room.furniture.names[i];
 if(i===52&&Math.abs(room.angles[223]-(S.side[1]?.62:0))>.01){toast('扶手椅正在移动，请稍候');return}
 stop();framing=null;
 seated={i,home:restore?.home||[camera.eye[0],camera.eye[2]],h:restore?.h||lim(viewHeight,1.45,1.77)};
 const height=i>=54?[.994,1.072,1.037][i-54]:armchair(id)?1.12:1.16;
 camera.eye=[x,camBase,z];viewHeight=height;lift=vertical=queued=landed=0;grounded=true;
 if(!restore){camera.yaw=pi-r;camera.pitch=id[0]==='C'?.054:-.08;zoom=1}
 stance();setTarget(null);force=dirty=true;lastMove=performance.now();
 if(!restore)toast(id+' 已就座 · '+(mobileLayout()?'拨动摇杆或点起身':'按 C 或移动起身'))
}
function rise(forward=0,side=0){
 if(!seated)return;
 const {home,h,lens}=seated;seated=null;
 if(lens)zoom=lens.zoom;
 const [x,,z]=camera.eye;
 let p=null;
 // Exit into a clear aisle close to the approach side. Do not step into
 // another seat, into the tea table or through the glass.
 const aim=forward||side?pi-camera.yaw-Math.atan2(side,forward):Math.atan2(home[0]-x,home[1]-z);
 for(const r of [.39,.48,.59,.72,.86]){
  for(let j=0;j<24;j++){
   const a=aim+Math.ceil(j/2)*(j%2?1:-1)*pi/12,u=x+Math.sin(a)*r,v=z+Math.cos(a)*r;
   if((x>9||u<=8.35)&&valid(u,v)){p=[u,v];break}
  }
  if(p)break
 }
 const [u,v]=p||free(...home);
 camera.eye=[u,camBase,v];viewHeight=h;stance();setTarget(null);dirty=force=true;lastMove=performance.now()
}
function stance(){
 const low=!!seated||viewHeight<1.08;
 $('#touchBtns button').setAttribute('aria-label',seated?'起身离座':'蹲下或起身');
 $('#touchBtns button span').textContent=low?'起身':'蹲下';
 $('#touchBtns button use').setAttribute('href',low?'#stand12':'#bend');
 $('#touchBtns button').setAttribute('aria-pressed',String(low))
}
function crouch(){if(seated)return rise();framing=null;cruise(false);viewHeight=viewHeight<1.08?1.58:.69;dirty=true;stance()}
function rotate(dx,dy,f=.0025*lookGain){
 if(dx||dy){leaving=0;framing=null}
 camera.yaw+=dx*f/Math.pow(zoom,.75);camera.pitch=lim(camera.pitch-dy*f/Math.pow(zoom,.75),-1.542,1.542);dirty=true;lastMove=performance.now()
}
// Camera base follows the floor. Ballistic displacement is integrated separately.
let grounded=true,lift=0,vertical=0,queued=0,landed=0,camBase=1.53,frameEMA=16.67,frameN=0;
let lastHUD=0,controlsRead=0,profile=0,startFrames=0,frameTotal=0,movingFPS=0;

// Heights in metres, in MUSEUM.plan.desks order, sampled from the top faces.
// The rounded edge of the footprint can support part of a foot. The same
// radius is used for the wall and the top so walking off an edge never snaps.
const topY=[.7914,.7371,.7322,.7310,.7335,.7359,.7333,.7435,.7424,.565,.565,.565,.565,.669,.669];
const supports=plan.desks.map((p,i)=>{
 const [x,z]=p[0],u=p[1][0]-x,v=p[1][1]-z,w=Math.hypot(u,v);
 return {x,z,c:u/w,s:v/w,w,d:Math.hypot(p[3][0]-x,p[3][1]-z),y:topY[i]}
});
function supportAt(x,z){
 if(pingTable(x,z))return .754;
 if(x>8.61||z<3.8||z>44.34)return 0;
 let y=seatHeight(x,z);
 for(const t of supports){
  if(Math.abs(x-t.x)>2.8||Math.abs(z-t.z)>1.7)continue;
  const u=(x-t.x)*t.c+(z-t.z)*t.s,v=(z-t.z)*t.c-(x-t.x)*t.s;
  if(Math.max(0,-u,u-t.w)**2+Math.max(0,-v,v-t.d)**2<.1807**2)y=Math.max(y,t.y)
 }
 return y
}
function leap(){
 if(!ready||mode||watching>=0||viewHeight>2.75)return;
 if(seated)rise();
 if(grounded||vertical<-.9&&lift-supportAt(camera.eye[0],camera.eye[2])<.23){queued=.145;dirty=true}
}
function walkStep(x,z,dt,vx,vz){
 if(grounded&&queued>0){vertical=4.29;queued=0;grounded=false;landed=0}
 queued=Math.max(0,queued-dt);
 if(!grounded){
  lift+=vertical*dt-4.905*dt*dt;vertical-=9.81*dt;
  const top=Math.max(0,2.94-viewHeight);
  if(lift>top){lift=top;vertical=Math.min(0,vertical)}
  // Resolve touchdown before the horizontal sweep. Otherwise a descending
  // foot a millimetre below the rail is pushed back out of the whole seat.
  if(vertical<=0)lift=Math.max(lift,supportAt(x,z))
 }
 const [a,b]=vx||vz?step(x,z,vx*dt,vz*dt,lift):[x,z];
 let floor=supportAt(a,b);
 // At tight corners one rim can push us slightly into its neighbour.
 // Reject that step instead of treating an unreachable top as a landing.
 if(floor>lift+.013)floor=supportAt(x,z);
 else{x=a;z=b}
 if(lift<=floor+.00001||grounded&&lift-floor<.014){
  if(!grounded&&vertical<-.7)landed=still?0:.115;
  grounded=true;lift=floor;vertical=0
 }else grounded=false;
 return [x,z]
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
 const v=visitor||{...camera,h:viewHeight,zoom:scope?beforeScope:zoom};
 try{sessionStorage.setItem('hmz.pose.2',JSON.stringify([location.hash,v.eye[0],v.eye[2],v.h,v.yaw,v.pitch,v.zoom,{top:lift>0,seat:seated}]))}catch{}
}
function rejoin(){
 if(performance.getEntriesByType('navigation')[0]?.type!=='reload')return false;
 try{
  const [route,x,z,h,y,p,m,place]=JSON.parse(sessionStorage.getItem('hmz.pose.2')||'[]');
  if(location.hash!==route||![x,z,h,y,p,m].every(Number.isFinite)||(!valid(x,z)&&!place?.seat&&!(place?.top&&supportAt(x,z))))return false;
  relocate(x,z,lim(h,.24,3.01),y,lim(p,-1.542,1.542),place);zoom=lim(m,mobileLayout()?.45:.82,5);
  return true
 }catch{return false}
}
addEventListener('pagehide',remember);
function frame(now){
 requestAnimationFrame(frame);
 if(!ready||mode||document.hidden||document.fullscreenElement===reel){lastTime=now;return}
 if(rolling){
  if(camera.eye[2]>41.15||camera.eye[2]<27||camera.eye[0]>9){stopFilm();toast('已离开放映区，影片已停止')}
  else videoTick()
 }
 const rawMS=now-lastTime;
 if(wasMoving)cadence(rawMS);
 let dt=lim(rawMS/1000,.001,soft?.118:.06);lastTime=now;
 const k=key=>+keys.has(key), forward=+autoRun+k('KeyW')+k('ArrowUp')-k('KeyS')-k('ArrowDown')-stick[1],side=k('KeyD')-k('KeyA')+stick[0];
 const turn=k('ArrowRight')-k('ArrowLeft'),tilt=k('KeyR')-k('KeyV');
 if(turn||tilt)rotate(turn,-tilt,1.64*dt);
 if(watching>=0){
  const want=(viewW<viewH?.82:.615)/zoom;
  if(Math.abs(want-camera.tan)>.0003){camera.tan+=(want-camera.tan)*(1-Math.exp(-dt*16));dirty=true}
  roomFrame(dt);
  const active=now-lastMove<160;
  if(active!==wasMoving){wasMoving=active;dirty=true}
  if(dirty||force)render(false,active);
  return
 }
 if(seated&&(forward||side||k('KeyQ')||k('KeyZ')))rise(forward,side);
 if(k('KeyQ')||k('KeyZ'))viewHeight=lim(viewHeight+(k('KeyQ')-k('KeyZ'))*dt*1.45,.24,3.01-lift);
 if(forward||side)framing=null;
 let [x,h,z]=camera.eye,run=autoRun||k('ShiftLeft')||k('ShiftRight')||!!boost||padBoost&&stick[1]<-.26,gain=(focus||scope?.49:viewHeight<1?.92:run?1.84*rush:1.84)*pace;
 if(leaving&&(forward||side||(leaving===1?z>=49.12:z<=42.54)||lift>0||focus))leaving=0;
 const v=gain/Math.max(1,Math.hypot(forward,side)),a=1-Math.exp(-dt*(mobileLayout()?(forward||side?22:30):15));
 let c=Math.cos(camera.yaw),s=Math.sin(camera.yaw);
 const speedX0=speedX,speedZ0=speedZ;
 speedX+=((c*side+s*forward)*v-speedX)*a;speedZ+=((leaving?leaving*2.18:(s*side-c*forward)*v)-speedZ)*a;
 let speed=Math.hypot(speedX,speedZ);
 if(speed<.015){speed=0;speedX=speedZ=0}
 if((speed>0&&now-lastHUD>=48)||(!speed&&(speedX0||speedZ0)))aboutWalk(speed,run);
 const flight=!grounded||queued>0;
 if(!seated&&(speed>0||flight)){
  const steps=Math.ceil(Math.max(1,speed*dt/.043,dt*90));
  for(let i=0;i<steps;i++)[x,z]=walkStep(x,z,dt/steps,speedX,speedZ)
 }
 if(autoRun){
  blockedFor=Math.hypot(x-camera.eye[0],z-camera.eye[2])<dt*.09?blockedFor+dt:0;
  if(blockedFor>.42)cruise(false)
 }
 phase+=dt*speed*4.7;
 const goal=altitude(x,z)+viewHeight+(still?0:.009*Math.sin(phase*2)*Math.min(speed,2));
 camBase+=(goal-camBase)*(1-Math.exp(-dt*14));
 landed=Math.max(0,landed-dt);h=camBase+lift-.017*Math.sin(pi*landed/.115);
 const want=(viewW<viewH?.82:.615)/(focus?Math.max(zoom,2.25):zoom);
 camera.tan+=(want-camera.tan)*(1-Math.exp(-dt*16));
 const moving=flight||!grounded||landed>0||speed>0||turn||tilt||Math.abs(want-camera.tan)>.0003||Math.abs(camBase-goal)>.00045;
 if(!seated)[x,z]=clearSwing(x,z);camera.eye=[x,h,z];
 roomFrame(dt);
 if(moving){lastMove=now;dirty=true}
 const active=now-lastMove<315;
 if(wasMoving!==active){dirty=true;force=true;wasMoving=active;frameN=0;startFrames=frameTotal=0;if(!active)remember()}
 if(!dirty&&!force)return;
 const pick=force||(!active&&now-lastPick>200)||now-lastPick>(soft?310:138);
 render(pick,active);if(pick)lastPick=now;
}
function render(pick,active){
 const w=viewW,h=viewH;
 const cap=soft?(quality===1?520000:quality===2?1650000:960000):quality===1?1024000:quality===2?5800000:motor.low?1640000:3300000;
 const speedMode=soft||quality===1||profile===2?2:profile===1||motor.low?1:0;
 const movingCap=soft?151000:mobileLayout()&&quality!==2?(speedMode===2?368000:profile===1?516000:755000):quality===1?572000:speedMode===2?640000:speedMode===1?963000:quality===2?2240000:1660000;
 const full=Math.min(Math.max(devicePixelRatio,1.14),Math.sqrt(cap/w/h));
 const sc=active?Math.min(full,Math.sqrt(movingCap/w/h)):full;
 const q=motor.draw(camera,Math.max(1,Math.round(w*sc)),Math.max(1,Math.round(h*sc)),pick,!active,
  Math.max(1,Math.round(w*full)),Math.max(1,Math.round(h*full)),active?(speedMode===2?2:1):0);localId=q.near;
 if(q.fresh)detect(q.id,q.actor);
 syncFilm();
 if(live?.kind==='art'){
  const info=$('#artSignal'),full=cv.dataset.high===live.k&&cv.dataset.level==='original';
  const label=full?cv.dataset.paper:motor.previewOnly.has(live.k)?'预览 · 细看可重试':'预览';
  if(info.textContent!==label){info.textContent=label;info.classList.toggle('loaded',full)}
 }
 const time=performance.now();
 if(!active||time-lastHUD>48||zone<0){hud();lastHUD=time}
 cv.dataset.samples=q.probes;
 if(!desk.hidden&&(!active||time-controlsRead>250)){telemetry();controlsRead=time}
 dirty=false;force=false;cv.dataset.view=localId;
}
function inspect(mouse=false){if(!ready||mode||watching>=0)return;render(true,false);
 if(mouse&&live?.index>=500){toast('按 E 进入监控视角');return}
 if(live?.kind==='device')operate(live.index);else if(live)reader(live);else toast('请对准展品、门窗、灯具或屏幕后按 E')}
let lockedAt=-1e4,pendingLock=false;
function lockFailed(){
 if(!pendingLock)return;pendingLock=false;
 if(!mode&&watching<0&&desk.hidden)toast('鼠标未锁定，稍后单击画面重试，或拖动环视')
}
function lockMouse(){
 if(mode||watching>=0||!desk.hidden||document.hidden||document.pointerLockElement||pendingLock)return;
 cv.focus({preventScroll:true});
 if(!cv.requestPointerLock)return toast('请按住鼠标拖动环视');
 pendingLock=true;
 try{const r=cv.requestPointerLock();r?.catch(lockFailed)}catch{lockFailed()}
}
document.addEventListener('pointerlockerror',lockFailed);
document.addEventListener('pointerlockchange',()=>{
 pendingLock=false;lock=document.pointerLockElement===cv;stop();
 if(lock&&(mode||watching>=0||!desk.hidden)){document.exitPointerLock();return}
 if(lock)lockedAt=performance.now();
 if(!mode&&lock){$('#guide').innerHTML='<span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 行走</span><i></i><span><kbd>Shift</kbd> 加速</span><i></i><span><kbd>E</kbd> 细看</span><i></i><span><kbd>Esc</kbd> 释放鼠标</span>'}
 else $('#guide').innerHTML=guide
});
const guide=$('#guide').innerHTML;
cv.oncontextmenu=e=>e.preventDefault();
cv.onpointerdown=e=>{
 if(mode||!ready)return;
 if(e.pointerType==='touch'){
  const left=pointX16(e)<Math.min(viewW*.42,295)&&pointY16(e)>viewH*.54;
  if(left&&floatingPad&&!walkingFinger&&desk.hidden&&watching<0&&!scope&&!rolling&&mobileLayout())return beginMove(e);
  return beginLook(e)
 }
 cv.focus({preventScroll:true});
 if(e.button===2){focus=true;dirty=true;return}
 if(e.button!==0)return;
 if(document.pointerLockElement===cv){
  // The grabbing gesture must never activate an object. Cameras require E or the HUD button.
  if(live&&performance.now()-lockedAt>280&&desk.hidden)inspect(true);
  return
 }
 cv.setPointerCapture(e.pointerId);
 drag={id:e.pointerId,x:pointX16(e),y:pointY16(e),dist:0}
};
cv.onpointermove=e=>{
 if(e.pointerType==='touch')return lookMove(e);
 if(mode||!ready)return;
 if(document.pointerLockElement===cv){lookDelta16(e.movementX,e.movementY);return}
 if(!drag||drag.id!==e.pointerId)return;
 let dx=pointX16(e)-drag.x,dy=pointY16(e)-drag.y;
 drag.dist+=Math.hypot(dx,dy);drag.x=pointX16(e);drag.y=pointY16(e);
 rotate(dx,dy,lookGain*2.3/Math.min(viewW,viewH))
};
cv.onpointerup=e=>{
 if(e.pointerType==='touch')return endLook(e);
 if(e.button===2){focus=false;dirty=true;return}
 if(!drag||drag.id!==e.pointerId||mode)return;
 const tap=drag.dist<5;drag=null;
 if(tap&&watching<0&&!scope){
  if(e.pointerType==='mouse'&&desk.hidden){lockMouse();return}
  const part=motor.at(pointX16(e)/viewW,pointY16(e)/viewH);
  if(withinReach(part))return operate(part);
 }
};
cv.onpointercancel=e=>{if(e.pointerType==='touch')return endLook(e);drag=null;focus=false;dirty=true};
cv.onwheel=e=>{e.preventDefault();framing=null;zoom=lim(zoom*Math.exp(-e.deltaY*.00153),.82,5);dirty=true};
// Capture each thumb independently. Only a short, stationary tap on the scene
// may pick an item. A pinch, a cancelled gesture or the end of a run never picks.
const pad=$('#touchMove'),nub=pad.querySelector('span'),paceKey=$('#cruise'),fingers=new Map();
let walkingFinger=null,autoRun=false,rapidPad=false,aimFinger=null,blockedFor=0;
const actionKeys=[...document.querySelectorAll('#touchBtns button')];
// Scene touches take part in a pinch. Each action button can have a different
// pointer, independently of the stick or the number of fingers on the canvas.
function sceneTouches(){return [...fingers.values()].filter(p=>!p.control)}
function sizePad(){
 const root=document.documentElement;
 root.style.setProperty('--wheel',Math.round(114*moveSize)+'px');
 root.style.setProperty('--key-opacity',hudOpacity);
 document.body.classList.toggle('spreadKeys',spreadKeys);
 document.body.classList.toggle('keyLabels',keyLabels)
}
sizePad();
function cruise(on){
 if(on===autoRun)return;
 if(on&&viewHeight<1.08)crouch();
 autoRun=on;blockedFor=0;
 paceKey.setAttribute('aria-pressed',String(on));
 paceKey.querySelector('b').textContent=on?'停止':'自动跑';
 paceKey.setAttribute('aria-label',on?'停止自动跑':'自动跑');
 paceKey.querySelector('use').setAttribute('href',on?'#halt12':'#dash12');
 if(on)leaving=0;
 dirty=true
}
function endMove(cancel=false){
 if(!walkingFinger)return;
 joystickUp=(!cancel&&stick[1]<-.34)?performance.now():-1e4;
 walkingFinger=null;rapidPad=padBoost=false;stick=[0,0];
 pad.style.transform=nub.style.transform='';pad.classList.remove('boost','held','tilt')
}
function resetThumbs(){
 endMove(true);cruise(false);fingers.clear();aimFinger=null;focus=false;
 for(const el of actionKeys)el.classList.remove('held')
}
function drive(e){
 const p=walkingFinger;
 if(p?.id!==e.pointerId)return;
 const dx=pointX16(e)-p.x,dy=pointY16(e)-p.y,dist=Math.hypot(dx,dy);
 // Around the centre, thumb wobble should neither move nor steer the player.
 if(dist>6)p.tap=false;
 const gain=lim((dist/p.r-.115)/.885,0,1),dir=gain/Math.max(.001,dist);
 const forward=dy<0&&Math.abs(dx)<-dy*.16;
 stick=forward?[0,-gain]:[dx*dir,dy*dir];
 if(dy>0)rapidPad=false;
 padBoost=stick[1]<-.55&&(rapidPad||-dy>p.r*(padBoost?1.09:1.54));
 pad.classList.toggle('boost',padBoost);
 pad.classList.toggle('tilt',gain>.05);
 if(gain>.05)pad.style.setProperty('--angle',Math.atan2(dx,-dy)+'rad');
 const t=Math.min(1,p.r/Math.max(.001,dist));
 nub.style.transform='translate3d('+dx*t+'px,'+dy*t+'px,0)';
 if(gain>0){leaving=0;framing=null}
}
function beginMove(e){
 if(walkingFinger||watching>=0||!ready||mode||!desk.hidden)return;
 e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);
 const wasAuto=autoRun;
 cruise(false);for(const finger of fingers.values())finger.noTap=true;
 const rect=rect16(pad),cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;
 const outside=e.currentTarget===cv;
 let x=cx,y=cy;
 if(floatingPad&&(outside||Math.hypot(pointX16(e)-cx,pointY16(e)-cy)<rect.width*.32)){
  x=pointX16(e);y=pointY16(e);
  pad.style.transform='translate3d('+(x-cx)+'px,'+(y-cy)+'px,0)'
 }
 rapidPad=performance.now()-joystickUp<300;
 walkingFinger={id:e.pointerId,x,y,r:rect.width*.316,tap:outside&&!fingers.size&&!wasAuto,at:performance.now()};pad.classList.add('held');drive(e)
}
function beginLook(e,control=''){
 if(fingers.has(e.pointerId))return false;
 if(control){
  for(const finger of fingers.values())if(finger.control===control)return false
 }else if(sceneTouches().length>=2)return false;
 e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);
 const x=pointX16(e),y=pointY16(e);
 if(walkingFinger)walkingFinger.tap=false;
 const p={x,y,sx:x,sy:y,at:performance.now(),control,moved:false,noTap:!!walkingFinger||!!control};
 if(fingers.size)for(const q of fingers.values())p.noTap=q.noTap=true;
 fingers.set(e.pointerId,p);return true
}
function lookMove(e){
 if(e.pointerId===walkingFinger?.id)return drive(e);
 const p=fingers.get(e.pointerId);if(!p||mode)return;
 const x=pointX16(e),y=pointY16(e),dx=x-p.x,dy=y-p.y;
 if(fingers.size>1){
  const scene=sceneTouches();
  // When the free thumb is steering, running a finger over a button must not add
  // a second yaw delta. A single action key can still be dragged to turn.
  if(p.control&&(scene.length||[...fingers.values()].some(q=>q!==p&&q.steering))){
   if(Math.hypot(x-p.sx,y-p.sy)>5)p.moved=true;
   p.x=x;p.y=y;return
  }
  if(!p.control&&scene.length===2){
   const other=scene.find(q=>q!==p);
   const from=Math.max(18,Math.hypot(other.x-p.x,other.y-p.y));
   const to=Math.max(18,Math.hypot(other.x-x,other.y-y));
   zoom=lim(zoom*to/from,scope||watching>=0?1:Math.min(.82,zoom),5);
   framing=null;dirty=true;lastMove=performance.now();
   p.moved=true;p.x=x;p.y=y;return
  }
 }
 if(!p.moved&&Math.hypot(x-p.sx,y-p.sy)<(p.control?3:5))return;
 p.moved=true;p.x=x;p.y=y;
 if(p.control)p.steering=true;
 if(!p.control&&aimFinger!=null){const aim=fingers.get(aimFinger);if(aim)aim.moved=true}
 // Constant angular sensitivity at a given field of view, including after rotating the phone.
 const rate=lookGain*2.05/lim(Math.min(viewW,viewH),320,600);
 rotate(dx,dy*.86,rate*(focus?.54:1))
}
function endLook(e){
 const cancel=e.type!=='pointerup';
 if(e.pointerId===walkingFinger?.id){
  const p=walkingFinger;
  endMove(cancel);
  if(!cancel&&p.tap&&performance.now()-p.at<360&&Math.hypot(pointX16(e)-p.x,pointY16(e)-p.y)<7)pickTap(e);
  return
 }
 const p=fingers.get(e.pointerId);if(!p)return;
 fingers.delete(e.pointerId);
 if(p.control){
  e.currentTarget.classList.remove('held');
  if(p.control==='zoom'&&aimFinger===e.pointerId){
   focus=false;aimFinger=null;dirty=true;
   if(!cancel&&!p.moved&&performance.now()-p.at<265)action('zoom')
  }
  return
 }
 if(mode||cancel||p.noTap||p.moved||!ready||watching>=0||scope||!desk.hidden||performance.now()-p.at>460||
    Math.hypot(pointX16(e)-p.sx,pointY16(e)-p.sy)>7)return;
 if(rolling&&mobileLayout()&&document.body.classList.contains('filmClear')){showFilmUI();return}
 if(autoRun){cruise(false);return}
 pickTap(e)
}
function pickTap(e){
 if(mode||watching>=0||!ready||scope||!desk.hidden)return;
 const x=pointX16(e),y=pointY16(e),u=x/viewW,v=y/viewH;
 const hit=motor.at(u,v,true);
 if(!hit.id&&!hit.actor)hit.actor=openingAt(u,v);
 if(withinReach(hit.actor))return operate(hit.actor);
 const chair=chairChoice(hit.id);if(chair)return sit(chair.index-300);
 const obj=itemInReach(hit.id);
 if(obj)return reader(obj);
 // Keep the reticle shortcut for controls, never snap a missed tap to nearby print.
 if(live&&live.kind!=='label'&&live.kind!=='art'&&Math.hypot(x-viewW/2,y-viewH/2)<19)inspect()
}
pad.onpointerdown=beginMove;pad.onpointermove=drive;
pad.onpointercancel=pad.onpointerup=pad.onlostpointercapture=endLook;
cv.onlostpointercapture=endLook;
// Fire on press, not after lifting the thumb. The same thumb can continue
// dragging to turn in the air, or hold the magnifier to aim then release it.
for(const btn of actionKeys){
 let lastPress=-1e4;
 btn.onpointerdown=e=>{
  if(e.pointerType!=='touch'||mode||!ready||watching>=0||scope||!desk.hidden)return;
  lastPress=performance.now();
  const a=btn.dataset.act;
  if(!beginLook(e,a))return;
  btn.classList.add('held');
  if(a==='zoom'){aimFinger=e.pointerId;focus=true;dirty=true}
  else action(a)
 };
 btn.onpointermove=lookMove;
 btn.onpointerup=btn.onpointercancel=btn.onlostpointercapture=endLook;
 btn.onclick=e=>{if(e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents||(e.detail&&performance.now()-lastPress<1000))e.stopPropagation()}
}
window.addEventListener('blur',stop);
window.addEventListener('resize',()=>{
 resetThumbs();drag=null;if(rolling)showFilmUI();if(framing&&watching<0&&!scope)fitFrame();
 dirty=true;force=true;if(mode==='map')drawMap()
});

document.addEventListener('visibilitychange',()=>{stop();dirty=true});
const labelNames={art:'书画与陈列',label:'作品展签',stone:'门前石刻',seat:'椅背纸签'};
function catalogueMatch(item,terms){
 if(!terms.length)return true;
 const work=item.kind==='art'?art(item.k):null,g=work?.guide;
 const words=[title(item),work?.alias,item.k,names[area(item.pos[2])]];
 if(g)words.push(work.note,g.date,g.kind,g.seals,g.book,g.context);
 const index=words.join(' ').toLowerCase();
 return terms.every(t=>index.includes(t))
}
function subset(){
 const terms=query.toLowerCase().split(/\s+/).filter(Boolean);
 return items.filter(a=>a.kind===cat&&catalogueMatch(a,terms)).sort((a,b)=>cat==='seat'||cat==='stone'?a.k.localeCompare(b.k):b.pos[2]-a.pos[2])
}
let photoTicker=null;
function open(m,t,html){
 if(!mode)browseLocked=document.pointerLockElement===cv;
 readSnapshot=null;
 if(rolling)reel.pause();
 photoTicker=null;
 if(watching>=0)leaveFeed();
 if(!desk.hidden)showDesk(false);
 stop();if(document.pointerLockElement)document.exitPointerLock();
 const fromPrefs=m==='help'&&mode==='settings';
 $('#return').dataset.back=fromPrefs?'settings':'';
 mode=m;syncFilm();panel.hidden=false;panel.dataset.mode=m;$('#panel h1').textContent=t;
 $('#return span').textContent=fromPrefs?'返回设置':m==='read'&&fromGallery?'返回图录':'返回漫游';
 $('#return').setAttribute('aria-label',$('#return span').textContent);body.innerHTML=html;body.scrollTop=0;panel.focus({preventScroll:true})
}
function resume(){
 photoTicker=null;
 stance();
 mode='';syncFilm();panel.hidden=true;body.replaceChildren();cv.focus({preventScroll:true});fromGallery=false;force=dirty=true;readSnapshot=null;cur=null;
}
function back(){
 if(mode==='help'&&$('#return').dataset.back==='settings')settingsMenu();
 else if(mode==='read'&&fromGallery)gallery(true);else resume()
}
// The oblique presentation and the overview share exactly the same mesh VAOs.
const miniSheet=document.createElement('canvas'),wideSheet=document.createElement('canvas');
let miniClock=-1e5,miniAim='',wideVersion='',mapMode='scene',sectionNo=0,lastRecords='',lastZones='',wideWait=false;
function applyPixels(c,pic){
 if(c.width!==pic.width||c.height!==pic.height){c.width=pic.width;c.height=pic.height}
 c.getContext('2d').putImageData(pic,0,0);c.dataset.ok='1'
}
function doorStamp(){
 const a=room.angles;return [a[7],a[207],a[215],a[223]].map(n=>Math.round(24*n)).join('/')
}
function radar(){
 const c=$('#radar');if(!picked3D||cv.dataset.flatPlan){mapDraw(c,true);return}
 const now=performance.now();
 const sig=[camera.yaw.toFixed(2),camera.eye[0].toFixed(2),camera.eye[2].toFixed(2),motor.travel.size,motor.scenery.size,doorStamp()].join('/');
 if(sig===miniAim&&miniSheet.dataset.ok){paintRadar();return}
 if(!miniSheet.dataset.ok)mapDraw(c,true);
 if(now-miniClock<(soft?230:motor.low?113:75)&&wasMoving)return;
 const sent=motor.cartography(false,camera.eye,camera.yaw,pic=>{
  if(!pic){miniAim='';return}
  applyPixels(miniSheet,pic);if(picked3D)paintRadar()
 });
 if(sent){miniClock=now;miniAim=sig}
}
function paintRadar(){
 const c=$('#radar'),g=c.getContext('2d'),w=c.width,h=c.height;
 g.resetTransform();g.clearRect(0,0,w,h);g.save();g.translate(w/2,h/2);
 g.beginPath();g.arc(0,0,152,0,2*pi);g.clip();
 g.drawImage(miniSheet,-160,-160,320,320);
 const edge=g.createRadialGradient(0,0,38,0,0,155);edge.addColorStop(0,'#101f2b00');edge.addColorStop(1,'#030c1375');g.fillStyle=edge;g.fillRect(-160,-160,320,320);
 g.translate(0,16.8);
 const arc=lim(Math.atan(camera.tan*viewW/viewH),.2,1.22);
 let f=g.createRadialGradient(0,0,0,0,0,138);
 f.addColorStop(0,'#fff2b990');f.addColorStop(1,'#fff2b901');g.fillStyle=f;
 g.beginPath();g.moveTo(0,0);g.arc(0,0,143,-pi*.5-arc,-pi*.5+arc);g.closePath();g.fill();
 g.beginPath();g.moveTo(0,-22);g.lineTo(14,16);g.lineTo(0,10);g.lineTo(-14,16);g.closePath();
 g.fillStyle='#ffe5a4';g.strokeStyle='#3e2a1e';g.lineWidth=3;g.stroke();g.fill();
 g.restore();g.save();g.translate(160,160);g.rotate(-camera.yaw);g.lineWidth=2.2;g.strokeStyle='#e0eee99e';
 g.beginPath();g.arc(0,0,153,0,2*pi);g.stroke();
 for(let i=0;i<36;i++){g.fillStyle=i%9?'#edf5f399':'#fff7da';g.fillRect(-1,-151,2,i%9?5:12);g.rotate(pi/18)}
 g.fillStyle='#a2fff0';g.beginPath();g.moveTo(-9,-149);g.lineTo(9,-149);g.lineTo(0,-137);g.fill();g.restore()
}
const memberships=new Map();
function registerRegions(){
 const trees=Object.keys(CAMPUS.models).filter(k=>k.startsWith('tree'));
 const garden=[[],[],[]];
 for(const id of trees){
  const m=CAMPUS.models[id],z=m.lo[2]+m.span[2]*.5;
  if(z>54||z< -2)continue;
  garden[z>41?0:z>=11?1:2].push(id)
 }
 sectors[6]=['ywalk','yfa','ybeam','ygate','yfloor',...garden[0]];
 sectors[7]=['ywalk','ysport','yfloor','yfa',...garden[1]];
 sectors[8]=['ydrain','ywalk','yfloor','yfa',...garden[2]];
 for(const [i,keys]of sectors.entries())for(const k of keys){
  if(!memberships.has(k))memberships.set(k,[]);memberships.get(k).push(i)
 }
}
registerRegions();
function resident(id){return motor.travel.has(id)||motor.scenery.has(id)}
function level(i){
 const keys=sectors[i],missing=keys.filter(id=>!resident(id));
 const full=keys.length-missing.length,base=full+missing.filter(id=>resident('mini'+id)).length;
 const faults=missing.filter(id=>flow.failed(id)||flow.failed('mini'+id)&&!resident('mini'+id));
 const busy=missing.some(id=>motor.todo.has(id)||motor.priority.has(id)||motor.todo.has('mini'+id));
 const total=keys.length,percent=Math.floor(full*100/total),available=Math.floor(base*100/total);
 const state=faults.length?'fault':full===total?'fine':busy?'fetch':base===total?'base':base?'some':'none';
 const stage={fault:'需重试',fine:'精细',fetch:'载入中',base:'基础',some:'部分',none:'未载入'}[state];
 return {full,base,total,percent,available,stage,state,missing,faults,busy}
}
function regionOf(id){
 const k=id.replace(/^mini/,'').replace(/^detail/,'tree');
 if(memberships.has(k))return memberships.get(k).map(i=>names[i]).join('、');
 const p=MUSEUM.stations.find(q=>id==='z'+q.id||id==='light'+q.id);
 if(p)return names[area(-p.pos[1])];
 const it=by(id.replace(/^(art|original|frame|mini|label|smalllabel)/,'').replace(/_2$/,''))||by(id.replace(/^(card|back|smallseat)/,''),'seat');
 return it?names[area(it.pos[2])]:(id.startsWith('y')?'庭院':'公共资源')
}
const color8={fine:'#91eddb',fetch:'#86cafa',base:'#ecd394',some:'#ddaa73',fault:'#ff9a82',none:'#94a6ad'};
const regionRects=[[0,45.06,8.62,49.55],[0,40.9,8.62,45.06],[0,26,8.62,40.9],[0,17.68,8.62,26],[0,7.12,8.62,17.68],[0,.02,8.62,7.12],[8.62,47.25,32.5,52.66],[8.62,11,32.5,47.25],[8.62,-.2,32.5,11]];
function annotatePlan(ctx,w,h){
 const scale=w/57,H=x=>h/2+(x-14.65)*scale,W=z=>w/2+(26.2-z)*scale;
 const paint=(x,z,a,b,no)=>{
  const item=level(no),tint=color8[item.state];
  const left=W(b),top=H(x),dx=W(z)-left,dy=H(a)-top;
  const hot=no===sectionNo;
  ctx.strokeStyle=hot?'#fff6d8':tint+'bd';ctx.lineWidth=hot?6:3;
  ctx.fillStyle=tint+(hot?'42':'21');ctx.fillRect(left,top,dx,dy);ctx.strokeRect(left+4,top+4,dx-8,dy-8);
  const u=left+dx*.5,v=top+dy*.5;
  const small=viewW<860;
  ctx.save();ctx.translate(u,v);ctx.scale(small?1.02:1,small?1.42:1);ctx.translate(-u,-v);
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle='#0a1a21ee';ctx.beginPath();ctx.roundRect(u-72,v-60,144,120,14);ctx.fill();
  ctx.fillStyle=tint;ctx.font=small?'bold 53px Arial':'bold 40px Arial';ctx.fillText(two(no+1),u,v-29);
  ctx.font=small?'bold 49px Arial':'bold 33px Arial';ctx.fillText(item.percent+'%',u,v+15);
  ctx.fillStyle='#455759';ctx.fillRect(u-51,v+40,102,7);ctx.fillStyle=tint;ctx.fillRect(u-51,v+40,1.02*item.percent,7);ctx.restore()
 };
 regionRects.forEach((r,i)=>paint(...r,i));
}
function drawMap(){
 const c=$('#blueprint');if(!c)return;
 const w=c.width,h=c.height,ctx=c.getContext('2d');
 if(mapMode==='flat'||!wideSheet.dataset.ok)mapDraw(c,false);
 else{ctx.resetTransform();ctx.clearRect(0,0,w,h);ctx.drawImage(wideSheet,0,0,w,h)}
 const scale=w/57,H=x=>h/2+(x-14.65)*scale,W=z=>w/2+(26.2-z)*scale;
 if(mapMode==='load')annotatePlan(ctx,w,h);
 else if(mapMode==='scene'&&wideSheet.dataset.ok){
  for(const [i,r]of regionRects.entries()){
   const [x,z,a,b]=r,u=W((z+b)/2),v=H((x+a)/2);
   ctx.fillStyle=i===zone?'#9febd9':'#102027de';ctx.lineWidth=3;ctx.strokeStyle='#f5efda';ctx.beginPath();ctx.arc(u,v,viewW<860?62:40,0,2*pi);ctx.fill();ctx.stroke();
   ctx.fillStyle=i===zone?'#0c262c':'#fff8df';ctx.font=viewW<860?'bold 56px Arial':'bold 36px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(two(i+1),u,v+1)
  }
 }
 if((mapMode!=='flat'&&wideSheet.dataset.ok||mapMode==='load')&&!(mapMode==='load'&&regionRects.some(([a,b,d,f])=>Math.abs(camera.eye[0]-(a+d)*.5)<2.42&&Math.abs(camera.eye[2]-(b+f)*.5)<2.53))){
  ctx.save();ctx.translate(W(camera.eye[2]),H(camera.eye[0]));ctx.rotate(camera.yaw+pi/2);
  if(viewW<860)ctx.scale(1.42,1.42);
  ctx.lineWidth=6;ctx.strokeStyle='#102328';ctx.fillStyle='#ffd794';ctx.beginPath();ctx.moveTo(0,-39);ctx.lineTo(24,26);ctx.lineTo(0,17);ctx.lineTo(-24,26);ctx.closePath();ctx.stroke();ctx.fill();ctx.restore()
 }
}
function chartAtlas(){
 if(mode!=='map'||mapMode==='flat'||mapMode==='jobs')return;
 if(cv.dataset.flatPlan){if(mapMode==='scene')$('.chartLabel').textContent='设备兼容模式 · 平面导览';return}
 const sig=motor.travel.size+'-'+motor.scenery.size+'-'+doorStamp();
 if(sig===wideVersion||wideWait)return;
 wideWait=motor.cartography(true,camera.eye,0,pic=>{
  wideWait=false;if(!pic)return;
  applyPixels(wideSheet,pic);wideVersion=sig;if(mode==='map')drawMap()
 })
}
function resourceRows(s){
 const rows=s.issues.map(a=>'<article class="faultRow"><div><strong>'+safeText(a.group)+'</strong><small>'+safeText(regionOf(a.key))+'　·　'+safeText(a.key)+'　·　第 '+a.attempt+' 次</small><p>'+safeText(a.cause)+'</p><small>'+safeText(a.file)+'</small></div>'+button('retry.'+a.key,'重试')+'</article>');
 for(const q of s.active.slice(0,9)){
  const sec=Math.floor((s.now-q.mark)/1000),wait=sec>=4&&q.phase==='net';
  rows.push('<article><div><strong>'+safeText(q.group)+'</strong><small>'+safeText(regionOf(q.key))+' · '+safeText(q.key)+'</small><p>'+(wait?'等待 '+sec+' 秒':q.phase==='retry'?'自动重试 '+q.attempt+'/3':q.phase==='check'?'校验中':q.phase==='cache'?'读取本地缓存':flow.format(q.received)+' / '+flow.format(q.len))+'</p><meter min="0" max="'+q.len+'" value="'+q.received+'"></meter></div>'+(wait?button('retry.'+q.key,'重新连接'):'')+'</article>')
 }
 for(const id of s.building)rows.push('<article><div><strong>'+esc(flow.label(id))+'</strong><small>'+esc(regionOf(id))+' · '+esc(id)+'</small><p>组装场景中</p></div></article>');
 if(!rows.length)rows.push('<div class="allClear">当前没有失败或下载中的资源</div>');
 return rows.join('')
}
const safeText=esc;
function drawNetwork(s){
 const block=$('#atlasLive');if(!block)return;
 const put=(id,v)=>{const el=$(id);if(el&&el.textContent!==v)el.textContent=v};
 put('#lastRate',s.speed);put('#lastNet',s.net);put('#lastLocal',s.local.found);put('#numErrors',s.issues.length?'失败 '+s.issues.length+' 项':s.active.length?s.active.length+' 项进行中':s.building.length?'组装中':'已就绪');
 const records=$('#packets');
 const tab=$('#jobTab');
 if(tab){tab.textContent='传输明细'+(s.issues.length?' · '+s.issues.length:'');tab.classList.toggle('hasError',s.issues.length>0)}
 if(records){
  const content=resourceRows(s);if(lastRecords!==content&&!records.matches(':active')){records.innerHTML=lastRecords=content}
  $('#tryAll').hidden=!s.issues.length;
  const recent=[...flow.ledger.values()].filter(r=>r.state===2).sort((a,b)=>b.mark-a.mark).slice(0,18);
  const log=recent.map(r=>'<div><strong>'+esc(r.group)+'</strong><small>'+esc(r.key)+'</small><b>'+(r.phase==='cache'?'本机':'网络')+'　'+flow.format(r.len)+'</b></div>').join('');
  const list=$('#recent');if(list.dataset.n!==String(s.ready)){list.innerHTML=log;list.dataset.n=s.ready}
 }
 const stream=$('#yardState');
 if(stream&&mapMode==='scene'&&!cv.dataset.flatPlan){
  const count=planObjects.filter(resident).length;
  stream.textContent=count<planObjects.length?'庭院概览　'+count+' / '+planObjects.length:'';
 }
 const stamp=JSON.stringify(sectors.map((_,i)=>{const t=level(i);return t.state+'/'+t.full+'/'+t.base}))+'-'+sectionNo;
 if(stamp!==lastZones){
  lastZones=stamp;
  document.querySelectorAll('[data-cell]').forEach(btn=>{
   const i=+btn.dataset.cell,v=level(i);
   btn.classList.toggle('chosen',i===sectionNo);btn.setAttribute('aria-pressed',String(i===sectionNo));
   btn.style.setProperty('--tone',color8[v.state]);btn.style.setProperty('--pct',v.percent+'%');
   btn.querySelector('em').textContent=v.stage+' · '+v.percent+'%';
   btn.querySelector('b').textContent=v.full+'/'+v.total
  });
  const t=level(sectionNo),ct=$('#piece');
  if(ct){
   const amount=t.missing.reduce((n,k)=>n+flow.fileSize(k),0);
   ct.innerHTML='<strong>'+two(sectionNo+1)+'　'+names[sectionNo]+'</strong><span>可见 '+t.base+'/'+t.total+'　精细 '+t.full+'/'+t.total+'</span>'+
    '<div>'+button('jump.'+sectionNo,'前往这里','goNow')+(t.faults.length?button('openjobs','查看失败项'):t.busy?'<em>载入中…</em>':t.missing.length?button('prefetch.'+sectionNo,'载入精细 · '+flow.format(amount)):'<em>精细已就绪</em>')+'</div>'
  }
  drawMap()
 }
 chartAtlas()
}
window.onStreamChange=s=>{drawNetwork(s);photoTicker?.(s)};
const planObjects=['ysport',...Object.keys(LOW.trees).map(k=>'mini'+k)];
function map(which='scene',keep=false){
 if(!keep)sectionNo=Math.max(0,zone);mapMode=which;lastRecords=lastZones='';
 const job=which==='jobs';
 const bar='<div class="atlasTools"><div class="mapTabs">'+[['scene','实景'],['flat','平面'],['load','加载地图'],['jobs','传输明细']].map(([id,txt])=>'<button data-act="atlas.'+id+'" aria-pressed="'+(which===id)+'" '+(id==='jobs'?'id="jobTab"':'')+'>'+txt+'</button>').join('')+'</div><small>探索足迹　'+two(visited.size)+' / 09</small></div>';
 const head='<section id="atlasLive"><div>下载速度<b id="lastRate"></b></div><div>网络接收<b id="lastNet"></b></div><div>本地复用<b id="lastLocal"></b></div><div>传输状态<b id="numErrors"></b></div></section>';
 const regions='<section class="areaMenu"><div id="piece"></div><section class="regions">'+names.map((n,i)=>'<button data-cell="'+i+'" data-act="region.'+i+'"><small>'+two(i+1)+'</small><span>'+n+'</span><em></em><b></b><i></i></button>').join('')+'</section></section>';
 const view='<div class="mapView"><div class="mapGlass"><canvas id="blueprint" width="2280" height="1656" aria-label="九区展馆地图"></canvas><div class="chartLabel">'+(which==='load'?'精细模型占比　·　当前位置 '+two(Math.max(0,zone)+1):which==='flat'?'平面导览':'三维剖视')+'</div><span id="yardState"></span></div><p>'+(which==='load'?'选区可单独载入精细模型。百分比为已就绪的精细模型组数占比，近看画作和光照按需读取。':'点地图空地落脚，点区域编号直达。数字键 1 – 9 可直达。')+'</p></div>';
 const jobs='<div class="activity"><header><h2>资源传输</h2><button id="tryAll" data-act="retryall">全部重试</button></header><section id="packets"></section><h3>本次已读取</h3><div id="recent"></div></div>';
 open('map','展馆地图','<div class="atlasWrap">'+bar+head+'<section class="atlasColumns">'+(job?jobs:view)+regions+'</section><div class="atlasFoot"><span>小地图</span>'+button('radar.1','实景透视',picked3D?'lit':'')+button('radar.0','平面',!picked3D?'lit':'')+'<small>按 X 切换</small></div></div>');
 if(which==='scene'&&!cv.dataset.flatPlan&&!navigator.connection?.saveData&&navigator.onLine)motor.preload(planObjects);
 drawNetwork(flow.network());drawMap();
 if(job)return;
 $('#blueprint').onclick=e=>{
  let b=rect16(e.currentTarget),z=26.2-(pointX16(e)-b.x-b.width/2)*57/b.width,x=14.65+(pointY16(e)-b.y-b.height/2)*57/b.width;
  let i=regionRects.findIndex(([a,c,d,f])=>which==='load'?x>=a&&x<=d&&z>=c&&z<=f:Math.hypot(x-(a+d)/2,z-(c+f)/2)<(viewW<860?1.84:1.28));
  if(which==='flat'||which==='scene'&&cv.dataset.flatPlan)i=jumps.findIndex((k,i)=>Math.hypot(x-(i?station(k).pos[0]:3.57),z-(i?-station(k).pos[1]:49.08))<.95);
  if(i>=0){sectionNo=i;drawNetwork(flow.network());if(which!=='load')jump(jumps[i]);return}
  if(which==='load')return;
  const [a,d]=free(x,z);
  if(Math.hypot(x-a,z-d)>2.08){$('.mapView p').textContent='这里没有可通行的地面，请换一个落脚点';return}
  relocate(a,d,1.59,camera.yaw,0)
 }
}
function thumb(a){return a.kind==='art'?'mini'+a.k:'small'+a.kind+a.k}
let scroll=0;
function gallery(keep=false){
 if(!keep){scroll=0;query=''}
 open('gallery','馆藏与细节','<div class="inner"><div class="choice">'+Object.keys(labelNames).map(k=>button('cat.'+k,labelNames[k]+'　'+items.filter(a=>a.kind===k).length,cat===k?'active':'')).join('')+'<input placeholder="搜名称、编号、年份或题记" aria-label="检索图录" value="'+esc(query)+'"></div><div class="wall"></div></div>');
 function list(){
  $('.wall').innerHTML=subset().map(a=>button('read.'+a.kind+'.'+a.k,'<div class="mat"><img decoding="async" data-art="'+thumb(a)+'" alt=""></div><small>'+names[area(a.pos[2])]+'　/　'+a.k+(collected.has(code(a))?'　· 已阅':'')+'</small><span>'+esc(title(a))+'</span>')).join('')||'<p class="text">没有匹配的条目</p>';watchGallery()
 }
 list();$('.choice input').oninput=e=>{query=e.target.value.trim();list()};body.scrollTop=scroll
}
let scalePhoto,nativePhoto,widePhoto=false;
function readingNotes(g,note,credit,expanded){
 const text='<p>'+esc(note)+'</p>';
 if(!credit)return text;
 const status='<div id="plateLevel" aria-live="polite">正在准备图像</div>';
 if(!g)return '<div class="plateInfo">'+credit+status+'</div>'+text;
 const printed='《黄苗子卷·'+esc(g.book)+'》第 '+g.page+' 页';
 return '<div class="workReading">'+text+
  '<details class="workSource"'+(expanded?' open':'')+'><summary>图录出处'+(g.seals?'与钤印':'')+'</summary>'+
   '<div>题注　'+printed+' <span class="folio">（PDF 第 '+g.pdf+' 页）</span></div>'+
   (g.seals?'<div>钤印　'+esc(g.seals)+'</div>':'')+
   (g.context?'<div>附记　'+esc(g.context)+'</div>':'')+
   '<div class="plateInfo">'+credit+'</div>'+
  '</details>'+status+'</div>'
}
function reader(o,idx=0,saved=null){
 if(!o)return;
 if(mode!=='read')widePhoto=!!saved?.wide;
 if(mode==='gallery'){fromGallery=true;scroll=body.scrollTop}
 if(!fromGallery){cat=o.kind;query=''}
 cur=o;collected.add(code(o));store();
 let k=o.k,note='',options=[],zoneTxt=names[area(o.pos[2])];
 if(o.kind==='art'){
  const r=art(k);note=r.note||r.basis;const usePlate=!PORTABLE&&flow.canRefine(k)&&!navigator.connection?.saveData;
  options.push(['作品全貌',(usePlate?'original':'art')+k],['带框细看','frame'+k]);
  for(const l of SLIPS.filter(q=>q.key===k||q.key===k+'_2'))options.push([l.key===k?'作品展签':'另一张展签','label'+l.key]);
  const archival=flow.fileSize('archive'+k);
  if(!PORTABLE&&!usePlate)options.push([(archival?'高清图':'原尺寸图')+' · '+flow.size('original'+k),'original'+k]);
  if(archival)options.push(['原尺寸图 · '+flow.size('archive'+k),'archive'+k]);
  if(MUSEUM.plates[k]?.[1])options.splice(1,0,['现场合成','field'+k]);
  else if(MUSEUM.plates[k])options.splice(1,0,['期刊封面','edition'+k]);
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
 if(saved)idx=options.findIndex(([,key])=>key===saved.src);
 if(idx<0||idx>=options.length)idx=0;
 const [label,src]=options[idx],readyTitle=title(o);
 const plate=o.kind==='art',entry=plate&&MUSEUM.plates[k],profile=src.startsWith('archive')||src.startsWith('edition')||src===('art'+k)||src===('original'+k);
 const srcPrinted=entry&&profile&&(entry[1]||src.startsWith('edition'));
 const source=plate?(srcPrinted?entry[0]:src.startsWith('label')?'现场展签':'现场影像重建'):'';
 const guide=plate&&art(k).guide;
 const credit=plate?'<div>图像　'+esc(source)+'</div>'+(srcPrinted?'<div>图版像素　'+entry[2].map(a=>a.join(' × ')).join('　/　')+'</div>':''):'';
 const caption=guide?'<div class="workDate">黄苗子　·　'+esc(guide.date)+'　·　'+esc(guide.kind)+'</div>':'';
 const notes=readingNotes(guide,note,credit,saved?.expandedNotes);
 open('read',labelNames[o.kind],'<div class="reader'+(widePhoto?' expanded':'')+'"><div class="viewer"><div id="paperWaiting"><i></i><b>'+esc(readyTitle)+'</b><span>正在准备图像</span></div><small id="photoStat"><span></span><button hidden></button><i></i></small><img id="photo" hidden alt="">'+button('prev',icon('back'),'pager')+button('next',icon('back'),'pager next')+'<div class="zoomtools">'+button('minus','−')+button('reset','适应窗口')+button('native','1∶1')+button('plus','＋')+'<button class="phoneOnly" data-act="enlarge" aria-label="切换大图和作品信息" aria-pressed="'+widePhoto+'">'+icon('expand')+'</button></div></div><div class="bio"><small>'+zoneTxt+'　 /　 '+k+'</small><h2>'+esc(readyTitle)+'</h2>'+caption+'<div class="switcher">'+options.map(([n],j)=>button('photo.'+j,n,j===idx?'active':'')).join('')+'</div>'+notes+'<div class="tools">'+button('go',icon('pin')+'前往现场','em')+(o.kind==='art'&&shows.some(s=>s.id===k)?button('cast','投到展厅屏幕'):'')+'</div><p class="readerTip">'+(mobileLayout()?'左右滑动换页，双击或双指放大。':'滚轮或双指放大，拖动查看局部。<br>按 ← → 切换，Esc 返回漫游。')+'</p></div></div>');
 const box=$('.viewer'),photoStat=$('#photoStat'),badge=$('#plateLevel');
 let img=$('#photo'),rank=0,scale=1,x=0,y=0,atNative=false,decoded=false;
 const bio=$('.bio');
 // Same positive green excess correction as galleryPaper() in the renderer.
 // Keep the source bitmap and progressive preview intact, even when zooming.
 const comparePaper=srcPrinted&&k==='A00';
 let printColor=!!saved?.printColor;
 function proofColor(){
  if(!comparePaper)return;
  // Keep the translucent frame shadow outside the screen proof.
  const proof=!printColor&&img.hasAttribute('data-foldout');
  img.style.boxShadow=proof?'none':'';
  img.style.filter=proof?'url(#paperA00) drop-shadow(0 8px 11px #0006)':'none';
  paperButton.textContent=printColor?'恢复展厅纸色':'查看折页原色';
  paperButton.title='默认参照现场合成图校正纸色，保留折页原色供对照'
 }
 let paperButton;
 if(comparePaper){
  box.insertAdjacentHTML('beforeend',`<svg width="0" height="0" aria-hidden="true" style="position:absolute;pointer-events:none"><defs>
   <filter id="paperA00" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%">
    <feColorMatrix in="SourceGraphic" values=".45 .55 0 0 0   0 1 0 0 0   -.5 .5 1 0 0   0 0 0 1 0"/>
    <feBlend in2="SourceGraphic" mode="lighten" result="lift"/>
    <feColorMatrix in="SourceGraphic" values="1 1 0 0 0   .42 .58 0 0 0   0 1 1 0 0   0 0 0 1 0"/>
    <feBlend in2="lift" mode="darken"/>
   </filter>
  </defs></svg>`);
  paperButton=document.createElement('button');paperButton.id='foldoutProof';
  paperButton.onclick=()=>{printColor=!printColor;proofColor()};
  bio.querySelector('.switcher').append(paperButton);
  proofColor()
 }
 // Store relative offsets so a phone rotation or a differently sized preview keeps the same detail.
 let pan=saved;
 if(saved){scale=saved.scale;atNative=saved.native;bio.scrollTop=saved.bio}
 readSnapshot=()=>({id:k,wide:widePhoto,src,idx,printColor,scale,native:atNative,dx:pan?.dx??x/(img.clientWidth||1),dy:pan?.dy??y/(img.clientHeight||1),bio:bio.scrollTop,expandedNotes:bio.querySelector(".workSource")?.open,gallery:fromGallery,query,scroll});
 const touches=new Map(),drawing=/^(original|art|archive)/.test(src),id=src.replace(/^(original|art|archive)/,''),hi=src.startsWith('original');
 let decodeNotice='';
 const labelFor=key=>key.startsWith('archive')?'原尺寸图':key.startsWith('original')?(srcPrinted?'图版与装裱':'底图'):key.startsWith('art')?'作品预览':key.startsWith('frame')?'装裱图':key.startsWith('label')?'展签':label;
 const name=labelFor(src);
 const msg=photoStat.querySelector('span'),bar=photoStat.querySelector('i'),reopen=photoStat.querySelector('button');
 function fix(){
  if(scale<=1.001){x=y=0}
  const X=Math.max(0,(img.clientWidth*scale-box.clientWidth*.86)/2),Y=Math.max(0,(img.clientHeight*scale-box.clientHeight*.8)/2);
  x=lim(x,-X,X);y=lim(y,-Y,Y);img.style.transform='translate('+x+'px,'+y+'px) scale('+scale+')'
 }
 scalePhoto=(s,dx=0,dy=0)=>{pan=null;atNative=false;const sc=s?lim(scale*s,1,22):1;x=dx+(x-dx)*sc/scale;y=dy+(y-dy)*sc/scale;scale=sc;fix()};
 nativePhoto=(restore=false)=>{
  if(!restore)pan=null;
  atNative=true;
  if(rank<3)return;
  const ratio=img.naturalWidth/(Math.max(1,img.clientWidth)*Math.max(.5,devicePixelRatio));
  x=y=0;scale=lim(ratio,.2,28);fix()
 };
 function present(node,n,which){
  if(!box.isConnected||n<=rank)return;
  rank=n;node.id='photo';node.setAttribute('aria-label',readyTitle);
  node.dataset.quality=String(n);if(node.tagName==='IMG')node.alt=readyTitle;
  const w=node.naturalWidth||node.width,h=node.naturalHeight||node.height;
  node.style.width='min(92%, '+Math.round(1e4*w/h)/100+'cqh * var(--fit))';
  img.replaceWith(node);img=node;proofColor();fix();
  $('#paperWaiting').hidden=true;
  if(n===3){
   photoStat.hidden=true;msg.textContent='';reopen.hidden=true;photoTicker=null;
   if(atNative)nativePhoto(true)
  }
  if(pan){
   x=pan.dx*img.clientWidth;y=pan.dy*img.clientHeight;fix();
   if(n===3)pan=null
  }
  if(badge)badge.textContent='正在看　'+which+' · '+w+' × '+h+' px';
 }
 function reading(s){
  if(!box.isConnected||rank===3)return;
  const entry=flow.ledger.get(src),f=decodeNotice?{cause:decodeNotice}:s.issues.find(a=>a.key===src),wait=entry?.phase==='net'?Math.floor((s.now-entry.mark)/1000):0;
  const hold=wait>=4&&!f,got=entry?.received||0,len=entry?.len||flow.fileSize(src);
  const pct=Math.floor(100*got/Math.max(1,len));
  const phase=f?f.cause:decoded?'解码中':hold?pct+'% · 等待响应 '+wait+' 秒':entry?.phase==='retry'?'自动重试 '+entry.attempt+'/3':entry?.phase==='net'?pct+'%　'+flow.format(got)+' / '+flow.format(len)+'　'+s.speed:entry?.phase==='check'?'正在校验':entry?.phase==='cache'?'读取本地缓存':'准备中';
  msg.textContent=(rank?'预览中 · ':'')+name+'　'+phase;bar.style.width=(f?100:pct)+'%';
  photoStat.classList.toggle('problem',!!f);photoStat.classList.toggle('indeterminate',!f&&(!got||pct>=100));
  reopen.hidden=!hold&&!f;reopen.textContent=f?'重试'+name:'重新连接';
  if(!rank){
   $('#paperWaiting span').textContent=f?'图像暂不可用':hold?'正在等待图像':'正在准备图像';
   if(badge)badge.textContent=f?'可单独重试'+name:'正在调取'+name
  }
 }
 async function plateRead(key,n){
  if(!box.isConnected)return binary(key);
  if(n===3){decoded=false;decodeNotice='';reading(flow.network())}
  let url;
  try{
   const data=await binary(key);
   if(!box.isConnected||n<=rank)return;
   if(n===3){decoded=true;reading(flow.network())}
   const candidate=new Image();candidate.decoding='async';
   candidate.src=url=URL.createObjectURL(new Blob([data],{type:'image/webp'}));
   await candidate.decode();
   if(!candidate.naturalWidth)throw Error('空图像');
   if(comparePaper&&/^(art|original|archive)A00$/.test(key))candidate.dataset.foldout='';
   if(hi&&key===src&&motor?.previewOnly.delete(id)){dirty=force=true}
   present(candidate,n,n<3?'预览':name)
  }catch(e){
   if(!box.isConnected||n<=rank)return;
   if(url){
    // Viewer-only decode errors belong to this sheet, not the next gallery.
    if(n===3){
     decodeNotice='图片解码失败';
     if(rank<2&&quick&&flow.fileSize(quick)&&!quickStarted){quickStarted=true;plateRead(quick,2)}
    }
   }else flow.issue(key,e,()=>box.isConnected?plateRead(key,n):binary(key));
  }finally{
   if(url)URL.revokeObjectURL(url);
   if(box.isConnected)reading(flow.network())
  }
 }
 photoTicker=reading;
 reopen.onclick=()=>{reopen.hidden=true;if(decodeNotice)plateRead(src,3);else flow.retry(src,()=>plateRead(src,3))};
 if(drawing){
  try{const base=motor?.proof(id);if(base)present(base,1,'展厅预览')}catch{}
 }
 const quick=src.startsWith('archive')?'original'+id:src==='fieldA00'?'frameA00':hi?'art'+id:src.startsWith('label')?'small'+src:src.startsWith('card')?'smallseat'+k:src.startsWith('art')&&!rank?'mini'+id:src.startsWith('stone')&&!idx?thumb(o):'';
 // Start the preview before the larger file. Late responses can only increase detail.
 let quickStarted=false;
 if(quick&&flow.fileSize(quick)&&(!rank||flow.ledger.get(src)?.state!==2)){quickStarted=true;plateRead(quick,2)}
 plateRead(src,3);
 box.onwheel=e=>{e.preventDefault();const r=rect16(box);scalePhoto(Math.exp(-e.deltaY*.0019),pointX16(e)-r.x-r.width/2,pointY16(e)-r.y-r.height/2)};
 let swipe=null,lastTap=null;
 const rel=(x,y)=>{const r=rect16(box);return [x-r.left-r.width/2,y-r.top-r.height/2]};
 box.ondblclick=e=>{if(!e.target.closest('button')&&e.pointerType!=='touch'&&performance.now()-(lastTap?.time??-10000)>480)scalePhoto(scale>1?0:2.5,...rel(pointX16(e),pointY16(e)))};
 box.onpointerdown=e=>{
  if(e.target.closest('button'))return;
  box.setPointerCapture(e.pointerId);
  touches.set(e.pointerId,[pointX16(e),pointY16(e)]);
  swipe=touches.size===1&&e.pointerType==='touch'?{x:pointX16(e),y:pointY16(e),time:performance.now(),zoomed:scale>1.005}:null;
  if(touches.size>1)lastTap=null
 };
 box.onpointermove=e=>{
  const prev=touches.get(e.pointerId);if(!prev)return;
  const a=pointX16(e),b=pointY16(e);
  if(touches.size===2){
   const q=Array.from(touches).find(p=>p[0]!==e.pointerId)[1];
   const factor=Math.hypot(q[0]-a,q[1]-b)/Math.max(1,Math.hypot(q[0]-prev[0],q[1]-prev[1]));
   scalePhoto(factor,...rel((prev[0]+q[0])/2,(prev[1]+q[1])/2));
   x+=(a-prev[0])/2;y+=(b-prev[1])/2;fix()
  }else if(scale>1.005){pan=null;x+=a-prev[0];y+=b-prev[1];fix()}
  touches.set(e.pointerId,[a,b])
 };
 box.onpointerup=box.onpointercancel=box.onlostpointercapture=e=>{
  if(!touches.delete(e.pointerId))return;
  const p=swipe;swipe=null;
  if(!p||e.type!=='pointerup'||touches.size)return;
  const dx=pointX16(e)-p.x,dy=pointY16(e)-p.y,now=performance.now();
  if(!p.zoomed&&Math.abs(dx)>Math.max(52,Math.abs(dy)*1.5)&&now-p.time<730)return cycle(dx<0?1:-1);
  if(Math.hypot(dx,dy)>9||now-p.time>320)return;
  if(lastTap&&now-lastTap.time<310&&Math.hypot(lastTap.x-p.x,lastTap.y-p.y)<26){
   scalePhoto(scale>1?0:2.5,...rel(p.x,p.y));lastTap={...p,time:now,x:-9999}
  }else lastTap=p
 }
}
function cycle(n){const a=subset();reader(a[(a.indexOf(cur)+n+a.length)%a.length])}
function help(){
 const keys=mobileLayout()?[['移动与环视','左手摇杆 · 右手滑动'],['多指配合','移动、转向、跳跃、变焦可同时按'],['按键布局','设置 → 触屏按键'],['冲刺','上推越过摇杆外圈'],['自动前进','点摇杆上方的奔跑图标'],['看画和设备','轻点目标或准星下的提示'],['放大视野','双指开合或按住变焦'],['旋转与全屏','设置 → 画面显示'],['画质与灵敏度','设置 → 画质与视角'],['跳上桌面','向前移动时点跳跃'],['坐下','轻点椅面，拨摇杆起身'],['坐着观影','在报告席坐下后点放映'],['庭院侧门','轻点玻璃门或拉手'],['跳跃转身','按下跳跃后拖动'],['浏览作品','左右滑动 · 双击放大'],['调整手感','设置 → 移动与摇杆'],['开灯、开窗','控制 → 灯光或设备'],['进出馆和放映','探索 → 入馆、出馆或展厅放映']]:[['前后左右','W A S D'],['加速','双击按住 W 或 ↑ / Shift'],['探索工具','T'],['监控视角','瞄准按 E / J'],['投屏后返回原位','退格键'],['介绍片播放或暂停','K'],['从正门进出','End'],['望远镜','O'],['小地图模式','X'],['加载地图','N'],['传输明细','I'],['跳跃上桌','前进时按空格'],['坐下 / 起身','对准椅面按 E / 按 C 或移动'],['坐着观影','在报告席坐下后按 K'],['庭院侧门','对准玻璃或拉手按 E'],['拖动环视','鼠标 / 触屏'],['锁定 / 释放鼠标','单击画面 / Esc'],['转身 / 抬头低头','← → / R V'],['蹲下 / 起身','C'],['升高 / 降低视点','Q / Z'],['变焦 / 临时放大','滚轮 / 右键'],['看展品或操作设备','E'],['场景控制','L'],['随身灯','B'],['地图 / 图录','M / G'],['展馆与庭院','1 – 9'],['隐藏界面 / 全屏','H / F'],['旋转与全屏','设置 → 画面显示'],['画质与灵敏度','设置 → 画质与视角'],['前往内院球台','P'],['回到门口','Home']];
 open('help','操作说明','<div class="inner keys"><small>HUANG MIAOZI ART MUSEUM</small><h2>'+(mobileLayout()?'触屏漫游':'键鼠漫游')+'</h2><dl>'+keys.map(([a,b])=>'<div><dt>'+a+'</dt><dd>'+b+'</dd></div>').join('')+'</dl><p class="text keyboardOnly">按 L 或点右上角的「控制」调节光线或开关设备。点「设置」里的「渲染分析」切换结构视图。按 B 开关随身灯，光束会跟随视线。选「设备」里的「定位」可前往操作点。对准灯具、墙面开关、门窗、空调或屏幕按 E，在触屏上可直接点提示。灯效、开合幅度及回路分配均为模拟。</p><p class="text keyboardOnly">触屏用左侧摇杆移动，在右侧滑动环视。靠近画框、纸签或石刻，点按中央提示即可细看。通过图录可直达各物件。按 7 到回廊，8 到球台，9 到庭院绿岛。外廊及庭院可步行，校舍内部没有拍摄依据。</p><p class="text">在画前停留即可载入细节，数字显示墙上贴图的实际像素。大图及省流模式下，进入细看后可选「原尺寸图」，再点「1∶1」查看像素。底图尺寸指本项目保存的文件，实际细节受拍摄和反光限制。精细画质将加载全精度馆内几何和附近的树冠细节，使用移动网络时请留意流量。</p><p class="text">本馆依照全景影像重建，尺寸与遮挡处为估计。书画、展签及器物按已有现场资料整理。庭院、外廊及对楼可见面来自三维工程。远端校舍仅重建外立面，树木和器械为参考视频拟合。可在图录中查阅单件资料。</p></div>')
}

// The gallery is interactive as soon as it is ready. The portrait hint never owns focus or input.
const welcome=$('#welcome13'),pageRoot=document.documentElement;
const phonePortrait=matchMedia('(orientation: portrait)');
const fullNode=()=>document.fullscreenElement||document.webkitFullscreenElement;
const fullAPI=()=>!!(pageRoot.requestFullscreen&&document.fullscreenEnabled!==false||
 pageRoot.webkitRequestFullscreen&&document.webkitFullscreenEnabled!==false);
const simple=()=>document.body.classList.contains('lite13');
const displayFull=matchMedia('(display-mode: fullscreen)');
const phoneView=()=>touchable&&(mobileLayout()||matchMedia('(any-pointer: coarse)').matches);
const mayTurn=()=>phoneView()&&phonePortrait.matches&&typeof window.screen.orientation?.lock==='function';
let fullPending=false,fullBefore=false,turnTimer=0,heldTurn=false,turnTicket16=0;
let hintTimer17=0;
const hintStore17='hmz:portrait-hint:17';
function dismissTip(){
 clearTimeout(hintTimer17);
 if(welcome.hidden)return;
 const inside=welcome.contains(document.activeElement);
 welcome.hidden=true;
 if(inside&&ready&&!mode)cv.focus({preventScroll:true})
}
function welcomeStart(){
 fullState(false);
 if(document.hidden||!ready||mode||location.hash||visit||rolling||watching>=0||!desk.hidden||
    !phoneView()||viewH<=viewW||viewH<490||fullNode()||displayFull.matches||quarter||simple())return;
 try{if(localStorage.getItem(hintStore17))return}catch{}
 $('#quick17 span').textContent=fullAPI()?'横屏并全屏':'横屏看展';
 welcome.hidden=false;
 try{localStorage.setItem(hintStore17,'1')}catch{}
 hintTimer17=setTimeout(dismissTip,5500)
}
// Every gesture outside the suggestion belongs to the gallery, including the first one.
for(const type of ['pointerdown','wheel','keydown'])document.addEventListener(type,e=>{
 if(welcome.hidden)return;
 if(e.key==='Escape'||!welcome.contains(e.target)&&e.key!=='Tab')dismissTip()
},{capture:true,passive:true});
welcome.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))clearTimeout(hintTimer17)});
welcome.addEventListener('focusout',()=>{if(!welcome.hidden){clearTimeout(hintTimer17);hintTimer17=setTimeout(dismissTip,1600)}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)dismissTip()});
function displayBar17(){
 return '<div id="display17" role="group" aria-label="画面显示">'+
 '<div class="displayName"><strong>画面显示</strong><span id="pose17"></span></div>'+
 '<button id="reset16" data-act="restore17" hidden>'+icon('system16')+'跟随系统</button>'+
 '<button id="wide17" data-act="wide17" hidden>'+icon('expand')+'横屏并全屏</button>'+
 '<div class="displayKeys">'+
 '<button id="left16" data-act="rotate17.left" aria-label="向左旋转 90 度">'+icon('rotate16')+'左转 90°</button>'+
 '<button id="right16" data-act="rotate17.right" aria-label="向右旋转 90 度">'+icon('rotate16')+'右转 90°</button>'+
 '<button id="full" data-act="full">'+icon('expand')+'<span></span></button></div></div>'
}
function syncDisplay17(){
 if(mode!=='settings'||!$('#display17'))return;
 const active=fullNode()===pageRoot,exit=active||simple(),key=$('#full');
 const label=active?'退出全屏':simple()?'恢复界面':fullAPI()?'全屏':'精简界面';
 const turn=['','右转 90°','旋转 180°','左转 90°'][quarter];
 $('#pose17').textContent=(viewH>viewW?'竖屏':'横屏')+(turn?' · '+turn:active?' · 全屏':'');
 $('#reset16').hidden=!quarter&&!heldTurn;
 $('#wide17').hidden=!(viewH>viewW&&phoneView()&&!exit&&fullAPI()&&!quarter&&!heldTurn);
 key.querySelector('span').textContent=label;
 key.querySelector('use').setAttribute('href',exit?'#shrink13':'#expand');
 key.title=label+' F';key.setAttribute('aria-label',label==='全屏'?'进入全屏':label)
}
function fullState(announce=true){
 const active=fullNode()===pageRoot;
 syncDisplay17();
 if(active!==fullBefore){
  if(announce&&ready&&!mode&&!rolling&&watching<0&&desk.hidden)toast(active?'已进入全屏':'已退出全屏',1450);
  fullBefore=active;dirty=force=true
 }
}
function turnPage16(q,notice){
 turnTicket16++;
 dismissTip();stop();
 setAngle16(q);
 // A CSS turn changes the logical viewport without resizing the browser.
 window.dispatchEvent(new Event('resize'));
 camera.tan=(viewW<viewH?.82:.615)/zoom;
 dirty=force=true;
 if(notice)toast(notice,1900)
}
function adjustDisplay17(action,direction){
 if(mode==='settings')resume();
 dismissTip();
 if(action==='full'){full();return}
 if(action==='wide17'){
  if(viewH>viewW&&fullAPI()&&!fullNode()&&!simple())full(true);
  else if(viewH>viewW)turnPage16(1,'已横屏 · 可在「设置」中恢复');
  return
 }
 if(action==='restore17'){releaseTurn();turnPage16(0,'已跟随系统方向');return}
 turnPage16(quarter+(direction==='left'?-1:1),'已旋转 · 在「设置」中调整方向')
}
function respondTurn(){
 if(viewH<=viewW||quarter||fullNode())dismissTip();
 syncDisplay17();
 clearTimeout(turnTimer);
 turnTimer=setTimeout(()=>{
  if(!ready)return;
  dirty=force=true;
  if(framing&&watching<0&&!scope)fitFrame();
  if(mode==='map')drawMap()
 },100)
}
if(phonePortrait.addEventListener)phonePortrait.addEventListener('change',respondTurn);
else phonePortrait.addListener?.(respondTurn);
window.screen.orientation?.addEventListener?.('change',respondTurn);
window.addEventListener('orientationchange',respondTurn);
window.addEventListener('resize',respondTurn);
function releaseTurn(){
 if(heldTurn){heldTurn=false;try{window.screen.orientation.unlock()}catch{}}
}
for(const type of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(type,()=>{
 if(fullNode()!==pageRoot){turnTicket16++;releaseTurn()}
 else dismissTip();
 fullState();respondTurn()
});
displayFull.addEventListener?.('change',()=>{if(displayFull.matches)dismissTip()});
window.addEventListener('pagehide',releaseTurn);
async function full(rotate=false){
 if(fullPending)return;
 dismissTip();
 if(simple()||(!fullNode()&&!fullAPI())){
  document.body.classList.toggle('lite13');fullState(false);
  toast(simple()?'已收起工具栏 · 点「设置」恢复':'已恢复界面',3100);return
 }
 fullPending=true;
 try{
  if(fullNode())await (document.exitFullscreen||document.webkitExitFullscreen).call(document);
  else{
   if(pageRoot.requestFullscreen&&document.fullscreenEnabled!==false)await pageRoot.requestFullscreen({navigationUI:'hide'});
   else await pageRoot.webkitRequestFullscreen();
   fullState();
   if(rotate&&fullNode()===pageRoot&&viewH>viewW){
    fullPending=false;
    const ticket=++turnTicket16;
    const fallback=()=>{
     if(ticket!==turnTicket16||fullNode()!==pageRoot||viewW>=viewH)return;
     turnPage16(1,'已横屏并全屏 · 可在「设置」中恢复')
    };
    if(!mayTurn())fallback();
    else{
     // Some browsers expose lock() but reject it or keep the portrait viewport.
     const timer=setTimeout(fallback,800);
     try{
      await window.screen.orientation.lock('landscape');
      heldTurn=true;
      if(fullNode()!==pageRoot||ticket!==turnTicket16)releaseTurn();
     }catch{clearTimeout(timer);fallback()}
    }
   }
  }
 }catch{
  if(rotate&&viewH>viewW&&!fullNode())turnPage16(1,'已横屏 · 浏览器未允许全屏');
  else toast(fullNode()?'请用系统返回键退出全屏':'浏览器未允许全屏，可在「设置」中重试',3400)
 }finally{fullPending=false;fullState()}
}
function action(command){
 const [a,b,c]=command.split('.');
 if(['movie','reel','definition','sound','detach','stopFilm'].includes(a)){filmAction(a);return}
 switch(a){
 case 'desk':if(ready&&!mode)showDesk(desk.hidden||advanced18());break;
 case 'skip17':dismissTip();break;
 case 'rotate17':case 'restore17':case 'wide17':adjustDisplay17(a,b);break;
 case 'gear':if(mode==='gear')resume();else gearMenu();break;
 case 'settings':if(mode==='settings')resume();else settingsMenu();break;
 case 'advanced':resume();showDesk(true,b);break;
 case 'hand':spreadKeys=b==='1';applyHandSettings();break;
 case 'captions':keyLabels=!keyLabels;applyHandSettings();break;
 case 'defaultHand':spreadKeys=keyLabels=false;hudOpacity=.90;$('#hudOpacity').value=hudOpacity;applyHandSettings();break;
 case 'padMode':floatingPad=b==='1';saveTools();for(const el of document.querySelectorAll('[data-act^="padMode."]'))el.classList.toggle('lit',el.dataset.act===command);break;
 case 'cruise':if(ready&&!mode&&!walkingFinger&&watching<0)cruise(!autoRun);break;
 case 'intro':resume();playIntro(true);break;
 case 'paceSet':{
  $('#pace').value=b==='0'?1:+b/100;if(b==='0'){$('#rush').value=1.9;$('#lookGain').value=1;if($('#moveSize')){$('#moveSize').value=1;action('padMode.1')}}
  $('#pace').oninput();break
 }
 case 'feed':lookThrough(+b);break;
 case 'nextFeed':case 'prevFeed':{const n=customView?4:3;lookThrough((watching+n+(a==='nextFeed'?1:-1))%n);break}
 case 'leaveFeed':leaveFeed(true);break;
 case 'optical':zoom=lim(zoom*(+b?1.35:1/1.35),1,5);dirty=true;break;
 case 'plant':{
  customView=[...camera.eye,camera.yaw,camera.pitch];saveTools();
  const slot=$('.portableCam');
  slot.querySelector('[data-act=plant]').innerHTML=icon('pin')+'更新机位';
  if(!slot.querySelector('[data-act="feed.3"]'))slot.insertAdjacentHTML('beforeend',button('feed.3',icon('view')+'查看机位'));
  $('#camNote18').textContent='已记录当前位置和朝向，走到别处也能回看。';break
 }
 case 'lens':resume();scopeToggle();break;
 case 'light':resume();toggleTorch();break;
 case 'radar':switchMini(+b===1);break;
 case 'traffic':map('jobs');break;
 case 'openjobs':map('jobs',mode==='map');break;
 case 'atlas':map(b,true);break;
 case 'retry':flow.retry(b);drawNetwork(flow.network());break;
 case 'retryall':flow.retryAll();drawNetwork(flow.network());break;
 case 'region':sectionNo=+b;drawNetwork(flow.network());break;
 case 'prefetch':motor.preload(level(+b).missing);drawNetwork(flow.network());break;
 case 'cast':startCast();break;
 case 'castHome':finishCast('home');break;
 case 'castRead':finishCast('read');break;
 case 'castStay':finishCast('stay');break;
 case 'return':back();break;
 case 'close':resume();break;
 case 'map':map();break;
 case 'gallery':gallery();break;
 case 'help':help();break;
 case 'quality':jump('garden');break;
 case 'exit':exitWalk();break;
 case 'inspect':inspect();break;
 case 'read':reader(by(c,b));break;
 case 'cat':cat=b;gallery();break;
 case 'prev':cycle(-1);break;
 case 'next':cycle(1);break;
 case 'photo':reader(cur,+b);break;
 case 'go':face(cur);break;
 case 'enlarge':widePhoto=$('.reader').classList.toggle('expanded');$('.zoomtools [data-act=enlarge]').setAttribute('aria-pressed',String(widePhoto));scalePhoto(1);break;
 case 'native':nativePhoto();break;
 case 'minus':scalePhoto(.67);break;
 case 'plus':scalePhoto(1.55);break;
 case 'reset':scalePhoto(0);break;
 case 'jump':jump(jumps[+b]);break;
 case 'full':adjustDisplay17(a);break;
 case 'leap':leap();break;
 case 'crouch':crouch();break;
 case 'zoom':framing=null;zoom=zoom<1.25?2:zoom<2.5?4:1;dirty=true;break;
 case 'qualitySet':chooseQuality18(+b);break;
 case 'steady':still=!still;dirty=true;syncPrefs18();saveTools();break;
 }
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b){b.blur();action(b.dataset.act)}});
window.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey||!ready||document.fullscreenElement===reel)return;
 if(e.target.closest?.('#cinema input')&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','End','Home','Space'].includes(e.code))return;
 if(visit&&!mode&&watching<0&&!scope&&desk.hidden&&!document.body.classList.contains('quiet')&&
   (e.code==='Backspace'||e.code==='Escape'&&!document.pointerLockElement)&&
   !e.target.closest?.('input,textarea,select,[contenteditable="true"]')){
  e.preventDefault();if(!e.repeat)finishCast('home');return
 }
 if(e.code==='Escape'){
  if((watching>=0||scope)&&!mode&&desk.hidden){leaveFeed();e.preventDefault();return}
  if(!desk.hidden){showDesk(false);e.preventDefault()}else if(mode){e.preventDefault();resume()}else if(!lock){document.body.classList.remove('quiet');zoom=1;dirty=true}
  return
 }
 if(watching>=0&&!['KeyI','KeyN','ArrowLeft','ArrowRight','KeyR','KeyV','KeyJ','Equal','Minus','Digit0','KeyF'].includes(e.code))return;
 if(e.code==='Space'&&!mode&&!['INPUT','SELECT','BUTTON'].includes(e.target.tagName)){e.preventDefault();if(!e.repeat)leap();return}
 if(e.code==='KeyL'&&!e.repeat&&!mode){showDesk(desk.hidden||advanced18());return}
 if(['INPUT','SELECT'].includes(e.target.tagName)&&(!desk.hidden&&/^Arrow|^Home|^End/.test(e.code)||mode))return;
 let k=e.code;
 if(k==='KeyT'&&!e.repeat&&(!mode||mode==='gear')){action('gear');return}
 if(k==='KeyI'&&!e.repeat&&(!mode||mode==='map')){if(mode==='map'&&mapMode==='jobs')resume();else map('jobs');return}
 if(k==='KeyN'&&!e.repeat&&(!mode||mode==='map')){if(mode==='map'&&mapMode==='load')resume();else map('load');return}
 if(mode==='read'&&['ArrowLeft','ArrowRight'].includes(k)){cycle(k==='ArrowLeft'?-1:1);return}
 if(k==='KeyF'&&!e.repeat){e.preventDefault();full();return}
 if((!mode||mode==='map')&&/^Digit[1-9]$/.test(k)){jump(jumps[+k[5]-1]);return}
 if((!mode||mode==='map'||mode==='gallery'||mode==='help')&&!e.repeat){
  const m={KeyM:'map',KeyG:'gallery',Slash:'help',F1:'help'}[k];
  if(m){e.preventDefault();action(mode===m?'close':m);return}
 }
 if(mode)return;
 if(['KeyA','KeyD','KeyW','KeyS','KeyQ','KeyZ','KeyR','KeyV','ShiftLeft','ShiftRight','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(k)){
  if(!e.repeat&&!keys.has(k)&&(k==='KeyW'||k==='ArrowUp'))rushTap(k,performance.now());
  keys.add(k);dirty=true;e.preventDefault();return
 }
 if(e.repeat)return;
 switch(k){
 case 'KeyK':playIntro(!rolling);break;
 case 'KeyB':toggleTorch();if(!desk.hidden)paintDesk(true);break;
  case 'KeyC':crouch();break;
  case 'KeyJ':if(watching>=0)action('nextFeed');else lookThrough(1);break;
  case 'KeyX':switchMini(!picked3D);break;
  case 'KeyO':scopeToggle();break;
 case 'Home':e.preventDefault();jump('entry');break;
 case 'End':e.preventDefault();exitWalk();break;
 case 'KeyE':inspect();break;
 case 'KeyP':action('quality');break;
 case 'KeyH':if(!desk.hidden)showDesk(false);document.body.classList.toggle('quiet');break;
 case 'Digit0':zoom=1;dirty=true;break;
 case 'Equal':zoom=lim(zoom*1.3,.82,5);dirty=true;break;
 case 'Minus':zoom=lim(zoom/1.3,.82,5);dirty=true;break;
 }
});
window.addEventListener('keyup',e=>{keys.delete(e.code);if(e.code===boost)boost=''});
function fallback(e){
 dismissTip();ready=false;desk.hidden=true;$('#cover').hidden=true;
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
  const details=route[0]==='read'&&route.length===3?by(route[2],route[1]):null;
  const restoredCast=showCast(history.state?.hmzCast10);
  if(!restoredCast&&(['screen','film','console','exit'].includes(route[0])||!rejoin())){
   if(details)face(details);
   if(jumps.includes(route[0]))jump(route[0]);
   if(route[0]==='screen'||route[0]==='film')screenView();
   if(route[0]==='console')relocate(3.81,40.445,1.102,pi,-.06);
   if(route[0]==='exit')exitWalk(false);
   if(route[0]==='table')relocate(2.77,15.4,1.53,pi/2,-.56);
   if(route[0]==='chair'){
    const q=plan.chairs[room.furniture.names.indexOf(route[1])];
    if(q){
     const [x,z,r]=q;
     relocate(x-.37*Math.sin(r),z-.37*Math.cos(r),1.53,pi-r,-.74)
    }else relocate(3.081,29.56,1.535,pi,-.75)
   }
   if(route[0]==='side')relocate(6.49,route[1]==='2'?19.995:15.512,1.54,pi/2,-.095);
   if(route[0]==='see'&&by(route[2],route[1]))face(by(route[2],route[1]));
  }
  flow.finish();render(true,false);requestAnimationFrame(frame);
  $('#cover').className='done';setTimeout(()=>$('#cover').hidden=true,500);
  cv.focus({preventScroll:true});document.body.dataset.ready='1';
  if(restoredCast)return;
  if(details)reader(details);
  else if(route[0]==='map')map(['load','flat','jobs'].includes(route[1])?route[1]:'scene');
  welcomeStart();
 }catch(e){fallback(e)}
}
init()
})();

}catch(e){
 console.error('展馆加载失败',e);
 message('未能载入展馆',e.status===403?'资源服务拒绝了访问。请从艺术馆网页直接进入，允许浏览器发送网站来源。':'请检查网络连接。如果使用了限制跨站资源的隐私模式，可使用普通浏览窗口打开。');
}
})();
