// MIT © 2027 AiDeNier
// The canvas, the camera and the ray used for picking share the same viewport.
const by = id => document.getElementById(id);
const degree = Math.PI / 180;
const shots = {
  // center Y, center Z, height and narrow-screen width, in metres.
  all:      [.780, .025, 1.703, .48],
  upper:    [1.242, .046, .813, .78],
  legFit:   [.485, .033, 1.115, .48],
  fit:      [1.066, .042, 1.203, .595],
  clothFit: [.971, .049, .884, .70]
};

function makeViewer(){
  const T = Fabric3D, canvas = by('view'), stage = by('fitScene');
  const renderer = new T.WebGLRenderer({canvas, antialias:true, alpha:true});
  renderer.setClearColor(0,0);
  const scene = new T.Scene(), root = new T.Group();
  root.position.y = -.109177211;
  scene.add(root);
  const camera = new T.PerspectiveCamera(18,1,.03,9);
  const orbit = new T.OrbitControls(camera,canvas);
  Object.assign(orbit,{minDistance:.35,maxDistance:14,enableDamping:true,dampingFactor:.12,autoRotateSpeed:1.67});
  const S = {frame:'all',wear:{},wind:0};
  const holder = {}, bones = {leftUpperLeg:new T.Bone(),rightUpperLeg:new T.Bone()};
  let flight=null, aspectFit=0, elapsed=0;
  const scale = slot => Math.max(1,shots[slot][3]/camera.aspect);

  function reshape(){
    const width=Math.max(2,stage.clientWidth),height=Math.max(2,stage.clientHeight);
    const density = Math.min(2,Math.max(1,window.devicePixelRatio || 1));
    const ratio = Math.min(Math.max(1.5,density),Math.sqrt(2900000/(width*height)));
    renderer.setPixelRatio(ratio);
    renderer.setSize(width,height,false);
    camera.aspect=width/height;
    const gain=aspectFit ? scale(S.frame)/aspectFit : 1;
    aspectFit=scale(S.frame);
    if(Math.abs(gain-1)>.001){
      camera.position.sub(orbit.target).multiplyScalar(gain).add(orbit.target);
      if(flight){flight.from.multiplyScalar(gain);flight.to.multiplyScalar(gain)}
    }
    clip();
  }
  function clip(){
    const distance=camera.position.distanceTo(orbit.target);
    camera.near=Math.max(.03,distance-1.6);
    camera.far=distance+3;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  }
  function heading(){
    const dir=new T.Spherical().setFromVector3(flight ? flight.to : camera.position.clone().sub(orbit.target));
    return [dir.theta/degree,90-dir.phi/degree];
  }
  function place(slot,yaw=0,tilt=0,instant=false){
    const [y,z,h]=shots[slot],center=new T.Vector3(0,y,z);
    aspectFit=scale(slot);
    const distance=h*aspectFit*.5/Math.tan(.5*camera.fov*degree);
    const to=new T.Vector3().setFromSphericalCoords(distance,(90-tilt)*degree,yaw*degree);
    if(instant){
      flight=null;
      camera.position.copy(to).add(center);
      orbit.target.copy(center);
      orbit.update();
      clip();
    }else flight={age:0,from:camera.position.clone().sub(orbit.target),to,start:orbit.target.clone(),center};
  }
  function moveCamera(dt){
    if(!flight)return;
    const f=flight;
    f.age=Math.min(1,f.age+dt/.55);
    const a=new T.Spherical().setFromVector3(f.from),b=new T.Spherical().setFromVector3(f.to);
    const u=1-(1-f.age)**3;
    let turn=b.theta-a.theta;
    turn-=2*Math.PI*Math.round(turn/(2*Math.PI));
    orbit.target.lerpVectors(f.start,f.center,u);
    camera.position.setFromSphericalCoords(a.radius+u*(b.radius-a.radius),a.phi+u*(b.phi-a.phi),a.theta+u*turn).add(orbit.target);
    if(f.age===1)flight=null;
  }
  let backlog=0;
  function tick(dt){
    moveCamera(dt);
    orbit.update(dt);
    clip();
    if(S.contacts){
      if(window.tieRoom?.pending){backlog=Math.min(.1,backlog+dt);return}
      dt=Math.min(.1,dt+backlog);backlog=0
    }
    const delta=window.stepMotion ? window.stepMotion(dt) : dt;
    elapsed+=delta;
    window.fitTick?.(elapsed,delta);
  }
  function draw(){if(!S.native?.draw())renderer.render(scene,camera)}
  orbit.addEventListener('start',()=>{flight=null});
  new ResizeObserver(reshape).observe(stage);
  reshape();place('all',0,0,true);
  return {Vector:T.Vector3,S,holder,bones,renderer,camera,orbit,root,place,heading,reshape,tick,draw};
}

function cameraControls(v){
  const salon=by('salon'),studio=by('studio'),orbit=v.orbit,cam=v.camera;
  const slots=[...studio.querySelectorAll('[data-frame]')],angles=[...studio.querySelectorAll('[data-angle]')];
  const power=(b,on)=>b.setAttribute('aria-pressed',String(on));
  const spin=on=>{orbit.autoRotate=on;power(by('spinBtn'),on)};
  let lastAngle=null;
  function markAngle(){
    const yaw=v.heading()[0];
    const next=angles.find(b=>Math.abs((yaw-Number(b.dataset.angle)+540)%360-180)<1.2);
    if(lastAngle!==next){lastAngle=next;for(const b of angles)power(b,b===next)}
  }
  function frame(slot,instant=false){
    salon.classList.toggle('feet',slot==='all'||slot==='legFit');
    v.reshape();
    const [yaw,tilt]=v.heading();
    v.S.frame=slot;v.place(slot,yaw,tilt,instant);
    for(const b of slots)power(b,b.dataset.frame===slot);
  }
  function orient(deg){
    const d=cam.position.distanceTo(orbit.target);
    v.place(v.S.frame,deg,0,true);
    cam.position.copy(orbit.target).addScaledVector(new v.Vector(Math.sin(deg*degree),0,Math.cos(deg*degree)),d);
    orbit.update();markAngle();
  }
  function home(){
    spin(false);frame('all',true);orient(0);
  }
  for(const b of slots)b.onclick=()=>frame(b.dataset.frame);
  for(const b of angles)b.onclick=()=>{spin(false);orient(+b.dataset.angle)};
  by('spinBtn').onclick=()=>spin(!orbit.autoRotate);
  by('homeBtn').onclick=home;
  by('view').addEventListener('dblclick',home);
  const toggle=by('hideUI'),expand=toggle.innerHTML;
  toggle.onclick=()=>{
    const on=salon.classList.toggle('focus');
    power(toggle,on);
    toggle.title=window.fabricText.text(on?'show':'hide');
    toggle.setAttribute('aria-label',toggle.title);
    toggle.innerHTML=on?expand.replace('M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6','M10 4v6H4m10-6v6h6M10 20v-6H4m10 6v-6h6'):expand;
    v.reshape();
  };
  const colors=['#f4edee','#fafafa','#dce8ee','#e4e3e3','#40374a','#17151c'];
  let bg=0;
  by('bgBtn').onclick=()=>{
    bg=(bg+1)%colors.length;
    studio.classList.toggle('dark',bg>3);
    studio.classList.toggle('solid',bg!==0);
    studio.style.setProperty('--canvas',colors[bg]);
  };
  orbit.addEventListener('change',markAngle);
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||document.querySelector('dialog[open]'))return;
    const key=['all','fit','clothFit','upper','legFit'][Number(e.key)-1];
    if(key)frame(key);
    if(e.key==='0')home();
    if(e.key==='Escape'&&salon.classList.contains('focus'))toggle.click();
  });
  return {frame,orient};
}
