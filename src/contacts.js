// MIT © 2027 AiDeNier
// Optional Jacobi self-contact and floor friction for released panels.
// Each node reads the same snapshot. Separate dispatches fence the hash build.
async function contactSolver(device){
 const module=device.createShaderModule({code:` struct Point { p:vec4f, prev:vec4f, rest:vec4f }
 @group(0) @binding(0) var<storage,read_write> points:array<Point>;
 @group(0) @binding(1) var<storage,read_write> heads:array<atomic<u32>>;
 @group(0) @binding(2) var<storage,read_write> nextId:array<u32>;
 @group(0) @binding(3) var<storage,read_write> output:array<vec4f>;
 @group(0) @binding(4) var<storage,read_write> settings:array<vec4f>;
 fn bucket(q:vec3i)->u32{
  let v=vec3u(q);
  return ((v.x*73856093u) ^ (v.y*19349663u) ^ (v.z*83492791u))&16383u;
 }
 @compute @workgroup_size(64)
 fn build(@builtin(global_invocation_id) id:vec3u){
  let i=id.x;if(i>=arrayLength(&points)){return;}
  nextId[i]=atomicExchange(&heads[bucket(vec3i(floor(points[i].p.xyz*80.0)))],i+1u);
 }
 @compute @workgroup_size(64)
 fn project(@builtin(global_invocation_id) id:vec3u){
  let i=id.x;if(i>=arrayLength(&points)){return;}
  let a=points[i];let params=settings[0];
  let cell=vec3i(floor(a.p.xyz*80.0));
  var correction=vec3f(0);
  if(params.w>0.0){
   for(var k=0;k<27;k++){
    let q=cell+vec3i(k%3,k/3%3,k/9)-1;
    var j=atomicLoad(&heads[bucket(q)]);
    while(j!=0u){
     let t=j-1u;j=nextId[t];let b=points[t];
     if(t==i||any(vec3i(floor(b.p.xyz*80.0))!=q)){continue;}
     let d=a.p.xyz-b.p.xyz;let d2=dot(d,d);
     let r=select(0.0084,0.006,params.z>0.0&&a.rest.w*b.rest.w!=0.0);
     let rest=a.rest.xyz-b.rest.xyz;
     if(d2<r*r&&d2>=1e-12&&dot(rest,rest)>=0.00070){
      correction+=d*(0.43*(r*inverseSqrt(d2)-1.0));
     }
    }
   }
  }
  var p=a.p.xyz+correction*min(1.0,0.008/max(1e-8,length(correction)));
  var prev=a.prev.xyz;
  let floorY=params.x+select(0.0063,0.0057,params.z>0.0);
  let height=p.y-floorY;
  if(params.w==0.0&&height<0.0025){
   let v=p.xz-prev.xz;let speed=length(v);
   let reach=1.0-smoothstep(0.00015,0.0025,height);
   let normal=max(a.p.w,prev.y-p.y);
   let friction=params.y*(1.0-0.53*a.prev.w)*max(0.00022,normal);
   let stick=speed<1.32*friction;
   if(stick&&reach>0.999&&settings[i+1u].x<0.0&&speed<0.0014){
    p=vec3f(prev.x,p.y,prev.z);
   }else{
    let t=reach*select(min(1.0,friction/max(speed,1e-9)),1.0,stick);
    prev+=vec3f(v.x,0,v.y)*t;
   }

   if(height<0.0005){prev.y=p.y;}
  }
  output[2u*i]=vec4f(p,1.0);output[2u*i+1u]=vec4f(prev,0.0);
 }
`});
 const pipes=await Promise.all(['build','project'].map(entryPoint=>
  device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint}})));
 const stats={self:0,floor:0,disabled:false};
 function disable(error){
  if(!stats.disabled)console.warn('Using CPU contacts',error);
  stats.disabled=true
 }
 device.lost.then(disable);
 device.addEventListener('uncapturederror',disable);
 function panel(n,rest,labels,top){
  const B=GPUBufferUsage,buf=(size,usage)=>device.createBuffer({size,usage});
  const input=new Float32Array(12*n),params=new Float32Array(4+4*n);
  const buffers=[buf(n*48,B.STORAGE|B.COPY_DST),buf(65536,B.STORAGE|B.COPY_DST),
   buf(n*4,B.STORAGE),buf(n*32,B.STORAGE|B.COPY_SRC),buf(params.byteLength,B.STORAGE|B.COPY_DST)];
  const read=buf(n*32,B.MAP_READ|B.COPY_DST);
  const groups=pipes.map((pipe,k)=>device.createBindGroup({layout:pipe.getBindGroupLayout(0),
   entries:buffers.slice(0,k?5:3).map((buffer,binding)=>({binding,resource:{buffer}}))}));
  for(let i=0;i<n;i++){
   input.set(rest.subarray(3*i,3*i+3),12*i+8);input[12*i+11]=labels[i]
  }
  let disposed=false;
  async function solve(self,pos,old,drop,ground,fld){
   if(disposed||stats.disabled)return false;
   try{
    params.set([ground,drop.floorMu,+top,+self]);
    for(let i=0,j=0,k=0;i<n;i++,j+=3,k+=12){
     for(let d=0;d<3;d++){input[k+d]=pos[j+d];input[k+4+d]=old[j+d]}
     input[k+3]=drop.support[i];input[k+7]=drop.line[i];params[4+i*4]=fld[i]
    }
    device.queue.writeBuffer(buffers[0],0,input);
    device.queue.writeBuffer(buffers[4],0,params);
    const cmd=device.createCommandEncoder();
    if(self)cmd.clearBuffer(buffers[1]);
    const pass=cmd.beginComputePass();
    for(let k=self?0:1;k<2;k++){
     pass.setPipeline(pipes[k]);pass.setBindGroup(0,groups[k]);pass.dispatchWorkgroups(Math.ceil(n/64))
    }
    pass.end();cmd.copyBufferToBuffer(buffers[3],0,read,0,n*32);
    device.queue.submit([cmd.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    if(disposed||stats.disabled)return false;
    const out=new Float32Array(read.getMappedRange());
    for(let j=0;j<out.length;j++)if(!Number.isFinite(out[j])||(j%8===3&&out[j]!==1))throw Error('Invalid contact result');
    for(let i=0,j=0,k=0;i<n;i++,j+=3,k+=8){
     for(let d=0;d<3;d++){pos[j+d]=out[k+d];old[j+d]=out[k+4+d]}
    }
    stats[self?'self':'floor']++;
    return true
   }catch(e){if(!disposed)disable(e);return false}
   finally{if(read.mapState==='mapped')read.unmap()}
  }
  return {solve,dispose(){disposed=true;read.destroy();for(const b of buffers)b.destroy()}}
 }
 return {stats,panel,disable}
}
