const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const base=process.env.TEST_URL||'http://127.0.0.1:8385/fliptape-pages/';
const file=name=>path.resolve(__dirname,'./demo-'+name+'.mp3');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 try{
 for(const [width,height] of [[360,800],[864,900],[900,480]]){
  const c=await b.newContext({viewport:{width,height},isMobile:width<400,hasTouch:width<400});const p=await c.newPage();p.setDefaultTimeout(6000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const btn=(name)=>p.getByRole('button',{name,exact:true});const text=s=>p.locator(s).textContent();const audio=()=>p.locator('#audio').evaluate(a=>({time:a.currentTime,duration:a.duration,src:a.currentSrc,paused:a.paused}));
  const menu=()=>btn('스킨 및 음악 폴더 메뉴').click();
  const music=async()=>{if(!await p.locator('#console').isVisible())await menu();await btn('음악 폴더').click();};
  const skin=async name=>{if(!await p.locator('#console').isVisible())await menu();await btn('스킨').click();await btn(name).click();};
  await p.goto(base);
  assert.ok(await p.locator('#deck').isVisible());
  assert.equal(await btn('샘플 테이프').isVisible(),false);
  assert.ok(await p.evaluate(()=>Math.abs(document.querySelector('#deck').getBoundingClientRect().height-innerHeight)<2));
  const tape=await p.locator('.cassette').boundingBox();assert.ok(tape.height>tape.width*.95);

  await p.waitForFunction(()=>navigator.serviceWorker.controller!==null);
  await music();await btn('샘플 테이프').click();
  await btn('재생').click();await p.waitForFunction(()=>!document.querySelector('audio').paused&&document.querySelector('audio').duration>0);
  assert.match(await text('#nowTitle'),/Amber/);const snap=await audio();
  await skin('클릭휠 클래식');assert.equal((await audio()).src,snap.src);assert.equal((await audio()).paused,false);
  await btn('MENU').click();assert.equal(await text('#screenMode'),'MENU');
  const w=p.locator('#wheel');await w.scrollIntoViewIfNeeded();
  const r=await w.boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2,rad=r.width*.36;
  await p.mouse.move(x+rad*Math.cos(-2.4),y+rad*Math.sin(-2.4));await p.mouse.down();
  for(const a of [-2.34,-2.28,-2.20,-2.14])await p.mouse.move(x+rad*Math.cos(a),y+rad*Math.sin(a));
  await p.mouse.up();
  assert.match(await text('#wheelList [aria-current=true]'),/모든 곡/);
  await btn('선택').click();assert.equal(await text('#screenMode'),'SONGS');
  await p.locator('#wheelTop').press('ArrowDown');assert.match(await text('#wheelList [aria-current=true]'),/Violet/);
  await btn('선택').click();await p.waitForFunction(()=>document.querySelector('#nowTitle').textContent.includes('Violet'));
  await skin('yepp 스타일');assert.match(await text('#nowTitle'),/Violet/);
  assert.equal(await btn('테이프 면 뒤집기').count(),0);
  await skin('신지의 S-DAT');assert.ok(await p.locator('.dat-readout').isVisible());
  assert.equal(await text('#datTrack'),'02');assert.match(await text('#datTime'),/^\d\d:\d\d$/);
  assert.equal(await btn('테이프 면 뒤집기').count(),0);
  if(process.env.SCREENSHOTS)await p.screenshot({path:'/tmp/ft-sdat-'+width+'.png'});
  await skin('카세트 · 세로형');if(process.env.SCREENSHOTS)await p.screenshot({path:'/tmp/ft-tape-'+width+'.png'});
  await btn('테이프 면 뒤집기').click();await p.waitForFunction(()=>document.querySelector('audio').currentSrc.includes('night')&&!document.querySelector('audio').paused);
  assert.equal(await text('#bigSide'),'B');assert.match(await text('#nowTitle'),/Night/);
  await p.waitForFunction(()=>document.querySelector('audio').duration>4);
  await btn('일시정지').click();
  await btn('10초 앞으로 감기').click();await p.waitForFunction(()=>document.querySelector('audio').currentTime>5);
  await btn('10초 뒤로 감기').click();await p.waitForFunction(()=>document.querySelector('audio').currentTime<4);
  await music();await p.locator('#filter').selectOption('playlist');
  await btn('＋ 새 목록').click();await p.getByLabel('재생목록 이름').fill('퇴근길');await btn('만들기').click();
  await p.locator('#fileInput').setInputFiles([file('amber'),file('violet')]);await music();
  await p.getByRole('button',{name:'demo-amber 편집',exact:true}).click();
  await btn('재생목록에 추가').click();await p.getByLabel('표시 제목').fill('따뜻한 출발');
  await p.getByLabel('저장할 복사본 파일명').fill('rename');
  const dl=p.waitForEvent('download');await btn('이 이름으로 복사본 저장').click();
  const download=await dl;assert.equal(download.suggestedFilename(),'rename.mp3');assert.deepEqual(fs.readFileSync(await download.path()),fs.readFileSync(file('amber')));
  await btn('보관함에 저장').click();assert.match(await text('#tracks'),/따뜻한 출발/);
  await p.locator('#filter').selectOption('playlist');assert.match(await text('#tracks'),/따뜻한 출발/);
  await p.getByRole('button',{name:'선택한 파일 커버 편집',exact:true}).click();
  await p.getByLabel('커버 이미지 파일').setInputFiles(path.resolve(__dirname,'./icon-192.png'));await btn('커버 적용').click();
  await p.locator('.album img').waitFor();assert.equal(await p.locator('.album img').count(),1);
  await btn('스킨').click();await btn('내 스킨 · 기억한 폴더 관리').click();await p.getByLabel('새 스킨 이름').fill('나의 카세트');await btn('나만의 스킨 추가').click();assert.equal(await btn('나의 카세트').getAttribute('aria-pressed'),'true');await btn('플레이어로 돌아가기').click();
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await music();await btn('애국가 1절 듣기').click();
  await p.waitForFunction(()=>document.querySelector('audio').currentSrc.includes('demo-anthem.ogg')&&document.querySelector('audio').duration>75&&!document.querySelector('audio').paused);
  const anthemSrc=(await audio()).src;
  const gears=[['Sony WM-EX610 · 카세트','wm-ex610',77.7/109.1,true],['Aiwa HS-PX1000 · 카세트','hs-px1000',76.2/107.5,true],['Samsung yepp YP-T5V','yp-t5v',23/54,false],['Sony D-EJ2000 · CD','d-ej2000',127/133.8,true],['Sony MZ-NE410 · Net MD','mz-ne410',81/74.4,false]];
  for(const [name,id,ratio,remote] of gears){
   await skin(name);
   assert.equal(await p.locator('#deck').getAttribute('data-model'),id);
   assert.equal((await audio()).src,anthemSrc);assert.equal((await audio()).paused,false);
   assert.equal(await p.locator('.hw-remote').count(),Number(remote));
   assert.ok(await p.locator('.hw-lcd').isVisible());
   assert.match(await text('.hw-song'),/애국가/);
   const bounds=await p.locator('.hw-body').boundingBox();
   assert.ok(Math.abs(bounds.width/bounds.height-ratio)<.015,id+" "+JSON.stringify(bounds)+" expected "+ratio);
   assert.ok(bounds.y>=0&&bounds.y+bounds.height<=height+1);
   if(process.env.SCREENSHOTS)await p.screenshot({path:'/tmp/ft3-'+id+'-'+width+'.png'});
  }
  await btn('그룹 및 음악 폴더').click();assert.ok(await btn('샘플 테이프').isVisible());await btn('플레이어로 돌아가기').click();
  await btn('뚜껑 열기').click();assert.ok(await p.locator('.hw-mini').isVisible());assert.equal((await audio()).paused,true);
  await btn('뚜껑 닫기').click();assert.equal(await p.locator('.hw-mini').isVisible(),false);
  await skin('카세트 · 세로형');
  await c.setOffline(true);await p.reload();assert.ok(await p.locator('#deck').isVisible());await music();await btn('애국가 1절 듣기').click();await p.waitForFunction(()=>document.querySelector('audio').duration>75&&!document.querySelector('audio').paused);await btn('정지').click();await music();await btn('샘플 테이프').click();await music();await p.locator('#tracks .track-main').first().click();await p.waitForFunction(()=>document.querySelector('audio').currentSrc.includes('demo-amber')&&!document.querySelector('audio').paused);
  assert.deepEqual(errors,[]);await c.close();console.log('PASS '+width+'px: file playback, skins, wheel drag, tape sides, seek, renamed copy, playlist, cover, offline audio');
 }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
