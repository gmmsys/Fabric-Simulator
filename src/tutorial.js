// MIT © 2027 AiDeNier
function mountControls(v,{frame,orient},{tones,setTone}){
 const room=window.tieRoom,locale=window.fabricText,t=locale.text;
 const panel=by('wardrobe'),summary=panel.querySelector('.summary'),desk=by('tieDesk');
 const tabs=by('tieTabs'),back=by('tieBack'),follow=by('tieFollow'),track=by('tieTrack'),copy=by('tieCopy');
 const salon=by('salon'),studio=by('studio');
 const keys=['neck','tape','right','left'],partner={neck:'tape',tape:'neck',right:'left',left:'right'};
 const piece=k=>k==='neck'||k==='tape'?'top':'bottom';
 const loose=k=>!!room.moving.get(k)?.loose;
 const pairFree=k=>loose(k)&&loose(partner[k]);
 const label=k=>locale.lang==='en'?t(k).toLowerCase():t(k);
 const make=(el,id,html='')=>{
  const node=document.createElement(el);node.id=id;node.innerHTML=html;return node
 };
 const symbols={
  bow:'<path d="M10 10C4 3 1 5 2 11c.4 3 3 3 8 1m4-2c6-7 9-5 8 1-.4 3-3 3-8 1M11 13c-1 4-3 6-6 7m8-7c1 4 3 6 6 7"/><rect x="10" y="9" width="4" height="5" rx="1.3"/>',
  play:'<circle cx="12" cy="12" r="9.5"/><path fill="currentColor" stroke="none" d="M9.5 7.4v9.2L17 12z"/>',
  book:'<path d="M12 6c-3-2-6-2.4-10-1.5V19c4-.9 7-.5 10 1.5 3-2 6-2.4 10-1.5V4.5C18 3.6 15 4 12 6zm0 0v14.5"/>',
  back:'<path d="M8.5 3.5 3 9l5.5 5.5M3 9h11a5.5 5.5 0 0 1 0 11H9" stroke-width="2.3"/>',
  close:'<path d="M6 6l12 12M6 18 18 6"/>',
  tick:'<path d="m4 12 5 5L20 6"/>'
 };
 const svg=name=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8">'+symbols[name]+'</svg>';
 const tr=k=>'<span data-si-text="'+k+'"></span>';
 const touchIcon=gesture=>{
  const kind=({click:'tap',left:'swipe',right:'pan',wheel:'pinch',double:'home'})[gesture]||gesture;
  const ink=kind==='pan'?'#305e91':kind==='pinch'?'#176766':'#9c3d61';
  const two=kind==='pan'||kind==='pinch';
  const hand=two?'M13 23V10a2.7 2.7 0 0 1 5.4 0v8-10a2.7 2.7 0 0 1 5.4 0v9-2a2.3 2.3 0 0 1 4.6.2v3a2.3 2.3 0 0 1 4.6.3v4c0 4-2.3 7-3.8 8.5H16L8.6 23a2.5 2.5 0 0 1 3.4-3.6l1 1Z':
   'M17 22V9a2.8 2.8 0 0 1 5.6 0v8a2.3 2.3 0 0 1 4.6 0v1a2.3 2.3 0 0 1 4.6 0v1a2.3 2.3 0 0 1 4.6.2v3.2c0 4.6-2.4 7.1-3.2 8.6H19.4L11 22.5a2.5 2.5 0 0 1 3.4-3.7L17 21Z';
  const mark=kind==='pinch'?'M11 10 4 3m0 6V3h6m18 6 7-7m-6 0h6v6':
   kind==='tap'?'M12 9a8 8 0 0 1 16 0M8 14 5 16m26-3 3 2':
   kind==='home'?'M11 6v8h8m-8 0a11 11 0 1 1-1 10':
    'M10 10H2l4-4m-4 4 4 4m22-4h11l-4-4m4 4-4 4';
  return '<svg class="si-touch" data-gesture="'+kind+'" viewBox="0 0 42 33" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round" fill="none">'+
   (kind==='home'?'':'<path d="'+hand+'" fill="#fff9f6" stroke="#493743" stroke-width="1.65"/>')+
   '<path d="'+mark+'" stroke="'+ink+'" stroke-width="2.15"/></svg>'
 };
 const mouse=gesture=>{
  if(locale.touch)return touchIcon(gesture);
  const part=gesture==='wheel'?'wheel':gesture==='right'?'right':'left';
  const accent={left:'#aa355e',right:'#245f9c',wheel:'#08716c'}[part];
  const mark=gesture==='double'
   ?'<text x="27" y="15" fill="'+accent+'" font-size="13" font-family="Arial,sans-serif" font-weight="700">×2</text>'
   :gesture==='wheel'
    ?'<path d="M35 5v21m-5-16 5-5 5 5m-10 11 5 5 5-5" stroke="'+accent+'" fill="none" stroke-width="2"/>'
    :gesture==='click'
     ?'<path d="M28 3l4 11 2-4 5-2Z" fill="'+accent+'"/>'
     :'<path d="M28 16h14m-6-6 6 6-6 6" stroke="'+accent+'" fill="none" stroke-width="2.2"/>';
  return '<svg class="si-mouse" data-gesture="'+gesture+'" viewBox="0 0 46 32" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">'+
   '<rect x="2.5" y="1.8" width="21" height="28.4" rx="9.6" fill="#fff" stroke="#594759" stroke-width="1.7"/>'+
   '<path d="M3.2 14v-2.8A8.8 8.8 0 0 1 12.1 2.5V14Z" fill="'+(part==='left'?accent:'#eae5eb')+'"/>'+
   '<path d="M22.8 14v-2.8a8.8 8.8 0 0 0-8.9-8.7V14Z" fill="'+(part==='right'?accent:'#eae5eb')+'"/>'+
   '<path d="M13 2.2v11.9M3 14.2h20" stroke="#594759" fill="none" stroke-width="1.3"/>'+
   '<rect x="10.5" y="5.2" width="5" height="8.6" rx="2.4" fill="'+(part==='wheel'?accent:'#fff')+'" stroke="'+(part==='wheel'?'white':'#594759')+'" stroke-width="1.2"/>'+mark+'</svg>'
 };
 salon.classList.toggle('si-touch-mode',locale.touch);
 const tip=studio.querySelector('.canvas-tip');
 tip.innerHTML=[['left','turnTip'],['wheel','scaleTip'],['right','panTip']].map(([g,k])=>'<span>'+mouse(g)+tr(k)+'</span>').join('');
 const languages='<div class="si-langs" role="group"><button type="button" data-lang="ja" lang="ja">日本語</button><button type="button" data-lang="en" lang="en">English</button><button type="button" data-lang="ko" lang="ko">한국어</button></div>';
 summary.append(desk);
 const header=make('div','switchPC',
  '<div class="si-brand"><small>'+svg('bow')+'Fabric Simulator</small>'+languages+'</div>'+
  '<h2 id="siRoomTitle" data-si-text="title"></h2>'+
  '<div class="si-outfit"><i aria-hidden="true"></i>'+tr('outfit')+'</div>'+
  '<div class="si-actions"><button type="button" id="siTutorial" aria-controls="siLesson">'+svg('play')+'<span></span></button>'+
  '<button type="button" id="siHelp" aria-haspopup="dialog" aria-controls="siManual">'+svg('book')+tr('controls')+'</button></div>');
 summary.prepend(header);
 panel.removeAttribute('aria-label');panel.setAttribute('aria-labelledby','siRoomTitle');
 by('tieTitle').innerHTML=tr('knots')+'<b></b>';
 const restore=make('div','siRestore');
 back.innerHTML=svg('back')+tr('back');
 back.setAttribute('aria-describedby','siBackNote');
 restore.append(back,make('div','siBackNote',tr('backNote')));
 desk.after(restore);
 const prefs=make('div','siPrefs','<label><input type="checkbox" id="siIdle" checked autocomplete="off">'+tr('idle')+'<small data-si-text="idleSub"></small></label>');
 prefs.setAttribute('role','group');
 track.replaceChildren(follow);track.insertAdjacentHTML('beforeend',tr('follow'));
 const tone=make('div','siTone','<div><span id="siToneLabel" data-si-text="skinTone"></span><span id="siToneName" aria-hidden="true"></span></div>');
 tone.setAttribute('role','radiogroup');
 tone.setAttribute('aria-labelledby','siToneLabel');
 for(const [name,color] of Object.entries(tones)){
  const option=document.createElement('label'),input=document.createElement('input');
  input.type='radio';input.name='siTone';input.value=name;input.autocomplete='off';
  input.checked=name==='toneLight';
  input.style.setProperty('--swatch','#'+color.getHexString());
  input.style.setProperty('--tick',color.g<.2?'#fff':'#39272f');
  option.append(input);tone.append(option)
 }
 function labelTones(){
  for(const input of tone.querySelectorAll('input')){
   const name=t(input.value);
   input.parentElement.title=name;input.setAttribute('aria-label',name);
   if(input.checked)set(by('siToneName'),name)
  }
 }
 tone.onchange=e=>{setTone(e.target.value);labelTones()};
 prefs.append(track,tone);
 summary.append(prefs,make('div','siModel',tr('body')));
 by('siIdle').onchange=e=>window.fabricMotion.pause(!e.target.checked);
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){
  by('siIdle').checked=false;
  window.fabricMotion.pause(true);
 }
 follow.checked=false;
 const lesson=make('div','siLesson','<div><span id="siStep"></span><strong id="siTask"></strong>'+mouse('left')+'</div><p id="siHow"></p>');
 lesson.hidden=true;
 lesson.setAttribute('role','status');lesson.setAttribute('aria-atomic','true');
 const watch=make('button','siWatch',svg('play')+tr('watch'));
 watch.type='button';watch.hidden=true;lesson.append(watch);
 copy.after(lesson);
 const finish=make('div','siFinished',svg('tick')+tr('enjoy'));
 finish.setAttribute('role','status');finish.setAttribute('aria-live','polite');
 finish.hidden=true;studio.append(finish);
 let noticeTimer=0;
 function dismiss(){clearTimeout(noticeTimer);finish.hidden=true}
 function celebrate(){
  dismiss();finish.hidden=false;
  noticeTimer=setTimeout(dismiss,5400)
 }
 const tutorial=by('siTutorial'),step=by('siStep'),task=by('siTask'),how=by('siHow');
 const arrow=make('div','siArrow','<svg viewBox="0 0 120 32"><path d="M21 16H111M99 5l12 11-12 11" stroke="white" stroke-width="9"/><path d="M21 16H111M99 5l12 11-12 11" stroke="#a13060" stroke-width="4.5"/></svg>');
 const ring=make('div','siPulse');
 ring.hidden=arrow.hidden=true;by('tieMap').append(arrow,ring);
 function followTip(x,y){
  if(ring.hidden)ring.hidden=false;
  ring.style.transform='translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,0)'
 }
 const rows=Object.entries({orbit:'left',zoom:'wheel',move:'right',view:'click',reset:'double'}).map(([k,g])=>'<dt>'+mouse(g)+tr(k+'Keys')+'</dt><dd data-si-text="'+k+'How"></dd>').join('');
 const guide=make('dialog','siManual',
  '<header><h2 id="siManualTitle">'+svg('book')+tr('controls')+'</h2>'+languages+'<button id="siClose" type="button" autofocus>'+svg('close')+'</button></header>'+
  '<div class="si-scroll" tabindex="0"><h3 data-si-text="guideKnot"></h3><ol>'+
  [1,2,3].map(i=>'<li>'+(i<3?mouse(i===1?'click':'left'):svg('bow'))+tr('guideStep'+i)+'</li>').join('')+'</ol>'+
  '<p class="si-note">'+svg('back')+tr('guideReset')+'</p>'+
  '<h3 data-si-text="camera"></h3><dl>'+rows+'</dl>'+
  '<h3 data-si-text="options"></h3><p data-si-text="guideTools"></p><p data-si-text="guideMotion"></p></div>'+
  '<footer><button type="button" id="siTry">'+svg('play')+tr('tutorial')+'</button><button type="button" id="siDismiss" data-si-text="close"></button></footer>');
 guide.setAttribute('aria-labelledby','siManualTitle');salon.append(guide);


 // Read the exact pinned software notices that ship with this viewer.
 const pane=make('button','siPaneToggle','<svg viewBox="0 0 20 20" aria-hidden="true" fill="none"><path d="M7 4l6 6-6 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>');
 pane.type='button';pane.setAttribute('aria-controls','wardrobe');
 studio.append(pane);
 const creditsBtn=make('button','siCreditsButton','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.1"/></svg>'+tr('credits'));
 creditsBtn.type='button';creditsBtn.setAttribute('aria-haspopup','dialog');creditsBtn.setAttribute('aria-controls','siCredits');
 summary.append(creditsBtn);
 const credits=make('dialog','siCredits','<header><h2 id="siCreditsTitle" data-si-text="credits"></h2><button type="button" id="siCreditClose" autofocus>'+svg('close')+'</button></header>'+
  '<div class="si-scroll" tabindex="0"><div class="si-author"><small>'+tr('madeBy')+'</small><strong>AiDeNier</strong></div><div id="siProjectLicense"></div>'+
  '<h3>'+tr('oss')+'</h3><div id="siNotices"></div>'+
  '<h3>'+tr('baseModel')+'</h3><div class="si-model-credit"><a href="https://booth.pm/ja/items/8268676" target="_blank" rel="noopener noreferrer">'+tr('baseName')+' ↗</a><a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noopener noreferrer">CC0 1.0 ↗</a></div><p>'+tr('baseUse')+'</p></div>');
 credits.setAttribute('aria-labelledby','siCreditsTitle');salon.append(credits);
 function licenseBlock(parent,name,url,about,license){
  const item=document.createElement('article');
  item.innerHTML='<div>'+(url?'<a target="_blank" rel="noopener noreferrer"></a>':'<strong>'+tr(about)+'</strong>')+
   '<small>MIT</small></div>'+(url?'<p>'+tr(about)+'</p>':'')+
   '<div class="si-copyright"></div><details><summary>'+tr('licenseText')+'</summary><pre></pre></details>';
  if(url){
   const link=item.querySelector('a');link.textContent=name+' ↗';link.href=url
  }
  item.querySelector('.si-copyright').textContent=license.match(/^Copyright .+$/m)?.[0]||'';
  item.querySelector('pre').textContent=license;
  parent.append(item)
 }
 const notices=by('FittingThirdPartyNotices').textContent.trim().split(/\n+(?=[^\n]+ — https:\/\/github\.com\/)/);
 // The MIT text is identical to that distributed with Three.js.
 const standard=notices[0].slice(notices[0].indexOf('MIT License'));
 licenseBlock(by('siProjectLicense'),'','','codeLabel',standard.replace(/^Copyright .+$/m,'Copyright (c) 2027 AiDeNier'));
 notices.forEach((block,i)=>{
  const [header,...text]=block.split('\n'),[name,url]=header.split(' — ');
  licenseBlock(by('siNotices'),name,url,'lib'+i,text.join('\n').trim())
 });
 creditsBtn.onclick=()=>{credits.showModal();credits.querySelector('.si-scroll').scrollTop=0};
 by('siCreditClose').onclick=()=>credits.close();
 credits.addEventListener('click',e=>{
  if(e.target!==credits)return;
  const r=credits.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)credits.close()
 });

 const locations=()=>Array.from(tabs.querySelectorAll('button[data-tie]'));
 const aria=(el,key)=>el.setAttribute('aria-label',t(key));
 const title=(el,key)=>{aria(el,key);el.title=t(key)};
 const set=(el,value)=>{if(el.textContent!==value)el.textContent=value};
 let practice=false,waiting=false,floorSeen=false,selected=null,topic=room.action,hint='',pulling=false;
 let target=null,missing=false,highlight=null,arrowEnd=null;
 let nextUp=null,retry=null;
 const returning=k=>room.moving.get(k)?.mode==='return';
 // The spot follows the projected grip in CSS pixels, so it stays on
 // the same strand across device-pixel ratios and layout changes.
 const veil=make('div','siVeil'),paneShade=make('div','siPaneShade');
 const cue=make('div','siCue','<span></span><strong></strong>');
 if(locale.touch)ring.innerHTML=touchIcon('tap');
 for(const layer of [veil,paneShade,cue]){layer.hidden=true;layer.setAttribute('aria-hidden','true')}
 studio.append(veil,cue);salon.append(paneShade);
 const collapsed=()=>salon.classList.contains('si-folded');
 const pointer=make('div','siResetArrow','<svg viewBox="0 0 84 44" fill="none" aria-hidden="true"><path d="M9 22h64M57 6l17 16-17 16" stroke="white" stroke-width="12"/><path d="M9 22h64M57 6l17 16-17 16" stroke="#ac2855" stroke-width="6"/></svg>');
 pointer.hidden=true;pointer.setAttribute('aria-hidden','true');studio.append(pointer);
 const below=()=>panel.getBoundingClientRect().top>=studio.getBoundingClientRect().bottom-2;
 function aimAtReset(){
  if(pointer.hidden)return;
  const s=studio.getBoundingClientRect(),r=back.getBoundingClientRect(),down=below();
  pointer.classList.toggle('si-down',down);
  if(down){
   pointer.style.top='';pointer.style.left=(r.left+r.width*.5-s.left)+'px'
  }else{
   // Stay just inside the preview, clear of the panel's folding control.
   const y=Math.max(30,Math.min(s.height-30,r.top+r.height*.5-s.top));
   pointer.style.left='';pointer.style.top=y+'px';
   pointer.classList.toggle('si-near-toggle',Math.abs(y-s.height*.5)<60)
  }
 }
 panel.addEventListener('scroll',aimAtReset,{passive:true});
 new ResizeObserver(aimAtReset).observe(back);
 let spotlight='',positionKey='',lastCue='',storedScroll=0;
 function updatePane(){
  pane.setAttribute('aria-expanded',String(!collapsed()));
  title(pane,collapsed()?'paneOpen':'paneClose');
  title(by('siCreditClose'),'close')
 }
 function lightAt(x,y,r){
  const id=[Math.round(x),Math.round(y),Math.round(r)].join(',');
  if(positionKey===id)return;
  positionKey=id;
  const a=Math.round(r),b=Math.max(24,Math.min(57,Math.round(r*.42)));
  veil.style.background='radial-gradient(circle at '+Math.round(x)+'px '+Math.round(y)+'px, transparent '+a+'px, rgba(25,20,33,.18) '+(a+b*.36)+'px, rgba(25,20,33,.50) '+(a+b*.79)+'px, rgba(25,20,33,.58) '+(a+b)+'px)'
 }
 function dim(){
  if(positionKey!==''){veil.style.background='';positionKey=''}
 }
 function updateLessonView(){
  const shown=practice;
  salon.classList.toggle('si-coaching',shown);
  veil.hidden=cue.hidden=paneShade.hidden=!shown;
  const finalHint=shown&&floorSeen&&!collapsed()&&!salon.classList.contains('focus');
  pointer.hidden=!finalHint;
  cue.classList.toggle('si-reset-hint',finalHint);
  salon.classList.toggle('si-at-floor',finalHint);
  if(!shown){spotlight=lastCue='';dim();room.stopPreview();return}
  const count=keys.filter(loose).length;
  spotlight=target||highlight?.dataset.tie||'';
  const name=spotlight?t(spotlight):'';
  const caption=finalHint?t(below()?'finishBelow':'finishRight')+'\n'+t('finishInvite'):
    count===4?(waiting?t('falling'):t('cueOpen')):
    pulling?t(room.demonstrating?'cueWatch':'cueDrag',name):
    retry===target&&target&&!missing?t('cueRetry',name):
    (target&&!missing&&nextUp!==target?t('cuePull',name):t(count?'nextCue':'firstCue',name));
  set(cue.firstElementChild,String(Math.min(count+(floorSeen?2:1),6))+' / 6');
  set(cue.lastElementChild,caption);
  if(caption!==lastCue){
   lastCue=caption;
   if(!matchMedia('(prefers-reduced-motion:reduce)').matches)
    cue.animate([{opacity:.36,translate:'0 -6px'},{opacity:1,translate:'0 0'}],{duration:225,easing:'ease-out'})
  }
  if(finalHint)aimAtReset();
  if(!spotlight&&count===4)lightAt(studio.clientWidth*.5,studio.clientHeight*(floorSeen?.555:.58),Math.min(studio.clientHeight,studio.clientWidth)*(floorSeen?.37:.35));
  else if(!pulling&&missing)dim()
 }
 function illuminate(tips,rect,extra=null){
  const points=tips.filter(p=>p.h.action===spotlight).map(p=>[p.x-rect.left,p.y-rect.top]);
  if(!points.length)return dim();
  if(extra)points.push(extra);
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
  const x=(Math.min(...xs)+Math.max(...xs))*.5,y=(Math.min(...ys)+Math.max(...ys))*.5;
  const radius=Math.max(...points.map(([u,v])=>Math.hypot(x-u,y-v)))+36;
  lightAt(x,y,Math.max(Math.min(rect.height*.115,88),radius))
 }
 function changedSize(){
  updateLessonView();revealTask()
 }
 pane.onclick=()=>{
  if(!collapsed())storedScroll=panel.scrollTop;
  salon.classList.toggle('si-folded');updatePane();
  if(!collapsed())panel.scrollTop=storedScroll;
  changedSize();room.resizeGrip()
 };
 new ResizeObserver(()=>{
  if(window.siRoomUI){changedSize();if(room.demonstrating)room.resizeGrip()}
 }).observe(studio);

 function revealTask(){
  if(!practice||guide.open||credits.open||pulling||collapsed())return;
  const item=floorSeen?back:lesson;
  item.scrollIntoView({block:'nearest',inline:'nearest'});
  if(highlight&&highlight!==watch){
   const p=panel.getBoundingClientRect(),b=highlight.getBoundingClientRect();
   if(b.top<p.top+7)panel.scrollTop+=b.top-p.top-10
  }
  aimAtReset()
 }
 function chooseLanguage(lang,save=true){
  locale.choose(lang,save);
  for(const el of salon.querySelectorAll('[data-si-text]'))set(el,t(el.dataset.siText));
  labelTones();
  for(const group of salon.querySelectorAll('.si-langs')){
   aria(group,'language');
   for(const b of group.children)b.setAttribute('aria-pressed',String(b.dataset.lang===lang))
  }
  for(const [id,key] of Object.entries({siPrefs:'panel',studio:'preview',view:'canvas',tieDesk:'knotControls',tieTabs:'choose'}))aria(by(id),key);
  for(const [id,key] of Object.entries({bgBtn:'background',spinBtn:'spin',homeBtn:'home',siClose:'close',hideUI:salon.classList.contains('focus')?'show':'hide'}))title(by(id),key);
  aria(studio.querySelector('.lens'),'frames');aria(studio.querySelector('.orient'),'angles');
  for(const b of studio.querySelectorAll('[data-frame]'))set(b,t(b.dataset.frame));
  for(const b of studio.querySelectorAll('[data-angle]'))set(b,t(({0:'front',45:'angle',90:'side',180:'rear'})[b.dataset.angle]));
  set(by('busy'),t('busy'));set(by('siLoading'),t('loading'));
  set(by('tieOverview'),t('all'));set(by('tieLow'),t('floor'));back.title=t('backNote');
  tabs.dataset.top=t('top');tabs.dataset.bottom=t('bottom');
  updatePane();render();revealTask()
 }
 function statusText(count){
  if(hint)return t(hint);
  if(count===4)return t('both');
  if(loose(topic))return pairFree(topic)?t('released',label(piece(topic))):t('next',label(partner[topic]),label(piece(topic)));
  return t(selected?'pull':'start')
 }
 function showStep(n,heading,note,focus=null,aimAt=null){
  const badge=t('step',n);
  const changed=lesson.dataset.step!==String(n);
  lesson.dataset.step=String(n);
  if(locale.touch){
   const icon=lesson.querySelector('.si-touch'),gesture=aimAt?'swipe':'tap';
   if(icon.dataset.gesture!==gesture)icon.outerHTML=touchIcon(gesture);
   lesson.querySelector('.si-touch').style.display=(focus||aimAt)?'block':'none'
  }else lesson.querySelector('.si-mouse').style.display=aimAt?'block':'none';
  set(step,badge);set(task,heading);set(how,note);
  if(highlight!==focus){
   if(highlight)delete highlight.dataset.coach;
   if(focus&&focus!==watch)focus.dataset.coach='true';
   highlight=focus
  }
  if(target!==aimAt){target=aimAt;arrowEnd=null;missing=false;ring.hidden=arrow.hidden=true}
  if(pulling)arrow.hidden=true;
  const hidden=focus!==watch;
  const resized=hidden!==watch.hidden;
  watch.hidden=hidden;
  if(changed||resized)revealTask()
 }
 function teach(){
  const knot=k=>tabs.querySelector('[data-tie="'+k+'"]');
  const count=keys.filter(loose).length;
  if(floorSeen)return showStep(6,t('retieAll'),t('retieHint'),back);
  if(count===4)return showStep(5,t('seeFeet'),t('falling'));
  // Default to neck, back, then both hips. Honour a deliberate change
  // of location, and use the actual knots to decide what remains.
  const aiming=selected&&selected===topic&&!loose(selected);
  const k=aiming?selected:keys.find(key=>!loose(key));
  const bottom=piece(k)==='bottom';
  const other=loose(partner[k]);
  const heading=t(other?'otherKnot':bottom?'chooseBottom':'chooseTop');
  if(!aiming){
   if(k==='tape'&&loose('neck'))return showStep(count+1,t('nextCue',t(k)),t('backCue'),knot(k));
   const note=t(bottom&&!other&&pairFree('neck')?'toBottom':'pickKnot',t(k));
   return showStep(count+1,heading,note,knot(k))
  }
  if(pulling)return showStep(count+1,t(k),t(room.demonstrating?'watchNow':'pulling'),null,k);
  if(returning(k))return showStep(count+1,t(k),t('short'),null,k);
  if(target===k&&missing)return showStep(count+1,t(k),t('findDot',t(k)),knot(k),k);
  const title=nextUp===k&&count?t('nextCue',t(k)):t(k);
  showStep(count+1,title,t(retry===k?'retryHint':'watchHint'),watch,k)
 }
 function landed(){
  return room.parts.size===2&&Array.from(room.parts.values()).every(part=>part.restOnFloor)
 }
 function render(){
  const count=keys.filter(loose).length;
  set(by('tieTitle').querySelector('b'),count+' / 4 '+t('free'));
  for(const b of locations()){
   const k=b.dataset.tie;set(b,t(k));
   const state=loose(k)?t('opened'):loose(partner[k])?t('remaining'):'';
   b.title=(state?state+' · ':'')+t('aim',label(k));
   b.setAttribute('aria-label',[t(k),t(piece(k)),state].filter(Boolean).join(' · '));
   b.setAttribute('aria-pressed',String(k===selected))
  }
  // Landing, not a click on the optional close-up, opens the last step.
  if(practice&&count===4&&!floorSeen&&landed()){
   floorSeen=true;selected=null;
   if(salon.classList.contains('focus'))by('hideUI').click();
   if(collapsed()){salon.classList.remove('si-folded');updatePane()}
  }
  waiting=practice&&count===4&&!floorSeen;
  by('tieLow').hidden=practice?count!==4||waiting:!keys.some(pairFree);
  copy.hidden=practice;lesson.hidden=!practice;
  set(copy,statusText(count));
  tutorial.setAttribute('aria-expanded',String(practice));
  const icon=practice?'close':'play';
  if(icon!==tutorial.dataset.icon){tutorial.dataset.icon=icon;tutorial.firstElementChild.outerHTML=svg(icon)}
  set(tutorial.lastElementChild,t(practice?'stop':'tutorial'));
  by('siTry').hidden=practice;
  if(practice)teach();
  else{
   if(highlight)delete highlight.dataset.coach;
   highlight=target=arrowEnd=null;missing=false;ring.hidden=arrow.hidden=true
  }
  updateLessonView()
 }
 function toggleLesson(){
  dismiss();
  if(practice)room.stopExample();
  else{
   // Start both entry points from the same tied outfit, including a
   // mid-fall garment, a cancelled grab, or a previous visit to the floor.
   room.startLesson();
   selected=null;pulling=false;hint=''
  }
  nextUp=retry=null;practice=!practice;floorSeen=false;render();
  if(practice)room.previewKnot('neck');
  revealTask()
 }
 function clearFocus(){
  room.stopPreview();room.stopExample();
  selected=nextUp=retry=null;
  if(!practice)floorSeen=false;
  if(hint==='restored')hint='';
  render()
 }
 for(const b of salon.querySelectorAll('.si-langs button'))b.onclick=()=>chooseLanguage(b.dataset.lang);
 by('siHelp').onclick=()=>{
  guide.showModal();guide.querySelector('.si-scroll').scrollTop=0
 };
 by('siClose').onclick=by('siDismiss').onclick=()=>guide.close();
 guide.addEventListener('close',revealTask);
 credits.addEventListener('close',revealTask);
 window.addEventListener('resize',revealTask);
 guide.addEventListener('click',e=>{
  if(e.target!==guide)return;
  const r=guide.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)guide.close()
 });
 by('siTry').onclick=()=>{guide.close();tutorial.focus();if(!practice)toggleLesson()};
 tutorial.onclick=toggleLesson;
 watch.onclick=()=>{
  if(practice&&target&&!missing&&arrowEnd!==null)room.runExample(target,arrowEnd)
 };
 tabs.addEventListener('click',e=>{
  const b=e.target.closest('[data-tie]');
  if(!b||room.arming!==null)return;
  dismiss();selected=b.dataset.tie;nextUp=retry=null;
  if(!keys.every(loose))floorSeen=false;
  render();revealTask()
 });
 by('tieLow').addEventListener('click',()=>{
  room.stopPreview();
  selected=null;render();
  revealTask()
 });
 let ending=false;
 back.addEventListener('click',()=>{ending=practice&&keys.every(loose)},true);
 back.addEventListener('click',()=>{
  const done=practice&&(ending||floorSeen);ending=false;
  selected=nextUp=retry=null;floorSeen=false;
  if(done){practice=false;room.faceFront()}
  render();
  if(done){tutorial.focus({preventScroll:true});celebrate()}
  else{
   if(practice)room.previewKnot('neck');
   revealTask()
  }
 });
 for(const b of studio.querySelectorAll('[data-frame],[data-angle],#homeBtn'))b.addEventListener('click',clearFocus);
 by('tieOverview').addEventListener('click',clearFocus);by('view').addEventListener('dblclick',clearFocus);
 window.addEventListener('keydown',e=>{
  if(guide.open||credits.open){e.stopImmediatePropagation();return}
  if(['ArrowRight','ArrowLeft'].includes(e.key)&&e.target.name!=='siTone'){e.stopImmediatePropagation();e.preventDefault()}
  if(!e.altKey&&!e.metaKey&&!e.ctrlKey&&/^[0-5]$/.test(e.key)&&!/SELECT|INPUT|TEXTAREA/.test(e.target.tagName))clearFocus()
 },true);
 window.siRoomUI={
  arrive(key){
   if(practice){selected=nextUp=key;retry=null}
  },
  describe(id,message,active){
   // Only the strand solver can finish a step. Lifting a finger or
   // taking over an example leaves the current step open for another try.
   const released=practice&&pulling&&!active&&id===topic;
   const completed=released&&loose(id);
   topic=id;hint=message;pulling=active;
   if(active){
    dismiss();selected=id;floorSeen=false;nextUp=retry=null;missing=false
   }else if(completed){
    selected=nextUp=retry=null
   }else if(released&&returning(id)){
    retry=id;ring.hidden=arrow.hidden=true
   }
   render();
   if(completed)room.previewKnot(spotlight||null)
  },
  get paused(){return guide.open||credits.open},
  get previewing(){return practice&&!target&&!!spotlight&&!pulling},
  spot(tips,rect){illuminate(tips,rect)},
  get waiting(){return waiting},
  checkLanding(){if(waiting&&landed()){render();revealTask()}},
  get guiding(){return practice&&!!target&&!pulling&&!returning(target)},
  dragMark(x,y){if(practice&&pulling&&target){followTip(x,y);lightAt(x,y,69)}},
  aim(tips,centre,rect,box){
   // Match the direction and distance used by catchTip/drag. Pick the end
   // with the most space so the arrow is also usable near a screen edge.
   const span=Math.min(117,Math.max(49,box.height*.114))+6;
   let best=null,margin=-Infinity;
   for(const tip of tips){
    if(tip.h.action!==target)continue;
    const angle=Math.atan2(tip.y-box.top-(1-centre.y)*box.height*.5,tip.x-box.left-(1+centre.x)*box.width*.5);
    const x=tip.x+span*Math.cos(angle),y=tip.y+span*Math.sin(angle);
    const space=Math.min(x-box.left,box.right-x,y-box.top,box.bottom-y,tip.x-box.left,box.right-tip.x,tip.y-box.top,box.bottom-tip.y);
    // Keep the same end during idle movement while the full pull still fits.
    const prefer=tip.s===arrowEnd&&space>10;
    if(prefer||space>margin){margin=space;best={x:tip.x-rect.left,y:tip.y-rect.top,angle,s:tip.s}}
    if(prefer)break
   }
   const unseen=!best||margin<0;
   if(unseen!==missing){missing=unseen;teach();updateLessonView()}
   if(arrow.hidden!==unseen)arrow.hidden=unseen;
   if(unseen&&!ring.hidden)ring.hidden=true;
   if(best&&!unseen){
    arrowEnd=best.s;
    illuminate(tips,rect,[best.x+span*Math.cos(best.angle),best.y+span*Math.sin(best.angle)]);
    followTip(best.x,best.y);
    arrow.style.transform='translate3d('+best.x.toFixed(2)+'px,'+(best.y-16).toFixed(2)+'px,0) rotate('+best.angle.toFixed(4)+'rad) scale('+(span/111).toFixed(4)+')'
   }
  }
 };
 chooseLanguage(locale.lang,false)
v.reshape();frame('all',true);orient(0,true);v.draw()
}
