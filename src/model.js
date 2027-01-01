// MIT © 2027 AiDeNier
// Coordinates in the sewing patterns are local. Constraints and tips use world space.
function decodeTyped(s,t=Float32Array){
 if(Uint8Array.fromBase64)return new t(Uint8Array.fromBase64(s).buffer);
 const raw=atob(s),bytes=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 return new t(bytes.buffer);
}

const attr=(arr,size=3,normalized=false)=>new Fabric3D.BufferAttribute(arr,size,normalized);

async function addGarment(v,key,piece){
 const T=Fabric3D;
 const root=new T.Group();
 v.holder[key]=root;
 v.S.wear[key]=true;
 v.root.add(root);
 const print=await new T.TextureLoader().loadAsync('data:image/webp;base64,'+piece.print);
 print.colorSpace=T.SRGBColorSpace;
 print.flipY=false;
 print.anisotropy=Math.min(8,v.renderer.capabilities.getMaxAnisotropy());
 const types={Float32Array,Uint16Delta:Uint16Array};
 for(const [name,streams] of Object.entries(piece.draw)){
  const g=new T.BufferGeometry();
  g.setAttribute('position',attr(decodeTyped(piece.mesh[name])));
  for(const [semantic,a] of Object.entries(streams)){
   const b=attr(decodeTyped(a.data,types[a.type]),a.size,a.norm);
   if(semantic==='index'){
    // Reconstruct the exact 16-bit triangle list from successive differences.
    const ids=b.array;
    for(let i=1;i<ids.length;i++)ids[i]+=ids[i-1];
    g.setIndex(b);
   }
   else g.setAttribute(semantic,b);
  }
  const m=new T.MeshBasicMaterial({
   side:T.DoubleSide,vertexColors:!!streams.color,
   map:streams.uv?print:null,alphaTest:streams.uv?.5:0
  });
  m.name=name;
  if(streams.satinLight){
   m.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 vSatin; attribute vec3 satinLight;\n'+shader.vertexShader.replace(
     '#include <project_vertex>','#include <project_vertex>\nvSatin=satinLight;');
    shader.fragmentShader='varying vec3 vSatin;\n'+shader.fragmentShader.replace(
     '#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=1.0+vSatin.x;');
   };
  }
  const mesh=new T.Mesh(g,m);
  mesh.name=name;
  root.add(mesh);
 }
 delete piece.draw;delete piece.print;
}

async function fitModel(v,native){
 const T=Fabric3D;
 await Promise.all(Object.entries(native.outfits).map(([k,piece])=>addGarment(v,k,piece)));
 const geom=new T.BufferGeometry();
 // Apply one gradual falloff to the exposed face and sewn insert, in rest coordinates.
 // Neither view angle nor falling through a world-space plane can move this seam.
 function clothShade(shader,printed){
  const decl='varying vec3 fittedTextile; varying vec3 hemAllowance;\n';
  shader.vertexShader=decl+(printed?'attribute vec3 hemDistance;\n':'')+shader.vertexShader.replace(
   '#include <begin_vertex>', 'fittedTextile=fitRest-vec3(0.,'+pc.matrixWorld.elements[13]+',0.);hemAllowance='+(printed?'hemDistance':'vec3(0.)')+';\n#include <begin_vertex>');
  const continuous=printed?`
  // Work in the sewn rest pose. Every point keeps its stripe as the
  // swimsuit animates and falls, including both sides of the UV split.
  vec3 mm=1000.*ft;
  float u=abs(mm.x);
  float arc=.493*(sqrt(1764.+u*u)-42.);
  float down=973.8-mm.y+arc;
  down+=smoothstep(18.,72.,down)*.00145*u*u;
  // Mirror a clean half-repeat of the original Riviera print. Sampling
  // away from the insert and the atlas border avoids picking up another hem.
  float repeatPos=abs(fract((down-8.05)/39.65+.5)-.5);
  float atlasX=1132.35+154.0*repeatPos;
  float atlasY=668.+.89*mm.x;
  vec3 fabric=texture2D(map,vec2(atlasX,atlasY)/2048.).rgb*diffuse;
  float across=smoothstep(21.,45.,mm.z)*(1.-smoothstep(111.,124.,u));
  float edge=hemAllowance.x;
  float panel=across*smoothstep(2.2,3.85,edge)*smoothstep(2.,4.,hemAllowance.y);
  float stitch=1.-smoothstep(.16,.50,abs(edge-4.4));
  fabric=mix(fabric,vec3(.75,.88,.92)*diffuse,.65*stitch);
  diffuseColor.rgb=mix(diffuseColor.rgb,fabric,panel);
  // Carry the bias binding along both *cut* edges. This follows the mesh
  // even when the pattern is rotated or folded on the floor.
  float trim=smoothstep(.838,.859,ft.y)*smoothstep(.9,3.5,hemAllowance.y);
  float roll=.80+.27*exp(-pow(abs(edge-1.7)/.91,2.));
  vec3 binding=diffuse*vec3(.054,.195,.33)*roll;
  diffuseColor.rgb=mix(diffuseColor.rgb,binding,trim*(1.-smoothstep(2.75,3.35,edge)));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.69,.84,.89)*diffuse,trim*.60*stitch);
  `:'';
  shader.fragmentShader=decl+shader.fragmentShader.replace('#include <color_fragment>',`
  #include <color_fragment>
  vec3 ft=fittedTextile;
  `+continuous+`
  float beneath=(1.-smoothstep(.837,.917,ft.y))*(1.-smoothstep(.043,.077,abs(ft.x)));
  beneath*=smoothstep(-.034,.021,ft.z);
  float flank=smoothstep(.006,.032,abs(ft.x));
  diffuseColor.rgb*=1.-beneath*(.28+.10*flank);
  diffuseColor.rgb*=1.+hemAllowance.z;
  `);
 }
 geom.setAttribute('position',attr(decodeTyped(native.p)));
 geom.setAttribute('normal',attr(decodeTyped(native.n)));
 const contactShade=attr(new Float32Array(geom.attributes.position.count),1);
 geom.setAttribute('contactShade',contactShade);
 geom.setIndex(Array.from(decodeTyped(native.f,Uint16Array)));
 const pc=new T.Mesh(geom,new T.MeshStandardMaterial({roughness:.76,side:2}));
 // The five names follow Unicode emoji modifiers. These linear RGB values are specific to this lighting.
 const tint=(r,g,b)=>pc.material.color.clone().setRGB(r,g,b);
 const tones={
  toneLight:tint(1,.67,.52),
  toneMediumLight:tint(.82,.46,.28),
  toneMedium:tint(.56,.255,.13),
  toneMediumDark:tint(.305,.115,.060),
  toneDark:tint(.116,.043,.026),
  blueGray:tint(.62,.73,.76)
 };
 function setTone(name){pc.material.color.copy(tones[name])}
 setTone('toneLight');
 pc.name='Fitting mannequin';pc.frustumCulled=false;
 pc.material.onBeforeCompile=s=>{
 s.vertexShader='attribute float contactShade;varying float occlusionFit;\n'+s.vertexShader.replace('#include <begin_vertex>','occlusionFit=contactShade;\n#include <begin_vertex>');
 s.fragmentShader='varying float occlusionFit;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
 vec3 N=normalize(normal);
 float light=0.46+0.40*max(0.,dot(N,normalize(vec3(-.46,.61,.72))))+.12*N.z;
 outgoingLight=diffuseColor.rgb*light*(1.-occlusionFit);
 #include <opaque_fragment>`)};
 v.root.add(pc);v.root.updateMatrixWorld(true);
 const asWorld=(P)=>{
  const A=P.slice(), M=pc.matrixWorld.elements;
  for(let j=0;j<A.length;j+=3){A[j]+=M[12];A[j+1]+=M[13];A[j+2]+=M[14]}
  return A
 };
 const fixed=(o,p)=>{o.fitLocal=p;o.fitWorld=asWorld(p)};
 fixed(pc,geom.attributes.position.array);
 function contactSet(){
  const P=geom.attributes.position.array,N=geom.attributes.normal.array;
  const E=decodeTyped(native.extra),M=decodeTyped(native.extraN);
  const X=new Float32Array(P.length+E.length);X.set(P);X.set(E,P.length);
  const normals=new Float32Array(X.length);normals.set(N);normals.set(M,N.length);
  const hip=[],whole=[];
  for(let i=0;i<X.length;i+=3){
   (X[i+1]>.814&&X[i+1]<1.092&&Math.abs(X[i])<.23?hip:whole).push(i/3)
  }
  const sample={geometry:geom};fixed(sample,X);
  window.pcContacts=X.length/3;
  return [['Body_Feet',whole],['Body_Hips',hip]].map(([key,index])=>({m:sample,key,index:Uint32Array.from(index),normal:normals,skin:{A:X}}))
 }
 const fittedContacts=contactSet();const fitPatterns={};
 const skinState=fittedContacts[0], basePos=skinState.skin.A.slice(),baseN=skinState.normal.slice();
 const bands=[];
 for(const [key,root] of Object.entries(v.holder)){
  if(!v.S.wear[key])continue;
  const piece=native.outfits[key];if(!piece)throw Error('衣装データがありません '+key);
  fitPatterns[key]=decodeTyped(piece.rest);
  const e=piece.elastic;
  bands.push({top:key.endsWith('_Top'),i:decodeTyped(e.i,Uint32Array),d:decodeTyped(e.d),n:decodeTyped(e.n),mix:decodeTyped(e.mix),ao:decodeTyped(e.ao,Uint8Array),a:-1,b:-1});
  root.traverse(m=>{
   if(!m.isMesh)return;
   const input=piece.mesh[m.material.name];if(!input)return;
   const a=m.geometry.attributes.position.array;if(a.length!==m.geometry.attributes.position.count*3)throw Error('頂点数の不一致');
   fixed(m,a);m.frustumCulled=false;
   const mat=m.material,old=mat.onBeforeCompile,ck=mat.customProgramCacheKey();
   m.geometry.setAttribute('fitRest',attr(m.fitWorld));
   const brief=key.endsWith('_Bottom'),print=brief&&!!mat.map;
   if(print)m.geometry.setAttribute('hemDistance',attr(decodeTyped(piece.hem)));
   mat.onBeforeCompile=function(sh,r){
    old?.call(this,sh,r);
    const anchor='#include <project_vertex>';
    sh.vertexShader='attribute vec3 fitRest;\n'+sh.vertexShader.replace(anchor,'transformed=fitRest-modelMatrix[3].xyz;\n'+anchor)
    if(brief&&!mat.name.endsWith('Trim'))clothShade(sh,print);
   };
   mat.customProgramCacheKey=()=>ck+'-fitted';mat.needsUpdate=true;
  });
 }
 pc.fitRevision=0;pc.fitAreas=bands;
 // The tie solver reports paid-out length at each anchor. Recover from the neutral
 // coordinates each time so an arbitrary number of re-ties has no cumulative effect.
 function changeLoad(neck=0,back=0,right=0,left=0){
  const X=skinState.m.fitWorld,U=skinState.normal,A=geom.attributes.position,B=geom.attributes.normal;
  const P=A.array,N=B.array,M=pc.matrixWorld.elements,local=pc.fitWorld,shade=contactShade.array;
  let change=false;
  for(const q of bands){
   const a=q.top?back:right,b=q.top?neck:left;
   if(q.a===a&&q.b===b)continue;
   q.a=a;q.b=b;q.revision=pc.fitRevision+1;change=true;
   for(let i=0;i<q.i.length;i++){
    const j=3*q.i[i],h=3*i,w=1-a-(b-a)*q.mix[i];
    const x=basePos[j]+w*q.d[h],y=basePos[j+1]+w*q.d[h+1],z=basePos[j+2]+w*q.d[h+2];
    X[j]=x+M[12];X[j+1]=y+M[13];X[j+2]=z+M[14];
    U[j]=baseN[j]+w*q.n[h];U[j+1]=baseN[j+1]+w*q.n[h+1];U[j+2]=baseN[j+2]+w*q.n[h+2];
    // The contact mesh has extra samples. Upload only the visible part,
    // preserving its original shading normals before contact normalisation.
    if(j<P.length){
     shade[q.i[i]]=q.ao[i]*w/255;
     P[j]=x;P[j+1]=y;P[j+2]=z;
     N[j]=U[j];N[j+1]=U[j+1];N[j+2]=U[j+2];
     local[j]=X[j];local[j+1]=X[j+1];local[j+2]=X[j+2]
    }
    const u=1/(Math.sqrt(U[j]*U[j]+U[j+1]*U[j+1]+U[j+2]*U[j+2])||1);
    U[j]*=u;U[j+1]*=u;U[j+2]*=u;
   }
  }
  if(change){A.needsUpdate=true;B.needsUpdate=true;contactShade.needsUpdate=true;pc.fitRevision++}
 }
 changeLoad();
 return {pc,tones,setTone,basePos,baseN,changeLoad,fittedContacts,fitPatterns,rig:native.rig};
}
