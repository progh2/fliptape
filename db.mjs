const open=new Promise((res,rej)=>{const r=indexedDB.open('fliptape-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('private');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
export async function stored(key){
 const db=await open;return new Promise((res,rej)=>{const r=db.transaction('private').objectStore('private').get(key);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
}
export async function remember(key,value){
 const db=await open;return new Promise((res,rej)=>{const tx=db.transaction('private','readwrite'),s=tx.objectStore('private');value===undefined?s.delete(key):s.put(value,key);tx.oncomplete=()=>res();tx.onabort=tx.onerror=()=>rej(tx.error);});
}
