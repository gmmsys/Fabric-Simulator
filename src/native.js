// MIT © 2027 AiDeNier
// Optional WebGPU path for the original fitted mannequin and Riviera print.
const roomWGSL=`
diagnostic(off, derivative_uniformity);
struct Camera {
 projection:mat4x4f,view:mat4x4f,model:mat4x4f,
 eye:vec4f,settings:vec4f,look:vec4f,mode:vec4f,extras:vec4f,
 breath:vec4f,soft:array<vec4f,4>,bones:array<mat4x4f,7>
}
struct Vertex { n:vec4f, color:vec4f, uv:vec4f, cut:vec4f, hem:vec4f }
struct Vary {
 @builtin(position) clip:vec4f,
 @location(0) p:vec3f,@location(1) n:vec3f,@location(2) color:vec4f,
 @location(3) uv:vec4f,@location(4) cut:vec4f,@location(5) hem:vec4f,
 @location(6) view:vec3f
}
@group(0) @binding(0) var<uniform> u:Camera;
@group(0) @binding(1) var<storage,read> attrs:array<Vertex>;
@group(0) @binding(2) var<storage,read> current:array<vec4f>;

@group(0) @binding(4) var<storage,read> surface:array<vec4f>;
@group(0) @binding(5) var<storage,read> topology:array<vec4f>;
@group(0) @binding(6) var<storage,read> rows:array<vec4f>;
@group(0) @binding(7) var tex:texture_2d<f32>;
@group(0) @binding(8) var samp:sampler;
fn ramp(a:f32,b:f32,x:f32)->f32{
 let t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);
}
fn soft(p:vec3f,w:f32)->vec3f{
 let x=p.x;let y=p.y;let z=p.z;let ax=abs(x);var d=vec3f(0);
 if(y>.77&&ax<.202&&w>0.){
  if(y>.938){
   let trunk=w*ramp(.186,.123,ax);let front=ramp(-.026,.085,z);
   let rib=ramp(1.012,1.174,y)*ramp(1.392,1.270,y)*trunk;
   let waist=ramp(.938,1.061,y)*ramp(1.195,1.079,y)*trunk;
   d+=u.breath.x*rib*vec3f(x*.025*(1.-.55*ramp(.10,.16,z)),.00245*(.42+.58*front),.007*front-.00115*(1.-front));
   d+=u.breath.y*waist*vec3f(.015*x,.00067,.00405*front);
  }
  if(y>1.103&&y<1.343&&z>.061){
   let k=ramp(.064,.168,z)*ramp(1.107,1.171,y)*ramp(1.344,1.248,y)*ramp(.001,.044,ax)*ramp(.164,.124,ax);
   d+=w*k*u.soft[select(0,1,x<0.)].xyz;
  }else if(y<1.031&&z<-.023){
   let k=ramp(-.025,-.103,z)*ramp(.782,.868,y)*ramp(1.021,.925,y)*ramp(.011,.059,ax)*ramp(.174,.106,ax);
   d+=w*k*u.soft[select(2,3,x<0.)].xyz;
  }
 }
 return d;
}
fn delta(i:i32,p:vec4f)->vec3f{return vec3f(dot(rows[i],p),dot(rows[i+1],p),dot(rows[i+2],p));}
fn pose(id:u32,a:vec4f,isBody:bool)->vec3f{
 let y=a.y-u.breath.z;if(y<=.119){return vec3f(0);}
 let p=vec4f(a.x,y,a.z,1);
 let w=max(ramp(.883,.738,y),a.w);
 var d=vec3f(0);
 if(w<1.){
  var k=0;var t=ramp(.984,1.108,y);
  if(y>=1.302){k=3;t=ramp(1.302,1.419,y);}
  else if(y>=1.204){k=2;t=ramp(1.204,1.302,y);}
  else if(y>=1.108){k=1;t=ramp(1.108,1.204,y);}
  d=mix((u.bones[k]*p).xyz,(u.bones[k+1]*p).xyz,t)-p.xyz;
 }
 if(w>0.){
  var m=vec3f(0);
  if(isBody){
   let j=vec4i(topology[id*3+1]);let b=topology[id*3+2];
   m=p.xyz*topology[id*3].w;
   for(var i=0;i<4;i++){if(b[i]>0.){m+=b[i]*delta(j[i],p);}}
  }else{m=(u.bones[select(5,6,p.x<0.)]*p).xyz-p.xyz;}
  d=mix(d,m,w);
 }
 return (d+soft(p.xyz,1.-a.w))*ramp(.119,.188,y);
}
// Reuse the deformed body while the camera and garment interpolation move.
@group(0) @binding(13) var<storage,read> bodyInput:array<vec4f>;
@group(0) @binding(14) var<storage,read_write> posed:array<vec4f>;
@compute @workgroup_size(64)
fn skinBody(@builtin(global_invocation_id) t:vec3u){
 let id=t.x;if(id>=arrayLength(&posed)/2u){return;}
 posed[id*2]=vec4f(pose(id,bodyInput[id],true),0);
}
@compute @workgroup_size(64)
fn bodyNormals(@builtin(global_invocation_id) t:vec3u){
 let id=t.x;if(id>=arrayLength(&posed)/2u){return;}
 let info=topology[id*3];let q=bodyInput[id];let d=posed[id*2].xyz;
 var r=vec3f(0);
 for(var i=u32(info.x);i<u32(info.y);i++){
  let j=vec2u(topology[i].xy);
  let x=bodyInput[j.x].xyz-q.xyz;let y=bodyInput[j.y].xyz-q.xyz;
  r+=cross(x+posed[j.x*2].xyz-d,y+posed[j.y*2].xyz-d)-cross(x,y);
 }
 posed[id*2+1]=vec4f(r*info.z,0);
}
@vertex fn vs(@builtin(vertex_index) id:u32,@location(0) position:vec3f)->Vary{
 let kind=i32(u.settings.x);var a:Vertex;if(kind!=1){a=attrs[id];}var o:Vary;
 o.color=a.color;o.uv=a.uv;o.cut=a.cut;o.hem=a.hem;o.n=a.n.xyz;
 var p=position;var displacement=vec3f(0);
 if(kind==1){
  let ba=current[id];o.color.w=ba.w;
  displacement=surface[id*2].xyz;
  o.n=normalize(ba.xyz+surface[id*2+1].xyz);
 }else if(kind>=6){
  var world=position;
  let q=current[id+u32(u.settings.y)];
  if(q.w>.5){
   world=q.xyz;
  }
  p=world-u.model[3].xyz;displacement=pose(id,vec4f(world,0),false);
 }
 let mv=u.view*u.model;
 let eye=mv*vec4f(p,1);
 o.view=(-eye.xyz)*mat3x3f(mv[0].xyz,mv[1].xyz,mv[2].xyz);
 o.p=p;
 if(kind==1){o.n=(mv*vec4f(o.n,0)).xyz;}
 let clip=u.projection*(eye+u.view*vec4f(displacement,0));
 o.clip=vec4f(clip.xy,(clip.z+clip.w)*.5,clip.w);
 return o;
}
fn encode(c:vec3f)->vec3f{
 return select(1.055*pow(max(c,vec3f(0)),vec3f(.41666))-.055,12.92*c,c<=vec3f(.0031308));
}
@fragment fn fs(i:Vary,@builtin(front_facing) front:bool)->@location(0) vec4f{
 let kind=i32(u.settings.x);var c=i.color.rgb;var alpha=1.;
 if(kind==1){
  let n=normalize(i.n)*select(-1.,1.,front);
  let light=.46+.40*max(0.,dot(n,normalize(vec3f(-.46,.61,.72))))+.12*n.z;
  c=u.look.rgb*light*(1.-i.color.w);
 }else{
  if(kind>=7){
   let map=textureSample(tex,samp,i.uv.xy);
   if(map.a<.5){discard;}
   if(kind==7){c*=map.rgb*(1.+i.cut.w);}
   else{
    let mm=i.hem.w*1000.;let x=i.hem.x;let arc=.493*(sqrt(1764.+x*x)-42.);
    var down=973.8-mm+arc+smoothstep(18.,72.,973.8-mm+arc)*.00145*x*x;
    let pos=abs(fract((down-8.05)/39.65+.5)-.5);
    let cloth=textureSample(tex,samp,vec2f(1132.35+154.*pos,668.+.89*x)/2048.).rgb;
    let edge=i.hem.y;
    let panel=ramp(21.,45.,i.color.w)*(1.-ramp(111.,124.,abs(x)))*ramp(2.2,3.85,edge)*ramp(2.,4.,i.hem.z);
    c=mix(map.rgb,cloth,panel);
    let trim=ramp(.838,.859,i.hem.w)*ramp(.9,3.5,i.hem.z);
    let roll=.8+.27*exp(-pow(abs(edge-1.7)/.91,2.));
    c=mix(c,vec3f(.054,.195,.33)*roll,trim*(1.-ramp(2.75,3.35,edge)));
    c=mix(c,vec3f(.69,.84,.89),trim*.6*(1.-ramp(.16,.5,abs(edge-4.4))));
    c*=1.+i.n.x;
   }
  }
  if(kind==8){
   let beneath=(1.-ramp(.837,.917,i.hem.w))*(1.-ramp(.043,.077,abs(i.hem.x)*.001))*ramp(-.034,.021,i.color.w*.001);
   c*=1.-beneath*(.28+.10*ramp(.006,.032,abs(i.hem.x)*.001));
  }
 }
 if(u.eye.w>.5){return vec4f(studioLight(i,kind,c),alpha);}
 return vec4f(encode(c),alpha);
}`;

const quadWGSL=`
@vertex fn quad(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{
 return vec4f(f32((i<<1u)&2u)*2.-1.,f32(i&2u)*2.-1.,0,1);
}
@group(0) @binding(0) var src:texture_2d<f32>;
@group(0) @binding(1) var lin:sampler;
@fragment fn mip(@builtin(position) p:vec4f)->@location(0) vec4f{
 return textureSample(src,lin,p.xy/vec2f(max(textureDimensions(src)/2u,vec2u(1))));
}`;

async function nativeRoom(v,device,pc){
 const motion=window.fabricMotion,skin=motion.skinGPU;
 if(!skin)return;
 const canvas=document.createElement('canvas'),view=by('view'),ctx=canvas.getContext('webgpu');
 if(!ctx)return;
 const hdr=new URLSearchParams(location.search).has("studio");
 const U=GPUTextureUsage,B=GPUBufferUsage,queue=device.queue;
 const format='rgba8unorm',usage=U.RENDER_ATTACHMENT|U.TEXTURE_BINDING|U.COPY_SRC;
 ctx.configure({device,format,usage,alphaMode:'premultiplied'});
 canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
 canvas.hidden=true;view.after(canvas);
 function writeIndex(b,data){
  if(data.byteLength%4){const padded=new Uint16Array(data.length+1);padded.set(data);data=padded}
  queue.writeBuffer(b,0,data)
 }
 function buffer(data,usage=B.STORAGE){
  const b=device.createBuffer({size:Math.ceil((data.byteLength||data)/4)*4,usage:usage|B.COPY_DST});
  if(data.byteLength)writeIndex(b,data);
  return b
 }
 const sceneModule=device.createShaderModule({code:roomWGSL+studioLightWGSL}),post=device.createShaderModule({code:quadWGSL+studioPostWGSL});
 for(const module of [sceneModule,post]){
  const errors=(await module.getCompilationInfo()).messages.filter(m=>m.type==='error');
  if(errors.length)throw Error(errors.map(m=>m.lineNum+' '+m.message).join(' / '))
 }
 const buildPipes=fmt=>Promise.all(['none','front','back'].map(cullMode=>device.createRenderPipelineAsync({
  layout:'auto',vertex:{module:sceneModule,entryPoint:'vs',buffers:[{arrayStride:12,attributes:[{shaderLocation:0,offset:0,format:'float32x3'}]}]},
  fragment:{module:sceneModule,entryPoint:'fs',targets:[{format:fmt,blend:cullMode==='none'?undefined:{
   color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}}}]},
  primitive:{cullMode},multisample:{count:4},depthStencil:{format:'depth24plus',depthWriteEnabled:true,depthCompare:'less-equal'}
 })));
 const [pipelines,hdrPipes,finish]=await Promise.all([buildPipes(format),buildPipes('rgba16float'),
  device.createRenderPipelineAsync({layout:'auto',vertex:{module:post,entryPoint:'quad'},fragment:{module:post,entryPoint:'finish',targets:[{format}]}})]);
 const [mip,srgbMip]=await Promise.all(['mip','mip'].map((entryPoint,i)=>device.createRenderPipelineAsync({
  layout:'auto',vertex:{module:post,entryPoint:'quad'},fragment:{module:post,entryPoint,targets:[{format:i===1?'rgba8unorm-srgb':format}]}
 })));
 const samplers=new Map(),textures=new Map();
 function sampler(level=1){
  if(!samplers.has(level))samplers.set(level,device.createSampler({minFilter:'linear',magFilter:'linear',mipmapFilter:'linear',maxAnisotropy:level}));
  return samplers.get(level)
 }
 function group(pipe,resources){
  return device.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:resources.flatMap((r,binding)=>r?[{binding,resource:r instanceof GPUBuffer?{buffer:r}:r}]:[])})
 }
 function blit(cmd,pipe,source,dest){
  const pass=cmd.beginRenderPass({colorAttachments:[{view:dest,loadOp:'clear',storeOp:'store'}]});
  pass.setPipeline(pipe);pass.setBindGroup(0,group(pipe,[source,sampler()]));
  pass.draw(3);pass.end()
 }
 function texture(map){
  if(textures.has(map))return textures.get(map);
  const {width,height}=map.image,srgb=map.colorSpace==='srgb';
  const mipLevelCount=1+Math.floor(Math.log2(Math.max(width,height)));
  const t=device.createTexture({size:[width,height],format:srgb?'rgba8unorm-srgb':format,usage:usage|U.COPY_DST,mipLevelCount});
  queue.copyExternalImageToTexture({source:map.image,flipY:map.flipY},{texture:t},[width,height]);
  const cmd=device.createCommandEncoder(),level=i=>t.createView({baseMipLevel:i,mipLevelCount:1});
  for(let i=1;i<mipLevelCount;i++)blit(cmd,srgb?srgbMip:mip,level(i-1),level(i));
  queue.submit([cmd.finish()]);
  const out=t.createView();textures.set(map,out);return out
 }
 const white=device.createTexture({size:[1,1],format,usage:U.TEXTURE_BINDING|U.COPY_DST});
 queue.writeTexture({texture:white},new Uint8Array([255,255,255,255]),{},[1,1]);
 const neutral=white.createView();
 const surface=buffer(skin.dmSurface.value.image.data),topology=buffer(skin.dmTopology.value.image.data),rows=buffer(skin.dmRows.value);
 const bodyCount=pc.geometry.attributes.position.count;
 const posed=buffer(bodyCount*32),motionState=buffer(800,B.UNIFORM);
 const lastBones=new Float32Array(132),lastRows=new Float32Array(skin.dmRows.value.length);
 const bodyPasses=await Promise.all(['skinBody','bodyNormals'].map(async entryPoint=>{
  const pipe=await device.createComputePipelineAsync({layout:'auto',compute:{module:sceneModule,entryPoint}});
  const args=Array(15).fill(null);
  args[5]=topology;args[13]=surface;args[14]=posed;
  if(entryPoint==='skinBody'){args[0]=motionState;args[6]=rows}
  return [pipe,group(pipe,args)]
 }));
 const repeat=device.createSampler({addressModeU:'repeat',addressModeV:'repeat',minFilter:'linear',magFilter:'linear',mipmapFilter:'linear'});
 const studioMaps=makeStudioMaps((data,w,h)=>{
  const levels=1+Math.floor(Math.log2(Math.max(w,h)));
  const tex=device.createTexture({size:[w,h],format,usage:usage|U.COPY_DST,mipLevelCount:levels});
  queue.writeTexture({texture:tex},data,{bytesPerRow:w*4},[w,h]);
  const cmd=device.createCommandEncoder(),view=i=>tex.createView({baseMipLevel:i,mipLevelCount:1});
  for(let i=1;i<levels;i++)blit(cmd,mip,view(i-1),view(i));
  queue.submit([cmd.finish()]);return tex.createView()
 });
 const screen=buffer(16,B.UNIFORM),screenData=new Float32Array(4);
 const sets=[pipelines,hdrPipes].map(p=>[p.slice(0,1),p.slice(1)]);
 let postGroup,previousDraw=0,frameMs=12;
 function changed(prev,next){
  for(let i=0;i<prev.length;i++)if(prev[i]!==next[i]){prev.set(next);return true}
  return false
 }
 const dummyAttr=buffer(80),objects=new Map(),state=new Float32Array(200);
 function prepare(m){
  const g=m.geometry,a=g.attributes,n=a.position.count,mat=m.material;
  const kind=m===pc?1:mat.map?(a.hemDistance?8:7):6;
  const data=kind===1?new Float32Array(n*4):new Float32Array(n*20);
  const o={groups:new Map(),kind,data,attr:kind===1?dummyAttr:buffer(data.byteLength),uniform:buffer(state.byteLength,B.UNIFORM),
   position:buffer(n*12,B.VERTEX),index:buffer(g.index.array,B.INDEX),iv:g.index.version,
   map:mat.map?texture(mat.map):neutral,pose:buffer(n*16)};
  objects.set(m,o);return o
 }
 function fill(o,m){
  const a=m.geometry.attributes,d=o.data,kind=o.kind;
  if(kind===1){
   const norm=a.normal.array,ao=a.contactShade.array,limit=ao.length;
   for(let j=0,k=0,h=0;j<limit;j++,h+=4,k+=3){
    d[h]=norm[k];d[h+1]=norm[k+1];d[h+2]=norm[k+2];d[h+3]=ao[j]
   }
   queue.writeBuffer(o.pose,0,d);return
  }
  const put=(at,key)=>{
   const x=a[key];if(!x)return;
   for(let i=0,j=at;i<x.count;i++,j+=20){
    d[j]=x.getX(i);if(x.itemSize>1)d[j+1]=x.getY(i);if(x.itemSize>2)d[j+2]=x.getZ(i)
   }
  };
  for(let i=0;i<d.length;i+=20)m.material.color.toArray(d,i+4);
  put(0,'normal');put(4,'color');put(7,'contactShade');put(8,'uv');put(10,'fitRest');put(15,'satinLight');
  if(kind===8){
   const p=a.fitRest.array,h=a.hemDistance.array;
   for(let i=0,j=0;i<p.length;i+=3,j+=20){
    d[j+16]=1000*p[i];d[j+17]=h[i];d[j+18]=h[i+1];d[j+19]=p[i+1]-m.matrixWorld.elements[13];d[j+7]=1000*p[i+2];d[j]=h[i+2]
   }
  }
  queue.writeBuffer(o.attr,0,d)
 }
 const uniforms=motion.clothGPU;
 let views,revision=-1,res=[],key='',failed=false;
 function hide(){canvas.hidden=true;view.style.opacity=''}
 device.lost.then(()=>{failed=true;hide()});
 device.addEventListener('uncapturederror',e=>{failed=true;hide();console.error('WebGPU render',e.error.message)});
 function active(){return !failed&&v.S.nativeGPU!==false}
 function draw(){
  if(!active()){hide();return false}
  const W=view.width,H=view.height;

  const [opaquePipes,glassPipes]=sets[+hdr];
  const id=[W,H,hdr].join('/');
  if(key!==id){
   key=id;canvas.width=W;canvas.height=H;
   for(const t of res)t.destroy();
   res=[hdr?'rgba16float':format,'depth24plus'].map(fmt=>device.createTexture({
    size:[W,H],format:fmt,sampleCount:4,usage:U.RENDER_ATTACHMENT|(hdr&&fmt==='depth24plus'?U.TEXTURE_BINDING:0)}));
   if(hdr)res.push(device.createTexture({size:[W,H],format:'rgba16float',usage}));
   views=res.map(t=>t.createView());
   postGroup=hdr?group(finish,[views[2],sampler(),views[1],screen]):null;
  }
  const camera=v.camera;
  v.root.updateMatrixWorld();camera.updateMatrixWorld();
  const opaque=[],transparent=[];
  v.root.traverseVisible(m=>{if(m.isMesh&&m.material.visible)(m.material.transparent?transparent:opaque).push(m)});
  const rev=pc.fitRevision;
  const refit=revision!==rev;
  if(refit){queue.writeBuffer(surface,0,skin.dmSurface.value.image.data);revision=rev}
  const moved=changed(lastRows,skin.dmRows.value);
  if(moved)queue.writeBuffer(rows,0,lastRows);
  state.set(camera.projectionMatrix.elements);state.set(camera.matrixWorldInverse.elements,16);
  camera.position.toArray(state,48);state[51]=+hdr;
  pc.material.color.toArray(state,56);
  state.set(uniforms.dmBreath.value,68);
  for(let i=0;i<4;i++)state.set(uniforms.dmSoft.value.subarray(i*3,i*3+3),72+i*4);
  ['Hip','Spine','Chest','Upper','Neck','LegL','LegR'].forEach((k,i)=>state.set(uniforms['dm'+k].value.elements,88+i*16));
  const cmd=device.createCommandEncoder(),output=ctx.getCurrentTexture();
  if(changed(lastBones,state.subarray(68))||refit||moved){
   queue.writeBuffer(motionState,0,state);
   const compute=cmd.beginComputePass();
   for(const [pipe,bind] of bodyPasses){
    compute.setPipeline(pipe);compute.setBindGroup(0,bind);compute.dispatchWorkgroups(Math.ceil(bodyCount/64))
   }
   compute.end()
  }
  const pass=cmd.beginRenderPass({colorAttachments:[{view:views[0],resolveTarget:hdr?views[2]:output.createView(),loadOp:'clear',storeOp:'discard'}],
   depthStencilAttachment:{view:views[1],depthLoadOp:'clear',depthStoreOp:hdr?'store':'discard',depthClearValue:1}});
  let triangles=0;
  for(const m of [...opaque,...transparent]){
   const o=objects.get(m)||prepare(m),g=m.geometry,a=g.attributes;
   const p=a.fitRest||a.position;
   if(o.pv!==p.version){queue.writeBuffer(o.position,0,p.array);o.pv=p.version}
   if(o.iv!==g.index.version){writeIndex(o.index,g.index.array);o.iv=g.index.version}
   const change=(a.color?.version||0)+(a.normal?.version||0)+(a.contactShade?.version||0);
   if(o.change!==change){fill(o,m);o.change=change}
   if(a.untiedPosition&&o.cv!==a.untiedPosition.version){
    queue.writeBuffer(o.pose,0,a.untiedPosition.array);o.cv=a.untiedPosition.version
   }
   state.set(m.matrixWorld.elements,32);
   state[52]=o.kind;
   if(o.kind<6){
    if(!o.snapshot){o.snapshot=new Float32Array(68);o.snapshot.set(state.subarray(0,68));queue.writeBuffer(o.uniform,0,state)}
    else if(changed(o.snapshot,state.subarray(0,68)))queue.writeBuffer(o.uniform,0,state,0,68)
   }else if(changed(o.snapshot??=new Float32Array(200),state))queue.writeBuffer(o.uniform,0,state);
   pass.setVertexBuffer(0,o.position);pass.setIndexBuffer(o.index,g.index.array.BYTES_PER_ELEMENT===4?'uint32':'uint16');
   for(const pipe of m.material.transparent?glassPipes:opaquePipes){
    pass.setPipeline(pipe);
    const level=m.material.map?.anisotropy||1;
    if(!o.groups.has(pipe))o.groups.set(pipe,group(pipe,[o.uniform,o.attr,o.pose,null,posed,topology,rows,o.map,sampler(level),null,null,null,null,...studioMaps,repeat]));
    pass.setBindGroup(0,o.groups.get(pipe));
    pass.drawIndexed(g.index.count);triangles+=g.index.count/3
   }
  }
  pass.end();
  if(hdr){
   const now=performance.now(),dt=now-previousDraw;
   if(dt>2&&dt<100)frameMs+=.09*(dt-frameMs);
   previousDraw=now;
   const projection=camera.projectionMatrix.elements;
   const samples=frameMs>22?4:frameMs>14?6:10;
   screenData.set([projection[10],projection[14],samples,H*projection[5]*.006]);
   queue.writeBuffer(screen,0,screenData);
   const postPass=cmd.beginRenderPass({colorAttachments:[{view:output.createView(),loadOp:'clear',storeOp:'store'}]});
   postPass.setPipeline(finish);postPass.setBindGroup(0,postGroup);postPass.draw(3);postPass.end()
  }
  queue.submit([cmd.finish()]);
  if(canvas.hidden){canvas.hidden=false;view.style.opacity='0'}
  api.triangles=triangles;api.output=output;
  return true
 }
 const api={active,canvas,device,hide,draw(){
  try{return draw()}catch(e){failed=true;hide();console.warn('WebGL fallback',e);return false}
 }};
 return api
}
