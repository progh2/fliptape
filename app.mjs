import {mountHardware,setLid,updateHardware,setHardwareTime} from './heritage.mjs?v=4';
import {audioPattern,natural,withoutExtension,format,tapeSides,drawShuffle,wrappedAngle,safeName,templates,normalizeSkin,imageType,readMP3Tags} from './core.mjs?v=4';
import {stored,remember} from './db.mjs';
const $=id=>document.getElementById(id);
const consolePanel=$('console');
const audio=$('audio'),deck=$('deck'),modal=$('modal'),content=$('modalContent');
const state={roots:[],albums:new Map(),tracks:new Map(),tags:new Map(),active:'',selected:'',queue:[],wheelView:'now',wheelIndex:0,source:'',load:0,reverse:false,importing:false};
let pref={skin:'tape',custom:[],edits:{},covers:{},favorites:[],lists:[],playlist:'',repeat:0,shuffle:false,autoreverse:true,volume:1,pos:null,queue:[]};
let windTimer,noticeTimer,installEvent,coverUrls=new Map(),persistent=true;
const safeObject=o=>o&&typeof o==='object'&&!Array.isArray(o)?o:{};
const getMeta=t=>pref.edits[t.id]??{};
const title=t=>getMeta(t).title||state.tags.get(t.id)?.title||withoutExtension(t.name);
const artist=t=>getMeta(t).artist??state.tags.get(t.id)?.artist??'';
const album=t=>state.albums.get(t?.album);
const current=()=>state.tracks.get(state.active);
const blob=t=>t.file?Promise.resolve(t.file):t.handle?.getFile()??fetch(t.demo).then(r=>{if(!r.ok)throw Error('샘플을 불러오지 못했어요.');return r.blob();});
function el(tag,props={},...children){
 const n=document.createElement(tag);
 for(const [k,v] of Object.entries(props))if(v!=null){
  if(k==='class')n.className=v;else if(k==='on')n.addEventListener('click',v);else n.setAttribute(k,v);
 }
 n.append(...children.filter(x=>x!=null));return n;
}
function inform(s,duration=5100){
 $('notice').textContent=s;clearTimeout(noticeTimer);
 if(duration)noticeTimer=setTimeout(()=>{$('notice').textContent='';},duration);
}
function save(){
 void remember('prefs',{...pref,queue:state.queue}).catch(()=>{if(persistent)inform('이 브라우저가 설정 저장을 허용하지 않아요.');persistent=false;});
}
function position(){if(state.active&&audio.currentSrc){pref.pos={id:state.active,time:audio.currentTime||0};save();}}
function urlOf(key,img){
 const hit=coverUrls.get(key);if(hit?.img===img)return hit.url;
 if(hit)URL.revokeObjectURL(hit.url);
 if(!img){coverUrls.delete(key);return '';}
 const url=URL.createObjectURL(img);coverUrls.set(key,{img,url});return url;
}
const albumArt=a=>a?pref.covers[a.id]||a.folderArt||a.embedded:null;
const artNode=(key,img)=>img?el('img',{src:urlOf(key,img),alt:''}):null;
const currArt=t=>pref.covers[t?.album]||state.tags.get(t?.id)?.cover||albumArt(album(t));
const layout=()=>deck.dataset.layout;
const skinById=id=>templates[id]??pref.custom.find(x=>x.id===id);
function applySkin(id){
 const skin=skinById(id)??templates.tape,base=templates[skin.layout]??templates.tape;
 pref.skin=skin.id;deck.dataset.skin=skin.id;deck.dataset.layout=skin.layout;
 const model=skin.model??(['cd','md'].includes(skin.layout)?base.model:'');
 deck.dataset.model=model;$('hardware').hidden=!model;
 mountHardware($('hardware'),model);
 for(const [k,p] of [['shell','--shell'],['display','--display'],['accent','--skin'],['wheel','--wheel']]){
  if(skin[k])deck.style.setProperty(p,skin[k]);else deck.style.removeProperty(p);
 }
 $('deckLabel').replaceChildren((skin.label||base.label)+' ',el('b',{},skin.serial||base.serial));
 $('deckSerial').textContent=skin.sub||base.sub;
 $('deckFeature').textContent=({tape:'AUTO REVERSE',sdat:'DIGITAL AUDIO',yepp:'MP3 / WMA'})[skin.layout]??'';
 state.wheelView='now';state.wheelIndex=0;
 renderSkins();renderPlayer();save();
}
function renderSkins(){
 $('themes').replaceChildren(...[...Object.values(templates),...pref.custom].map(s=>el('button',{'aria-pressed':String(s.id===pref.skin),on:()=>{applySkin(s.id);consolePanel.close();}},s.name)));
}
const sortedAlbums=()=>[...state.albums.values()].sort((a,b)=>natural(a.name,b.name)||natural(a.path,b.path));
const trackOrder=(a,b)=>natural(a.name,b.name);
function addTracks(root,entries){
 const touched=new Set();
 for(const [path,source] of entries){
  const names=path.split('/'), name=names.pop();
  if(!name||!audioPattern.test(name))continue;
  const folder=names.join('/'), id=root.id+'/'+folder, tid=root.id+'/'+path;
  let item=state.albums.get(id);
  if(!item){item={id,name:names.at(-1)||root.name,path:root.name+(folder?'/'+folder:''),tracks:[]};state.albums.set(id,item);}
  if(!state.tracks.has(tid))item.tracks.push(tid);
  state.tracks.set(tid,{...source,id:tid,name,path,album:id});
  touched.add(item);
 }
 for(const a of touched)a.tracks.sort((x,y)=>trackOrder(state.tracks.get(x),state.tracks.get(y)));
 if(!state.selected||!state.albums.has(state.selected))state.selected=sortedAlbums()[0]?.id??'';
 return [...touched];
}
function removeRoot(root){
 const prefix=root.id+'/';
 for(const k of state.tracks.keys())if(k.startsWith(prefix)){state.tracks.delete(k);state.tags.delete(k);}
 for(const k of state.albums.keys())if(k.startsWith(prefix))state.albums.delete(k);
 for(const [k] of coverUrls)if(k.includes(prefix))urlOf(k,null);
}
const coverPattern=/^(?:cover|folder|front|album)\.(?:jpg|jpeg|png|webp|gif)$/i;
async function* scan(dir,prefix=''){
 for await(const [name,h] of dir.entries()){
  const p=prefix+name;
  if(h.kind==='directory')yield*scan(h,p+'/');
  else if(audioPattern.test(name)||coverPattern.test(name))yield [p,{handle:h}];
 }
}
async function loadDirectory(root,{prompt=false}={}){
 let access=typeof root.handle.queryPermission==='function'?await root.handle.queryPermission({mode:'read'}):'granted';
 if(access!=='granted'&&prompt)access=await root.handle.requestPermission({mode:'read'});
 if(access!=='granted')return false;
 const list=[];for await(const entry of scan(root.handle)){
  list.push(entry);if(list.length>=15000){inform('한 번에 최대 15,000곡을 읽어요. 큰 보관함은 폴더를 나눠 주세요.');break;}
 }
 removeRoot(root);const touched=addTracks(root,list);
 for(const [path,source] of list){
  const items=path.split('/'),name=items.pop();if(!coverPattern.test(name))continue;
  const a=state.albums.get(root.id+'/'+items.join('/'));if(a&&!a.folderCover)a.folderCover=source.handle;
 }
 if(state.active?.startsWith(root.id+'/')&&!state.tracks.has(state.active))stop(true);
 if(!state.queue.length&&touched.length)state.queue=[...touched[0].tracks];
 if(touched.length)void hydrateAlbums(touched);
 else inform(root.name+'에서 재생 가능한 파일을 찾지 못했어요.');
 return true;
}
async function chooseFolder(){
 if(state.importing)return;
 if(typeof window.showDirectoryPicker!=='function'){$('folderInput').click();return;}
 let handle;
 try{handle=await window.showDirectoryPicker({id:'fliptape-music',mode:'read'});}
 catch(e){if(e.name!=='AbortError'){$('folderInput').click();}return;}
 state.importing=true;
 try{
  let root;for(const old of state.roots){if(await old.handle.isSameEntry(handle).catch(()=>false)){root=old;break;}}
  root??={id:crypto.randomUUID(),name:handle.name,handle};
  if(!state.roots.some(x=>x.id===root.id))state.roots.push(root);
  try{await remember('roots',state.roots);}catch{inform('이 브라우저는 폴더를 다음 방문까지 기억하지 못해요.');}
  await loadDirectory(root);
  consolePanel.close();
  state.selected=sortedAlbums().find(a=>a.id.startsWith(root.id+'/'))?.id??state.selected;
  $('filter').value='album';render();
 }catch(e){inform('폴더를 열지 못했어요. 파일 선택으로 다시 시도해 주세요.');}
 finally{state.importing=false;}
}
function fromInputs(files,folders){
 const src=[...files].filter(f=>audioPattern.test(f.name));if(!src.length){inform('재생 가능한 음악 파일이 없어요.');return;}
 const top=folders?src[0].webkitRelativePath.split('/')[0]:'선택한 파일';
 const root={id:'input:'+top,name:top};removeRoot(root);
 const m=new Map();for(const f of src){
  let p=(folders?f.webkitRelativePath.split('/').slice(1).join('/'):'')||f.name;
  if(m.has(p)){let j=2;while(m.has(j+'/'+p))j++;p=j+'/'+p;}m.set(p,{file:f});
 }
 const albums=addTracks(root,m);state.selected=albums[0]?.id??state.selected;$('filter').value='album';
 if(!state.queue.length&&albums[0])state.queue=[...albums[0].tracks];render();void hydrateAlbums(albums);consolePanel.close();
 inform('파일을 열었어요. 이 방식은 앱을 다시 열 때 음악을 다시 선택해야 해요.');
}
async function tagsFor(t){
 if(state.tags.has(t.id))return state.tags.get(t.id);
 if(t.demo)return {};
 let meta={};
 try{if(/\.mp3$/i.test(t.name))meta=await readMP3Tags(await blob(t));}catch{}
 if(state.tracks.get(t.id)!==t)return {};
 state.tags.set(t.id,meta);
 const a=album(t);if(meta.cover&&a&&!a.embedded)a.embedded=meta.cover;
 return meta;
}
async function hydrateAlbums(albums){
 // Bounded background reads; full tags remain available when individual songs play.
 let done=0;for(const a of albums){
  if(done>=120)break;
  if(a.folderCover)try{a.folderArt=await checkedImage(await a.folderCover.getFile());}catch{}
  for(const id of a.tracks.slice(0,2)){const t=state.tracks.get(id);if(t)await tagsFor(t);if(++done>=120)break;}
 }
 renderLibrary();if(!current())renderPlayer();
}
function demo(){
 const root={id:'builtin',name:'FlipTape 데모'};
 if(!state.albums.has(root.id+'/')){
  const entries=[['01 Amber Signal.mp3','amber'],['02 Violet Steps.mp3','violet'],['03 Night Bus.mp3','night'],['04 Dawn Rewind.mp3','dawn']].map(([name,p])=>[name,{demo:'./demo-'+p+'.mp3'}]);
  addTracks(root,entries);
  for(const t of state.albums.get(root.id+'/').tracks)state.tags.set(t,{artist:'FlipTape Lab'});
 }
 state.selected=root.id+'/';$('filter').value='album';render();consolePanel.close();inform('샘플 테이프를 넣었어요. PLAY를 눌러 들어보세요.');
}
function anthem(){
 const root={id:'anthem',name:'애국가 · 2018 오케스트라'};
 if(!state.albums.has('anthem/')){
  addTracks(root,[['애국가 (오케스트라 1절).ogg',{demo:'./demo-anthem.ogg'}]]);
  state.tags.set(state.albums.get('anthem/').tracks[0],{artist:'서울시립교향악단 · 최수열 지휘'});
 }
 state.selected='anthem/';$('filter').value='album';render();consolePanel.close();
 void playTrack(state.albums.get('anthem/').tracks[0]);
}
const SHINJI_TRACKS=[
 {name:'You are the only one',id:'1522819562',track:36},
 {name:'蒼いレジェンド',id:'1522819563',track:37},
];
function shinjiSamples(){
 const preview=el('div',{class:'sdat-preview'});
 const appleUrl=id=>'https://embed.music.apple.com/jp/album/-/1522819435?i='+id;
 const rows=SHINJI_TRACKS.map(({name,id,track})=>el('div',{class:'sdat-row'},
  el('strong',{},name),el('small',{},'미츠이시 코토노 · 《에반게리온 신극장판: 서》 OST #'+track),
  el('div',{class:'modal-actions'},
   action(name+' 미리 듣기',()=>{
    audio.pause();
    preview.replaceChildren(el('iframe',{title:name+' · Apple Music',src:appleUrl(id),allow:'autoplay; encrypted-media',referrerpolicy:'strict-origin-when-cross-origin'}));
   }),
   el('a',{href:'https://music.apple.com/jp/album/-/1522819435?i='+id,target:'_blank',rel:'noopener'},'Apple Music에서 열기'))));
 const local=el('input',{type:'file',accept:'audio/*,.mp3,.m4a,.flac,.ogg,.opus,.aac,.wav',multiple:'',hidden:''});
 local.addEventListener('change',()=>{
  const files=[...local.files].filter(f=>audioPattern.test(f.name));
  if(!files.length)return;
  const root={id:'sdat-local-'+crypto.randomUUID(),name:'신지의 S-DAT · 내 음원'};
  const a=addTracks(root,new Map(files.map(file=>[file.name,{file}])))[0];
  if(!a)return;
  state.selected=a.id;$('filter').value='album';
  modal.close();consolePanel.close();applySkin('sdat');render();
  void playTrack(a.tracks[0],{list:a.tracks});
 });
 modal.addEventListener('close',()=>preview.replaceChildren(),{once:true});
 show('신지의 S-DAT 음악',
  msg('신지가 극중 S-DAT로 듣던 두 곡이에요. 미리 듣기는 Apple Music에서 열리며 인터넷이 필요해요.'),
  ...rows,preview,
  action('내 음원을 S-DAT로 재생',()=>local.click(),'accent'),local,
  msg('내 음원 파일을 열면 신지의 스킨에서 바로 재생돼요. 파일은 업로드하지 않아요.'),
  el('p',{},el('a',{href:'https://www.evangelion.jp/1_0/ost.html',target:'_blank',rel:'noopener'},'공식 OST 수록곡'),
    ' · ',el('a',{href:'https://lnk.to/EVANGELION1-ost',target:'_blank',rel:'noopener'},'다른 공식 감상 서비스')));
}
function activeList(){
 const a=state.albums.get(state.selected),filter=$('filter').value;
 if(filter==='all')return sortedAlbums().flatMap(a=>a.tracks);
 if(filter==='favorite')return pref.favorites.filter(id=>state.tracks.has(id));
 if(filter==='queue')return state.queue.filter(id=>state.tracks.has(id));
 if(filter==='playlist')return (pref.lists.find(p=>p.id===pref.playlist)?.tracks??[]).filter(id=>state.tracks.has(id));
 return a?.tracks??[];
}
function applySearch(ids){const q=$('search').value.trim().toLocaleLowerCase();return q?ids.filter(id=>{const t=state.tracks.get(id);return [title(t),t.name,artist(t),album(t)?.name].some(v=>v?.toLocaleLowerCase().includes(q));}):ids;}
function queueFrom(list,id){
 const valid=[...new Set(list)].filter(k=>state.tracks.has(k));
 if(!valid.includes(id))valid.unshift(id);
 state.queue=pref.shuffle?[id,...drawShuffle(valid.filter(k=>k!==id))]:valid;
}
function syncMedia(t,img){
 if(!('mediaSession' in navigator))return;
 try{navigator.mediaSession.metadata=t&&typeof MediaMetadata==='function'?new MediaMetadata({title:title(t),artist:artist(t),album:album(t)?.name??'',artwork:img?[{src:urlOf('media:'+t.id,img),type:img.type}]:[]}):null;
 navigator.mediaSession.playbackState=!audio.paused?'playing':t?'paused':'none';}catch{}
}
async function playTrack(id,{play=true,seconds=0,list}={}){
 const t=state.tracks.get(id);if(!t)return false;
 if(list)queueFrom(list,id);
 if(state.active===id&&audio.currentSrc){
  if(seconds)jumpTo(seconds);if(play)await resume();return true;
 }
 const old=state.load;
 state.active=id;const ticket=++state.load;state.wheelView='now';state.reverse=false;
 audio.pause();audio.removeAttribute('src');audio.load();
 if(state.source)URL.revokeObjectURL(state.source);
 state.source='';render();
 try {
  if(t.demo)audio.src=new URL(t.demo,location.href).href;
  else {
   const f=await blob(t);if(ticket!==state.load)return false;
   audio.src=state.source=URL.createObjectURL(f);
  }
  if(seconds>0)audio.addEventListener('loadedmetadata',()=>{if(ticket===state.load)jumpTo(seconds);},{once:true});
  if(play)await resume();
  else if(old!==ticket)audio.load();
  void tagsFor(t).then(()=>{if(ticket===state.load){render();syncMedia(t,currArt(t));}});
  return true;
 }catch(e){if(ticket===state.load){stop(true);inform('파일을 읽지 못했어요. 폴더 접근을 다시 허용하거나 파일을 다시 골라 주세요.');}return false;}
}
async function resume(){try{await audio.play();return true;}catch(e){if(e.name!=='AbortError')inform('재생할 수 없어요. 파일 형식이나 폴더 접근을 확인하고 ▶를 다시 눌러 주세요.');return false;}}
function stop(clear=false){
 audio.pause();if(!clear){jumpTo(0);position();return;}
 state.load++;state.active='';audio.removeAttribute('src');audio.load();if(state.source)URL.revokeObjectURL(state.source);state.source='';render();
}
function togglePlay(){
 if(state.active&&audio.getAttribute('src')){if(audio.paused)void resume();else audio.pause();return;}
 const list=applySearch(activeList()),id=list[0]??state.queue.find(x=>state.tracks.has(x));
 if(!id){inform('음악 폴더를 열거나 샘플 테이프를 선택하세요.');return;}
 void playTrack(id,{list:list.length?list:state.queue});
}
function jumpTo(v){if(Number.isFinite(audio.duration)&&audio.duration>0)audio.currentTime=Math.max(0,Math.min(v,Math.max(0,audio.duration-.04)));}
function skip(dir,ended=false){
 const t=current();if(!t){if(!ended)togglePlay();return;}
 if(ended&&pref.repeat===2){jumpTo(0);void resume();return;}
 if(dir<0&&audio.currentTime>3){jumpTo(0);return;}
 const queue=state.queue.filter(k=>state.tracks.has(k));
 let list=queue.includes(t.id)?queue:album(t)?.tracks??[t.id];
 let switchTo=[];
 if(layout()==='tape'&&!pref.shuffle&&album(t)&&ended){
  const [a,b]=tapeSides(album(t).tracks);
  if(b.length&&a.at(-1)===t.id&&b.some(id=>list.includes(id))){
   if(!pref.autoreverse){inform('A면 끝. REVERSE로 B면을 재생하세요.');return;}
   switchTo=b.filter(id=>list.includes(id));
  }
 }
 const i=list.indexOf(t.id), dest=switchTo[0]??list[i+dir]??(pref.repeat===1?(dir===1?list[0]:list.at(-1)):undefined);
 if(dest&&dest!==t.id){void playTrack(dest,{play:ended||!audio.paused});}
 else if(dest===t.id&&pref.repeat===1){jumpTo(0);if(ended)void resume();}
 else if(!ended)inform(dir>0?'다음 곡이 없어요.':'이전 곡이 없어요.');
}
function wind(dir){
 if(!current()){inform('먼저 재생할 곡을 골라 주세요.');return;}
 jumpTo(audio.currentTime+dir*10);
 deck.dataset.wind=dir>0?'ff':'rw';deck.classList.add('winding');clearTimeout(windTimer);
 windTimer=setTimeout(()=>{deck.classList.remove('winding');delete deck.dataset.wind;},480);
}
function flip(){
 const t=current(),a=album(t)??state.albums.get(state.selected);
 if(!a)return inform('뒤집을 테이프를 먼저 골라 주세요.');
 const [s1,s2]=tapeSides(a.tracks);if(!s2.length)return inform('이 테이프에는 A면만 있어요.');
 const target=s2.includes(t?.id)?s1:s2;
 void playTrack(target[0],{list:a.tracks});
 inform((target===s1?'A':'B')+'면으로 뒤집었어요.');
}
function wheelItems(){
 const albumIds=sortedAlbums().map(a=>a.id);
 if(state.wheelView==='home')return [
  ['보관함',()=>openWheel('albums')],['모든 곡',()=>openWheel('all')],['즐겨찾기',()=>openWheel('favorites')],['재생 대기열',()=>openWheel('queue')],['지금 재생 중',()=>openWheel('now')]
 ];
 if(state.wheelView==='albums')return albumIds.map(id=>[state.albums.get(id).name,()=>{state.selected=id;$('filter').value='album';renderLibrary();openWheel('tracks');}]);
 const ids=state.wheelView==='favorites'?pref.favorites:state.wheelView==='queue'?state.queue:state.wheelView==='all'?sortedAlbums().flatMap(a=>a.tracks):state.albums.get(state.selected)?.tracks??[];
 const usable=ids.filter(id=>state.tracks.has(id));
 return usable.map(id=>[title(state.tracks.get(id)),()=>void playTrack(id,{list:usable})]);
}
function openWheel(v){state.wheelView=v;state.wheelIndex=0;renderPlayer();}
function wheelStep(steps){
 if(state.wheelView==='now'){openWheel('home');}
 else{
  const n=wheelItems().length;
  if(n){state.wheelIndex=Math.max(0,Math.min(n-1,state.wheelIndex+steps));renderWheel();}
 }
}
function renderWheel(){
 const items=wheelItems();const p=state.wheelIndex=Math.max(0,Math.min(items.length-1,state.wheelIndex));
 const start=Math.max(0,Math.min(p-2,items.length-5));
 $('wheelList').replaceChildren(...(items.length?items.slice(start,start+5).map(([name,run],i)=>el('li',{},el('button',{'aria-current':String(p===i+start),on:run},name))):[el('li',{},'표시할 항목 없음')]));
}
function renderPlayer(){
 const t=current(),a=album(t)??state.albums.get(state.selected),cover=currArt(t),tapeCover=albumArt(a);
 const [sideA,sideB]=tapeSides(a?.tracks??[]),side=t&&sideB.includes(t.id)?'B':'A';
 deck.dataset.side=side;
 deck.classList.toggle('playing',!audio.paused);$('playState').textContent=audio.paused?(t?'PAUSED':'STANDBY'):'PLAYING';
 $('tapeName').textContent=a?.name??'NO TAPE';$('tapeSide').textContent='SIDE '+side+' · '+(a?.tracks.length??0)+' TRACKS';$('bigSide').textContent=side;
 $('tapeCover').replaceChildren(...(tapeCover?[artNode('tape',tapeCover)]:[]));if(!tapeCover)urlOf('tape',null);
 $('nowCover').replaceChildren(cover?artNode('current',cover):'♫');if(!cover)urlOf('current',null);
 $('nowTitle').textContent=t?title(t):'재생할 곡을 골라 주세요';$('nowInfo').textContent=t?[artist(t),a?.name].filter(Boolean).join(' · '):'LOCAL AUDIO · 대기 중';
 $('nowTitle').title=t?t.name:'';
 $('screenCount').textContent=(t?String((a?.tracks.indexOf(t.id)??-1)+1).padStart(2,'0'):'00')+' / '+String(a?.tracks.length??0).padStart(2,'0');
 const wheelOpen=layout()==='wheel'&&state.wheelView!=='now';
 $('screenMode').textContent=wheelOpen?({home:'MENU',albums:'ALBUMS',tracks:'SONGS',all:'SONGS',favorites:'FAVORITES',queue:'UP NEXT'}[state.wheelView]??'MENU'):'NOW PLAYING';
 $('now').hidden=wheelOpen;$('progress').hidden=wheelOpen;$('wheelMenu').hidden=!wheelOpen;if(wheelOpen)renderWheel();
 for(const b of deck.querySelectorAll('[data-act=play]:not(.hw-key)')){
  b.setAttribute('aria-label',audio.paused?'재생':'일시정지');b.querySelector('b').textContent=b.classList.contains('w-bottom')?'▶︎‖':audio.paused?'▶︎':'❚❚';b.querySelector('small').textContent=audio.paused?'PLAY':'PAUSE';
 }
 $('shuffle').setAttribute('aria-pressed',String(pref.shuffle));$('repeat').textContent=['반복 꺼짐','전체 반복','한 곡 반복'][pref.repeat]??'반복 꺼짐';
 updateHardware({title:t?title(t):'',album:a?.name,index:t?(a?.tracks.indexOf(t.id)??-1)+1:0,side,playing:!audio.paused,time:format(audio.currentTime)});
 $('datTrack').textContent=t?String((a?.tracks.indexOf(t.id)??-1)+1).padStart(2,'0'):'00';
 const fav=Boolean(t&&pref.favorites.includes(t.id));$('favorite').setAttribute('aria-pressed',String(fav));$('favorite').textContent=fav?'★':'☆';
 $('rescan').hidden=!state.roots.length;timeUI();
}
function renderLibrary(){
 const albums=sortedAlbums(),given=$('filter').value,all=applySearch(activeList());
 $('libraryCount').textContent=state.tracks.size+'곡';
 $('albums').replaceChildren(...albums.map(a=>el('div',{class:'album'},el('button',{class:'album-main','aria-pressed':String(a.id===state.selected),title:a.path,on:()=>{
  state.selected=a.id;$('filter').value='album';render();
 }},artNode('album:'+a.id,albumArt(a))??el('span',{'aria-hidden':'true'},'▣'),el('div',{},el('strong',{},a.name),el('small',{},a.tracks.length+'곡 · '+(tapeSides(a.tracks)[1].length?'A/B':'A')))),el('button',{class:'edit','aria-label':a.name+' 커버 편집',on:()=>editAlbum(a)},'✎'))));
 const field=$('playlistSelect');$('playlistTools').hidden=given!=='playlist';
 field.replaceChildren(...(pref.lists.length?pref.lists.map(p=>el('option',{value:p.id},p.name)):[el('option',{value:''},'재생목록 없음')]));
 field.value=pref.playlist||pref.lists[0]?.id||'';
 $('playlistDelete').disabled=!field.value;
 const fragment=document.createDocumentFragment();
 const shortlist=all.slice(0,400);
 for(const [i,id] of shortlist.entries()){
  const t=state.tracks.get(id),f=pref.favorites.includes(id);
  fragment.append(el('li',{class:'track'+(id===state.active?' current':'')},el('button',{class:'track-main',title:t.name,on:()=>{consolePanel.close();void playTrack(id,{list:all});}},el('span',{},id===state.active?'▶':String(i+1).padStart(2,'0')),el('div',{},el('strong',{},title(t)),el('small',{},artist(t)||t.name))),el('button',{'aria-label':title(t)+' 즐겨찾기','aria-pressed':String(f),on:()=>favorite(id)},f?'★':'☆'),el('button',{'aria-label':title(t)+' 편집',on:()=>editTrack(t)},'⋯')));
 }
 if(!shortlist.length)fragment.append(el('li',{class:'empty'},albums.length?'이 목록에 곡이 없어요. 검색어나 보기 설정을 바꿔 보세요.':'음악 폴더를 열거나 샘플 테이프를 넣어 보세요.'));
 if(all.length>shortlist.length)fragment.append(el('li',{class:'empty'},'표시 '+shortlist.length+' / '+all.length+'곡 · 검색으로 좁혀 보세요. 대기열에는 목록 전체가 들어가요.'));
 $('tracks').replaceChildren(fragment);
}
function render(){renderPlayer();renderLibrary();}
function timeUI(){
 const seeking=$('seek');
 if(document.activeElement!==seeking||!seeking.matches(':active'))seeking.value=Number.isFinite(audio.currentTime)?audio.currentTime:0;
 seeking.max=Number.isFinite(audio.duration)?audio.duration:0;seeking.disabled=!(audio.duration>0);
 setHardwareTime(format(audio.currentTime));
 $('datTime').textContent=format(audio.currentTime).padStart(5,'0');
 $('elapsed').textContent=format(audio.currentTime);$('duration').textContent=format(audio.duration);
}
function favorite(id){
 if(!id)return;
 const set=new Set(pref.favorites);if(set.has(id))set.delete(id);else set.add(id);
 pref.favorites=[...set];save();render();
}
const show=(heading,...parts)=>{content.replaceChildren(el('h2',{},heading),...parts);if(!modal.open)modal.showModal();};
const msg=s=>el('p',{},s);
const field=(name,v='',attrs={})=>el('label',{},name,el('input',{value:v,...attrs}));
const action=(name,run,cl)=>el('button',{type:'button',class:cl,on:run},name);
const errOut=()=>el('p',{role:'alert'});
function editTrack(t){
 const form=el('form'),result=errOut(),extension=t.name.match(/\.[^./]+$/)?.[0]??'';
 const edit=getMeta(t),name=field('표시 제목',title(t),{name:'title',maxlength:150,required:''});
 const person=field('아티스트',artist(t),{name:'artist',maxlength:150});
 const filename=field('저장할 복사본 파일명',edit.filename||withoutExtension(t.name),{name:'filename',maxlength:140});
 const submit=el('button',{class:'accent',type:'submit'},'보관함에 저장');
 const download=action('이 이름으로 복사본 저장',async()=>{
  try{
   if(t.demo)throw Error('샘플 대신 직접 연 파일을 선택해 주세요.');
   const v=new FormData(form),newName=safeName(v.get('filename'),t.name);
   const f=await blob(t),a=el('a',{href:URL.createObjectURL(f),download:newName});
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),45000);
   result.textContent='복사본 다운로드를 요청했어요. 원본은 그대로예요.';
  }catch(e){result.textContent=e.message;}
 });
 const list=el('select',{'aria-label':'곡을 추가할 재생목록'},...pref.lists.map(p=>el('option',{value:p.id},p.name)));
 const more=el('div',{class:'modal-actions'},action(state.queue.includes(t.id)?'대기열에서 빼기':'대기열에 추가',()=>{
  state.queue=state.queue.includes(t.id)?state.queue.filter(x=>x!==t.id):[...state.queue,t.id];modal.close();render();
 }),...($('filter').value==='queue'?[-1,1].map(dir=>action(dir<0?'위로':'아래로',()=>{
  const i=state.queue.indexOf(t.id),j=i+dir;if(i>=0&&j>=0&&j<state.queue.length)[state.queue[i],state.queue[j]]=[state.queue[j],state.queue[i]];modal.close();render();
 })):[]),...(pref.lists.length?[list,action('재생목록에 추가',()=>{
  const p=pref.lists.find(p=>p.id===list.value);
  if(p&&!p.tracks.includes(t.id)){p.tracks.push(t.id);save();result.textContent=p.name+'에 추가했어요.';}
 }),...($('filter').value==='playlist'?[action('현재 재생목록에서 빼기',()=>{
  const p=pref.lists.find(p=>p.id===pref.playlist);
  if(p){p.tracks=p.tracks.filter(id=>id!==t.id);save();modal.close();render();}
 })]:[])]:[]));
 form.append(msg('원본: '+t.name),name,person,filename,msg('제목과 아티스트 수정은 이 앱에만 적용돼요. '+extension+' 복사본을 저장해도 원본 파일과 MP3 태그는 바뀌지 않아요.'),el('div',{class:'modal-actions'},submit,download),more,result);
 form.addEventListener('submit',ev=>{
  ev.preventDefault();const v=new FormData(form);
  const name=String(v.get('title')).trim();if(!name){result.textContent='제목을 입력해 주세요.';return;}
  pref.edits[t.id]={title:name,artist:String(v.get('artist')).trim(),filename:String(v.get('filename')).trim()};
  save();modal.close();render();if(t.id===state.active)syncMedia(t,currArt(t));inform('표시 정보를 저장했어요.');
 });
 show('곡 정보 편집',form);
}
async function checkedImage(b){
 if(!b||b.size<12||b.size>5*1024*1024)throw Error('5 MB 이하의 JPG, PNG, GIF 또는 WebP를 선택해 주세요.');
 const type=imageType(new Uint8Array(await b.slice(0,12).arrayBuffer()));
 if(!type)throw Error('JPG, PNG, GIF 또는 WebP만 가져올 수 있어요.');
 const img=new Blob([b],{type});
 try{const bm=await createImageBitmap(img);const scale=Math.min(1,384/Math.max(bm.width,bm.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bm.width*scale));canvas.height=Math.max(1,Math.round(bm.height*scale));canvas.getContext('2d').drawImage(bm,0,0,canvas.width,canvas.height);bm.close();return await new Promise(ok=>canvas.toBlob(b=>ok(b??img),'image/webp',.88));}catch{throw Error('이미지를 열 수 없어요. 다른 파일을 선택해 주세요.');}
}
function editAlbum(a){
 const form=el('form'),local=field('커버 이미지 파일','',{type:'file',accept:'image/png,image/jpeg,image/gif,image/webp',name:'art'});
 const outcome=errOut();
 form.append(msg(a.path),msg('MP3에 들어 있는 커버는 자동 표시돼요. 새 커버는 이 앱에만 적용돼요.'),local,el('div',{class:'modal-actions'},el('button',{class:'accent',type:'submit'},'커버 적용'),action('내 커버 지우기',()=>{delete pref.covers[a.id];save();modal.close();render();syncMedia(current(),currArt(current()));})),outcome);
 form.addEventListener('submit',async ev=>{
  ev.preventDefault();const s=form.querySelector('[type=submit]');s.disabled=true;
  try{
   const img=await checkedImage(new FormData(form).get('art'));
   pref.covers[a.id]=img;save();modal.close();render();syncMedia(current(),currArt(current()));inform('폴더 커버를 적용했어요.');
  }catch(e){outcome.textContent=e.message;}finally{s.disabled=false;}
 });
 show('테이프 커버 편집',form);
}
function newPlaylist(){
 const f=el('form'),name=field('재생목록 이름','',{name:'name',maxlength:42,required:''}),alert=errOut();
 f.append(name,el('button',{class:'accent'},'만들기'),alert);
 f.addEventListener('submit',ev=>{
  ev.preventDefault();const n=String(new FormData(f).get('name')).trim();
  if(!n){alert.textContent='이름을 입력하세요.';return;}
  if(pref.lists.length>=50){alert.textContent='목록은 최대 50개까지 만들 수 있어요.';return;}
  const id=crypto.randomUUID();pref.lists.push({id,name:n,tracks:[]});pref.playlist=id;save();modal.close();render();
  inform('곡의 ⋯ 메뉴에서 새 재생목록에 추가할 수 있어요.');
 });
 show('새 재생목록',f);
}
function saveSkin(s){
 if(pref.custom.length>=15)throw Error('내 스킨은 최대 15개까지 만들 수 있어요.');
 const v={...normalizeSkin(s),id:crypto.randomUUID()};pref.custom.push(v);applySkin(v.id);return v;
}
function settings(){
 const form=el('form'),layout=el('select',{name:'layout'},...Object.values(templates).filter(s=>s.id===s.layout).map(s=>el('option',{value:s.layout},s.name)));
 const auto=el('input',{type:'checkbox'});auto.checked=pref.autoreverse;auto.addEventListener('change',()=>{pref.autoreverse=auto.checked;save();});
 const result=errOut();
 const json=el('input',{type:'file',accept:'.json,application/json',hidden:''});
 json.addEventListener('change',async()=>{
  try{const f=json.files[0];if(!f)return;if(f.size>8192)throw Error('8KB 이하의 스킨 JSON만 지원해요.');const skin=saveSkin(JSON.parse(await f.text()));modal.close();inform(skin.name+' 스킨을 추가했어요.');}catch(e){result.textContent=e.message;}finally{json.value='';}
 });
 const custom=skinById(pref.skin), colors=el('div',{class:'skin-colors'},...[
 ['기기 색','shell','#a49b86'],['화면 색','display','#ccd3a0'],['버튼 색','accent','#ffb848'],['휠 색','wheel','#e3e4df']
 ].map(([k,n,v])=>field(k,v,{type:'color',name:n})));
 function colorsFor(s){
  const palettes={tape:['#a49b86','#ccd3a0','#f5a63a','#e3e4df'],wheel:['#e6e6df','#dfebf4','#3276a7','#e3e4df'],yepp:['#404951','#a5dc97','#a0e7b0','#e3e4df'],sdat:['#343b55','#bac6bd','#d4d9df','#b8beca'],cd:['#c8c9ca','#c0c7a5','#909599','#bbbfc3'],md:['#33363f','#b8bd9c','#b4b5b8','#8a8d93']};
  for(const [i,n] of ['shell','display','accent','wheel'].entries())form.elements[n].value=s?.[n]??palettes[s?.layout??layout.value][i];
 }
 layout.addEventListener('change',()=>colorsFor({layout:layout.value}));
 const activeCustom=pref.custom.find(x=>x.id===pref.skin);
 const remove=action('현재 내 스킨 삭제',()=>{
  const id=pref.skin;pref.custom=pref.custom.filter(x=>x.id!==id);applySkin('tape');modal.close();
 });
 const share=action('현재 스킨 JSON 저장',()=>{
  const {id,...data}=skinById(pref.skin);const link=el('a',{href:URL.createObjectURL(new Blob([JSON.stringify({schema:1,...data},null,2)],{type:'application/json'})),download:safeName(data.name,'skin.json')});document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),12000);
 });
 form.append(el('label',{},auto,' 카세트 A면이 끝나면 B면 자동 재생'),msg('스킨은 색과 기기 이름만 꾸미는 JSON이에요. 음악이나 실행 코드는 포함하지 않아요.'),el('label',{},'기본 형태',layout),field('새 스킨 이름','',{name:'name',maxlength:23}),field('기기 각인 텍스트','',{name:'label',maxlength:23}),colors,el('div',{class:'modal-actions'},el('button',{class:'accent',type:'submit'},'나만의 스킨 추가'),action('스킨 JSON 열기',()=>json.click()),share,...(activeCustom?[remove]:[])),json,result);
 layout.value=custom?.layout??'tape';colorsFor(custom);
 form.addEventListener('submit',ev=>{ev.preventDefault();try{const skin=saveSkin(Object.fromEntries(new FormData(form)));modal.close();inform(skin.name+' 스킨을 추가했어요.');}catch(e){result.textContent=e.message;}});
 const rootList=el('div',{},...state.roots.map(r=>el('div',{class:'root-row'},el('span',{},r.name),action('연결 해제',async()=>{
  const pending=state.roots.filter(x=>x.id!==r.id);
  try{await remember('roots',pending);}catch{inform('폴더 설정을 지우지 못했어요.');return;}
  state.roots=pending;
  if(state.active.startsWith(r.id+'/'))stop(true);
  removeRoot(r);state.queue=state.queue.filter(x=>state.tracks.has(x));if(!state.albums.has(state.selected))state.selected=sortedAlbums()[0]?.id??'';render();settings();
 }))));
 show('재생과 스킨 설정',form,...(state.roots.length?[msg('기억한 음악 폴더 · 연결 해제는 원본을 지우지 않아요.'),rootList]:[]));
}
function help(){
 const anthemCredit=el('p',{},'애국가 (2018 오케스트라 1절) · 안익태, 박인영, 최수열, 서울시립교향악단. ',
  el('a',{href:'https://gongu.copyright.or.kr/gongu/wrt/wrt/view.do?menuNo=200020&wrtSn=13209173',target:'_blank',rel:'noopener'},'공유마당 원본'),' · ',
  el('a',{href:'https://creativecommons.org/licenses/by/4.0/',target:'_blank',rel:'noopener'},'CC BY 4.0'),' · 위키미디어 보관본을 그대로 사용.');

 show('FlipTape 사용법',
  msg('음악 폴더를 선택하면 음악이 든 하위 폴더도 각각 하나의 테이프로 표시돼요. 이 앱은 음악을 서버에 올리지 않아요.'),
  msg('카세트: REW / FF는 10초 이동, REVERSE는 현재 폴더의 반대 면 첫 곡으로 이동해요. 두 면은 파일명 순으로 반씩 나뉘어요.'),
  msg('클릭휠: MENU를 누른 뒤 휠 둘레를 손가락으로 돌려 선택을 이동하고, 가운데 버튼으로 실행하세요. PC에서는 마우스 드래그와 방향키도 쓸 수 있어요.'),
  msg('안드로이드 Chrome의 메뉴에서 “앱 설치” 또는 “홈 화면에 추가”를 고르세요. 첫 방문 후 인터넷이 없어도 앱을 열 수 있지만, 브라우저가 음악 폴더 접근을 다시 물을 수 있어요. 잠금화면 재생과 다음 곡 전환은 기기 설정과 브라우저에 따라 달라요.'),
  anthemCredit,
  msg('곡의 ⋯에서 표시 제목·아티스트를 편집하거나 새 이름으로 복사본을 받을 수 있어요. 테이프의 연필로 커버를 선택하세요. 음악 원본은 바뀌지 않아요.'));
}
function handleAct(k){
 if(k==='play'){setLid(false);togglePlay();}
 else if(k==='lid'){if(setLid())audio.pause();}
 else if(k==='music'||k==='options'){pane(k);if(!consolePanel.open)consolePanel.showModal();}
 else if(k==='volUp'||k==='volDown'){
  const next=Math.max(0,Math.min(1,Math.round((audio.volume+(k==='volUp'?.1:-.1))*10)/10));
  audio.volume=next;pref.volume=next;$('volume').value=next;save();
  inform('볼륨 '+Math.round(next*100)+'%',1000);
 }
 else if(k==='stop')stop();
 else if(k==='prev')skip(-1);
 else if(k==='next')skip(1);
 else if(k==='ff')wind(1);
 else if(k==='rw')wind(-1);
 else if(k==='reverse')flip();
 else if(k==='menu'){
  const parent={now:'home',home:'now',albums:'home',tracks:'albums',all:'home',favorites:'home',queue:'home'};
  openWheel(parent[state.wheelView]??'home');
 }else if(k==='select'){
  if(state.wheelView==='now')togglePlay();
  else wheelItems()[state.wheelIndex]?.[1]();
 }
}
let gesture,lastDrag=0;
const wheel=$('wheel');
const angle=e=>{const d=wheel.getBoundingClientRect(),x=e.clientX-(d.left+d.width/2),y=e.clientY-(d.top+d.height/2);
 return Math.hypot(x,y)/d.width<.19?null:Math.atan2(y,x);};
wheel.addEventListener('pointerdown',e=>{
 lastDrag=0;
 if(!e.isPrimary||e.button!==0||e.target.closest('.w-center'))return;
 const a=angle(e);if(a===null)return;
 gesture={id:e.pointerId,angle:a,travel:0,drag:false};
});
wheel.addEventListener('pointermove',e=>{
 if(!gesture||gesture.id!==e.pointerId)return;
 const a=angle(e);if(a===null)return;
 gesture.travel+=wrappedAngle(gesture.angle,a);gesture.angle=a;
 const step=.22,n=Math.trunc(gesture.travel/step);
 if(n){
  if(!gesture.drag){gesture.drag=true;wheel.setPointerCapture(e.pointerId);}
  gesture.travel-=step*n;wheelStep(n);
 }
});
for(const type of ['pointerup','pointercancel','lostpointercapture'])wheel.addEventListener(type,e=>{
 if(gesture?.id===e.pointerId){if(gesture.drag)lastDrag=performance.now();gesture=null;}
});
wheel.addEventListener('wheel',e=>{e.preventDefault();wheelStep(e.deltaY>0?1:-1);},{passive:false});
wheel.addEventListener('keydown',e=>{if(['ArrowUp','ArrowLeft','ArrowDown','ArrowRight'].includes(e.key)){e.preventDefault();wheelStep(['ArrowUp','ArrowLeft'].includes(e.key)?-1:1);}});
deck.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]');if(!b)return;
 if(wheel.contains(b)&&lastDrag&&performance.now()-lastDrag<350&&e.detail>0){e.preventDefault();return;}
 handleAct(b.dataset.act);
});
$('choose').onclick=chooseFolder;$('filesButton').onclick=()=>$('fileInput').click();
$('folderInput').onchange=e=>{fromInputs(e.target.files,true);e.target.value='';};
$('fileInput').onchange=e=>{fromInputs(e.target.files,false);e.target.value='';};
$('demo').onclick=demo;
$('anthem').onclick=anthem;
$('shinjiSamples').onclick=shinjiSamples;
$('rescan').onclick=async()=>{
 if(state.importing)return;state.importing=true;
 try{
  const pending=[];let ok=0;
  for(const r of state.roots)try{if(await loadDirectory(r,{prompt:ok===0&&pending.length===0}))ok++;else pending.push(r.name);}catch{pending.push(r.name);}
  render();if(!current())void restorePosition();
  inform(pending.length?'일부 폴더를 열지 못했어요. “음악 폴더 열기”에서 다시 골라 주세요.':'기억한 음악 폴더를 다시 읽었어요.');
 }finally{state.importing=false;}
};
$('search').oninput=renderLibrary;
$('filter').onchange=()=>{if($('filter').value==='playlist'&&!pref.playlist)pref.playlist=pref.lists[0]?.id??'';renderLibrary();};
$('shuffle').onclick=()=>{
 pref.shuffle=!pref.shuffle;
 const t=current();if(t){const q=state.queue.length?state.queue:album(t)?.tracks??[t.id];queueFrom(pref.shuffle?q:[...q].sort((x,y)=>natural(state.tracks.get(x)?.path??'',state.tracks.get(y)?.path??'')),t.id);}
 save();render();
};
$('repeat').onclick=()=>{pref.repeat=(pref.repeat+1)%3;save();renderPlayer();};
$('favorite').onclick=()=>favorite(state.active);
$('playlistSelect').onchange=ev=>{pref.playlist=ev.target.value;save();renderLibrary();};
$('playlistNew').onclick=newPlaylist;
$('playlistDelete').onclick=()=>{
 const p=pref.lists.find(x=>x.id===pref.playlist);if(!p)return;
 show('재생목록 삭제',msg('“'+p.name+'” 목록을 지울까요? 음악 파일에는 영향이 없어요.'),action('목록 삭제',()=>{
  pref.lists=pref.lists.filter(x=>x.id!==p.id);pref.playlist=pref.lists[0]?.id??'';save();modal.close();render();
 }));
};
function pane(id){
 for(const b of consolePanel.querySelectorAll('[data-pane]'))b.setAttribute('aria-pressed',String(b.dataset.pane===id));
 for(const panel of consolePanel.querySelectorAll('[data-panel]'))panel.hidden=panel.dataset.panel!==id;
 consolePanel.scrollTop=0;
}
$('corner').onclick=()=>{pane(state.tracks.size?'skins':'music');consolePanel.showModal();};
$('closeConsole').onclick=()=>consolePanel.close();
consolePanel.addEventListener('click',e=>{
 const b=e.target.closest('[data-pane]');if(b)pane(b.dataset.pane);
 if(e.target===consolePanel){const r=consolePanel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)consolePanel.close();}
});
$('settings').onclick=settings;$('help').onclick=help;$('closeModal').onclick=()=>modal.close();
$('volume').oninput=e=>{pref.volume=Number(e.target.value);audio.volume=pref.volume;save();};
$('seek').oninput=e=>jumpTo(Number(e.target.value));$('seek').onchange=position;
audio.addEventListener('timeupdate',timeUI);audio.addEventListener('loadedmetadata',timeUI);
audio.addEventListener('seeked',()=>{position();timeUI();});
for(const evt of ['play','pause'])audio.addEventListener(evt,()=>{renderPlayer();syncMedia(current(),currArt(current()));if(evt==='pause')position();});
audio.addEventListener('ended',()=>skip(1,true));
audio.addEventListener('error',()=>{if(audio.getAttribute('src')&&current())inform('이 파일을 재생하지 못했어요. 다음 곡을 선택하거나 형식을 확인해 주세요.');});
let lastPosition=0;audio.addEventListener('timeupdate',()=>{if(Math.abs(audio.currentTime-lastPosition)>6){lastPosition=audio.currentTime;position();}});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&audio.getAttribute('src')&&current()){
 pref.pos={id:state.active,time:audio.currentTime||0};remember('prefs',{...pref,queue:state.queue}).catch(()=>{});
}});
if('mediaSession' in navigator){
 for(const [name,handler] of Object.entries({play:resume,pause:()=>audio.pause(),previoustrack:()=>skip(-1),nexttrack:()=>skip(1),seekbackward:v=>jumpTo(audio.currentTime-(v.seekOffset??10)),seekforward:v=>jumpTo(audio.currentTime+(v.seekOffset??10)),seekto:v=>jumpTo(v.seekTime),stop:()=>stop()}))try{navigator.mediaSession.setActionHandler(name,handler);}catch{}
}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;$('install').hidden=false;});
window.addEventListener('appinstalled',()=>{$('install').hidden=true;installEvent=null;inform('FlipTape를 설치했어요.');});
$('install').onclick=async()=>{if(installEvent){await installEvent.prompt();installEvent=null;$('install').hidden=true;}};
if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
async function restorePosition(){
 if(!current()&&pref.pos&&state.tracks.has(pref.pos.id)){
  const t=state.tracks.get(pref.pos.id);state.selected=t.album;
  await playTrack(t.id,{play:false,seconds:pref.pos.time,list:state.queue.includes(t.id)?state.queue:album(t)?.tracks??[t.id]});
 }
}
async function boot(){
 try{
  const result=await stored('prefs')??{};
  const roots=await stored('roots');
  pref={...pref,...result};
  pref.edits=safeObject(pref.edits);pref.covers=safeObject(pref.covers);
  pref.custom=Array.isArray(pref.custom)?pref.custom:[];
  pref.favorites=Array.isArray(pref.favorites)?pref.favorites:[];
  pref.lists=Array.isArray(pref.lists)?pref.lists:[];
  state.queue=Array.isArray(pref.queue)?pref.queue:[];
  state.roots=Array.isArray(roots)?roots.filter(x=>x.handle?.kind==='directory'):[];
 }catch{persistent=false;}
 audio.volume=Number.isFinite(pref.volume)?Math.max(0,Math.min(1,pref.volume)):1;$('volume').value=audio.volume;
 applySkin(pref.skin);render();
 if(state.roots.length){
  let pending=false;
  for(const r of state.roots)try{if(!await loadDirectory(r))pending=true;}catch{pending=true;}
  render();if(pending)inform('기억한 폴더가 있어요. “폴더 다시 읽기”로 접근을 허용하세요.',0);
  await restorePosition();
 }
}
void boot();
