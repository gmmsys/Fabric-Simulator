// Studio radiance and textile relief are deterministic, tileable texture data.
// RGB radiance uses a shared 16x scale so linear mip filtering preserves energy.
function makeStudioMaps(upload){
 const N=128,env=new Uint8ClampedArray(N*N*2*4),fabric=new Uint8ClampedArray(N*N*4);
 let seed=173;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const banks=[[-.6,.6,.53,11,1,.92,.81],[.75,.3,.59,5,.77,.86,1],[.3,.55,-.78,13,.82,.91,1]];
 for(let y=0;y<N;y++)for(let x=0;x<2*N;x++){
  const a=Math.PI*((x+.5)/N-1),b=Math.PI*((y+.5)/N-.5);
  const X=Math.cos(a)*Math.cos(b),Y=Math.sin(b),Z=Math.sin(a)*Math.cos(b);
  const rgb=[.21,.23,.27];
  for(const [i,j,k,w,...tint] of banks){
   const z=X*i+Y*j+Z*k;
   if(z<=0)continue;
   const u=(X*k-Z*i)/z,v=(Y-j*z)/z;
   const power=w*Math.exp(-((u/.28)**6+(v/.43)**6));
   for(let c=0;c<3;c++)rgb[c]+=power*tint[c]
  }
  env.set([...rgb.map(c=>c*255/16),255],4*(y*2*N+x))
 }
 const h=new Float32Array(N*N);
 const at=(x,y)=>h[(x&127)+128*(y&127)];
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const a=Math.sin(Math.PI*x/8)**2,b=Math.sin(Math.PI*y/8)**2;
  const top=((x>>3)^(y>>3))&1;
  h[y*N+x]=.85*(top?a:b)+.38*(top?b:a)+.12*rand()
 }
 // Rare loose fibres and short abrasions alter the normal and roughness
 // together, without stamping dirt onto the character's skin.
 for(let j=0;j<28;j++){
  const x=rand()*N|0,y=rand()*N|0,len=1+(rand()**3*14|0),slope=rand()-.5;
  for(let k=0;k<len;k++)h[((x+k)&127)+128*((y+Math.round(slope*k))&127)]+=len<3?.28:-.18
 }
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const z=at(x,y);
  // Tangent normal XY, perceptual roughness and yarn occlusion.
  fabric.set([128+90*(at(x-1,y)-at(x+1,y)),128+90*(at(x,y-1)-at(x,y+1)),203-48*z+15*rand(),172+75*z],4*(y*N+x))
 }
 return [upload(env,256,128),upload(fabric,128,128)]
}
const studioLightWGSL=`
@group(0) @binding(13) var environment:texture_2d<f32>;
@group(0) @binding(14) var textile:texture_2d<f32>;
@group(0) @binding(15) var repeatSampler:sampler;
fn radiance(dir:vec3f,lod:f32)->vec3f{
 let uv=vec2f(atan2(dir.z,dir.x)*.15915494+.5,asin(clamp(dir.y,-1.,1.))*.31830989+.5);
 return textureSampleLevel(environment,repeatSampler,uv,lod).rgb*16.;
}
fn studioLight(i:Vary,kind:i32,base:vec3f)->vec3f{
 let cloth=kind>=6;
 let p=i.p;
 let V=normalize(i.view);
 let dx=dpdx(p);let dy=dpdy(p);
 var n=normalize(cross(dy,dx)+V*.00000000001);
 if(kind==1){n=normalize(i.n*mat3x3f((u.view*u.model)[0].xyz,(u.view*u.model)[1].xyz,(u.view*u.model)[2].xyz));}
 n*=select(-1.,1.,dot(V,n)>=0.);
 var rough=.56;
 var ao=1.;let metal=0.;
 if(cloth){
  let uv=i.uv.zw+vec2f(.4,.7)*i.hem.w;
  let m=textureSample(textile,repeatSampler,uv*23.);
  let t=dx*dpdy(uv.y)-dy*dpdx(uv.y);
  let tangent=t*inverseSqrt(max(dot(t,t),1e-21));
  let edge=1.-smoothstep(0.,.002,abs(i.cut.z));
  n=normalize(n+.29*((2.*m.x-1.)*tangent+(2.*m.y-1.)*cross(n,tangent)));
  ao=m.w;rough=clamp(m.z+.04*edge,.32,.93);

 }
 let toLight=vec3f(-1.15,2.36,1.64)-p;
 let l=normalize(toLight);let h=normalize(l+V);
 let nv=max(.001,dot(n,V));let nl=max(0.,dot(n,l));
 let nh=max(0.,dot(n,h));let vh=clamp(dot(h,V),0.,1.);
 let a2=rough*rough*rough*rough;
 let d=nh*nh*(a2-1.)+1.;
 let k=(rough+1.)*(rough+1.)*.125;
 let f0=mix(vec3f(.04),base,metal);
 let f=f0+(1.-f0)*pow(1.-vh,5.);
 let spec=f*a2/(12.56637*d*d*mix(nv,1.,k)*mix(nl,1.,k));
 let direct=((1.-f)*(1.-metal)*base*.31831+spec)*nl*10./max(dot(toLight,toLight),.04);
 let ibl=base*(1.-metal)*radiance(n,6.)*.45+mix(f0,vec3f(1.-rough),pow(1.-min(nv,1.),5.))*radiance(reflect(-V,n),rough*6.);
 let weight=select(.17,.47,cloth);
 return mix(base,direct+ibl*ao,weight);
}`;

const studioPostWGSL=`
@group(0) @binding(2) var depth:texture_depth_multisampled_2d;
@group(0) @binding(3) var<uniform> screen:vec4f;
fn distanceAt(p:vec2i)->f32{
 let z=textureLoad(depth,clamp(p,vec2i(0),vec2i(textureDimensions(depth))-1),0);
 return screen.y/(2.*z-1.+screen.x);
}
@fragment fn finish(@builtin(position) p:vec4f)->@location(0) vec4f{
 let texel=1./vec2f(textureDimensions(src));
 let pixel=textureLoad(src,vec2i(p.xy),0);
 if(pixel.a<.0001){return vec4f(0);}
 let z=distanceAt(vec2i(p.xy));
 var glow=vec3f(0);var occ=0.;var shadow=0.;
 let count=i32(screen.z);
 let radius=clamp(screen.w/max(z,.01),2.,15.);
 for(var j=0;j<count;j++){
  let t=(f32(j)+.5)/screen.z;
  let dir=vec2f(cos(2.4*f32(j)),sin(2.4*f32(j)));
  let offset=dir*radius*sqrt(t);
  let delta=z-distanceAt(vec2i(p.xy+offset));
  occ+=smoothstep(.002,.022,delta)*(1.-smoothstep(.045,.17,delta));
  let ray=p.xy+radius*t*vec2f(-1.,-1.3)+offset*.19;
  let gap=z-distanceAt(vec2i(ray))-.016*t;
  shadow+=smoothstep(.003,.013,gap)*(1.-smoothstep(.075,.23,gap));
  let s=textureSampleLevel(src,lin,(p.xy+offset)*texel,0.).rgb;
  glow+=max(s-.82,vec3f(0))*(1.-t);
 }
 var c=pixel.rgb/pixel.a*(1.-(.24*occ+.29*shadow)/screen.z)+.13*glow/screen.z;
 // Homogeneous medium, single scattering with a short ray toward the key.
 let fog=1.-exp(-.009*clamp(z-1.,0.,8.));
 c=mix(c,vec3f(.77,.82,.91)*(1.-shadow/screen.z),fog);
 c*=vec3f(1.015,1.,.987);
 let film=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),vec3f(0),vec3f(1));
 c=mix(c,film,.36);
 return vec4f(select(1.055*pow(c,vec3f(.416667))-.055,12.92*c,c<=vec3f(.0031308))*pixel.a,pixel.a);
}`;
