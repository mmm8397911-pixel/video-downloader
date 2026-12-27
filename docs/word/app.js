// PDF إلى Word — برامج مبروك
// كل حاجة بتحصل على جهاز المستخدم: الملف مابيترفعش على أي سيرفر.
{
const $=i=>document.getElementById(i);
const el=(t,p={},...k)=>{const e=Object.assign(document.createElement(t),p);e.append(...k);return e};
const T='../tool/',MAX=30;
const S={pages:[],doc:null,fmt:'docx',busy:false,name:'مستند'};
let stopper=null,ready=null;

const say=(t,bad)=>{const m=$('msg');m.textContent=t||'';m.hidden=!t;m.classList.toggle('bad',!!bad)};
const prog=(t,p)=>{const b=$('prog');b.hidden=!t;if(!t)return;$('progT').textContent=t;$('progB').style.width=(p==null?0:Math.max(3,Math.min(100,p)))+'%';$('progB').parentNode.classList.toggle('ind',p==null)};
const script=u=>new Promise((r,j)=>document.head.append(el('script',{src:u,onload:r,onerror:j})));
const once=f=>{let p=null;return()=>p||=f().catch(e=>{p=null;throw e})};
const pdfjs=once(async()=>{await script(T+'lib/pdf.min.js');pdfjsLib.GlobalWorkerOptions.workerSrc='lib/pdf.worker.min.js'});
const docxLib=once(async()=>{await script(T+'lib/jszip.min.js');await script(T+'lib/docx.iife.js')});
const fonts=once(async()=>{await Promise.all(['400','700'].map(w=>document.fonts.load(`${w} 20px "Naskh"`,'بيان Ab1')));});

// ---- محرك قراءة الصور (نفس محرك «تعديل الملفات») ----
const ocr=once(async()=>{
  const buf=r=>r.arrayBuffer().then(b=>new Uint8Array(b)),get=n=>fetch(T+'m/'+n).then(r=>{if(!r.ok)throw 0;return r});
  const MT=self.crossOriginIsolated&&(navigator.hardwareConcurrency||1)>1,gz=typeof DecompressionStream=='function';
  const wasm=gz?get(MT?'wasmmt.gz':'wasm1.gz').then(r=>new Response(r.body.pipeThrough(new DecompressionStream('gzip')))).then(buf):(MT?fetch(T+'lib/ort-wasm-simd-threaded.wasm').then(buf):get('wasm.bin').then(buf));
  const [w,d,a,e]=await Promise.all([wasm,...['det','ar','en'].map(n=>get(n+'.bin').then(buf)),window.ort?0:script(T+'lib/ort.wasm.min.js')]);
  await script(T+'ocr-chars.js');self.OCRDATA={wasm:w,det:d,ar:a,en:e,...self.OCRCHARS};await script('ocr.js')});

// ---- إضافة الملفات ----
const canvas=(w,h)=>{const c=el('canvas',{width:Math.round(w),height:Math.round(h)}),x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);return[c,x]};
async function add(files){
  if(S.busy)return;say('');files=[...files].filter(Boolean);if(!files.length)return;
  if(!S.pages.length){const f=files[0];S.name=(f.name||'').replace(/\.[^.]+$/,'').trim()||'مستند'}
  for(const f of files){
    if(S.pages.length>=MAX){say(`الحد الأقصى ${MAX} صفحة في المرة.`);break}
    try{
      if(f.type==='application/pdf'||/\.pdf$/i.test(f.name||'')){
        prog('بيفتح الملف…',null);await pdfjs();
        const d=await pdfjsLib.getDocument({data:await f.arrayBuffer(),isEvalSupported:false}).promise;
        for(let n=1;n<=d.numPages&&S.pages.length<MAX;n++)S.pages.push({id:Math.random().toString(36).slice(2),name:f.name,n,of:d.numPages,pdf:d,pg:n});
        if(d.numPages>MAX)say(`الملف فيه ${d.numPages} صفحة، واتحمّل منه أول ${MAX}.`);
      }else if(/^image\//.test(f.type)||/\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name||'')){
        const b=await createImageBitmap(f,{imageOrientation:'from-image'}),k=Math.min(1,2600/Math.max(b.width,b.height)),[c,x]=canvas(b.width*k,b.height*k);
        x.drawImage(b,0,0,c.width,c.height);S.pages.push({id:Math.random().toString(36).slice(2),name:f.name||'صورة',img:c.toDataURL('image/jpeg',.92)});
      }else say(`"${f.name}" مش PDF ولا صورة.`,1);
    }catch(e){console.error(e);say(`تعذّر فتح "${f.name||'الملف'}". استخدم PDF من غير كلمة سر، أو صورة JPG أو PNG.`,1)}
  }
  prog('');S.doc=null;ready=null;draw()}

// ---- قراءة الكلام من ملف PDF مكتوب بالكمبيوتر ----
const AR=/[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufefc]/,ARg=new RegExp(AR.source,'g'),LAT=/[A-Za-z\u00c0-\u024f]/g,MARK=/^[\u064b-\u065f\u0670\u06d6-\u06ed]+$/;
const kind=s=>/[A-Za-z0-9\u00c0-\u024f\u0660-\u0669\u06f0-\u06f9]/.test(s)?'L':AR.test(s)?'R':'N';
const rtlOf=s=>{const a=(s.match(ARg)||[]).length,l=(s.match(LAT)||[]).length;return a>0&&a>=l*.3};
// السطر في ملف PDF متخزن بالترتيب اللي بيتشاف بيه، فبنرجّعه لترتيب القراية
function logical(parts,rtl){
  const out=rtl?[...parts].reverse():[...parts];
  // نوع كل جزء: L إنجليزي، E أرقام، R عربي، C فاصل بين الأرقام، N مسافة أو علامة
  const ty=out.map(s=>/[A-Za-z\u00c0-\u024f]/.test(s)?'L':/^[0-9\u0660-\u0669\u06f0-\u06f9]+([.,٫٬/:-][0-9\u0660-\u0669\u06f0-\u06f9]+)*$/.test(s)?'E':AR.test(s)?'R':/^[.,٫٬/:-]$/.test(s)?'C':/[0-9]/.test(s)?'E':'N');
  if(rtl){let last='R';for(let i=0;i<out.length;i++){if(ty[i]==='E'&&last==='L')ty[i]='L';if(ty[i]==='L'||ty[i]==='R')last=ty[i]}
    const runs=[];for(let i=0;i<out.length;){const t=ty[i];if(t!=='L'&&t!=='E'){i++;continue}let j=i,k=i;
      if(t==='L'){while(j+1<out.length&&ty[j+1]!=='R'&&ty[j+1]!=='E'){j++;if(ty[j]==='L')k=j}}
      else{while(j+2<out.length&&ty[j+1]==='C'&&ty[j+2]==='E'){j+=2;k=j}while(k+1<out.length&&ty[k+1]==='E')k++}
      runs.push([i,k]);i=k+1}
    for(const [i,k] of runs)out.splice(i,k-i+1,...out.slice(i,k+1).reverse())}
  else for(let i=0;i<out.length;){if(ty[i]!=='R'){i++;continue}let j=i,k=i;while(j+1<out.length&&ty[j+1]!=='L'){j++;if(ty[j]==='R')k=j}out.splice(i,k-i+1,...out.slice(i,k+1).reverse());i=k+1}
  return out.map(s=>s.normalize('NFKC')).join('')}
// علامة الترقيم اللي في آخر الجملة بتظهر في أول السطر لما اتجاه الصفحة عكس اتجاه الجملة
const punct=s=>{const m=/^(\ue000?)([.،,:;؛!?؟]+)\s*(\S.*)$/s.exec(s);return m&&!/^[.]{2,}/.test(m[2])?m[1]+m[3]+m[2]:s};
const MIRROR={'(':')',')':'(','[':']',']':'[','{':'}','}':'{','<':'>','>':'<','«':'»','»':'«'};
const fixText=s=>s.replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,'').replace(/\u00a0/g,' ').replace(/[ \t]+/g,' ').replace(/ ([،.,:؛!?؟)\]»])/g,'$1').replace(/([(\[«]) /g,'$1').trim();

async function fromText(page){
  const pg=await page.pdf.getPage(page.pg),vp=pg.getViewport({scale:1}),W=vp.width,H=vp.height;
  const tc=await pg.getTextContent();await pg.getOperatorList().catch(()=>{});
  const boldOf=n=>{try{const f=pg.commonObjs.get(n);return /bold|black|heavy|semibold|demi/i.test((f?.name||'')+(f?.fallbackName||''))||(f?.bold)}catch{return false}};
  const bc={};
  // كل جزء: مكانه على الصفحة (بنقلب المحور الرأسي عشان فوق = صفر)
  let its=[];for(const i of tc.items){if(!('str' in i)||!i.str)continue;const [a,b,c,d,e,f]=pdfjsLib.Util.transform(vp.transform,i.transform);
    if(Math.abs(b)>Math.abs(a)*.2&&Math.abs(a)>0)continue;// كلام مايل أو بالطول
    const h=Math.hypot(c,d)||i.height||0;its.push({s:i.str,x:e,y:f,w:i.width,h,b:bc[i.fontName]??=boldOf(i.fontName)})}
  const chars=its.map(i=>i.s).join(''),bad=(chars.match(/[\ufffd\ue000-\uf8ff\u0000-\u0008]/g)||[]).length,letters=(chars.match(/[\p{L}\p{N}]/gu)||[]).length;
  if(letters<12||bad>chars.length*.03)return null;
  // التشكيل بيتلزق في حرفه
  const marks=its.filter(i=>MARK.test(i.s.trim())&&i.s.trim());its=its.filter(i=>!marks.includes(i));
  for(const m of marks){const cx=m.x+m.w/2,o=its.filter(i=>i.s.trim()&&Math.abs(i.y-m.y)<Math.max(i.h,m.h)*.6).sort((p,q)=>Math.abs(p.x+p.w/2-cx)-Math.abs(q.x+q.w/2-cx))[0];if(o)o.s+=m.s.trim()}
  // علامة ترقيم الملف حطّها جوه جزء تاني: بنرجّعها في مكانها بين الكلمات
  for(const m of its.filter(i=>/^[.,:;،؛!?؟]{1,2}$/.test(i.s.trim()))){const c=its.find(o=>o!==m&&o.s.length>3&&Math.abs(o.y-m.y)<Math.max(o.h,4)*.4&&m.x>o.x+1&&m.x+m.w<o.x+o.w-1);if(!c)continue;
    const r=AR.test(c.s),f=r?(c.x+c.w-(m.x+m.w/2))/c.w:(m.x+m.w/2-c.x)/c.w,at=f*c.s.length,sp=[...c.s.matchAll(/ /g)].map(q=>q.index);if(!sp.length)continue;const k=sp.sort((p,q)=>Math.abs(p-at)-Math.abs(q-at))[0];
    c.s=c.s.slice(0,k)+m.s.trim()+c.s.slice(k);its.splice(its.indexOf(m),1)}
  // تجميع السطور
  const L=[];for(const i of [...its].sort((p,q)=>p.y-q.y)){const h=i.h||0;let l=L.find(l=>Math.abs(l.y-i.y)<Math.max(h,l.h,4)*.45);if(!l){if(!i.s.trim())continue;L.push(l={y:i.y,h,it:[]})}l.it.push(i);if(i.s.trim()&&h>l.h)l.h=h}
  L.sort((p,q)=>p.y-q.y);
  const lines=[];for(const l of L){const it=l.it.sort((p,q)=>p.x-q.x),h=l.h||10;let seg=[],segs=[];const push=()=>{if(seg.some(i=>i.s.trim()))segs.push(seg);seg=[]};
    for(const [k,i] of it.entries()){const p=it[k-1];if(p){const gap=i.x-(p.x+p.w);if(gap>h*.85&&i.s.trim()&&seg.some(q=>q.s.trim()))push();else if(gap>h*.18&&p.s.trim()&&i.s.trim()&&!/\s$/.test(p.s)&&!/^\s/.test(i.s))seg.push({s:' ',x:p.x+p.w,w:gap,h:0})}seg.push(i)}push();
    const cells=segs.map(s=>{const raw=s.map(i=>i.s).join(''),rtl=rtlOf(raw.normalize('NFKC'));let t=punct(fixText(logical(s.map(i=>i.s),rtl)));if(rtl)t=t.replace(/[()[\]{}<>«»]/g,c=>MIRROR[c]||c);return{t,rtl,weak:!(raw.normalize('NFKC').match(ARg)||raw.match(LAT)),x0:Math.min(...s.map(i=>i.x)),x1:Math.max(...s.map(i=>i.x+i.w)),b:s.filter(i=>i.s.trim()).every(i=>i.b)}}).filter(c=>c.t);
    // رقم الصفحة اللي فوق أو تحت بيتشال، لأن الملف الجديد بيكتب أرقام صفحاته
    const all=cells.map(c=>c.t).join(' ');if(cells.length&&(l.y>H*.9||l.y<H*.07)&&/^[\s\-–—|]*((صفحة|page)\s*)?[\d\u0660-\u0669]{1,4}(\s*(من|of|\/)\s*[\d\u0660-\u0669]{1,4})?[\s\-–—|]*$/i.test(all))continue;
    if(cells.length)lines.push({y:l.y,h,cells})}
  return group(lines,W)}

// لو الملف عامل الأقواس صح من الأول، بنرجّعها
function fixParens(blocks){for(const b of blocks){const fix=s=>{const o=(s.match(/\(/g)||[]).length,c=(s.match(/\)/g)||[]).length;if(!o&&!c)return s;const r=s.replace(/[()]/g,c=>c==='('?')':'(');const ok=t=>{let d=0;for(const ch of t){if(ch==='(')d++;else if(ch===')'&&--d<0)return false}return d===0};return ok(s)||!ok(r)?s:r};
  if(b.t==='table')b.rows=b.rows.map(r=>r.map(fix));else if(b.text)b.text=fix(b.text)}return blocks}

// سطور → عناوين وفقرات وقوايم وجداول
function group(lines,W,o={}){
  if(!lines.length)return[];
  const sz=[];for(const l of lines)for(const c of l.cells)for(let n=0;n<c.t.length;n+=20)sz.push(l.h);sz.sort((a,b)=>a-b);const body=sz[sz.length>>1]||12;
  const left=Math.min(...lines.map(l=>l.cells[0].x0)),right=Math.max(...lines.map(l=>l.cells.at(-1).x1)),cw=right-left||W;
  const out=[];let i=0;
  const BUL=/^\s*([•●▪◦·○■□►✓✔\-–*]|[\d\u0660-\u0669]{1,2}\s*[.)\-–]|[أ-ي]\s*[)\-–])\s*/;
  while(i<lines.length){const l=lines[i];
    // جدول: سطرين ورا بعض أو أكتر فيهم كذا عمود
    if(l.cells.length>=2){let j=i;while(j+1<lines.length&&lines[j+1].cells.length>=2&&lines[j+1].y-lines[j].y<Math.max(lines[j].h,lines[j+1].h)*3.2)j++;
      if(j>i){const run=lines.slice(i,j+1),iv=[];for(const r of run)for(const c of r.cells){const o=iv.filter(v=>c.x0<v[1]-2&&c.x1>v[0]+2);if(o.length){const m=[Math.min(c.x0,...o.map(v=>v[0])),Math.max(c.x1,...o.map(v=>v[1]))];for(const v of o)iv.splice(iv.indexOf(v),1);iv.push(m)}else iv.push([c.x0,c.x1])}
        const rtl=run.flatMap(r=>r.cells).filter(c=>c.rtl).length*2>=run.flatMap(r=>r.cells).length;iv.sort((a,b)=>rtl?b[0]-a[0]:a[0]-b[0]);
        const fit=run.filter(r=>r.cells.length>=iv.length-1&&r.cells.every(c=>iv.filter(v=>c.x0<v[1]-1&&c.x1>v[0]+1).length===1)).length;
        if(iv.length>=2&&iv.length<=14&&fit>=run.length*.7){const rows=run.map(r=>iv.map(v=>r.cells.filter(c=>c.x0<v[1]-1&&c.x1>v[0]+1).map(c=>c.t).join(' ')));
          out.push({t:'table',rtl,rows,head:run[0].cells.every(c=>c.b)||run.length>=3});i=j+1;continue}}}
    const txt=l.cells.map(c=>c.t).join('    '),rtl=l.cells.every(c=>c.weak)&&out.length?!!out.at(-1).rtl:rtlOf(txt),bold=l.cells.every(c=>c.b),r=l.h/body;
    const mid=(l.cells[0].x0+l.cells.at(-1).x1)/2,wide=l.cells.at(-1).x1-l.cells[0].x0,center=Math.abs(mid-(left+right)/2)<cw*.06&&wide<cw*.8;
    if(r>=1.25&&txt.length<140){out.push({t:r>=1.6?'h1':'h2',text:txt,rtl,align:center?'center':rtl?'right':'left'});i++;continue}
    let b={t:BUL.test(txt)?'li':'p',text:txt,rtl,bold,align:center?'center':rtl?'right':'left',lines:1};
    // الفقرة بتكمّل لحد سطر قصير أو مسافة كبيرة
    // السطر «مليان» لو عرضه قريب من أعرض سطر بنفس الاتجاه (السطر القصير بيقفل الفقرة)
    const full=q=>{const w=q.cells.at(-1).x1-q.cells[0].x0,ws=lines.filter(z=>z.cells.length===1&&z.cells[0].rtl===rtl).map(z=>z.cells[0].x1-z.cells[0].x0).sort((a,b)=>a-b),m=ws[Math.floor(ws.length*.9)]||cw;return w>=Math.min(m,cw)*.8||(rtl?q.cells[0].x0-left<cw*.12:right-q.cells.at(-1).x1<cw*.12)};
    let p=l;while(i+1<lines.length){const n=lines[i+1];if(n.cells.length!==1)break;const nt=n.cells[0].t,nr=n.h/body;
      if(!full(p)||center||BUL.test(nt)||(!n.cells[0].weak&&rtlOf(nt)!==rtl)||(Math.abs(n.h-p.h)>p.h*(o.tol||.2)&&!(n.cells[0].weak&&n.h<p.h))||n.y-p.y>Math.max(n.h,p.h)*1.9||nr>=1.25||n.cells[0].b!==bold)break;
      b.text+=(/[\u0600-\u06ffA-Za-z0-9]-$/.test(b.text)&&!rtl?'':' ')+nt;b.lines++;p=n;i++}
    if(b.t==='p'&&bold&&b.lines===1&&b.text.length<90&&!/[.:،]$/.test(b.text))b.t='h3';
    if(b.t==='p'&&b.lines>1&&!center)b.align='justify';
    out.push(b);i++}
  return fixParens(out)}

// ---- قراءة الصور والورق المتصوّر ----
async function render(page,max=2200){
  if(page.img)return page.img;const pg=await page.pdf.getPage(page.pg),v=pg.getViewport({scale:1}),k=max/Math.max(v.width,v.height),[c,x]=canvas(v.width*k,v.height*k);
  await pg.render({canvasContext:x,viewport:pg.getViewport({scale:k})}).promise;return c.toDataURL('image/jpeg',.92)}
async function fromImage(page,tell){
  await ocr();self.__ocrL=null;const r=await localOCR.read(await render(page),tell,stopper?.signal),L=self.__ocrL||[],[W,H]=self.__ocrWH||[1000,1400];
  // كل قطعة كلام بمكانها → سطور → عناوين وفقرات وجداول (نفس طريقة ملفات PDF)
  // خطوط الجدول الرأسية في الصورة هي اللي بتفصل الخانات
  const im=await new Promise(res=>{const i=new Image;i.onload=()=>res(i);i.onerror=()=>res(null);i.src=r.src||r.base||''});let vis=null;
  if(im){const [c,x]=canvas(W,H);x.drawImage(im,0,0,W,H);const d=x.getImageData(0,0,W,H).data;vis=(y0,y1)=>{y0=Math.max(0,Math.floor(y0));y1=Math.min(H,Math.ceil(y1));const n=y1-y0,out=[];if(n<4)return out;let run=null;
    for(let i=0;i<W;i++){let k=0;for(let j=y0;j<y1;j++){const o=(j*W+i)*4;if(d[o]*.3+d[o+1]*.59+d[o+2]*.11<150)k++}if(k>=n*.9){if(run&&i-run[1]<=2)run[1]=i;else out.push(run=[i,i])}}return out.filter(r=>r[1]-r[0]<12).map(r=>(r[0]+r[1])/2)}}
  const ps=[];for(const l of L){const h=l.b.y1-l.b.y0,ws=(l.w||[]).filter(w=>w.t&&w.t.replace(/\u2047/g,'').trim()),byX=[...ws].sort((p,q)=>p.x0-q.x0),cut=vis?vis(l.b.y0+h*.1,l.b.y1-h*.1):[];
    const grp=new Map;let g=0;byX.forEach((w,i)=>{const p=byX[i-1];if(p&&(w.x0-p.x1>h*1.6||cut.some(x=>x>p.x1-2&&x<w.x0+2)))g++;grp.set(w,g)});
    // جوه الخانة الكلام بيفضل بترتيب القراية اللي طلع من المحرك
    for(let k=0;k<=g;k++){const cur=ws.filter(w=>grp.get(w)===k);if(cur.length)ps.push({b:{x0:Math.min(...cur.map(w=>w.x0)),x1:Math.max(...cur.map(w=>w.x1)),y0:l.b.y0,y1:l.b.y1},t:cur.map(w=>w.t).join(' '),y:(l.b.y0+l.b.y1)/2,h})}}
  ps.sort((p,q)=>p.y-q.y);const rows=[];
  for(const p of ps){const r=rows.find(r=>Math.min(r.y1,p.b.y1)-Math.max(r.y0,p.b.y0)>.5*Math.min(p.h,r.y1-r.y0));if(r){r.c.push(p);r.y0=Math.min(r.y0,p.b.y0);r.y1=Math.max(r.y1,p.b.y1)}else rows.push({y0:p.b.y0,y1:p.b.y1,c:[p]})}
  const all=ps.map(p=>p.h).sort((a,b)=>a-b),med=all[all.length>>1]||20;
  // ارتفاع صندوق السطر بيتغير حسب الحروف (ي، ل، ك)، فبنقرّبه للمتوسط إلا لو فرقه كبير
  const lines=rows.sort((p,q)=>p.y0-q.y0).map(r=>{const hs=r.c.map(c=>c.h).sort((a,b)=>a-b);let h=hs[hs.length>>1];if(h<med*1.35&&h>med*.75)h=med;return{y:(r.y0+r.y1)/2,h,
    cells:r.c.sort((p,q)=>p.b.x0-q.b.x0).map(c=>{const t=punct(fixText(c.t));return{t,rtl:rtlOf(t),weak:!(t.match(ARg)||t.match(LAT)),x0:c.b.x0,x1:c.b.x1,b:false}})}});
  return group(lines,W,{tol:.3})}

// ---- التحويل ----
async function convert(){
  if(S.busy||!S.pages.length)return;S.busy=true;stopper=new AbortController();say('');buttons();const doc=[];
  try{
    for(const [k,p] of S.pages.entries()){
      const head=`صفحة ${k+1} من ${S.pages.length}`;prog(`${head}: بيقرا الكلام…`,k/S.pages.length*100);
      let b=p.blocks;
      if(!b&&p.pdf)b=await fromText(p).catch(e=>{console.warn(e);return null});
      if(!b||!b.length){if(!window.localOCR)prog(`${head}: بيجهّز محرك قراءة الصور لأول مرة (حوالي 50 ميجا)…`,null);
        b=await fromImage(p,n=>prog(`${head}: بيقرا الورقة المتصوّرة… ${n}%`,(k+n/100)/S.pages.length*100));p.scan=true}
      if(stopper.signal.aborted)throw{code:'cancelled'};
      p.blocks=b;if(k)doc.push({t:'br'});doc.push(...b.map(x=>({...x,rows:x.rows?.map(r=>[...r])})))}
    S.doc=doc;ready=null;prog('');
    if(!doc.some(b=>b.t!=='br'))say('مالقيتش كلام في الملف. لو الصورة مش واضحة صوّرها تاني في نور كويس.',1);
  }catch(e){console.error(e);prog('');say(e?.code==='cancelled'?'اتوقف التحويل.':'حصل خطأ في التحويل. جرّب تاني، أو جرّب صورة أوضح.',1)}
  S.busy=false;stopper=null;draw();if(S.doc)$('doc').scrollIntoView({behavior:'smooth',block:'start'})}

// ---- العرض والتعديل ----
// الأصفر في المعاينة بس: كلمة المحرك مش متأكد منها. بيختفي لما تعدّلها، ومابيطلعش في الملف
const HL=s=>{const f=document.createDocumentFragment();for(const q of String(s).split(/(\u2047|\ue000[^\ue001]*\ue001)/)){if(!q)continue;if(q==='\u2047')f.append(el('mark',{textContent:'؟',title:'كلمة مش واضحة، اكتبها بنفسك'}));else if(q[0]==='\ue000')f.append(el('mark',{textContent:q.slice(1,-1),title:'راجع الكلمة دي'}));else f.append(q)}return f};
function editable(tag,get,set,rtl,cls){const e=el(tag,{className:cls||''});e.dir=rtl?'rtl':'ltr';e.append(HL(get()));e.contentEditable='true';e.spellcheck=false;
  e.oninput=()=>{const s=getSelection(),m=s.anchorNode?.parentElement?.closest('mark');if(m&&e.contains(m)){const r=document.createRange(),off=s.anchorOffset,tx=document.createTextNode(m.textContent==='؟'?'':m.textContent);m.replaceWith(tx);r.setStart(tx,Math.min(off,tx.length));r.collapse(true);s.removeAllRanges();s.addRange(r)}set(ser(e));ready=null};return e}
const ser=e=>{let s='';for(const n of e.childNodes)s+=n.nodeName==='MARK'?(n.textContent==='؟'?'\u2047':'\ue000'+n.textContent+'\ue001'):n.nodeName==='BR'?'\n':n.textContent;return s.replace(/\n+$/,'')};
function draw(){
  const has=S.pages.length>0;$('start').classList.toggle('mini',has);$('files').hidden=!has;$('acts').hidden=!has;
  const fl=$('flist');fl.textContent='';
  const seen=new Map;for(const p of S.pages){const k=p.pdf?p.name:p.id;if(!seen.has(k))seen.set(k,{name:p.name,n:0,pdf:!!p.pdf});seen.get(k).n++}
  for(const [k,f] of seen)fl.append(el('span',{className:'chip'},el('span',{className:'ms',textContent:f.pdf?'picture_as_pdf':'image'}),f.name+(f.n>1?` (${f.n} صفحة)`:''),el('button',{className:'x',type:'button',title:'شيل',textContent:'×',onclick(){if(S.busy)return;S.pages=S.pages.filter(p=>(p.pdf?p.name:p.id)!==k);S.doc=null;ready=null;draw()}})));
  const d=$('doc');d.textContent='';d.hidden=!S.doc;$('bar').hidden=!S.doc;
  if(S.doc){let pg=el('div',{className:'paper'});d.append(pg);
    for(const b of S.doc){if(b.t==='br'){pg=el('div',{className:'paper'});d.append(pg);continue}
      if(b.t==='table'){const t=el('table',{dir:b.rtl?'rtl':'ltr'});b.rows.forEach((r,i)=>{const tr=el('tr');r.forEach((c,j)=>tr.append(editable(b.head&&!i?'th':'td',()=>b.rows[i][j],v=>b.rows[i][j]=v,rtlOf(c)||b.rtl&&!LAT.test(c))));t.append(tr)});pg.append(t);continue}
      pg.append(editable(b.t==='li'?'p':b.t==='p'?'p':b.t,()=>b.text,v=>b.text=v,b.rtl,`k-${b.t} a-${b.align}${b.bold&&b.t==='p'?' b':''}`))}
    $('dsum').textContent=`${S.pages.length} صفحة • راجع الكلام، وتقدر تعدّل أي كلمة بالضغط عليها`+(S.doc.some(b=>/[\u2047\ue000]/.test(b.text||'')||b.rows?.some(r=>r.some(c=>/[\u2047\ue000]/.test(c))))?' • الأصفر = كلمة راجعها، وبيختفي لما تعدّلها':'')}
  buttons()}
function buttons(){const b=S.busy;for(const i of ['toW','toP','add','paste'])$(i).disabled=b;$('stop').hidden=!b;
  for(const [i,f] of [['toW','docx'],['toP','pdf']])$(i).classList.toggle('on',!!S.doc&&S.fmt===f);
  $('save').innerHTML=`<span class="ms" aria-hidden="true">download</span> نزّل ملف ${S.fmt==='pdf'?'PDF':'Word'}`;
  for(const i of ['save','send','print'])$(i).disabled=b||!S.doc}

// ---- ملف Word ----
const ARs='\\u0590-\\u08ff\\ufb1d-\\ufefc',LATs='A-Za-z\\u00c0-\\u024f';
const LTRSEG=new RegExp(`(?:https?://|www\\.)[^\\s${ARs}]+|[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+|[@#]?[${LATs}](?:[^${ARs}\\n]*[${LATs}0-9%+#)\\]])?|\\d[^${ARs}\\s]*[${LATs}](?:[^${ARs}\\n]*[${LATs}0-9%+#)\\]])?|\\+\\d[\\d ()-]{5,}\\d|0\\d[\\d ()-]{5,}\\d|\\d+(?:[/:.,-]\\d+)+`,'g');
const RTLSEG=new RegExp(`[${ARs}](?:[^${LATs}\\n]*[${ARs}])?`,'g');
function split(ln,rtl){const out=[];let at=0;
  for(const m of ln.matchAll(rtl?LTRSEG:RTLSEG)){let t=m[0];
    if(rtl)for(;;){if(/[.,;:!?]$/.test(t))t=t.slice(0,-1);else break}
    if(!t)continue;if(m.index>at)out.push([ln.slice(at,m.index),rtl]);
    out.push([rtl?(/^[^A-Za-z]/.test(t)?'\u200e':'')+t+(/[^A-Za-z0-9]$/.test(t)?'\u200e':''):t,!rtl]);at=m.index+t.length}
  if(at<ln.length)out.push([ln.slice(at),rtl]);return out}
const FONT={ascii:'Times New Roman',hAnsi:'Times New Roman',cs:'Arial',eastAsia:'Times New Roman'},LANG={value:'en-US',bidirectional:'ar-EG',eastAsia:'en-US'};
const NAVY='1F3B73',INK='111111';
const plain=s=>String(s||'').replace(/[\u2047\ue000\ue001]/g,'').replace(/[ \t]+/g,' ').trim();
const SIZE={h1:20,h2:16,h3:14,p:14,li:14,cell:12};
function runs(text,o,rtl){const D=docx;return split(text,rtl).map(([t,dir])=>new D.TextRun({text:t,rightToLeft:dir,bold:!!o.bold,boldComplexScript:!!o.bold,size:o.size*2,sizeComplexScript:o.size*2,color:o.color||INK,font:FONT,language:LANG}))}
function para(b,o={}){const D=docx,A=D.AlignmentType,rtl=b.rtl,t=b.t,h=/^h/.test(t),size=o.size||SIZE[t]||14,bold=h||!!b.bold||!!o.bold;
  let text=plain(o.text??b.text);const li=t==='li',m=li&&/^([•●▪◦·○■□►✓✔\-–*])\s*/.exec(text);if(m)text=text.slice(m[0].length);
  const al=o.align||b.align,alignment=al==='center'?A.CENTER:al==='justify'?A.BOTH:(al==='left')===rtl?A.END:A.START;
  return new D.Paragraph({children:runs(text,{bold,size,color:h&&t!=='h3'?NAVY:INK},rtl),bidirectional:rtl,alignment,heading:h?D.HeadingLevel['HEADING_'+t[1]]:undefined,
    numbering:m?{reference:'dots',level:0}:undefined,keepNext:h,keepLines:h,widowControl:true,pageBreakBefore:!!o.brk,
    spacing:o.cell?{before:0,after:0,line:276,lineRule:D.LineRuleType.AUTO}:{before:h?(t==='h1'?120:240):0,after:h?120:li?60:160,line:h?276:336,lineRule:D.LineRuleType.AUTO},
    border:t==='h1'?{bottom:{style:D.BorderStyle.SINGLE,size:8,space:4,color:'BCCDE4'}}:undefined})}
function colW(rows,W){const n=Math.max(...rows.map(r=>r.length)),len=Array.from({length:n},(_,j)=>Math.min(40,Math.max(4,...rows.map(r=>plain(r[j]).length)))),sum=len.reduce((a,b)=>a+b,0);const w=len.map(l=>l/sum*W);return w}
function table(b,W,brk){const D=docx,n=Math.max(...b.rows.map(r=>r.length)),w=colW(b.rows,W).map(Math.floor),e={style:D.BorderStyle.SINGLE,size:6,color:'8C9AB8'};w[0]+=W-w.reduce((a,c)=>a+c,0);
  return new D.Table({visuallyRightToLeft:b.rtl,layout:D.TableLayoutType.FIXED,width:{size:W,type:D.WidthType.DXA},columnWidths:w,borders:{top:e,bottom:e,left:e,right:e,insideHorizontal:e,insideVertical:e},
    rows:b.rows.map((r,i)=>new D.TableRow({cantSplit:true,tableHeader:b.head&&!i&&b.rows.length>1,children:w.map((cw,j)=>{const c=plain(r[j]),top=b.head&&!i,rt=rtlOf(c)||(b.rtl&&!/[A-Za-z]/.test(c));
      return new D.TableCell({width:{size:cw,type:D.WidthType.DXA},verticalAlign:D.VerticalAlign.CENTER,margins:{top:70,bottom:70,left:110,right:110},shading:top?{type:D.ShadingType.CLEAR,fill:'E8EEFB',color:'auto'}:undefined,
        children:[para({t:'p',rtl:rt,text:c},{size:SIZE.cell,bold:top,cell:1,align:top?'center':/^[\d\u0660-\u0669.,\s%٫٬\-()]+$/.test(c)?'center':rt?'right':'left',brk:brk&&!i&&!j})]})})}))})}
async function toDocx(){await docxLib();const D=docx,tw=v=>Math.round(v/25.4*1440),W=tw(210-2*20),ch=[];let brk=false;
  for(const b of S.doc){if(b.t==='br'){brk=true;continue}
    if(b.t==='table'){if(brk)ch.push(new D.Paragraph({pageBreakBefore:true,spacing:{before:0,after:0},children:[]}));ch.push(table(b,W),new D.Paragraph({spacing:{before:0,after:120},children:[]}))}
    else ch.push(para(b,{brk}));brk=false}
  const rtl=S.doc.filter(b=>b.rtl).length*2>=S.doc.filter(b=>b.t!=='br').length;
  const d=new D.Document({title:S.name,creator:'برامج مبروك',styles:{default:{document:{run:{font:FONT,size:28,language:LANG},paragraph:{}}},
      paragraphStyles:[1,2,3].map(n=>({id:'Heading'+n,name:'heading '+n,basedOn:'Normal',next:'Normal',quickFormat:true,run:{font:FONT,bold:true,boldComplexScript:true,size:SIZE['h'+n]*2,sizeComplexScript:SIZE['h'+n]*2,color:n<3?NAVY:INK},paragraph:{spacing:{before:240,after:120}}}))},
    numbering:{config:[{reference:'dots',levels:[{level:0,format:D.LevelFormat.BULLET,text:'•',alignment:D.AlignmentType.START,style:{run:{font:'Arial'},paragraph:{indent:{start:520,hanging:300}}}}]}]},
    sections:[{properties:{bidi:rtl,page:{size:{width:tw(210),height:tw(297)},margin:{top:tw(20),bottom:tw(20),left:tw(20),right:tw(20),header:tw(10),footer:tw(10)}}},
      footers:{default:new D.Footer({children:[new D.Paragraph({alignment:D.AlignmentType.CENTER,children:[new D.TextRun({children:[D.PageNumber.CURRENT],size:20,color:'6B7591',font:FONT})]})]})},
      children:ch.length?ch:[new D.Paragraph({children:[]})]}]});
  // إعادة ضغط الملف من غير مداخل المجلدات، لأن بعض الخدمات بترفضها
  const a=await JSZip.loadAsync(await D.Packer.toBlob(d)),z=new JSZip;for(const f of Object.values(a.files))if(!f.dir)z.file(f.name,await f.async('uint8array'),{createFolders:false});
  return z.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'})}

// ---- صفحات A4 جاهزة للطباعة (للـ PDF والطباعة) ----
const PT=595.28,PH=841.89,MG=56.7,DPI=200,K=DPI/72;
const fam='"Naskh","Noto Naskh Arabic","Times New Roman",serif';
async function pages(){await fonts();const out=[],CW=PT-2*MG;let c,g,y;
  const page=()=>{[c,g]=canvas(PT*K,PH*K);g.scale(K,K);g.textBaseline='alphabetic';out.push(c);y=MG};
  const font=(sz,b)=>{g.font=`${b?700:400} ${sz}px ${fam}`};
  const wrap=(t,sz,b,w,rtl)=>{font(sz,b);g.direction=rtl?'rtl':'ltr';const ws=t.split(/\s+/).filter(Boolean),L=[];let cur='';
    for(const wd of ws){const n=cur?cur+' '+wd:wd;if(cur&&g.measureText(n).width>w){L.push(cur);cur=wd}else cur=n;
      while(g.measureText(cur).width>w&&cur.length>1){let k=cur.length-1;while(k>1&&g.measureText(cur.slice(0,k)).width>w)k--;L.push(cur.slice(0,k));cur=cur.slice(k)}}
    if(cur)L.push(cur);return L};
  const mono=s=>{const a=/[\u0600-\u06ff]/.test(s),l=/[A-Za-z0-9]/.test(s);return !(a&&l)};
  const line=(s,x0,w,yb,al,rtl,last,sz,b,col)=>{font(sz,b);g.fillStyle=col;g.direction=rtl?'rtl':'ltr';const tw=g.measureText(s).width;
    if(al==='justify'&&!last&&tw<w&&tw>w*.7&&mono(s)&&/\s/.test(s)){const ws=s.split(' '),sp=(w-ws.reduce((a,q)=>a+g.measureText(q).width,0))/(ws.length-1);let x=rtl?x0+w:x0;g.textAlign=rtl?'right':'left';for(const q of ws){g.fillText(q,x,yb);x+=(rtl?-1:1)*(g.measureText(q).width+sp)}return}
    const a=al==='justify'?rtl?'right':'left':al;g.textAlign=a==='center'?'center':a==='right'?'right':'left';
    // في وضع rtl نقطة البداية هي اليمين
    g.fillText(s,a==='center'?x0+w/2:a==='right'?x0+w:x0,yb)};
  const ensure=h=>{if(y+h>PH-MG)page()};
  page();let brk=false;
  for(const b of S.doc){if(b.t==='br'){brk=true;continue}if(brk&&y>MG+1)page();brk=false;
    if(b.t==='table'){const n=Math.max(...b.rows.map(r=>r.length)),w=colW(b.rows,CW),pad=5,sz=SIZE.cell,lh=sz*1.55;
      const cells=b.rows.map((r,i)=>w.map((cw,j)=>{const t=plain(r[j]),rt=rtlOf(t)||(b.rtl&&!/[A-Za-z]/.test(t)),hd=b.head&&!i;return{t,rt,hd,L:wrap(t,sz,hd,cw-2*pad,rt)}}));
      const rowH=r=>Math.max(1,...r.map(q=>q.L.length))*lh+2*pad;
      const drawRow=(r,i)=>{const h=rowH(r);let x=b.rtl?MG+CW:MG;for(const [j,q] of r.entries()){const cw=w[j],x0=b.rtl?x-cw:x;
          if(q.hd){g.fillStyle='#E8EEFB';g.fillRect(x0,y,cw,h)}g.strokeStyle='#8C9AB8';g.lineWidth=.7;g.strokeRect(x0,y,cw,h);
          const num=/^[\d\u0660-\u0669.,\s%٫٬\-()]+$/.test(q.t),al=q.hd||num?'center':q.rt?'right':'left';
          q.L.forEach((s,k)=>line(s,x0+pad,cw-2*pad,y+pad+(k+1)*lh-lh*.32,al,q.rt,true,sz,q.hd,'#111'));x+=b.rtl?-cw:cw}y+=h};
      ensure(rowH(cells[0])+(cells[1]?rowH(cells[1]):0));
      cells.forEach((r,i)=>{if(y+rowH(r)>PH-MG){page();if(b.head&&i)drawRow(cells[0],0)}drawRow(r,i)});y+=10;continue}
    const h=/^h/.test(b.t),sz=SIZE[b.t]||14,bold=h||!!b.bold,lh=sz*(h?1.5:1.75),col=h&&b.t!=='h3'?'#1F3B73':'#111';
    let t=plain(b.text),ind=0;const m=b.t==='li'&&/^([•●▪◦·○■□►✓✔\-–*])\s*/.exec(t);if(m){t=t.slice(m[0].length);ind=18}
    if(!t)continue;const before=h?(b.t==='h1'?6:12):0,after=h?6:b.t==='li'?3:8,L=wrap(t,sz,bold,CW-ind,b.rtl);
    if(h)ensure(before+L.length*lh+lh*2);y+=before;
    L.forEach((s,k)=>{ensure(lh);const x0=b.rtl?MG:MG+ind;if(m&&!k){font(sz,0);g.fillStyle=col;g.textAlign='center';g.fillText('•',b.rtl?MG+CW-ind/2:MG+ind/2,y+lh*.72)}
      line(s,x0,CW-ind,y+lh*.72,b.align,b.rtl,k===L.length-1,sz,bold,col);y+=lh});
    if(b.t==='h1'){g.strokeStyle='#BCCDE4';g.lineWidth=1.2;g.beginPath();g.moveTo(MG,y+1);g.lineTo(MG+CW,y+1);g.stroke();y+=4}
    y+=after}
  out.forEach((c,i)=>{const x=c.getContext('2d');x.save();x.setTransform(K,0,0,K,0,0);x.font=`400 10px ${fam}`;x.fillStyle='#6B7591';x.textAlign='center';x.direction='ltr';x.fillText(String(i+1),PT/2,PH-MG/2+3);x.restore()});
  return out}
async function toPdf(){const cs=await pages(),E=new TextEncoder,o=[],at=[];let n=0;const w=s=>{const a=typeof s==='string'?E.encode(s):s;o.push(a);n+=a.length},obj=(i,f)=>{at[i]=n;w(`${i} 0 obj\n`);f();w('\nendobj\n')};
  w('%PDF-1.4\n');w(new Uint8Array([37,226,227,207,211,10]));obj(1,()=>w('<</Type/Catalog/Pages 2 0 R>>'));obj(2,()=>w(`<</Type/Pages/Count ${cs.length}/Kids[${cs.map((_,i)=>`${3+i*3} 0 R`).join(' ')}]>>`));
  for(const [i,c] of cs.entries()){const d=new Uint8Array(await(await new Promise(r=>c.toBlob(r,'image/jpeg',.9))).arrayBuffer()),k=3+i*3,s=`q ${PT} 0 0 ${PH} 0 0 cm /I Do Q`;
    obj(k,()=>w(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${PT} ${PH}]/Resources<</XObject<</I ${k+2} 0 R>>>>/Contents ${k+1} 0 R>>`));obj(k+1,()=>w(`<</Length ${s.length}>>stream\n${s}\nendstream`));
    obj(k+2,()=>{w(`<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${d.length}>>stream\n`);w(d);w('\nendstream')})}
  const x=n,N=3+cs.length*3;w(`xref\n0 ${N}\n0000000000 65535 f \n${Array.from({length:N-1},(_,i)=>String(at[i+1]).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<</Size ${N}/Root 1 0 R/Info<<>>>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(o,{type:'application/pdf'})}

// ---- نزّل / إرسال / طباعة ----
async function file(){const P=S.fmt==='pdf',b=await(P?toPdf():toDocx());return new File([b],S.name.replace(/[\\/:*?"<>|]+/g,' ').slice(0,80)+(P?'.pdf':'.docx'),{type:b.type})}
async function save(){busyBtn('save',true);try{const f=ready||=await file();const u=URL.createObjectURL(f);el('a',{href:u,download:f.name}).click();setTimeout(()=>URL.revokeObjectURL(u),60000);say(`اتحفظ «${f.name}» في التنزيلات.`)}catch(e){console.error(e);say('تعذّر تجهيز الملف. جرّب تاني.',1)}busyBtn('save',false)}
async function send(){busyBtn('send',true);try{const f=ready||=await file();
    if(navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f],title:f.name})}catch(e){if(e?.name!=='AbortError')throw e}}
    else{const u=URL.createObjectURL(f);el('a',{href:u,download:f.name}).click();setTimeout(()=>URL.revokeObjectURL(u),60000);say(`الجهاز ده مابيدعمش الإرسال المباشر، فالملف اتحفظ في التنزيلات وتقدر تبعته من هناك.`)}}
  catch(e){console.error(e);say('تعذّر الإرسال. جرّب «نزّل» وابعته من التنزيلات.',1)}busyBtn('send',false)}
async function print(){busyBtn('print',true);try{const cs=await pages(),fr=el('iframe',{title:'طباعة'});fr.style.cssText='position:fixed;width:0;height:0;border:0;left:-9999px';document.body.append(fr);
    const d=fr.contentDocument;d.open();d.write(`<!doctype html><html><head><title>${S.name.replace(/[<&]/g,'')}</title><style>@page{size:A4;margin:0}html,body{margin:0}img{display:block;width:210mm;height:297mm;page-break-after:always;break-after:page}img:last-child{page-break-after:auto;break-after:auto}</style></head><body>${cs.map(c=>`<img src="${c.toDataURL('image/jpeg',.92)}">`).join('')}</body></html>`);d.close();
    await Promise.all([...d.images].map(i=>i.decode().catch(()=>{})));fr.contentWindow.focus();fr.contentWindow.print();setTimeout(()=>fr.remove(),60000)}
  catch(e){console.error(e);say('تعذّرت الطباعة. نزّل الملف واطبعه من الجهاز.',1)}busyBtn('print',false)}
function busyBtn(i,on){const b=$(i);b.disabled=on;b.classList.toggle('wait',on)}

// ---- الأزرار ----
$('pick').onchange=e=>{add(e.target.files);e.target.value=''};
$('add').onclick=()=>$('pick').click();$('choose').onclick=()=>$('pick').click();
const pasteBtn=async()=>{try{const it=await navigator.clipboard.read(),fs=[];for(const i of it)for(const t of i.types)if(/^image\/|application\/pdf/.test(t)){const b=await i.getType(t);fs.push(new File([b],'صورة ملصوقة.'+(t.split('/')[1]||'png'),{type:t}))}
  if(fs.length)add(fs);else say('مافيش صورة متنسخة. انسخ الصورة الأول، أو دوس Ctrl+V هنا.',1)}catch{say('دوس Ctrl+V في الصفحة عشان تلصق الصورة.',1)}};
$('paste').onclick=pasteBtn;
addEventListener('paste',e=>{const fs=[...(e.clipboardData?.files||[])];if(fs.length){e.preventDefault();add(fs)}});
const dz=$('start');for(const t of ['dragover','dragleave','drop'])addEventListener(t,e=>{if(!e.dataTransfer?.types?.includes('Files'))return;e.preventDefault();dz.classList.toggle('over',t==='dragover');if(t==='drop')add(e.dataTransfer.files)});
const go=f=>async()=>{S.fmt=f;ready=null;if(!S.pages.length){$('pick').click();return}if(!S.doc)await convert();else{draw();$('doc').scrollIntoView({behavior:'smooth',block:'start'})}buttons()};
$('toW').onclick=go('docx');$('toP').onclick=go('pdf');
$('stop').onclick=()=>stopper?.abort();
$('save').onclick=save;$('send').onclick=send;$('print').onclick=print;
$('again').onclick=()=>{if(S.busy)return;S.pages=[];S.doc=null;ready=null;say('');draw();scrollTo({top:0,behavior:'smooth'})};
if(!navigator.canShare)$('send').title='لو الجهاز مابيدعمش الإرسال، الملف هيتحفظ وتبعته من التنزيلات';
self.__w={S,group,logical};
draw();
}
