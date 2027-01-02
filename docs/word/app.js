// PDF إلى Word — برامج مبروك
// كل حاجة بتحصل على جهاز المستخدم: الملف مابيترفعش على أي سيرفر.
{
const $=i=>document.getElementById(i);
const el=(t,p={},...k)=>{const e=Object.assign(document.createElement(t),p);e.append(...k);return e};
const T='../tool/',MAX=30;
const S={pages:[],doc:null,shots:null,fmt:'docx',busy:false,name:'مستند'};
let stopper=null,ready=null;

// اللي معروض دلوقتي: الصور لو الاختيار «صورة»، وإلا المستند
// Word بطريقتين: كلام بيتعدّل، أو صورة الورقة نفسها (S.pic)
const asPic=()=>S.fmt==='img'||S.fmt==='docx'&&!!S.pic,out=()=>asPic()?S.shots:S.doc;
const say=(t,bad)=>{const m=$('msg');m.textContent=t||'';m.hidden=!t;m.classList.toggle('bad',!!bad)};
const prog=(t,k=0,n=1,name='')=>{const h=$('dash');h.hidden=!t;if(!t){self.dash.hide();return}$('doc').hidden=true;self.dash.show(h,{text:t,page:k,pages:n,name,stop:S.busy?()=>stopper?.abort():null})};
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
  await script(T+'ocr-chars.js');self.OCRDATA={wasm:w,det:d,ar:a,en:e,...self.OCRCHARS};await script('ocr.js?v=3')});

// ---- إضافة الملفات ----
const canvas=(w,h)=>{const c=el('canvas',{width:Math.round(w),height:Math.round(h)}),x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);return[c,x]};
// المحرك بيجهز أول ما الورقة المتصوّرة تترفع، مش لما تدوس «حوّل»
const warm=()=>ocr().then(()=>localOCR.warm()).catch(()=>{});
// fresh: ملف جديد مكان القديم. القديم بيتشال بعد ما الجديد يتفتح فعلًا
async function add(files,fresh){
  if(S.busy)return;say('');files=[...files].filter(Boolean);if(!files.length)return;
  const old=S.pages,nm=S.name;if(fresh)S.pages=[];
  if(!S.pages.length){const f=files[0];S.name=(f.name||'').replace(/\.[^.]+$/,'').trim()||'مستند'}
  for(const f of files){
    if(S.pages.length>=MAX){say(`الحد الأقصى ${MAX} صفحة في المرة.`);break}
    try{
      if(f.type==='application/pdf'||/\.pdf$/i.test(f.name||'')){
        prog('بيفتح الملف…',0,1,f.name);await pdfjs();
        const d=await pdfjsLib.getDocument({data:await f.arrayBuffer(),isEvalSupported:false}).promise;
        for(let n=1;n<=d.numPages&&S.pages.length<MAX;n++)S.pages.push({id:Math.random().toString(36).slice(2),name:f.name,n,of:d.numPages,pdf:d,pg:n});d.getPage(1).then(g=>g.getTextContent()).then(c=>{if(!c.items.some(x=>/[\p{L}\p{N}]/u.test(x.str)))warm()}).catch(()=>{});
        if(d.numPages>MAX)say(`الملف فيه ${d.numPages} صفحة، واتحمّل منه أول ${MAX}.`);
      }else if(/^image\//.test(f.type)||/\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name||'')){
        const b=await createImageBitmap(f,{imageOrientation:'from-image'}),k=Math.min(1,2600/Math.max(b.width,b.height)),[c,x]=canvas(b.width*k,b.height*k);
        x.drawImage(b,0,0,c.width,c.height);const img=c.toDataURL('image/jpeg',.92),again=(S.pages.length?S.pages:old).some(p=>p.img===img);
        if(again){say('الصورة دي متضافة فعلًا. عشان تضيف صورة تانية، انسخها الأول وبعدين الصق.');continue}
        S.pages.push({id:Math.random().toString(36).slice(2),name:/^(ملصوق|image)\.\w+$/.test(f.name||'image.png')?`صورة ${S.shot=(S.pages.length?S.shot||0:0)+1}`:f.name,img});warm();
      }else say(`"${f.name}" مش PDF ولا صورة.`,1);
    }catch(e){console.error(e);say(`تعذّر فتح "${f.name||'الملف'}". استخدم PDF من غير كلمة سر، أو صورة JPG أو PNG.`,1)}
  }
  prog('');if(fresh&&!S.pages.length&&old.length){S.pages=old;S.name=nm;draw();return}
  if(fresh&&old.length&&!$('msg').textContent.trim())say('اتشال القديم وبقى الجديد مكانه. عشان تزوّد على الموجود دوس «إضافة».');S.doc=S.shots=null;S.pic=false;ready=null;draw()}

const {rtlOf,punct,fixText}=self.PdfLayout,group=self.PdfLayout.group,
  // الملف العادي بيتنقل بشكل صفحته؛ ولو حصلت مشكلة بيرجع للترتيب البسيط
  fromText=async p=>{const g=await p.pdf.getPage(p.pg);try{const r=await self.PdfLayout.page(g);if(r){p.geo=r;return r.blocks}}catch(e){console.warn(e)}return self.PdfLayout.read(g)};
// مكان كل حاجة بالنسبة لهوامش الملف كله، والمسافة اللي قبلها محسوبة من آخر اللي فوقها
// جدول أعرض من الصفحة: بيضيق هو بس، من غير ما يلمس مسافات باقي الصفحات
function fit(b,iw){const s=Math.min(1,iw/b.full);if(s<1){b.w=b.w.map(w=>w*s);b.off=0;b.k=b.k.map(r=>r.map(k=>k&&{...k,sz:(k.sz||9)*s}))}b.full=iw;return b}
// صفحة كلامها مكتوب فوق رسومات: كل كلام بيتثبت في مكانه لوحده، فمفيش سطر بيزق اللي تحته
const pinned=o=>!!o.im?.length&&(o.pic||o.blocks.filter(b=>{const x=(b.X0+b.X1)/2,y=(b.top+b.bot)/2;return o.im.some(m=>x>m.x&&x<m.x+m.w&&y>m.y&&y<m.y+m.h)}).length*4>=o.blocks.length);
function place(p,g){const iw=g.w-2*g.m,pin=pinned(p.geo);let cur=g.t;return p.geo.blocks.map((b,i)=>{const n={...b,rows:b.rows?.map(r=>[...r])};if(!i)n.im=p.geo.im;
    if(pin){n.at=b.top;if(b.t==='table'&&!b.nb){if(i&&cur===g.t)cur++;n.gap=Math.max(0,b.top-cur);cur=Math.max(cur,b.top)+b.bot-b.top}else n.gap=0}else{
    n.gap=Math.max(0,b.top-cur);const at=Math.max(cur,b.top);cur=at+b.bot-b.top;
    // صورة: الارتفاع اللي الصف هياخده فعلًا، فالمسافة اللي بعده بتعوّض الفرق
    if(p.geo.pic&&b.t==='table'&&b.nb)cur=at+(p.geo.blocks[i-1]?.t==='table'?Math.max(0,1-n.gap):0)+b.rows.reduce((s,r,j)=>s+Math.max(b.h[j],...b.k[j].map(k=>k?Math.max(0,b.h[j]/2+(k.d||0)-k.sz*.6)+k.sz*1.2:0)),0)}
    if(b.t==='table'){n.full=b.X1-b.X0;n.off=Math.max(0,b.rtl?g.w-g.m-b.X1:b.X0-g.m);return fit(n,iw)}
    const l=b.X0-g.m,r=g.w-g.m-b.X1,c=l-r;if(b.align==='center'){n.il=Math.max(0,c);n.ir=Math.max(0,-c)}else if(b.n>1){n.il=Math.max(0,l-1);n.ir=Math.max(0,r-1)}else if(b.align==='left')n.il=Math.max(0,l);else n.ir=Math.max(0,r);return n})}
const AR=/[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufefc]/,ARg=new RegExp(AR.source,'g'),LAT=/[A-Za-z\u00c0-\u024f]/g;
const fixParens=b=>b;

// ---- قراءة الصور والورق المتصوّر ----
async function render(page,max=2200,type='image/png'){
  if(page.img)return page.img;const pg=await page.pdf.getPage(page.pg),v=pg.getViewport({scale:1}),k=max/Math.max(v.width,v.height),[c,x]=canvas(v.width*k,v.height*k);
  await pg.render({canvasContext:x,viewport:pg.getViewport({scale:k})}).promise;return c.toDataURL(type,.92)}// PNG: ضغط الـJPEG بيمسح خطوط الجدول الباهتة

// ورقة فيها جدول بخطوط: نفس أعمدة الورقة ومقاساتها وخطها (نفس محرك صفحة الإكسل)
// قراية تانية للخانات المشكوك فيها: كلها بتتقص وتتكبّر وتتحط في صورة واحدة وتتقري مرة كمان
async function second(s,tell){
  const lat=x=>String(x).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)),money=/^-?\d{1,3}(,\d{3})*\.\d{2}$/,fx=s.flat.getContext('2d'),key=q=>q[0]+','+q[1],odd=new Set(s.unsure.map(key)),todo=[];
  const ink=b=>{const w=Math.floor(b[2]-b[0]),h=Math.floor(b[3]-b[1]);if(w<6||h<6)return false;const m=s.hm*.12,d=fx.getImageData(b[0]|0,b[1]|0,w,h).data;let n=0,y0=h,y1=0;for(let y=Math.ceil(m);y<h-m;y++)for(let x=Math.ceil(m);x<w-m;x++)if(d[(y*w+x)*4+1]<140){n++;y0=Math.min(y0,y);y1=Math.max(y1,y)}return n>=8&&y1-y0>s.hm*.3};
  for(const a in s.box){const[r,c]=a.split(',').map(Number),x=lat(s.rows[r][c]||'').trim();const hd=s.tabs.some(t=>t.r===r)&&/\p{L}{3}/u.test(x)&&!self.PdfLayout.known(x);if(hd){todo.push({r,c,x,b:s.box[a],hd});continue}if(!x?ink(s.box[a]):odd.has(a)&&/\d/.test(x)&&!/\p{L}{2}/u.test(x))todo.push({r,c,x,b:s.box[a],z:/^\d{9,}$/.test(x)?2.2:1.5})}
  // تليفون أو رقم قومي أو حساب: بيتقرا بشكلين (تكبير أكتر، وتنعيم)، والتعليم مابيتشالش غير لو كل القرايات متفقة
  todo.sort((a,b)=>(a.z||1.5)-(b.z||1.5));for(const q of todo.filter(q=>q.z>2))todo.push(q.twin={r:q.r,c:q.c,b:q.b,z:1.5,soft:1});
  if(!todo.length){for(const q of self.PdfLayout.math(s.rows,s.tabs))s.unsure.push(q);return s}tell?.('بيتأكد من الأرقام…');const pad=26,N=26;
  for(let i=0;i<todo.length&&i<N*7;i+=N){if(stopper?.signal.aborted)throw{code:'cancelled'};const part=todo.slice(i,i+N);let y=pad;for(const q of part){q.y=y;q.z||=1.5;q.h=(q.b[3]-q.b[1])*q.z;y+=q.h+pad}
    const[c,x]=canvas(Math.max(700,...part.map(q=>(q.b[2]-q.b[0])*q.z+2*pad)),y);x.imageSmoothingQuality='high';for(const q of part){x.filter=q.soft?'blur(1.2px)':'none';x.drawImage(s.flat,q.b[0],q.b[1],q.b[2]-q.b[0],q.b[3]-q.b[1],pad,q.y,(q.b[2]-q.b[0])*q.z,q.h)}
    self.__ocrL=null;await localOCR.read(c.toDataURL('image/png'),()=>{},stopper?.signal);const[,h2]=self.__ocrWH||[c.width,c.height],k=c.height/h2;
    for(const l of self.__ocrL||[]){const m=(l.b.y0+l.b.y1)/2*k,q=part.find(q=>m>q.y-pad/2&&m<q.y+q.h+pad/2);if(q)(q.l||=[]).push(l)}}
  const col=(q,f)=>{const t=s.tabs.find(t=>q.r>=t.r&&q.r<t.r+t.n);if(!t)return[];const o=[];for(let r=t.r+1;r<t.r+t.n;r++)if(r!==q.r){const v=f(lat(s.rows[r][q.c]||'').trim());if(v!=null)o.push(v)}return o},drop=q=>{s.unsure=s.unsure.filter(u=>u[0]!==q.r||u[1]!==q.c)},mark=q=>{drop(q);s.unsure.push([q.r,q.c])};
  // في ورقة أرقامها إنجليزي، «٥.٥٥» هي صفر شكله خمسة عربي
  const ns=s.rows.flat().map(x=>String(x||'')).filter(x=>money.test(lat(x).trim())),west=ns.filter(x=>/\d/.test(x)).length>ns.length*.7,zero=t=>west&&/^[٥0\s.,،]+$/.test(t)&&/[.,،]/.test(t)?'0.00':t;
  const digits=q=>lat((q.l||[]).flatMap(l=>l.w).map(w=>w.t).join('')).replace(/[\s\u2047\ue000\ue001]/g,'');
  for(const q of todo){if(q.soft)continue;const raw=zero((q.l||[]).flatMap(l=>l.w).map(w=>w.t).join(' ')),sure=!/[\u2047\ue000]/.test(raw),t=lat(raw.replace(/[\u2047\ue000\ue001]/g,'')).trim(),B=t.replace(/\s/g,'');
    // راس عمود: القراية التانية بتتقبل لو كلها كلمات معروفة
    if(q.hd){const h=raw.replace(/[\u2047\ue000\ue001]/g,'').trim();if(h&&self.PdfLayout.known(h)){s.rows[q.r][q.c]=h;drop(q)}continue}
    if(!q.x){if(!B)continue;const nums=col(q,v=>v?/^[\d.,]+$/.test(v):null),num=nums.length>1&&nums.filter(Boolean).length>=nums.length*.8;if(num?!/^\d[\d.,]*$/.test(B):!sure||B.length<2)continue;s.rows[q.r][q.c]=num?B:t;s.look[q.r][q.c]||={...(s.look[q.r].find(k=>k)||{sz:9,b:false}),al:num?'center':'right'};
      const p=+lat(s.rows[q.r-1]?.[q.c]||''),n=+lat(s.rows[q.r+1]?.[q.c]||'');if(num&&/^\d{1,3}$/.test(B)&&(p&&+B===p+1||n&&+B===n-1))drop(q);else mark(q);continue}
    if(!/^[\d.,]+$/.test(B))continue;const A=q.x.replace(/\s/g,''),len=col(q,v=>/^\d{7,}$/.test(v)?v.length:null),top=len.sort((a,b)=>len.filter(v=>v===b).length-len.filter(v=>v===a).length)[0];
    if(q.twin&&digits(q.twin)!==B){mark(q);continue}if(A===B)drop(q);else if(/^\d+$/.test(B)&&top?B.length===top&&(A.length!==top||q.z>2):money.test(B)&&!money.test(A)){s.rows[q.r][q.c]=B;mark(q)}else mark(q)}
  // المسلسل: خانات فيها حبر وماتقرتش، وعددها بالظبط بيكمّل بين رقمين معروفين
  for(const t of s.tabs)for(const c of[t.c0,t.c1]){const v=[];for(let r=t.r+1;r<t.r+t.n;r++){const x=lat(s.rows[r][c]||'').trim();v.push({r,n:/^\d{1,3}$/.test(x)?+x:null,x,ink:!!x||todo.some(q=>q.r===r&&q.c===c)})}const z=v.filter(q=>q.ink),kn=z.filter(q=>q.n!=null);if(kn.length<2||kn.some((q,i)=>i&&q.n<=kn[i-1].n))continue;
    const west=/\d/.test(s.rows[kn[0].r][c]),fill=(a,n)=>a.forEach((q,i)=>{if(q.n!=null)return;const k=s.look[kn[0].r][c];s.rows[q.r][c]=west?String(n+i):String(n+i).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);s.look[q.r][c]=k;drop({r:q.r,c})});
    const f=z.indexOf(kn[0]);if(f>0&&kn[0].n===f+1)fill(z.slice(0,f),1);for(let i=1;i<kn.length;i++){const a=z.indexOf(kn[i-1]),b=z.indexOf(kn[i]);if(b-a>1&&kn[i].n-kn[i-1].n===b-a)fill(z.slice(a+1,b),kn[i-1].n+1)}}
  for(const q of self.PdfLayout.oddNums(s.rows,s.tabs))mark({r:q[0],c:q[1]});for(const q of self.PdfLayout.math(s.rows,s.tabs))mark({r:q[0],c:q[1]});return s}
// كل مبلغ ورقم طويل، حتى اللي المحرك واثق منه، بيتراجع على شكل كل رقم فيه. مختلف = القراية من الشكل، ومتعلّم أصفر
async function eye(s){await self.DigitEye.load();const g=s.flat.getContext('2d'),lat=x=>String(x).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  for(const a in s.box){const[r,c]=a.split(',').map(Number),x=String(s.rows[r][c]||'').trim(),v=lat(x);if(!/^-?\d{1,3}(,\d{3})*\.\d{2}$|^\d{7,}$/.test(v))continue;
    const e=self.DigitEye.read(g,s.box[a],s.hm,/\d/.test(x)),z=v.replace(/\D/g,'');if(!e||e.s.length!==z.length||e.s===z||e.c<.9)continue;
    let i=0;s.rows[r][c]=x.replace(/[\d٠-٩]/g,d=>/\d/.test(d)?e.s[i++]:'٠١٢٣٤٥٦٧٨٩'[e.s[i++]]);if(!s.unsure.some(u=>u[0]===r&&u[1]===c))s.unsure.push([r,c])}}
async function asPaper(L,W,H,img,rest,tell){
  const s=await self.PdfLayout.scanSheet({L,WH:[W,H],img,pw:W>H*1.1?PH:PT});if(!s||!s.tabs.length)return null;
  await second(s,tell).catch(e=>{if(e?.code==='cancelled')throw e;console.warn(e)});
  await eye(s).catch(e=>console.warn(e));
  // كلام أعرض من خانته: خطه بيصغر سنة بدل ما ينزل سطر تاني
  {const g=canvas(4,4)[1];s.rows.forEach((l,r)=>l.forEach((t,c)=>{const k=s.look[r][c];if(!t||!k||/\n/.test(t))return;const m=s.merges.find(m=>m[0]===r&&m[1]===c),w=sum(s.widths.slice(c,(m?m[3]:c)+1))-5;g.font=`${k.b?700:400} ${k.sz}px Arial`;const n=g.measureText(t).width*1.04;if(n>w&&n<w*1.35)s.look[r][c]={...k,sz:Math.floor(k.sz*w/n*2)/2}}))}
  const un=new Set(s.unsure.map(q=>q.join())),cell=(r,c)=>{const t=s.rows[r][c]||'';return t&&un.has(r+','+c)?'\ue000'+t+'\ue001':t},out=[];let gap=0;
  const grid=(r0,r1,c0,c1,nb)=>({t:'table',x:1,nb,rtl:s.rtl,rows:Array.from({length:r1-r0},(_,i)=>Array.from({length:c1-c0+1},(_,j)=>cell(r0+i,c0+j))),k:s.look.slice(r0,r1).map(l=>l.slice(c0,c1+1)),w:s.widths.slice(c0,c1+1),h:s.heights.slice(r0,r1),
    // مكان الجدول في الورقة
    m:s.merges.filter(m=>m[0]>=r0&&m[2]<r1&&m[1]>=c0&&m[3]<=c1).map(m=>[m[0]-r0,m[1]-c0,m[2]-r0,m[3]-c0]),off:s.widths.slice(0,c0).reduce((a,b)=>a+b,0),full:s.widths.reduce((a,b)=>a+b,0),gap});
  // خطاب جواه جدول: الكلام بيفضل فقرات وعناوين، والجدول في مكانه بينهم
  const FY=l=>(l.b.y0+l.b.y1)/2-s.sh*(l.b.x0+l.b.x1)/2,free=L.filter(l=>!s.tabs.some(t=>FY(l)>t.y0/s.k&&FY(l)<t.y1/s.k));
  if(free.filter(l=>l.b.x1-l.b.x0>W*.55).length>=2){const X0=Math.min(...free.map(l=>l.b.x0)),X1=Math.max(...free.map(l=>l.b.x1)),wide=(X1-X0)*s.k,fl=rest(free).map(b=>({y:b.y,b}));
    for(const t of s.tabs){gap=6;const g=grid(t.r,t.r+t.n,t.c0,t.c1),bx=Object.keys(s.box).filter(a=>{const r=+a.split(',')[0];return r>=t.r&&r<t.r+t.n}).map(a=>s.box[a]),sk=s.sv*(t.y0+t.y1)/2/s.k,l=Math.min(...bx.map(b=>b[0]))+sk,r=Math.max(...bx.map(b=>b[2]))+sk,tw=sum(g.w);if(wide>tw){g.full=wide;g.off=Math.max(0,Math.min(wide-tw,(s.rtl?X1-r:l-X0)*s.k));if(g.off<wide*.03)g.off=0}fl.push({y:t.y0/s.k+s.sh*W/2,b:g})}
    return fl.sort((a,b)=>a.y-b.y).map(q=>q.b)}
  const text=(r0,r1)=>{    for(let r=r0;r<r1;r++){const cs=s.rows[r].map((t,c)=>t?c:-1).filter(c=>c>=0);if(!cs.length){gap+=s.heights[r];continue}
      if(cs.length===1){const k=s.look[r][cs[0]]||{sz:11,al:'center'},t=cell(r,cs[0]);out.push({t:'p',x:1,text:t,rtl:rtlOf(t),align:k.al,bold:k.b,sz:k.sz,gap})}else out.push(grid(r,r+1,0,s.widths.length-1,1));gap=0}};
  let at=0;for(const t of s.tabs){text(at,t.r);out.push(grid(t.r,t.r+t.n,t.c0,t.c1));gap=0;at=t.r+t.n}text(at,s.rows.length);return out}
async function fromImage(page,tell){
  await ocr();self.__ocrL=null;const src=await render(page),D=await self.PdfLayout.design(src).catch(e=>{console.warn(e);return null}),r=await localOCR.read(D?.img||src,n=>tell(`بيقرا الورقة… ${n}%`),stopper?.signal),L0=self.__ocrL||[],[W,H]=self.__ocrWH||[1000,1400];tell('بيرتب الجدول…');
  const im=await new Promise(res=>{const i=new Image;i.onload=()=>res(i);i.onerror=()=>res(null);i.src=r.src||src});// src فاضي = الورقة كانت معدولة من الأول
  // تصميم ملوّن: بيحتفظ بشكله زي ملف الـPDF. الجدول الحقيقي المليان بيفضل جدول
  if(im&&D&&!r.src){const s=await self.PdfLayout.scanSheet({L:L0,WH:[W,H],img:im.src,pw:PT}).catch(()=>null),real=s?.tabs.some(t=>{const C=t.c1-t.c0+1;if(C<3||t.n<3)return false;let n=0;for(let r=t.r;r<t.r+t.n;r++)for(let c=t.c0;c<=t.c1;c++)if(s.rows[r][c])n++;return n>C*t.n*.7});
    if(!real){await pdfjs();tell('بيتعرّف على الخط…');const o={L:L0,WH:[W,H],img:src,clean:D.img,boxes:D.boxes,base:r.base},faces=await self.PdfLayout.faceOf(o).catch(e=>{console.warn(e);return[]});self.PdfLayout.respell(faces);const g=await self.PdfLayout.picture({...o,faces,eye:self.DigitEye&&await self.DigitEye.load().then(()=>self.DigitEye.read,()=>null)}).catch(e=>{console.warn(e);return null});if(g){page.geo=g;return g.blocks}}}
  // جدول متصوّر: خطه لو باين بوضوح، والمقاس بيتظبط عشان الكلام مايوسعش عن خانته
  let face=null;if(im){tell('بيتعرّف على الخط…');const fs=await self.PdfLayout.faceOf({L:L0.filter(l=>l.w),WH:[W,H],img:im.src,clean:im.src,boxes:[],base:'white'}).catch(e=>{console.warn(e);return[]}),f=fs[0];self.PdfLayout.respell(fs);if(f?.part>=.4)face=f.n}
  const x=im&&await asPaper(L0,W,H,im.src,l=>loose(l,W,H,im),tell).catch(e=>{if(e?.code==='cancelled')throw e;console.warn(e);return null});
  if(x&&face&&face!=='Arial'){const [,c]=canvas(4,4),fit=(v,s,b,w)=>{c.font=`${b?700:400} 100px "${face}"`;const n=Math.max(...plain(s).split('\n').map(q=>c.measureText(q).width))/100;let z=v||9;while(z>5&&n*z>w)z-=.5;return z};
    for(const b of x)if(b.x){if(b.k){const M=spans(b);b.k=b.k.map((r,i)=>r.map((k,j)=>{const m=k&&M(i,j);return m?{...k,f:face,sz:/\n/.test(b.rows[i][j])?k.sz:fit(k.sz,b.rows[i][j],k.b,sum(b.w.slice(j,j+m[1]))-6)}:k}))}else b.f=face}}
  return x||loose(L0,W,H,im)}
function loose(L,W,H,im){
  // كل قطعة كلام بمكانها → سطور → عناوين وفقرات وجداول (نفس طريقة ملفات PDF)
  // خطوط الجدول الرأسية في الصورة هي اللي بتفصل الخانات
  let vis=null;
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
      const at=t=>prog(t,k,S.pages.length,p.name);at('بيقرا الكلام…');if(!k)$('dash').scrollIntoView({behavior:'smooth',block:'center'});
      let b=p.blocks;
      if(!b&&p.pdf)b=await fromText(p).catch(e=>{console.warn(e);return null});
      if(!b||!b.length){if(!window.localOCR)at('بيجهّز محرك قراءة الصور لأول مرة (حوالي 50 ميجا)…');
        b=await fromImage(p,at);p.scan=true}
      if(stopper.signal.aborted)throw{code:'cancelled'};
      p.blocks=b}
    const ds=S.pages.filter(p=>p.geo),g=ds.length?{m:Math.min(...ds.map(p=>p.geo.m)),t:Math.min(...ds.map(p=>p.geo.t)),...ds.map(p=>({w:p.geo.W,h:p.geo.H})).sort((a,b)=>b.w-a.w)[0]}:null;
    for(const [k,p] of S.pages.entries()){if(k)doc.push({t:'br'});doc.push(...(p.geo?place(p,g):p.blocks.map(x=>{const n={...x,rows:x.rows?.map(r=>[...r])};return g&&n.x&&n.t==='table'&&n.full>g.w-2*g.m?fit(n,g.w-2*g.m):n})))}
    S.geo=g;S.doc=doc;ready=null;prog('');
    if(!doc.some(b=>b.t!=='br'))say('مالقيتش كلام في الملف. لو الصورة مش واضحة صوّرها تاني في نور كويس.',1);
  }catch(e){console.error(e);prog('');say(e?.code==='cancelled'?'اتوقف التحويل.':'حصل خطأ في التحويل. جرّب تاني، أو جرّب صورة أوضح.',1)}
  S.busy=false;stopper=null;draw();if(S.doc)$('doc').scrollIntoView({behavior:'smooth',block:'start'})}

// ---- العرض والتعديل ----
// الأصفر في المعاينة بس: كلمة المحرك مش متأكد منها. بيختفي لما تعدّلها، ومابيطلعش في الملف
const HL=s=>{const F=document.createDocumentFragment();let f=F;for(const q of String(s).split(/(\u2047|\ue000[^\ue001]*\ue001|[\ue002\ue003])/)){if(!q)continue;if(q==='\ue002'){F.append(f=el('b'));continue}if(q==='\ue003'){f=F;continue}if(q==='\u2047')f.append(el('mark',{textContent:'؟',title:'كلمة مش واضحة، اكتبها بنفسك'}));else if(q[0]==='\ue000')f.append(el('mark',{textContent:q.slice(1,-1),title:'راجع الكلمة دي'}));else f.append(q)}return F};
function editable(tag,get,set,rtl,cls){const e=el(tag,{className:cls||''});e.dir=rtl?'rtl':'ltr';e.append(HL(get()));e.contentEditable='true';e.spellcheck=false;
  e.oninput=()=>{const s=getSelection(),m=s.anchorNode?.parentElement?.closest('mark');if(m&&e.contains(m)){const r=document.createRange(),off=s.anchorOffset,tx=document.createTextNode(m.textContent==='؟'?'':m.textContent);m.replaceWith(tx);r.setStart(tx,Math.min(off,tx.length));r.collapse(true);s.removeAllRanges();s.addRange(r)}set(ser(e));ready=null};return e}
const ser=e=>{let s='';for(const n of e.childNodes)s+=n.nodeName==='MARK'?(n.textContent==='؟'?'\u2047':'\ue000'+n.textContent+'\ue001'):n.nodeName==='BR'?'\n':n.nodeType===1?/^(B|STRONG)$/.test(n.nodeName)&&n.textContent.trim()?'\ue002'+ser(n)+'\ue003':ser(n):n.textContent;return s.replace(/\n+$/,'')};
// خط ولون الكلام وخلفية الخانة زي الأصل
const css=k=>(k.f?`;font-family:"${k.f}","Noto Naskh Arabic",Arial,sans-serif`:'')+(k.fg?`;color:#${k.fg}`:'')+(k.bg?`;background:#${k.bg}`:'');
function draw(){
  const has=S.pages.length>0;$('start').classList.toggle('mini',has);$('files').hidden=!has;$('acts').hidden=!has;
  const fl=$('flist');fl.textContent='';
  const seen=new Map;for(const p of S.pages){const k=p.pdf?p.name:p.id;if(!seen.has(k))seen.set(k,{name:p.name,n:0,pdf:!!p.pdf,img:p.img});seen.get(k).n++}
  for(const [k,f] of seen)fl.append(el('span',{className:'chip'+(f.img?' pic':'')},f.img?el('img',{src:f.img,alt:''}):el('span',{className:'ms',textContent:'picture_as_pdf'}),f.name+(f.n>1?` (${f.n} صفحة)`:''),el('button',{className:'x',type:'button',title:'شيل',textContent:'×',onclick(){if(S.busy)return;S.pages=S.pages.filter(p=>(p.pdf?p.name:p.id)!==k);S.doc=S.shots=null;S.pic=false;ready=null;draw()}})));
  const d=$('doc');d.textContent='';d.hidden=!out();$('bar').hidden=!out();
  const flip=(t,on)=>el('button',{className:'btn ghost sm flip',type:'button',textContent:t,async onclick(){if(S.busy)return;S.pic=on;ready=null;if(!out())await shoot();else draw();if(!out()){S.pic=false;draw()}}});
  if(asPic()){if(S.shots){S.shots.forEach((s,i)=>d.append(el('img',{src:s,className:'shot',alt:`صفحة ${i+1}`})));$('dsum').textContent=`${S.shots.length>1?S.shots.length+' صور':'صورة واحدة'} • نفس شكل الأصل`;if(S.fmt==='docx'){$('dsum').textContent=`${S.shots.length} صفحة • صورة طبق الأصل جوه ملف Word، والكلام اللي فيها مابيتعدّلش `;$('dsum').append(flip('رجّع الكلام اللي بيتعدّل',false))}}}
  else if(S.doc){const G=geo(),paper=()=>{const e=el('div',{className:'paper'+(G.x?' px':'')});if(G.x){if(!G.g)e.style.padding=G.m/G.pw*100+'%';else{e.style.setProperty('padding','0','important');e.style.display='flow-root';e.style.minHeight='0';e.style.aspectRatio=`${G.pw}/${G.ph}`}if(!G.g&&G.pw>G.ph)e.style.minHeight='0'};return e},pin=()=>{if(!G.x)return null;const e=el('div',{className:'pin'});if(G.g)e.style.margin=`${G.mt/G.pw*100}% ${G.m/G.pw*100}% 0`;return e},cq=v=>`calc(${(v/G.iw*100).toFixed(3)}cqw)`;let pg=paper(),box=pin();if(box==null)box=pg;if(box!==pg)pg.append(box);d.append(pg);
    for(const b of S.doc){if(b.t==='br'){pg=paper();box=pin();if(box==null)box=pg;if(box!==pg)pg.append(box);d.append(pg);continue}
      for(const m of b.im||[]){const i=el('img',{src:m.src,alt:'',className:'bk'});i.style.cssText=`left:${cq(m.x-G.m)};top:${cq(m.y-G.mt)};width:${cq(m.w)};height:${cq(m.h)}`;box.append(i)}
      if(b.x&&b.t==='table'){const t=el('table',{dir:b.rtl?'rtl':'ltr',className:b.nb?'x nb':'x'}),M=spans(b);t.style.cssText=`width:${cq(sum(b.w)*G.f)};margin:${cq(b.gap*G.f)} 0 0;margin-inline-start:${cq((G.iw-b.full*G.f)/2+b.off*G.f)}`;if(b.at!=null){t.style.position='absolute';t.style.top=cq(b.at-G.mt);t.style.insetInlineStart=0;t.style.marginTop=0;if(b.nb)t.style.pointerEvents='none'}t.append(el('colgroup',{},...b.w.map(w=>{const c=el('col');c.style.width=w/sum(b.w)*100+'%';return c})));
        b.rows.forEach((r,i)=>{const tr=el('tr');tr.style.height=cq(b.h[i]*G.f);r.forEach((c,j)=>{const m=M(i,j);if(!m)return;const k=b.k[i][j]||{},e=editable('td',()=>b.rows[i][j],v=>b.rows[i][j]=v,rtlOf(c)||b.rtl&&!/[A-Za-z]/.test(c)&&!NUM.test(plain(c)));if(m[0]>1)e.rowSpan=m[0];if(m[1]>1)e.colSpan=m[1];e.style.cssText=`text-align:${k.al||'center'};font-size:${cq((k.sz||9)*G.f)};font-weight:${k.b?700:400}${css(k)}`;if(b.nb){e.style.width=b.w[j]/sum(b.w)*100+'%';e.style.setProperty('padding-top',cq(Math.max(0,b.h[i]/2+(k.d||0)-(k.sz||9)*.575)*G.f),'important');if(b.at!=null){if(plain(c))e.style.pointerEvents='auto';if(!c.includes('\n'))e.style.whiteSpace='pre'}}tr.append(e)});t.append(tr)});box.append(t);continue}
      if(b.x){const e=editable('p',()=>b.text,v=>b.text=v,b.rtl,'x');e.style.cssText=`text-align:${b.align};font-size:${cq(b.sz*G.f)};font-weight:${b.bold?700:400}${css(b)};margin:${cq((b.gap||0)*G.f)} ${cq(b.ir||0)} 0 ${cq(b.il||0)}`+(b.lh?`;line-height:${cq(b.lh)};min-height:${cq(b.lh*b.n)}`:'');if(b.at!=null){e.style.position='absolute';e.style.top=cq(b.at-G.mt);e.style.left=e.style.right=0;e.style.marginTop=0;if(b.n===1)e.style.whiteSpace='pre'}box.append(e);continue}
      if(b.t==='table'){const t=el('table',{dir:b.rtl?'rtl':'ltr'});b.rows.forEach((r,i)=>{const tr=el('tr');r.forEach((c,j)=>tr.append(editable(b.head&&!i?'th':'td',()=>b.rows[i][j],v=>b.rows[i][j]=v,rtlOf(c)||b.rtl&&!LAT.test(c))));t.append(tr)});box.append(t);continue}
      box.append(editable(b.t==='li'?'p':b.t==='p'?'p':b.t,()=>b.text,v=>b.text=v,b.rtl,`k-${b.t} a-${b.align}${b.bold&&b.t==='p'?' b':''}`))}
    $('dsum').textContent=`${S.pages.length} صفحة • راجع الكلام، وتقدر تعدّل أي كلمة بالضغط عليها`+(S.doc.some(b=>/[\u2047\ue000]/.test(b.text||'')||b.rows?.some(r=>r.some(c=>/[\u2047\ue000]/.test(c))))?' • الأصفر = كلمة راجعها، وبيختفي لما تعدّلها':'');if(S.fmt==='docx')$('dsum').append(' ',flip('خلّيها صورة طبق الأصل',true))}
  buttons()}
function buttons(){const b=S.busy;for(const i of ['toW','toP','toI','add','paste'])$(i).disabled=b;
  for(const [i,f] of [['toW','docx'],['toP','pdf'],['toI','img']])$(i).classList.toggle('on',!!out()&&S.fmt===f);
  $('save').innerHTML=`<span class="ms" aria-hidden="true">download</span> نزّل ${S.fmt==='img'?S.shots?.length>1?'الصور':'الصورة':S.fmt==='pdf'?'ملف PDF':'ملف Word'}`;
  for(const i of ['save','send','print'])$(i).disabled=b||!out()}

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
const XFONT={ascii:'Arial',hAnsi:'Arial',cs:'Arial',eastAsia:'Arial'};
const NAVY='1F3B73',INK='111111';
const NUM=/^[\d\u0660-\u0669.,\s%٫٬\-()]+$/,sum=a=>a.reduce((x,y)=>x+y,0);
const PT=595.28,PH=841.89,DPI=200,K=DPI/72;
// مقاسات الصفحة: لو فيها جدول منقول بشكله، الهوامش بتتظبط على عرضه
function geo(){if(S.geo&&S.doc){const g=S.geo,iw=g.w-2*g.m,w=Math.max(iw,...S.doc.filter(b=>b.x&&b.t==='table').map(b=>b.full));return{x:true,g,m:g.m,mt:g.t,iw,pw:g.w,ph:g.h,f:Math.min(1,iw/w)}}
  const w=Math.max(0,...(S.doc||[]).filter(b=>b.x&&b.t==='table').map(b=>b.full));if(!w)return{x:false,m:56.7,f:1,iw:PT-113.4,pw:PT,ph:PH};
  // ورقة بالعرض بتطلع بالعرض
  const [pw,ph]=w>620?[PH,PT]:[PT,PH],m=Math.max(28,Math.min(56.7,(pw-w)/2)),iw=pw-2*m;return{x:true,m,iw,pw,ph,f:Math.min(1,iw/w)}}
// الخانات المدموجة: null = متغطية، وإلا [صفوف، أعمدة]
const spans=b=>(r,c)=>{const m=b.m.find(m=>r>=m[0]&&r<=m[2]&&c>=m[1]&&c<=m[3]);return!m?[1,1]:m[0]===r&&m[1]===c?[m[2]-m[0]+1,m[3]-m[1]+1]:null};
const rich=s=>String(s||'').replace(/[\u2047\ue000\ue001]/g,'').replace(/[ \t]+/g,' ').trim(),plain=s=>rich(s).replace(/[\ue002\ue003]/g,'').trim();
// كلام فيه جزء تقيل: [الجزء، تقيل؟]
const bits=(s,b)=>{const o=[];let on=!!b;for(const q of String(s).split(/([\ue002\ue003])/)){if(q==='\ue002')on=true;else if(q==='\ue003')on=!!b;else if(q)o.push([q,on])}return o};
const SIZE={h1:20,h2:16,h3:14,p:14,li:14,cell:12};
function runs(text,o,rtl){const D=docx,B=bits(text,o.bold),raw=B.map(q=>q[0]).join(''),fl=B.flatMap(([q,b])=>Array(q.length).fill(b));let S=split(raw,rtl).map(q=>[...q,!!o.bold]);
  if(fl.some(b=>b!==fl[0])&&S.map(q=>q[0]).join('').replace(/\u200e/g,'')===raw.replace(/\u200e/g,'')){let k=0;S=S.flatMap(([t,d])=>{const r=[];for(const ch of t.split('')){while(ch!=='\u200e'&&raw[k]==='\u200e')k++;const b=ch==='\u200e'?r.at(-1)?.[2]??!!fl[k]:fl[k++];if(r.length&&r.at(-1)[2]===b)r.at(-1)[0]+=ch;else r.push([ch,d,b])}return r})}
  return S.map(([t,dir,b])=>new D.TextRun({text:t,rightToLeft:dir,bold:b,boldComplexScript:b,size:o.size*2,sizeComplexScript:o.size*2,color:o.color||INK,font:o.font||FONT,language:LANG}))}
const fnt=f=>f?{ascii:f,hAnsi:f,cs:f,eastAsia:f}:XFONT;
function para(b,o={}){const D=docx,A=D.AlignmentType,rtl=b.rtl,t=b.t,h=/^h/.test(t),size=o.size||b.sz||SIZE[t]||14,bold=h||!!b.bold||!!o.bold;
  const li=t==='li';let text=(li?plain:rich)(o.text??b.text);const m=li&&/^([•●▪◦·○■□►✓✔\-–*])\s*/.exec(text);if(m)text=text.slice(m[0].length);
  const al=o.align||b.align,alignment=al==='center'?A.CENTER:al==='justify'?A.BOTH:(al==='left')===rtl?A.END:A.START;
  return new D.Paragraph({children:runs(text,{bold,size,color:o.fg||b.fg||(h&&t!=='h3'?NAVY:INK),font:o.x!=null?fnt(o.f||b.f):0},rtl),bidirectional:rtl,alignment,heading:h?D.HeadingLevel['HEADING_'+t[1]]:undefined,
    numbering:m?{reference:'dots',level:0}:undefined,keepNext:h,keepLines:h,widowControl:true,pageBreakBefore:!!o.brk,
    ...((b.il||b.ir)&&{indent:rtl?{start:Math.round((b.ir||0)*20),end:Math.round((b.il||0)*20)}:{start:Math.round((b.il||0)*20),end:Math.round((b.ir||0)*20)}}),
    spacing:o.lx?{before:Math.round(o.ly*20),after:0,line:Math.round(o.lx*20),lineRule:D.LineRuleType.EXACT}:o.x!=null&&b.lh?{before:Math.round(o.x*20),after:b.ln<b.n?Math.round((b.n-b.ln)*b.lh*20):0,line:Math.round(b.lh*20),lineRule:D.LineRuleType.EXACT}:o.x!=null?{before:Math.round(o.x*20),after:0,line:240,lineRule:D.LineRuleType.AUTO}:o.cell?{before:0,after:0,line:276,lineRule:D.LineRuleType.AUTO}:{before:h?(t==='h1'?120:240):0,after:h?120:li?60:160,line:h?276:336,lineRule:D.LineRuleType.AUTO},
    border:t==='h1'?{bottom:{style:D.BorderStyle.SINGLE,size:8,space:4,color:'BCCDE4'}}:undefined})}
function colW(rows,W){const n=Math.max(...rows.map(r=>r.length)),len=Array.from({length:n},(_,j)=>Math.min(40,Math.max(4,...rows.map(r=>plain(r[j]).length)))),sum=len.reduce((a,b)=>a+b,0);const w=len.map(l=>l/sum*W);return w}
// الجدول المنقول: نفس عرض الأعمدة وارتفاع الصفوف والدمج والمحاذاة
function paperTable(b,G,brk){const D=docx,M=spans(b),tw=v=>Math.round(v*20),w=b.w.map(v=>tw(v*G.f)),none={style:D.BorderStyle.NONE,size:0,color:'auto'},e=b.nb?none:{style:D.BorderStyle.SINGLE,size:4,color:'333333'},z=v=>v>20?v:0,p0=z(tw(b.off*G.f)),p1=z(tw((b.full-b.off-sum(b.w))*G.f)),
    // جدول أضيق من اللي حواليه: خانة فاضية من غير خطوط بتحطه في مكانه
    side=v=>v?[new D.TableCell({width:{size:v,type:D.WidthType.DXA},borders:{top:none,bottom:none,left:none,right:none},children:[new D.Paragraph({spacing:{before:0,after:0,line:20,lineRule:D.LineRuleType.EXACT},children:[]})]})]:[];
  return new D.Table({visuallyRightToLeft:b.rtl,layout:D.TableLayoutType.FIXED,width:{size:p0+sum(w)+p1,type:D.WidthType.DXA},columnWidths:[...(p0?[p0]:[]),...w,...(p1?[p1]:[])],alignment:D.AlignmentType.CENTER,borders:{top:e,bottom:e,left:e,right:e,insideHorizontal:e,insideVertical:e},
    rows:b.rows.map((r,i)=>new D.TableRow({cantSplit:true,tableHeader:!i&&b.rows.length>8,height:{value:tw(b.h[i]*G.f*(G.g?.998:.985)),rule:D.HeightRule.ATLEAST},children:[...side(p0),...w.map((_,j)=>{const m=M(i,j);if(!m)return null;const k=b.k[i][j]||{},c=rich(r[j]);
      return new D.TableCell({width:{size:sum(w.slice(j,j+m[1])),type:D.WidthType.DXA},rowSpan:m[0],columnSpan:m[1],borders:{top:e,bottom:e,left:e,right:e},...(k.bg&&{shading:{type:D.ShadingType.CLEAR,fill:k.bg,color:'auto'}}),verticalAlign:b.nb?D.VerticalAlign.TOP:D.VerticalAlign.CENTER,margins:{top:0,bottom:0,left:50,right:50},
        children:c.split('\n').map((c,q)=>para({t:'p',rtl:rtlOf(c)||b.rtl&&!/[A-Za-z]/.test(c)&&!NUM.test(plain(c)),text:c},{size:Math.round((k.sz||9)*G.f*2)/2,bold:k.b,x:0,lx:b.nb?c?(k.sz||9)*G.f*1.2:1:self.PdfLayout.OPEN.includes(k.f)?(k.sz||9)*G.f*1.25:0,ly:b.nb&&c&&!q?Math.max(0,b.h[i]/2+(k.d||0)-(k.sz||9)*.6)*G.f:0,f:k.f,fg:k.fg,align:k.al||'center',brk:brk&&!i&&!j&&!q}))})}).filter(Boolean),...side(p1)]}))})}
function table(b,W,brk){const D=docx,n=Math.max(...b.rows.map(r=>r.length)),w=colW(b.rows,W).map(Math.floor),e={style:D.BorderStyle.SINGLE,size:6,color:'8C9AB8'};w[0]+=W-w.reduce((a,c)=>a+c,0);
  return new D.Table({visuallyRightToLeft:b.rtl,layout:D.TableLayoutType.FIXED,width:{size:W,type:D.WidthType.DXA},columnWidths:w,borders:{top:e,bottom:e,left:e,right:e,insideHorizontal:e,insideVertical:e},
    rows:b.rows.map((r,i)=>new D.TableRow({cantSplit:true,tableHeader:b.head&&!i&&b.rows.length>1,children:w.map((cw,j)=>{const c=plain(r[j]),top=b.head&&!i,rt=rtlOf(c)||(b.rtl&&!/[A-Za-z]/.test(c));
      return new D.TableCell({width:{size:cw,type:D.WidthType.DXA},verticalAlign:D.VerticalAlign.CENTER,margins:{top:70,bottom:70,left:110,right:110},shading:top?{type:D.ShadingType.CLEAR,fill:'E8EEFB',color:'auto'}:undefined,
        children:[para({t:'p',rtl:rt,text:c},{size:SIZE.cell,bold:top,cell:1,align:top?'center':/^[\d\u0660-\u0669.,\s%٫٬\-()]+$/.test(c)?'center':rt?'right':'left',brk:brk&&!i&&!j})]})})}))})}
// صندوق كلام متثبت بمكانه على الورقة (بالنقطة)، وبيتكتب فيه عادي
const NSW={wps:'http://schemas.microsoft.com/office/word/2010/wordprocessingShape',mc:'http://schemas.openxmlformats.org/markup-compatibility/2006',wp:'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing',a:'http://schemas.openxmlformats.org/drawingml/2006/main'};
const boxXml=(q,id,inner)=>{const E=v=>Math.round(v*12700),s=`cx="${E(q.w)}" cy="${E(q.h)}"`;return`<w:r><mc:AlternateContent xmlns:mc="${NSW.mc}"><mc:Choice xmlns:wps="${NSW.wps}" Requires="wps"><w:drawing><wp:anchor xmlns:wp="${NSW.wp}" distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${id+1e5}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>${E(q.x)}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>${E(q.y)}</wp:posOffset></wp:positionV><wp:extent ${s}/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${id}" name="Text ${id}"/><wp:cNvGraphicFramePr/><a:graphic xmlns:a="${NSW.a}"><a:graphicData uri="${NSW.wps}"><wps:wsp><wps:cNvSpPr txBox="1"/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${s}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></wps:spPr><wps:txbx><w:txbxContent>${inner}</w:txbxContent></wps:txbx><wps:bodyPr rot="0" vert="horz" wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="t" anchorCtr="0"><a:noAutofit/></wps:bodyPr></wps:wsp></a:graphicData></a:graphic></wp:anchor></w:drawing></mc:Choice></mc:AlternateContent></w:r>`};
const span=(al,x0,x1,PW)=>{const e=Math.max(12,(x1-x0)*.3);return al==='center'?[x0-e,x1+e]:al==='left'?[x0,Math.min(PW,x1+e)]:[Math.max(0,x0-e),x1]};
function pins(b,G){const out=[];if(b.t!=='table'){const[a,z]=b.n>1?[b.X0-1,b.X1+1]:span(b.align==='justify'?(b.rtl?'right':'left'):b.align,b.X0,b.X1,G.pw),lh=b.lh||b.sz*1.2;out.push({x:a,w:z-a,y:b.at,h:lh*(b.n+1.5),p:para({...b,il:0,ir:0,lh,n:1,ln:1},{size:Math.round(b.sz*2)/2,x:0})});return out}
  let y=b.at;const tot=sum(b.w),x0=b.rtl?G.pw-G.m-b.off-tot:G.m+b.off;b.rows.forEach((r,i)=>{let c=0;r.forEach((s,j)=>{const w=b.w[j],l=b.rtl?x0+tot-c-w:x0+c;c+=w;const text=rich(s);if(!text)return;const k=b.k[i][j]||{},sz=k.sz||9,al=k.al||'center',[a,z]=span(al,l+2.5,l+w-2.5,G.pw),L=text.split('\n');
    L.forEach((text,q)=>out.push({x:a,w:z-a,y:y+Math.max(0,b.h[i]/2+(k.d||0)-sz*.6)+q*sz*1.2,h:sz*3,p:para({t:'p',rtl:rtlOf(text)||b.rtl&&!/[A-Za-z]/.test(text)&&!NUM.test(plain(text)),text},{size:Math.round(sz*2)/2,bold:k.b,x:0,lx:sz*1.2,ly:0,f:k.f,fg:k.fg,align:al})}))});y+=b.h[i]});return out}
async function toDocx(){await docxLib();const D=docx,tw=v=>Math.round(v/25.4*1440),G=geo(),mg=Math.round(G.m*20),W=Math.round(G.pw*20)-2*mg,ch=[];let brk=false,after=0;
  // صور الصفحة (لوجو، ختم، شريط ملوّن) بمكانها على الورقة، ورا الكلام
  const back=async b=>new D.Paragraph({pageBreakBefore:brk,spacing:{before:0,after:0,line:20,lineRule:D.LineRuleType.EXACT},children:[...await Promise.all(b.im.map(async m=>new D.ImageRun({type:'png',data:await(await fetch(m.src)).arrayBuffer(),transformation:{width:m.w/.75,height:m.h/.75},floating:{behindDocument:true,allowOverlap:true,wrap:{type:D.TextWrappingType.NONE},horizontalPosition:{relative:D.HorizontalPositionRelativeFrom.PAGE,offset:Math.round(m.x*12700)},verticalPosition:{relative:D.VerticalPositionRelativeFrom.PAGE,offset:Math.round(m.y*12700)}}}))),...(b.at!=null?[new D.TextRun('\ue0f3')]:[])]});
  for(let b of S.doc){if(b.t==='br'){brk=true;continue}
    if(b.im?.length){ch.push(await back(b));brk=false;after=0;b={...b,gap:Math.max(0,b.gap-1)}}
    if(b.at!=null&&(b.t!=='table'||b.nb)){for(const q of pins(b,G)){const mk=s=>new D.Paragraph({children:[new D.TextRun(s)]});ch.push(mk(`\ue0f1${q.x.toFixed(2)},${q.y.toFixed(2)},${q.w.toFixed(2)},${q.h.toFixed(2)}`),q.p,mk('\ue0f2'))}continue}
    if(b.x&&b.t==='table'){if(brk)ch.push(new D.Paragraph({pageBreakBefore:true,spacing:{before:0,after:0,line:Math.max(20,Math.round((G.g?b.gap:0)*20)),lineRule:D.LineRuleType.EXACT},children:[]}));else if(after||b.gap>2)ch.push(new D.Paragraph({spacing:{before:0,after:0,line:Math.max(20,Math.round(b.gap*G.f*20)),lineRule:D.LineRuleType.EXACT},children:[]}));ch.push(paperTable(b,G));after=1;brk=false;continue}
    if(b.x){ch.push(para(b,{brk,size:Math.round(b.sz*G.f*2)/2,x:(b.gap||0)*G.f}));after=0;brk=false;continue}if(after)ch.push(new D.Paragraph({spacing:{before:0,after:0,line:140,lineRule:D.LineRuleType.EXACT},children:[]}));after=0;
    if(b.t==='table'){if(brk)ch.push(new D.Paragraph({pageBreakBefore:true,spacing:{before:0,after:0},children:[]}));ch.push(table(b,W),new D.Paragraph({spacing:{before:0,after:120},children:[]}))}
    else ch.push(para(b,{brk}));brk=false}
  if(after)ch.push(new D.Paragraph({spacing:{before:0,after:0,line:20,lineRule:D.LineRuleType.EXACT},children:[]}));
  const rtl=S.doc.filter(b=>b.rtl).length*2>=S.doc.filter(b=>b.t!=='br').length;
  const d=new D.Document({title:S.name,creator:'برامج مبروك',styles:{default:{document:{run:{font:FONT,size:28,language:LANG},paragraph:{}}},
      paragraphStyles:[1,2,3].map(n=>({id:'Heading'+n,name:'heading '+n,basedOn:'Normal',next:'Normal',quickFormat:true,run:{font:FONT,bold:true,boldComplexScript:true,size:SIZE['h'+n]*2,sizeComplexScript:SIZE['h'+n]*2,color:n<3?NAVY:INK},paragraph:{spacing:{before:240,after:120}}}))},
    numbering:{config:[{reference:'dots',levels:[{level:0,format:D.LevelFormat.BULLET,text:'•',alignment:D.AlignmentType.START,style:{run:{font:'Arial'},paragraph:{indent:{start:520,hanging:300}}}}]}]},
    sections:[{properties:{bidi:rtl,page:{size:{width:tw(210),height:tw(297),...(G.g&&{width:Math.round(Math.min(G.pw,G.ph)*20),height:Math.round(Math.max(G.pw,G.ph)*20)}),orientation:G.pw>G.ph?D.PageOrientation.LANDSCAPE:D.PageOrientation.PORTRAIT},margin:G.g?{top:Math.round(G.mt*20),bottom:120,left:mg,right:mg,header:0,footer:0}:{top:G.x?mg:tw(20),bottom:G.x?mg:tw(20),left:mg,right:mg,header:tw(10),footer:tw(10)}}},
      // الصفحة المنقولة بشكلها فيها رقمها الأصلي
      footers:G.g?undefined:{default:new D.Footer({children:[new D.Paragraph({alignment:D.AlignmentType.CENTER,children:[new D.TextRun({children:[D.PageNumber.CURRENT],size:20,color:'6B7591',font:FONT})]})]})},
      children:ch.length?ch:[new D.Paragraph({children:[]})]}]});
  // إعادة ضغط الملف من غير مداخل المجلدات، لأن بعض الخدمات بترفضها
  const a=await JSZip.loadAsync(await D.Packer.toBlob(d)),z=new JSZip;
  // الخط نفسه جوه الملف، عشان يظهر حتى لو مش متسطب على الجهاز (الصيغة بتطلب أول 32 حرف يتشفروا بالمفتاح)
  const used=[...new Set(S.doc.flatMap(b=>b.rows?(b.k||[]).flat().map(k=>k?.f):[b.f]))].filter(f=>self.PdfLayout.OPEN.includes(f));
  if(used.length){let q='',rel='';for(const [i,f] of used.entries()){q+=`<w:font w:name="${f}"><w:altName w:val="Arial"/><w:charset w:val="B2"/><w:family w:val="auto"/><w:pitch w:val="variable"/>`;
      for(const bold of [false,true]){const u=new Uint8Array((await self.PdfLayout.fontFile(f,bold)).slice(0)),k=crypto.getRandomValues(new Uint8Array(16)),h=[...k].map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase(),id=`f${i}${bold?'b':'r'}`;for(let j=0;j<32;j++)u[j]^=k[15-j%16];
        a.file(`word/fonts/${id}.odttf`,u);q+=`<w:embed${bold?'Bold':'Regular'} r:id="${id}" w:fontKey="{${h.replace(/^(.{8})(.{4})(.{4})(.{4})/,'$1-$2-$3-$4-')}}"/>`;rel+=`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/font" Target="fonts/${id}.odttf"/>`}q+='</w:font>'}
    const W='http://schemas.openxmlformats.org/';a.file('word/fontTable.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:fonts xmlns:w="${W}wordprocessingml/2006/main" xmlns:r="${W}officeDocument/2006/relationships">${q}</w:fonts>`);a.file('word/_rels/fontTable.xml.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${W}package/2006/relationships">${rel}</Relationships>`);
    a.file('word/settings.xml',(await a.file('word/settings.xml').async('string')).replace('<w:evenAndOddHeaders','<w:embedTrueTypeFonts/><w:evenAndOddHeaders'))}
  if(S.doc.some(b=>b.at!=null)){// كل صندوق بيتنقل جوه فقرة صور صفحته
    const X=(await a.file('word/document.xml').async('string')).split('\ue0f3');let id=5000;
    // كل صفحة: فقرة صورها فيها العلامة ue0f3، والصناديق اللي بعدها بتتنقل مكانها
    for(let i=1;i<X.length;i++){const s=X[i];let o='',box='',p=0;for(;;){const m=s.indexOf('\ue0f1',p);if(m<0)break;const a=s.lastIndexOf('<w:p>',m),e=s.indexOf('</w:p>',m)+6,f=s.indexOf('\ue0f2',e),z=s.lastIndexOf('<w:p>',f),[x,y,w,h]=s.slice(m+1,s.indexOf('<',m)).split(',').map(Number);o+=s.slice(p,a);box+=boxXml({x,y,w,h},id++,s.slice(e,z));p=s.indexOf('</w:p>',f)+6}
      o+=s.slice(p);X[i]=o.replace('</w:t></w:r>',()=>'</w:t></w:r>'+box)}
    const x=X.join('');a.file('word/document.xml',x)}
  for(const f of Object.values(a.files))if(!f.dir)z.file(f.name,await f.async('uint8array'),{createFolders:false});
  return z.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'})}

// ---- صفحات A4 جاهزة للطباعة (للـ PDF والطباعة) ----
const fam='"Naskh","Noto Naskh Arabic","Times New Roman",serif';
async function pages(){await fonts();const G=geo(),PT=G.pw,PH=G.ph,MG=G.m,TOP=G.mt??MG,END=G.g?PH-4:PH-MG,out=[],CW=PT-2*MG;let c,g,y;
  const page=()=>{[c,g]=canvas(PT*K,PH*K);g.scale(K,K);g.textBaseline='alphabetic';out.push(c);y=TOP};
  let ff=fam;const font=(sz,b)=>{g.font=`${b?700:400} ${sz}px ${ff}`};
  const HV=/[\ue002\ue003]/,wide=(s,sz,b)=>HV.test(s)?bits(s,b).reduce((a,[q,on])=>{font(sz,on);return a+g.measureText(q).width},0):(font(sz,b),g.measureText(s).width);
  const wrap=(t,sz,b,w,rtl)=>{g.direction=rtl?'rtl':'ltr';const ws=t.split(/\s+/).filter(Boolean),L=[];let cur='',on='';
    // علامة التقيل بتكمّل مع أول كلمة في السطر الجديد
    const state=s=>{for(const c of s)if(c==='\ue002')on=c;else if(c==='\ue003')on=''},put=s=>{state(s);L.push(s)};
    for(const wd of ws){const n=cur?cur+' '+wd:wd;if(cur&&wide(n,sz,b)>w){put(cur);cur=on+wd}else cur=n;
      while(wide(cur,sz,b)>w&&cur.length>1){let k=cur.length-1;while(k>1&&wide(cur.slice(0,k),sz,b)>w)k--;put(cur.slice(0,k));cur=on+cur.slice(k);if(k<2)break}}
    if(cur)L.push(cur);return L};
  // سطر فيه تقيل وعادي: كل حتة بتترسم في مكانها، والكلام اللي عكس اتجاه السطر بيفضل بترتيبه
  const mixed=(s,x0,w,yb,al,rtl,last,sz,b)=>{const T=bits(s,b).flatMap(([q,on])=>q.split(/(\s+)/).filter(Boolean).map(t=>({t,on,sp:!t.trim(),d:/[\u0600-\u06ff]/.test(t.replace(/[\u0660-\u0669\u06f0-\u06f9،؛؟]/g,''))?'R':/[A-Za-z]/.test(t)?'L':/\d|[\u0660-\u0669]/.test(t)?'N':''}))),me=rtl?'R':'L',G2=[];
    for(let i=0;i<T.length;){if(!T[i].d||T[i].d===me||T[i].d==='N'){G2.push([T[i++]]);continue}let e=i;for(let k=i+1;k<T.length&&T[k].d!==me;k++)if(T[k].d)e=k;G2.push(T.slice(i,e+1));i=e+1}
    for(const q of T){font(sz,q.on);q.w=g.measureText(q.t).width}const tw=T.reduce((a,q)=>a+q.w,0),ns=T.filter(q=>q.sp).length,add=al==='justify'&&!last&&tw<w&&tw>w*.7&&ns?(w-tw)/ns:0,W=tw+add*ns,a=al==='justify'?rtl?'right':'left':al;
    let x=a==='center'?x0+(w-W)/2:a==='right'?x0+w-W:x0;const seq=rtl?[...G2].reverse():G2;g.textAlign='left';
    for(const q of seq)for(const c of !rtl&&q.length>1?[...q].reverse():q){font(sz,c.on);g.direction=c.d==='R'||!c.d&&rtl?'rtl':'ltr';if(!c.sp)g.fillText(c.t,x,yb);x+=c.w+(c.sp?add:0)}};
  const mono=s=>{const a=/[\u0600-\u06ff]/.test(s),l=/[A-Za-z0-9]/.test(s);return !(a&&l)};
  const line=(s,x0,w,yb,al,rtl,last,sz,b,col)=>{g.fillStyle=col;if(HV.test(s))return mixed(s,x0,w,yb,al,rtl,last,sz,b);font(sz,b);g.direction=rtl?'rtl':'ltr';const tw=g.measureText(s).width;
    if(al==='justify'&&!last&&tw<w&&tw>w*.7&&mono(s)&&/\s/.test(s)){const ws=s.split(' '),sp=(w-ws.reduce((a,q)=>a+g.measureText(q).width,0))/(ws.length-1);let x=rtl?x0+w:x0;g.textAlign=rtl?'right':'left';for(const q of ws){g.fillText(q,x,yb);x+=(rtl?-1:1)*(g.measureText(q).width+sp)}return}
    const a=al==='justify'?rtl?'right':'left':al;g.textAlign=a==='center'?'center':a==='right'?'right':'left';
    // في وضع rtl نقطة البداية هي اليمين
    g.fillText(s,a==='center'?x0+w/2:a==='right'?x0+w:x0,yb)};
  const ensure=h=>{if(y+h>END)page()};
  page();let brk=false;const pic=src=>new Promise(r=>{const i=new Image;i.onload=()=>r(i);i.onerror=()=>r(null);i.src=src});
  for(const b of S.doc){if(b.t==='br'){brk=true;continue}if(brk&&(y>TOP+1||G.g))page();brk=false;const face=f=>ff=b.x?`${f?`"${f}",`:''}Arial,"Naskh","Noto Naskh Arabic",sans-serif`:fam;face(b.f);for(const m of b.im||[]){const i=await pic(m.src);if(i)g.drawImage(i,m.x,m.y,m.w,m.h)}
    if(b.x&&b.t==='table'){const M=spans(b),w=b.w.map(v=>v*G.f),x0=MG+(G.iw-b.full*G.f)/2+b.off*G.f,X=[0];w.forEach(v=>X.push(X.at(-1)+v));const T=X.at(-1);if(b.at!=null)y=b.at;else if(y>TOP+1||G.g)y+=b.gap*G.f;
      const cs=b.rows.map((r,i)=>r.map((c,j)=>{const m=M(i,j);if(!m)return null;const k=b.k[i][j]||{},sz=(k.sz||9)*G.f,t=plain(c),rt=rtlOf(t)||b.rtl&&!/[A-Za-z]/.test(t)&&!NUM.test(t),cw=X[j+m[1]]-X[j];face(k.f);return{m,k,sz,rt,cw,at:b.rtl?PT-x0-X[j]-cw:x0+X[j],L:rich(c).split('\n').flatMap(q=>wrap(q,sz,k.b,cw-5,rt))}}));
      const hs=b.h.map((h,i)=>Math.max(h*G.f,...cs[i].map(q=>q&&q.m[0]===1?q.L.length*q.sz*1.4+2:0)));
      cs.forEach((r,i)=>{if(y+hs[i]>END+(G.g?0:20)&&y>TOP+1)page();r.forEach(q=>{if(!q)return;const h=sum(hs.slice(i,i+q.m[0]));if(q.k.bg){g.fillStyle='#'+q.k.bg;g.fillRect(q.at,y,q.cw,h)}face(q.k.f);if(!b.nb){g.strokeStyle='#333';g.lineWidth=.6;g.strokeRect(q.at,y,q.cw,h)}const lh=q.sz*1.4;q.L.forEach((s,n)=>line(s,q.at+2.5,q.cw-5,y+(h-q.L.length*lh)/2+(n+1)*lh-lh*.32+(q.k.d||0)*G.f,q.k.al||'center',q.rt,true,q.sz,q.k.b,q.k.fg?'#'+q.k.fg:'#111'))});y+=hs[i]});if(S.doc[S.doc.indexOf(b)+1]&&!S.doc[S.doc.indexOf(b)+1].x)y+=8;continue}
    if(b.lh){const col=b.fg?'#'+b.fg:'#111',il=b.il||0,ir=b.ir||0,x0=MG+il,w=CW-il-ir,L=wrap(rich(b.text),b.sz,b.bold,w+1.5,b.rtl);if(b.at!=null)y=b.at;else y+=b.gap;L.forEach((s,n)=>{ensure(b.lh);line(s,x0,w,y+b.lh*.8,b.align,b.rtl,n===L.length-1,b.sz,b.bold,col);y+=b.lh});if(L.length<b.n)y+=(b.n-L.length)*b.lh;continue}
    if(b.x){const sz=b.sz*G.f,L=wrap(rich(b.text),sz,b.bold,CW,b.rtl);if(y>MG+1)y+=b.gap*G.f;L.forEach(s=>{ensure(sz*1.4);line(s,MG,CW,y+sz,b.align,b.rtl,true,sz,b.bold,'#111');y+=sz*1.4});continue}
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
  if(!G.g)out.forEach((c,i)=>{const x=c.getContext('2d');x.save();x.setTransform(K,0,0,K,0,0);x.font=`400 10px ${fam}`;x.fillStyle='#6B7591';x.textAlign='center';x.direction='ltr';x.fillText(String(i+1),PT/2,PH-MG/2+3);x.restore()});
  return out}
async function toPdf(){const cs=await pages(),{pw:PT,ph:PH}=geo(),E=new TextEncoder,o=[],at=[];let n=0;const w=s=>{const a=typeof s==='string'?E.encode(s):s;o.push(a);n+=a.length},obj=(i,f)=>{at[i]=n;w(`${i} 0 obj\n`);f();w('\nendobj\n')};
  w('%PDF-1.4\n');w(new Uint8Array([37,226,227,207,211,10]));obj(1,()=>w('<</Type/Catalog/Pages 2 0 R>>'));obj(2,()=>w(`<</Type/Pages/Count ${cs.length}/Kids[${cs.map((_,i)=>`${3+i*3} 0 R`).join(' ')}]>>`));
  for(const [i,c] of cs.entries()){const d=new Uint8Array(await(await new Promise(r=>c.toBlob(r,'image/jpeg',.9))).arrayBuffer()),k=3+i*3,s=`q ${PT} 0 0 ${PH} 0 0 cm /I Do Q`;
    obj(k,()=>w(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${PT} ${PH}]/Resources<</XObject<</I ${k+2} 0 R>>>>/Contents ${k+1} 0 R>>`));obj(k+1,()=>w(`<</Length ${s.length}>>stream\n${s}\nendstream`));
    obj(k+2,()=>{w(`<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${d.length}>>stream\n`);w(d);w('\nendstream')})}
  const x=n,N=3+cs.length*3;w(`xref\n0 ${N}\n0000000000 65535 f \n${Array.from({length:N-1},(_,i)=>String(at[i+1]).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<</Size ${N}/Root 1 0 R/Info<<>>>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(o,{type:'application/pdf'})}

// ---- نزّل / إرسال / طباعة ----
const shotBytes=u=>fetch(u).then(r=>r.arrayBuffer());
// ملف Word كل صفحة فيه صورة الورقة نفسها، بمقاس الورقة
async function picDocx(){await docxLib();const D=docx,sec=[];for(const [i,s] of S.shots.entries()){const im=await new Promise((r,j)=>{const i=new Image;i.onload=()=>r(i);i.onerror=j;i.src=s}),p=S.pages[i];let W,H;if(p?.pdf){const v=(await p.pdf.getPage(p.pg)).getViewport({scale:1});W=v.width;H=v.height}else{const w=im.naturalWidth>im.naturalHeight*1.1;W=w?841.9:595.3;H=w?595.3:841.9}
    let u=s;if(!/^data:image\/(jpeg|png)/.test(s)){const [c,x]=canvas(im.naturalWidth,im.naturalHeight);x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0);u=c.toDataURL('image/jpeg',.93)}
    const k=Math.min(W/im.naturalWidth,H/im.naturalHeight),w=im.naturalWidth*k,h=im.naturalHeight*k,R=D.HorizontalPositionRelativeFrom.PAGE;
    sec.push({properties:{type:D.SectionType.NEXT_PAGE,page:{size:{width:Math.round(Math.min(W,H)*20),height:Math.round(Math.max(W,H)*20),orientation:W>H?D.PageOrientation.LANDSCAPE:D.PageOrientation.PORTRAIT},margin:{top:0,bottom:0,left:0,right:0,header:0,footer:0}}},children:[new D.Paragraph({spacing:{before:0,after:0,line:20,lineRule:D.LineRuleType.EXACT},children:[new D.ImageRun({type:/^data:image\/png/.test(u)?'png':'jpg',data:await shotBytes(u),transformation:{width:w/.75,height:h/.75},floating:{allowOverlap:true,wrap:{type:D.TextWrappingType.NONE},horizontalPosition:{relative:R,offset:Math.round((W-w)/2*12700)},verticalPosition:{relative:D.VerticalPositionRelativeFrom.PAGE,offset:0}}})]})]})}
  return D.Packer.toBlob(new D.Document({title:S.name,creator:'برامج مبروك',sections:sec}))}
async function file(){if(S.fmt==='img'){const n=S.name.replace(/[\\/:*?"<>|]+/g,' ').slice(0,80);if(S.shots.length===1)return new File([await shotBytes(S.shots[0])],n+'.jpg',{type:'image/jpeg'});
    await docxLib();const z=new JSZip;for(const [i,s] of S.shots.entries())z.file(`${n} ${String(i+1).padStart(2,'0')}.jpg`,await shotBytes(s));return new File([await z.generateAsync({type:'blob'})],n+' - صور.zip',{type:'application/zip'})}
  const P=S.fmt==='pdf',b=await(P?toPdf():S.pic?picDocx():toDocx());return new File([b],S.name.replace(/[\\/:*?"<>|]+/g,' ').slice(0,80)+(P?'.pdf':'.docx'),{type:b.type})}
async function save(){busyBtn('save',true);try{const f=ready||=await file();const u=URL.createObjectURL(f);el('a',{href:u,download:f.name}).click();setTimeout(()=>URL.revokeObjectURL(u),60000);say(`اتحفظ «${f.name}» في التنزيلات.`)}catch(e){console.error(e);say('تعذّر تجهيز الملف. جرّب تاني.',1)}busyBtn('save',false)}
async function send(){busyBtn('send',true);try{const f=ready||=await file();let pdf=null;if(S.fmt==='docx'&&!S.pic)try{pdf=new File([await toPdf()],f.name.replace(/\.docx$/,'.pdf'),{type:'application/pdf'})}catch(e){console.warn(e)}
    self.sendBox({file:f,pdf})}
  catch(e){console.error(e);say('الملف ما اتجهزش للإرسال. جرّب تاني.',1)}busyBtn('send',false)}
async function print(){busyBtn('print',true);try{const im=asPic(),cs=im?S.shots:(await pages()).map(c=>c.toDataURL('image/jpeg',.92)),wide=im?await new Promise(r=>{const i=new Image;i.onload=()=>r(i.width>i.height);i.onerror=()=>r(false);i.src=cs[0]}):geo().pw>geo().ph,fr=el('iframe',{title:'طباعة'});fr.style.cssText='position:fixed;width:0;height:0;border:0;left:-9999px';document.body.append(fr);
    const d=fr.contentDocument;d.open();d.write(`<!doctype html><html><head><title>${S.name.replace(/[<&]/g,'')}</title><style>@page{size:${wide?'A4 landscape':'A4'};margin:0}html,body{margin:0}img{display:block;object-fit:contain;width:${wide?'297mm;height:209.5mm':'210mm;height:297mm'};page-break-after:always;break-after:page}img:last-child{page-break-after:auto;break-after:auto}</style></head><body>${cs.map(c=>`<img src="${c}">`).join('')}</body></html>`);d.close();
    await Promise.all([...d.images].map(i=>i.decode().catch(()=>{})));fr.contentWindow.focus();fr.contentWindow.print();setTimeout(()=>fr.remove(),60000)}
  catch(e){console.error(e);say('تعذّرت الطباعة. نزّل الملف واطبعه من الجهاز.',1)}busyBtn('print',false)}
function busyBtn(i,on){const b=$(i);b.disabled=on;b.classList.toggle('wait',on)}

// ---- الأزرار ----
// «اختار» و«الصق» بيبدأوا من جديد، و«إضافة» بتزوّد على الموجود
let more=false;const pick=m=>{more=m;$('pick').click()};
$('pick').onchange=e=>{const f=[...e.target.files];e.target.value='';add(f,!more);more=false};
$('add').onclick=()=>pick(true);$('choose').onclick=()=>pick(false);
$('paste').onclick=()=>self.pasteFiles({ok:f=>add(f,true),pick:()=>pick(false)});
addEventListener('paste',e=>{const fs=[...(e.clipboardData?.files||[])];if(fs.length){e.preventDefault();add(fs,!!out())}});// Ctrl+V قبل التحويل بيزوّد، وبعده بيبدأ من جديد
const dz=$('start');for(const t of ['dragover','dragleave','drop'])addEventListener(t,e=>{if(!e.dataTransfer?.types?.includes('Files'))return;e.preventDefault();dz.classList.toggle('over',t==='dragover');if(t==='drop')add(e.dataTransfer.files,!!out())});
// حوّل لصورة: كل صفحة بشكلها الأصلي بالظبط، من غير قراية ولا ترتيب
async function shoot(){if(S.busy)return;S.busy=true;stopper=new AbortController();say('');buttons();const r=[];
  try{for(const [k,p] of S.pages.entries()){prog('بيحوّل الصفحة لصورة…',k,S.pages.length,p.name);if(!k)$('dash').scrollIntoView({behavior:'smooth',block:'center'});r.push(await render(p,2400,'image/jpeg'));if(stopper.signal.aborted)throw{code:'cancelled'}}S.shots=r;ready=null}
  catch(e){console.error(e);say(e?.code==='cancelled'?'اتوقف التحويل.':'حصل خطأ في التحويل. جرّب تاني.',1)}
  prog('');S.busy=false;stopper=null;draw();if(S.shots)$('doc').scrollIntoView({behavior:'smooth',block:'start'})}
const go=f=>async()=>{S.fmt=f;S.pic=false;ready=null;if(!S.pages.length){$('pick').click();return}if(!out())await(f==='img'?shoot():convert());else{draw();$('doc').scrollIntoView({behavior:'smooth',block:'start'})}buttons()};
$('toW').onclick=go('docx');$('toP').onclick=go('pdf');$('toI').onclick=go('img');
$('save').onclick=save;$('send').onclick=send;$('print').onclick=print;
$('again').onclick=()=>{if(S.busy)return;S.pages=[];S.doc=S.shots=null;S.pic=false;ready=null;say('');draw();scrollTo({top:0,behavior:'smooth'})};
self.__w={S};
draw();
}
