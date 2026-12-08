import test from 'node:test';
import assert from 'node:assert/strict';
import {drawShuffle,safeName,tapeSides,wrappedAngle,normalizeSkin,readMP3Tags} from './core.mjs';
test('side order preserved, odd tape opens on A, single tape has no B',()=>{assert.deepEqual(tapeSides([1,2,3,4,5]),[[1,2,3],[4,5]]);assert.deepEqual(tapeSides([1]),[[1],[]]);});
test('wheel crosses angle seam without jumping',()=>assert.ok(Math.abs(wrappedAngle(3.1,-3.1))<.1));
test('rename preserves extension and cleans path separators',()=>{assert.equal(safeName('제목? / 새 파일','foo.mp3'),'제목_ _ 새 파일.mp3');assert.equal(safeName('Demo.MP3','foo.mp3'),'Demo.MP3');});
test('skin only permits known structure, palette hex and text',()=>{
 assert.deepEqual(normalizeSkin({layout:'tape',name:'Home',shell:'#ee4177',accent:'url(https://example.com)',script:'alert(0)'}),{layout:'tape',name:'Home',shell:'#ee4177'});
 assert.throws(()=>normalizeSkin({layout:'__proto__',name:'invalid'}));
});
test('shuffle is non-mutating and preserves tracks',()=>{const a=[1,2,3,4];assert.deepEqual(drawShuffle(a,()=>0),[2,3,4,1]);assert.deepEqual(a,[1,2,3,4]);});
test('ID3v2.3 parses title and a bounded embedded cover',async()=>{
 const make=(k,b)=>{const h=Buffer.alloc(10);h.write(k);h.writeUInt32BE(b.length,4);return Buffer.concat([h,b]);};
 const img=Buffer.from([255,216,255,4,5,6]),p=Buffer.concat([Buffer.from([0]),Buffer.from('image/jpeg\x00\x03\x00'),img]);
 const frames=Buffer.concat([make('TIT2',Buffer.concat([Buffer.from([3]),Buffer.from('첫 곡')])),make('APIC',p)]);
 const head=Buffer.from([73,68,51,3,0,0,0,0,0,frames.length]);
 const tag=await readMP3Tags(new Blob([head,frames]));
 assert.equal(tag.title,'첫 곡');assert.equal(tag.cover.type,'image/jpeg');assert.equal(tag.cover.size,img.length);
});
