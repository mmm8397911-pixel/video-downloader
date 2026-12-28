// عامل قراية: نفس الموديلات ونفس الحسابات، بس على نواة لوحدها. ocr.js بيوزّع السطور على كذا واحد
let S={},wasm,M={};
const make=async k=>S[k]||=(async()=>{const f=self.fetch;self.fetch=async(u,q)=>String(u?.url||u).startsWith('https://local.invalid')?new Response(wasm,{headers:{'content-type':'application/wasm'}}):f(u,q);return ort.InferenceSession.create(M[k],{executionProviders:['wasm'],logSeverityLevel:3})})();
onmessage=async({data:d})=>{try{
  if(d.init){importScripts(d.lib);wasm=d.wasm;M=d.models;ort.env.wasm.proxy=false;ort.env.wasm.numThreads=1;ort.env.wasm.wasmPaths={'ort-wasm-simd.wasm':'https://local.invalid/ort.wasm','ort-wasm.wasm':'https://local.invalid/ort.wasm'};const s=await make('ar');postMessage({id:d.id,out:s.inputNames});return}
  if(d.add){M[d.add]=d.bytes;postMessage({id:d.id,out:1});return}
  const s=await make(d.k),feeds={};for(const n in d.feeds){const t=d.feeds[n];feeds[n==='*'?s.inputNames[0]:n]=new ort.Tensor(t.type,t.data,t.dims)}
  const r=await s.run(feeds),out={},mv=[];for(const n in r){const a=r[n].data.slice();out[n]={data:a,dims:[...r[n].dims]};mv.push(a.buffer)}postMessage({id:d.id,out},mv)}
catch(e){postMessage({id:d.id,err:String(e?.message||e)})}};
