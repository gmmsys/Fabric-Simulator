// MIT © 2027 AiDeNier
// Ties are strips with a fixed length,
// a loop, a weighted end and (where fitted) ferrules. The two sides are independent.
function tieWorkshop(V,table,cage,model){
 const {pc,changeLoad,fittedContacts,fitPatterns}=model;
 // Standing release only. Kilograms, metres and seconds. These are dry
 // Estimated dry textile properties for the Riviera tricot.
 const earthG=9.80665,halfRho=.5*1.229;
 const fabricStyles={
  //                       g/m²   Cd  openness  bend   stretch  skin    floor
   2:['tricot',             190,1.28, .04,     .038,  .064,    .34,    .48],
 };
 function standingDrop(){
  return true
 }
 const p3=(x=0,y=0,z=0)=>new V.Vector(x,y,z),clamp=(x,a=0,b=1)=>Math.max(a,Math.min(x,b)),soft=t=>(t=clamp(t),t*t*(3-2*t)),step=(l,h,v)=>soft((v-l)/(h-l)),lerp=(x,y,t)=>x+(y-x)*t;
 const by=id=>document.getElementById(id),pY=p3(0,1,0),valid=new Set(Object.keys(table).map(Number));
 const caches=new WeakMap(),seen=new Map(),work=new Map(),moving=new Map(),patches=new WeakMap();
 let look=0,cap=null,life=0,epoch=0;
 const activeState=()=>false;
 function center(X,i,n,out=p3()){
  let x=0,y=0,z=0;
  for(let j=i*3,e=j+n*3;j<e;j+=3){x+=X[j];y+=X[j+1];z+=X[j+2]}
  return out.set(x/n,y/n,z/n)
 }
 function live(m){return m.fitWorld}
 function surface(m){
  if(patches.has(m))return patches.get(m);
  const g=m.geometry,P=g.attributes.position,a=new P.constructor(new Float32Array(P.count*4),4);
  a.setUsage(35048);g.setAttribute('untiedPosition',a);
  const mat=m.material,prior=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  mat.onBeforeCompile=function(sh,r){
   prior?.call(this,sh,r);
   const anchor='#include <project_vertex>';
   if(!sh.vertexShader.includes(anchor))throw Error('結び紐の頂点処理を追加できません');
   sh.vertexShader='attribute vec4 untiedPosition;\n'+sh.vertexShader.replace(anchor,
    'if(untiedPosition.w>.5){transformed=untiedPosition.xyz-modelMatrix[3].xyz;}\n'+anchor)
  };
  mat.customProgramCacheKey=()=>key+'-untie269';mat.needsUpdate=true;
  const data={g,attr:a,X:a.array,oldIndex:null,origin:m.fitLocal||P.array,mat,color:g.attributes.color,originalDye:g.attributes.color?.array.slice()};
  patches.set(m,data);m.frustumCulled=false;
  return data
 }
 function splitSeam(part,mid,limit,on){
  const {g}=part;
  if(on===!!part.oldIndex)return;
  if(!on){g.index.array.set(part.oldIndex);g.index.needsUpdate=true;part.oldIndex=null;return}
  const F=g.index.array;part.oldIndex=F.slice();
  let cuts=0;
  for(let j=0;j<F.length;j+=3){
   const l=Math.min(F[j],F[j+1],F[j+2]),r=Math.max(F[j],F[j+1],F[j+2]);
   if(r<limit&&l<mid&&r>=mid){F[j+1]=F[j+2]=F[j];cuts++}
  }
  if(cuts!==16)throw Error('首の折り返しの位置が異なります '+cuts);
  g.index.needsUpdate=true
 }
 function write(X,i,p){let b=i*4;X[b]=p.x;X[b+1]=p.y;X[b+2]=p.z;X[b+3]=1}
 function tangent(a,b,A=p3()){return A.subVectors(b,a).normalize()}
 function unitPlane(u,T,F){
  u.addScaledVector(T,-u.dot(T));
  if(u.lengthSq()<1e-7){
   u.copy(F);u.addScaledVector(T,-u.dot(T));
   if(u.lengthSq()<1e-7)u.set(1,0,0).addScaledVector(T,-T.x)
  }
  return u.normalize()
 }
 const point=p3();
 // For free ends the near side of the current posed skin is a one-sided
 // collision surface. Rasterize triangles in the local horizontal/vertical frame
 // of this knot, not that of the camera. Include the elastic and the garter clips.
 function lapAngle(){
  const bend=name=>{
   const q=V.bones[name+'UpperLeg'].quaternion;
   return Math.atan2(2*(q.y*q.z-q.w*q.x),1-2*(q.x*q.x+q.y*q.y))
  };
  return .784*step(.32,1.17,(bend('left')+bend('right'))*.5)
 }
 function barrier(direction,t){
  const L=86,H=98,mm=.0039,du=1/mm,ox=L/2,oy=H-19;
  const nx=direction.x,tx=direction.z,tz=-nx,field=new Float32Array(L*H);
  let nz=direction.z,ny=0,cy=1;
  const lap=t.action==='waist',bridge=lap?new Float32Array(L*H):null;
  let u0=0,v0=0,d0=0;
  const tier=null;
  const over=t.action==='back'||(look===4&&(t.action==='left'||t.action==='right'));
  function include(m,clip,span=null){
   const G=m.geometry,F=G.index?.array;
   if(!F)return;
   let b=caches.get(m);
   if(!b){
    const n=G.attributes.position.count;
    b={x:new Float32Array(n),y:new Float32Array(n),d:new Float32Array(n),tags:new Uint8Array(n)};caches.set(m,b)
   }
   const {x,y,d,tags}=b,X=live(m);
   for(let i=0,j=0;i<x.length;i++,j+=3){
    const v=y[i]=(X[j+1]*cy-X[j+2]*ny-v0)*du+oy;
    if(v< -6||v>H+6){tags[i]=v<0?4:8;continue}
    const u=x[i]=(X[j]*tx+X[j+2]*tz-u0)*du+ox;
    const w=d[i]=X[j]*nx+X[j+1]*ny+X[j+2]*nz;
    tags[i]=(u< -4?1:u>L+4?2:0)|(w<d0-.14?16:0)|(ny&&w>d0+.093?32:0)
   }
   const first=G.drawRange.start,last=Math.min(F.length,first+G.drawRange.count);
   for(let j=first;j<last;j+=3){
    const i=F[j],k=F[j+1],l=F[j+2];
    if(hip&&m===pc&&window.fabricMotion.isArm(i,k,l))continue;
    if(span&&(i<span[0]||i>=span[1]||k<span[0]||k>=span[1]||l<span[0]||l>=span[1]))continue;
    if(tags[i]&tags[k]&tags[l])continue;
    const ax=x[i],ay=y[i],bx=x[k],by=y[k],cx=x[l],cy=y[l];
    if(ay<-6||ay>H+6||by<-6||by>H+6||cy<-6||cy>H+6)continue;
    let x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(L-1,Math.floor(Math.max(ax,bx,cx))),
        y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(H-1,Math.floor(Math.max(ay,by,cy)));
    if(x0>x1||y0>y1)continue;
    const ex=bx-ax,ey=by-ay,fx=cx-ax,fy=cy-ay,det=ex*fy-fx*ey;
    if(Math.abs(det)<1e-7)continue;
    const inv=1/det,ad=d[i],ed=d[k]-ad,fd=d[l]-ad;
    for(let v=y0;v<=y1;v++)for(let u=x0;u<=x1;u++){
     const e=((u-ax)*fy-(v-ay)*fx)*inv,f=(ex*(v-ay)-ey*(u-ax))*inv;
     if(e<-.0002||f<-.0002||e+f>1.0002)continue;
     const w=ad+e*ed+f*fd+clip,index=v*L+u;
     if(w>field[index]&&(!ny||w<=d0+.093))field[index]=w
    }
   }
  }
  function depth(u,v){
   let ix=ox+(u-u0)*du,iy=oy+(v-v0)*du;
   if(ix<0||ix>=L-1||iy<0||iy>=H-1)return -1;
   const i=ix|0,j=iy|0,r=j*L+i;
   let a=field[r],b=field[r+1],c=field[r+L],e=field[r+L+1];
   // Do not interpolate a hole far behind a visible surface.
   const peak=Math.max(a,b,c,e),floor=peak-.008;
   if(peak<=-1)return -1;
   return lerp(lerp(Math.max(floor,a),Math.max(floor,b),ix-i),lerp(Math.max(floor,c),Math.max(floor,e),ix-i),iy-j)
  }
  const hip=t.action==='left'||t.action==='right',chest=t.action==='chest'||t.neck>0||t.action==='neck',back=t.action==='back'||t.action==='tape';
  let sampled=-1;
  const sampledRoot=p3();
  function sampling(root){
   // This chart lives in the knot's local frame. Pulling the tip or moving
   // the camera does not change the geometry under an anchored bow.
   if(!lap&&sampled===pc.fitRevision&&root.equals(sampledRoot))return;
   sampled=pc.fitRevision;sampledRoot.copy(root);
   // A waist bow rests above the lap when the legs bend together.
   // Rotate the contact chart towards the local upward normal so the
   // knee, further along the thigh, is not mistaken for the pelvis.
   if(lap){
    const elev=lapAngle();
    ny=Math.sin(elev);nz=cy=Math.cos(elev)
   }
   u0=root.x*tx+root.z*tz;v0=root.y*cy-root.z*ny;d0=root.x*nx+root.y*ny+root.z*nz;field.fill(-2);
   const parts=chest?['Body_Neck','Body_Torso','Body_Hips']:['Body_Torso','Body_Hips','Body_Legs'];
   include(pc,0);
   for(const key in V.S.wear)if(V.S.wear[key])V.holder[key]?.traverse(m=>{
    if(!m.isMesh||!m.visible||!m.fitWorld)return;
    if(over&&tier&&m===t.mesh){include(m,.00165,tier);return}
    if(/Trim|Garnet/.test(m.material.name))return;
    if(m.material.userData.fiber==='voile'&&!back)return;
    if(!m.material.name.startsWith('Line'))include(m,.0003)
   });
   // The pelvic crease is narrower than the finished tape. Give the
   // contact chart a bounded slope on both sides of this silhouette so
   // that a single row cannot drop from one support to the other.
   if(ny>.001){
    // A remote high point above the waist must not bridge over the
    // fixed point. Use only the supports towards the legs and extend
    // their influence gradually down the tape.
    bridge.set(field);
    const x=mm*2.68,y=mm*1.43;
    for(let p=0;p<L*H;p++)if((p/L|0)>=oy)field[p]=-2;
    for(let j=0;j<H;j++){
     const start=j*L,end=start+L-1;
     for(let p=start+1;p<=end;p++)field[p]=Math.max(field[p],field[p-1]-x);
     for(let p=end-1;p>=start;p--)field[p]=Math.max(field[p],field[p+1]-x)
    }
    for(let p=L;p<L*H;p++)field[p]=Math.max(field[p],field[p-L]-y);
    for(let p=L*(H-1)-1;p>=0;p--)field[p]=Math.max(field[p],field[p+L]-y);
    for(let j=0;j<H;j++){
     const t=step(.008,.031,(oy-j)*mm);
     for(let p=j*L;p<(j+1)*L;p++)field[p]=lerp(bridge[p],Math.max(bridge[p],field[p]),t)
    }
   }
   // Carry the hem ridge through the two-sided folds. Contact over a free
   // edge should end in a hanging tangent, not a vertical cut through the lace.
   if(over&&tier){
    for(let j=1;j<H-1;j++)for(let i=1;i<L-1;i++){
     const k=i+j*L;
     field[k]=Math.max(field[k],field[k-L]-mm*1.24,Math.max(field[k-1],field[k+1])-mm*1.10)
    }
    for(let j=H-2;j>=0;j--)for(let i=L-2;i>=1;i--){
     const k=i+j*L;
     field[k]=Math.max(field[k],field[k+L]-mm*.132,Math.max(field[k-1],field[k+1])-mm*.82)
    }
   }
  }
  function push(P,r=.004,k=1){
   const w=depth(P.x*tx+P.z*tz,P.y*cy-P.z*ny);
   if(w<= -1)return 0;
   const gap=(w+r)-(P.x*nx+P.y*ny+P.z*nz);
   if(gap>0){P.x+=k*gap*nx;P.y+=k*gap*ny;P.z+=k*gap*nz}
   return Math.max(0,gap)
  }
  function drape(P,r,k,ray){
   let cosine=ray?ray.x*nx+ray.y*ny+ray.z*nz:0;
   // An oblique view can place the cursor behind the thigh. In that
   // direction resolve the obstruction in the contact chart, not by
   // pushing the tip along a nearly grazing ray toward the knee.
   if(ny&&ray){
    const towards=step(.925,.975,cosine);
    if(towards<=0)return push(P,r,k);
    if(towards<1){
     ray.multiplyScalar(towards);ray.y+=(1-towards)*ny;ray.z+=(1-towards)*nz;
     ray.normalize();cosine=ray.y*ny+ray.z*nz
    }
   }
   if(cosine<.44)return push(P,r,k);
   let total=0;
   for(let it=0;it<4;it++){
    const w=depth(P.x*tx+P.z*tz,P.y*cy-P.z*ny);
    if(w<= -1)break;
    const gap=w+r-P.x*nx-P.y*ny-P.z*nz;
    if(gap<.00003)break;
    const step=Math.min(.025,gap*k/cosine);
    P.addScaledVector(ray,step);total+=step;
    if(k<.999)break
   }
   return total
  }
  function lapDirection(p){return p.set(nx,ny,nz)}
  function normalAt(p,v){
   const u=p.x*tx+p.z*tz,h=p.y*cy-p.z*ny,s=.008;
   const dx=depth(u+s,h)-depth(u-s,h),dy=depth(u,h+s)-depth(u,h-s);
   const a=Math.abs(dx)<.054?clamp(dx/(2*s),-1.26,1.26):0,b=Math.abs(dy)<.054?clamp(dy/(2*s),-1.26,1.26):0;
   return v.set(nx-a*tx,ny-b*cy,nz-a*tz+b*ny).normalize()
  }
  return{sampling,push,depth,field,direction:lapDirection,normalAt,get covers(){return !!(over&&tier)||ny>.001},get lap(){return ny>.001},facing:e=>ny*e.y+nz*e.z,drape}
 }
 // An inextensible centreline with two-edge bending constraints, semi-implicit
 // substeps, drag, contact and a weighted hem. Solve at 120 Hz at either playback speed.
 function strand(length,width,side,axis,edge,hasBead){
  const count=Math.max(12,Math.round(length/.0053)),ds=length/count,spacing=width*.45;
  const path=Array.from({length:count+1},()=>p3()),old=path.map(a=>a.clone());
  const w=new Float32Array(count+1).fill(1);w[0]=0;
  if(hasBead){w[count]=.36;w[count-1]=.75}
  let initialized=false,reservoir=0,time=0;
  const travel=p3(),drift=p3(),acc=p3(),root0=p3(),u=p3(axis.z,0,-axis.x);
  const offset=side*(width+.002);
  function load(source){
   for(let i=0;i<path.length;i++){source(i*ds,path[i]);old[i].copy(path[i])}
   initialized=true;root0.copy(path[0]);reservoir=0;parked=false
  }
  function segment(i,j,d,k){
   const a=path[i],b=path[j],x=b.x-a.x,y=b.y-a.y,z=b.z-a.z;
   const m=Math.sqrt(x*x+y*y+z*z);
   if(m<1e-9)return;
   const s=k*(m-d)/(m*(w[i]+w[j])),a0=s*w[i],b0=s*w[j];
   a.x+=x*a0;a.y+=y*a0;a.z+=z*a0;b.x-=x*b0;b.y-=y*b0;b.z-=z*b0
  }
  function launch(s){
   for(let i=1;i<=count;i++){
    const q=i/count;
    old[i].addScaledVector(axis,-.00053*q).addScaledVector(u,-s*.0013*q);
   }
  }
  // Friction must also resist the positional corrections made by the
  // length and bend solvers. Damping the incoming velocity alone lets
  // a curl continuously propel its end cap across a stationary floor.
  const contact=new Float32Array(count+1);
  const capPoint=p3(),correction=p3();
  let parked=false;
  function brakeCap(rad){
   const end=path[count],prior=old[count];
   // Static friction for the weighted end. Keep feeding the slack
   // above the floor while the end stays where it came to rest.
   // A real pull, a moving foot or a taut line releases the contact.
   if(end.y>ground+rad+.00036||end.distanceToSquared(path[0])>(.955*length)**2){
    parked=false;return
   }
   if(!parked){
    if(Math.abs(end.y-prior.y)>.00062||end.distanceToSquared(prior)>.00000121)return;
    capPoint.copy(end);parked=true;return
   }
   correction.subVectors(capPoint,end);
   if(correction.lengthSq()>.00000784){parked=false;return}
   // Move the last few millimetres as a section, keeping the bead
   // tangent and spreading a small residual over a compliant span.
   for(let i=count-8;i<=count;i++){
    const k=step(count-9,count-2,i);
    path[i].addScaledVector(correction,k);
    old[i].addScaledVector(correction,k).lerp(path[i],k*.71)
   }
   end.copy(capPoint);prior.copy(end)
  }
  function seat(i,r,weight,mat){
   const a=path[i],b=old[i],before=a.y;
   edge.push(a,r,weight);
   if(!mat||a.y>ground+.056)return;
   const bed=a.y<=ground+r+.00008;
   const lift=Math.max(0,a.y-before);
   if(!bed&&lift<.00001&&!contact[i])return;
   contact[i]+=lift;
   const x=a.x-b.x,z=a.z-b.z,d=Math.sqrt(x*x+z*z);
   if(!d||i<2)return;
   const mu=mat.floorMu*(hasBead&&i>=count-3?.84:1);
   const budget=mu*Math.max(.00024,Math.min(.0018,contact[i]));
   const stick=d<=budget*1.33;
   const loss=(stick?1:Math.min(.78,budget/d))*step(.34,.95,weight);
   a.x-=x*loss;a.z-=z*loss
  }
  function rest(){
   for(let i=0;i<=count;i++)old[i].copy(path[i]);
   root0.copy(path[0]);reservoir=0;parked=false
  }
  function simulate(root,dt,strength,exit=null){
   const sub=1/120;
   reservoir+=Math.min(.10,dt);
   let steps=Math.min(12,Math.floor((reservoir+1e-8)/sub));reservoir-=steps*sub;
   const mat=edge.fall;
   const hanging=hasBead&&!mat;
   const delta=drift.subVectors(root,root0);
   // Only a discontinuous pose change needs rigid transport. During the
   // fall, advance the attachment at each substep and keep free-end inertia.
   const rigid=mat?(delta.length()>.11+steps*.039?1:0):Math.min(1,delta.length()/.042);
   if(rigid>.0001)for(let i=1;i<=count;i++){
    const weight=rigid+(1-rigid)*.88*Math.exp(-.16*i);
    path[i].addScaledVector(delta,weight);old[i].addScaledVector(delta,weight)
   }
   if(!mat||rigid){root0.copy(root);parked=false}
   // As the bight slips free, the loose tail becomes a continuation
   // of the strap. Keep a bending constraint through the opening.
   const guided=exit&&exit.lengthSq()>.85;
   const straight=guided?step(0,.09,time):0;
   for(let h=0;h<steps;h++){
    time+=sub;
    const breeze=V.S.wind||0;
    const air=(1.95*Math.sin(time*3.1+.8*side)+1.65)*breeze;
    acc.set(air,-9.81,.53*air);
    if(mat){contact.fill(0);path[0].lerpVectors(root0,root,(h+1)/steps)}
    else path[0].copy(root);
    const pivot=path[0];
    const guideGain=mat?.18+.56*step(.007,.068,pivot.y-ground):1;
    for(let i=1;i<=count;i++){
     const a=path[i],b=old[i];
     if(mat){
      // An end bead has the same gravitational acceleration, but less
      // aerodynamic response and more inertia than the tape beside it.
      const wx=.42*air,wz=.25*air;
      drift.subVectors(a,b).multiplyScalar(1/sub);
      drift.y-=earthG*sub;drift.x-=wx;drift.z-=wz;
      const k=mat.cordK*w[i]*sub;
      drift.multiplyScalar(1/(1+k*drift.length()));
      drift.x+=wx;drift.z+=wz;drift.multiplyScalar(sub);
      if(drift.lengthSq()>.0016)drift.setLength(.040);
      if(a.y<=ground+Math.max(.0051,spacing+.0014)){
       const speed=Math.sqrt(drift.x*drift.x+drift.z*drift.z);
       const s=Math.max(0,1-mat.floorMu*earthG*sub*sub/Math.max(1.e-9,speed));
       drift.x*=s;drift.z*=s;
      }
      b.copy(a);a.add(drift)
     }else{
      const damping=hanging?(i===count?.954:.94):(i===count?.978:.963);
      drift.subVectors(a,b).multiplyScalar(damping);
      if(drift.lengthSq()>.000065)drift.setLength(.008);
      b.copy(a);
      a.add(drift).addScaledVector(acc,sub*sub);
     }
     const turn=i/count;
     if(!hasBead&&!mat){const curl=side*(.38+.22*Math.cos(4.3*turn+side))+.15*Math.sin(7.1*turn+.65*side);a.addScaledVector(u,sub*sub*curl);a.addScaledVector(axis,sub*sub*.25*Math.sin(5*turn+.6*side))}
     if(!mat)a.addScaledVector(u,offset*(1.5-1.1*turn)*sub*sub*16);
     if(guided){
      if(i<5)a.lerp(travel.copy(pivot).addScaledVector(exit,ds*i),.066*(5-i)*straight*guideGain);
      if(hasBead&&i>count-4&&a.y>ground+.015){
       const pre=path[i-1];drift.subVectors(a,pre);
       if(drift.y>-.58*ds)a.y-=(drift.y+.58*ds)*.045*straight
      }
     }else if(i<=4&&!mat){
      const aim=side*ds*i*(edge.lap?.34+.08*side:.54+.12*side);
      const now=(a.x-root.x)*u.x+(a.z-root.z)*u.z;
      a.addScaledVector(u,(aim-now)*.026*(5-i))
     }
    }
    for(let pass=0;pass<10;pass++){
     if(guided){
      if(pass===1||pass===5||pass===8){
       const gap=Math.min(.0082,Math.max(.0058,width*1.84));
       for(let i=0;i<count-3;i++)for(let j=i+4;j<=count;j++){
        if(path[i].distanceToSquared(path[j])<gap*gap)segment(i,j,gap,.68)
       }
      }
      const k=straight*guideGain*(pass<7?.086:.052);
      for(let i=1;i<4;i++)path[i].lerp(travel.copy(pivot).addScaledVector(exit,i*ds),k*(4-i))
     }
     for(let i=0;i+2<=count;i++)segment(i,i+2,1.998*ds,mat?(guided?.182:.085):guided?.36:.135);
     if(guided&&pass%2===0){
      // Spread a sharp transient fold over a bend radius longer than a
      // single link. A grounded tip can curl more tightly on the floor.
      for(let i=0;i+4<=count;i++){
       const lift=step(.009,.048,path[i+2].y-ground);
       if(path[i].distanceToSquared(path[i+4])<14.7456*ds*ds)
        segment(i,i+4,3.84*ds,.036+.125*lift)
      }
     }
     if(pass%2)for(let i=count;i>0;i--)segment(i-1,i,ds,1);
     else for(let i=0;i<count;i++)segment(i,i+1,ds,1);
     if(pass===0||pass===5||pass===9){
      if(!hasBead&&!mat)for(let i=1;i<=count;i++){
       const a=path[i],s=i/count;
       // Spread from the same centre tack. Clothes with a ridge carry
       // the hanging ribbon outward. Prevent both tails turning in unison.
       const spacingX=edge.lap?width*1.165+.00018:width*1.12+.0056;
       const min=side*spacingX*step(0,.037,i*ds);
       const off=(a.x-root.x)*u.x+(a.z-root.z)*u.z;
       const v=min-off;
       if(v*side>0)a.addScaledVector(u,v*.135);
       const dx=Math.sin(4.19*s+.71*side)*width*(edge.lap?.28:.46)*step(.02,.16,i*ds);
       a.addScaledVector(u,(min*1.10+dx-off)*(edge.lap?.060:.012))
      }
      for(let i=1;i<=count;i++){
       const rad=hasBead&&i>=count-4?.0049:Math.max(.00355,spacing+.0011);
       seat(i,rad,soft(i/3)*strength,mat)
      }
     }
    }
    // A final arc-length pass propagates tension from the attached end.
    // Carry positional corrections into the Verlet history to avoid injecting energy.
    for(let pass=0;pass<2;pass++){
     for(let i=1;i<=count;i++){
      const a=path[i-1],b=path[i],e=travel.subVectors(b,a);
      const len=e.length();if(len<1e-8)continue;
      e.multiplyScalar(ds/len-1);
      // Moving both positions together keeps the length correction from
      // becoming a new impulse at the end of a hanging tie.
      b.add(e);old[i].addScaledVector(e,hanging?1:.17);
      if(pass===0)seat(i,hasBead&&i>=count-3?.0049:Math.max(.00345,spacing+.001),strength*.88*soft(i/3),mat);
      else if(mat){
       const rad=hasBead&&i>=count-3?.0049:Math.max(.00345,spacing+.001);
       b.y=Math.max(b.y,ground+rad);
       if(contact[i]||b.y<=ground+rad+.0001){
        // Do not reuse a vertical contact correction as launch velocity.
        if(contact[i])old[i].y=Math.min(b.y,old[i].y+contact[i]);
        const friction=mat.floorMu*Math.max(.00028,contact[i]);
        const dx=b.x-old[i].x,dz=b.z-old[i].z;
        const t=Math.min(1,friction/Math.max(.000001,Math.sqrt(dx*dx+dz*dz)));
        old[i].x+=t*dx;old[i].z+=t*dz;
        if(old[i].y>=b.y-.0002)old[i].y=b.y
       }
      }
     }
    }
    if(hanging){
     // As the tie goes taut, remove only outward speed. Keep the swing.
     for(let i=1;i<=count;i++){
      const arm=travel.subVectors(path[i],pivot),len=arm.length(),span=ds*i;
      if(len<=span*.975)continue;
      const outward=drift.subVectors(path[i],old[i]).dot(arm);
      if(outward>0)old[i].addScaledVector(arm,step(.975,.999,len/span)*outward/(len*len))
     }
    }
    if(mat&&hasBead)brakeCap(.0049)
   }
   if(mat&&steps)root0.copy(root);
   path[0].copy(root)
  }
  function evaluate(s,out){
   const q=clamp(s/ds,0,count-1e-6),i=q|0;
   const a=path[i],b=path[i+1],l=path[Math.max(i-1,0)],r=path[Math.min(count,i+2)];
   const t=q-i,c=.5*t*(1-t),d=soft(t);
   return out.copy(a).lerp(b,d).addScaledVector(b,c*(1-t)).addScaledVector(l,-c*(1-t)).addScaledVector(r,-c*t).addScaledVector(a,c*t)
  }
  return {path,old,load,launch,rest,simulate,evaluate,length,ds,get active(){return initialized}}
 }

 const unpack=(s,T=Uint16Array)=>{
  const b=atob(s),bytes=new Uint8Array(b.length);
  for(let i=0;i<b.length;i++)bytes[i]=b.charCodeAt(i);
  return new T(bytes.buffer)
 };
 function findMesh(key,name,n){
  let out=null;
  V.holder[key]?.traverse(m=>{
   if(m.isMesh&&m.material.name===name&&m.geometry.attributes.position.count===n)out=m
  });
  if(!out)throw Error('布の対応を確認できません '+key+' '+name+' / '+n);
  return out
 }
 let ground=.052;
 function floorLevel(){
  const P=pc.fitWorld;ground=Infinity;
  for(let i=1;i<P.length;i+=3)ground=Math.min(ground,P[i]-.0025)
 }
 // Rebuild a sparse moving collision field from the original animated
 // body. Only active during release. The grid is independent of camera position.
 function bodySpace(){
  const list=fittedContacts;
  const number=list.reduce((s,q)=>s+q.index.length,0);
  // A released panel spans the tiny gaps around nails and toe tips. The
  // nearest skin sample there can belong to a downward facing lip. Build
  // separate support planes of each posed forefoot, keeping the passage
  // between the feet open. Plane distances agree on their common edge.
  const angles=[];
  for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++)for(let c=-2;c<=3;c++){
   if(Math.max(Math.abs(a),Math.abs(b),Math.abs(c))!==3)continue;
   const len=Math.hypot(a,b,c);
   if(c/len<-.46)continue;
   angles.push(a/len,b/len,c/len)
  }
  const slope=new Float32Array(angles),sides=slope.length/3;
  const bounds=new Float32Array(sides*2);
  const contacts=number+2*sides;
  const pos=new Float32Array(contacts*3),norm=new Float32Array(contacts*3),gar=new Float32Array(contacts);
  norm.set(slope,number*3);norm.set(slope,(number+sides)*3);
  // The simulation follows the cloth midsurface. A clasp or the outer
  // rim of the ribbon can still be closer to the posed foot than its
  // centre. Use the actual triangles for the small final displacement
  // of each whole cross section. Never scale the ring or the end cap.
  const footGrid=new Map(),cell=.006,hitPt=p3(),targetPt=p3();
  function contactGrid(P){
   footGrid.clear();
   const links=ankle.m.geometry.index.array;
   for(let t=0;t<links.length;t+=3){
    const a=3*links[t],b=3*links[t+1],c=3*links[t+2];
    const u=Math.floor(Math.min(P[a],P[b],P[c])/cell),U=Math.floor(Math.max(P[a],P[b],P[c])/cell);
    const v=Math.floor((Math.min(P[a+1],P[b+1],P[c+1])-ground)/cell),V=Math.floor((Math.max(P[a+1],P[b+1],P[c+1])-ground)/cell);
    if(v>24)continue;
    const w=Math.floor(Math.min(P[a+2],P[b+2],P[c+2])/cell),W=Math.floor(Math.max(P[a+2],P[b+2],P[c+2])/cell);
    for(let k=w;k<=W;k++)for(let j=v;j<=V;j++)for(let i=u;i<=U;i++){
     const key=i+64*j+4096*k;
     const slot=footGrid.get(key);
     if(slot)slot.push(t);else footGrid.set(key,[t])
    }
   }
  }
  const A0=p3(),B0=p3(),C0=p3(),u0=p3(),v0=p3(),d0=p3(),toBody=p3(),away=p3(),face=p3();
  // Closest feature of a triangle (face, edge or corner).
  function contactPoint(p,a,b,c){
   const A=A0.fromArray(formed,a),B=B0.fromArray(formed,b),C=C0.fromArray(formed,c);
   const u=u0.subVectors(B,A),v=v0.subVectors(C,A),d=d0.subVectors(p,A);
   const f=u.dot(d),g=v.dot(d);
   if(f<=0&&g<=0)return hitPt.copy(A);
   d.subVectors(p,B);
   const h=u.dot(d),i=v.dot(d);
   if(h>=0&&i<=h)return hitPt.copy(B);
   const w=f*i-h*g;
   if(w<=0&&f>=0&&h<=0)return hitPt.copy(A).addScaledVector(u,f/(f-h||1));
   d.subVectors(p,C);
   const j=u.dot(d),k=v.dot(d);
   if(k>=0&&j<=k)return hitPt.copy(C);
   const t=j*g-f*k;
   if(t<=0&&g>=0&&k<=0)return hitPt.copy(A).addScaledVector(v,g/(g-k||1));
   const q=h*k-j*i;
   if(q<=0&&i>=h&&j>=k)return hitPt.copy(B).lerp(C,(i-h)/(i-h+j-k||1));
   const inv=1/(q+t+w||1);
   return hitPt.copy(A).addScaledVector(u,t*inv).addScaledVector(v,w*inv)
  }
  function setClearance(X,begin,end,passes=2){
   if(!toeCap||!formed||!X[begin*4+3]||X[begin*4+1]>ground+.139)return;
   const p=targetPt.set(0,0,0);
   for(let j=4*begin;j<4*end;j+=4){p.x+=X[j];p.y+=X[j+1];p.z+=X[j+2]}
   p.multiplyScalar(1/(end-begin));
   if(Math.abs(p.x)>.099||p.z<-.059||p.z>.151)return;
   let radius2=0;
   for(let j=4*begin;j<4*end;j+=4){
    const x=X[j]-p.x,y=X[j+1]-p.y,z=X[j+2]-p.z;
    radius2=Math.max(radius2,x*x+y*y+z*z)
   }
   const rad=Math.min(.007,Math.sqrt(radius2))+.00058;
   const links=ankle.m.geometry.index.array;
   let best=(rad+.004)**2,found=false;
   const span=best<=cell*cell?1:2;
   const h=Math.floor(p.x/cell)+64*Math.floor((p.y-ground)/cell)+4096*Math.floor(p.z/cell);
   for(let m=-span;m<=span;m++)for(let l=-span;l<=span;l++)for(let n=-span;n<=span;n++){
    const block=footGrid.get(h+m*4096+l*64+n);if(!block)continue;
    for(const t of block){
     const q=contactPoint(p,3*links[t],3*links[t+1],3*links[t+2]),d=q.distanceToSquared(p);
     if(d>=best)continue;
     face.crossVectors(u0,v0);
     if(face.lengthSq()<1e-22)continue;
     best=d;found=true;away.copy(face);toBody.subVectors(p,q)
    }
   }
   if(!found)return;
   const dir=away.dot(toBody)<0?-1:1;
   const gap=dir*Math.sqrt(best);
   if(gap>=rad)return;
   if(Math.abs(gap)>.0000001)away.copy(toBody).multiplyScalar(1/gap);
   else away.normalize();
   const w=Math.min(.008,rad-gap);
   for(let j=4*begin;j<4*end;j+=4){
    X[j]+=w*away.x;X[j+1]=Math.max(ground+.0007,X[j+1]+w*away.y);X[j+2]+=w*away.z
   }
   if(passes&&w>.00014)setClearance(X,begin,end,passes-1);
  }
  let formed=null,toeCap=false,footRevision=0,capRevision=-1;
  function fitCap(){
   toeCap=false;
   if(!ankle||!standingDrop())return;
   for(const part of busts.values())if(part.fallMaterial&&part.released){toeCap=true;break}
   if(!toeCap)return;
   if(capRevision===footRevision)return;
   capRevision=footRevision;
   const A=live(ankle.m);
   gar.fill(0,number);
   if(formed){
    let moved=false;
    // Only the sole and forefoot enter contactGrid (up to 15 cm above the floor).
    // Releasing a waist or chest band cannot move those triangles.
    for(let i=0;i<A.length;i+=3){
     if(A[i+1]>ground+.20&&formed[i+1]>ground+.20)continue;
     if(Math.abs(formed[i]-A[i])>.00018||Math.abs(formed[i+1]-A[i+1])>.00018||Math.abs(formed[i+2]-A[i+2])>.00018){moved=true;break}
    }
    if(!moved)return
   }
   (formed??=new Float32Array(A.length)).set(A);contactGrid(formed);bounds.fill(-Infinity);
   for(let k=0;k<A.length;k+=3){
    const x=A[k],y=A[k+1],z=A[k+2],left=x<0;
    if(y-ground>.062||z<(left?frontLo:frontHi)-.049)continue;
    const index=left?sides:0;
    for(let i=index,j=0;i<index+sides;i++,j+=3){
     const d=slope[j]*x+slope[j+1]*y+slope[j+2]*z;
     if(d<=bounds[i])continue;
     bounds[i]=d;
     const a=3*(number+i);pos[a]=x;pos[a+1]=y;pos[a+2]=z
    }
   }
  }
  function capContact(x,y,z,first){
   let gap=-Infinity,pick=0;
   for(let i=first,j=0;i<first+sides;i++,j+=3){
    const d=x*slope[j]+y*slope[j+1]+z*slope[j+2]-bounds[i];
    if(d>gap){gap=d;pick=i}
   }
   return number+pick
  }
  const size=.024,S=64,D=96,W=S*D,hash=new Int32Array(W*S),next=new Int32Array(number);
  const at=(x,y,z)=>Math.floor(x/size)+32+(Math.floor(y/size)+8)*S+(Math.floor(z/size)+28)*W;
  const visitor=new Int32Array(27);
  for(let k=0;k<27;k++)visitor[k]=k%3-1+((k/3|0)%3-1)*S+((k/9|0)-1)*W;
  // Index only populated neighbours. Low bits correspond to the original
  // z/y/x traversal, including the seam tie-break at the centre cell.
  const nearby=new Uint32Array(hash.length),gap2=new Float64Array(9);
  // Support polygons for the two animated soles, sampled from the loaded
  // foot mesh. The markers at the sole are sparser than the toe edge.
  const footprint=[new Float32Array(16),new Float32Array(16)];
  const axesX=Float32Array.from({length:16},(_,i)=>Math.cos(Math.PI*i/8));
  const axesZ=Float32Array.from({length:16},(_,i)=>Math.sin(Math.PI*i/8));
  const ankle=list.find(o=>o.key==='Body_Feet');
  const land={dx:0,dz:0};
  // When the feet are close, the clearance patches used by the particles
  // can overlap. Track a separate, continuous medial boundary on the actual
  // skin. Both fabric layers follow the same narrow passage between the toes.
  let insideLo,insideHi,frontLo,frontHi;
  // In a standing pose the inner arch is a real passage. A convex hull of
  // two padded moving footprints would push neighbouring points to opposite
  // ends of the foot. Sample the medial edge of each sole at each depth.
  const channelL=new Float32Array(128),channelR=channelL.slice(),stepZ=.0025;
  // The collision mesh changes with garment pressure, not the rendering clock.
  let ledgeRevision=-1,heelZ=0;
  function innerArch(x,y,z,r){
   if(!ankle||y>ground+.064||Math.abs(x)>.05)return false;
   if(ledgeRevision!==footRevision){
    ledgeRevision=footRevision;heelZ=Math.min(frontLo,frontHi)-.263;
    channelL.fill(-1);channelR.fill(1);
    const X=live(ankle.m),A=ankle.skin.A;
    for(let j=0;j<X.length;j+=3){
     if(X[j+1]>ground+.078)continue;
     const k=(X[j+2]-heelZ)/stepZ;
     for(let a=Math.max(0,Math.ceil(k-4)),b=Math.min(127,Math.floor(k+4));a<=b;a++){
      const edge=.00038*Math.max(0,Math.abs(k-a)-1.8);
      if(A[j]<0)channelL[a]=Math.max(channelL[a],X[j]-edge);
      else channelR[a]=Math.min(channelR[a],X[j]+edge)
     }
    }
   }
   const t=(z-heelZ)/stepZ,a=Math.floor(t);if(a<0||a>126)return false;
   const l=lerp(channelL[a],channelL[a+1],t-a),h=lerp(channelR[a],channelR[a+1],t-a);
   const mid=(l+h)/2,half=(h-l)/2,dx=x-mid,excess=Math.abs(dx)-half;
   if(half>.068||half<.001||excess>.021)return false;
   const wall=Math.max(.00075,half-r-0);
   const e=Math.max(0,Math.abs(dx)-wall);
   const taper=1-step(.013,.033,y-ground);
   land.dx=-Math.sign(dx)*Math.min(e,.0035)*taper;land.dz=0;
   return true
  }
  function standingSole(x,y,z,r){
   // The normal contact solver supports cloth on the instep. Only keep it
   // out from *under* a planted sole here. Never teleport a point all the
   // way across the foot if two projected footprints overlap.
   if(y>=ground+.022)return false;
   if(innerArch(x,y,z,Math.min(.00385,r)))return Math.abs(land.dx)>.00003;
   const pad=Math.min(.0042,r)-.0104,fade=1-step(.007,.022,y-ground);
   const contour=footprint[x<0?1:0];
   let best=1,side=0;
   for(let a=0;a<16;a++){
    const d=contour[a]+pad-x*axesX[a]-z*axesZ[a];
    if(d<.00004)return false;
    if(d<best){side=a;best=d}
   }
   const p=fade*Math.min(best+.00004,.0028);
   land.dx=axesX[side]*p;land.dz=axesZ[side]*p;
   return p>.00003
  }
  function toeClearance(X,j,stationary=false){
   if(stationary&&innerArch(X[j],X[j+1],X[j+2],.00225)){
    X[j]+=land.dx;return
   }
   if(!ankle||X[j+1]>ground+.066)return;
   const span=insideHi-insideLo;
   if(span<=.001||span>.056)return;
   const last=Math.min(frontHi,frontLo),z=last-X[j+2];
   if(z<-.035||z>.132)return;
   const centre=(insideHi+insideLo)*.5,dx=X[j]-centre,x=Math.abs(dx);
   const lim=Math.max(.00045,.5*span-.00245),e=x-lim;
   if(e<=-.0021||e>.022)return;
   const w=(1-step(.0105,.022,e))*(1-step(.042,.066,X[j+1]-ground))*
           step(-.035,-.006,z)*(1-step(.082,.132,z))*(1-step(.034,.056,span));
   // Compress the excess width gradually; don't collapse all inner folds
   // to one line or invert small triangles at the edge of the contact.
   const flex=e+.0021,move=flex*flex/(flex+.0021);
   X[j]-=Math.sign(dx)*w*move
  }
  // A stride can move an entire toe box through a falling edge in one
  // display frame. Sample the front of the raised forefoot in an oblique
  // plane, so adjacent points cannot be sent to opposite sides of a toe.
  const toeProfiles=[0,1].map(()=>({tip:-2,low:2,active:false,chart:new Float32Array(96*96)}));
  const fwd=0.8146164741766521,rise=0.58,tPitch=.0034;
  function strideProfile(skin,A){
   for(const p of toeProfiles){p.tip=-2;p.low=2;p.inner=1;p.active=false}
   for(let i=0;i<skin.length;i+=3){
    const m=toeProfiles[+(A[i]>0)],y=skin[i+1]-ground;
    if(y>.117)continue;
    if(y<.069)m.inner=Math.min(m.inner,A[i]>0?skin[i]:-skin[i]);
    m.tip=Math.max(m.tip,skin[i+2]);m.low=Math.min(m.low,y)
   }
   // A taut panel can span both forefeet while the swing foot
   // crosses the support foot. Only the fabric between them needs a
   // continuous surface. Leave the outer edge free to pass below the sole.
   const overlap=1-step(.035,.085,Math.abs(toeProfiles[0].tip-toeProfiles[1].tip));
   const squeeze=1-step(.012,.019,toeProfiles[0].inner+toeProfiles[1].inner);
   for(const m of toeProfiles){
    m.hold=overlap*squeeze;
    m.active=m.hold>0&&m.low>.017&&m.low<.086;
    if(m.active)m.chart.fill(-1)
   }
   if(!toeProfiles[0].active&&!toeProfiles[1].active)return;
   for(let i=0;i<skin.length;i+=3){
    const q=+(A[i]>0),m=toeProfiles[q];
    if(!m.active)continue;
    const z=skin[i+2]-m.tip,y=skin[i+1]-ground,x=skin[i];
    if(z<-.123||y>.159)continue;
    const a=Math.round(48+x/tPitch),b=Math.round(13+(fwd*y-rise*z)/tPitch);
    if(a<0||a>=96||b<0||b>=96)continue;
    const j=a+b*96;
    m.chart[j]=Math.max(m.chart[j],fwd*z+rise*y)
   }
  }
  function stepOver(X,j,limit=1){
   const x=X[j],alt=X[j+1]-ground;
   if(alt>.158||alt<.018||Math.abs(x)>.133)return;
   for(const m of toeProfiles){
    if(!m.active)continue;
    const z=X[j+2]-m.tip;
    if(z<-.120||z>.031)continue;
    const h=48+x/tPitch,v=13+(fwd*alt-rise*z)/tPitch;
    const a=Math.round(h),b=Math.round(v);
    if(a<4||a>=92||b<4||b>=92)continue;
    let front=-1;
    for(let y=b-4;y<=b+4;y++)for(let i=a-4;i<=a+4;i++){
     const e=m.chart[i+y*96];if(e<=front)continue;
     const d=(y-v)*(y-v)+(h-i)*(h-i);
     front=Math.max(front,e-0.00068*Math.max(0,d-2.7))
    }
    const depth=front+0.0055-(fwd*z+rise*alt);
    if(depth<=0)continue;
    const amount=m.hold*(1-step(.041,.062,Math.abs(x)))*step(.017,.032,m.low)*(1-step(.069,.086,m.low))*
     step(-0.12,-0.085,z)*step(.018,.048,alt)*(1-step(.125,.158,alt))*
     (1-step(0.082,0.11,depth));
    const push=Math.min(limit,amount*depth);
    X[j+1]+=push*rise;X[j+2]+=push*fwd
   }
  }
  function footprints(){
   const [l,r]=footprint;
   l.fill(-2);r.fill(-2);insideLo=frontLo=frontHi=-2;insideHi=2;
   if(!ankle)return;
   const skin=live(ankle.m),A=ankle.skin.A;
   strideProfile(skin,A);
   // Fade out pressure before the foot swings clear. Maintain a narrow
   // runway at either side of a stepping foot to trap no fabric under it.
   for(let i=0;i<skin.length;i+=3){
    const alt=skin[i+1]-ground;
    if(alt>.092)continue;
    if(alt<=.069){
     if(A[i]<0){insideLo=Math.max(insideLo,skin[i]);frontLo=Math.max(frontLo,skin[i+2])}
     else {insideHi=Math.min(insideHi,skin[i]);frontHi=Math.max(frontHi,skin[i+2])}
    }
    const pad=.0104-Math.max(0,alt-.023)*1.5+0;
    const track=A[i]<0?r:l,x=skin[i],z=skin[i+2];
    for(let a=0;a<16;a++){
     const n=x*axesX[a]+z*axesZ[a]+pad;
     if(n>track[a])track[a]=n
    }
   }
  }
  function groundEdge(x,y,z,r=.003,stationary=false){
   if(stationary)return standingSole(x,y,z,r);
   if(y>ground+.053)return false;
   const spare=r-Math.max(0,y-ground-.023)*.24;
   let px=x,pz=z;
   for(let j=0;j<3;j++){
    let changed=false;
    for(let foot=0;foot<2;foot++){
     const profile=footprint[foot];
     if(profile[0]+spare<px||profile[8]+spare<-px||profile[4]+spare<pz||profile[12]+spare<-pz)continue;
     let best=1,side=0;
     for(let a=0;a<16;a++){
      const d=profile[a]+spare-px*axesX[a]-pz*axesZ[a];
      if(d<best){best=d;side=a;if(d<0)break}
     }
     if(best<.000005||best>1)continue;
     // If the facing outside edge is immediately in the other footprint,
     // choose the nearest exit on the union of the two soles.
     if(j>0){
      const b=footprint[1-foot];
      let q=1;
      for(let a=0;a<16;a++){
       const d=Math.max(profile[a],b[a])+spare-px*axesX[a]-pz*axesZ[a];
       if(d<q){q=d;side=a}
      }
      best=q;
     }
     px+=axesX[side]*(best+.00008);pz+=axesZ[side]*(best+.00008);changed=true
    }
    if(!changed)break
   }
   land.dx=px-x;land.dz=pz-z;
   return !!(land.dx||land.dz)
  }
  // Both contact lists index the same fitted mesh. Keep the inverse
  // permutation so a pressure change can refresh just its own samples.
  const rank=new Uint32Array(number),cells=new Int32Array(number);
  let count=0;
  for(const {index} of list)for(let i=0;i<index.length;i++)rank[index[i]]=count++;
  let built=-1;
  function update(){
   if(built===pc.fitRevision){
    if(!toeCap){fitCap();if(toeCap)tagGrid.fill(-1)}
    return
   }
   tagGrid.fill(-1);
   const X=live(list[0].m),normal=list[0].normal;
   let reorder=built<0,footChanged=built<0;
   const areas=built<0?[null]:pc.fitAreas;
   for(const area of areas){
    if(area&&area.revision<=built)continue;
    const ids=area?.i,total=ids?ids.length:number;
    for(let i=0;i<total;i++){
     const k=ids?ids[i]:i,c=rank[k],a=3*k,j=3*c,x=X[a],y=X[a+1],z=X[a+2];
     if(!footChanged&&(y<=ground+.20||pos[j+1]<=ground+.20))footChanged=true;
     pos[j]=x;pos[j+1]=y;pos[j+2]=z;
     norm[j]=normal[a];norm[j+1]=normal[a+1];norm[j+2]=normal[a+2];
     const b=at(x,y,z);
     if(cells[c]!==b){cells[c]=b;reorder=true}
    }
   }
   if(footChanged){footRevision++;footprints()}
   if(reorder){
    // Re-link in the original sample order to preserve closest-point ties.
    hash.fill(-1);nearby.fill(0);
    for(let c=0;c<number;c++){
     const b=cells[c];next[c]=hash[b]??-1;
     if(b>=0&&b<hash.length){
      if(next[c]===-1)for(let k=0;k<27;k++)nearby[b-visitor[k]]|=1<<k;
      hash[b]=c
     }
    }
   }
   fitCap();supportRidge();built=pc.fitRevision
  }
  // Select the local tangent plane rather than a rounded sphere spanning a joint.
  // Check the containing cell first. Its nearest distance is a strict upper
  // bound for the 26 neighbours. Keep the original index order on ties.
  function query(x,y,z,any=false){
   if(x<-.70||x>.70||z<-.59||z>.80||y<ground-.006||y>1.67)return -1;
   const i=Math.floor(x/size),j=Math.floor(y/size),l=Math.floor(z/size);
   const b=i+32+(j+8)*S+(l+28)*W;
   let mask=nearby[b];if(!mask)return -1;
   mask&=~(1<<13);
   // On the toe cap the final contact is a support plane. The point
   // search there only needs to establish that the surface is in reach.
   const side=x<0?sides:0;
   const cap=toeCap&&y<ground+.062&&z>.04&&z>=(x<0?frontLo:frontHi)-.036&&Number.isFinite(bounds[side]);
   let id=-1,best=.0225*.0225;
   for(let k=hash[b];k>=0;k=next[k]){
    const u=k*3,dx=x-pos[u],dy=y-pos[u+1],dz=z-pos[u+2],r=dx*dx+dy*dy+dz*dz;
    if(r<best){
     if(any)return k;
     if(cap)return capContact(x,y,z,side);
     id=k;best=r
    }
   }
   const centre=id,fx=x-i*size,fy=y-j*size,fz=z-l*size;
   // The search domain uses Float32 positions. Leave 1 micrometre clearance
   // at cell boundaries for conversions from double precision.
   gap2[0]=fx*fx;gap2[2]=(size-fx)*(size-fx);
   gap2[3]=fy*fy;gap2[5]=(size-fy)*(size-fy);
   gap2[6]=fz*fz;gap2[8]=(size-fz)*(size-fz);
   while(mask){
    const bit=31-Math.clz32(mask&-mask);mask&=mask-1;
    if(gap2[6+(bit/9|0)]+gap2[3+(bit/3|0)%3]+gap2[bit%3]>best+1.e-7)continue;
    const offset=visitor[bit];
    for(let k=hash[b+offset];k>=0;k=next[k]){
     const u=k*3,dx=x-pos[u],vy=y-pos[u+1],vz=z-pos[u+2],r=dx*dx+vy*vy+vz*vz;
     if(r<best||(r===best&&offset<0&&id===centre&&id>=0)){
      if(any)return k;
      if(cap)return capContact(x,y,z,side);
      id=k;best=r
     }
    }
   }
   return id
  }

  function push(v,r,amount=1,stationary=false){
   const k=query(v.x,v.y,v.z),i=k*3;
   if(k>=0){
    const d=(v.x-pos[i])*norm[i]+(v.y-pos[i+1])*norm[i+1]+(v.z-pos[i+2])*norm[i+2];
    const p=amount*Math.max(0,r+gar[k]-d);
    v.x+=p*norm[i];v.y+=p*norm[i+1];v.z+=p*norm[i+2]
   }
   v.y=Math.max(v.y,ground+r);
   if(groundEdge(v.x,v.y,v.z,r*.62,stationary)){v.x+=land.dx*amount;v.z+=land.dz*amount}
  }
  // The control mesh can clear the body while a UV split, sewn bead or a
  // fine thread interpolated between it and a fixed anchor crosses the skin.
  // Test those actual mapped positions as well. Cache the nearest tangent in
  // 3.4 mm cells, signed distance is still evaluated per vertex.
  const tagGrid=new Int32Array(1<<18).fill(-1),closestCell=new Int32Array(tagGrid.length);
  function signedCell(x,y,z){
   if(x<-.67||x>.67||z<-.57||z>.78||y<ground-.006||y>1.67)return -1;
   const s=292,u=Math.floor(x*s),v=Math.floor(y*s),w=Math.floor(z*s);
   const code=(u+425)+((w+424)<<10)+((v+96)<<20);
   const slot=((u*73856093)^(v*19349663)^(w*83492791))&(tagGrid.length-1);
   if(tagGrid[slot]!==code){
    tagGrid[slot]=code;
    closestCell[slot]=query((u+.5)/s,(v+.5)/s,(w+.5)/s)
   }
   return closestCell[slot]
  }
  function shell(X,j,radius){
   const x=X[j],y=X[j+1],z=X[j+2];
   const index=signedCell(x,y,z);
   if(index<0)return;
   const g=index*3,nx=norm[g],ny=norm[g+1],nz=norm[g+2];
   const dx=x-pos[g],dy=y-pos[g+1],dz=z-pos[g+2];
   const d=dx*nx+dy*ny+dz*nz,r=radius+gar[index];
   if(d>r+.0012)return;
   const fade=1-step(.000117,.000352,dx*dx+dy*dy+dz*dz-d*d);
   if(fade<=0)return;
   const gap=r-d;
   const q=fade*(gap>.0012?gap:(gap+.0012)**2/.0048);
   X[j]+=nx*q;X[j+1]=Math.max(ground+.0007,y+ny*q);X[j+2]+=nz*q
  }
  // At a flexed hip two facing skin patches can both constrain the fabric.
  // Find the largest unsatisfied clearance in a local patch and resolve it,
  // re-evaluating the whole wedge after each projection. Test the mapped cloth
  // itself, including duplicated UV vertices, with no collision for fixed seams.
  const hip=list.find(o=>o.key==='Body_Hips');
  const hipStart=hip?list.slice(0,list.indexOf(hip)).reduce((n,q)=>n+q.index.length,0):0;
  const hipEnd=hipStart+(hip?hip.index.length:0);
  // Bridge very narrow folds. Opposing normals can otherwise send the two
  // ends of a single 2 mm edge to opposite sides of a compressed crease.
  // Use a smooth support profile along the posed midline, not a fixed plane.
  const rim=new Float32Array(2048);
  let midX=0,pinch=0;
  const flexion=side=>{
   const q=V.bones[side+'UpperLeg'].quaternion;
   return Math.atan2(2*(q.y*q.z-q.w*q.x),1-2*(q.x*q.x+q.y*q.y))*180/Math.PI
  };
  function supportRidge(){
   // During a stride the legs counter-rotate. Only a coupled bend brings
   // both skin surfaces into contact. Ramp the extra projection with flexion.
   pinch=step(26,63,.5*(flexion('left')+flexion('right')));
   if(!hip||!pinch)return;
   rim.fill(-1);
   let mean=0;
   const A=hip.skin.A;
   for(let i=hipStart;i<hipEnd;i++)mean+=pos[i*3]-A[3*hip.index[i-hipStart]];
   midX=mean/(hipEnd-hipStart);
   for(let i=hipStart;i<hipEnd;i++){
    const k=i*3;
    if(Math.abs(pos[k]-midX)>.010||norm[k+2]<.52)continue;
    const v=pos[k+1]*1000,lo=Math.max(0,Math.ceil(v-20)),hi=Math.min(2047,Math.floor(v+20));
    const z=pos[k+2]+.00485+gar[i];
    for(let r=lo;r<=hi;r++)rim[r]=Math.max(rim[r],z-.00060*Math.abs(r-v))
   }
  }
  function joint(X,j,active){
   if(!pinch||active<=.018||!hip)return;
   let x=X[j],y=X[j+1],z=X[j+2],prev=-1;
   const nearest=signedCell(x,y,z);
   if(nearest<hipStart||nearest>=hipEnd)return;
   const R=.0145*.0145,rad=.00365;
   for(let it=0;it<10;it++){
    let best=.000007,t=-1,d=0;
    const b=at(x,y,z);
    for(let a=0;a<27;a++)for(let v=hash[b+visitor[a]];v>=0;v=next[v]){
     if(v<hipStart||v>=hipEnd)continue;
     const k=v*3,xx=x-pos[k],yy=y-pos[k+1],zz=z-pos[k+2];
     const r=xx*xx+yy*yy+zz*zz;
     if(r>R)continue;
     const h=xx*norm[k]+yy*norm[k+1]+zz*norm[k+2],gap=rad+gar[v]-h;
     const score=(gap-Math.max(0,r-h*h-.000029)*125)*(1-r/R);
     if(score>best){best=score;t=k;d=gap}
    }
    if(t<0||t===prev)break;
    prev=t;x+=norm[t]*d;y+=norm[t+1]*d;z+=norm[t+2]*d
   }
   const dx=x-midX,ax=Math.abs(dx);
   if(ax<.025){
    const m=y*1000,i=Math.floor(m);
    const front=lerp(rim[i],rim[i+1],m-i);
    const g=front-z;
    if(g>0&&g<.032){
     const a=(1-step(.022,.032,g))*(1-step(.014,.025,ax));
     z+=a*g;
     x-=Math.sign(dx)*clamp(ax-.0085,0,.0054)*step(0,.002,a*g)*a;
     if(a>0)prev=0
    }
   }
   if(prev>=0){
    // Distance to the support controls compliance, not shell thickness.
    const w=pinch*step(.018,.066,active);
    X[j]=lerp(X[j],x,w);X[j+1]=lerp(X[j+1],y,w);X[j+2]=lerp(X[j+2],z,w)
   }
  }
  // The two sides of the pelvis can come close while stepping. Project the
  // rear panel against the outside of the posed skin rather than choosing a
  // single tangent at the crease. 2 mm cells with a rounded 9 mm footprint
  // bridge the notch and remove jumps from one skin sample to its neighbour.
  const padW=96,padH=196,rear=new Float32Array(padW*padH);
  const rowReady=new Uint8Array(padH),rowStart=new Int32Array(padH+11);
  let rearX=0,rearY=0,rearBuilt=-1,samplesBuilt=-1,samples;
  function scanBack(){
   const A=hip.skin.A;
   let mx=0,my=0;
   for(let k=hipStart;k<hipEnd;k++){
    const j=3*k;
    mx+=pos[j]-A[3*hip.index[k-hipStart]];my+=pos[j+1]
   }
   rearX=mx/(hipEnd-hipStart);rearY=my/(hipEnd-hipStart);
   rearBuilt=built;rowReady.fill(0)
  }
  // Bin the surface by height. Only rows touched by the moving panel
  // need a depth envelope, and once it passes the hip no bins are built.
  function binRows(){
   const X=live(hip.m),A=hip.skin.A;
   samples??=new Float64Array(4*(X.length/3));
   rowStart.fill(-1);
   const margin=.00425+gar[hipStart];
   let n=0;
   for(let k=0;k<X.length;k+=3){
    if(A[k+2]>.018)continue;
    const u=(X[k]-rearX)*500+padW/2,v=(X[k+1]-rearY)*500+padH/2;
    if(u< -5||u>padW+5||v< -5||v>padH+5)continue;
    const bin=Math.floor(v)+5;
    samples[n]=u;samples[n+1]=v;samples[n+2]=X[k+2]-margin;samples[n+3]=rowStart[bin];
    rowStart[bin]=n;n+=4
   }
   samplesBuilt=built
  }
  function sampleRow(b){
   if(samplesBuilt!==built)binRows();
   const row=b*padW;
   rear.fill(1,row,row+padW);
   for(let t=b;t<=b+9;t++)for(let n=rowStart[t];n>=0;n=samples[n+3]){
    const y=samples[n+1]-b;
    if(y< -4.5||y>4.5)continue;
    const u=samples[n],z=samples[n+2],dy=y*y,r=Math.sqrt(Math.max(0,20.25-dy));
    for(let a=Math.max(0,Math.ceil(u-r)),a1=Math.min(padW-1,Math.floor(u+r));a<=a1;a++){
     const m=z+.000244*(dy+(u-a)*(u-a));
     if(m<rear[row+a])rear[row+a]=m
    }
   }
   rowReady[b]=1
  }
  function rearPanel(X,j,amount,z0){
   if(!hip||pinch===1||z0>.021||amount<=.02)return;
   if(rearBuilt!==built)scanBack();
   const u=(X[j]-rearX)*500+padW/2,v=(X[j+1]-rearY)*500+padH/2;
   if(u<=0||u>=padW-1||v<=0||v>=padH-1)return;
   const a=u|0,b=v|0,i=b*padW+a;
   if(!rowReady[b])sampleRow(b);
   if(!rowReady[b+1])sampleRow(b+1);
   const h=lerp(lerp(rear[i],rear[i+1],u-a),lerp(rear[i+padW],rear[i+padW+1],u-a),v-b);
   const d=X[j+2]-h;
   if(d<=-.001||d>=.031)return;
   const w=(1-pinch)*step(.02,.14,amount)*(1-step(.017,.031,d))*(1-step(.01,.021,z0))*(1-step(.037,.077,Math.abs(X[j]-rearX)));
   X[j+2]-=w*(d>=.001?d:(d+.001)**2/.004)
  }
  const planted=()=>[...footprint[0],...footprint[1]];
  const unchanged=bed=>bed.every((x,i)=>Math.abs(footprint[i>>4][i&15]-x)<.00145);
  return{planted,unchanged,update,query,push,pos,norm,gar,groundEdge,land,shell,joint,rearPanel,toeClearance,stepOver,setClearance,
   get bent(){return pinch>0},get striding(){return toeProfiles[0].active||toeProfiles[1].active}}
 }
 let field;
 // The small SIMD module implements only skinRange's weighted transforms.
 // The JS path below is also used if the host blocks WebAssembly.
 // To reproduce the bytes, save the Rust source below as skin.rs, then run
 // rustc skin.rs --crate-type cdylib --target wasm32-unknown-unknown -C target-feature=+simd128 -C opt-level=3 -C panic=abort -C strip=symbols -C link-arg=--export=__heap_base -C link-arg=-zstack-size=0 -o skin.wasm
 // Compiled with rustc 1.96.1. No imports, system calls or motion data.
 /*
#![no_std]
use core::arch::wasm32::*;
#[panic_handler] fn panic(_: &core::panic::PanicInfo) -> ! { unreachable() }

#[no_mangle]
pub unsafe extern "C" fn skin(x: *mut f32, rest: *const f32, fit: *const f32,
    matrix: *const f64, index: *const u16, factor: *const f64, limit: *const u32,
    blend: *const f64, begin: usize, end: usize, mut v: usize,
    k: f64, fade: f64, floor: f64, skip: u32) {
    let mut s = if v == 0 { 0 } else { *limit.add(v - 1) as usize };
    for i in begin..end {
        let stop = *limit.add(v) as usize;
        let b = *blend.add(v);
        v += 1;
        let a = if k == 1. && fade == 1. { 1. } else { k * (b + (1. - b) * fade) };
        if a == 0. { s = stop; if skip != 0 { continue; } }
        let p = rest.add(3*i);
        let (u,h,w) = (*p as f64, *p.add(1) as f64, *p.add(2) as f64);
        let mut xy = f64x2_splat(0.);
        let mut z = 0.;
        while s < stop {
            let m = matrix.add(*index.add(s) as usize);
            let f = *factor.add(s);
            let column = |j| v128_load(m.add(j) as *const v128);
            let q = f64x2_add(f64x2_mul(column(0),f64x2_splat(u)),
                              f64x2_mul(column(2),f64x2_splat(h)));
            let r = f64x2_add(f64x2_add(q,f64x2_mul(column(4),f64x2_splat(w))),column(6));
            xy = f64x2_add(xy,f64x2_mul(f64x2_splat(f),r));
            z += f * (*m.add(8)*u + *m.add(9)*h + *m.add(10)*w + *m.add(11));
            s += 1;
        }
        let p = fit.add(3*i);
        let mix = |j,to| {let from = *p.add(j) as f64; from+(to-from)*a};
        let out = x.add(4*i);
        *out = mix(0,f64x2_extract_lane::<0>(xy)) as f32;
        *out.add(1) = mix(1,f64x2_extract_lane::<1>(xy)).max(floor) as f32;
        *out.add(2) = mix(2,z) as f32;
        *out.add(3) = 1.;
    }
}
 */
 let mappingModule;
 function buildMappingModule(){
  if(mappingModule===undefined){
   try{mappingModule=new WebAssembly.Module(new Uint8Array([
   0,97,115,109,1,0,0,0,1,19,1,96,15,127,127,127,127,127,127,127,127,127,127,127,124,124,124,127,0,3,
   2,1,0,5,3,1,0,0,6,16,3,127,1,65,0,11,127,0,65,0,11,127,0,65,0,11,7,44,4,6,
   109,101,109,111,114,121,2,0,4,115,107,105,110,0,0,10,95,95,100,97,116,97,95,101,110,100,3,1,11,95,
   95,104,101,97,112,95,98,97,115,101,3,2,10,162,5,1,159,5,13,3,127,2,124,1,127,1,123,3,127,1,
   124,1,123,1,124,1,123,1,124,1,123,1,124,1,125,2,64,2,64,32,10,13,0,65,0,33,15,12,1,11,
   32,6,32,10,65,2,116,106,65,124,106,40,2,0,33,15,11,2,64,32,8,32,9,79,13,0,32,11,68,0,
   0,0,0,0,0,240,63,97,32,12,68,0,0,0,0,0,0,240,63,97,113,33,16,3,64,32,6,32,10,65,
   2,116,106,40,2,0,33,17,2,64,2,64,2,64,32,16,69,13,0,68,0,0,0,0,0,0,240,63,33,18,
   12,1,11,32,15,32,17,32,11,32,7,32,10,65,3,116,106,43,3,0,34,19,32,12,68,0,0,0,0,0,
   0,240,63,32,19,161,162,160,162,34,18,68,0,0,0,0,0,0,0,0,98,27,33,15,32,14,69,13,0,32,
   18,68,0,0,0,0,0,0,0,0,98,13,0,32,17,33,15,12,1,11,32,8,65,3,108,65,2,116,33,20,
   2,64,2,64,32,17,32,15,75,13,0,68,0,0,0,0,0,0,0,0,33,19,253,12,0,0,0,0,0,0,
   0,0,0,0,0,0,0,0,0,0,33,21,12,1,11,32,17,32,15,107,33,22,32,4,32,15,65,1,116,106,
   33,23,32,5,32,15,65,3,116,106,33,24,32,1,32,20,106,34,15,42,2,8,187,34,25,253,20,33,26,32,
   15,42,2,4,187,34,27,253,20,33,28,32,15,42,2,0,187,34,29,253,20,33,30,253,12,0,0,0,0,0,
   0,0,0,0,0,0,0,0,0,0,0,33,21,68,0,0,0,0,0,0,0,0,33,19,3,64,32,19,32,24,
   43,3,0,34,31,32,3,32,23,47,1,0,65,3,116,106,34,15,43,3,88,32,15,43,3,64,32,29,162,32,
   15,43,3,72,32,27,162,160,32,15,43,3,80,32,25,162,160,160,162,160,33,19,32,21,32,31,253,20,32,15,
   253,0,0,48,32,30,32,15,253,0,0,0,253,242,1,32,28,32,15,253,0,0,16,253,242,1,253,240,1,32,
   26,32,15,253,0,0,32,253,242,1,253,240,1,253,240,1,253,242,1,253,240,1,33,21,32,23,65,2,106,33,
   23,32,24,65,8,106,33,24,32,22,65,127,106,34,22,13,0,11,32,17,33,15,11,32,0,32,8,65,4,116,
   106,34,23,32,18,32,21,253,33,0,32,2,32,20,106,34,24,42,2,0,187,34,31,161,162,32,31,160,182,56,
   2,0,32,23,32,13,32,18,32,21,253,33,1,32,24,42,2,4,187,34,31,161,162,32,31,160,34,31,32,31,
   32,31,98,27,34,31,32,31,32,13,32,13,32,13,98,27,34,25,32,31,32,25,100,27,182,56,2,4,32,24,
   42,2,8,33,32,32,23,65,128,128,128,252,3,54,2,12,32,23,32,18,32,19,32,32,187,34,31,161,162,32,
   31,160,182,56,2,8,11,32,10,65,1,106,33,10,32,8,65,1,106,34,8,32,9,71,13,0,11,11,11,
  ]))}catch{mappingModule=null}
  }
  return mappingModule
 }
 // Triangulated cloth proxy. Distances hold the sewing lines and bias threads,
 // weaker chords resist excessive bending. An open cut removes only its own
 // bridging faces. All pressure and locomotion inputs stay in the live pose.
 function fabric(pattern){
  const vec=unpack(pattern.points,Int16Array),N=vec.length/3,top=pattern.top,seams=pattern.seams;
  const rest=new Float32Array(vec.length);
  if(fitPatterns[pattern.key].length!==vec.length)throw Error("cloth fit");rest.set(fitPatterns[pattern.key]);
  const cloth=pattern.cloth.map(info=>{
   const m=findMesh(pattern.key,info.name,info.n),data=surface(m);
   return {info,m,data,w:unpack(info.weights),index:null}
  });
  const labels=unpack(pattern.labels,Int8Array),hosts=unpack(pattern.hosts),basis=unpack(pattern.frames);
  const pos=rest.slice(),old=pos.slice(),ref=pos.slice(),previous=pos.slice(),inv=new Float32Array(N),bias=inv.slice();
  const fld=new Int32Array(N).fill(-1),firstFrame=new Float32Array(N*9),frame=firstFrame.slice(),matrix=new Float32Array(N*12);
  const seamsOut=new Set();
  const offsets=ref.slice();

  for(let i=0;i<N;i++){
   const entry=cloth[hosts[2*i]],a=entry.data.origin,d=3*hosts[2*i+1];
   for(let k=0;k<3;k++)offsets[3*i+k]-=a[d+k]
  }
  function reference(){
   for(let i=0;i<N;i++){
    const entry=cloth[hosts[2*i]],x=live(entry.m),d=3*hosts[2*i+1];
    ref[3*i]=x[d]+offsets[3*i];ref[3*i+1]=x[d+1]+offsets[3*i+1];ref[3*i+2]=x[d+2]+offsets[3*i+2]
   }
  }
  function build(str){
   const links=unpack(str),a=new Float32Array(links.length/2);
   for(let k=0;k<a.length;k++){
    const i=3*links[2*k],j=3*links[2*k+1];
    a[k]=Math.hypot(rest[i]-rest[j],rest[i+1]-rest[j+1],rest[i+2]-rest[j+2])
   }
   return {links,a}
  }
  const edge=build(pattern.edges),bend=build(pattern.bend);
  // Each particle represents a patch of the actual sewn surface. Integrate
  // the rest triangles once and distribute their areas with the same weights
  // used by mapToMesh. A casing adds mass but does not double the aero area.
  let airCloth=null,drop=null;
  function materialModel(){
   const [name,gsm,cd,holes,bendK,elastic,skinMu,floorMu]=fabricStyles[pattern.n];
   const area=cloth.map(e=>{
    const {g,origin:P}=e.data,{w,info}=e,tri=e.index||g.index.array;
    const shares=new Float32Array(P.length/3),patch=new Float32Array(N);
    for(let j=0;j<tri.length;j+=3){
     const i=tri[j],a=tri[j+1],b=tri[j+2],s=i*3,t=a*3,l=b*3;
     const x=P[t]-P[s],y=P[t+1]-P[s+1],z=P[t+2]-P[s+2],u=P[l]-P[s],v=P[l+1]-P[s+1],w=P[l+2]-P[s+2];
     const q=Math.sqrt((y*w-z*v)**2+(z*u-x*w)**2+(x*v-y*u)**2)/6;
     shares[i]+=q;shares[a]+=q;shares[b]+=q
    }
    const n=info.stride?8:4;
    let k=0;
    for(const [a,b] of info.ranges)for(let i=a;i<b;i++,k+=info.stride||7){
     let sum=1;
     for(let j=0;j<n;j++){
      const t=j===n-1?Math.max(0,sum):w[k+n+j]/65535;sum-=t;
      patch[w[k+j]]+=shares[i]*t
     }
    }
    return patch
   });
   const mass=new Float32Array(N),pressure=mass.slice(),line=mass.slice(),degree=mass.slice();
   const preload=mass.slice(),pull=mass.slice(),catchment=mass.slice();
   const load=mass.slice(),arrival=mass.slice(),yielded=mass.slice(),support=mass.slice();
   const delta=new Float32Array(N*3),adj=Array.from({length:N},()=>[]);
   let total=0,canvas=0;
   for(let i=0;i<N;i++){
    // Closed tape is a tube in the source mesh; only its projected width
    // is exposed. Binding, the inner layer and the casing are partly hidden.
    const face=area[0][i],tape=.44*area[1][i],sewn=area[2][i];
    const exposed=Math.max(1.1e-5,face+tape+.085*sewn);
    const narrow=top&&labels[i]!==0||basis[2*i]===basis[2*i+1];
    line[i]=narrow?1:clamp(tape/exposed);
    const kg=Math.max(exposed*gsm*.001,(face+1.74*tape)*gsm*.001+sewn*(top?.046:.054));
    mass[i]=kg;total+=kg;canvas+=exposed;
    pressure[i]=halfRho*exposed/kg*lerp(cd*(1-holes),1.13,line[i])
   }
   for(let j=0;j<edge.a.length;j++){
    const i=edge.links[j*2],k=edge.links[j*2+1],len=edge.a[j];
    degree[i]++;degree[k]++;adj[i].push([k,len]);adj[k].push([i,len])
   }
   // Lump the inertia of the end cap into its own final 30 mm of tape.
   // The remaining tail is a separate, tension-only chain, not a second
   // surface for pressure. The pearl end includes the small bead cluster.
   if(top){
    const terminal=pattern.n===12?.000205:pattern.n===11?.000111:.000079;
    const share=new Float32Array(N);
    for(const {points} of Object.values(seams))for(const v of points){
     let sum=0;
     for(let i=0;i<N;i++){
      share[i]=0;if(labels[i]!==labels[v])continue;
      const d=Math.hypot(rest[3*i]-rest[3*v],rest[3*i+1]-rest[3*v+1],rest[3*i+2]-rest[3*v+2]);
      sum+=share[i]=1-step(.003,.031,d)
     }
     for(let i=0;i<N;i++)if(share[i]>0){
      const add=terminal*share[i]/sum;
      pressure[i]*=mass[i]/(mass[i]+add);mass[i]+=add;total+=add
     }
    }
   }
   // A few longer intervals in the weft direction resist a panel rolling
   // up into a thread. Their limit is one-sided. They never tie opposing
   // pieces of cloth together across an open side or across the gusset.
   const weft=[];
   if(!top)for(let i=0;i<N;i++){
    const j=3*i,x=rest[j],y=rest[j+1],z=rest[j+2];
    if(Math.abs(x)>.104)continue;
    let best=-1,err=.026,len=0;
    for(let k=0;k<N;k++){
     const a=3*k,dx=rest[a]-x,dy=rest[a+1]-y,dz=rest[a+2]-z;
     if(dx<.022||dx>.050||Math.abs(rest[a])>.104||Math.abs(dy)>.014||Math.abs(dz)>.014)continue;
     if(labels[i]&&labels[k]&&labels[i]!==labels[k])continue;
     const e=Math.abs(dx-.037)+Math.abs(dy)+Math.abs(dz);
     if(e<err){err=e;best=k;len=Math.sqrt(dx*dx+dy*dy+dz*dz)}
    }
    if(best>=0)weft.push(i,best,len)
   }
   // Model the turning moment of a stretched satin binding as the panel
   // lands. A run of shorter tape on the gathered mesh leaves some length
   // available to buckle. The first resting edge supports the fold.
   const binding=[],ease=top?0:1-step(116,165,gsm);
   if(ease)for(const side of [-1,1]){
    const candidates=[];
    let upper=-Infinity;
    for(let i=0;i<N;i++){
     const j=3*i,x=rest[j]*side,y=rest[j+1],z=rest[j+2];
     if(x<.035||z>.032||line[i]>.35)continue;
     upper=Math.max(upper,y);
     candidates.push({j,x,y,z,arc:Math.atan2(x,-1.42*z)})
    }
    if(candidates.length<12)continue;
    for(const late of [false,true]){
     // Work in arc distance around the seam. On the still tensioned end
     // the crest forms farther round the side, closer to the loose cord.
     const axis=late?1.245:.824,reach=late?.043:.049;
     let a=-1,b=-1,left=10,right=10;
     const rows=[];
     for(const q of candidates){
      const depth=upper-q.y;
      const offset=(q.arc-axis)*.118+depth*(late?-.64:.49);
      const w=(1-step(.006,.046,depth))*(1-step(0,reach,Math.abs(offset)));
      if(w>.002)rows.push(q.j,w);
      const dl=Math.abs(offset+reach)+depth*.68,dr=Math.abs(offset-reach)+depth*.68;
      if(dl<left){a=q.j;left=dl}if(dr<right){b=q.j;right=dr}
     }
     if(a<0||b<0||a===b||left>.027||right>.027||rows.length<10)continue;
     const span=Math.hypot(rest[a]-rest[b],rest[a+1]-rest[b+1],rest[a+2]-rest[b+2]);
     binding.push({side,late,a,b,rows,span})
    }
   }
   function gather(){
    for(const {side,late,a,b,rows,span}of binding){
     if(late!==(side===target.lastSide))continue;
     const l=pos[a+1]-ground,r=pos[b+1]-ground;
     const load=(1-step(.010,.021,Math.min(l,r)))*(1-step(.027,.053,Math.max(l,r)));
     if(load<.001)continue;
     const x=pos[b]-pos[a],y=pos[b+1]-pos[a+1],z=pos[b+2]-pos[a+2];
     const length=Math.sqrt(x*x+y*y+z*z);
     // A short chord means the band has folded back on itself. The
     // compressed facing needs room to turn, even after the two ends
     // have already met. Keep both operations unilateral.
     const crush=1-step(.39,.92,length/span);
     const pressure=load*ease;
     const take=pressure*.19*Math.max(0,length-span*(1-1.8*elastic))/Math.max(length,1.e-6);
     pos[a]+=x*take;pos[a+2]+=z*take;
     pos[b]-=x*take;pos[b+2]-=z*take;
     const rise=span*Math.sqrt((.59+.46*crush)*elastic);
     for(let u=0;u<rows.length;u+=2){
      const i=rows[u],w=rows[u+1];
      const deficit=ground+.0063+w*rise-pos[i+1];
      if(deficit<=0)continue;
      const lift=pressure*Math.min(.0045,.31*deficit)*Math.sqrt(w);
      // In a tight bend a portion of the chord becomes the side wall.
      // Share this rotation over the facing, dissipating its normal speed.
      const s=.42*crush*lift/Math.max(.02,span*.46);
      const dx=(pos[a]+.5*x-pos[i])*s,dz=(pos[a+2]+.5*z-pos[i+2])*s;
      pos[i]+=dx;pos[i+1]+=lift;pos[i+2]+=dz;
      old[i]+=.64*dx;old[i+1]+=.57*lift;old[i+2]+=.64*dz
     }
    }
   }
   function resistRoll(){
    if(binding.length)gather();
    for(let t=0;t<weft.length;t+=3){
     const a=weft[t],b=weft[t+1],i=3*a,j=3*b;
     const x=pos[j]-pos[i],y=pos[j+1]-pos[i+1],z=pos[j+2]-pos[i+2];
     const d=Math.sqrt(x*x+y*y+z*z);
     const low=1-step(.012,.11,Math.min(pos[i+1],pos[j+1])-ground);
     // A soft transverse span can buckle when one side lands first.
     // Keep the anti-roll resistance in flight and on the heavier knits.
     const touch=1-step(.011,.045,Math.min(pos[i+1],pos[j+1])-ground);
     const soft=touch*(1-step(116,165,gsm));
     const span=weft[t+2]*(.80+.11*low-.32*soft);
     if(d>=span||d<1e-6)continue;
     const m=(.054+.068*low)*(1-.77*soft)*(span/d-1)/(inv[a]+inv[b]),l=m*inv[a],r=m*inv[b];
     pos[i]-=l*x;pos[i+1]-=l*y;pos[i+2]-=l*z;
     pos[j]+=r*x;pos[j+1]+=r*y;pos[j+2]+=r*z
    }
   }
   // Recover the order of the two *separate* tape runs from their sewn
   // cross-sections. Limit only tight bends; long open curves stay free.
   const tapeSpan=[],tapeRuns=[],bridges=[],crimp=new Float32Array(N);
   if(top)for(const tag of Object.values(seams)){
    const P=cloth.find(c=>c.info.slot===tag.slot).data.origin;
    for(const [a,b,label] of [[tag.start,tag.mid,labels[tag.points[0]]],[tag.mid,tag.end,labels[tag.points[1]]]]){
     const ids=[],arc=[],row=[];
     for(let k=a;k<b;k+=8){
      let x=0,y=0,z=0;
      for(let i=3*k;i<3*k+24;i+=3){x+=P[i];y+=P[i+1];z+=P[i+2]}
      const prev=row.at(-1);
      x*=.125;y*=.125;z*=.125;
      arc.push(prev?arc.at(-1)+Math.hypot(x-prev[0],y-prev[1],z-prev[2]):0);
      row.push([x,y,z])
     }
     for(let i=0;i<N;i++)if(labels[i]===label){
      let best=1,s=0;
      for(let j=0;j<row.length;j++){
       const p=row[j],d=(rest[3*i]-p[0])**2+(rest[3*i+1]-p[1])**2+(rest[3*i+2]-p[2])**2;
       if(d<best){s=arc[j];best=d}
      }
      ids.push([s,i])
     }
     ids.sort((a,b)=>a[0]-b[0]);
     if(ids.length>2)tapeRuns.push(ids.map(pair=>pair[1]));
     // The relaxed arc, not the direct chord, supplies a conservative
     // upper bound across several stitches. Never bridge the open knot.
     if(Math.abs(label)===1)for(let t=0;t<ids.length;t++){
      let span=0,mark=.022;
      for(let u=t+1;u<ids.length;u++){
       const i=3*ids[u-1][1],k=3*ids[u][1];
       span+=Math.hypot(rest[i]-rest[k],rest[i+1]-rest[k+1],rest[i+2]-rest[k+2]);
       if(span<mark)continue;
       if(u>t+1)bridges.push(ids[t][1],ids[u][1],span*1.075+.0002);
       if(mark>.08)break;
       mark*=2
      }
     }
     for(let t=0;t<ids.length;t++){
      // The centre of a free tape is more easily carried by air
      // than the sewn edge and the weighted termination.
      const q=ids[t][0]/Math.max(.001,arc.at(-1));
      crimp[ids[t][1]]=Math.sin(Math.PI*q)**2;
      let l=0;
      for(let k=t+1;k<ids.length;k++){
       const p=ids[k-1][1]*3,q=ids[k][1]*3;
       l+=Math.hypot(rest[p]-rest[q],rest[p+1]-rest[q+1],rest[p+2]-rest[q+2]);
       if(l>=.033){tapeSpan.push(ids[t][1],ids[k][1],.778*l);break}
      }
     }
    }
   }
   // Transfer part of the downward velocity into a sideways fold at
   // the advancing contact front. Its direction comes from the local
   // bend and the run above the contact, not a periodic displacement.
   function feedSlack(){
    for(const run of tapeRuns){
     for(let k=1;k<run.length-1;k++){
      const j=run[k]*3,y=pos[j+1]-ground;
      if(y<.0062||y>.073)continue;
      const u=run[k-1]*3,v=run[k+1]*3;
      const a=pos[u+1]<pos[v+1]?k-1:k+1,dir=k-a;
      const lo=run[a]*3,hi=run[k+dir]*3;
      if(pos[lo+1]>pos[j+1]||pos[hi+1]<pos[j+1])continue;
      const far=3*run[clamp(k+dir*4,0,run.length-1)];
      const foot=3*run[clamp(k-dir*5,0,run.length-1)];
      if(pos[foot+1]>ground+.013)continue;
      const down=crossed[j+1]-pos[j+1];
      if(down<=0)continue;
      // Fold away from the already deposited end. Pushing each new
      // length back into the same spot makes flower-shaped coils.
      let x=pos[far]-pos[foot],z=pos[far+2]-pos[foot+2];
      const dist=Math.hypot(x,z),gain=1-step(.004,.026,dist);
      x+=gain*(.013*Math.sign(rest[j])-.006*target.handZ);
      z+=gain*(rest[j+2]>.074?.015:-.011);
      const size=Math.max(.005,Math.hypot(x,z)),ax=x/size,az=z/size;
      const along=(pos[j]-crossed[j])*ax+(pos[j+2]-crossed[j+2])*az;
      const amount=1-step(.011,.073,y);
      const send=clamp((.34+.28*crimp[run[k]])*down-along,0,.0042)*amount;
      // Limit the impulse by the available vertical kinetic energy.
      const after=Math.sqrt(Math.max(0,down*down-send*Math.max(0,2*along+send)));
      pos[j]+=send*ax;pos[j+2]+=send*az;pos[j+1]+=down-after
     }
    }
   }
   function limitCurl(){
    for(let t=0;t<tapeSpan.length;t+=3){
     const a=tapeSpan[t],b=tapeSpan[t+1],i=3*a,j=3*b;
     const x=pos[j]-pos[i],y=pos[j+1]-pos[i+1],z=pos[j+2]-pos[i+2];
     const d=Math.sqrt(x*x+y*y+z*z),span=tapeSpan[t+2];
     if(d>=span||d<1.e-6)continue;
     const k=.052*(span/d-1)/(inv[a]+inv[b]),l=k*inv[a],r=k*inv[b];
     pos[i]-=x*l;pos[i+1]-=y*l;pos[i+2]-=z*l;
     pos[j]+=x*r;pos[j+1]+=y*r;pos[j+2]+=z*r
    }
   }
   const mean=total/N;
   // Elastic tape presses against the body until tension has propagated
   // from the opened seam. Static friction can resist tangential motion
   // only on a patch still touching skin, never on an airborne panel.
   function friction(i,x,y,z){
    if(fall>=arrival[i]+.124||!preload[i])return 0;
    const a=field.query(x,y,z);
    if(a<0)return 0;
    const j=a*3,n=field.norm,P=field.pos;
    const gap=(x-P[j])*n[j]+(y-P[j+1])*n[j+1]+(z-P[j+2])*n[j+2]-field.gar[a];
    const touch=1-step(top?.0059:.0066,top?.0087:.0091,gap);
    target.nx=n[j];target.ny=n[j+1];target.nz=n[j+2];
    return touch*preload[i]*(1-step(.004,.124,fall-arrival[i]))
   }
   const target={bridges,limitCurl,feedSlack,resistRoll,pull,friction,catchment,handX:0,handZ:0,name,gsm,grams:+(total*1000).toFixed(2),areaCm2:Math.round(canvas*1e4),bendK,skinMu,floorMu,
    cordK:halfRho*1.13*2.21/(.001*gsm*1.74),pressure,line,load,support,arrival,yielded,delta,degree};
   // Travel along actual seams. Two facing edges may be only 1 mm apart in
   // world space but they no longer transmit tension across the opened tie.
   target.start=(tag,end,grab)=>{
    const seen=new Uint8Array(N);
    const tip=3*seams[tag].points[end];
    target.lastSide=Math.sign(rest[tip]);
    target.halterLast=top&&tag==='neck';
    const px=grab?grab.x-pos[tip]:0,pz=grab?grab.z-pos[tip+2]:0;
    const clip=Math.max(.068,Math.hypot(px,pz));
    target.handX=px/clip;target.handZ=pz/clip;
    target.samples=0;target.still=0;target.bedLoad=0;target.probe=pos.slice();
    arrival.fill(10);yielded.fill(0);load.fill(0);support.fill(0);
    for(const i of seams[tag].points)arrival[i]=0;
    for(let j=0;j<N;j++){
     let a=-1,s=10;
     for(let i=0;i<N;i++)if(!seen[i]&&arrival[i]<s){s=arrival[i];a=i}
     if(a<0)break;
     seen[a]=1;
     for(const [k,l] of adj[a])arrival[k]=Math.min(arrival[k],s+l)
    }
    for(let i=0;i<N;i++){
     inv[i]=clamp(mean/mass[i],.39,2.65);
     const d=arrival[i];
     const onBand=top?Math.abs(labels[i])===(tag==='neck'?1:2):rest[3*i+1]>.924;
     yielded[i]=elastic*(onBand?1:.16)*Math.exp(-d/(top?.28:.18));
     const dx=rest[i*3]-rest[tip],dy=rest[i*3+1]-rest[tip+1],dz=rest[i*3+2]-rest[tip+2];
     pull[i]=Math.exp(-Math.hypot(dx,dy,dz)/.044)*(labels[i]===labels[tip/3]?1:.06);
     // Effective line tension (N/m) over the local body radius (m).
     const tension=(onBand?.92:.48)*(1-bias[i]);
     preload[i]=skinMu*tension/((top?.127:.152)*gsm*.001);
     const other=top&&labels[i]===-labels[tip/3];
     arrival[i]=d/(top?1.68:1.50)+(other?.069*(1-step(.012,.17,d)):0);
     // Art direction for a light, dry drape. These are effective gains
     // for unresolved folds, not measured aerodynamic coefficients.
     // The rim beside the last tug opens first. The opposite, cupped
     // side holds air longer. This is in material space, not a time wave.
     const across=clamp(rest[3*i]/.132,-1,1);
     const side=across*(Math.sign(rest[tip])||Math.sign(px)||1);
     const spread=top?step(.032,.156,rest[3*i+2]):step(-.07,.108,rest[3*i+2]);
     const pocket=(top?3.55:2.94)*(1+.21*(spread-.50)-.17*side);
     // A folded halter released last peels out edge-on, beside its
     // other half. It exposes much less area than two open loops.
     const halter=Math.abs(labels[i])===1,peel=top&&tag==='neck'&&halter;
     const roll=halter?(peel?.09:.78)*crimp[i]:0;
     const exposed=peel?(other?.80:.67):1;
     catchment[i]=lerp(pocket,(2.31-.18*side)*(1+roll)*exposed,line[i])
    }
   };
   return target
  }
  // Split the air-relative velocity along the current panel normal and
  // tangent. The normal term can tilt a panel; both terms remove energy
  // in still air. A narrow tape opposes cross-flow about its centreline.
  function freeFlight(h,wind){
   const {pressure,line,load,support,arrival,yielded,delta,degree}=drop;
   delta.fill(0);load.fill(0);support.fill(0);
   for(let j=0;j<edge.links.length;j+=2){
    const a=edge.links[j],b=edge.links[j+1],i=a*3,k=b*3;
    const q=.14/(Math.max(degree[a],degree[b])*(inv[a]+inv[b]));
    for(let r=0;r<3;r++){
     const dt=(pos[k+r]-old[k+r]-pos[i+r]+old[i+r])*q;
     delta[i+r]+=dt*inv[a];delta[k+r]-=dt*inv[b]
    }
   }
   const tug=(top?17.8:8.4)*(1-step(.002,.066,fall));
   const gust=wind*(.67+.31*Math.sin(3.1*age));
   // crossed is a snapshot at the start of this fixed substep, so that
   // neighbouring normals never use a mix of old and new positions.
   for(let i=0,j=0;i<N;i++,j+=3){
    const x=pos[j],y=pos[j+1],z=pos[j+2],a=basis[2*i]*3,b=basis[2*i+1]*3;
    const ax=crossed[a]-x,ay=crossed[a+1]-y,az=crossed[a+2]-z;
    const bx=crossed[b]-x,by=crossed[b+1]-y,bz=crossed[b+2]-z;
    let nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
    const strip=line[i]>.68||nx*nx+ny*ny+nz*nz<1e-11;
    if(strip){nx=ax;ny=ay;nz=az}
    const il=1/Math.max(.0000001,Math.sqrt(nx*nx+ny*ny+nz*nz));
    nx*=il;ny*=il;nz*=il;
    const wx=gust*(.82+.18*Math.sin(5.5*z+3.5*y)),wz=gust*.29;
    const pull=drop.pull[i]*tug*h;
    let vx=(x-old[j]+delta[j])/h+pull*drop.handX,vy=(y-old[j+1]+delta[j+1])/h-earthG*h,vz=(z-old[j+2]+delta[j+2])/h+pull*drop.handZ;
    const resist=drop.friction(i,x,y,z);
    if(resist>0){
     const ux=drop.nx,uy=drop.ny,uz=drop.nz,q=vx*ux+vy*uy+vz*uz;
     const tx=vx-q*ux,ty=vy-q*uy,tz=vz-q*uz;
     const loss=Math.min(1,h*resist/Math.max(.00001,Math.sqrt(tx*tx+ty*ty+tz*tz)));
     vx-=loss*tx;vy-=loss*ty;vz-=loss*tz
    }
    vx-=wx;vz-=wz;
    const vn=vx*nx+vy*ny+vz*nz,v2=vx*vx+vy*vy+vz*vz;
    const cross=strip?Math.sqrt(Math.max(0,v2-vn*vn)):Math.abs(vn);
    // In an edge-on cell the proxy misses the free hem and the small
    // rolls inside it. Retain a fraction of projected area in that case.
    // Corner and broadside drag still vary with orientation each step.
    const speed=Math.sqrt(v2),k=pressure[i]*h*drop.catchment[i];
    const form=k*((strip?.735:.37)*speed+(strip?.28:.39)*cross),normal=(strip?.40:.61)*k*speed;
    const tx=1/(1+form+(strip?normal:0)),tn=1/(1+form+(strip?0:normal));
    const dp=(tn-tx)*vn;
    old[j]=x;old[j+1]=y;old[j+2]=z;
    pos[j]=x+h*(wx+tx*vx+dp*nx);
    pos[j+1]=y+h*(tx*vy+dp*ny);
    pos[j+2]=z+h*(wz+tx*vz+dp*nz);
    // A stretched edge contracts behind the release front. No velocity
    // or vertical kick is assigned when the last support disappears.
    delta[j]=yielded[i]*step(0,.098,fall-arrival[i])
   }
  }
  // Friction acts only where there was normal load. Use the summed support
  // correction from the six constraint passes so a panel already on the floor
  // can stay put while airborne neighbours continue folding over its edges.
  function settleFloor(){
   const floor=ground+(top?.0057:.0063);
   for(let i=0,j=0;i<N;i++,j+=3){
    const height=pos[j+1]-floor;
    if(height>.0025)continue;
    const vx=pos[j]-old[j],vz=pos[j+2]-old[j+2];
    const speed=Math.sqrt(vx*vx+vz*vz);
    const reach=1-step(.00015,.0025,height);
    const normal=Math.max(drop.support[i],old[j+1]-pos[j+1],0);
    const dynamic=drop.floorMu*(1-.53*drop.line[i])*Math.max(.00022,normal);
    const stick=speed<1.32*dynamic;
    const t=reach*(stick?1:clamp(dynamic/speed));
    if(stick&&reach>.999&&fld[i]<0&&speed<.0014){
     pos[j]=old[j];pos[j+2]=old[j+2]
    }else{
     old[j]+=t*vx;old[j+2]+=t*vz
    }
    if(height<.0005)old[j+1]=pos[j+1];
   }
  }
  // When the fabric has landed, friction also damps the folds pressing
  // on other layers. Estimate their collective support from this sheet
  // only. Keep slide and flutter until the free reaches have come down.
  function dampFolds(h){
   let supported=0,peak=0;
   for(let j=1;j<pos.length;j+=3){
    const y=pos[j]-ground;
    if(y<.0095)supported++;
    peak=Math.max(peak,y)
   }
   const support=step(.10,.36,supported/N)*(1-step(top?.052:.045,top?.080:.064,peak));
   drop.bedLoad+=(support-drop.bedLoad)*(1-Math.exp(-h*(5+7*drop.floorMu)));
   const loss=(top?.69:.93)*Math.min(drop.bedLoad,support);
   if(loss<.002)return;
   // Dampen residual velocity only. The collision solver has already
   // placed the folds and limited extension across adjacent contacts.
   for(let j=0;j<pos.length;j++)old[j]+=loss*(pos[j]-old[j])
  }
  function ribbonExit(tag,side,out,direction=null,axis=null){
   if(!top||!seamsOut.has(tag))return false;
   const {slot,mid}=seams[tag],k=cloth.find(o=>o.info.slot===slot);
   const X=k.data.X,ring=side?mid:mid-8,sense=side?1:-1;
   if(X[ring*4+3]<.5)return false;
   const centroid=(start,v)=>{
    v.set(0,0,0);
    for(let i=start*4;i<4*start+32;i+=4){v.x+=X[i];v.y+=X[i+1];v.z+=X[i+2]}
    return v.multiplyScalar(.125)
   };
   centroid(ring,out);
   if(direction){
    centroid(ring+8*3*sense,direction);direction.sub(out).negate();
    if(direction.lengthSq()<1.e-12)return false;
    if(out.y<ground+.024&&direction.y<0)direction.y*=step(.003,.024,out.y-ground);
    direction.normalize();
    axis.set(X[4*ring]-X[4*ring+16],X[4*ring+1]-X[4*ring+17],X[4*ring+2]-X[4*ring+18]);
    unitPlane(axis,direction,pY)
   }
   return true
  }
  const pinAt=(tag,side,out)=>{
   if(ribbonExit(tag,side,out))return out;
   const i=3*seams[tag].points[side];return out.fromArray(pos,i)
  };
  const u=p3(),v=p3(),w=p3(),d=p3();
  function frames(X,buf,initial=false){
   for(let i=0,j=0;i<N;i++,j+=9){
    const h=basis[i*2],b=basis[i*2+1];
    d.fromArray(X,3*i);u.fromArray(X,h*3).sub(d);
    if(u.lengthSq()<1e-12)u.set(0,1,0);else u.normalize();
    if(h===b){
     if(initial){v.set(1,0,0);unitPlane(v,u,pY)}
     else{
      v.fromArray(buf,j+3);
      if(v.lengthSq()<.1)v.fromArray(firstFrame,j+3);
      unitPlane(v,u,pY)
     }
    }else{v.fromArray(X,b*3).sub(d);unitPlane(v,u,pY)}
    w.crossVectors(u,v);u.toArray(buf,j);v.toArray(buf,j+3);w.toArray(buf,j+6)
   }
  }
  frames(rest,firstFrame,true);frame.set(firstFrame);
  function localMap(){
   frames(pos,frame);
   for(let i=0,j=0;i<N;i++,j+=9){
    const x=rest[3*i],y=rest[3*i+1],z=rest[3*i+2];
    for(let k=0;k<3;k++){
     let d=12*i+k*4,idx=j+k;
     const u=frame[idx],v=frame[idx+3],w=frame[idx+6];
     for(let c=0;c<3;c++)matrix[d+c]=u*firstFrame[j+c]+v*firstFrame[j+3+c]+w*firstFrame[j+6+c];
     matrix[d+3]=pos[i*3+k]-x*matrix[d]-y*matrix[d+1]-z*matrix[d+2]
    }
   }
  }
  let age=0,spent=0,fall=0,pool=0,idle=0,resting=false,all=false;
  // The sparse cage moves the centre of each tape well, but blending its
  // frames independently at the 8 edge vertices can cancel opposite rotations.
  // Follow arc length and carry one cross section along each continuous side.
  // For the last folds, use the skin of the draped cups as a support
  // above the actual floor. The reinforced lower tape inside its channel
  // and the first sewn rings of the halter stay attached to the material.
  const res=208,grain=.0025,tray=top?new Float32Array(res*res):null;
  let mx=0,mz=0,stackAmt=0;
  // Contact order matters. Deposit the small footprint of the ends
  // that reached bare floor BEFORE the cups arrived. Later cloth has
  // to drape over these points, not drag them up through its folds.
  const cordBed=top?new Float32Array(res*res):null;
  function supportCups(){
   cordBed.fill(0);
   for(const item of moving.values()){
    if(!seamsOut.has(item.t.action)||!item.loose)continue;
    for(const tail of item.ties){
     const sys=tail.system;
     if(!sys.active)continue;
     for(let i=2;i<sys.path.length;i++){
      const p=sys.path[i];if(p.y>ground+.0068)continue;
      const x=(p.x-mx)/grain,z=(p.z-mz)/grain,u=Math.round(x),v=Math.round(z);
      if(u<6||v<6||u>=res-6||v>=res-6)continue;
      const tip=tail.tip.length&&i>=sys.path.length-4;
      const crown=tip?.0108:.0063;
      for(let l=v-5;l<=v+5;l++)for(let h=u-5;h<=u+5;h++){
       const m=l*res+h,q=(h-x)*(h-x)+(l-z)*(l-z);
       cordBed[m]=Math.max(cordBed[m],crown*(1-step(.9,tip?29:21,q)))
      }
     }
    }
   }
  }
  function overEnd(X,i,a,b){
   if(X[i+1]>ground+.023||a<1||b<1||a>=res-1||b>=res-1)return;
   const u=a|0,v=b|0,x=a-u,z=b-v,k=v*res+u;
   const cap=lerp(lerp(cordBed[k],cordBed[k+1],x),lerp(cordBed[k+res],cordBed[k+res+1],x),z);
   const d=ground+cap+.0013-X[i+1];
   if(cap>0&&d>-.002&&field.query(X[i],X[i+1],X[i+2],true)<0)
    X[i+1]+=stackAmt*(d>.002?d:(d+.002)**2/.008)
  }
  function landedSurface(){
   stackAmt=0;
   if(!all||!tray)return;
   const base=cloth[0].data.X;
   let low=10,x=0,z=0,count=0;
   for(let i=0;i<base.length;i+=32){
    if(drop&&base[i+3]<.5)continue;
    low=Math.min(low,base[i+1]-ground);
    x+=base[i];z+=base[i+2];count++
   }
   if(!count||low>.085)return;
   mx=x/count-grain*(res>>1);mz=z/count-grain*(res>>1);
   tray.fill(-1);
   stackAmt=1-step(.006,.085,low);
   if(drop)supportCups();
   for(const e of cloth){
    if(e.info.slot===seams.neck.slot)continue;
    const U=e.data.X;
    for(let i=0;i<U.length;i+=4){
     const a=Math.round((U[i]-mx)/grain),b=Math.round((U[i+2]-mz)/grain),y=U[i+1];
     if(a<1||a>=res-1||b<1||b>=res-1||y-ground>.15||U[i+3]<.5)continue;
     const j=b*res+a;
     if(drop)overEnd(U,i,(U[i]-mx)/grain,(U[i+2]-mz)/grain);
     if(tray[j]<U[i+1])tray[j]=U[i+1]
    }
   }
  }
  function restDepth(p,r){
   if(!stackAmt||p.y>ground+.154)return 0;
   const x=(p.x-mx)/grain,z=(p.z-mz)/grain,i=Math.round(x),j=Math.round(z);
   if(i<5||i>=res-5||j<5||j>=res-5)return 0;
   let height=-1;
   for(let l=j-4;l<=j+4;l++)for(let h=i-4;h<=i+4;h++){
    const v=tray[h+l*res];if(v<=height)continue;
    const d2=(h-x)*(h-x)+(l-z)*(l-z);
    height=Math.max(height,v-.00098*Math.max(0,d2-3.7))
   }
   const depth=height+r-p.y;
   if(depth<=0)return 0;
   if(!drop)return stackAmt*depth;
   // A strand already on the ground can lie BELOW an arriving panel.
   // A projected footprint is only a support if the strand meets the
   // upper face from above. Never hoist a tail to a different layer.
   const above=1-step(.0004,.0036,height-p.y);
   const down=1-step(.024,.057,height-ground);
   return stackAmt*above*down*Math.min(.0042,depth)
  }
  function onFold(p,r,k){
   if(!stackAmt||k<=0)return;
   if(drop&&p.y<=ground+.0074)return;
   p.y+=k*restDepth(p,r+.0014)
  }
  const ribbons=[];
  // The left and right tapes query the same cloth. A small box for each
  // consecutive block lets both reject distant folds before projecting it.
  const block=64;
  let mapFrame=0;
  function clothBlocks(e){
   if(e.boxFrame===mapFrame)return e.box;
   const X=e.data.X,out=e.box??=new Float32Array(Math.ceil(X.length/(4*block))*6);
   for(let j=0,t=0;j<X.length;j+=4*block,t+=6){
    const end=Math.min(j+4*block,X.length);
    let ax=Infinity,ay=Infinity,az=Infinity,bx=-Infinity,by=-Infinity,bz=-Infinity;
    for(let k=j;k<end;k+=4){
     const x=X[k],y=X[k+1],z=X[k+2];
     ax=Math.min(ax,x);ay=Math.min(ay,y);az=Math.min(az,z);
     bx=Math.max(bx,x);by=Math.max(by,y);bz=Math.max(bz,z)
    }
    out[t]=ax;out[t+1]=ay;out[t+2]=az;out[t+3]=bx;out[t+4]=by;out[t+5]=bz
   }
   e.boxFrame=mapFrame;
   return out
  }
  function ribbonPath(tag,side){
   const info=seams[tag],part=cloth.find(e=>e.info.slot===info.slot);
   const {X,origin}=part.data;
   const {rings,length}=side?strip(origin,info.end-8,info.mid-8,8,-1):strip(origin,info.start,info.mid,8);
   const arcs=Float32Array.from(rings,r=>r.s),last=rings.length-1;
   const distances=new Float32Array(rings.length),axes=rings.map(()=>p3());
   const T=p3(),R=p3(),H=p3(),O=p3(),A=p3(),J=p3(),B=p3(),C=p3(),D=p3(),prev=p3();
   const point=(i,q)=>q.fromArray(X,4*i);
   let started=-1,prior=false;
   // Once the halter is slack, the gathered cup and its welt stand off
   // the skin. Evaluate them in the current pose, before transporting the
   // neck tape. The origin follows the fastener even in a seated pose.
   const clearance=new Float32Array(rings.length),lifted=clearance.slice();
   const nx=side?-.51:.51,nz=Math.sqrt(1-nx*nx),pitch=.004,dim=76;
   const canopy=tag==='neck'?new Float32Array(dim*dim):null;
   let lastLift=-1;
   function avoidCup(){
    if(!canopy||all&&fall>.16)return;
    const reach=step(.09,.39,age-started)*(1-step(.018,.16,fall));
    if(!reach)return;
    const easeOut=lastLift<0?.003:Math.min(.016,.156*Math.max(0,age-lastLift));
    lastLift=age;
    canopy.fill(-1);
    const start=rings[0].here;
    let lo=dim,hi=0,bottom=dim,top=0;
    for(let u=1;u<=last;u++){
     const p=rings[u].here,y=p.y-start.y;
     if(y>.041||y<-.226)continue;
     const h=38+(nz*(p.x-start.x)-nx*(p.z-start.z))/pitch,v=13-y/pitch;
     const i=Math.round(h),j=Math.round(v);
     if(i<4||i>=dim-4||j<4||j>=dim-4)continue;
     lo=Math.min(lo,i-3);hi=Math.max(hi,i+3);
     bottom=Math.min(bottom,j-3);top=Math.max(top,j+3)
    }
    const minY=Math.max(-.215,(12.49-top)*pitch),maxY=Math.min(.035,(13.51-bottom)*pitch);
    const minH=(lo-38.51)*pitch,maxH=(hi-37.49)*pitch;
    for(const e of cloth){
     const m=e.data.X,box=e===part?null:clothBlocks(e);
     for(const [a,b]of e.info.ranges)for(let s=Math.floor(a/block);s*block<b;s++){
      if(box){
       const t=s*6;
       if(box[t+4]-start.y<minY||box[t+1]-start.y>maxY)continue;
       if(nz*(box[t+3]-start.x)-nx*(box[t+(nx<0?5:2)]-start.z)<minH||
          nz*(box[t]-start.x)-nx*(box[t+(nx<0?2:5)]-start.z)>maxH)continue
      }
      const end=4*Math.min((s+1)*block,b);
      for(let k=4*Math.max(a,s*block);k<end;k+=4){
       if(!box&&k>=4*info.start&&k<4*info.end)continue;
       const y=m[k+1]-start.y;
       if(y>maxY||y<minY||m[k+3]<.5)continue;
       const x=m[k]-start.x,z=m[k+2]-start.z;
       const i=Math.round(38+(nz*x-nx*z)/pitch);
       if(i<lo||i>hi)continue;
       const n=i+Math.round(13-y/pitch)*dim,d=nx*x+nz*z;
       if(d>canopy[n])canopy[n]=d
      }
     }
    }
    // The first rings are stitched through the clasp. Only the free span
    // must run over the outside. Dilate for the tape width and soften the
    // change of direction on either side of each contact.
    clearance.fill(0);
    for(let u=1;u<=last;u++){
     const pt=rings[u].here,x=pt.x-start.x,y=pt.y-start.y,z=pt.z-start.z;
     if(y>.041||y<-.226)continue;
     const h=38+(nz*x-nx*z)/pitch,v=13-y/pitch;
     const i=Math.round(h),j=Math.round(v);
     if(i<4||i>=dim-4||j<4||j>=dim-4)continue;
     let front=-1;
     for(let r=j-3;r<=j+3;r++)for(let s=i-3;s<=i+3;s++){
      const q=canopy[r*dim+s];if(q<front)continue;
      const d2=(s-h)*(s-h)+(r-v)*(r-v);
      front=Math.max(front,q-.0011*Math.max(0,d2-2))
     }
     const offset=nx*x+nz*z,need=front+.0059-offset;
     if(front>-.1&&need>0)clearance[u]=Math.min(.031,need)*(1-step(.032,.064,need))
    }
    for(let i=last-1;i>0;i--)clearance[i]=Math.max(clearance[i],clearance[i+1]-.44*(arcs[i+1]-arcs[i]));
    for(let i=2;i<=last;i++)clearance[i]=Math.max(clearance[i],clearance[i-1]-.44*(arcs[i]-arcs[i-1]));
    for(let i=0;i<=last;i++){
     const r=rings[i];
     const w=reach*((pattern.n===2||pattern.n===13)?step(.002,.016,r.s):step(.006,.031,r.s));
     const dist=Math.max(clearance[i],lifted[i]-easeOut);
     lifted[i]=dist;
     r.here.x+=nx*w*dist;r.here.z+=nz*w*dist
    }
   }
   const onFloor=new Float32Array(rings.length);
   function rideFold(){
    if(!stackAmt)return;
    for(let i=0;i<=last;i++)onFloor[i]=restDepth(rings[i].here,.0057);
    // Carry the bend through a few adjacent samples at either side of a fold.
    for(let i=last-1;i>0;i--)onFloor[i]=Math.max(onFloor[i],onFloor[i+1]-.66*(arcs[i+1]-arcs[i]));
    for(let i=2;i<=last;i++)onFloor[i]=Math.max(onFloor[i],onFloor[i-1]-.66*(arcs[i]-arcs[i-1]));
    for(let i=1;i<=last;i++)rings[i].here.y+=onFloor[i]*foldWeight(i)
   }
   function foldWeight(i){
    if(tag==='neck')return step(.015,.032,rings[i].s);
    const z=origin[3*rings[i].at+2];
    return 1-step(.108,.165,z)
   }
   function slide(){
    if(!seamsOut.has(tag))return;
    if(started<0)started=age;
    const rate=step(0,.099,age-started);
    if(rate<=0)return;
    for(const r of rings){
     r.here.set(0,0,0);
     for(let j=r.at;j<r.at+8;j++)r.here.add(point(j,O));
     r.here.multiplyScalar(.125)
    }
    avoidCup();rideFold();
    // Suppress short kinks without smoothing across a clasp or a free end.
    const arcPasses=drop?6:tag==='neck'&&!all?9:3;
    for(let rep=0;rep<arcPasses;rep++){
     for(let i=1;i<last;i++){
      const r=rings[i];
      const s=(arcs[i]-arcs[i-1])/Math.max(.00001,arcs[i+1]-arcs[i-1]);
      r.p.lerpVectors(rings[i-1].here,rings[i+1].here,s).lerp(r.here,.45)
     }
     for(let i=1;i<last;i++)rings[i].here.copy(rings[i].p)
    }
    for(let i=1;i<=last;i++)distances[i]=distances[i-1]+rings[i].here.distanceTo(rings[i-1].here);
    const fixed=arcs.findIndex(x=>x>.012),gain=(distances[last]-distances[fixed])/Math.max(.0001,length-arcs[fixed]);
    let lo=0;
    for(let i=0;i<=last;i++){
     const r=rings[i];
     const s=i<=fixed?distances[i]:lerp(distances[i],distances[fixed]+gain*(arcs[i]-arcs[fixed]),.986);
     while(lo+1<last&&distances[lo+1]<s)lo++;
     const p=(s-distances[lo])/Math.max(.000001,distances[lo+1]-distances[lo]);
     r.p.lerpVectors(rings[lo].here,rings[lo+1].here,clamp(p,0,1));
    }
    for(let i=0;i<=last;i++){
     const r=rings[i],P=r.p;
     if(stackAmt)P.y+=foldWeight(i)*restDepth(P,.0049);
     T.subVectors(rings[Math.min(last,i+2)].p,rings[Math.max(0,i-2)].p);
     if(T.lengthSq()<1.e-11)T.copy(i?prev:pY);else T.normalize();
     A.subVectors(point(r.at,B),point(r.at+4,C));
     if(i===0){
      R.copy(A);unitPlane(R,T,pY);
      if(prior&&R.dot(axes[0])<-.7)R.negate()
     }else{
      // Rotation-minimising transport across consecutive tangents.
      const c=1+T.dot(prev);
      if(c>.0001){
       const f=-R.dot(T)/c;
       R.addScaledVector(T,f).addScaledVector(prev,f)
      }
      unitPlane(R,T,pY);
      A.addScaledVector(T,-A.dot(T));
      if(A.lengthSq()>1.e-6){
       A.normalize();if(A.dot(R)<0)A.negate();
       R.lerp(A,i<4?.27:.045).normalize()
      }
     }
     prev.copy(T);
     const nearest=field.query(P.x,P.y,P.z),k=nearest*3;
     if(nearest>=0){
      J.fromArray(field.norm,k);
      O.fromArray(field.pos,k);
      D.crossVectors(T,J);
      if(D.lengthSq()>.15){
       D.normalize();if(D.dot(R)<0)D.negate();
       R.lerp(D,.13*(1-step(.007,.018,P.distanceTo(O)))).normalize()
      }
     }
     if(P.y<ground+.03&&Math.abs(T.y)<.93){
      D.crossVectors(T,pY).normalize();if(D.dot(R)<0)D.negate();
      R.lerp(D,.31*(1-step(.006,.030,P.y-ground))).normalize()
     }
     if(prior){
      D.copy(axes[i]).addScaledVector(T,-axes[i].dot(T));
      if(D.lengthSq()>.25&&D.normalize().dot(R)>.1)R.lerp(D,.21).normalize()
     }
     axes[i].copy(R);
     H.crossVectors(T,R).normalize();
     let low=0,depth=0;
     for(const [x,y,z]of r.offsets){
      D.copy(R).multiplyScalar(x).addScaledVector(H,y).addScaledVector(T,z*.32);
      low=Math.min(low,D.y);if(nearest>=0)depth=Math.min(depth,D.dot(J))
     }
     O.copy(P);
     if(nearest>=0){
      const separation=B.copy(P).sub(C.fromArray(field.pos,k)).dot(J);
      const miss=.00162+field.gar[nearest]-depth-separation;
      if(miss>0)O.addScaledVector(J,Math.min(.014,miss))
     }
     O.y=Math.max(ground+.00079-low,O.y);
     const beta=rate*step(.001,.013,r.s);
     for(let col=0;col<8;col++){
      const [x,y,z]=r.offsets[col];
      D.copy(O).addScaledVector(R,x).addScaledVector(H,y).addScaledVector(T,z*.32);
      const at=r.at+col,j=4*at;
      point(at,A).lerp(D,beta);
      write(X,at,A);
      field.shell(X,j,.00118);
      if(all&&X[j+1]<ground+.067)field.toeClearance(X,j,!!drop)
     }
    }
    prior=true
   }
   return {part,slide,reset(){started=-1;prior=false;lastLift=-1;lifted.fill(0)}}
  }
  if(top)for(const key of ['neck','tape'])for(const side of [0,1])ribbons.push(ribbonPath(key,side));
  // The fit weights and the bias of the first released seam stay fixed
  // until restore. Decode non-zero influences once, in their original order.
  let kernel;
  function vectorKernel(){
   const module=buildMappingModule();
   if(!module)return false;
   try{
    const {skin,memory,__heap_base}=new WebAssembly.Instance(module).exports;
    let used=Math.max(16,__heap_base.value),n=0,bytes=matrix.length*8;
    for(const {data,info,w} of cloth){
     n=Math.max(n,data.X.length/4);
     bytes+=32+w.length/(info.stride||7)*(12+10*(info.stride?8:4))
    }
    const pages=Math.ceil((used+bytes+n*40+32-memory.buffer.byteLength)/65536);
    if(pages>0)memory.grow(pages);
    function alloc(Type,size){
     const data=new Type(memory.buffer,used,size);
     used+=Math.ceil(data.byteLength/8)*8;
     return data
    }
    const M=alloc(Float64Array,matrix.length),rest=alloc(Float32Array,n*3);
    const fit=alloc(Float32Array,n*3),out=alloc(Float32Array,n*4);
    function update(){
     for(let i=0;i<M.length;i+=12){
      for(let k=0;k<4;k++){
       M[i+2*k]=matrix[i+k];M[i+2*k+1]=matrix[i+4+k];M[i+8+k]=matrix[i+8+k]
      }
     }
    }
    function range(X,origin,orig,map,start,end,v,k,fade,skip){
     rest.set(origin.subarray(3*start,3*end),3*start);
     fit.set(orig.subarray(3*start,3*end),3*start);
     if(skip)out.set(X.subarray(4*start,4*end),4*start);
     skin(out.byteOffset,rest.byteOffset,fit.byteOffset,M.byteOffset,map.index.byteOffset,
      map.factor.byteOffset,map.limit.byteOffset,map.blend.byteOffset,start,end,v,k,fade,ground+.0007,+skip);
     X.set(out.subarray(4*start,4*end),4*start)
    }
    return {alloc,update,range}
   }catch{return false}
  }
  function prepareMap(e){
   const {info,w}=e,stride=info.stride||7,n=info.stride?8:4,count=w.length/stride;
   const alloc=kernel?kernel.alloc:(T,size)=>new T(size);
   const index=alloc(Uint16Array,n*count),factor=alloc(Float64Array,n*count);
   const limit=alloc(Uint32Array,count),blend=alloc(Float64Array,count);
   for(let v=0,t=0,s=0;v<count;v++,t+=stride){
    let remain=1,amount=0;
    for(let slot=0;slot<n;slot++){
     const weight=slot===n-1?remain:w[t+n+slot]/65535;
     if(weight<.000001)continue;
     remain-=weight;amount+=weight*bias[w[t+slot]];
     index[s]=w[t+slot]*12;factor[s++]=weight
    }
    limit[v]=s;blend[v]=amount
   }
   return {index,factor,limit,blend}
  }
  // Keep the dense interpolation loop independent of the contact solver.
  // The same cage matrices are read hundreds of times per frame.
  const transforms=new Float64Array(matrix.length);
  function skinRange(X,origin,orig,map,start,end,v,k,fade,skip){
   const {index,factor,limit,blend}=map,M=transforms;
   const floor=ground+.0007,free=k===1&&fade===1;
   let s=v?limit[v-1]:0;
   for(let i=start;i<end;i++,v++){
    const g=i*3,j=4*i,stop=limit[v];
    const a=free?1:k*lerp(blend[v],1,fade);
    if(!a){s=stop;if(skip)continue}
    const x=origin[g],y=origin[g+1],z=origin[g+2];
    let px=0,py=0,pz=0;
    for(;s<stop;s++){
     const w=factor[s],u=index[s];
     px+=w*(M[u]*x+M[u+1]*y+M[u+2]*z+M[u+3]);
     py+=w*(M[u+4]*x+M[u+5]*y+M[u+6]*z+M[u+7]);
     pz+=w*(M[u+8]*x+M[u+9]*y+M[u+10]*z+M[u+11])
    }
    X[j]=lerp(orig[g],px,a);X[j+1]=Math.max(floor,lerp(orig[g+1],py,a));X[j+2]=lerp(orig[g+2],pz,a);X[j+3]=1
   }
  }
  function fitRange(X,origin,blend,start,end,v,k,fade,skip){
   const free=k===1&&fade===1,lower=.00145*step(0,.14,age),radius=top?.00250:.00200;
   const {shell,joint,rearPanel,toeClearance,stepOver,bent,striding}=field;
   for(let i=start;i<end;i++,v++){
    const j=4*i,a=free?1:k*lerp(blend[v],1,fade);
    if(!a&&skip)continue;
    if(!top&&a<.09)shell(X,j,lower);
    if(a<=.000001)continue;
    shell(X,j,a>=.09?radius+.00035:radius*step(0,.09,a)+.00035);
    if(!top){if(bent)joint(X,j,a);rearPanel(X,j,a,origin[3*i+2])}
    if(all&&X[j+1]<ground+.067)toeClearance(X,j,!!drop);
    if(striding&&all&&!top&&X[j+1]<ground+.16)stepOver(X,j)
   }
  }
  function mapToMesh(){
   localMap();
   kernel??=vectorKernel();
   if(kernel)kernel.update();else transforms.set(matrix);
   const skin=kernel?kernel.range:skinRange;
   const k=step(0,.18,age),fade=all?step(0,.063,fall):0;
   for(const e of cloth){
    const {X,origin,attr}=e.data,{info}=e,orig=live(e.m);
    const map=e.map??=prepareMap(e);
    // The trim is also used by the separate ribbon solver.
    const fixed=!all&&age>=.14&&info.slot!==1,skip=fixed&&map.revision===pc.fitRevision;
    map.revision=fixed?pc.fitRevision:-1;
    let v=0;
    for(const [start,end]of info.ranges){
     skin(X,origin,orig,map,start,end,v,k,fade,skip);
     fitRange(X,origin,map.blend,start,end,v,k,fade,skip);
     v+=end-start
    }
    attr.needsUpdate=true
   }
   landedSurface();
   mapFrame++;
   for(const t of ribbons)t.slide();
  }
  function curve(seam){
   // A straight tether takes the load at the opposite end. Keep the
   // fixed clasp under tension until the second knot has actually slipped.
   for(const e of cloth){
    let geo=e.data.g,f=geo.index.array;
    const tag=seams[seam];
    const cuts=tag.cuts?.[e.info.slot];
    if(cuts||e.info.slot===tag.slot){
     if(!e.index)e.index=f.slice();
     if(cuts)for(let j of cuts){f[j*3+1]=f[j*3+2]=f[j*3]}
     else{
      let n=0;
      for(let i=0;i<f.length;i+=3){
       let lo=Math.min(f[i],f[i+1],f[i+2]),hi=Math.max(f[i],f[i+1],f[i+2]);
       if(hi-lo<16&&lo>=tag.start&&hi<tag.end&&lo<tag.mid&&hi>=tag.mid){f[i+1]=f[i+2]=f[i];n++}
      }
      if(n!==16)throw Error('支点の境界が一致しません '+n)
     }
     geo.index.needsUpdate=true
    }
   }
  }
  function unlock(tag,end=0,grab=null){
   if(seamsOut.has(tag))return;
   field??=bodySpace();field.update();
   if(!seamsOut.size){reference();pos.set(ref);old.set(pos);previous.set(ref)}
   curve(tag);seamsOut.add(tag);all=seamsOut.size===2;spent=0;
   if(all&&standingDrop()&&fabricStyles[pattern.n]){
    drop=airCloth??=materialModel();
    drop.start(tag,end,grab)
   }
   let last=Object.keys(seams).find(q=>q!==tag);
   for(let i=0;i<N;i++){
    const u=3*i,x=rest[u],y=rest[u+1],z=rest[u+2],label=labels[i];
    let amount=1;
    if(!all){
     if(top){
      const neck=tag==='neck',onRope=Math.abs(label)===(neck?1:2),held=Math.abs(label)===(neck?2:1);
      if(onRope)amount=neck?.61+.39*(1-step(.097,.149,z)):1-step(.077,.173,z);
      else if(held)amount=0;
      else if(neck){
       // The elastic underband still supports the lower edge. Hand the
       // apex, eyelet and first length of trim to the same flexible panel.
       amount=.61*step(1.188,1.274,y)*step(.087,.145,z)
      }else amount=.50*(1-step(1.18,1.292,y))*step(.094,.16,z);
     }else{
      const sign=tag==='left'?1:-1;
      amount=step(-.072,.095,x*sign)*step(.899,.975,y);
     }
     if(seams[last].points.includes(i))amount=0;
    }
    if(drop){
     // Keep the motion of the already loose half. The ends that were
     // still pinned start at rest, in their current posed positions.
     const dx=pos[u]-old[u],dy=pos[u+1]-old[u+1],dz=pos[u+2]-old[u+2];
     const inherit=bias[i]*Math.min(1,.007/(Math.sqrt(dx*dx+dy*dy+dz*dz)||1));
     old[u]=pos[u]-dx*inherit;old[u+1]=pos[u+1]-dy*inherit;old[u+2]=pos[u+2]-dz*inherit;
     continue
    }
    inv[i]=amount<.008?0:Math.sqrt(amount);
    if(all){
     const dt=1/120;
     let vx=x*(top?.86:1.33),vz=top?(z<.052?-.12:.28):.32*Math.tanh((z-.04)*25);
     if(top&&Math.abs(label)===1){vx=.17*Math.sign(x);vz=z<.038?.02:.24}
     if(top&&Math.abs(label)===2){vx=.17*Math.sign(x);vz=z<.028?-.07:.24}
     old[u]=pos[u]-vx*dt;old[u+1]=pos[u+1]+.0015;old[u+2]=pos[u+2]-vz*dt;
    }else{
     bias[i]=amount;
     const fling=amount*.003;
     old[u]-=Math.sign(x)*fling;old[u+2]-=fling*(top?.35:Math.sign(z-.057))
    }
   }
   // The inverse mass changes here, after this frame's cloth pass. Bring
   // weight that has just left the pinned region into contact immediately.
   crossed.set(pos);finishContact();
   if(all||age>0)mapToMesh()
  }
  function solve(net,strength,back){
   const {links,a}=net;
   for(let u=back?a.length-1:0;back?u>=0:u<a.length;back?--u:++u){
    const h=links[u*2],k=links[u*2+1],p=inv[h],q=inv[k],mass=p+q;
    if(mass<1e-6)continue;
    const i=3*h,j=3*k,x=pos[j]-pos[i],y=pos[j+1]-pos[i+1],z=pos[j+2]-pos[i+2],l=Math.sqrt(x*x+y*y+z*z);
    if(l<1e-7)continue;
    const span=drop?a[u]*(1-.5*(drop.delta[i]+drop.delta[j])):a[u];
    const tape=drop&&net===bend&&labels[h]&&labels[h]===labels[k];
    const stiff=tape?(top?.055+.047*step(.012,.087,Math.min(pos[i+1],pos[j+1])-ground):.041):strength;
    const f=stiff*(l-span)/(mass*l),P=p*f,Q=q*f;
    pos[i]+=P*x;pos[i+1]+=P*y;pos[i+2]+=P*z;
    pos[j]-=Q*x;pos[j+1]-=Q*y;pos[j+2]-=Q*z
   }
  }
  function collide(fresh,finish){
   const {pos:body,norm,gar}=field;
   for(let i=0,k=0;i<N;i++,k+=3){
    if(!inv[i])continue;
    let x=pos[k],y=pos[k+1],z=pos[k+2];
    if(fresh)fld[i]=field.query(x,y,z);
    const id=fld[i],j=id*3,rad=top?.0057:.0063;
    if(id>=0){
     const nx=norm[j],ny=norm[j+1],nz=norm[j+2],g=rad+gar[id]-(x-body[j])*nx-(y-body[j+1])*ny-(z-body[j+2])*nz;
     if(g>0){
      const impulse=Math.min(.008,g)*(drop?1:Math.min(1,inv[i]*2));
      if(drop)drop.load[i]+=impulse;
      pos[k]=x+=nx*impulse;pos[k+1]=y+=ny*impulse;pos[k+2]=z+=nz*impulse;
      if(finish){
       const vx=x-old[k],vy=y-old[k+1],vz=z-old[k+2],inward=Math.min(0,vx*nx+vy*ny+vz*nz);
       const tangent=Math.sqrt(Math.max(1e-12,vx*vx+vy*vy+vz*vz-inward*inward));
       const friction=drop?clamp(drop.skinMu*(drop.load[i]-inward)/tangent):all?.022:.17;
       old[k]+=nx*inward*(1-friction)+vx*friction;
       old[k+1]+=ny*inward*(1-friction)+vy*friction;
       old[k+2]+=nz*inward*(1-friction)+vz*friction
      }
     }
    }
    const floor=ground+rad;
    if(y<floor){
     if(drop)drop.support[i]+=floor-y;
     pos[k+1]=floor;
     if(finish&&!drop){
      old[k]+= .46*(x-old[k]);old[k+2]+=.46*(z-old[k+2]);old[k+1]=floor
     }
    }
   }
  }

  // The cups have a wider pattern than their projected outline. Keep that
  // curvature as they land. The edges of the briefs are folded elastic hems.
  const braces=[];
  for(let i=0;i<N;i++){
   if(top&&labels[i])continue;
   const a=i*3;
   for(let j=i+1;j<N;j++){
    if(top&&labels[j])continue;
    const b=j*3;
    if(top&&rest[a]*rest[b]<=0)continue;
    const l=(rest[b]-rest[a])**2+(rest[b+1]-rest[a+1])**2+(rest[b+2]-rest[a+2])**2;
    if(l>.00090&&l<(top?.0053:.0021)&&!((17*i+31*j)%(top?8:15)))braces.push(i,j,Math.sqrt(l))
   }
  }
  const loft=new Float32Array(braces);
  function keepCurvature(){
   const k=drop?drop.bendK*(top?.24:.19):top?.045:.011;
   for(let z=0;z<loft.length;z+=3){
    const a=loft[z],b=loft[z+1],d=loft[z+2],i=3*a,j=3*b;
    const x=pos[i]-pos[j],y=pos[i+1]-pos[j+1],u=pos[i+2]-pos[j+2];
    const l=Math.sqrt(x*x+y*y+u*u);if(l<1.e-5)continue;
    const t=k*(d/l-1)*(top?.42+.58*step(.010,.087,.5*(pos[i+1]+pos[j+1])-ground):1);
    pos[i]+=x*t;pos[i+1]+=y*t;pos[i+2]+=u*t;
    pos[j]-=x*t;pos[j+1]-=y*t;pos[j+2]-=u*t
   }
  }
  const bins=new Map(),links=new Int32Array(N);
  const search=[];for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++)search.push(x+y*512+z*131072);
  function separate(){
   bins.clear();
   for(let i=0,u=0;i<N;i++,u+=3){
    const x=pos[u],y=pos[u+1],z=pos[u+2];
    const key=Math.floor(x*80)+512*Math.floor(y*80)+131072*Math.floor(z*80);
    for(let n=0;n<27;n++)for(let j=bins.get(key+search[n]);j!=null&&j>=0;j=links[j]){
     const v=3*j,dx=x-pos[v],dy=y-pos[v+1],dz=z-pos[v+2];
     const r2=dx*dx+dy*dy+dz*dz;
     if(r2>.000128||r2<1.e-12)continue;
     const rx=rest[u]-rest[v],ry=rest[u+1]-rest[v+1],rz=rest[u+2]-rest[v+2];
     if(rx*rx+ry*ry+rz*rz<.00070)continue;
     const r=top&&labels[i]&&labels[j]?.0060:drop?.0084:.0108;
     if(r2>=r*r)continue;
     const k=(drop?.43:.36)*(r/Math.sqrt(r2)-1);
     pos[u]+=dx*k;pos[u+1]+=dy*k;pos[u+2]+=dz*k;
     pos[v]-=dx*k;pos[v+1]-=dy*k;pos[v+2]-=dz*k
    }
    links[i]=bins.get(key)??-1;bins.set(key,i)
   }
  }

  const panels=[];
  if(top)for(const s of [-1,1]){
   const ids=[];let x=0,y=0,z=0;
   for(let i=0;i<N;i++){
    const u=i*3;
    if(labels[i]||rest[u]*s<.013||rest[u+2]<.083)continue;
    ids.push(u);x+=rest[u];y+=rest[u+1];z+=rest[u+2]
   }
   if(ids.length<12)continue;
   const w=1/ids.length;x*=w;y*=w;z*=w;
   const U=p3(),T=p3(),L=p3(),O=p3();
   const coeff=[];
   for(let id of ids){
    O.fromArray(rest,id);O.x-=x;O.y-=y;O.z-=z;
    U.addScaledVector(O,O.x);T.addScaledVector(O,O.y)
   }
   U.normalize();unitPlane(T,U,pY);L.crossVectors(U,T);
   for(let id of ids){
    O.fromArray(rest,id);O.x-=x;O.y-=y;O.z-=z;
    coeff.push(O.dot(U),O.dot(T),O.dot(L))
   }
   panels.push({ids,coeff,w})
  }
  function cupMemory(){
   // Local shape matching across just the moulded panel. The tape can
   // still slip and fold, even when the cup is resting on its rim.
   for(const p of panels){
    const {ids,coeff,w:gain}=p;
    let x=0,y=0,z=0;
    for(const id of ids){x+=pos[id];y+=pos[id+1];z+=pos[id+2]}
    x*=gain;y*=gain;z*=gain;
    u.set(0,0,0);v.set(0,0,0);
    for(let j=0;j<ids.length;j++){
     const id=ids[j],k=3*j;
     d.set(pos[id]-x,pos[id+1]-y,pos[id+2]-z);
     u.addScaledVector(d,coeff[k]);v.addScaledVector(d,coeff[k+1])
    }
    if(u.lengthSq()<1.e-12||v.lengthSq()<1.e-12)continue;
    u.normalize();unitPlane(v,u,pY);w.crossVectors(u,v);
    // The flexible, unpadded cup yields against the floor while an
    // elastic hem still retains some loft.
    const softPanel=pattern.n===11||pattern.n===12;
    const land=1-step(.023,.110,y-ground);
    const rate=drop?drop.bendK*(softPanel?.16:.44)*(1-.82*land):(softPanel?.084:.133)*step(.015,.13,fall)*(1-land*(softPanel?.67:.45));
    const loft=drop?.89-.55*land:.84-land*(softPanel?.53:.34);
    for(let j=0;j<ids.length;j++){
     const id=ids[j],k=3*j;
     d.set(x,y,z).addScaledVector(u,coeff[k]).addScaledVector(v,coeff[k+1]).addScaledVector(w,coeff[k+2]*loft);
     pos[id]=lerp(pos[id],d.x,rate);pos[id+1]=lerp(pos[id+1],d.y,rate);pos[id+2]=lerp(pos[id+2],d.z,rate)
    }
   }
  }
  // Bound work by the displacement over the last substep. Follow contact
  // across two sides of a cell instead of trusting only the final nearest normal.
  const crossed=new Float32Array(pos.length);
  function finishContact(){
   const {pos:body,norm,gar}=field;
   for(let i=0,k=0;i<N;i++,k+=3){
    if(!inv[i])continue;
    let x=pos[k],y=pos[k+1],z=pos[k+2];
    const u=crossed[k],v=crossed[k+1],w=crossed[k+2];
    const dx=x-u,dy=y-v,dz=z-w,l2=dx*dx+dy*dy+dz*dz;
    const capacity=(all?1:Math.min(1,inv[i]*2)),rad=top?.0048:.0054;
    const divisions=l2<.00006724?1:Math.min(6,Math.ceil(Math.sqrt(l2)/.0078));
    let touched=false,prev=-1,clear=false;
    for(let pass=1;pass<=divisions+3;pass++){
     let h=Math.min(1,pass/divisions);
     const id=field.query(lerp(u,x,h),lerp(v,y,h),lerp(w,z,h));
     if(pass>divisions&&(id<0||id===prev))break;
     prev=id;
     // At the final sample, an unchanged contact has already been tested
     // with a larger margin than the retry pass. A floor push invalidates it.
     if(id<0){if(h===1){clear=true;break}continue}
     const j=id*3,nx=norm[j],ny=norm[j+1],nz=norm[j+2];
     const ax=x-body[j],ay=y-body[j+1],az=z-body[j+2],sd=ax*nx+ay*ny+az*nz;
     if(h<1&&ax*ax+ay*ay+az*az-sd*sd>.00050)continue;
     const margin=rad+gar[id],g=margin-sd;
     if(g<=.00005){if(h===1){clear=true;break}continue}
     const push=capacity*Math.min(g,.0295);
     x+=nx*push;y+=ny*push;z+=nz*push;
     const vn=(x-old[k])*nx+(y-old[k+1])*ny+(z-old[k+2])*nz;
     // Frictionless tangential transport, no inward normal velocity. The main
     // contact pass above already dissipates energy near the skin.
     const rec=Math.min(push,Math.max(vn,0))+Math.min(vn,0);
     old[k]+=nx*rec;old[k+1]+=ny*rec;old[k+2]+=nz*rec;
     touched=true
    }
    if(field.groundEdge(x,y,z,rad,!!drop)){
     const sx=field.land.dx,sz=field.land.dz;
     x+=sx;z+=sz;old[k]+=sx*.92;old[k+2]+=sz*.92;touched=true;clear=false
    }
    // Contact against a second surface may change the nearest triangle, in
    // particular at the two thighs and on the side of the moving toes.
    if(!clear&&(touched||!all||y<ground+.105)){
     for(let retry=0;retry<5;retry++){
      const id=field.query(x,y,z);if(id<0)break;
      const j=id*3,nx=norm[j],ny=norm[j+1],nz=norm[j+2];
      const sd=(x-body[j])*nx+(y-body[j+1])*ny+(z-body[j+2])*nz;
      const gap=.00145+gar[id]-sd;
      if(gap<.00005)break;
      const push=Math.min(gap*(1.0-.1*retry),.017)*capacity;
      const floor=ground+.00085,rise=y+push*ny;
      if(rise<floor&&ny<-.08){
       // At a grounded toe move laterally along the floor.
       const tangent=Math.hypot(nx,nz);
       const ux=tangent>.18?nx/tangent:Math.sign(x||1),uz=tangent>.18?nz/tangent:0;
       const w=Math.min(.013,push/Math.max(.22,tangent));
       x+=w*ux;z+=w*uz;old[k]+=w*ux;old[k+2]+=w*uz;
       y=floor;old[k+1]=floor;
      }else{
       x+=push*nx;y=rise;z+=push*nz;
       old[k]+=nx*push;old[k+1]+=ny*push;old[k+2]+=nz*push
      }
      touched=true
     }
    }
    if(touched){pos[k]=x;pos[k+1]=Math.max(ground+.00085,y);pos[k+2]=z}
   }
  }
  // A collision can stretch just one edge around a toe. Share that load
  // along the cloth, projecting corrections onto the supporting tangent.
  // Carry a fraction into the history so no contact launches the fabric.
  function trimStrain(){
   const {links,a}=edge,{pos:P,norm,gar}=field,floor=ground+(top?.0047:.0053);
   function move(i,dx,dy,dz){
    const x=pos[i],y=pos[i+1],z=pos[i+2];
    const id=field.query(x,y,z),j=id*3;
    if(id>=0){
     const nx=norm[j],ny=norm[j+1],nz=norm[j+2];
     const g=(x-P[j])*nx+(y-P[j+1])*ny+(z-P[j+2])*nz-gar[id];
     const q=Math.min(0,dx*nx+dy*ny+dz*nz+Math.max(0,g-.00425));
     dx-=q*nx;dy-=q*ny;dz-=q*nz
    }
    dy=Math.max(dy,Math.min(0,floor-y));
    // A point may switch to a different supporting triangle, especially
    // at the inner toe. Backtrack the stretch correction when that new
    // surface would be penetrated. Preserve the last feasible contact.
    if(id>=0||y<ground+.144){
     for(let step=0;step<4;step++){
      const a=x+dx,b=y+dy,c=z+dz,t=field.query(a,b,c),k=t*3;
      if(t<0||(a-P[k])*norm[k]+(b-P[k+1])*norm[k+1]+(c-P[k+2])*norm[k+2]>=.00145+gar[t])break;
      if(step===3)return;
      dx*=.5;dy*=.5;dz*=.5
     }
    }
    pos[i]+=dx;pos[i+1]+=dy;pos[i+2]+=dz;
    old[i]+=.54*dx;old[i+1]+=.54*dy;old[i+2]+=.54*dz
   }
   // A halter that opens last slides under load across the cup. Along
   // a narrow strip a few local passes barely transmit tension to the
   // next loop. Continue the alternating sweeps while that line is taut,
   // respecting both the contact tangent and the available slack.
   const peel=drop.halterLast&&fall<.48;
   for(let rep=0;rep<(peel?16:6);rep++){
    let hits=0,loaded=false;
    if(peel&&rep>=6&&rep<=13){
     const S=drop.bridges;
     for(let r=0;r<S.length;r+=3){
      const t=rep&1?S.length-3-r:r,h=S[t],k=S[t+1],a=h*3,b=k*3;
      const dx=pos[b]-pos[a],dy=pos[b+1]-pos[a+1],dz=pos[b+2]-pos[a+2];
      const d2=dx*dx+dy*dy+dz*dz,cap=S[t+2];if(d2<=cap*cap)continue;
      const d=Math.sqrt(d2),q=.83*Math.min(.005,d-cap)/(d*(inv[h]+inv[k]));
      const l=q*inv[h],m=q*inv[k];
      move(a,dx*l,dy*l,dz*l);move(b,-dx*m,-dy*m,-dz*m)
     }
    }
    for(let p=0;p<a.length;p++){
     const t=rep&1?a.length-1-p:p,h=links[2*t],k=links[2*t+1],i=h*3,j=k*3;
     const dx=pos[j]-pos[i],dy=pos[j+1]-pos[i+1],dz=pos[j+2]-pos[i+2],len=dx*dx+dy*dy+dz*dz;
     const max=a[t]*1.14+.00025;
     if(len<=max*max)continue;
     const d=Math.sqrt(len),q=Math.min(.0039,d-max)/(d*(inv[h]+inv[k]));
     const l=q*inv[h],r=q*inv[k];
     move(i,dx*l,dy*l,dz*l);move(j,-dx*r,-dy*r,-dz*r);
     if(d>max+.00014)hits++;
     if(peel&&d>max+.00055&&(Math.abs(labels[h])===1||Math.abs(labels[k])===1))loaded=true;
    }
    if(!hits||(rep>=5&&!loaded))break
   }
  }
  let contacts=null,pending=null,retired=false;
  function simulate(dt){
   if(pending||retired)return;
   const task=advancePanel(dt);
   const first=task.next();
   if(first.done)return;
   async function resume(result){
    while(!result.done){
     const solved=await result.value;
     if(retired)return;
     result=task.next(solved)
    }
   }
   pending=resume(first).finally(()=>{pending=null})
  }
  function* advancePanel(dt){
   if(!seamsOut.size)return;
   if(drop&&!standingDrop()){inv.fill(1);drop=null}
   field.update();
   if(resting){
    if(drop&&drop.bed&&field.unchanged(drop.bed))return;
    let touches=false;
    for(let i=0;i<pos.length;i+=3){
     if(field.groundEdge(pos[i],pos[i+1],pos[i+2],drop?.0037:.004,!!drop)){touches=true;break}
    }
    if(!touches)return;
    if(drop){drop.bedLoad=drop.samples=drop.still=0;drop.probe.set(pos)}
    old.set(pos);idle=0;resting=false
   }
   const gpu=V.S.contacts;
   if(drop&&gpu&&!gpu.stats.disabled&&!contacts){
    try{contacts=gpu.panel(N,rest,labels,top)}catch(error){gpu.disable(error)}
   }
   reference();
   pool+=Math.min(.10,dt);
   const tick=1/120;
   const steps=Math.min(12,Math.floor((pool+1.e-8)/tick));pool-=steps*tick;
   if(!steps)return;
   for(let h=1;h<=steps;h++){
    age+=tick;spent+=tick;if(all)fall+=tick;
    const t=h/steps,air=V.S.wind||0;
    crossed.set(pos);
    if(drop){freeFlight(tick,air);if(top)drop.feedSlack()}
    else for(let i=0,j=0;i<N;i++,j+=3){
     const x=pos[j],y=pos[j+1],z=pos[j+2],s=bias[i];
     let damping=all?.983:.97,g=9.81,dx=0,dz=0;
     if(!all){
      const strength=step(0,.46,age);
      dx=Math.sign(rest[j])*.013*strength;dz=(top?.012:.034)*Math.tanh((rest[j+2]-.057)*23)*strength;
       let slip=(top?.049:.062)*strength;
       let rate=!inv[i]?1:.084*(1-s)*(1-s);
       if(top&&seamsOut.has('neck')&&inv[i]){
        // Rotate the loose upper rim clear of the chest. The rest of the
        // halter loses this support progressively beyond the connector.
        const lead=step(.094,.153,rest[j+2]),free=Math.abs(labels[i])===1;
        const fold=step(1.207,1.297,rest[j+1]);
        const reach=(free?lead:1)*fold;
        const tilt=step(.025,.44,age)*reach;
        dz+=.016*tilt;
        dx+=Math.sign(rest[j])*.003*tilt;
        rate+=.064*reach;
        slip=strength*(.012+.036*(1-reach))
       }
      pos[j]=lerp(x+(x-old[j])*damping,lerp(previous[j],ref[j],t)+dx*s,rate);
      pos[j+1]=lerp(y+(y-old[j+1])*damping-g*tick*tick,lerp(previous[j+1],ref[j+1],t)-slip*s,rate);
      pos[j+2]=lerp(z+(z-old[j+2])*damping,lerp(previous[j+2],ref[j+2],t)+dz*s,rate)
     }else{
      // Elastic recoil is strongest where the tie slid through the casing.
      const snap=1-step(.075,.31,fall),release=1-step(.13,.47,fall);
      const q=Math.abs(labels[i]),side=Math.sign(rest[j]),fore=Math.tanh((rest[j+2]-.033)*28);
      const ax=side*snap*(top&&q?1.2:1.55),az=top?(q?1.2+1.26*fore:1.5)*release:fore*2.4*snap;
      pos[j]=x+(x-old[j])*damping+(ax+air*.52*Math.sin(fall*5.+rest[j+1]*15))*tick*tick;
      pos[j+1]=y+(y-old[j+1])*damping-g*tick*tick;
      pos[j+2]=z+(z-old[j+2])*damping+az*tick*tick
     }
     old[j]=x;old[j+1]=y;old[j+2]=z
    }
    for(let r=0;r<6;r++){
     if(all&&r===2){keepCurvature();if(top){cupMemory();drop?.limitCurl()}else drop?.resistRoll()}
     if(all&&r===4&&fall>.10){
      const solved=drop&&contacts&&!gpu.stats.disabled&&(yield contacts.solve(true,pos,old,drop,ground,fld));
      if(!solved)separate()
     }
     solve(bend,drop?drop.bendK:all?.17:.23,r&1);solve(edge,drop?.81:.91,!(r&1));
     if(drop&&r===5){
      // Limit warp stretch after folding. Leave compression free to buckle.
      for(let k=0;k<2;k++){
       for(let s=k?edge.a.length-1:0;k?s>=0:s<edge.a.length;s+=k?-1:1){
        const a=edge.links[2*s],b=edge.links[2*s+1],i=3*a,j=3*b;
        const x=pos[j]-pos[i],y=pos[j+1]-pos[i+1],z=pos[j+2]-pos[i+2],l2=x*x+y*y+z*z;
        const len=edge.a[s]*1.103;
        if(l2<len*len)continue;
        const t=(1-len/Math.sqrt(l2))/(inv[a]+inv[b]),p=t*inv[a],q=t*inv[b];
        pos[i]+=p*x;pos[i+1]+=p*y;pos[i+2]+=p*z;
        pos[j]-=q*x;pos[j+1]-=q*y;pos[j+2]-=q*z
       }
      }
     }
     if(r===0||r===3||r===5)collide(r===0||r===5,r===5)
    }
    finishContact();
    if(drop){
     trimStrain();
     const floor=ground+(top?.0057:.0063)+.0025;
     const near=contacts&&!gpu.stats.disabled&&pos.some((x,i)=>i%3===1&&x<=floor);
     if(!near||!(yield contacts.solve(false,pos,old,drop,ground,fld)))settleFloor();
     // A landed cup can still rock on a rim. Account for mutual friction
     // only after the free ends and the second cup approach the floor.
     dampFolds(tick)
    }
    let peak=0,energy=0;
    for(let j=0;j<pos.length;j+=3){
     const a=pos[j]-old[j],b=pos[j+1]-old[j+1],c=pos[j+2]-old[j+2];
     peak=Math.max(peak,pos[j+1]);const e=a*a+b*b+c*c;energy+=e;
     if(e>.00105){const s=.032/Math.sqrt(e);old[j]=pos[j]-a*s;old[j+1]=pos[j+1]-b*s;old[j+2]=pos[j+2]-c*s}
    }
    idle=all&&peak<ground+.135&&(energy/N<.00000029||fall>2.7)?idle+1:0;
    if(drop&&peak<ground+.122&&++drop.samples>=12){
     let rms=0,largest=0;
     for(let i=0;i<pos.length;i++){
      const d=drop.probe[i]-pos[i];rms+=d*d;largest=Math.max(largest,Math.abs(d))
     }
     drop.still=(rms/N<.00000225&&largest<.006)?drop.still+1:0;
     drop.samples=0;drop.probe.set(pos)
    }
    if(idle>38||drop&&drop.still>=3){if(drop)drop.bed=field.planted();resting=true;break}
   }
   previous.set(ref);mapToMesh()
   if(resting){kernel=null;for(const e of cloth)e.map=null}
  }
  function restore(){
   retired=true;contacts?.dispose();
   for(const e of cloth){
    if(e.index){e.data.g.index.array.set(e.index);e.data.g.index.needsUpdate=true;e.index=null}
    for(const [a,b]of e.info.ranges)e.data.X.fill(0,a*4,b*4);
    e.data.attr.needsUpdate=true
   }
   kernel=null;for(const e of cloth)e.map=null;
   for(const t of ribbons)t.reset();
   drop=null;stackAmt=0;seamsOut.clear();age=spent=fall=pool=idle=0;resting=all=false;frame.set(firstFrame)
  }
  return {get pending(){return pending},pattern,seams,cloth,pos,rest,inv,bias,labels,ref,pinAt,ribbonExit,onFold,unlock,simulate,restore,seamsOut,get dropInfo(){return drop?{name:drop.name,gsm:drop.gsm,grams:drop.grams,areaCm2:drop.areaCm2}:null},get fallMaterial(){return drop},get released(){return all},get restOnFloor(){return resting},get age(){return age},get fallTime(){return fall}}
 }

 // Ordered rings in each piece are indexed in sewing order. Keep the same
 // original meshes, dyes and tip geometry, and transport the cross sections.
 function strip(A,start,end,cols,pitch=1){
  const rows=Math.round(Math.abs(end-start)/cols);
  if(rows*cols!==Math.abs(end-start))throw Error('布目が見つかりません');
  const rings=[],arcs=new Float32Array(rows),rest=[];
  for(let j=0;j<rows;j++){
   const at=start+cols*pitch*j;
   const p=center(A,at,cols);rest.push(p);
   if(j)arcs[j]=arcs[j-1]+p.distanceTo(rest[j-1]);
   rings.push({at,cols,here:p.clone(),s:arcs[j],p:p.clone(),offsets:null})
  }
  const length=arcs[rows-1];let width=0;
  for(let i=0;i<rows;++i){
   const r=rings[i],B=tangent(rest[Math.max(0,i-1)],rest[Math.min(rows-1,i+1)]);
   const C=p3().fromArray(A,3*(r.at+(cols===8?0:cols-1))).sub(p3().fromArray(A,3*(r.at+(cols===8?4:0))));
   if(i>1&&i<rows-2)width=Math.max(width,.5*C.length());
   unitPlane(C,B,pY);const H=p3().crossVectors(B,C).normalize();
   const offs=[];
   for(let j=0;j<cols;j++){
    const X=p3().fromArray(A,3*(r.at+j)).sub(rest[i]);
    offs.push([X.dot(C),X.dot(H),X.dot(B)])
   }
   r.offsets=offs
  }
  const sample=(s,out)=>{
   const value=clamp(s,0,length);let a=0,b=rows-1;
   while(a<b-1){let i=(a+b)>>1;if(arcs[i]<value)a=i;else b=i}
   return out.copy(rings[a].here).lerp(rings[b].here,(value-arcs[a])/Math.max(1e-8,arcs[b]-arcs[a]))
  }
  function readCenters(X){for(const r of rings)center(X,r.at,cols,r.here)}
  return{start,end,cols,rings,length,width,rest,sample,readCenters,fetch:readCenters}
 }
 function tail(t,m,side,axis,edge,target){
  const satin=t.kind==='satin',neck=!!t.neck,hip=t.action==='left'||t.action==='right';
  const {X,origin:A}=target,[a,b,c,...bits]=t.loop[side],cols=satin?11:8;
  const placed=satin||(look===4&&hip);
  const loop=strip(A,satin?b:a,satin?c:b,satin?13:cols);
  const end=strip(A,satin?a:b,satin?b:c,cols);
  const axisH=p3(axis.z,0,-axis.x);
  const sign=(side?-1:1)*(satin&&t.action!=='back'?-1:1);
  const tip=[];
  if(!satin){
   let i=c;
   for(let stop of bits){
    const P=center(A,i,stop-i);
    let closest=1e9,k=0;
    for(let j=0;j<end.rest.length;j++){
     let r=P.distanceToSquared(end.rest[j]);if(r<closest){closest=r;k=j}
    }
    const sample=tip.length===0?end.rings.length-1:k;
    const D=tangent(end.rest[Math.max(0,sample-1)],end.rest[Math.min(sample+1,end.rest.length-1)]);
    const pivot=end.rest[sample],A1=unitPlane(axisH.clone(),D,pY),A2=p3().crossVectors(D,A1);
    const offsets=[];
    for(let j=i;j<stop;j++){
     const v=p3().fromArray(A,j*3).sub(pivot);
     offsets.push([v.dot(A1),v.dot(A2),v.dot(D)])
    }
    tip.push({i,stop,sample,offsets,origin:P});i=stop
   }
  }
  // The actual nape is a continuous strap with a separate tied bow. Open it at
  // a ring behind the neck. Leave the first few rows at the shoulder under load.

  // The loop is sewn from thirteen samples across, while the ribbon ends
  // use eleven. The tied bow has painted creases which leave with the folds.
  const dye=target.color,base=target.originalDye;
  const sheen=satin&&base&&dye.itemSize===3&&!dye.normalized;
  const pigment=[0,0,0];
  if(sheen){
   for(let i=a;i<b;i++)for(let h=0;h<3;h++)pigment[h]+=base[i*3+h]/(b-a)
  }
  function colorAt(at,row,col,u,along,level,face){
   const heat=Math.cos(8.42*along+sign*.6);
   const gloss=Math.exp(-Math.pow((u+.31+.18*heat)*3.95,2))*.38+.090*Math.pow(Math.cos(5.1*u),2);
   const finish=Math.exp(-Math.pow((Math.abs(u)-.88)/.067,2))*.123;
   const yarn=.76+.09*Math.sin(u*32+along*11.3);
   const warp=.10*Math.pow(Math.cos(along*4.4+.52*sign),4);
   const lapLuster=t.action==='waist'&&edge.lap;
   const satinLight=lapLuster?.80+.54*Math.pow(Math.cos(5.28*along+1.15*sign),4)+.20*face:0;
   const a=(.946+.064*heat+.058*face+gloss*(.53+satinLight)+finish+warp)*lerp(1,yarn,step(.865,1.,Math.abs(u)));
   const i=3*at;
   for(let j=0;j<3;j++)dye.array[i+j]=lerp(base[i+j],Math.max(.00018,Math.min(.995,pigment[j]*a+(lapLuster?.026*satinLight+.003:.0038)*gloss+(lapLuster?finish*.025:0))),level)
  }

  const middle=neck?t.neck/8>>1:0;
  const support=neck&&!t.loadBearing?(side===0?strip(A,(middle+17)*8,(middle-1)*8,8,-1):strip(A,(middle-18)*8,middle*8,8)):null;
  const pre=support?.length||0,ll=loop.length,le=end.length,L=ll+le+pre;
  const width=Math.max(loop.width*.84,end.width*.91);
  const system=strand(L,width,sign,axis,edge,!!tip.length);
  const cells=[];
  if(support)for(let q of support.rings)cells.push({r:q,arc:q.s,region:0});
  for(let q of loop.rings)cells.push({r:q,arc:q.s+pre,region:1});
  for(let q of end.rings)cells.push({r:q,arc:q.s+pre+ll,region:2});
  const pBase=p3(),knot=p3(),drive=p3(),P=p3(),T=p3(),R=p3(),F=p3(),dn=p3(),d2=p3();
  let progress=0,amount=0,dangling=false;
  let alpha=0;
  const duration=satin?.492:neck?.548:.475;
  function guided(s,out){
   if(s<pre&&support)return support.sample(s,out);
   const r=s-pre,remain=ll*(1-progress);
   if(r<remain&&remain>1e-7){
    loop.sample(r*ll/remain,out);
    return out.sub(loop.rings[0].here).multiplyScalar(1-progress).add(knot)
   }
   const dist=r-remain;
   // Pull a free end. Every mm withdrawn from its bight pays out to the
   // other part of this same string, without adding an extra dangling tube.
   out.copy(knot).addScaledVector(drive,dist);
   out.addScaledVector(axis,.008*soft(dist/.036)*Math.cos(dist*17.));
   if(dangling){
    const n=clamp(dist/(le+ll*progress)),turn=Math.sin(n*Math.PI);
    out.addScaledVector(pY,-turn*(le+ll*progress)*.184);
    out.addScaledVector(axisH,sign*(le+ll*progress)*(.076*Math.sin(n*6.1)-.11*n*n))
   }
   if(progress<.28){
    end.sample(dist,P);
    out.lerp(P,1-soft(progress/.28))
   }
   edge.push(out,width*.64+.0018,step(.0,.019,dist)*step(.025,.44,progress));
   return out
  }
  function deliver(i,q,raw,k){
   const a=i*3;
   if(k>=1)write(X,i,q);
   else{
    const u=i*4;X[u]=lerp(raw[a],q.x,k);X[u+1]=lerp(raw[a+1],q.y,k);X[u+2]=lerp(raw[a+2],q.z,k);X[u+3]=1
   }
  }
  function paint(raw,elapsed,dt,ratio,grab,connection,lag=0,join=null){
   alpha=lag;dangling=!grab;
   let age=elapsed-alpha;
   progress=soft(age/duration);amount=step(0,.133,age);
   if(age<0){if(sheen){dye.array.set(base.subarray(3*a,3*c),3*a);dye.needsUpdate=true}X.fill(0,4*a,4*(bits.at(-1)??c));return;}
   loop.readCenters(raw);end.readCenters(raw);if(support)support.readCenters(raw);
   const root=loop.rings[0].here;
   let sep=step(.22,1,progress);
   knot.copy(root).addScaledVector(axisH,sign*(hip?.0094:satin?.00035:.004)*sep).addScaledVector(axis,(satin?.0019:.002)*sep);
   if(placed){
    const waist=center(raw,t.core[0],t.core[1]-t.core[0],P);
    knot.lerp(waist.addScaledVector(axisH,sign*width*(satin?.23:.28)).addScaledVector(axis,.0018),sep*(satin?.90:.975))
   }
   if(support){
    knot.lerp(support.rings[support.rings.length-1].here,.18);
    pBase.copy(support.rings[0].here)
   }else{
    edge.push(knot,satin?.0019:.0023,sep*(satin?.95:.86));
    pBase.copy(knot)
   }
   if(connection){
    for(const here of [knot,pBase])here.lerp(connection,step(.4,.92,progress))
   }
   if(grab)drive.copy(grab).sub(knot).normalize();
   else{
    const pull=satin?.36:neck?.23:.35;
    drive.copy(axisH).multiplyScalar(sign*pull).addScaledVector(axis,neck?.33:hip?.29:.29).addScaledVector(pY,-.67-.11*side).normalize()
   }
   if(age>=duration&&!system.active){
    system.load(guided);system.launch(sign)
   }
   const physics=system.active;
   if(physics)system.simulate(pBase,Math.min(dt,Math.max(0,age-duration)),ratio,join?.dir);
   for(const {r,arc} of cells){
    if(physics)system.evaluate(arc,r.p);
    else guided(arc,r.p)
   }
   // Parallel transport of width across each fold. Retain crimp, curved hems,
   // notch depths and the flatter, woven cross section already in the model.
   let i=0;R.copy(join?.wide||axisH);
   for(const {r,arc,region} of cells){
    let next=Math.min(i+1,cells.length-1),prev=Math.max(i-1,0);
    if(satin&&next<cells.length-1&&cells[next].arc===arc)next++;
    if(satin&&prev>0&&cells[prev].arc===arc)prev--;
    T.subVectors(cells[next].r.p,cells[prev].r.p);if(T.lengthSq()<1e-13)T.copy(drive);T.normalize();
    unitPlane(R,T,axis);F.crossVectors(T,R).normalize();
    const twist=sign*(satin?.39*Math.sin(arc/L*(4.82+.91*sign)+.44+.49*sign)+(.42+.36*sign)*arc/L+.17*Math.sin(9*arc/L+.28*sign):.23*Math.sin(arc*55+.15)+.27*arc/L)*progress;
    const ct=Math.cos(twist),st=Math.sin(twist);
    const q=region===1&&progress<1&&arc-pre<ll*(1-progress);
    const micro=q?1-.68*step(.55,1,progress):1;
    let max=0;
    for(const [u]of r.offsets)max=Math.max(max,Math.abs(u));
    const gather=step(0,.018,arc);
    const widen=max>1e-5?lerp(1,clamp(width/max,.66,2.22),gather*.94*progress):1;
    const lift=region===0?step(.001,.013,arc):1;
    const open=satin?(q?.13*progress:step(.052,.31,progress)):0;
    for(let j=0;j<r.cols;j++){
     let [u,v,d]=r.offsets[j];u*=micro*widen;v*=micro;
     if(satin){
      const cross=j*2/(r.cols-1)-1,along=arc/L;
      const rib=width*lerp(.32,.875,step(.0,.020,arc))*(1+.045*Math.cos(6.8*along-.6+side));
      u=lerp(u,rib*cross,open);
      v=lerp(v,rib*(.042*Math.cos(4.4*cross)-.025*cross*cross+.021*Math.sin(6.1*cross+.85*along)),open);
      const tip=step(.84,1,along)*rib*.53*(Math.abs(cross)-.46);
      d=lerp(d,tip,Math.max(open,region===2?step(.04,.18,progress):0));
      if(sheen)colorAt(r.at+j,i,j,cross,along,open,F.dot(axis))
     }
     point.copy(r.p).addScaledVector(R,u*ct-v*st).addScaledVector(F,v*ct+u*st).addScaledVector(T,d*(satin&&i<cells.length-3?.18:1));
     if(!q&&progress>.01)edge.push(point,.00165,(placed?step(.01,.12,progress):progress)*lift*step(.002,.011,arc));
     deliver(r.at+j,point,raw,amount*lift)
    }
    i++
   }
   if(sheen)dye.needsUpdate=true;
   for(const a of tip){
    const k=a.sample,r=end.rings[k],before=end.rings[Math.max(k-1,0)].p,after=end.rings[Math.min(k+1,end.rings.length-1)].p;
    tangent(before,after,dn);
    unitPlane(d2.copy(axisH),dn,axis);F.crossVectors(dn,d2);
    P.copy(r.p);
    edge.push(P,.0058,progress);
    for(let j=a.i;j<a.stop;j++){
     const [u,v,d]=a.offsets[j-a.i];
     point.copy(P).addScaledVector(d2,u).addScaledVector(F,v).addScaledVector(dn,d);
     deliver(j,point,raw,amount)
    }
   }
  }
  // Both edges travel on the same frame even where the elastic crosses
  // the lap. Let the remaining bight keep its sewn-in crease as it opens.
  let lines;
  function finishLap(surface,grip){
   if(!satin||progress<.065||!surface.lap)return;
   const last=cells.length-1,limit=ll*(1-progress);
   lines??=cells.map(({r,arc})=>({r,arc,p:p3()}));
   const face=surface.direction(p3()),guide=p3(),next=p3();
   const nrm=face.clone(),plane=p3(),spin=p3(),rise=p3();
   const k0=step(.065,.28,progress);
   const clampEnd=grip&&surface.facing(p3().subVectors(V.camera.position,knot).normalize())>.968;
   for(let i=0;i<=last;i++){
    const {r,p,arc}=lines[i];
    p.set(0,0,0);
    for(let j=4*r.at,e=j+4*r.cols;j<e;j+=4){p.x+=X[j];p.y+=X[j+1];p.z+=X[j+2]}
    p.multiplyScalar(1/r.cols);
    // A hand drag close to a grazing ray can fan the two sides of
    // the bight apart before it pays out. Limit the transverse strain
    // around its own centre, then translate the whole row to contact.
    const j0=4*r.at,j1=4*(r.at+r.cols-1);
    const wide=Math.hypot(X[j0]-X[j1],X[j0+1]-X[j1+1],X[j0+2]-X[j1+2]);
    const cap=width*2.14;
    if(wide>cap&&(!clampEnd||i<last)){
     const scale=cap/wide;
     let dy=0;
     for(let j=j0;j<=j1;j+=4){
      point.set(X[j],X[j+1],X[j+2]).lerp(p,1-scale);
      X[j]=point.x;X[j+1]=point.y;X[j+2]=point.z;
      dy=Math.max(dy,surface.push(point,.00169))
     }
     if(dy>0){
      for(let j=j0;j<=j1;j+=4){X[j+1]+=dy*face.y;X[j+2]+=dy*face.z}
      p.addScaledVector(face,dy)
     }
    }
    const s=arc/L;
    // Ease one hem up as the tension comes off.
    const turn=step(.76,.994,progress)*step(.155,.55,s);
    // Let the ends slip towards the centre under gravity as the
    // gap narrows below the knot. Keep them clear of each other.
    const drift=p.x-knot.x;
    const span=sign*(.0039+.0007*Math.sin(3.2*s+.24*sign));
    p.x+=turn*.88*(span-drift);
    p.addScaledVector(axisH,turn*Math.sin(s*6.8-.9)*width*.155);
    p.addScaledVector(face,turn*(sign===1?.0017:.0005)*step(.76,1,s))
   }
   // Limit local stretch too. A single row can be overstretched even
   // with the correct length over the entire strip.
   let start=0;
   while(start<last&&lines[start].arc<limit)start++;
   const pin=clampEnd&&lines[last].p.distanceTo(lines[start].p)<(L-limit)*1.07;
   for(let pass=0;pass<8;pass++){
    for(let skip=8;skip;skip>>=1){
     for(let j=0;j<=last-start-skip;j++){
      const i=pass&1?last-j-skip:start+j,k=i+skip,a=lines[i],b=lines[k];
      const len=next.subVectors(b.p,a.p).length();
      const max=1.059*(b.arc-a.arc)+.000055;
      if(len<=max)continue;
      const invA=i===start?0:1,invB=k===last&&pin?0:1;
      if(invA+invB===0)continue;
      const d=.91*(1-max/len)/(invA+invB);
      a.p.addScaledVector(next,invA*d);b.p.addScaledVector(next,-invB*d)
     }
    }
    for(let i=start+1;i<last;i++){
     const a=lines[i-1],b=lines[i],c=lines[i+1];
     const t=(b.arc-a.arc)/Math.max(.000001,c.arc-a.arc);
     b.p.lerp(next.copy(a.p).lerp(c.p,t),.29);
     surface.push(b.p,.00252)
    }
   }
   R.copy(axisH);
   for(let i=start;i<=last;i++){
    const {p,r,arc}=lines[i],s=arc/L;
    const k=k0*step(0,.011,arc-limit)*(clampEnd?step(0,.016,L-arc):1);
    const a=lines[Math.max(start,i-4)],b=lines[Math.min(last,i+4)];
    T.subVectors(b.p,a.p);
    if(T.lengthSq()<1e-11||k<1e-6)continue;
    T.normalize();
    // Transport the width, gradually aligning it with the fabric
    // underneath. Keep twists out of the sharp turn at the tack.
    surface.normalAt(p,plane);
    nrm.lerp(plane,.33).normalize();
    guide.crossVectors(nrm,T);
    if(guide.lengthSq()<.02)guide.copy(R);
    if(guide.dot(R)<0)guide.negate();
    unitPlane(R,T,axisH);
    R.lerp(guide.normalize(),.43).normalize();
    F.crossVectors(T,R).normalize();
    const twist=sign*(.166*Math.sin(6.35*s+.9*sign)+.098*s+.138*step(.60,.99,s)*sign);
    spin.copy(R).multiplyScalar(Math.cos(twist)).addScaledVector(F,Math.sin(twist));
    rise.crossVectors(T,spin);
    const rib=width*lerp(.32,.88,step(0,.020,arc))*(1+.029*Math.cos(6.8*s-.6+side));
    const pt=(j)=>{
     const u=j*2/(r.cols-1)-1;
     const fold=.048*Math.cos(4.3*u)-.021*u*u+.020*Math.sin(6.1*u+.8*s);
     const tip=step(.885,1,s)*rib*.32*(Math.abs(u)-.5);
     point.copy(p).addScaledVector(spin,rib*u).addScaledVector(rise,rib*fold).addScaledVector(T,tip);
     return u
    };
    let lift=0;
    for(let j=0;j<r.cols;j++){
     pt(j);lift=Math.max(lift,surface.push(point,.00191))
    }
    for(let j=0;j<r.cols;j++){
     const u=pt(j),h=(r.at+j)*4;
     point.addScaledVector(face,lift);
     point.x=lerp(X[h],point.x,k);point.y=lerp(X[h+1],point.y,k);point.z=lerp(X[h+2],point.z,k);
     surface.push(point,.00152);write(X,r.at+j,point);
     if(sheen&&k>.01)colorAt(r.at+j,i,j,u,s,1,rise.dot(axis))
    }
   }
  }
  return {paint,finishLap,system,loop,end,sign,duration,tip,support,pBase,knot,cells,width,get amount(){return amount},get pull(){return progress}}
 }

 function mechanism(t,m,part){
  const data=surface(m),{X}=data;
  const axis=t.action==='left'?p3(.934,0,.358):t.action==='right'?p3(-.934,0,.358):p3(0,0,t.neck||t.action==='back'||t.action==='tape'?-1:1);
  let loose=false;
  const proxy=barrier(axis,t);
  const edge={get fall(){return part?.fallMaterial},get lap(){return proxy.lap},push(p,r,k){
   if(part?.seamsOut.has(t.action)){
    if(k>.002){part.onFold(p,r,k);field.push(p,r,k,!!part.fallMaterial)}
   }else proxy.push(p,r,k)
  }};
  const continuation=[0,1].map(()=>({dir:p3(),wide:p3()}));
  const A=t.loop[0][0],B=t.core[1];
  const ties=[0,1].map(s=>tail(t,m,s,axis,edge,data));
  const mid=t.neck&&!part?(t.neck/8>>1)*8:0;
  const start=mid?mid-18*8:A;
  const anchor=p3(),pivot=p3(),anchors=[p3(),p3()];
  let time=0,mode='pull',hand=0,grab=null,unwind=0;
  const duration=ties[0].duration,threshold=duration*.859;
  function pull(k,a,mouse){
   if(mode!=='pull')return;
   hand=k;time=threshold*clamp(a);
   grab=mouse?mouse.clone():null;
   if(a>=1){mode='loose';loose=true}
  }
  function cancel(){
   if(mode!=='pull')return;
   unwind=time;
   mode='return'
  }
  let quiet=false;
  function play(dt){
   // The solver for the fabric runs first. On the last frame let both
   // exits consume the FINAL attachment transform before going to sleep.
   // Holding the world-space output also holds width frames, knot and
   // bead meshes. A camera change must not restart the string solver.
   const landed=!!(mode==='loose'&&part?.fallMaterial&&part.restOnFloor);
   if(landed&&quiet)return true;
   quiet=false;
   const raw=live(m);
   if(mode==='loose')time+=Math.min(.10,dt);
   else if(mode==='return')time=Math.max(0,time-dt*1.53);
   center(raw,t.core[0],t.core[1]-t.core[0],anchor);
   if(mid&&time>duration&&!data.oldIndex)splitSeam(data,mid,t.neck,true);
   if(part&&mode==='loose'&&time>=duration&&!part.seamsOut.has(t.action)){
    part.unlock(t.action,t.action==='right'?hand:1-hand,grab)
   }
   const out=part?.seamsOut.has(t.action);
   // The screen-space grip remains blended during the first part of
   // release. Keep a local, posed hip constraint until this blend ends.
   const lateral=t.action==='left'||t.action==='right';
   const settling=out&&lateral&&time<=duration+.08;
   if(!out||settling)proxy.sampling(anchor);
   if(out)field.update();
   for(let k=0;k<2;k++){
    const end=t.action==='right'?k:1-k;
    const a=out?part.pinAt(t.action,end,anchors[k]):null;
    const slack=k===hand?0:Math.min(duration*.39,time*.73,Math.max(0,duration*.39-(time-threshold)*.68));
    const join=continuation[k];
    const attached=out&&part.ribbonExit(t.action,end,a,join.dir,join.wide);
    ties[k].paint(raw,time,dt,1,k===hand?grab:null,a,slack,attached?join:null)
   }
   if(grab&&V.camera&&time>0&&time<=duration+.08){
    // Pin the ferrule in screen space while preserving the depth of the
    // strap. Spread the residual over the final part of this free end.
    const branch=ties[hand],fix=branch.tip[0]||{i:branch.end.end-11,stop:branch.end.end};
    const u=p3();
    for(let i=fix.i;i<fix.stop;i++){u.x+=X[4*i];u.y+=X[4*i+1];u.z+=X[4*i+2]}
    u.multiplyScalar(1/(fix.stop-fix.i));
    const screen=grab.clone().project(V.camera),projected=u.clone().project(V.camera);
    screen.z=projected.z;
    // Once a pull is cancelled the screen target is no longer a constraint.
    // Let the residual decay with the paid-out length. Otherwise the tip
    // stays at the old world point while the hip advances through it.
    const held=mode==='return'?soft(time/Math.max(unwind,1e-7)):1-step(threshold,duration+.08,time);
    const delta=screen.unproject(V.camera).sub(u).multiplyScalar(held);
    const dist=branch.system.length;
    if(proxy.lap){
     // Protect the sewn length when the pointer is behind a bent leg.
     // A reachable grip on the facing surface keeps its projected position.
     const v=u.clone().add(delta),eye=p3().subVectors(V.camera.position,v).normalize();
     const facing=step(.897,.973,proxy.facing(eye));
     proxy.drape(v,.00165,1,eye);
     const t=branch.knot,run=v.clone().sub(t),bound=dist*(.974+.073*facing);
     if(run.length()>bound)v.copy(t).add(run.setLength(bound));
     if(loose||facing<1)delta.lerp(v.sub(u),loose?1:1-facing)
    }
    const skew=(a,b,q)=>{for(let h=a;h<b;h++){const i=h*4;X[i]+=delta.x*q;X[i+1]+=delta.y*q;X[i+2]+=delta.z*q}};
    for(const {r,arc}of branch.cells)skew(r.at,r.at+r.cols,proxy.lap?lerp(step(.18,1,arc/dist),arc/dist,step(.08,.42,time)):step(.18,1,arc/dist));
    for(const o of branch.tip){const s=branch.end.rings[o.sample].s;skew(o.i,o.stop,step(.18,1,1-(branch.end.length-s)/dist))}
   }
   // A projected hand correction can move the free end inside a fold.
   // Finish contact after drag in screen rays so the grip remains under the cursor.
   const hipPull=lateral&&(!out||settling);
   const hold=settling?1-step(duration+.075,duration+.08,time):1;
   if((proxy.covers||hipPull)&&time>.002){
    const camera=grab&&time<duration+.08?V.camera?.position:null;
    const surf=step(.002,.053,time),eye=p3();
    for(const tail of ties){
     if(!tail.amount)continue;
     const secured=hipPull?step(.002,.022,time)*hold:proxy.lap?step(.002,.045,time):tail.amount*surf;
     function seat(a,b,k,radius){
      if(k<=0)return;
      for(let j=a;j<b;j++){
       const i=j*4;if(!X[i+3])continue;
       point.set(X[i],X[i+1],X[i+2]);
       if(settling&&eye.copy(point).sub(anchor).dot(axis)<-.054)continue;
       if(camera)eye.subVectors(camera,point).normalize();
       let pushed=proxy.drape(point,radius,k,camera&&tail===ties[hand]?eye:null);
       if((hipPull||proxy.lap)&&k>.05)pushed+=proxy.push(point,.00142,Math.min(1,k*1.6));
       if(pushed)write(X,j,point)
      }
     }
     for(const {r,arc} of tail.cells)seat(r.at,r.at+r.cols,secured*(proxy.lap||hipPull&&!out?1:step(0,.007,arc)),.00235);
     for(const z of tail.tip)seat(z.i,z.stop,secured,.0032);
     if(proxy.lap)tail.finishLap(proxy,mode==='pull'&&tail===ties[hand]);
     // A long edge can cut the crest of a flexed hip even when both
     // endpoints have clearance. Test the interior and move each cross
     // section as a unit, with no extra motion of the gripped ferrule.
     if(hipPull&&!out&&secured>.02){
      const band=tail.loop.rings;
      for(let p=1;p<band.length;p++){
       const a=band[p-1],b=band[p];
       let gap=0;
       for(let j=0;j<a.cols;j++){
        const i=4*(a.at+j),k=4*(b.at+j);
        const dx=X[k]-X[i],dy=X[k+1]-X[i+1],dz=X[k+2]-X[i+2];
        if(dx*dx+dy*dy+dz*dz<.004*.004)continue;
        for(let c=.25;c<1;c+=.25){
         point.set(X[i]+c*dx,X[i+1]+c*dy,X[i+2]+c*dz);
         gap=Math.max(gap,proxy.push(point,.00112,1))
        }
       }
       if(gap>.00002){
        const raise=Math.min(.006,gap)*secured;
        for(const r of [a,b])for(let j=r.at;j<r.at+r.cols;j++){
         X[4*j]+=raise*axis.x;X[4*j+2]+=raise*axis.z
        }
       }
      }
     }
    }
   }
   const s=step(.18,duration+.031,time),sewn=t.kind==='satin'||look===4;
   pivot.copy(ties[0].knot).lerp(ties[1].knot,.5);
   if(time<.13)pivot.copy(anchor);
   // Once the knot has opened to zero area, store its collapsed vertices
   // at a real exit. The midpoint of two loose ties may be inside a foot.
   if(part?.fallMaterial&&!sewn&&s===1)pivot.copy(ties[0].knot);
   if(part?.fallMaterial&&out){
    for(const tail of ties){
     for(const {r}of tail.cells)field.setClearance(X,r.at,r.at+r.cols);
     for(const bead of tail.tip)field.setClearance(X,bead.i,bead.stop)
    }
   }
   for(let h=t.core[0];h<t.core[1];h++){
    point.fromArray(raw,h*3);
    if(sewn){
     // Keep the cut piece of satin holding both roots in the centre.
     point.sub(anchor).multiplyScalar(1-.34*s).addScaledVector(anchor,1-.74*s).addScaledVector(pivot,.74*s).addScaledVector(axis,s*.0019);
     edge.push(point,.0013,s*.93)
    }else point.lerp(pivot,s);
    write(X,h,point)
   }
   data.attr.needsUpdate=true;
   if(landed){
    for(const t of ties)t.system.rest();
    quiet=true
   }
   return !(mode==='return'&&time<=0)
  }
  function clear(){
   X.fill(0,4*A,4*B);
   if(t.kind==='satin'&&data.color&&data.originalDye){
    const stride=data.color.itemSize;
    data.color.array.set(data.originalDye.subarray(A*stride,B*stride),A*stride);data.color.needsUpdate=true
   }
   if(mid){X.fill(0,4*start,4*(mid+18*8));splitSeam(data,mid,t.neck,false)}
   data.attr.needsUpdate=true
  }
  return {play,clear,pull,cancel,t,m,ties,data,edge,anchor,axis,part,get quiet(){return quiet},get time(){return time},get loose(){return loose},get mode(){return mode}}
 }

 function clearPressure(){changeLoad();window.fabricMotion.reset()}
 function cleanupSkin(){
  const fade=key=>{
   const knot=moving.get(key);
   if(!knot?.loose)return 0;
   return step(.012,.360,knot.time-knot.ties[0].duration)
  };
  changeLoad(fade('neck'),fade('tape'),fade('right'),fade('left'));
 }

 // Start a pull on a visible tip. The guide and selected views make
 // small endpoints easier to find.

 const canvas=by('view'),scene=by('studio');
 const labels={left:'左腰',right:'右腰',neck:'首の後ろ',tape:'背中'};

 let dolly=null;
 // The viewer eases into full length for longer outfits. A detail or a
 // manual pull takes over immediately, even during that transition. The
 // native instant placement clears its pending motion; keep the current
 // transform and recompute clipping for the actual focus distance.
 function stopPreset(){
  const c=V.camera,o=V.orbit;
  const eye=c.position.clone(),center=o.target.clone(),damp=o.enableDamping;
  o.enableDamping=false;
  V.place(V.S.frame,...V.heading(),true);
  c.position.copy(eye);o.target.copy(center);o.update();o.enableDamping=damp;
  syncClip()
 }
 function syncClip(){
  const c=V.camera,d=c.position.distanceTo(V.orbit.target);
  c.near=Math.max(.03,d-1.6);c.far=d+3;c.updateProjectionMatrix();c.updateMatrixWorld(true)
 }
 function angleAtFloor(){
  const v=V.camera,o=V.orbit;
  let x=0,z=0,n=0;
  for(const g of busts.values())if(g.released){
   for(let i=0;i<g.pos.length;i+=3){x+=g.pos[i];z+=g.pos[i+2];n++}
  }
  if(!n)return;
  stopPreset();
  const f=Math.tan(v.fov*Math.PI/360),aspect=v.aspect;
  const eye=p3(.26,.79,z>0?.55:-.55).normalize();
  const u=p3().crossVectors(p3(0,1,0),eye).normalize(),w=p3().crossVectors(eye,u);
  const orig=p3(x/n,ground+.028,z/n*.82),q=p3();
  // Fit the visible panel edges, hanging tails and hardware. A particle
  // centroid alone leaves off-centre ends behind the left view controls.
  let l=1e5,r=-l,b=l,t=-l,d=0;
  const narrow=aspect<.85,sx=narrow?.72:.756,sy=narrow?.545:.678;
  function ranges(visit){
   function span(a,i,j){
    for(let k=i*4;k<j*4;k+=4)if(a[k+3]>.5){
     q.fromArray(a,k).sub(orig);visit(q.dot(u),q.dot(w),q.dot(eye))
    }
   }
   for(const g of busts.values())if(g.released)for(const c of g.cloth)
    for(const [i,j] of c.info.ranges)span(c.data.X,i,j);
   for(const h of moving.values())if(h.part?.released&&h.loose)
    span(h.data.X,h.t.loop[0][0],h.t.core[1])
  }
  ranges((a,y)=>{l=Math.min(a,l);r=Math.max(a,r);b=Math.min(b,y);t=Math.max(t,y)});
  const dx=l<r?(l+r)*.5:0,dy=b<t?(b+t)*.5:0;
  ranges((a,y,near)=>{d=Math.max(d,near+Math.max(Math.abs(a-dx)/(aspect*sx),Math.abs(y-dy)/sy)/f)});
  const base=Math.max(.285,.263/aspect)/f;
  d=Math.max(base,d+.026);
  o.target.copy(orig).addScaledVector(u,dx-d*f*aspect*(narrow?.026:.048))
                      .addScaledVector(w,dy-d*f*(narrow?.119:.035));
  v.position.copy(o.target).addScaledVector(eye,d);
  o.update();syncClip();V.draw()
 }
 function initiateCamera(a){
  if(!by('tieFollow').checked||!a.t.loose||!open||!focus)return;
  const part=a.t.part;
  if(!part&&a.h.action!=='neck')return;
  const final=part&&Object.keys(part.seams).every(k=>moving.get(k)?.loose);
  const upper=!!part?.pattern.top||a.h.action==='neck';
  const cam=V.camera,o=V.orbit;
  const axis=p3().subVectors(cam.position,o.target).normalize();
  const phi=Math.atan2(axis.x,axis.z);
  const turn=upper?Math.sign(phi||1)*1.008:!final?phi*.82:Math.abs(phi)>Math.PI*.70?phi-Math.sign(phi||1)*.47:phi*.78;
  const end=p3(Math.sin(turn),.22,Math.cos(turn)).normalize();
  dolly={start:o.target.clone(),old:cam.position.clone(),age:0,top:upper,partial:!final,mid:Math.max(.25,centerTie(a.h).y-(upper?(a.h.action==='neck'?.175:.03):.166)),eye:end,angle:phi,turn,dist:o.target.distanceTo(cam.position)};
  if(final)by('tieLow').hidden=false
 }
 function reframe(dt){
  if(!dolly)return;
  const o=V.orbit,c=V.camera,f=dolly,t=(f.age+=dt);
  const s=soft(t/(f.top?.665:.86)),b=f.top&&!f.partial?step(.48,1.205,t):soft(t/(f.partial?.58:.54));
  const y=f.partial?f.mid:f.top?.646:.471;
  const near=f.partial?(f.top?.67:.735):f.top?1.77:1.38;
  const zoom=Math.max(f.dist,near*.55/(Math.tan(c.fov*Math.PI/360)*Math.min(1,c.aspect*1.57)));
  const mid=f.top?Math.max(f.dist,.326/Math.tan(c.fov*Math.PI/360)/Math.min(1,c.aspect*1.54)):f.dist;
  const d=lerp(lerp(f.dist,mid,s),zoom,b);
  const a=lerp(f.angle,f.turn,s);
  const aim=p3(Math.sin(a),lerp((f.old.y-f.start.y)/Math.max(.01,f.dist),.207,b),Math.cos(a)).normalize();
  o.target.copy(f.start);
  if(f.top)o.target.lerp(p3(0,1.241,.09),soft(t/.495));
  o.target.lerp(p3(f.partial?f.start.x*.55:0,y,f.top?.074:f.partial?f.start.z*.27:.055),b);
  c.position.copy(o.target).addScaledVector(aim,d);o.update();c.updateMatrixWorld(true);
  if(t>=(f.top&&!f.partial?1.22:.86))dolly=null
 }

 const board=document.createElement('section');board.id='tieDesk';board.hidden=true;
 board.setAttribute('aria-label','結び目の操作');
 board.innerHTML='<div class="tkRow"><span id="tieTitle">結び目 <b></b></span><div class="tkRow"><button type="button" id="tieOverview">全身</button><button type="button" id="tieLow" hidden>足元</button><button type="button" id="tieBack">元に戻す</button></div></div><div id="tieTabs" role="group" aria-label="紐先に視点を合わせる"></div><span id="tieCopy" role="status" aria-live="polite"></span><label id="tieTrack"><input id="tieFollow" type="checkbox" autocomplete="off">ほどけたら視点を引く</label><div id="tieBar" hidden><i></i></div>';
 by('wardrobe').querySelector('.summary').append(board);
 const layer=document.createElement('div');layer.id='tieMap';layer.hidden=true;layer.setAttribute('aria-hidden','true');
 layer.innerHTML='<svg hidden><line/></svg><span class="tieGuide" hidden></span>';
 scene.appendChild(layer);
 const dots=[],badge=layer.querySelector('span'),rubber=layer.querySelector('svg'),line=rubber.firstChild;
 const desk=by('tieTabs'),meter=by('tieBar'),copy=by('tieCopy'),retie=by('tieBack');
 let topic=null,focus=null,open=false,sub=null,flight=0,hint='',bare=false;
 const busts=new Map(),matId=new WeakMap();
 const tint=(b,s)=>b.setAttribute('aria-pressed',String(s));
 const busy=()=>!!(moving.size||cap);
 const front=t=>t.action==='left'?1:t.action==='right'?-1:0;
 const after=t=>['back','tape','neck'].includes(t.action);
 const wings=new Set(['left','right','waist']);
 const tied=t=>!moving.has(t.action);
 function aim(t,s=0){
  const m=t.mesh,arr=live(m),b=t.loop[s];
  if(t.kind==='satin')return center(arr,b[1]-11,11);
  return center(arr,b[2],b[3]-b[2])
 }
 function centerTie(t){return center(live(t.mesh),t.core[0],t.core[1]-t.core[0])}
 function normal(t){
  const side=front(t);return side?p3(.934*side,0,.358):p3(0,0,after(t)?-1:1)
 }
 function choose(){
  const l=Array.from(work.values());
  return (l.find(t=>t.action==='neck'&&tied(t))||l.find(t=>t.action==='tape'&&tied(t))||l.find(t=>front(t)&&!activeState(t)&&tied(t))||l.find(t=>!activeState(t)&&tied(t))||l[0])?.action||null
 }
 function showAt(t){
  if(!t||bare)return;
  if(V.orbit.autoRotate)by('spinBtn').click();
  // Keep enough room below the knot to drag even on a phone.
  const a=centerTie(t),view=normal(t),height=t.action==='neck'?.375:t.action==='tape'?.441:t.action==='back'?.42:.36;
  if(front(t)){view.x*=.78;view.z+=.29;view.normalize()}
  if((t.action==='neck'||t.action==='tape')&&by('tieFollow').checked){view.x=.27;view.normalize()}
  view.y=t.action==='neck'?.037:front(t)?.089:-.055;view.normalize();
  if(t.action==='waist'){
   const a=lapAngle()*1.085-.055;
   view.set(0,Math.sin(a),Math.cos(a))
  }
  const v=V.camera,o=V.orbit,s=by('salon');
  s.classList.remove('feet');V.reshape();stopPreset();
  const aspect=Math.max(.2,v.aspect),d=clamp((height/(Math.min(1,aspect*1.58)))/Math.tan((v.fov||30)*Math.PI/360)*.5,o.minDistance+.002,o.maxDistance-.001);
  if(front(t))a.x*=.755;
  a.y-=t.action==='chest'?.025:.035;
  const damp=o.enableDamping;o.enableDamping=false;
  o.update();o.target.copy(a);v.position.copy(a).addScaledVector(view,d);o.update();
  o.enableDamping=damp;syncClip();V.draw();
  for(const b of scene.querySelectorAll('[data-frame]'))tint(b,false)
 }
 function describe(){
  const t=work.get(topic),off=Array.from(moving.values()).filter(m=>m.loose);
  desk.hidden=!work.size||bare;
  by("tieTrack").hidden=bare||!(cage.patterns[look]||work.has('neck'));by("tieLow").hidden=!off.some(o=>o.part&&Object.keys(o.part.seams).every(k=>moving.get(k)?.loose));
  retie.disabled=!busy();
  for(const b of desk.children){
   const id=b.dataset.tie;
   const part=moving.get(topic)?.part;
   const follow=!!part&&moving.get(topic).loose&&id!==topic&&!!part.seams[id]&&!moving.get(id)?.loose;
   b.dataset.follow=String(follow);
   tint(b,id===topic);b.dataset.done=String(!!moving.get(id)?.loose);
  }
  window.siRoomUI?.describe(topic,hint,!!cap)
 }
 function selectTopic(k,go=true){stopPreview();
  dolly=null;topic=k;hint='';focus=go?k:null;
  if(go&&work.has(k))showAt(work.get(k));describe();project()
 }
 function refreshBoard(){
  desk.replaceChildren();
  const list=Array.from(work.keys());
  for(const id of list){
   const b=document.createElement('button');b.type='button';b.dataset.tie=id;b.textContent=labels[id];
   b.onclick=()=>{if(cap)dropGrab(true);selectTopic(id)};desk.appendChild(b)
  }
  topic=choose();hint='';focus=null;describe();
  if(open&&!bare&&topic){focus=topic;showAt(work.get(topic))}
 }
 function visible(h){
  if(!h||bare||!tied(h)||activeState(h)||!V.S.wear[h.node]||!h.mesh.visible)return false;
  const a=centerTie(h);
  const v=p3().subVectors(V.camera.position,a).normalize();
  const face=v.dot(normal(h));return face>(front(h)?.06:.1)
 }
 function rects(h,rc){
  const out=[];
  for(let s=0;s<2;s++){
   const P=window.fabricMotion.project(aim(h,s).clone()),p=P.clone().project(V.camera),x=(p.x+1)*rc.width*.5+rc.left,y=(1-p.y)*rc.height*.5+rc.top;
   if(p.z<-1||p.z>1||x<rc.left-4||x>rc.right+4||y<rc.top-4||y>rc.bottom+4)continue;
   out.push({h,s,x,y,P})
  }
  return out
 }
 function targets(restrict=true){
  const rr=canvas.getBoundingClientRect(),result=[];
  V.camera.updateMatrixWorld(true);
  for(const t of work.values()){
   if(restrict&&topic&&topic!==t.action)continue;
   if(visible(t))result.push(...rects(t,rr))
  }
  return result
 }
 function mark(i,x,y,active=false,pair=0){
  let b=dots[i];
  if(!b){b=dots[i]=document.createElement('span');b.className='tieDot';layer.appendChild(b)}
  b.hidden=false;b.classList.toggle('active',active);
  b.classList.toggle('paired',!!pair);b.classList.toggle('firstTip',pair===1);
  b.style.transform='translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,0)'
 }
 function project(){
  layer.hidden=bare||(!open&&!cap);
  if(layer.hidden)return;
  const rr=scene.getBoundingClientRect();
  let count=0;
  if(cap){
   const clip=cap.t.data.X,cols=cap.h.loop[cap.s],at=cap.h.kind==='satin'?cols[1]-11:cols[2],end=cap.h.kind==='satin'?cols[1]:cols[3];
   let x=cap.x-rr.left,y=cap.y-rr.top;
   if(clip[at*4+3]){
    let w=p3();
    for(let i=at;i<end;i++){w.x+=clip[4*i];w.y+=clip[4*i+1];w.z+=clip[4*i+2]}
    window.fabricMotion.project(w.multiplyScalar(1/(end-at))).project(V.camera);
    x=(w.x+1)*cap.rr.width*.5+cap.rr.left-rr.left;
    y=(1-w.y)*cap.rr.height*.5+cap.rr.top-rr.top
   }
   mark(count++,x,y,true);window.siRoomUI?.dragMark(x,y);
   if(cap.example){
    cap.dotX=x+rr.left;cap.dotY=y+rr.top;
    for(const tip of grippable())if(tip.h!==cap.h||tip.s!==cap.s)mark(count++,tip.x-rr.left,tip.y-rr.top)
   }
   rubber.removeAttribute('hidden');badge.hidden=false;
   for(const[a,b]of [['x1',cap.sx-rr.left],['y1',cap.sy-rr.top],['x2',x],['y2',y]])line.setAttribute(a,b);
   badge.style.transform='translate3d('+clamp(x<rr.width-144?x+33:x-104,2,rr.width-76)+'px,'+clamp(y-14,8,rr.height-42)+'px,0)';
   badge.textContent=Math.round(100*cap.q)+' %';
   meter.hidden=false;meter.firstChild.style.transform='scaleX('+cap.q+')'
  }else{
   rubber.setAttribute('hidden','');badge.hidden=true;meter.hidden=true;
   const visibleEnds=grippable();
   for(let j=0;j<visibleEnds.length;j++){
    const p=visibleEnds[j],other=visibleEnds[j+1];
    const pair=other&&p.h===other.h&&Math.hypot(p.x-other.x,p.y-other.y)<27;
    mark(count++,p.x-rr.left,p.y-rr.top,false,pair?1:0);
    if(pair){
     const style=dots[count-1].style,dx=other.x-p.x,dy=other.y-p.y;
     style.setProperty('--reach',Math.hypot(dx,dy).toFixed(2)+'px');
     style.setProperty('--turn',Math.atan2(dy,dx).toFixed(4)+'rad');
     mark(count++,other.x-rr.left,other.y-rr.top,false,2);j++
    }
   }
   const guide=window.siRoomUI;
   if(guide?.waiting)guide.checkLanding();
   if(guide?.previewing)guide.spot(visibleEnds,rr);
   if(guide?.guiding){
    const tips=visibleEnds.filter(p=>p.h.action===topic);
    const tip=tips[0],box=canvas.getBoundingClientRect();
    const c=tip&&window.fabricMotion.project(centerTie(tip.h).clone()).project(V.camera);
    guide.aim(tips,c,rr,box)
   }
  }
  for(let i=count;i<dots.length;i++)dots[i].hidden=true
 }
 function grippable(){
  const tips=targets(false);
  // Keep the current pair first for the selection controls. A directly
  // pointed-at tip on any other knot still wins by screen distance.
  if(tips.length>2&&topic)tips.sort((a,b)=>(b.h.action===topic)-(a.h.action===topic));
  if(cap?.example){
   for(const p of rects(cap.h,canvas.getBoundingClientRect())){
    if(p.s===cap.s){p.x=cap.dotX??cap.x;p.y=cap.dotY??cap.y}
    tips.push(p)
   }
  }
  return tips
 }
 function lookup(e){
  const touch=e.pointerType==='touch';
  let best=null,d=open?(touch?44:34):(touch?19:9);
  // Display and hit-test the same set of visible tips in all camera modes.
  for(const p of grippable()){
   const dist=Math.hypot(e.clientX-p.x,e.clientY-p.y);
   if(dist<d||(!best&&dist===d)){best=p;d=dist}
  }
  return best
 }
 function reveal(on,zoom=false){
  open=on;board.hidden=!on;
  if(on){if(!topic)topic=choose();selectTopic(topic,zoom)}
  else{focus=null;dolly=null;project()}
 }
 function attach(t){
  const g=t.garment;
  let part=null;
  if(g){
   part=busts.get(g.key);
   if(!part){part=fabric(g);busts.set(g.key,part)}
  }
  const machine=mechanism(t,t.mesh,part);
  moving.set(t.action,machine);return machine
 }
 function silence(e){e.preventDefault();e.stopImmediatePropagation()}
 // Guided camera previews use the same knot positions as manual selection.
 // Hold a wide shot while turning between sides so the lens stays outside.
 let flightToKnot=null;
 function stopPreview(){flightToKnot=null}
 function arriveAtKnot(key){
  if(cap||!open||bare||!work.has(key)||!tied(work.get(key)))return;
  topic=focus=key;hint='';
  window.siRoomUI?.arrive(key);
  describe();project()
 }
 function previewKnot(key){
  const landing=key===null,h=work.get(key);
  if(bare||cap||!open||(!landing&&(!h||!tied(h))))return;
  const o=V.orbit,c=V.camera;
  dolly=null;
  const start=o.target.clone(),from=c.position.clone();
  const axis=from.clone().sub(start),eye=Math.atan2(axis.x,axis.z);
  if(landing){
   // The last knot has no successor. Follow the fall to a wide view
   // of both feet. The Feet button still frames the actual resting fabric.
   if(o.autoRotate)by('spinBtn').click();
   stopPreset();
   const d=.48/(Math.tan(c.fov*Math.PI/360)*Math.min(1,Math.max(.4,c.aspect)));
   o.target.set(0,ground+.12,.018);
   c.position.copy(o.target).addScaledVector(p3(.25,.50,.83).normalize(),d);
   o.update();syncClip()
  }else showAt(h);
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){
   stopPreview();if(!landing)arriveAtKnot(key);
   project();V.draw();return
  }
  const end=o.target.clone(),to=c.position.clone().sub(end);
  const turn=Math.atan2(to.x,to.z)-eye;
  // For a half-turn, pass the right hip first so it remains grippable.
  const arc=Math.abs(Math.abs(turn)-Math.PI)<1.e-6?-Math.PI:Math.atan2(Math.sin(turn),Math.cos(turn));
  const length=Math.abs(arc);
  flightToKnot={key,age:0,start,end,axis,to,eye,arc,duration:landing?1.04:.53+.26*length};
  const damp=o.enableDamping;o.enableDamping=false;
  o.target.copy(start);c.position.copy(from);o.update();o.enableDamping=damp;
  syncClip();project();V.draw()
 }
 function advancePreview(dt){
  const m=flightToKnot;
  if(!m||window.siRoomUI?.paused)return;
  const o=V.orbit,c=V.camera;
  const t=clamp((m.age+=dt)/m.duration),p=soft(t);
  const a=m.eye+m.arc*p;
  const radius=lerp(Math.hypot(m.axis.x,m.axis.z),Math.hypot(m.to.x,m.to.z),p);
  const d=radius+.26*Math.sin(p*Math.PI)*Math.min(1,Math.abs(m.arc));
  const offset=p3(d*Math.sin(a),lerp(m.axis.y,m.to.y,p),d*Math.cos(a));
  o.target.copy(m.start).lerp(m.end,p);c.position.copy(o.target).add(offset);
  o.update();syncClip();
  if(t===1){stopPreview();if(m.key!==null)arriveAtKnot(m.key)}
 }
 V.orbit.addEventListener('start',stopPreview);
 function resizeGrip(){
  V.reshape();syncClip();
  if(cap?.example){
   const a=cap,r=canvas.getBoundingClientRect();
   const projected=a.P.clone().project(V.camera);
   const origin=window.fabricMotion.project(a.k.clone()).project(V.camera);
   a.rr=r;a.span=clamp(r.height*.114,49,117);
   a.px=(projected.x+1)*r.width*.5+r.left;a.py=(1-projected.y)*r.height*.5+r.top;
   a.cx=(origin.x+1)*r.width*.5+r.left;a.cy=(1-origin.y)*r.height*.5+r.top
  }
  project();V.draw()
 }
 // Both the guided example and the real pointer use the same grip,
 // outward travel, strand solver and release threshold.
 function beginPull(hit,e){
  stopPreview();stopPreset();dolly=null;
  const {h,s,x,y,P}=hit;
  const k=centerTie(h),rr=canvas.getBoundingClientRect();
  const kp=window.fabricMotion.project(k.clone()).project(V.camera);
  const cx=(kp.x+1)*rr.width*.5+rr.left,cy=(1-kp.y)*rr.height*.5+rr.top;
  const t=attach(h);
  cap={id:e?.pointerId,example:!e,elapsed:0,enabled:V.orbit.enabled,spinning:V.orbit.autoRotate,
       sx:e?.clientX??x,sy:e?.clientY??y,x,y,cx,cy,P,k,h,s,t,q:0,rr,px:x,py:y,span:clamp(rr.height*.114,49,117)};
  V.orbit.enabled=false;V.orbit.autoRotate=false;
  if(e){canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing'}
  topic=focus=h.action;hint='pulling';
  if(!open)reveal(true);describe();project()
 }
 function runExample(key,side){
  if(cap||bare||!open||topic!==key)return;
  const tip=targets(true).find(p=>p.s===side);
  if(tip)beginPull(tip,null)
 }
 function advanceExample(dt){
  advancePreview(dt);
  if(!cap?.example||window.siRoomUI?.paused)return;
  const a=cap;
  a.elapsed+=dt;
  const fraction=soft((a.elapsed-.18)/1.22);
  const angle=Math.atan2(a.py-a.cy,a.px-a.cx);
  const extent=(a.span+3)*fraction;
  pullTo(extent*Math.cos(angle),extent*Math.sin(angle))
 }
 function stopExample(){
  if(!cap?.example)return;
  const a=cap;cap=null;
  V.orbit.enabled=a.enabled;V.orbit.autoRotate=a.spinning;
  a.t.clear();moving.delete(a.h.action);
  hint='';describe();project()
 }
 function catchTip(e){
  if((cap&&!cap.example)||bare||e.button!==0||!e.isPrimary)return;
  seen.clear();
  const hit=lookup(e);if(!hit)return;
  silence(e);
  if(cap?.example&&cap.h===hit.h&&cap.s===hit.s){
   // Hand over the moving tip at its current extension without restarting.
   cap.example=false;cap.id=e.pointerId;
   cap.sx=e.clientX-(cap.x-cap.px);cap.sy=e.clientY-(cap.y-cap.py);
   canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing';
   describe();project();return
  }
  stopExample();
  beginPull(hit,e)
 }
 function dropGrab(abort=false){
  if(!cap)return;
  if(abort&&cap.example){stopExample();return}
  const a=cap;cap=null;
  V.orbit.enabled=a.enabled;V.orbit.autoRotate=a.spinning;
  if(!a.example&&canvas.hasPointerCapture(a.id))canvas.releasePointerCapture(a.id);
  canvas.style.cursor='';
  if(!a.t.loose){a.t.cancel();hint=abort?'cancel':'short'}
  else{hint='';flight++;initiateCamera(a)}
  describe();project()
 }
 function drag(e){
  if(!cap||cap.id!==e.pointerId){
   if((!cap||cap.example)&&open&&e.target===canvas&&!e.buttons&&e.pointerType==='mouse')canvas.style.cursor=lookup(e)?'grab':'';
   return
  }
  silence(e);pullTo(e.clientX-cap.sx,e.clientY-cap.sy)
 }
 function pullTo(dx,dy){
  const a=cap,r=a.rr;
  a.x=a.px+dx;a.y=a.py+dy;
  const paid=Math.hypot(a.x-a.cx,a.y-a.cy)-Math.hypot(a.px-a.cx,a.py-a.cy);
  a.q=clamp((Math.min(paid,Math.hypot(dx,dy))-2)/a.span);
  const z=a.P.clone().project(V.camera).z;
  const point=p3(2*(a.x-r.left)/r.width-1,1-2*(a.y-r.top)/r.height,z).unproject(V.camera);
  const lift=point.clone().addScaledVector(normal(a.h),.020*a.q).project(V.camera).z;
  point.project(V.camera);point.z=lift;point.unproject(V.camera);
  a.t.pull(a.s,a.q,window.fabricMotion.unproject(point));
  if(a.q>0&&a.q<1)a.t.play(0);
  if(a.t.loose){dropGrab();return}
  project()
 }

 function up(e){
  if(!cap||cap.id!==e.pointerId)return;
  if(e.type==='pointerup')drag(e);else silence(e);
  if(cap)dropGrab(e.type!=='pointerup')
 }
 function undo(how='all'){stopPreview();
  dolly=null;const match=k=>how==='all'||wings.has(k);
  if(cap&&match(cap.h.action))dropGrab(true);
  for(const [k,q]of moving)if(match(k)){q.clear();moving.delete(k)}
  for(const [k,q]of busts)if(how==='all'||!q.pattern.top){q.restore();busts.delete(k)}
  hint='';seen.clear();clearPressure();if(how!=='all')cleanupSkin()
 }
 function selectLook(n){
  undo();
  look=n;work.clear();
  for(const info of table[n]||[]){
   const garment=cage.patterns[n]?.find(o=>o.seams[info.action]);
   const t={...info,loadBearing:!!garment,garment,mesh:findMesh(info.node,info.material,info.verts)};
   work.set(t.action,t)
  }
  bare=!n;
  refreshBoard()
 }
 function check(){

  const n=2;
  if(n!==look)selectLook(n);
 }
 function pendingPanel(){
  for(const panel of busts.values())if(panel.pending)return panel.pending
 }
 function tick(dt){
  life+=dt;epoch++;seen.clear();check();
  if(!look||!busy()&&!open){window.fabricMotion.advance(dt,moving);if(!layer.hidden)project();return}
  let value=Number.isFinite(dt)?clamp(dt,0,.1):0;
  advanceExample(value);if(dolly)reframe(dolly.raw??value);
  cleanupSkin();
  for(const c of busts.values())c.simulate(value);
  for(const [id,q]of moving)if(!q.play(value)){
   q.clear();moving.delete(id);if(!cap)hint='';describe()
  }
  window.fabricMotion.advance(value,moving);if(open||cap)project()
 }
 floorLevel();
 const priorStep=dt=>dt;
 window.stepMotion=dt=>{
  const f=dolly;
  if(!f)return priorStep(dt);
  // Give the observer enough time to round the shoulder. Keep the clock for
  // the body, garment, ornaments and supports identical during tracking.
  const scale=f.top?lerp(.269,1,step(.39,.826,f.age)):lerp(.66,1,step(.32,.69,f.age));
  const d=priorStep(dt*scale);f.raw=d/scale;return d
 };
 window.fitTick=function(time,dt){
  const delta=Number.isFinite(dt)?clamp(dt,0,.10):1/60;
  tick(delta)
 };
 const listen=(m,type,f)=>m.addEventListener(type,f,{capture:true,passive:false});
 listen(canvas,'pointerdown',catchTip);listen(canvas,'pointermove',drag);
 for(const a of ['pointercancel','pointerup','lostpointercapture'])listen(canvas,a,up);
 listen(window,'blur',e=>{if(e.target===window)dropGrab(true)});
 listen(window,'keydown',e=>{
  if(e.key==='Escape'&&cap){silence(e);dropGrab(true)}
 });
 window.addEventListener('resize',()=>{if(open)project()});
 listen(scene,'wheel',()=>{dolly=null});listen(scene,'pointerdown',()=>{dolly=null});
 by('tieLow').onclick=()=>{dolly=null;focus=null;angleAtFloor()};
 by('tieFollow').onchange=()=>{if(!by('tieFollow').checked)dolly=null};
 by('tieOverview').onclick=()=>{dolly=null;focus=null;window.salonApp.frame('all',true);project()};
 retie.onclick=()=>{
  const first=Array.from(moving).find(([k,q])=>q.loose&&work.has(k)&&!activeState(work.get(k)))?.[0];
  // Move back from the floor to the first knot the user pulled.
  const recenter=by('tieFollow').checked||V.orbit.target.y<ground+.195;
  undo();topic=first||choose();V.tick(0);V.draw();
  selectTopic(topic,open&&!bare&&recenter);
  hint='restored';describe()
 };
 tick(0);
 reveal(true,true);
 return {
  runExample,stopExample,previewKnot,stopPreview,resizeGrip,get demonstrating(){return !!cap?.example},
  faceFront(){
   stopPreview();dolly=null;focus=null;
   if(V.orbit.autoRotate)by('spinBtn').click();
   const o=V.orbit,damp=o.enableDamping;
   o.enableDamping=false;o.update();
   window.salonApp.frame('all',true);window.salonApp.orient(0,true);
   o.enableDamping=damp;syncClip();project();V.draw()
  },
  startLesson(){
   undo();topic=work.has('neck')?'neck':choose();focus=null;
   this.faceFront();V.tick(0);describe();project();V.draw()
  },get pending(){return pendingPanel()},get items(){return work},get parts(){return busts},get action(){return topic},get open(){return open},get arming(){return cap?.q??null},get status(){return Array.from(moving,([k,v])=>({k,mode:v.mode,sec:v.time,held:v.part?.seamsOut.size??0,free:!!v.part?.released,settled:!!v.part?.restOnFloor&&(!v.part.fallMaterial||v.quiet)}))},get id(){return look},get moving(){return moving},get ground(){return ground},get valid(){return valid},get target(){return targets(true)},get field(){return field},get screen(){return targets(false)},get length(){return flight},get patches(){return patches}}
}
