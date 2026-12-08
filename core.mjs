export const audioPattern=/\.(mp3|m4a|mp4|aac|wav|flac|ogg|opus|webm|aiff)$/i;
const collator=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
export const natural=(a,b)=>collator.compare(a,b);
export const withoutExtension=name=>name.replace(/\.[^.]+$/,'');
export const format=v=>{v=Number.isFinite(v)?Math.max(0,Math.floor(v)):0;return Math.floor(v/60)+':'+String(v%60).padStart(2,'0');};
export function tapeSides(ids){const n=Math.ceil(ids.length/2);return [ids.slice(0,n),ids.slice(n)];}
export function drawShuffle(ids,rng=Math.random){const r=[...ids];for(let i=r.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[r[i],r[j]]=[r[j],r[i]];}return r;}
export function wrappedAngle(last,current){return Math.atan2(Math.sin(current-last),Math.cos(current-last));}
export function safeName(name,original){
 const base=String(name).normalize('NFC').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').trim().replace(/^\.+|[. ]+$/g,'').slice(0,130).trim();
 const ext=original.match(/\.[a-z\d]{1,7}$/i)?.[0]??'';
 return (base?(base.toLowerCase().endsWith(ext.toLowerCase())?base:base+ext):original);
}
export const templates={
 tape:{id:'tape',name:'카세트 · 세로형',layout:'tape',label:'FLIPTAPE',serial:'R–01',sub:'AUTOREVERSE · STEREO'},
 wheel:{id:'wheel',name:'클릭휠 클래식',layout:'wheel',label:'Pocket Player',serial:'W–02',sub:'DIGITAL MUSIC'},
 yepp:{id:'yepp',name:'yepp 스타일',layout:'yepp',label:'Pocket Flash',serial:'F–03',sub:'FLASH MUSIC PLAYER'},
 ex610:{id:'ex610',name:'Sony WM-EX610 · 카세트',layout:'tape',model:'wm-ex610'},
 px1000:{id:'px1000',name:'Aiwa HS-PX1000 · 카세트',layout:'tape',model:'hs-px1000'},
 t5v:{id:'t5v',name:'Samsung yepp YP-T5V',layout:'yepp',model:'yp-t5v'},
 cd:{id:'cd',name:'Sony D-EJ2000 · CD',layout:'cd',model:'d-ej2000'},
 md:{id:'md',name:'Sony MZ-NE410 · Net MD',layout:'md',model:'mz-ne410'},
 sdat:{id:'sdat',name:'신지의 S-DAT',layout:'sdat',label:'S–DAT',serial:'',sub:'SUPER DIGITAL AUDIO TAPE'},
};
export function normalizeSkin(v){
 if(!v||typeof v!=='object'||!Object.hasOwn(templates,v.layout))throw Error('스킨 layout은 tape, wheel, yepp, sdat, cd, md 중 하나여야 해요.');
 const out={layout:v.layout};
 for(const key of ['name','label','serial','sub'])if(typeof v[key]==='string')out[key]=v[key].trim().slice(0,key==='sub'?34:23);
 if(!out.name)throw Error('스킨 이름을 입력해 주세요.');
 for(const key of ['shell','display','accent','wheel'])if(/^#[a-f\d]{6}$/i.test(v[key]))out[key]=v[key];
 return out;
}
const decode=(b,e)=>{try{let chars=['windows-1252','utf-16','utf-16be','utf-8'];return new TextDecoder(chars[e]??chars[0]).decode(b).replace(/\0.*$/s,'').trim().slice(0,200);}catch{return '';}};
const syncSafe=(a,i)=>(a[i]<<21)|(a[i+1]<<14)|(a[i+2]<<7)|a[i+3];
const uint=(a,i)=>a[i]*0x1000000+(a[i+1]<<16)+(a[i+2]<<8)+a[i+3];
function noUnsync(a){const o=new Uint8Array(a.length);let j=0;for(let i=0;i<a.length;i++){o[j++]=a[i];if(a[i]===255&&a[i+1]===0)i++;}return o.subarray(0,j);}
export function imageType(bytes){
 if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
 if(bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71)return 'image/png';
 const s=String.fromCharCode(...bytes.subarray(0,12));
 if(s.startsWith('GIF87a')||s.startsWith('GIF89a'))return 'image/gif';
 if(s.startsWith('RIFF')&&s.endsWith('WEBP'))return 'image/webp';
 return '';
}
const terminator=(a,p,e)=>{const w=e===1||e===2?2:1;for(let i=p;i+w<=a.length;i+=w)if(a[i]===0&&(w===1||a[i+1]===0))return i+w;return a.length;};
export async function readMP3Tags(file){
 const header=new Uint8Array(await file.slice(0,10).arrayBuffer());const out={};
 if(header.length!==10||String.fromCharCode(...header.subarray(0,3))!=='ID3'||![2,3,4].includes(header[3]))return out;
 const v=header[3],flags=header[5],size=syncSafe(header,6);if(size<1||size>8*1024*1024)return out;
 let b=new Uint8Array(await file.slice(10,10+size).arrayBuffer());
 if((flags&128)&&v<4)b=noUnsync(b);
 let p=0;if(flags&64){if(v===2)return out; p=v===3?4+uint(b,0):syncSafe(b,0);}
 const keys={TT2:'title',TIT2:'title',TP1:'artist',TPE1:'artist',TAL:'album',TALB:'album',TRK:'number',TRCK:'number'};
 for(let frames=0;frames<250&&p+(v===2?6:10)<=b.length;frames++){
  const vt=v===2, id=String.fromCharCode(...b.subarray(p,p+(vt?3:4)));
  const len=vt?(b[p+3]<<16)+(b[p+4]<<8)+b[p+5]:v===4?syncSafe(b,p+4):uint(b,p+4);
  if(!/^[A-Z0-9]+$/.test(id)||len<=0)break;
  const fmt=vt?0:b[p+9];p+=vt?6:10;if(p+len>b.length)break;
  let f=b.subarray(p,p+len);p+=len;
  if(v===3&&(fmt&0xe0)||v===4&&(fmt&0x4d))continue;
  if(v===4&&(fmt&2||flags&128))f=noUnsync(f);
  if(keys[id])out[keys[id]]=decode(f.subarray(1),f[0]);
  if(!out.cover&&(id==='APIC'||id==='PIC')){
   const e=f[0],mimeEnd=vt?4:f.indexOf(0,1)+1;
   if(mimeEnd<1||mimeEnd>=f.length)continue;
   const start=terminator(f,mimeEnd+1,e),img=f.subarray(start),type=imageType(img);
   if(type&&img.length<=5*1024*1024)out.cover=new Blob([img],{type});
  }
 }return out;
}
