// MIT. NatuPy 0.1.0 code and coefficient attribution in THIRD_PARTY_NOTICES.md.
function natuMax269(coefficients,opts){
 const GRAVITY=9.80665,dtMax=.002;
 const points='T1 T2 U1 U2 U3 U4 U5 M1 M2 M3 M4 M5 N1 N2 N3 N4 N5 B2 B3'.split(' ');
 const {adult,side,condition}=opts;
 if(adult!==true||!['L','R'].includes(side)||!['bikini','none'].includes(condition))throw Error('成人モデル・左右・着用条件を確認してください');
 const model=coefficients[condition];
 if(model.volume_ml!==984.55||model.condition!==condition)throw Error('NatuPyの係数が一致しません');
 const sign=side==='L'?1:-1;
 const D=model.dynamics,P=points.map(k=>model.readout.points[k]);
 const rest=P.map(x=>[x.rest[0]*sign,x.rest[1],x.rest[2]]);
 const historyWeights=model.history.weights.map(row=>Float64Array.from(row)),cap=model.history.cap_mm,bend=model.readout.bend_limit;
 // Keep the long, dense history products separate from the short mixed vectors.
 function historySum(row){
  let sum=0;
  for(let i=0;i<row.length;i++)sum+=row[i]*history[i];
  return sum
 }
 const dot=(a,b)=>{let s=0; for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s};
 const sat=x=>x/Math.sqrt(1+x*x);
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const force=(d,r,rv)=>{
  const w=[d[3],d[4],d[5]],a=[d[6],d[7],d[8]],e=cross(a,r),ct=cross(w,cross(w,r)),co=rv?cross(w,rv):[0,0,0];
  return e.map((x,i)=>d[i]-x-ct[i]-2*co[i]+(i===1?GRAVITY:0))
 };
 const lag=(out,u0,u1,h,tau)=>{
  const k=h/tau,e=Math.exp(-k),m=-Math.expm1(-k)/k;
  for(let i=0;i<out.length;i++)out[i]=e*out[i]+(m-e)*u0[i]+(1-m)*u1[i];
 };
 const z=new Float64Array(5),v=new Float64Array(5),M=new Float64Array(25),Y=new Float64Array(5);
 const drive=new Float64Array(9),history=new Float64Array(196),stages=new Float64Array(147);
 const filtered=new Float64Array(3),readout=new Float64Array(57);
 const memory=[0,49,98,147].map(i=>history.subarray(i,i+49));
 const chain=[stages.subarray(0,49),stages.subarray(49,98),memory[3]];
 let past=null,prior=0,oldFeatures=null,invS,drag,straps;
 function tune(softness=1,damping=1){
  if(!(softness>=1&&softness<=2&&damping>=.25&&damping<=1))throw RangeError('NatuPy tune');
  invS=1/softness;drag=damping;
  const w=D.corner,k=1/Math.sqrt(softness);
  straps=D.straps.map(s=>({n:s.direction.map(t=>t*k),b:s.slack,d:s.damping*damping,
   preload:.5*(-s.slack+Math.sqrt(s.slack*s.slack+w*w))}));
 }
 tune(opts.softness,opts.damping);
 function integrate(h,d,arm){
  const r=[],rv=[];
  for(let i=0;i<3;i++){
   let dr=0,u=0; for(let k=0;k<5;k++){dr+=D.force[k][i]*z[k];u+=D.force[k][i]*v[k]}
   r[i]=D.center[i]+dr;rv[i]=u
  }
  const f=force(d,r,rv),i=d[3],j=d[4],k=d[5],sq=[i*i,j*j,k*k,i*j,j*k,i*k];
  for(let l=0;l<5;l++){
   let g=0;for(let a=0;a<3;a++)g+=D.force[l][a]*f[a]+D.spin[l][a]*d[6+a];
   Y[l]=D.arm[l]*arm+dot(D.spin_squared[l],sq)+g-dot(D.stiffness[l],z)*invS;
   for(let j=0;j<5;j++)M[l*5+j]=(l===j?1:0)+h*D.damping[l][j]*drag
  }
  for(const s of straps){
   const n=s.n,t=dot(n,z)-s.b,w=Math.sqrt(t*t+D.corner*D.corner);
   const load=.5*(t+w)-s.preload,dm=h*s.d*(.5*(1+t/w));
   for(let k=0;k<5;k++){
    Y[k]-=n[k]*load;const dmk=dm*n[k];
    for(let l=0;l<5;l++)M[5*k+l]+=dmk*n[l]
   }
  }
  const radius=Math.sqrt(dot(z,z)),stop=D.stop;
  if(radius>stop.radius)for(let a=0;a<5;a++)Y[a]-=stop.stiffness*(radius-stop.radius)/radius*z[a];
  for(let a=0;a<5;a++)Y[a]=v[a]+h*Y[a];
  for(let col=0;col<5;col++)for(let b=col+1;b<5;b++){
   const ratio=M[b*5+col]/M[col*5+col];
   for(let l=col;l<5;l++)M[b*5+l]-=ratio*M[col*5+l];
   Y[b]-=ratio*Y[col]
  }
  for(let a=4;a>=0;a--){let s=0;for(let b=a+1;b<5;b++)s+=M[a*5+b]*v[b];v[a]=(Y[a]-s)/M[6*a]}
  for(let a=0;a<5;a++)z[a]+=h*v[a]
 }
 function remember(d,p,h){
  const a=sat(d[0]/5),b=sat((d[1]+GRAVITY)/5),c=sat(d[2]/5),u=sat(d[3]/2.5),v=sat(d[4]/2.5),w=sat(d[5]/2.5),x=sat(d[6]/25),y=sat(d[7]/25),z=sat(d[8]/25);
  const now=[a,b,c,p,p*Math.abs(p),p*p,b*Math.abs(b),a*a,c*c,b*p,u,v,w,x,y,z,v*v,v*w,u*v,u*u,w*w,y*y,y*v,v*p,y*p,u*p,w*p,v*a,v*b,v*c,y*a,y*b,y*c,Math.abs(v)*v,Math.abs(y)*y,y*z,v*z,y*w,x*v,v*v*v,v*v*y,y*y*v,b*b,b*c,a*c,a*b,p*a,p*c,p*y*y];
  if(!oldFeatures){for(const dst of [...memory,...chain])dst.set(now)}
  else{
   lag(memory[0],oldFeatures,now,h,.018);lag(memory[1],oldFeatures,now,h,.075);lag(memory[2],oldFeatures,now,h,.24);
   const q=h/.030,e=Math.exp(-q),m=-Math.expm1(-q)/q;
   for(let j=0;j<49;j++){
    let u=oldFeatures[j],w=now[j];
    for(let i=0;i<3;i++){
     const old=chain[i][j];
     w=chain[i][j]=e*old+(m-e)*u+(1-m)*w;u=old
    }
   }
  }
  oldFeatures=now
 }
 function step(h,input,arm=0,display=true){
  if(!(h>0&&Number.isFinite(h)&&input.length===9&&input.every(Number.isFinite)&&Math.abs(arm)<=1.00001))throw RangeError('NatuPy step');
  const d=Array.from(input),p=arm*sign;
  if(sign<0){d[0]*=-1;d[4]*=-1;d[5]*=-1;d[7]*=-1;d[8]*=-1}
  if(past){
   const n=Math.max(1,Math.ceil(h/dtMax-1e-9));
   for(let k=0;k<n;k++){
    const t=(k+.5)/n;
    for(let j=0;j<9;j++)drive[j]=past[j]+(d[j]-past[j])*t;
    integrate(h/n,drive,prior+(p-prior)*t)
   }
   lag(filtered,force(past,D.center),force(d,D.center),h,.015)
  }
  past=d;prior=p;
  // Integrate the full history at every substep. Only the last one needs
  // the 19 point readout, which feeds the visible pose, not the integrator.
  remember(d,p,h);
  if(!display)return;
  const q=Array.from(z,x=>x/Math.sqrt(1+(x/bend)**2)),f=[...z,p];
  for(let i=0;i<5;i++)for(let j=i;j<5;j++)f.push(q[i]*q[j]);
  f.push(p*Math.abs(p),p*p);
  for(const x of v)f.push(x/Math.sqrt(1+(x/.9)**2));
  for(const x of filtered)f.push(x/Math.sqrt(1+(x/23)**2));
  for(let i=0;i<19;i++){
   const point=P[i],r=point.weights.map(w=>dot(f,w)),s=Math.sqrt(dot(r,r)),l=point.limit;
   const capped=l+.5*l*(1-Math.exp(-(s-l)/(.5*l)));
   for(let j=0;j<3;j++){
    const k=3*i+j,inertial=s>l?r[j]*capped/s:r[j];
    readout[k]=(j?1:sign)*(inertial+.001*Math.max(-cap,Math.min(cap,historySum(historyWeights[k]))))
   }
  }
  return readout
 }
 function reset(){for(const a of [z,v,history,stages,filtered,readout])a.fill(0);past=null;prior=0;oldFeatures=null}
 return {points,side,condition,volume_ml:model.volume_ml,rest,step,tune,reset}
}
// NatuPy 0.1.0, adapted for the two supported states. See THIRD_PARTY_NOTICES.md.
// Keep the two side histories independent. The pelvis has no dedicated coefficient
// set in 0.1.0: mirror the unsupported response into local rear-facing coordinates.
function makeInertia(coefficients,hasTop){
 const gravity=9.80665,still=[0,-gravity,0,0,0,0,0,0,0];
 const sample=(side,condition,softness,damping)=>natuMax269(coefficients,{side,adult:true,condition,softness,damping});
 const pair=()=>['L','R'].map(s=>({
  held:sample(s,'bikini',1.18,.95),
  bust:sample(s,'none',1.22,.98),
  seat:sample(s,'none',1.39,1)
 }));
 const bank=pair(),unloaded=pair();
 const weights=[.04,.05,.10,.13,.21,.13,.10,.17,.35,.81,.35,.17,.12,.63,2.52,.63,.12,.20,.28];
 const sum=weights.reduce((a,b)=>a+b,0);
 const travel=[new Float64Array(3),new Float64Array(3),new Float64Array(3),new Float64Array(3)];
 let calls=0,support=hasTop?0:1;
 const clamp=(n,l,h)=>Math.min(h,Math.max(l,n));
 function reset(){
  for(const row of [...bank,...unloaded])for(const a of Object.values(row))if(a){a.reset();a.step(1/120,still,0)}
  for(const vector of travel)vector.fill(0);
  support=hasTop?0:1
 }
 function transfer(q,held,j,response,elastic,fade){
  const out=travel[j],rear=j>1;
  const limits=rear?[.0064,.0105,.0072]:[.0078,.0142,.0082];
  for(let d=0;d<3;d++){
   let value=0;
   for(let k=0;k<19;k++){
    const i=3*k+d;
    const air=held?held[i]+support*(q[i]-held[i]):q[i];
    const impulse=!response?0:elastic?elastic[i]+support*(response[i]-elastic[i]):response[i];
    value+=weights[k]*(air+impulse*fade*(d===0?.63:1.))
   }
   const r=value/sum*(d===0?1.25:d===1?1.08:rear?-1.04:1.10);
   out[d]=limits[d]*Math.tanh(r/limits[d])
  }
 }
 // A change in support supplies force only while the attachment is unloading.
 // All subsequent travel, lag and damping come from the 19-point readout.
 function unload(age,duration){
  return age>0&&age<duration?Math.sin(Math.PI*age/duration)**2:0
 }
 // Keep a quiet breathing state running in parallel, as the initial release
 // transient dies out. Re-tying clears the release response only.
 function decay(time){
  if(time<0||time>1.38)return 0;
  let q=clamp((time-.32)/1.06,0,1);
  return (1-q)*(1-q)*(1+2*q)
 }
 const fresh=()=>[0,-gravity,0,0,0,0,0,0,0];
 function run(model,h,f,input,display){
  if(!model)return null;
  if(!f){
   if(model.loaded){model.reset();model.step(h,still,0,false);model.loaded=false}
   return null
  }
  model.loaded=true;calls++;return model.step(h,input,0,display);
 }
 function advance(dt,now,moving,pose,idle){
  if(!(dt>0))return;
  const elapsed=key=>{
   const a=moving?.get(key);
   return a?.loose?a.time-a.ties[0].duration:-1e4
  };
  const neck=elapsed('neck'),tape=elapsed('tape'),left=elapsed('left'),right=elapsed('right');
  const n=Math.max(1,Math.ceil(dt*120-1e-6)),h=dt/n,eps=.003;
  for(let step=0;step<n;step++){
   const ago=(n-1-step)*h,t=now-ago,na=neck-ago,ba=tape-ago;
   const before=pose(t-eps,idle),at=pose(t,idle),after=pose(t+eps,idle);
   const dd=k=>(after[k]+before[k]-2*at[k])/(eps*eps),vel=k=>(after[k]-before[k])/(2*eps);
   function local(bust){
    const roll=bust?'chestRoll':'hipRoll',yaw=bust?'chestYaw':'hipYaw';
    return [-dd(bust?'cx':'px')-gravity*at[roll],-gravity-dd(bust?'cy':'py'),(bust?-1:1)*dd(bust?'cz':'pz'),0,vel(yaw),vel(roll),0,dd(yaw),dd(roll)]
   }
   const chest=local(true),pelvis=local(false);
   // Reaction of the upper body against the planted pelvis. Do not animate
   // the hip joint itself or move either foot away from the ground.
   pelvis[0]-=.13*chest[0];pelvis[1]-=.11*(chest[1]+gravity);pelvis[2]+=.13*chest[2];
   const target=(!hasTop||na>=0&&ba>=0)?1:na>=0?.43:ba>=0?.27:0;
   support+=(target-support)*(-Math.expm1(-h/.064));
   for(let i=0;i<2;i++){
    const side=i?-1:1,row=bank[i],pulse=unloaded[i],d=fresh(),e=fresh();
    if(hasTop){
     const a=unload(na-(i?.009:0),ba>na?.123:.104)*(ba>na?.80:.47);
     const b=unload(ba-(i?0:.008),na>ba?.116:.098)*(na>ba?.73:.35);
     d[1]-=gravity*(a+b);
     d[0]+=side*(.56*a+.81*b);
     d[2]+=1.52*a+.69*b
    }
    const main=(i?right:left)-ago,far=(i?left:right)-ago;
    const p=unload(main,.112)*(far>main?.63:.50);
    const follow=unload(far-.038,.129)*(main>far?.25:.073);
    e[0]+=side*(2.25*p-1.17*follow);
    e[1]-=gravity*(p+follow);
    e[2]+=2.92*p+1.23*follow;
    const bt=Math.max(decay(na),decay(ba)),st=Math.max(decay(main),decay(far));
    const display=step===n-1;
    const b=row.bust.step(h,chest,0,display),a=row.held?.step(h,chest,0,display);
    const loose=run(pulse.bust,h,bt,d,display),held=run(pulse.held,h,bt,d,display);
    const seat=row.seat.step(h,pelvis,0,display),rear=run(pulse.seat,h,st,e,display);
    if(display){
     transfer(b,a,i,loose,held,bt);
     transfer(seat,null,2+i,rear,null,st)
    }
    calls+=row.held?3:2
   }
  }
 }
 reset();
 return {advance,reset,travel,get samples(){return calls},get blend(){return clamp(support,0,1)}}
}

// Standing idle. The same rest frame feeds the skin and the cloth.
function standingOffsets(e,bn){ let x=Math.sin(e*1.55),m=Math.sin(e*.52),g=Math.sin(e*.83+1.2);bn("spine",.25*x,.5*m,.45*g),bn("chest",-.7*x,.3*m,.25*g),bn("upperChest",-.45*x,0,0),bn("neck",.5*x,0,-.35*g),bn("head",.5*Math.sin(e*.71),1.1*Math.sin(e*.37+.6),.9*Math.sin(e*.46)),bn("leftShoulder",0,0,.8*x),bn("rightShoulder",0,0,-.8*x),bn("leftUpperArm",0,.8*m,-.6*x),bn("rightUpperArm",0,.8*m,.6*x) }
function idleSample(t,enabled){
 const w=enabled?1:0;
 const x=w*Math.sin(t*1.55),m=w*Math.sin(t*.52),g=w*Math.sin(t*.83+1.2);
 const inhale=(w+x)*.5,low=w*(.5+.5*Math.sin((t-.15)*1.55));
 const rad=Math.PI/180,spineRoll=rad*.45*g,chestRoll=rad*.70*g,chestYaw=rad*.80*m;
 // The pelvis is fixed in the standing animation. Use the motion of the
 // rib cage to drive secondary motion instead of adding a second hip cycle.
 const cx=-.12318*spineRoll-.10*chestRoll+.064*chestYaw;
 const cy=.0037*inhale,cz=.0064*inhale;
 return {px:0,py:0,pz:0,cx,cy,cz,hipRoll:0,hipYaw:0,chestRoll,chestYaw,w,inhale,low,t}
}
function standingRig(mesh,rig,decode){
 const B=Fabric3D.Bone, M=mesh.matrix.constructor, Vec=mesh.position.constructor;
 const bones=rig.bones.map(r=>{const a=new B();a.name=r.name;return a});
 const byName=Object.fromEntries(bones.map(b=>[b.name,b])),heads={},cache={},rest=[],inverse=new M();
 const J=decode(rig.j,Uint8Array),W=decode(rig.w);
 if(mesh.geometry.attributes.position.count!==rig.n)throw Error('Fabric Simulator skin count');
 for(const r of rig.bones)heads[r.name]=new Vec(...r.head);
 // Adapt the source's upperChest channel between this rig's chest and neck.
 // It is a pivot only. All skin indices and the original 60 bones stay intact.
 const adapter=new B(),pivot=heads.Chest.clone().lerp(heads.Neck,.51),upperCache=new M();
 adapter.name='UpperChest';byName.Chest.add(adapter);
 adapter.position.copy(pivot).sub(heads.Chest);
 for(const r of rig.bones){
  const bridge=['Shoulder_L','Shoulder_R','Neck'].includes(r.name);
  const b=byName[r.name],p=bridge?adapter:r.parent&&byName[r.parent];
  (p||mesh).add(b);b.position.copy(heads[r.name]);
  if(p)b.position.sub(bridge?pivot:heads[r.parent]);
  rest.push(b.position.clone());cache[b.name]=new M();
 }
 const matrices=bones.map(b=>cache[b.name].elements);
 const xyz=(a,b,c)=>new Vec(a,b,c);
 const handBones=[];
 for(let i=0;i<5;i++)for(const side of ['L','R']){
  const sign=side==='L'?1:-1;
  const digit=['Index','Middle','Ring','Little','Thumb'][i];
  const axis=(i===4?xyz(.53,-sign*.81,-sign*.20):xyz(.13-.036*i,.025,-sign)).normalize();
  handBones.push({sign,i,axis,joints:['Proximal','Intermediate','Distal'].map(s=>byName[digit+s+'_'+side])})
 }
 const channels={spine:byName.Spine,chest:byName.Chest,upperChest:adapter,neck:byName.Neck,head:byName.Head,
  leftShoulder:byName.Shoulder_L,rightShoulder:byName.Shoulder_R,leftUpperArm:byName.UpperArm_L,rightUpperArm:byName.UpperArm_R};
 const deg=Math.PI/180;
 const rotate=(name,x,y,z)=>channels[name].rotation.set(deg*x,deg*y,deg*z,'XYZ');
 function evaluate(p){
  const {t}=p;
  for(let i=0;i<bones.length;i++){bones[i].position.copy(rest[i]);bones[i].quaternion.identity()}
  adapter.quaternion.identity();
  if(p.w)standingOffsets(t,rotate);
  // Retain the independent finger articulation on the source wrist.
  const fade=Math.max(0,Math.min(1,t/.90)),w=p.w*fade*fade*(3-2*fade);
  for(const {i,axis,sign,joints} of handBones){
   const a=t*(1.31+i*.036)+sign*1.06-i*.29;
   // Tendons curl each phalanx in succession. The thumb opposes the palm.
   for(let j=0;j<3;j++){
    const m=a-.21*j;
    let d=([5.8,7.3,8.8,10.2,3.3][i]+[1.85,1.85,2.1,2.25,1.2][i]*Math.sin(m)+.54*Math.sin(2.15*m+sign+i*.49))*w;
    joints[j].quaternion.setFromAxisAngle(axis,d*Math.PI/180*[1,.90,.48][j]);
    if(!j){
     joints[j].rotateX(w*[-.037,-.016,-.006,.045,0][i])
    }
   }
  }
  mesh.updateWorldMatrix(true,true);
  inverse.copy(mesh.matrixWorld).invert();
  upperCache.multiplyMatrices(inverse,adapter.matrixWorld);
  for(let k=0;k<3;k++){
   const e=upperCache.elements;
   e[k+12]-=e[k]*pivot.x+e[k+4]*pivot.y+e[k+8]*pivot.z
  }
  for(const b of bones){
   const a=cache[b.name].multiplyMatrices(inverse,b.matrixWorld);
   const m=a.elements,h=heads[b.name];
   for(let k=0;k<3;k++)m[k+12]-=m[k]*h.x+m[k+4]*h.y+m[k+8]*h.z
  }
 }
 return {evaluate,cache,matrices,J,W,bones,heads,upperCache,channels}
}

// The cloth solver and skin contact table share a moving reference frame.
// Apply one deformation to both surfaces, released vertices and pick targets.
// It becomes exactly the identity at the feet, so the floor never follows a pose.
function makeFabricMotion(v,model,coefficients){
 const {pc,basePos,baseN}=model;
 const rig=standingRig(pc,model.rig,decodeTyped);
 const inertia=makeInertia(coefficients,!!v.S.wear.Riviera_Top);
 const shift=pc.matrixWorld.elements[13],sway=inertia.travel;
 const arm=new Float32Array(model.rig.n),limb=rig.bones.map(b=>/Arm|Hand|Shoulder|Distal|Intermediate|Proximal/.test(b.name));
 for(let i=0;i<arm.length;i++)for(let j=i*4;j<i*4+4;j++)if(limb[rig.J[j]])arm[i]+=rig.W[j];
 const ramp=(a,b,x)=>{const r=(x-a)/(b-a);return r<=0?0:r>=1?1:r*r*(3-2*r)};
 // Both sides of the axillary fold move with the expanding rib cage.
 // Blend back to the authored arm weights as the arm leaves the torso.
 // Keep the original rig labels for the independent hip collision query.
 const armMotion=arm.slice();
 for(let i=0,j=0;i<arm.length;i++,j+=3){
  const x=Math.abs(basePos[j]),y=basePos[j+1],z=Math.abs(basePos[j+2]);
  const inside=ramp(.165,.118,x)*ramp(1.207,1.242,y)*ramp(1.352,1.306,y)*ramp(.071,.032,z);
  armMotion[i]*=1-inside
 }
 let clock=0,idle=true,pose=idleSample(0,true),motions=0;
 const {J,W,matrices,cache}=rig;
 const h=cache.Hips.elements,s=cache.Spine.elements,c=cache.Chest.elements,u=rig.upperCache.elements,n=cache.Neck.elements;
 // Morph the actual attachment in the vertex shader. The solver and picking
 // operate in rest space. Only seven rigid transforms, two breathing weights
 // and four soft-tissue translations need to cross to the GPU each frame.
 const softMotion=`
 uniform vec3 dmBreath,dmSoft[4];
 float dmRamp(float a,float b,float x){
  float f=clamp((x-a)/(b-a),0.,1.);
  return f*f*(3.-2.*f);
 }
 vec3 dmSoftOffset(vec3 p,float trunkWeight){
  float x=p.x,y=p.y,z=p.z,ax=abs(x);
  vec3 d=vec3(0.);
  if(y>.77&&ax<.202&&trunkWeight>0.){
   if(y>.938){
    float trunk=trunkWeight*dmRamp(.186,.123,ax),front=dmRamp(-.026,.085,z);
    float rib=dmRamp(1.012,1.174,y)*dmRamp(1.392,1.270,y)*trunk;
    float waist=dmRamp(.938,1.061,y)*dmRamp(1.195,1.079,y)*trunk;
    d+=dmBreath.x*rib*vec3(x*.025*(1.-.55*dmRamp(.10,.16,z)),.00245*(.42+.58*front),.0070*front-.00115*(1.-front));
    d+=dmBreath.y*waist*vec3(.015*x,.00067,.00405*front);
   }
   if(y>1.103&&y<1.343&&z>.061){
    float w=dmRamp(.064,.168,z)*dmRamp(1.107,1.171,y)*dmRamp(1.344,1.248,y)*dmRamp(.001,.044,ax)*dmRamp(.164,.124,ax);
    d+=trunkWeight*w*(x<0.?dmSoft[1]:dmSoft[0]);
   }else if(y<1.031&&z<-.023){
    float w=dmRamp(-.025,-.103,z)*dmRamp(.782,.868,y)*dmRamp(1.021,.925,y)*dmRamp(.011,.059,ax)*dmRamp(.174,.106,ax);
    d+=trunkWeight*w*(x<0.?dmSoft[3]:dmSoft[2]);
   }
  }
  return d;
 }
 `;
 const clothPose=`
 uniform mat4 dmHip,dmSpine,dmChest,dmUpper,dmNeck,dmLegL,dmLegR;
 ${softMotion}
 vec3 dmOffset(vec3 p){
  p.y-=dmBreath.z;
  float x=p.x,y=p.y;
  if(y<=.119)return vec3(0.);
  vec4 v=vec4(p,1.);
  vec3 d;
  if(y<=.738)d=(x>=0.?dmLegL*v:dmLegR*v).xyz;
  else {
   if(y<1.108)d=mix((dmHip*v).xyz,(dmSpine*v).xyz,dmRamp(.984,1.108,y));
   else if(y<1.204)d=mix((dmSpine*v).xyz,(dmChest*v).xyz,dmRamp(1.108,1.204,y));
   else if(y<1.302)d=mix((dmChest*v).xyz,(dmUpper*v).xyz,dmRamp(1.204,1.302,y));
   else d=mix((dmUpper*v).xyz,(dmNeck*v).xyz,dmRamp(1.302,1.419,y));
   if(y<.883)d=mix(d,(x>=0.?dmLegL*v:dmLegR*v).xyz,dmRamp(.883,.738,y));
  }
  d=d-p+dmSoftOffset(p,1.);
  return d*dmRamp(.119,.188,y);
 }
 `;
 const breathing=new Float32Array([0,0,shift]),softPose=new Float32Array(12);
 const clothUniforms={
  dmHip:{value:cache.Hips},dmSpine:{value:cache.Spine},dmChest:{value:cache.Chest},
  dmUpper:{value:rig.upperCache},dmNeck:{value:cache.Neck},
  dmLegL:{value:cache.UpperLeg_L},dmLegR:{value:cache.UpperLeg_R},
  dmBreath:{value:breathing},dmSoft:{value:softPose}
 };
 function bindCloth(m){
  const g=m.geometry,mat=m.material,old=mat.onBeforeCompile,ck=mat.customProgramCacheKey();
  mat.onBeforeCompile=function(sh,r){
   old.call(this,sh,r);
   Object.assign(sh.uniforms,clothUniforms);
   // The seam hook can be added later. This must run after its override.
   sh.vertexShader=clothPose+sh.vertexShader.replace('#include <project_vertex>',
    '#include <project_vertex>\nmvPosition.xyz+=mat3(viewMatrix)*dmOffset(transformed+modelMatrix[3].xyz);gl_Position=projectionMatrix*mvPosition;')
  };
  mat.customProgramCacheKey=()=>ck+'-cloth-pose-v1';mat.needsUpdate=true;
  // Retain CPU readback for geometry inspection and export, without making
  // Three.js allocate or stream an extra buffer during ordinary rendering.
  let readback;
  Object.defineProperty(g.attributes,'fitMotion',{configurable:true,get(){
   const P=m.fitWorld,T=g.attributes.untiedPosition?.array;
   const data=readback??=attr(new Float32Array(P.length)),D=data.array;
   for(let j=0,k=0;j<P.length;j+=3,k+=4){
    if(T&&T[k+3]>.5)deform(T[k],T[k+1],T[k+2],D,j,-1);
    else deform(P[j],P[j+1],P[j+2],D,j,-1)
   }
   return data
  }})
 }
 for(const [k,holder] of Object.entries(v.holder))if(v.S.wear[k])holder.traverse(m=>{if(m.fitWorld)bindCloth(m)});
 // The body retains its authored skinning weights and normal corrections.
 const stride=11,liveBasis=new Float64Array(stride);
 function basis(x,y,z,armMix,t,j){
  const ax=Math.abs(x);
  t[j]=y<1.108?ramp(.984,1.108,y):y<1.204?ramp(1.108,1.204,y):y<1.302?ramp(1.204,1.302,y):ramp(1.302,1.419,y);
  t[j+1]=Math.max(ramp(.883,.738,y),armMix);
  t[j+2]=ramp(.119,.188,y);
  let rib=0,abdominal=0,front=0,soft=0;
  let side=x<0?1:0;
  if(y>.77&&ax<.202&&armMix<1){
   if(y>.938){
    const trunk=(1-armMix)*ramp(.186,.123,ax);
    rib=ramp(1.012,1.174,y)*ramp(1.392,1.270,y)*trunk;
    front=ramp(-.026,.085,z);
    abdominal=ramp(.938,1.061,y)*ramp(1.195,1.079,y)*trunk;
   }
   if(y>1.103&&y<1.343&&z>.061){
    soft=ramp(.064,.168,z)*ramp(1.107,1.171,y)*ramp(1.344,1.248,y)*ramp(.001,.044,ax)*ramp(.164,.124,ax)
   }else if(y<1.031&&z<-.023){
    soft=ramp(-.025,-.103,z)*ramp(.782,.868,y)*ramp(1.021,.925,y)*ramp(.011,.059,ax)*ramp(.174,.106,ax);
    side+=2
   }
  }
  t[j+3]=x*.025*rib*(1.-.55*ramp(.10,.16,z));
  t[j+4]=.00245*rib*(.42+.58*front);
  t[j+5]=rib*(.0070*front-.00115*(1-front));
  t[j+6]=.015*x*abdominal;
  t[j+7]=.00067*abdominal;
  t[j+8]=.00405*abdominal*front;
  t[j+9]=soft*(1-armMix);t[j+10]=side
 }
 function deform(x,y,z,out,j,vertex,t=liveBasis,o=0){
  y-=shift;
  if(y<=.119){out[j]=out[j+1]=out[j+2]=0;return}
  if(t===liveBasis)basis(x,y,z,vertex>=0?armMotion[vertex]:0,t,0);
  const q=t[o],one=1-q,weight=t[o+1],foot=t[o+2];
  const l=y<1.108?h:y<1.204?s:y<1.302?c:u,r=y<1.108?s:y<1.204?c:y<1.302?u:n;
  let dx=one*(l[0]*x+l[4]*y+l[8]*z+l[12])+q*(r[0]*x+r[4]*y+r[8]*z+r[12])-x;
  let dy=one*(l[1]*x+l[5]*y+l[9]*z+l[13])+q*(r[1]*x+r[5]*y+r[9]*z+r[13])-y;
  let dz=one*(l[2]*x+l[6]*y+l[10]*z+l[14])+q*(r[2]*x+r[6]*y+r[10]*z+r[14])-z;
  if(weight>0){
   let a=0,b=0,d=0;
   if(vertex>=0){
    for(let k=4*vertex;k<4*vertex+4;k++){
     const w=W[k];if(!w)break;
     const m=matrices[J[k]];
     a+=w*(m[0]*x+m[4]*y+m[8]*z+m[12]);
     b+=w*(m[1]*x+m[5]*y+m[9]*z+m[13]);
     d+=w*(m[2]*x+m[6]*y+m[10]*z+m[14])
    }
   }else{
    const m=x>=0?cache.UpperLeg_L.elements:cache.UpperLeg_R.elements;
    a=m[0]*x+m[4]*y+m[8]*z+m[12];
    b=m[1]*x+m[5]*y+m[9]*z+m[13];
    d=m[2]*x+m[6]*y+m[10]*z+m[14]
   }
   dx+=weight*(a-x-dx);dy+=weight*(b-y-dy);dz+=weight*(d-z-dz)
  }
  const A=pose.inhale,B=pose.low,soft=t[o+9];
  dx+=A*t[o+3]+B*t[o+6];dy+=A*t[o+4]+B*t[o+7];dz+=A*t[o+5]+B*t[o+8];
  if(soft>0){
   const a=sway[t[o+10]];dx+=soft*a[0];dy+=soft*a[1];dz+=soft*a[2]
  }
  out[j]=dx*foot;out[j+1]=dy*foot;out[j+2]=dz*foot
 }
 const tri=pc.geometry.index.array,area=new Float32Array(arm.length);
 let offset,normalFix,restCross,world,bodyWeights;
 // Cache the reference area vectors until the fabric pressure changes.
 let normalRevision=-1;
 function referenceNormals(P,init){
  for(let k=0;k<tri.length;k+=3){
   const i=tri[k]*3,j=tri[k+1]*3,l=tri[k+2]*3;
   const x=P[j]-P[i],y=P[j+1]-P[i+1],z=P[j+2]-P[i+2];
   const u=P[l]-P[i],v=P[l+1]-P[i+1],w=P[l+2]-P[i+2];
   const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
   if(restCross){restCross[k]=nx;restCross[k+1]=ny;restCross[k+2]=nz}
   if(init){
    const mag=Math.hypot(nx,ny,nz);area[i/3]+=mag;area[j/3]+=mag;area[l/3]+=mag
   }
  }
  if(restCross)normalRevision=pc.fitRevision
 }
 function correctNormals(P,D){
  if(normalRevision!==pc.fitRevision)referenceNormals(P);
  const a=normalFix.array;a.fill(0);
  for(let i=0;i<world.length;i++)world[i]=P[i]+D[i];
  for(let k=0;k<tri.length;k+=3){
   const i=tri[k]*3,j=tri[k+1]*3,l=tri[k+2]*3;
   const x=world[j]-world[i],y=world[j+1]-world[i+1],z=world[j+2]-world[i+2];
   const u=world[l]-world[i],v=world[l+1]-world[i+1],w=world[l+2]-world[i+2];
   const r=y*w-z*v-restCross[k],s=z*u-x*w-restCross[k+1],t=x*v-y*u-restCross[k+2];
   a[i]+=r;a[i+1]+=s;a[i+2]+=t;a[j]+=r;a[j+1]+=s;a[j+2]+=t;a[l]+=r;a[l+1]+=s;a[l+2]+=t
  }
  for(let i=0;i<a.length;i+=3){
   const d=1/Math.max(area[i/3],1.e-12);a[i]*=d;a[i+1]*=d;a[i+2]*=d
  }
  normalFix.needsUpdate=true
 }
 let bodyRevision=-1,lastRead=-1;
 function readBody(){
  if(lastRead===motions)return;
  if(!offset){
   const size=pc.fitWorld.length;
   offset=attr(new Float32Array(size)).setUsage(35048);
   normalFix=attr(new Float32Array(size)).setUsage(35048);
   restCross=new Float64Array(tri.length);world=new Float64Array(size);
   bodyWeights=new Float64Array(arm.length*stride)
  }
  const P=pc.fitWorld,D=offset.array;
  if(bodyRevision!==pc.fitRevision){
   if(bodyRevision<0){
    for(let j=0,i=0;j<P.length;j+=3,i++)basis(P[j],P[j+1]-shift,P[j+2],armMotion[i],bodyWeights,i*stride);
   }else for(const area of pc.fitAreas){
    if(area.revision<=bodyRevision)continue;
    for(let v=0;v<area.i.length;v++){
     const i=area.i[v],j=3*i;
     if(j<P.length)basis(P[j],P[j+1]-shift,P[j+2],armMotion[i],bodyWeights,i*stride)
    }
   }
   bodyRevision=pc.fitRevision
  }
  for(let j=0,i=0;j<P.length;j+=3,i++)deform(P[j],P[j+1],P[j+2],D,j,i,bodyWeights,i*stride);
  offset.needsUpdate=true;
  correctNormals(P,D);
  lastRead=motions
 }
 // Store connectivity once. The positions are the live pressure-deformed
 // surface. Re-evaluate the one-ring of each vertex for area-weighted normals.
 function liveSkin(){
  const gl=v.renderer?.getContext(),count=arm.length,bones=[...matrices,u];
  const width=512,texels=3*count+tri.length,rowCount=bones.length*3;
  if(!gl||!Fabric3D.DataTexture||rowCount+64>gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS)||
     gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)<2||
     gl.getParameter(gl.MAX_TEXTURE_SIZE)<Math.max(width,Math.ceil(texels/width))||
     texels>=16777216)return null;
  // On software rasterizers the one-ring work would run on the CPU once
  // per corner instead of once per vertex. Keep the linear CPU pass there.
  const info=gl.getExtension('WEBGL_debug_renderer_info');
  if(info&&/swiftshader|llvmpipe|softpipe|basic render driver/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)))return null;
  function table(length){
   const height=Math.ceil(length/width);
   const t=new Fabric3D.DataTexture(new Float32Array(4*width*height),width,height,undefined,Fabric3D.FloatType);
   t.needsUpdate=true;
   return t
  }
  const surface=table(count),topology=table(texels),rows=new Float32Array(4*rowCount);
  const data=topology.image.data,cur=new Uint32Array(count);
  for(let f=0;f<tri.length;f++)cur[tri[f]]++;
  for(let i=0,next=count*3;i<count;i++){
   const k=12*i,degree=cur[i];
   data[k]=cur[i]=next;next+=degree;
   data[k+1]=next;data[k+2]=1/Math.max(area[i],1.e-12);
   let sum=0;
   for(let j=0;j<4;j++){
    const l=4*i+j;
    data[k+4+j]=3*J[l];data[k+8+j]=W[l];sum+=W[l]
   }
   data[k+3]=sum-1
  }
  function face(a,b,c){
   const i=4*cur[a]++;
   data[i]=b;data[i+1]=c
  }
  for(let i=0;i<tri.length;i+=3){
   const a=tri[i],b=tri[i+1],c=tri[i+2];
   face(a,b,c);face(b,c,a);face(c,a,b)
  }
  let revision=-1;
  function update(){
   if(revision!==pc.fitRevision){
    const dst=surface.image.data,P=pc.fitWorld;
    for(let i=0,j=0,k=0;i<count;i++,j+=3,k+=4){
     dst[k]=P[j];dst[k+1]=P[j+1];dst[k+2]=P[j+2];dst[k+3]=armMotion[i]
    }
    surface.needsUpdate=true;revision=pc.fitRevision
   }
   // Subtract the identity at double precision before uploading. This
   // preserves small differences between neighboring vertex displacements.
   for(let i=0,k=0;i<bones.length;i++){
    const m=bones[i];
    for(let r=0;r<3;r++,k+=4){
     rows[k]=m[r]-(r===0);rows[k+1]=m[r+4]-(r===1);
     rows[k+2]=m[r+8]-(r===2);rows[k+3]=m[r+12]
    }
   }
  }
  const uniforms={dmSurface:{value:surface},dmTopology:{value:topology},dmRows:{value:rows},
   dmSoft:clothUniforms.dmSoft,dmBreath:clothUniforms.dmBreath};
  const [hip,spine,chest,upper,neck]=[h,s,c,u,n].map(m=>3*bones.indexOf(m));
  const shader=`
  uniform highp sampler2D dmSurface,dmTopology;
  uniform vec4 dmRows[${rowCount}];
  ${softMotion}
  vec4 dmRead(highp sampler2D tab,int i){
   return texelFetch(tab,ivec2(i&511,i>>9),0);
  }
  vec3 dmDelta(int k,vec4 p){
   return vec3(dot(dmRows[k],p),dot(dmRows[k+1],p),dot(dmRows[k+2],p));
  }
  vec3 dmPose(int id,vec4 a){
   vec4 p=vec4(a.xyz,1.);
   p.y-=dmBreath.z;
   float y=p.y;
   if(y<=.119)return vec3(0.);
   float w=max(dmRamp(.883,.738,y),a.w);
   vec3 d=vec3(0.);
   if(w<1.){
    if(y<1.108)d=mix(dmDelta(${hip},p),dmDelta(${spine},p),dmRamp(.984,1.108,y));
    else if(y<1.204)d=mix(dmDelta(${spine},p),dmDelta(${chest},p),dmRamp(1.108,1.204,y));
    else if(y<1.302)d=mix(dmDelta(${chest},p),dmDelta(${upper},p),dmRamp(1.204,1.302,y));
    else d=mix(dmDelta(${upper},p),dmDelta(${neck},p),dmRamp(1.302,1.419,y));
   }
   if(w>0.){
    ivec4 j=ivec4(dmRead(dmTopology,id*3+1));
    vec4 b=dmRead(dmTopology,id*3+2);
    vec3 m=p.xyz*dmRead(dmTopology,id*3).w+b.x*dmDelta(j.x,p);
    if(b.y>0.)m+=b.y*dmDelta(j.y,p);
    if(b.z>0.)m+=b.z*dmDelta(j.z,p);
    if(b.w>0.)m+=b.w*dmDelta(j.w,p);
    d=mix(d,m,w);
   }
   return (d+dmSoftOffset(p.xyz,1.-a.w))*dmRamp(.119,.188,y);
  }
  void dmBody(int id,out vec3 delta,out vec3 normalDelta){
   vec4 meta=dmRead(dmTopology,id*3),a=dmRead(dmSurface,id);
   delta=dmPose(id,a);
   vec3 r=vec3(0.);
   for(int i=int(meta.x);i<int(meta.y);i++){
    ivec2 j=ivec2(dmRead(dmTopology,i).xy);
    vec4 b=dmRead(dmSurface,j.x),c=dmRead(dmSurface,j.y);
    vec3 u=b.xyz-a.xyz,v=c.xyz-a.xyz;
    vec3 e=dmPose(j.x,b)-delta,f=dmPose(j.y,c)-delta;
    r+=cross(u+e,v+f)-cross(u,v);
   }
   normalDelta=r*meta.z;
  }
  `;
  return {shader,uniforms,update,key:'-live-skin-'+[rowCount,hip,spine,chest,upper,neck].join('-')}
 }
 referenceNormals(pc.fitWorld,true);
 const skin=liveSkin();
 const mat=pc.material,old=mat.onBeforeCompile,ck=mat.customProgramCacheKey();
 if(skin){
  // Keep exact CPU positions/normals available for inspection and export.
  // Non-enumerable attributes don't create a second stream on every draw.
  const attrs=pc.geometry.attributes;
  Object.defineProperty(attrs,'fitMotion',{configurable:true,get(){readBody();return offset}});
  Object.defineProperty(attrs,'fitNormal',{configurable:true,get(){readBody();return normalFix}})
 }
 mat.onBeforeCompile=function(sh,r){
  old.call(this,sh,r);
  if(skin)Object.assign(sh.uniforms,skin.uniforms);
  const preamble=skin?skin.shader:'attribute vec3 fitMotion;\nattribute vec3 fitNormal;\n';
  const apply=skin?'vec3 fitMotion,fitNormal; dmBody(gl_VertexID,fitMotion,fitNormal);':'';
  sh.vertexShader=preamble+sh.vertexShader
   .replace('#include <project_vertex>','#include <project_vertex>\nmvPosition.xyz+=mat3(viewMatrix)*fitMotion;gl_Position=projectionMatrix*mvPosition;')
   .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\n'+apply+'objectNormal=normalize(objectNormal+fitNormal);')
 };
 mat.customProgramCacheKey=()=>ck+(skin?skin.key:'-si-motion-v3');mat.needsUpdate=true;
 function refresh(){
  pose=idleSample(clock,idle);rig.evaluate(pose);
  breathing[0]=pose.inhale;breathing[1]=pose.low;
  for(let i=0;i<4;i++)softPose.set(sway[i],3*i);
  motions++;
  if(skin)skin.update();
  else{
   readBody();
   if(!pc.geometry.attributes.fitMotion){
    pc.geometry.setAttribute('fitMotion',offset);
    pc.geometry.setAttribute('fitNormal',normalFix)
   }
  }
 }
 function advance(dt,moving){
  if(!Number.isFinite(dt)||dt<=0)return;
  if(!idle&&!moving?.size)return;
  clock+=dt;
  inertia.advance(dt,clock,moving,idleSample,idle);
  refresh()
 }
 const temp=new Float64Array(3);
 function project(p){
  deform(p.x,p.y,p.z,temp,0,-1);p.x+=temp[0];p.y+=temp[1];p.z+=temp[2];return p
 }
 function unproject(p){
  const x=p.x,y=p.y,z=p.z;
  for(let i=0;i<4;i++){deform(p.x,p.y,p.z,temp,0,-1);p.x=x-temp[0];p.y=y-temp[1];p.z=z-temp[2]}
  return p
 }
 function reset(){inertia.reset();refresh()}
 function pause(off){idle=!off;clock=0;reset();v.draw()}
 refresh();
 return {skinGPU:skin?.uniforms,clothGPU:clothUniforms,advance,reset,pause,project,unproject,rig,isArm:(i,j,k)=>arm[i]+arm[j]+arm[k]>1.5,
  get idle(){return idle},
  get stats(){return {frames:motions,engine:'NatuPy 0.1.0',samples:inertia.samples,blend:inertia.blend,pose,
   bust:[Array.from(sway[0]),Array.from(sway[1])],seat:[Array.from(sway[2]),Array.from(sway[3])]}}
 }
}
