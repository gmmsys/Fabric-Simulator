"""Chrome with hardware WebGPU. Run from any working directory."""
from pathlib import Path
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome')
    for flags in ['studio&gpuContacts','gpuContacts','webgpu','fallback']:
        p=b.new_page(viewport={'width':1024,'height':720})
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('console',lambda m:print(m.text[:250],flush=True) if m.type in ('warning','error') else None)
        p.add_init_script("window.requestAnimationFrame=()=>0")
        if flags=='fallback':
            p.add_init_script("Object.defineProperty(navigator,'gpu',{value:undefined})")
        p.goto((root/'index.html').as_uri()+'?'+('studio&gpuContacts' if flags=='fallback' else flags))
        p.wait_for_function('!!window.fabricSimulator',polling=100,timeout=60000)
        result=p.evaluate("""async flags=>{
          const v=fabricSimulator.viewer,r=tieRoom;
          const step=async()=>{v.tick(1/30);while(r.pending)await r.pending};
          by('tieFollow').checked=false;
          v.draw();
          if(flags!=='fallback'){
            for(const k of ['neck','tape','right','left']){
              document.querySelector('[data-tie="'+k+'"]').click();
              for(let i=0;i<45;i++)await step();
              r.runExample(k,0);
              for(let i=0;i<120&&r.demonstrating;i++)await step();
              if(!r.moving.get(k)?.loose)throw Error(k);
              if(k==='tape'||k==='left'){
                const part=r.moving.get(k).part;
                for(let i=0;i<180&&!part.restOnFloor;i++){
                  await step();if(i%10===0)v.draw();
                  if(!part.pos.every(Number.isFinite))throw Error('nonfinite');
                }
                if(!part.restOnFloor)throw Error('not settled');
              }
            }
            by('tieBack').click();await step();
            if(r.parts.size)throw Error('reset');
          }
          v.draw();
          if(v.S.native)await v.S.native.device.queue.onSubmittedWorkDone();
          return [!!v.S.native?.active(),v.S.contacts?.stats,v.S.native?.triangles||v.renderer.info.render.triangles]
        }""",flags)
        print(flags,result,errors,flush=True)
        native,stats,triangles=result
        assert native==('studio' in flags or 'webgpu' in flags) and triangles>0 and not errors
        if 'gpuContacts' in flags:
            assert stats and stats['self'] and stats['floor'] and not stats['disabled']
        else:
            assert not stats
        if flags=='gpuContacts':
            # Cancel a real outstanding read, then reject a new read and verify
            # the CPU finishes the same drop without publishing the stale pose.
            assert p.evaluate("""async()=>{
              const v=fabricSimulator.viewer,r=tieRoom;
              async function release(){
                for(const key of ['neck','tape']){
                  document.querySelector('[data-tie="'+key+'"]').click();
                  for(let i=0;i<45;i++)v.tick(1/30);
                  r.runExample(key,0);
                  for(let i=0;i<120&&r.demonstrating;i++)v.tick(1/30);
                }
                for(let i=0;i<90&&!r.pending;i++)v.tick(1/30);
                if(!r.pending)throw Error('missing GPU work')
              }
              await release();
              const stale=r.pending;
              by('tieBack').click();
              await stale;
              if(r.parts.size||v.S.contacts.stats.disabled)throw Error('reset');
              const original=GPUBuffer.prototype.mapAsync;
              GPUBuffer.prototype.mapAsync=()=>Promise.reject(Error('test read failure'));
              try{await release();await r.pending}
              finally{GPUBuffer.prototype.mapAsync=original}
              const top=r.moving.get('tape').part;
              for(let i=0;i<180&&!top.restOnFloor;i++)v.tick(1/30);
              return v.S.contacts.stats.disabled&&top.restOnFloor&&top.pos.every(Number.isFinite)
            }""")
            assert not errors,errors
        p.close()
    b.close()
