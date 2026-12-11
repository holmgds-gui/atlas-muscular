// Lossless EXT_meshopt_compression for the body/skeleton GLBs (T65, owner: "lighter without losing anything").
// node tools/corpo3d/meshopt.mjs <in.glb> <out.glb>  — needs the npm package meshoptimizer (NODE_PATH or local).
// Vertex views → ATTRIBUTES, index views → INDICES (both byte-exact); other views (texture) stay raw. The output is
// decoded again here and every view compared byte for byte with the input: any difference aborts.
import fs from 'node:fs';import {createRequire} from 'node:module';
const req=createRequire(import.meta.url);const {MeshoptEncoder:E,MeshoptDecoder:D}=req('meshoptimizer');
const [inp,out]=process.argv.slice(2);await E.ready;await D.ready;
const g=fs.readFileSync(inp),jl=g.readUInt32LE(12),j=JSON.parse(g.subarray(20,20+jl).toString()),bo=20+jl,bl=g.readUInt32LE(bo),bin=g.subarray(bo+8,bo+8+bl);
const pad4=n=>(n+3)&~3,parts=[];let off=0;const views=[];
const push=u=>{const o=off;parts.push(u);const p=pad4(u.length)-u.length;if(p)parts.push(new Uint8Array(p));off+=pad4(u.length);return o};
for(const v of j.bufferViews){const src=bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength);let mode=null,stride=0;
  if(v.target===34962){mode='ATTRIBUTES';stride=v.byteStride}else if(v.target===34963){mode='INDICES';const a=j.accessors.find(a=>a.bufferView===j.bufferViews.indexOf(v));stride=a.componentType===5125?4:2}
  if(!mode||!stride||stride%4&&mode==='ATTRIBUTES'){views.push(v);v.byteOffset=push(src);v.buffer=0;continue}
  const count=v.byteLength/stride;if(count%1)throw Error('view not whole');if(mode==='INDICES'&&count%3===0&&false)mode='TRIANGLES';
  const enc=E.encodeGltfBuffer(src,count,stride,mode);const o=push(enc);
  v.extensions={EXT_meshopt_compression:{buffer:0,byteOffset:o,byteLength:enc.length,byteStride:stride,mode,count}};v.buffer=1;views.push({v,src,enc,count,stride,mode})}
const newBin=Buffer.concat(parts.map(p=>Buffer.from(p.buffer,p.byteOffset,p.byteLength)));
// fallback buffer = the raw layout (not stored in the file); compressed views point into it at their old offsets
let fb=0;for(const v of j.bufferViews)if(v.buffer===1){v.byteOffset=fb;fb+=pad4(v.byteLength)}
j.buffers=[{byteLength:newBin.length},{byteLength:fb,extensions:{EXT_meshopt_compression:{fallback:true}}}];
j.extensionsUsed=[...new Set([...(j.extensionsUsed||[]),'EXT_meshopt_compression'])];j.extensionsRequired=[...new Set([...(j.extensionsRequired||[]),'EXT_meshopt_compression'])];
// self-check: decode every compressed view and compare
for(const x of views)if(x.enc){const d=new Uint8Array(x.count*x.stride);D.decodeGltfBuffer(d,x.count,x.stride,x.enc,x.mode);if(Buffer.compare(Buffer.from(d),Buffer.from(x.src)))throw Error('mismatch '+x.mode)}
let js=Buffer.from(JSON.stringify(j));js=Buffer.concat([js,Buffer.alloc(pad4(js.length)-js.length,0x20)]);
const hdr=Buffer.alloc(12);hdr.writeUInt32LE(0x46546C67,0);hdr.writeUInt32LE(2,4);hdr.writeUInt32LE(12+8+js.length+8+newBin.length,8);
const ch=(t,b)=>{const h=Buffer.alloc(8);h.writeUInt32LE(b.length,0);h.writeUInt32LE(t,4);return Buffer.concat([h,b])};
fs.writeFileSync(out,Buffer.concat([hdr,ch(0x4E4F534A,js),ch(0x004E4942,newBin)]));console.log(inp,g.length,'→',out,12+16+js.length+newBin.length,'ok (byte-exact)');
