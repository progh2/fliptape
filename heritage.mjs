const gear={
 'wm-ex610':{brand:'SONY',model:'WM-EX610',title:'WALKMAN',spec:'STAMINA · AUTO REVERSE',type:'cassette',remote:'LCD REMOTE',tone:'silver'},
 'hs-px1000':{brand:'aiwa',model:'HS-PX1000',title:'STEREO CASSETTE PLAYER',spec:'TITANIUM · BBE',type:'cassette',remote:'REMOTE CONTROL',tone:'titanium'},
 'yp-t5v':{brand:'SAMSUNG',model:'YP-T5V',title:'yepp',spec:'256 MB · MP3 / WMA',type:'flash',tone:'blue'},
 'd-ej2000':{brand:'SONY',model:'D-EJ2000',title:'CD WALKMAN',spec:'G-PROTECTION · CD-R/RW',type:'cd',remote:'RM-MC32EL',tone:'silver'},
 'mz-ne410':{brand:'SONY',model:'MZ-NE410',title:'Net MD WALKMAN',spec:'MDLP · DIGITAL MEGA BASS',type:'md',tone:'graphite'},
};
const span=(cls,text='')=>Object.assign(document.createElement('span'),{className:cls,textContent:text});
const div=(cls,...children)=>{const n=document.createElement('div');n.className=cls;n.append(...children);return n;};
const btn=(act,label,glyph,cls='')=>{
 const b=document.createElement('button');b.type='button';b.className='hw-key '+cls;
 b.dataset.act=act;b.setAttribute('aria-label',label);b.title=label;
 b.append(span('hw-glyph',glyph));return b;
};
const play=()=>btn('play','재생','▶︎‖','hw-play');
const stop=()=>btn('stop','정지','■','hw-stop');
const prev=()=>btn('prev','이전 곡','◀︎◀︎','hw-prev');
const next=()=>btn('next','다음 곡','▶︎▶︎','hw-next');
const vol=n=>btn(n>0?'volUp':'volDown',n>0?'볼륨 높이기':'볼륨 낮추기',n>0?'+':'−',n>0?'hw-plus':'hw-minus');
function lcd(){
 return div('hw-lcd',div('hw-lcd-row',span('hw-side','▶︎'),span('hw-count','00'),span('hw-time','0:00'),span('hw-battery','▮▮▮')),
  span('hw-song','NO DISC'));
}
function media(type){
 const title=span('hw-media-title','');
 if(type==='cassette')return div('hw-media hw-cassette',span('hw-media-code','A'),title,div('hw-media-reels',span('hw-reel'),span('hw-reel')));
 if(type==='cd')return div('hw-media hw-disc',title);
 return div('hw-media hw-mini',span('hw-shutter'),title);
}
function remote(d){
 const keys=d.type==='cassette'?[
  btn('reverse','테이프 면 뒤집기','↔︎','hw-reverse'),btn('rw','10초 뒤로 감기','◀︎◀︎','hw-prev'),play(),btn('ff','10초 앞으로 감기','▶︎▶︎','hw-next'),stop(),
 ]:[prev(),play(),next(),stop()];
 const handle=div('hw-remote-grip',vol(-1),span('hw-vol','VOL'),vol(1));
 const face=div('hw-remote-face',div('hw-remote-label',span('',d.brand),span('',d.remote)),lcd(),div('hw-remote-buttons',...keys));
 return div('hw-remote',span('hw-lead'),face,handle);
}
let current='',host,refs={};
export function mountHardware(wrap,id){
 if(id===current&&host===wrap)return;
 current=id;host=wrap;refs={};wrap.replaceChildren();
 const d=Object.hasOwn(gear,id)?gear[id]:null;
 if(!d)return;
 const shell=div('hw-body '+(d.type==='cassette'?'cassette-model':d.type),
  div('hw-brand',span('hw-make',d.brand),span('hw-model',d.model)),
  span('hw-mark',d.title),span('hw-spec',d.spec)
 );
 if(d.type!=='flash'){
  const tray=div('hw-tray',media(d.type));tray.hidden=true;
  const opener=btn('lid','뚜껑 열기','OPEN','hw-eject');opener.setAttribute('aria-expanded','false');
  shell.append(tray,opener);
  refs.tray=tray;refs.opener=opener;refs.shell=shell;
  if(d.type==='cassette'){
   if(id==='hs-px1000'){
    const eq=div('hw-eq',span('hw-eq-label','SPECTRUM ANALYZER'),div('hw-eq-bars',...Array.from({length:5},()=>span('hw-eq-bar'))));
    eq.setAttribute('aria-hidden','true');shell.append(eq);
   }else shell.append(div('hw-edge',span('hw-batt','BATT'),span('hw-seam')));
  }
 }
 if(d.type==='md'){
  shell.append(lcd(),div('hw-md-pad',play(),prev(),next(),stop()),
   div('hw-md-volume',vol(-1),span('hw-vol','VOL'),vol(1)),
   div('hw-md-menu',btn('music','그룹 및 음악 폴더','GROUP'),btn('options','재생 설정','MENU')));
 }
 if(d.type==='flash'){
  shell.append(lcd(),div('hw-stick',play(),prev(),next(),vol(-1),vol(1)),span('hw-strap'));
 }
 wrap.append(shell);
 if(d.remote)wrap.append(remote(d));
 refs.readout=wrap.querySelector('.hw-lcd');
 refs.song=wrap.querySelector('.hw-song');
 refs.count=wrap.querySelector('.hw-count');
 refs.side=wrap.querySelector('.hw-side');
 refs.time=wrap.querySelector('.hw-time');
 refs.label=wrap.querySelector('.hw-media-title');
 refs.code=wrap.querySelector('.hw-media-code');
}
export function setLid(open){
 if(!refs.tray)return false;
 const target=open??refs.tray.hidden;
 refs.tray.hidden=!target;
 refs.shell.classList.toggle('is-open',target);
 refs.opener.setAttribute('aria-label',target?'뚜껑 닫기':'뚜껑 열기');
 refs.opener.title=target?'뚜껑 닫기':'뚜껑 열기';
 refs.opener.setAttribute('aria-expanded',String(target));
 return target;
}
export function updateHardware({title,album,index,side,playing,time}){
 if(!refs.readout)return;
 const type=gear[current]?.type;
 refs.song.textContent=title||(type==='flash'?'NO FILE':type==='cassette'?'NO TAPE':'NO DISC');
 refs.count.textContent=String(index).padStart(type==='cd'||type==='md'?3:2,'0');
 refs.side.textContent=(playing?'▶︎':'■')+(type==='cassette'?' '+side:'');
 refs.time.textContent=time;
 if(refs.label)refs.label.textContent=album||'';
 if(refs.code)refs.code.textContent=side;
 host.querySelectorAll('.hw-play').forEach(b=>{
  b.setAttribute('aria-label',playing?'일시정지':'재생');
  b.title=playing?'일시정지':'재생';
 });
 host.classList.toggle('is-playing',playing);
}
export function setHardwareTime(t){if(refs.time)refs.time.textContent=t;}
