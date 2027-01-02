// MIT © 2027 AiDeNier
// These are local scripts, so a checked-out copy works without an HTTP server.
async function readAsset(name){
  const data=window.fabricData[name];
  if(!data)throw Error('Missing asset: '+name);
  const bytes=decodeTyped(data,Uint8Array);
  delete window.fabricData[name];
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}

function failed(error){
  console.error(error);
  const label=document.getElementById('siLoading'),retry=document.getElementById('retry');
  document.getElementById('loading').hidden=false;
  label.textContent=window.fabricText?.text('loadError')||'Please extract the complete folder and reload.';
  retry.textContent=window.fabricText?.text('reload')||'Reload';
  retry.hidden=false;
  retry.onclick=()=>location.reload();
}

function loadOptional(name){
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='src/'+name+'.js';
    script.onload=resolve;
    script.onerror=()=>reject(Error('Missing '+name));
    document.head.append(script)
  })
}

async function startFitting(){
  const v=makeViewer();
  const [body,top,bottom,cage,coefficients]=await Promise.all(['body','top','bottom','panels','motion'].map(readAsset));
  body.outfits={Riviera_Top:top,Riviera_Bottom:bottom};
  const model=await fitModel(v,body);
  window.salonApp=cameraControls(v);
  window.fabricMotion=makeFabricMotion(v,model,coefficients);
  window.tieRoom=tieWorkshop(v,fittings,cage,model);
  mountControls(v,window.salonApp,model);
  const flags=new URLSearchParams(location.search);
  const renderGPU=flags.has('webgpu')||flags.has('studio');
  if((renderGPU||flags.has('gpuContacts'))&&navigator.gpu){
    try{
      const adapter=await navigator.gpu.requestAdapter();
      if(adapter&&!adapter.info?.isFallbackAdapter){
        const device=await adapter.requestDevice();
        if(flags.has('gpuContacts')){
          try{
            await loadOptional('contacts');
            v.S.contacts=await contactSolver(device)
          }catch(error){console.warn('Using CPU contacts',error)}
        }
        if(renderGPU){
          await Promise.all(['native','studio'].map(loadOptional));
          v.S.native=await nativeRoom(v,device,model.pc)
        }
      }
    }catch(error){console.warn('Using WebGL',error)}
  }
  const app={viewer:v,body:model.pc};
  window.fabricSimulator=app;
  by('loading').hidden=true;
  let then=0;
  function run(now){
    const dt=then?Math.min(.1,(now-then)/1000):0;
    then=now;
    if(!document.hidden){v.tick(dt);v.draw()}
    requestAnimationFrame(run);
  }
  document.addEventListener('visibilitychange',()=>{then=0});
  by('view').addEventListener('webglcontextlost',e=>{e.preventDefault();failed(Error('WebGL context lost'))});
  by('view').addEventListener('webglcontextrestored',()=>{by('loading').hidden=true;v.reshape()});
  requestAnimationFrame(run);
}
startFitting().catch(failed);
