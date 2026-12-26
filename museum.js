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
async function request(file){
 const [name,hash,len]=file;
 const url=base+name;
 for(let n=0;n<3;n++){
  const ctl=new AbortController(),cancel=setTimeout(()=>ctl.abort(),Math.max(25000,Math.round(len/95)));
  try{
   const res=await fetch(url,{referrerPolicy:'strict-origin',credentials:'omit',mode:'cors',
    cache:n?'reload':'force-cache',signal:ctl.signal,integrity:'sha256-'+hash});
   if(!res.ok)throw Object.assign(Error('资源未能读取 ('+res.status+')'),{status:res.status});
   const data=new Uint8Array(await res.arrayBuffer());
   if(data.byteLength!==len)throw Error('资源大小有误');
   return data
  }catch(e){
   if(n===2||e.status===403||e.status===404)throw e;
   await sleep((n+1)*600+Math.random()*180);
  }finally{clearTimeout(cancel)}
 }
}
try{
 guide.textContent='读取展馆目录';meter.style.width='3%';
 const compressed=await request(["med6765729bb2c-0817.bin", "pPuyegRXeRQ2TZpE7vN0Pcx+pvdpmGUEKmOW3LA2Jhk=", 121497]);
 const decoded=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
 const data=await new Response(decoded).json();
 const files=data.objects;
 for(const k of ['MUSEUM','SLIPS','CAMPUS','FLOOR','LOW'])window[k]=data[k];
 window.PORTABLE=false;
 window.assetURL=k=>base+files[k][0];
 window.binary=k=>{
  if(!pending.has(k)){
   const p=request(files[k]).finally(()=>pending.delete(k));
   pending.set(k,p);
  }
  return pending.get(k)
 };
 guide.textContent='载入场景';meter.style.width='6%';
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
flat out vec2 info;
void main(){
 vec3 p=origin+xyz*span-eye;float z=dot(p,fw);
 gl_Position=vec4(vec2(dot(p,rt),dot(p,up))/tang,1.00040008*z-.032006401,z);
 N=norm;C=rgb;U=tex*(material>=5.?1./4095.:1.);info=vec2(material,pick);
}`;
const geoF=`#version 300 es
precision highp float;
in vec3 N,C;in vec2 U;
flat in vec2 info;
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
  if(abs(info.y-fullArt)<.2)c=texture(focusArt,(U-crop.xy)/crop.zw,-.26).rgb;
  else c=texture(art,U,-.38).rgb;
 }
 if(m==2)c*=texture(wood,U,-.25).rgb;
 if(m==3)c=texture(slips,U,-.5).rgb;
 if(m==18)c=texture(signs,U,-.15).rgb;
 if(m==4)c*=mix(1.,.56,U.x);
 albedo=vec4(c,info.x/255.);
 normal=vec4(en*.5+.5,info.y/255.,1.);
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
float viewz(vec2 q){return .01600320064/(1.00020004-texture(zTex,q).r);}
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
 if(z>70.){result=vec4(outside(ray),1.);return;}
 vec3 P=eye+ray*z,V=normalize(-ray),N=normalAt(uv);
 if(dot(N,V)<0.)N=-N;
 vec4 base=texture(baseTex,uv);
 int m=int(round(base.a*255.));float sel=texture(normTex,uv).b*255.;
 bool stone=m==4;bool paint=m==1;bool tile=P.y<.014 && P.x>-.01 && P.z>0. && P.x<8.85 && P.z<49.58 && m!=4;
 float rnd=hash(gl_FragCoord.xy);
 // Horizon samples in world units keep contact darkening local at all focal lengths.
 vec2 spiral=vec2(cos(rnd*6.28318),sin(rnd*6.28318));
 float occ=0.;
 for(int i=0;i<9;i++){
  float radius=(float(i)+.85)/9.;
  vec2 delta=spiral*radius*min(.05/(z*tang),px*64.);
  spiral=mat2(-.7374,.6755,-.6755,-.7374)*spiral;
  float nz=viewz(uv+delta);
  vec3 D=ray*(nz-z)+2.*nz*(rt*delta.x*tang.x+up*delta.y*tang.y);
  float dl=length(D);
  occ+=sat((dot(N,D)-min(z*.00032,.0018))/(dl+.0001)-.065)*(1.-smoothstep(.02,.22,dl));
 }
 float ao=max(.48,1.-occ*.136);
 float sun=max(0.,dot(N,normalize(vec3(.72,.54,.49))));
 vec3 c=base.rgb*(.88+.13*N.y+.18*sun);
 if(m>=5){
   c=campus(P,N,V,base.rgb,m,z,ao);
   if(m==16&&P.x>=0. && P.x<8.8 && P.z<49.48)c=mix(c,texture(paving,P.xz/vec2(9.,50.)).rgb,.77);
   result=vec4(c,1.);return;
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
   c=mix(c,I,trust*(P.z>44.? .125:.078));
  }else{
   float avg=dot(base.rgb,vec3(.33));
   float diff=length(I-base.rgb);
   float sim=1.-smoothstep(.165,.58,diff);
   float f=mix(.15,.93,sim);
   if(P.y>3.1)f=.42+.51*sim;
   if(avg<.23)f*=.8;
   if(P.y<.85&&P.y>.02&&P.z<40.7&&P.z>3.85)f*=.64;
   if(P.y>.309&&P.y<.422&&P.z>30.&&P.z<38.&&P.x>1.6&&P.x<6.)f*=.05;
   c=mix(c,I,trust*f);
   if(P.y<.8&&P.y>.3&&N.y>.7&&avg<.47){
    c+=.045*pow(max(0.,dot(reflect(-V,N),normalize(vec3(.5,.8,-.5)))),8.);
   }
  }
 }
 c*=mix(1.,ao,stone?1.0:(tile?.56:.77));
 if(sel>.5&&abs(picked-sel)<.2)c+=vec3(.016,.011,.003);
 c=mix(c,vec3(.77,.739,.69),smoothstep(8.,48.,z)*.17);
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
  for(const k of 'eye fw rt up tang px probe[0] views picked fullArt crop origin span'.split(' '))l[k]=g.getUniformLocation(p,k);
  for(let [k,i] of Object.entries(bindings))g.uniform1i(g.getUniformLocation(p,k),i);
  return l
 }
 const geom=program(geoV,geoF,{art:0,wood:1,slips:2,focusArt:10,signs:13}),shade=program(quad,lighting,{baseTex:3,normTex:4,zTex:5,light:6,shadow:7,paving:11,skyLight:12,campusPrint:13}),aa=program(quad,finish,{col:8});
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
 bind(6,A,g.LINEAR,g.LINEAR_MIPMAP_LINEAR);
 g.texStorage3D(A,4,g.RGBA8,1024,512,cap);
 g.texParameteri(A,g.TEXTURE_MAX_LEVEL,3);
 bind(7,A);
 g.texStorage3D(A,1,g.R16UI,256,1536,cap);
 const def=g.createFramebuffer(),post=g.createFramebuffer();
 let width=0,height=0;
 function resize(w,h){
  if(width===w&&height===h)return;
  cv.width=width=w;cv.height=height=h;
  g.viewport(0,0,w,h);
  for(const slot of [3,4,5,8]){
   const Z=slot==5;
   bind(slot,T,slot==8?g.LINEAR:g.NEAREST);
   g.texImage2D(T,0,Z?g.DEPTH_COMPONENT24:g.RGBA8,w,h,0,Z?g.DEPTH_COMPONENT:g.RGBA,Z?g.UNSIGNED_INT:g.UNSIGNED_BYTE,null);
   g.bindFramebuffer(F,slot===8?post:def);
   g.framebufferTexture2D(F,Z?g.DEPTH_ATTACHMENT:C0+(slot==4?1:0),T,gpu[slot],0);
  }
  g.bindFramebuffer(F,def);g.drawBuffers([C0,C0+1]);
  if(g.checkFramebufferStatus(F)!==g.FRAMEBUFFER_COMPLETE)throw Error('图形缓冲区错误');
 }
 let fullId=0,wanted=0,decoding=false;
 async function detail(index){
  const it=FLOOR.items[index-1];
  if(!it||it.kind!=='art'||!FLOOR.high[it.k])return;
  wanted=index;
  if(fullId===index||decoding)return;
  decoding=true;
  try{
   const key='art'+it.k;
   const raw=await bytes('works/'+key,key);
   const maxSize=low?3968:Math.min(10240,g.getParameter(g.MAX_TEXTURE_SIZE));
   const size=[2400,2400];
   const f=Math.min(1,maxSize/Math.max(...size));
   const opts=f<1?{resizeWidth:Math.round(size[0]*f),resizeHeight:Math.round(size[1]*f),resizeQuality:'high'}:{};
   const bmp=await createImageBitmap(new Blob([raw],{type:'image/webp'}),opts);
   if(index===wanted){
    bind(10,T,g.LINEAR,g.LINEAR_MIPMAP_LINEAR);
    g.texImage2D(T,0,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,bmp);
    g.generateMipmap(T);
    if(an)g.texParameterf(T,an.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(low?2:8,g.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    fullId=index;cv.dataset.high=it.k;invalidate();
   }
   bmp.close()
  }catch(e){console.warn('画面细节未加载',e)}
  finally{decoding=false;if(index!==wanted)detail(wanted)}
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
 async function outdoor(id){
  if(loaded.has(id))return;
  loaded.add(id);
  const key=id.startsWith("mini")?id.slice(4):id;const m=id===key?CAMPUS.models[key]:LOW.trees[key],q=await get(id,'garden/'),w=m.leaf?13:16;
  const {nv,nf,b,lo,span}=m;
  const oldSize=nv*w;
  if(q.length!==oldSize+4*nf)throw Error('外景数据不完整 '+id);
  const vertices=new Uint8Array(nv*20),idx=new Uint32Array(nf);
  let fields=new Uint8Array(16);
  for(let i=0,v=0;i<nv;i++,v+=20){
   for(let j=0;j<w;j++)fields[j]+=q[i+j*nv];
   vertices[v]=fields[0];vertices[v+1]=fields[1];vertices[v+2]=fields[2];vertices[v+3]=fields[3];vertices[v+4]=fields[4];vertices[v+5]=fields[5];
   vertices[v+6]=fields[6];vertices[v+7]=fields[7];vertices[v+8]=fields[8];vertices[v+9]=fields[9];
   vertices[v+10]=fields[10];vertices[v+11]=fields[11];vertices[v+12]=fields[12];
   if(!m.leaf){
    vertices[v+14]=fields[13];vertices[v+15]=fields[15]&15;
    vertices[v+16]=fields[14];vertices[v+17]=fields[15]>>4;
   }
  }
  for(let j=0,cur=0;j<nf;j++){
   let p=j+oldSize;idx[j]=cur+=q[p]|q[p+nf]<<8|q[p+2*nf]<<16|q[p+3*nf]<<24
  }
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
  if(inside||outside||(z<46.2)){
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
   if(loadingCount>=4)break;
   todo.add(id);loadingCount++;
   const plain=id.replace(/^mini/,'');
   (FLOOR.meshes[plain]?mesh(id):outdoor(id)).catch(e=>{console.warn('部分模型未加载',e);const hint=document.getElementById('toast');hint.textContent='部分模型未能下载，请检查资源连接后刷新';hint.hidden=false;}).finally(()=>{loadingCount--;invalidate()})
  }
  const msg=document.getElementById('stream');
  if(msg)msg.hidden=!loadingCount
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
 let busy=0,active=[],loading=false;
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
 function update(eye,init=false){
  for(const o of centers){
   let [x,h,z]=o.p;o.d=(x-eye[0])**2+(z-eye[2])**2+(h-eye[1])**2;
   if((z>45.21)!==(eye[2]>45.21))o.d+=5;
   if((z>40.94)!==(eye[2]>40.94)&&x>1.7&&x<5.8)o.d+=3;
  }
  centers.sort((a,b)=>a.d-b.d);
  active=centers.filter(o=>o.slot>=0).slice(0,soft?3:5);
  if(!loading||init){
   for(const o of centers.slice(0,init?4:Math.min(cap-1,6))){
    if(busy>=2&&!init)break;
    if(o.slot!==-1)continue;
    let i=bank.indexOf(null);
    if(i<0){
     const last=centers.findLast(v=>v.slot>=0);
     if(!last||last.d<o.d+.25)break;i=last.slot;last.slot=-1
    }
    probe(o,i)
   }
   active=active.filter(o=>o.slot>=0)
  }
  return centers[0].id
 }
 function upload(target,b){const id=g.createBuffer();g.bindBuffer(target,id);g.bufferData(target,b,g.STATIC_DRAW);return id}
 async function mesh(id){
  const key=id.startsWith("mini")?id.slice(4):id;const {nv,nf,b}=key===id?FLOOR.meshes[key]:LOW.meshes[key],raw=await get(id);
  const lod=window.LODS?.[id];let reduced;
  if(lod){
   const s=await get('far'+id),size=s.length>>2;
   reduced=new Uint32Array(size);
   for(let i=0,v=0;i<size;i++)reduced[i]=v+=s[i]|s[i+size]<<8|s[i+2*size]<<16|s[i+3*size]<<24;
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
  const vao=g.createVertexArray();g.bindVertexArray(vao);
  upload(g.ARRAY_BUFFER,whole.subarray(0,ofs));const original=upload(g.ELEMENT_ARRAY_BUFFER,faces),far=lod?upload(g.ELEMENT_ARRAY_BUFFER,reduced):null;
  [[3,g.FLOAT,false,0],[3,g.BYTE,true,12],[1,g.UNSIGNED_BYTE,false,15],[3,g.UNSIGNED_BYTE,true,16],[1,g.UNSIGNED_BYTE,false,19],[2,g.UNSIGNED_SHORT,true,20]].forEach(([n,t,u,k],i)=>{
   g.enableVertexAttribArray(i);g.vertexAttribPointer(i,n,t,u,24,k)
  });
  g.bindVertexArray(null);objects.push({vao,id,b,lod,original,far});travel.add(id);invalidate();
 }
 async function start(eye,progress){
  loading=true;update(eye,true);
  
  let count=0;
  const ids=Object.keys(FLOOR.meshes).filter(k=>k!=='g11'&&(PORTABLE||!['g4','g6','g7','g8'].includes(k)));
  const tasks=[yard,()=>binary('ground').then(b=>atlas(11,b)),()=>binary('slips').then(b=>atlas(2,b)),...([0,1].map(i=>()=>binary('m'+i).then(b=>atlas(i,b)))),...ids.map(k=>()=>mesh(LOW.meshes[k]?'mini'+k:k))];
  const total=tasks.length;
  async function next(){while(tasks.length){await tasks.shift()();progress(++count/total)}}
  await Promise.all(Array.from({length:low?4:6},next));
  loading=false;update(eye);
  const err=g.getError();if(err)throw Error('WebGL '+err);

 }
 function uniforms(p,eye,forward,right,up,x,y){
  g.useProgram(p.id);
  g.uniform3fv(p.eye,eye);g.uniform3fv(p.fw,forward);g.uniform3fv(p.rt,right);g.uniform3fv(p.up,up);g.uniform2f(p.tang,x,y);
 }
 let lastPick=-1,prev=-10;
 function draw(camera,w,h,pickNow,quality){
  resize(w,h);
  const {eye,yaw,pitch,tan}=camera;
  const near=update(eye);streaming(eye,quality);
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
  g.uniform1f(geom.fullArt,fullId||-9);
  g.uniform4fv(geom.crop,fullId?FLOOR.high[FLOOR.items[fullId-1].k].slice(1):[0,0,1,1]);
  g.uniform3f(geom.origin,0,0,0);g.uniform3f(geom.span,1,1,1);
  for(const o of objects){
   if(o.id.startsWith("mini")&&travel.has(o.id.slice(4)))continue;
   g.bindVertexArray(o.vao);
   let start=-1,end=0,which=null;
   for(let i=0;i<o.b.length;i++){
    const a=o.b[i];if(!visible(a))continue;
    let dist=Math.max(0,eye[2]-a[7],a[4]-eye[2],eye[0]-a[5],a[2]-eye[0]);
    const reduce=!!o.far&&((soft||low)&&!quality&&dist>(soft?.95:5.8)||o.id[0]==='k'&&dist>10);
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
  if(pickNow){
   const b=new Uint8Array(4);
   g.readBuffer(C0+1);g.readPixels(w>>1,h>>1,1,1,g.RGBA,g.UNSIGNED_BYTE,b);
   g.readBuffer(C0);lastPick=b[2];if(quality)detail(lastPick)
  }
  g.bindFramebuffer(F,post);
  uniforms(shade,eye,fw,rt,up,tx,ty);
  g.uniform2f(shade.px,1/w,1/h);g.uniform1f(shade.picked,0);
  const probes=active.filter(a=>a.slot>=0);
  g.uniform1i(shade.views,probes.length);
  if(probes.length)g.uniform4fv(shade['probe[0]'],probes.flatMap(o=>[...o.p,o.slot]));
  g.drawArrays(g.TRIANGLES,0,3);
  g.bindFramebuffer(F,null);g.useProgram(aa.id);
  g.uniform2f(aa.px,1/w,1/h);g.drawArrays(g.TRIANGLES,0,3);
  cv.dataset.faces=count/3;
  return {near,id:lastPick,faces:count/3,probes:probes.length}
 }
 return {draw,start,soft,low,gl:g}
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
let motor,ready=false,dirty=true,wasMoving=false,lastTime=0,lastMove=0,lastPick=0,force=false,live=null,phase=0,speedX=0,speedZ=0,viewHeight=1.53,zoom=1,focus=false,still=false,quality=0,soft=false;
let keys=new Set(),stick=[0,0],drag=null,touch=false,scale=1,zone=-1,mode='',ret=null,cur=null,cat='art',query='',fromGallery=false,toastTimer,lastHover=-1,localId='entry',lock=false;
const touchable=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
let visited=new Set(),collected=new Set();
try{const old=JSON.parse(localStorage.getItem('hmz.walk.1'));if(old){visited=new Set(old.z);collected=new Set(old.i)}}catch{}
function store(){try{localStorage.setItem('hmz.walk.1',JSON.stringify({z:[...visited],i:[...collected]}))}catch{}}
function toast(s,duration=2300){const x=$('#toast');x.hidden=false;x.textContent=s;clearTimeout(toastTimer);toastTimer=setTimeout(()=>x.hidden=true,duration)}
function invalidate(){dirty=true}
const edges=[],solid=[];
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
 return [lim(x,.285,8.36),lim(z,.305,49.375)]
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
 viewHeight=h;camera.eye=[x,h+altitude(x,z),z];camera.yaw=y;camera.pitch=p;phase=0;zoom=1;force=true;dirty=true;setTarget(null);lastMove=performance.now();zone=-1;resume()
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
 if(t.kind==='label'||t.kind==='seat')zoom=1.75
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
 if(t===live)return;live=t;
 $('#aim').classList.toggle('found',!!t);$('#target').hidden=!t;
 $('#target span').textContent=t?'细看  '+title(t):''
}
function detect(id){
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
function frame(now){
 requestAnimationFrame(frame);
 if(!ready||mode||document.hidden){lastTime=now;return}
 let dt=lim((now-lastTime)/1000,.001,.15);lastTime=now;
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
 h+=(goal-h)*(1-Math.exp(-dt*14));
 const want=(innerWidth<innerHeight?.82:.615)/(focus?Math.max(zoom,2.25):zoom);
 camera.tan+=(want-camera.tan)*(1-Math.exp(-dt*16));
 const moving=speed>0||turn||tilt||Math.abs(want-camera.tan)>.0003||Math.abs(h-goal)>.00045;
 camera.eye=[x,h,z];
 if(moving){lastMove=now;dirty=true}
 const active=now-lastMove<220;
 if(wasMoving!==active){dirty=true;force=true;wasMoving=active}
 if(!dirty&&!force)return;
 const pick=force||(!active&&now-lastPick>200)||now-lastPick>(soft?310:138);
 render(pick,active);if(pick)lastPick=now;
}
function render(pick,active){
 const w=innerWidth,h=innerHeight;
 const cap=soft?(active?256000:quality===2?2200000:1140000):quality===1?960000:quality===2?6500000:active?2073600:3540000;
 const sc=Math.min(Math.max(devicePixelRatio,active?1:1.28),Math.sqrt(cap/w/h));
 const q=motor.draw(camera,Math.round(w*sc),Math.round(h*sc),pick,!active);localId=q.near;
 if(pick)detect(q.id);hud();dirty=false;force=false;cv.dataset.view=localId;
}
function inspect(){if(!ready||mode)return;render(true,false);if(live)reader(live);else toast('对准画作、展签、石刻或椅背，再按 E')}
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
 if(tap&&e.pointerType==='mouse')lockMouse();
 if(tap&&e.pointerType==='touch'&&live)inspect();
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
 open('map','展馆地图','<div class="inner"><small>EXPLORATION　 /　足迹 '+two(visited.size)+' / 09</small><h2>选择落脚点</h2><canvas id="blueprint" width="2280" height="1656"></canvas><div class="dest">'+names.map((n,i)=>button('jump.'+i,'<small>0'+(i+1)+'　'+(zone===i?'当前位置':visited.has(i)?'到过':'未到达')+'</small><span>'+n+'</span>')).join('')+'</div><p class="text">点击平面图上的空地自由落脚，或按数字键 1 至 9 前往馆内及庭院。金色箭头表示你的位置与朝向，橙色圆点表示已细看的书画。</p></div>');
 drawMap();
 $('#blueprint').onclick=e=>{
  let b=e.currentTarget.getBoundingClientRect(),z=26.2-(e.clientX-b.x-b.width/2)*57/b.width,x=14.65+(e.clientY-b.y-b.height/2)*57/b.width;
  let i=jumps.findIndex(k=>Math.hypot(x-station(k).pos[0],z+station(k).pos[1])<.89);
  if(i!==-1)jump(jumps[i]);else {const [a,b]=free(x,z);if(Math.hypot(x-a,z-b)>2.08){body.querySelector('h2').textContent='请选择可通行的浅色区域';return}relocate(a,b,1.59,camera.yaw,0)}
 }
}
function thumb(a){if(!PORTABLE&&a.kind!=='art')return assetURL('small'+a.kind+a.k);return assetURL(a.kind==='art'?'mini'+a.k:a.kind==='seat'?'card'+a.k:a.kind==='label'?'label'+a.k:'stone'+two(+a.k[1]+1))}
let scroll=0;
function gallery(keep=false){
 if(!keep){scroll=0;query=''}
 open('gallery','馆藏与细节','<div class="inner"><div class="choice">'+Object.keys(labelNames).map(k=>button('cat.'+k,labelNames[k]+'　'+items.filter(a=>a.kind===k).length,cat===k?'active':'')).join('')+'<input placeholder="搜索名称、编号或展区" aria-label="检索图录" value="'+esc(query)+'"></div><div class="wall"></div></div>');
 function list(){
  $('.wall').innerHTML=subset().map(a=>button('read.'+a.kind+'.'+a.k,'<div class="mat"><img loading="lazy" decoding="async" src="'+thumb(a)+'" alt=""></div><small>'+names[area(a.pos[2])]+'　/　'+a.k+(collected.has(code(a))?'　· 已阅':'')+'</small><span>'+esc(title(a))+'</span>')).join('')||'<p class="text">没有匹配的条目</p>'
 }
 list();$('.choice input').oninput=e=>{query=e.target.value.trim();list()};body.scrollTop=scroll
}
let scalePhoto;
function reader(o,idx=0){
 if(!o)return;
 if(mode==='gallery'){fromGallery=true;scroll=body.scrollTop}
 if(!fromGallery){cat=o.kind;query=''}
 cur=o;collected.add(code(o));store();
 let k=o.k,url='',note='',options=[],more='',num=items.indexOf(o),zoneTxt=names[area(o.pos[2])];
 if(o.kind==='art'){
  const r=art(k);note=r.note||r.basis;options.push(['作品全貌','art'+k],['带框细看','frame'+k]);
  for(const l of SLIPS.filter(q=>q.key===k||q.key===k+'_2'))options.push([l.key===k?'作品展签':'另一张展签','label'+l.key]);
  if(!PORTABLE)options.push(['原尺寸图','original'+k]);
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
 const [label,src]=options[idx];const readyTitle=title(o);
 open('read',labelNames[o.kind],'<div class="reader"><div class="viewer"><small id="photoStat">读取高清图…</small><img id="photo" alt="'+esc(readyTitle)+'">'+button('prev',icon('back'),'pager')+button('next',icon('back'),'pager next')+'<div class="zoomtools">'+button('minus','−')+button('reset','适应窗口')+button('plus','＋')+'</div></div><div class="bio"><small>'+zoneTxt+'　 /　 '+k+'</small><h2>'+esc(readyTitle)+'</h2><div class="switcher">'+options.map(([n],j)=>button('photo.'+j,n,j===idx?'active':'')).join('')+'</div><p>'+esc(note)+'</p><div class="tools">'+button('go',icon('pin')+'前往现场','em')+'</div><p>滚轮或双指放大，拖动查看局部。<br>按 ← → 切换，Esc 返回漫游。</p></div></div>');
 const box=$('.viewer'),img=$('#photo');let scale=1,x=0,y=0;let touches=new Map();
 function fix(){const X=Math.max(0,(img.clientWidth*scale-box.clientWidth*.86)/2),Y=Math.max(0,(img.clientHeight*scale-box.clientHeight*.8)/2);x=lim(x,-X,X);y=lim(y,-Y,Y);img.style.transform='translate('+x+'px,'+y+'px) scale('+scale+')'}
 scalePhoto=(s,dx=0,dy=0)=>{const sc=s?lim(scale*s,1,22):1;x=dx+(x-dx)*sc/scale;y=dy+(y-dy)*sc/scale;scale=sc;fix()};
 const photoStat=$('#photoStat');
 img.onload=()=>{if(img.isConnected){photoStat.hidden=true;fix()}};img.onerror=()=>{if(img.isConnected)photoStat.textContent='图片未载入，请切换视图或重新打开'};img.src=assetURL(src);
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
 const keys=[['前后左右','W A S D'],['加速','Shift'],['拖动环视','鼠标 / 触屏'],['锁定 / 释放鼠标','单击画面 / Esc'],['转身 / 抬头低头','← → / R V'],['蹲下 / 起身','C'],['升高 / 降低视点','Q / Z'],['变焦 / 临时放大','滚轮 / 右键'],['细看准星处的物件','E'],['地图 / 图录','M / G'],['展馆与庭院','1 – 9'],['隐藏界面 / 全屏','H / F'],['前往内院球台','P'],['回到门口','Home']];
 open('help','漫游设置','<div class="inner keys"><small>HUANG MIAOZI ART MUSEUM</small><h2>操作说明</h2><dl>'+keys.map(([a,b])=>'<div><dt>'+a+'</dt><dd>'+b+'</dd></div>').join('')+'</dl><div class="choice">'+['自动画质','流畅','精细'].map((k,i)=>button('qualitySet.'+i,k,i===quality?'active':'')).join('')+button('steady',still?'步行起伏已关':'步行起伏已开')+'</div><p class="text">触屏用左侧摇杆移动，在右侧滑动环视。靠近画框、纸签或石刻，点按中央提示即可细看。通过图录可直达各物件。按 7 到回廊，8 到球台，9 到庭院绿岛。外廊及庭院可步行，校舍内部没有拍摄依据。</p><p class="text">靠近展品时会载入细节。查看作品后，点「原尺寸图」可加载馆内存档图。精细画质将加载全精度馆内几何和附近的树冠细节，使用移动网络时请留意流量。</p><p class="text">本馆依照全景影像重建，尺寸与遮挡处为估计。书画、展签及器物按已有现场资料整理。庭院、外廊及对楼可见面来自三维工程。远端校舍仅重建外立面，树木和器械为参考视频拟合。可在图录中查阅单件资料。</p></div>')
}
async function full(){
 try{
  if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else toast('此浏览器暂不支持全屏，可横屏浏览')
 }catch{toast('可使用浏览器自带的全屏功能')}
}
function action(command){
 const [a,b,c]=command.split('.');
 switch(a){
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
 case 'minus':scalePhoto(.67);break;
 case 'plus':scalePhoto(1.55);break;
 case 'reset':scalePhoto(0);break;
 case 'jump':jump(jumps[+b]);break;
 case 'full':full();break;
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
  if(mode){e.preventDefault();resume()}else if(!lock){document.body.classList.remove('quiet');zoom=1;dirty=true}
  return
 }
 if(e.target.tagName==='INPUT')return;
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
 case 'KeyC':crouch();break;
 case 'Home':e.preventDefault();jump('entry');break;
 case 'KeyE':inspect();break;
 case 'KeyP':action('quality');break;
 case 'KeyH':document.body.classList.toggle('quiet');break;
 case 'Digit0':zoom=1;dirty=true;break;
 case 'Equal':zoom=lim(zoom*1.3,.82,5);dirty=true;break;
 case 'Minus':zoom=lim(zoom/1.3,.82,5);dirty=true;break;
 }
});
window.addEventListener('keyup',e=>keys.delete(e.code));
function fallback(e){
 ready=false;$('#cover').hidden=true;
 const msg=e.status===403?'资源访问被拒绝，请在普通浏览窗口打开网页并允许发送网站来源。':'请确认网络畅通，浏览器已开启图形加速并支持 WebGL 2。';
 open('fallback','无法载入漫游','<div class="inner"><h2>黄苗子艺术馆</h2><p class="text">'+msg+'</p><p class="text">'+esc(String(e).slice(0,130))+'</p></div>');
 $('#panel>header').innerHTML='<span>未载入三维场景</span><a href="" class="pill">重新打开</a>';
 console.warn('walk fallback',String(e))
}
async function init(){
 try{
  motor=makeWalk(cv,invalidate);soft=motor.soft;
  cv.onwebglcontextlost=e=>{e.preventDefault();fallback('图形设备连接中断')};
  await motor.start(camera.eye,v=>{$('#load b').style.width=(6+94*v)+'%';$('#loadmsg').textContent=(v<.25?'准备展馆':v<.8?'载入场景':'校准光影')+'　'+Math.round(6+94*v)+'%'});
  ready=true;force=true;
  const route=location.hash.slice(1).split('/');
  if(jumps.includes(route[0]))jump(route[0]);
  if(route[0]==='see'&&by(route[2],route[1]))face(by(route[2],route[1]));
  render(true,false);requestAnimationFrame(frame);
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