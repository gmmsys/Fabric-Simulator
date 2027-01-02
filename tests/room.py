"""Exercise the stock fitting room through the actual pointer handlers."""
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome')
    root=Path(__file__).resolve().parents[1]
    page=browser.new_page(viewport=dict(width=1280,height=720))
    errors=[]
    page.on("pageerror",lambda e:errors.append(e.stack))
    page.add_init_script("window.requestAnimationFrame=()=>0")
    url=(root/"index.html").as_uri()
    for pref,expected in [('reduce',False),('no-preference',True)]:
        page.emulate_media(reduced_motion=pref)
        page.goto(url)
        page.wait_for_function('!!window.fabricSimulator',polling=100,timeout=60000)
        assert page.evaluate("""()=>{
          const el=by('siIdle'),state=()=>[el.checked,fabricMotion.idle];
          const a=state();el.click();const b=state();el.click();return [a,b,state()]
        }""")==[[expected]*2,[not expected]*2,[expected]*2]
    page.evaluate("""()=>{window.v=fabricSimulator.viewer;v.reshape();window.stepFrames=n=>{for(let i=0;i<n;i++)v.tick(1/30);v.draw()};stepFrames(4)}""")
    assert not errors,errors
    assert page.evaluate("""()=>{
      const tones=[...document.querySelectorAll('input[name=siTone]')],seen=new Set();
      for(const tone of tones){
        tone.click();seen.add(fabricSimulator.body.material.color.getHex());
        if(!tone.checked||!tone.ariaLabel||by('siToneName').textContent!==tone.ariaLabel)return false;
      }
      tones[0].click();
      return tones.length===6&&seen.size===6
    }""")
    for key in ["cancel","neck","tape","right","left","retry"]:
        target="neck" if key in ("cancel","retry") else key
        x,y,dx,dy = page.evaluate("""key=>{
          document.querySelector('[data-tie="'+key+'"]').click();
          stepFrames(45);
          if(!tieRoom.target.some(q=>q.h.action===key))throw Error('missing target '+key);
          const {x,y,h}=tieRoom.target.find(q=>q.h.action===key),v=fabricSimulator.viewer;
          const [a,b]=h.core,c=new Fabric3D.Vector3(),r=by('view').getBoundingClientRect();
          for(let i=a;i<b;i++)c.add(new Fabric3D.Vector3().fromArray(h.mesh.fitWorld,3*i));
          fabricMotion.project(c.multiplyScalar(1/(b-a))).project(v.camera);
          const angle=Math.atan2(y-r.top-(1-c.y)*r.height/2,x-r.left-(1+c.x)*r.width/2);
          return [x,y,124*Math.cos(angle),124*Math.sin(angle)];
        }""",target)
        page.mouse.move(x,y)
        page.mouse.down()
        assert page.evaluate("tieRoom.arming!==null"),key
        if key=="cancel":
            page.mouse.move(x+.05*dx,y+.05*dy)
            page.evaluate("window.dispatchEvent(new Event('blur'))")
            page.mouse.up()
            page.evaluate("stepFrames(24)")
            assert page.evaluate("tieRoom.arming===null && !tieRoom.status.length && v.orbit.enabled")
            continue
        page.mouse.move(x+dx,y+dy,steps=8)
        page.mouse.up()
        page.evaluate("stepFrames(36)")
        state=page.evaluate("tieRoom.status")
        print(key,[(q['k'],q['mode'],q['free']) for q in state],flush=True)
        assert sum(q["mode"]=="loose" and q["k"]==target for q in state)==1
        assert page.evaluate("tieRoom.arming===null && v.orbit.enabled")
        if key=="left":
            page.evaluate("stepFrames(120)")
            assert page.evaluate("tieRoom.status.length===4&&tieRoom.status.every(s=>s.free&&s.settled)")
            page.evaluate("by('tieBack').click();stepFrames(6)")
            assert page.evaluate("!tieRoom.status.length && !tieRoom.parts.size")
    assert not errors,errors
    browser.close()
