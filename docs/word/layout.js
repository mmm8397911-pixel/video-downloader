// قراءة ملف PDF مكتوب بالكمبيوتر: الكلام بمكانه → عناوين وفقرات وجداول (مشترك بين «PDF إلى Word» و«صورة إلى إكسل»)
(()=>{
// ---- قراءة الكلام من ملف PDF مكتوب بالكمبيوتر ----
const AR=/[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufefc]/,ARg=new RegExp(AR.source,'g'),LAT=/[A-Za-z\u00c0-\u024f]/g,MARK=/^[\u064b-\u065f\u0670\u06d6-\u06ed]+$/;
const kind=s=>/[A-Za-z0-9\u00c0-\u024f\u0660-\u0669\u06f0-\u06f9]/.test(s)?'L':AR.test(s)?'R':'N';
const rtlOf=s=>{const a=(s.match(ARg)||[]).length,l=(s.match(LAT)||[]).length;return a>0&&a>=l*.3};
// السطر في ملف PDF متخزن بالترتيب اللي بيتشاف بيه، فبنرجّعه لترتيب القراية
const untag=s=>s.replace(/[\ue002\ue003]/g,'');
function logical(parts,rtl,tagged){
  // الكلام جاي بترتيب ظهوره على الصفحة (من الشمال لليمين)، حرف حرف
  const vis=tagged?[...parts]:parts.flatMap(s=>s.length>1?[...s]:[s]),out=rtl?vis.reverse():vis;
  // نوع كل حرف: L إنجليزي، E رقم، R عربي، C فاصل بين الأرقام، N مسافة أو علامة
  const ty=out.map(untag).map(s=>/[A-Za-z\u00c0-\u024f]/.test(s)?'L':/[0-9\u0660-\u0669\u06f0-\u06f9]/.test(s)?'E':AR.test(s)?'R':/^[.,٫٬/:]$/.test(s)?'C':'N');
  const n=out.length;
  if(rtl){let last='R';for(let i=0;i<n;i++){if(ty[i]==='E'&&last==='L')ty[i]='L';if(ty[i]==='L'||ty[i]==='R')last=ty[i]}
    const runs=[];for(let i=0;i<n;){const t0=ty[i];if(t0!=='L'&&t0!=='E'){i++;continue}let k=i;
      if(t0==='L'){let j=i;while(j+1<n&&ty[j+1]!=='R'&&ty[j+1]!=='E'){j++;if(ty[j]==='L')k=j}}
      else for(;;){if(k+1<n&&ty[k+1]==='E')k++;else if(k+2<n&&(ty[k+1]==='C'||untag(out[k+1])==='-')&&ty[k+2]==='E')k+=2;else break}
      runs.push([i,k]);i=k+1}
    for(const [i,k] of runs)out.splice(i,k-i+1,...out.slice(i,k+1).reverse())}
  else for(let i=0;i<n;){if(ty[i]!=='R'){i++;continue}let j=i,k=i;while(j+1<n&&ty[j+1]!=='L'){j++;if(ty[j]==='R')k=j}out.splice(i,k-i+1,...out.slice(i,k+1).reverse());i=k+1}
  return out.join('').normalize('NFKC')}
// علامة الترقيم اللي في آخر الجملة بتظهر في أول السطر لما اتجاه الصفحة عكس اتجاه الجملة
const punct=s=>{const m=/^(\ue000?)([.،,:;؛!?؟]+)\s*(\S.*)$/s.exec(s);return m&&!/^[.]{2,}/.test(m[2])?m[1]+m[3]+m[2]:s};
const MIRROR={'(':')',')':'(','[':']',']':'[','{':'}','}':'{','<':'>','>':'<','«':'»','»':'«'};
// المسافة جنب القوس بتتشال لو القوسين موجودين. «أ) كلام» قوس واحد، ومسافته بتفضل
const fixText=s=>(s=>/[(\[«]/.test(s)&&/[)\]»]/.test(s)?s.replace(/ ([)\]»])/g,'$1').replace(/([(\[«]) /g,'$1'):s)(s.replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,'').replace(/\u00a0/g,' ').replace(/[ \t]+/g,' ').replace(/ ([،.,:؛!?؟])/g,'$1')).trim();


// ---- خطوط الجداول المرسومة جوه ملف PDF: بتدّي الخانات بالظبط ----
async function rulings(pg,vp){const ops=await pg.getOperatorList(),O=pdfjsLib.OPS,U=pdfjsLib.Util,H=[],V=[];let ctm=[1,0,0,1,0,0];const st=[];let path=[];
  const P=(x,y)=>U.applyTransform(U.applyTransform([x,y],ctm),vp.transform);
  const seg=(a,b,w)=>{const dx=Math.abs(a[0]-b[0]),dy=Math.abs(a[1]-b[1]);if(dy<1.2&&dx>3)H.push({y:(a[1]+b[1])/2,x0:Math.min(a[0],b[0]),x1:Math.max(a[0],b[0])});else if(dx<1.2&&dy>3)V.push({x:(a[0]+b[0])/2,y0:Math.min(a[1],b[1]),y1:Math.max(a[1],b[1])})};
  for(let i=0;i<ops.fnArray.length;i++){const f=ops.fnArray[i],a=ops.argsArray[i];
    if(f===O.save)st.push(ctm);else if(f===O.restore)ctm=st.pop()||[1,0,0,1,0,0];else if(f===O.transform)ctm=U.transform(ctm,a);
    else if(f===O.constructPath){const [k,c]=a;let j=0,cur=null,start=null;for(const o of k){
        if(o===O.moveTo){cur=start=P(c[j],c[j+1]);j+=2}else if(o===O.lineTo){const n=P(c[j],c[j+1]);j+=2;if(cur)path.push(['l',cur,n]);cur=n}
        else if(o===O.curveTo){j+=6;cur=null}else if(o===O.curveTo2||o===O.curveTo3){j+=4;cur=null}else if(o===O.closePath){if(cur&&start)path.push(['l',cur,start]);cur=start}
        else if(o===O.rectangle){const [x,y,w,h]=[c[j],c[j+1],c[j+2],c[j+3]];j+=4;path.push(['r',P(x,y),P(x+w,y),P(x+w,y+h),P(x,y+h)])}}}
    else if(f===O.endPath)path=[];
    else if([O.stroke,O.closeStroke,O.fill,O.eoFill,O.fillStroke,O.eoFillStroke,O.closeFillStroke,O.closeEOFillStroke].includes(f)){const fillOnly=f===O.fill||f===O.eoFill;
      for(const q of path){if(q[0]==='l'){if(!fillOnly)seg(q[1],q[2])}else{const xs=q.slice(1).map(p=>p[0]),ys=q.slice(1).map(p=>p[1]),w=Math.max(...xs)-Math.min(...xs),h=Math.max(...ys)-Math.min(...ys),x0=Math.min(...xs),y0=Math.min(...ys);
        if(h<=2.5&&w>3)H.push({y:y0+h/2,x0,x1:x0+w});else if(w<=2.5&&h>3)V.push({x:x0+w/2,y0,y1:y0+h});else if(!fillOnly){H.push({y:y0,x0,x1:x0+w},{y:y0+h,x0,x1:x0+w});V.push({x:x0,y0,y1:y0+h},{x:x0+w,y0,y1:y0+h})}}}path=[]}}
  // دمج الخطوط اللي على نفس الامتداد
  const merge=(L,k,a,b)=>{L.sort((p,q)=>p[k]-q[k]||p[a]-q[a]);const o=[];for(const s of L){const m=o.find(t=>Math.abs(t[k]-s[k])<1.5&&s[a]<=t[b]+1.5&&s[b]>=t[a]-1.5);if(m){m[a]=Math.min(m[a],s[a]);m[b]=Math.max(m[b],s[b])}else o.push({...s})}return o};
  const h=merge(H,'y','x0','x1'),v=merge(V,'x','y0','y1');
  // جداول = خطوط أفقية ورأسية متقاطعة
  const hit=(a,b)=>b.x>=a.x0-2&&b.x<=a.x1+2&&a.y>=b.y0-2&&a.y<=b.y1+2,grids=[],seen=new Set;
  for(const s of h){if(seen.has(s))continue;const H2=[],V2=[],q=[s];seen.add(s);while(q.length){const z=q.pop();if('y' in z){H2.push(z);for(const t of v)if(!seen.has(t)&&hit(z,t)){seen.add(t);q.push(t)}}else{V2.push(z);for(const t of h)if(!seen.has(t)&&hit(t,z)){seen.add(t);q.push(t)}}}
    if(H2.length>=2&&V2.length>=2){const uq=(a,t)=>{a.sort((p,q)=>p-q);const o=[];for(const x of a)if(!o.length||x-o.at(-1)>t)o.push(x);return o};
      const ys=uq(H2.map(z=>z.y),2.5),xs=uq(V2.map(z=>z.x),2.5);if(ys.length>=2&&xs.length>=2)grids.push({ys,xs,H:H2,V:V2,x0:xs[0],x1:xs.at(-1),y0:ys[0],y1:ys.at(-1)})}}
  return grids.filter(g=>g.x1-g.x0>40&&g.y1-g.y0>10)}
function gridTable(g,items,rtlDoc){const R=g.ys.length-1,C=g.xs.length-1,box=Array.from({length:R},()=>Array.from({length:C},()=>[]));
  const inR=y=>{for(let r=0;r<R;r++)if(y>=g.ys[r]-1&&y<=g.ys[r+1]+1)return r;return -1},inC=x=>{for(let c=0;c<C;c++)if(x>=g.xs[c]-1&&x<=g.xs[c+1]+1)return c;return -1};
  for(const i of items){const r=inR(i.y-i.h*.3),c=inC(i.x+i.w/2);if(r>=0&&c>=0)box[r][c].push(i)}
  // خلايا مدموجة: مفيش خط بين الخانتين
  const hasV=(x,y0,y1)=>g.V.some(v=>Math.abs(v.x-x)<2.5&&v.y0<=y0+2&&v.y1>=y1-2),hasH=(y,x0,x1)=>g.H.some(h=>Math.abs(h.y-y)<2.5&&h.x0<=x0+2&&h.x1>=x1-2);
  const own=Array.from({length:R},()=>Array(C).fill(null)),merges=[];
  for(let r=0;r<R;r++)for(let c=0;c<C;c++){if(own[r][c])continue;let c2=c;while(c2+1<C&&!hasV(g.xs[c2+1],g.ys[r],g.ys[r+1]))c2++;let r2=r;while(r2+1<R&&!hasH(g.ys[r2+1],g.xs[c],g.xs[c2+1]))r2++;
    for(let a=r;a<=r2;a++)for(let b=c;b<=c2;b++)own[a][b]=[r,c];if(r2>r||c2>c)merges.push([r,c,r2,c2])}
  const text=Array.from({length:R},()=>Array(C).fill(''));
  for(let r=0;r<R;r++)for(let c=0;c<C;c++){const [r0,c0]=own[r][c];if(box[r][c].length)box[r0][c0]!==box[r][c]&&(box[r0][c0].push(...box[r][c]),box[r][c]=[])}
  for(let r=0;r<R;r++)for(let c=0;c<C;c++){const it=box[r][c];if(!it.length)continue;const ls=[];for(const i of it.sort((p,q)=>p.y-q.y)){let l=ls.find(l=>Math.abs(l.y-i.y)<Math.max(i.h,l.h,4)*.45);if(!l)ls.push(l={y:i.y,h:i.h,it:[]});l.it.push(i)}
    text[r][c]=ls.sort((p,q)=>p.y-q.y).map(l=>{const s=l.it.sort((p,q)=>p.x-q.x),ss=[];s.forEach((i,k)=>{const p=s[k-1];if(p&&i.x-(p.x+p.w)>i.h*.18&&p.s.trim()&&i.s.trim()&&!/\s$/.test(p.s)&&!/^\s/.test(i.s))ss.push(' ');ss.push(i.s)});const raw=ss.join(''),rtl=rtlOf(raw.normalize('NFKC'));let t=punct(fixText(logical(ss,rtl)));if(rtl)t=t.replace(/[()[\]{}<>«»]/g,ch=>MIRROR[ch]||ch);return t}).join(' ').trim()}
  const cells=text.flat().filter(Boolean),rtl=cells.filter(t=>rtlOf(t)).length*2>=cells.length||rtlDoc&&!cells.some(t=>/[A-Za-z]/.test(t));
  let rows=text,m=merges;if(rtl){rows=text.map(r=>[...r].reverse());m=merges.map(([a,b,c,d])=>[a,C-1-d,c,C-1-b])}
  // صفوف وأعمدة فاضية خالص بتتشال
  const keepR=rows.map((r,i)=>r.some(Boolean)||m.some(q=>q[0]<=i&&q[2]>=i&&rows[q[0]][q[1]]));
  return{t:'table',rtl,rows:rows.filter((_,i)=>keepR[i]),merges:m.filter(q=>keepR[q[0]]).map(q=>{const f=k=>keepR.slice(0,k).filter(Boolean).length;return[f(q[0]),q[1],f(q[2]+1)-1,q[3]]}),head:true,y:g.y0}}
// مكان العلامة جوه النص حسب عرض الحروف الحقيقي (مش عددها)
// خطوط مفتوحة بتيجي كتير في ملفات الـPDF: بنستخدم الخط نفسه بدل Arial. المقاسات الرأسية زي Arial عشان السطر مايتحركش من مكانه
const OPEN=['Noto Kufi Arabic','Noto Sans Arabic','Noto Naskh Arabic','Cairo','Tajawal','Almarai','Amiri','IBM Plex Sans Arabic','Readex Pro','Changa','El Messiri','Lateef','Scheherazade New','Markazi Text','Vazirmatn','Alexandria','Rubik','Mada'],FDIR=new URL('f/',document.currentScript?.src||location.href).href;
const flat=s=>s.toLowerCase().replace(/[^a-z]/g,''),openFont=s=>{const q=flat(s);return OPEN.find(n=>q.startsWith(flat(n)))||(/^(ibmplexarabic|plexsansarabic)/.test(q)?'IBM Plex Sans Arabic':/^scheherazade/.test(q)?'Scheherazade New':/^vazir/.test(q)?'Vazirmatn':/^notosansar/.test(q)?'Noto Sans Arabic':null)};
const got={},fontFile=(n,b)=>got[n+b]||=(async()=>{const r=await fetch(FDIR+n.replace(/ /g,'')+(b?'-Bold':'-Regular')+'.ttf');if(!r.ok)throw Error('font '+n);const d=await r.arrayBuffer(),f=new FontFace(n,d.slice(0),{weight:b?'700':'400',ascentOverride:'90.5%',descentOverride:'21.2%',lineGapOverride:'3.3%'});await f.load();document.fonts.add(f);return d})().catch(e=>{delete got[n+b];throw e});
let mc=null;const spot=(s,f)=>{mc||=document.createElement('canvas').getContext('2d');mc.font='100px Arial';const ch=[...s],W=ch.map(c=>mc.measureText(c).width),T=W.reduce((a,b)=>a+b,0)||1;let acc=0,best=0,bd=1e9;for(let k=0;k<=ch.length;k++){const d=Math.abs(acc/T-f);if(d<bd){bd=d;best=k}acc+=W[k]||0}return ch.slice(0,best).join('').length};

// ---- شيت إكسل بنفس شكل الورقة: نفس عرض الأعمدة وارتفاع الصفوف والخط والمحاذاة ----
function lineText(it){const s=[...it].sort((p,q)=>p.x-q.x),ss=[];s.forEach((i,k)=>{const p=s[k-1];if(p&&i.x-(p.x+p.w)>i.h*.18&&p.s.trim()&&i.s.trim()&&!/\s$/.test(p.s)&&!/^\s/.test(i.s))ss.push(' ');ss.push(i.s)});const raw=ss.join(''),rtl=rtlOf(raw.normalize('NFKC'));let x=punct(fixText(logical(ss,rtl)));if(rtl)x=x.replace(/[()[\]{}<>«»]/g,ch=>MIRROR[ch]||ch);return x}
const lineGroups=it=>{const ls=[];for(const i of [...it].sort((p,q)=>p.y-q.y)){let l=ls.find(l=>Math.abs(l.y-i.y)<Math.max(i.h,l.h,4)*.45);if(!l)ls.push(l={y:i.y,h:i.h,it:[]});l.it.push(i);if(i.s.trim()&&i.h>l.h)l.h=i.h}return ls.sort((p,q)=>p.y-q.y)};
const lookOf=(it,x0,x1)=>{const v=it.filter(i=>i.s.trim());if(!v.length)return null;const hs=v.map(i=>i.h).sort((a,b)=>a-b),sz=Math.round(hs[hs.length>>1]*2)/2,l=Math.min(...v.map(i=>i.x)),r=Math.max(...v.map(i=>i.x+i.w));
  const f={};for(const i of v)f[i.fn]=(f[i.fn]||0)+i.s.trim().length;return{b:v.every(i=>i.b),sz:Math.max(6,Math.min(40,sz)),f:Object.entries(f).sort((a,b)=>b[1]-a[1])[0][0],al:alignIn(l,r,x0,x1)}};
// تركيب الشيت: كام جدول تحت بعض + السطور اللي برّاهم، على أعمدة مشتركة. القياسات بالنقطة (pt)
// bands: {xs,y0,y1,hs:[ارتفاع الصفوف],cells:[{r,c0,r2,c1,t,k,u,q}]}  —  lines: {y,h,segs:[{t,x0,x1,k,u}]}
function compose(bands,lines,tol){
  bands.sort((a,b)=>a.y0-b.y0);
  // الجدول اللي أعمدته أكتر هو الأساس، والباقي بيتظبط عليه: نفس الخط على نفس الامتداد = عمود واحد
  const cl=[];for(const b of [...bands].sort((p,q)=>q.xs.length-p.xs.length||(p.soft?.length||0)-(q.soft?.length||0))){if(!cl.length){b.xs.forEach((x,j)=>cl.push({x,s:j===0&&b.soft?.includes('L')||j===b.xs.length-1&&b.soft?.includes('R')}));b.ref=[...cl];continue}
    const near=x=>cl.reduce((m,c)=>Math.abs(c.x-x)<Math.abs(m.x-x)?c:m),df=b.xs.map(x=>near(x).x-x).filter(d=>Math.abs(d)<tol*1.6).sort((p,q)=>p-q),dx=df.length>b.xs.length/2?df[df.length>>1]:0;
    let last=-1e9;b.ref=b.xs.map((x,j)=>{const w=Math.min(j?x-b.xs[j-1]:1e9,j+1<b.xs.length?b.xs[j+1]-x:1e9),c=near(x+dx);if(Math.abs(c.x-x-dx)<Math.min(tol*1.3,w*.48)&&c.x>last){last=c.x;return c}const n={x:Math.max(x+dx,last+2),s:j===0&&b.soft?.includes('L')||j===b.xs.length-1&&b.soft?.includes('R')};cl.push(n);last=n.x;return n});
    // طرف متقدّر (خطه مش ظاهر) بياخد أقرب عمود معروف في باقي الجداول
    for(const s of b.soft||[]){const n=b.ref.length,i=s==='R'?n-1:0,e=b.ref[i],o=b.ref[s==='R'?n-2:1],z=cl.filter(c=>c!==e&&!b.ref.includes(c)&&(s==='R'?c.x>o.x+2:c.x<o.x-2)).sort((p,q)=>Math.abs(p.x-o.x)-Math.abs(q.x-o.x))[0];if(z&&cl.indexOf(e)>=0&&!bands.some(q=>q!==b&&q.ref?.includes(e))){cl.splice(cl.indexOf(e),1);b.ref[i]=z;if(z.s)z.x=s==='R'?Math.max(z.x,e.x):Math.min(z.x,e.x)}}
    cl.sort((p,q)=>p.x-q.x)}
  const xs=cl.map(c=>c.x),C=xs.length-1;bands.forEach(b=>b.map=b.ref.map(c=>cl.indexOf(c)));
  const rows=[],look=[],heights=[],merges=[],border=[],unsure=[],box={},tabs=[];
  const blankRow=h=>{rows.push(Array(C).fill(''));look.push(Array(C).fill(null));heights.push(h);return rows.length-1};
  const putLine=l=>{const r=blankRow(Math.max(11,l.h*1.5)),S=l.segs;
    const place=(s,c0,c1)=>{rows[r][c0]=rows[r][c0]?rows[r][c0]+' '+s.t:s.t;look[r][c0]={...s.k,al:alignIn(s.x0,s.x1,xs[c0],xs[c1+1])};if(c1>c0)merges.push([r,c0,r,c1]);if(s.u)unsure.push([r,c0])};
    if(S.length===1)return place(S[0],0,C-1);
    // كل جزء من السطر ياخد الأعمدة الأقرب له
    const M=S.map(s=>(s.x0+s.x1)/2),own=Array.from({length:C},(_,c)=>{const x=(xs[c]+xs[c+1])/2;let j=0;M.forEach((m,i)=>{if(Math.abs(m-x)<Math.abs(M[j]-x))j=i});return j});
    S.forEach((s,j)=>{const cs=own.map((o,c)=>o===j?c:-1).filter(c=>c>=0);if(cs.length)place(s,cs[0],cs.at(-1));else{let c=0;while(c<C-1&&M[j]>=xs[c+1])c++;rows[r][c]=(rows[r][c]+' '+s.t).trim();look[r][c]||={...s.k,al:'center'}}})};
  const flow=[...bands.map(b=>({y:b.y0,b})),...lines.map(l=>({y:l.y,l}))].sort((a,b)=>a.y-b.y);let end=null;
  for(const f of flow){const top=f.b?f.b.y0:f.l.y-f.l.h*.75,g=end==null?0:top-end;if(g>5)blankRow(Math.min(60,g));
    if(f.l){putLine(f.l);end=f.l.y+f.l.h*.75;continue}
    const b=f.b,R0=rows.length;b.hs.forEach(h=>blankRow(Math.max(9,h)));end=b.y1;tabs.push({r:R0,n:b.hs.length,c0:b.map[0],c1:b.map.at(-1)-1,y0:b.y0,y1:b.y1});
    for(const c of b.cells){const r=R0+c.r,r2=R0+c.r2,c0=b.map[c.c0],c1=b.map[c.c1+1]-1;if(c.t){rows[r][c0]=c.t;look[r][c0]=c.k}if(c.u)unsure.push([r,c0]);if(c.q)box[r+','+c0]=c.q;
      if(r2>r||c1>c0)merges.push([r,c0,r2,c1]);for(let i=r;i<=r2;i++)for(let j=c0;j<=c1;j++)border.push([i,j])}}
  const txt=rows.flat().filter(x=>/\p{L}/u.test(x)),rtl=txt.filter(x=>rtlOf(x)).length*2>=txt.length;let widths=xs.slice(1).map((x,c)=>x-xs[c]),bx=box;
  if(rtl){const f=a=>[...a].reverse();rows.forEach((r,i)=>{rows[i]=f(r);look[i]=f(look[i])});widths=f(widths);for(const m of merges)[m[1],m[3]]=[C-1-m[3],C-1-m[1]];for(const q of [...border,...unsure])q[1]=C-1-q[1];for(const q of tabs)[q.c0,q.c1]=[C-1-q.c1,C-1-q.c0];
    // مكان الخانة المدموجة = أول عمود فيها بعد القلب
    for(const [a,b,,d] of merges)if(d>b){rows[a][b]=rows[a][d];rows[a][d]='';look[a][b]=look[a][d];look[a][d]=null;for(const q of unsure)if(q[0]===a&&q[1]===d)q[1]=b}
    bx={};for(const s in box){const [r,c]=s.split(',').map(Number);let n=C-1-c;const m=merges.find(m=>m[0]===r&&m[3]===n);if(m)n=m[1];bx[r+','+n]=box[s]}}
  return{rtl,rows,look,heights,widths,merges,border,unsure,tabs,box:bx}}
const alignIn=(l,r,x0,x1)=>{const w=x1-x0,a=l-x0,b=x1-r;const n=Math.min(a,b),m=Math.max(a,b);return n<w*.04+3&&m>Math.max(n,2)*2.5||m-n>=Math.max(w*.14,3)?a>b?'right':'left':'center'};
function bandsOf(its,grids){
  const gs=[];for(const g of [...grids].sort((a,b)=>(b.x1-b.x0)*(b.y1-b.y0)-(a.x1-a.x0)*(a.y1-a.y0)))if(g.xs.length>=3&&!gs.some(o=>g.y0<o.y1-1&&g.y1>o.y0+1))gs.push(g);if(!gs.length)return null;
  const at=(i,g)=>{const x=i.x+i.w/2,y=i.y-i.h*.3;return x>g.x0&&x<g.x1&&y>g.y0&&y<g.y1},outside=its.filter(i=>!gs.some(g=>at(i,g)));
  const bands=gs.map(g=>{const xs=g.xs,ys=g.ys,C=xs.length-1,R=ys.length-1,cells=[],own=Array.from({length:R},()=>[]),bx=Array.from({length:R},()=>Array.from({length:C},()=>[]));
    for(const i of its){if(!at(i,g))continue;const x=i.x+i.w/2,y=i.y-i.h*.3;let r=0,c=0;while(r<R-1&&y>=ys[r+1])r++;while(c<C-1&&x>=xs[c+1])c++;bx[r][c].push(i)}
    const hasV=(x,a,b)=>g.V.some(v=>Math.abs(v.x-x)<2.5&&v.y0<=a+2&&v.y1>=b-2),hasH=(y,a,b)=>g.H.some(h=>Math.abs(h.y-y)<2.5&&h.x0<=a+2&&h.x1>=b-2);
    for(let r=0;r<R;r++)for(let c=0;c<C;c++){if(own[r][c])continue;let c1=c,r2=r;while(c1+1<C&&!own[r][c1+1]&&!hasV(xs[c1+1],ys[r],ys[r+1]))c1++;while(r2+1<R&&!hasH(ys[r2+1],xs[c],xs[c1+1]))r2++;
      const it=[];for(let a=r;a<=r2;a++)for(let b=c;b<=c1;b++){own[a][b]=1;it.push(...bx[a][b])}cells.push({r,c0:c,r2,c1,t:it.some(i=>i.s.trim())?lineGroups(it).map(l=>lineText(l.it)).join('\n').trim():'',k:lookOf(it,xs[c],xs[c1+1])})}
    return{xs,y0:g.y0,y1:g.y1,hs:ys.slice(1).map((y,i)=>y-ys[i]),cells}});
  return{gs,bands,outside}}
function sheetOf(its,grids){const z=bandsOf(its,grids);if(!z)return null;const{bands,outside}=z;
  const lines=lineGroups(outside).map(l=>{const segs=[];let cur=[];for(const i of [...l.it].sort((p,q)=>p.x-q.x)){const p=cur.filter(q=>q.s.trim()).at(-1);if(p&&i.s.trim()&&i.x-(p.x+p.w)>l.h*1.6){segs.push(cur);cur=[]}cur.push(i)}segs.push(cur);
    return{y:l.y-l.h*.35,h:l.h,segs:segs.map(q=>q.filter(i=>i.s.trim()).length?{t:lineText(q),x0:Math.min(...q.filter(i=>i.s.trim()).map(i=>i.x)),x1:Math.max(...q.filter(i=>i.s.trim()).map(i=>i.x+i.w)),k:lookOf(q,0,1)}:null).filter(Boolean)}}).filter(l=>l.segs.length);
  return compose(bands,lines,8)}
// ---- ملف PDF عادي → نفس الصفحة: المقاس والهوامش والخط والألوان والجداول والصور في مكانها. القياسات بالنقطة ----
async function paperOf(pg,W,H,{z,all},lines){
  const K=2,cv=document.createElement('canvas');cv.width=Math.ceil(W*K);cv.height=Math.ceil(H*K);const g=cv.getContext('2d',{willReadFrequently:true});g.fillStyle='#fff';g.fillRect(0,0,cv.width,cv.height);
  await pg.render({canvasContext:g,viewport:pg.getViewport({scale:K})}).promise;const px=g.getImageData(0,0,cv.width,cv.height),D=px.data,CW=cv.width,CH=cv.height;
  const hex=c=>c.map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase(),far=(a,b)=>Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])+Math.abs(a[2]-b[2]);
  // لون الخلفية = أكتر لون متكرر، ولون الكلام = أبعد لون عنها
  const tone=(x0,y0,x1,y1)=>{x0=Math.max(0,Math.round(x0*K));x1=Math.min(CW,Math.round(x1*K));y0=Math.max(0,Math.round(y0*K));y1=Math.min(CH,Math.round(y1*K));const n={},st=Math.max(1,Math.floor(Math.sqrt((x1-x0)*(y1-y0)/6000)));let top=0,bg=[255,255,255];
    for(let y=y0;y<y1;y+=st)for(let x=x0;x<x1;x+=st){const o=(y*CW+x)*4,k=(D[o]>>3)*1024+(D[o+1]>>3)*32+(D[o+2]>>3),v=n[k]=(n[k]||0)+1;if(v>top){top=v;bg=[D[o],D[o+1],D[o+2]]}}return bg};
  const inkOf=(q,bg)=>{let f=bg,m=0;for(const i of q.slice(0,4)){const x1=Math.min(CW,(i.x+i.w)*K|0),y1=Math.min(CH,i.y*K|0);for(let y=Math.max(0,(i.y-i.h*.7)*K|0);y<y1;y++)for(let x=Math.max(0,i.x*K|0);x<x1;x++){const o=(y*CW+x)*4,c=[D[o],D[o+1],D[o+2]],d=far(c,bg);if(d>m){m=d;f=c}}}return m<60||Math.max(...f)<70?null:hex(f)};
  // الكلام التقيل: من اسم الخط، ولو الملف راسم الحروف بنفسه يبقى من تخانة الحبر مقارنة بباقي الصفحة
  {const thick=(w,h)=>{const x0=Math.max(1,(w[0].x-1)*K|0),x1=Math.min(CW-1,Math.ceil(Math.max(...w.map(i=>i.x+i.w))*K+2)),y0=Math.max(1,(w[0].y-h*1.1)*K|0),y1=Math.min(CH-1,Math.ceil((w[0].y+h*.35)*K)),bg=tone(x0/K,y0/K,x1/K,y1/K);let m=0,A=0,P=0;const v=(x,y)=>{const o=(y*CW+x)*4;return Math.abs(D[o]-bg[0])+Math.abs(D[o+1]-bg[1])+Math.abs(D[o+2]-bg[2])};
      for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)m=Math.max(m,v(x,y));if(m<90)return 0;const bar=[];for(let y=y0;y<=y1;y++){let n=0;for(let x=x0;x<x1;x++)if(v(x,y)>m*.2)n++;bar[y]=n>=(x1-x0)*.95}// خطوط الجدول مش من الكلام
      for(let y=y0;y<y1;y++)if(!bar[y]&&!bar[y+1])for(let x=x0;x<x1;x++){const c=v(x,y);A+=c;P+=Math.hypot(c-v(x+1,y),c-v(x,y+1))}return P?2*A/P/K/h:0};
    if(all.some(i=>i.t3&&i.s.trim())){const ws=[];for(const l of lineGroups(all))for(const i of l.it.filter(i=>i.s.trim()).sort((p,q)=>p.x-q.x)){const w=ws.at(-1),p=w?.at(-1);if(p&&w.l===l&&i.x-(p.x+p.w)<i.h*.18)w.push(i);else{ws.push([i]);ws.at(-1).l=l}}
      const M=ws.map(w=>{const t0=thick(w,w[0].h);return{w,t0,t:t0,k:w.filter(i=>i.t3).length/w.length,ar:w.some(i=>AR.test(i.s))}}),ref=M.filter(q=>q.k<.2&&q.ar&&q.t&&!q.w[0].b).map(q=>q.t).sort((a,b)=>a-b),low=M.filter(q=>q.ar&&q.t).map(q=>q.t).sort((a,b)=>a-b),R=ref.length>2?ref[ref.length>>1]*1.15:Math.max(.1,(low[low.length>>2]||0)*1.15);
      // الكلام المتجاور بنفس طريقة الرسم بيتقاس مع بعضه: كلمة رفيعة زي «في» لوحدها بتخدع
      if(ref.length>2)for(let i=0;i<M.length;){let j=i+1;const on=q=>q.k>=.2;while(j<M.length&&on(M[j])===on(M[i])&&M[j].w.l===M[i].w.l&&Math.abs(M[j].w[0].h-M[i].w[0].h)<.5)j++;const g=M.slice(i,j).filter(q=>q.t),W=q=>q.w.reduce((s,i)=>s+i.w,0),s=g.reduce((a,q)=>a+W(q),0);if(s)for(const q of M.slice(i,j))q.t=g.reduce((a,q)=>a+q.t0*W(q),0)/s;i=j}
      for(const q of M)if(q.k>=.2&&q.ar){const h=q.w[0].h,s=M.filter(o=>o.k<.2&&o.ar&&o.t0&&!o.w[0].b&&Math.abs(o.w[0].h-h)<1).map(o=>o.t0).sort((a,b)=>a-b),r=s.length>1&&ref.length>2?s[s.length>>1]*1.12:R;q.w.forEach(i=>i.b=i.wb||q.t>r)}}
    for(const l of lines)for(const c of l.cells)if(c.q?.length)c.b=c.q.every(i=>i.b)}
  // تقيل في نص الكلام: علامة قبله وبعده. الحروف والأرقام بنفس ترتيبها في النص، فبتتعد معاها
  const TR=/^[.:!?؟…%]*/,LN=/[\p{L}\p{N}]/u,flags=(q,rtl)=>{const a=[...q].sort((p,r)=>p.x-r.x).flatMap(i=>[...i.s].map(ch=>ch+(i.b?'\ue002':'\ue003'))),o=[];let w=[];for(const ch of logical(a,rtl,1)){if(ch==='\ue002'||ch==='\ue003'){w.forEach(()=>o.push(ch==='\ue002'));w=[]}else if(LN.test(ch))w.push(ch)}return o};
  const heavy=(t,f)=>{if(!f.some(Boolean)||f.every(Boolean))return t;const ch=[...t];if(ch.filter(c=>LN.test(c)).length!==f.length)return t;let k=0,o='',on=false,sp='';for(const c of ch){if(!LN.test(c)){sp+=c;continue}const b=f[k++];if(b!==on){if(on){const m=TR.exec(sp)[0];o+=m+'\ue003'+sp.slice(m.length)}else o+=sp+'\ue002';sp='';on=b}o+=sp+c;sp=''}return o+(on?TR.exec(sp)[0]+'\ue003'+sp.replace(TR,''):sp)};
  const white=c=>Math.min(...c)>247,out=[];
  // الجداول المرسومة بخطوط
  for(const b of z?.bands||[]){for(const c of b.cells){const x0=b.xs[c.c0],x1=b.xs[c.c1+1],y0=b.y0+b.hs.slice(0,c.r).reduce((p,q)=>p+q,0),y1=y0+b.hs.slice(c.r,c.r2+1).reduce((p,q)=>p+q,0),bg=tone(x0+1,y0+1,x1-1,y1-1),q=all.filter(i=>{const x=i.x+i.w/2,y=i.y-i.h*.3;return i.s.trim()&&x>x0&&x<x1&&y>y0&&y<y1});
      c.k=c.k||{sz:9,al:'center',b:false,f:'Arial'};if(!white(bg))c.k.bg=hex(bg);const f=q.length&&inkOf(q,bg);if(f)c.k.fg=f;if(q.length){c.k.b=q.every(i=>i.b);if(!c.k.b)c.t=heavy(c.t,lineGroups(q).flatMap(l=>flags(l.it,rtlOf(l.it.map(i=>i.s).join('').normalize('NFKC')))))}}
    const s=compose([b],[],8);out.push({t:'table',x:1,rtl:s.rtl,rows:s.rows,k:s.look,w:s.widths,h:s.heights,m:s.merges,top:b.y0,bot:b.y1,X0:b.xs[0],X1:b.xs.at(-1)})}
  // الكلام: سطر السطر متحسوب من خط الكتابة، فبيقف في نفس ارتفاعه
  const lk=(c,h)=>{const q=c.q||[],bg=q.length?tone(q[0].x-1,q[0].y-h,q[0].x+q[0].w+1,q[0].y+h*.2):[255,255,255],hs=q.map(i=>i.h).sort((a,b)=>a-b);return{sz:Math.max(5,Math.round((hs[hs.length>>1]||h)*2)/2),b:c.b,f:c.f||'Arial',fg:inkOf(q,bg)||undefined}};
  // سطور ورا بعض فيها كذا جزء بتبقى جدول واحد بس لو أعمدتها واقفة تحت بعض فعلًا، وإلا كل سطر لوحده بمكانه
  // كلام جنب بعضه بفرق ارتفاع بسيط (مربعات في صف واحد) صف واحد، وكل خانة بتفضل على ارتفاعها. ورقم صغير جنب عنوان كبير بيبقى لوحده
  {const mid=a=>[...a].sort((p,q)=>p-q)[a.length>>1],Z=[];for(const l of lines){
      l.cells=l.cells.flatMap(c=>{const q=(c.q||[]).filter(i=>i.s.trim()).sort((a,b)=>a.x-b.x),H1=Math.max(0,...q.map(i=>i.h)),S=q.map(i=>i.h<H1*.75);for(const e of [0,1]){const k=e?q.length-1-[...S].reverse().findIndex(v=>!v):S.findIndex(v=>!v),a=e?q.slice(k+1):q.slice(0,k),o=e?q.slice(0,k+1):q.slice(k);if(k<0||!a.length||!o.length||a.reduce((n,i)=>n+i.s.trim().length,0)>3)continue;
        const gap=e?a[0].x-Math.max(...o.map(i=>i.x+i.w)):o[0].x-Math.max(...a.map(i=>i.x+i.w));if(gap<H1*.3)continue;const mk=v=>{const x0=Math.min(...v.map(i=>i.x)),x1=Math.max(...v.map(i=>i.x+i.w)),qq=c.q.filter(i=>v.includes(i)||!i.s.trim()&&i.x>=x0-.1&&i.x+i.w<=x1+.1),t=lineText(qq);return{...c,t,q:qq,x0,x1,rtl:rtlOf(t),b:v.every(i=>i.b)}};return e?[mk(o),mk(a)]:[mk(a),mk(o)]}return[c]});
      for(const c of l.cells){const q=(c.q||[]).filter(i=>i.s.trim());c.y=q.length?mid(q.map(i=>i.y)):l.y;c.h=q.length?mid(q.map(i=>i.h)):l.h}
      const H1=Math.max(...l.cells.map(c=>c.h)),sm=l.cells.filter(c=>c.h<H1*.75&&c.t.length<=3);if(sm.length&&sm.length<l.cells.length){const o=l.cells.filter(c=>!sm.includes(c));Z.push({...l,cells:o,y:mid(o.map(c=>c.y)),h:H1},...sm.map(c=>({...l,cells:[c],y:c.y,h:c.h})))}else Z.push(l)}
    Z.sort((p,q)=>p.y-q.y);lines=[];for(const l of Z){// في الصورة: أي سطرين جنب بعض وارتفاعهم متداخل صف واحد، عشان مايزقوش اللي تحتهم
      const beside=p=>{const S=c=>[c.y-c.h*.8,c.y+c.h*.2];return[p,l].every(q=>q.cells.every(c=>c.t.length>3||c.h>Math.max(p.h,l.h)*.75))&&p.cells.some(a=>l.cells.some(b=>{const[s,e]=S(a),[u,v]=S(b);return Math.min(e,v)-Math.max(s,u)>Math.min(a.h,b.h)*.12}))};
      const p=lines.findLast(p=>(l.y-p.y<Math.min(p.h,l.h)*.75&&Math.min(p.h,l.h)>Math.max(p.h,l.h)*.75||pg.bare&&beside(p))&&p.cells.every(a=>l.cells.every(b=>b.x0>a.x1+a.h*.85||b.x1<a.x0-a.h*.85)));if(p){p.cells=[...p.cells,...l.cells].sort((a,b)=>a.x0-b.x0);p.h=Math.max(p.h,l.h)}else lines.push({...l})}}
  const parts=[];for(const b of group(lines,W,{src:1})){if(b.t!=='table'){parts.push(b);continue}
    let cols=null,seg=null;for(const l of b.L){if(l.cells.length<2){parts.push({...b,t:'p',text:l.cells[0].t,rtl:l.cells[0].rtl,align:l.cells[0].rtl?'right':'left',L:[l]});seg=null;continue}
      const p=seg?.L.at(-1),at=seg&&l.y-p.y<Math.max(l.h,p.h)*4?l.cells.map(c=>{const h=cols.map((v,k)=>c.x0<v.x1-1&&c.x1>v.x0+1?k:-1).filter(k=>k>=0);if(h.length!==1)return-1;const v=cols[h[0]];return Math.min(Math.abs(c.x0-v.l),Math.abs(c.x1-v.r),Math.abs((c.x0+c.x1)/2-v.m))<3?h[0]:-1}):[-1];
      if(at.includes(-1)||new Set(at).size<at.length){cols=l.cells.map(c=>({x0:c.x0,x1:c.x1,l:c.x0,r:c.x1,m:(c.x0+c.x1)/2}));parts.push(seg={t:'table',L:[l]})}
      else{seg.L.push(l);l.cells.forEach((c,k)=>{const v=cols[at[k]];v.x0=Math.min(v.x0,c.x0);v.x1=Math.max(v.x1,c.x1)})}
      seg.iv=cols.map(v=>[v.x0,v.x1])}}
  // الخط البديل لو أعرض من خط الملف: المقاس بيصغر سنة عشان الكلام مايكسرش على سطر زيادة
  mc||=document.createElement('canvas').getContext('2d');const fit=(k,cs)=>{mc.font=`${k.b?700:400} 100px "${k.f}",Arial`;const have=cs.reduce((s,c)=>s+c.x1-c.x0,0),need=cs.reduce((s,c)=>s+mc.measureText(c.t).width,0)*k.sz/100,r=have/need;if(r<.985)k.sz=Math.max(5,Math.floor(k.sz*Math.max(.8,r)*2)/2);else if(r>1.03&&cs.some(c=>c.t.length>3)){// الحروف بس من غير المسافات: السطر المفرود مسافاته واسعة
        const w=cs.reduce((s,c)=>s+(c.q||[]).filter(i=>i.s.trim()).reduce((a,i)=>a+i.w-(i.s.length-i.s.replace(/\s/g,'').length)*i.h*.27,0),0),n=cs.reduce((s,c)=>s+c.t.split(/\s+/).reduce((a,x)=>a+mc.measureText(x).width,0),0)*k.sz/100,q=w/n;if(q>1.03)k.sz=Math.floor(k.sz*Math.min(1.15,q,r)*2)/2}return k},
    // الفقرة هتاخد كام سطر بالخط الموجود على الجهاز
    count=(s,k,w)=>{mc.font=`${k.b?700:400} 100px "${k.f}",Arial`;let n=1,cur='';for(const q of s.split(/\s+/)){const x=cur?cur+' '+q:q;if(cur&&mc.measureText(x).width*k.sz/100>w){n++;cur=q}else cur=x}return n};
  for(const b of parts){const L=b.L,h0=Math.max(...L.map(l=>l.h)),n=L.length;
    if(b.t==='table'||L[0].cells.length>1){
      // أعمدة من غير خطوط: كل عمود بمحاذاته، والمسافات بينهم أعمدة فاضية
      const iv=(b.iv||L[0].cells.map(c=>[c.x0,c.x1])).map(v=>[...v]).sort((p,q)=>p[0]-q[0]),C=iv.length,cs=iv.map(()=>[]),R0=[];
      for(const l of L){const r=Array(C).fill(''),q=Array(C).fill(null);for(const c of l.cells){const j=Math.max(0,iv.findIndex(v=>c.x0<v[1]-.5&&c.x1>v[0]+.5)),x=heavy(c.t,flags(c.q,c.rtl));r[j]=r[j]?c.rtl?x+' '+r[j]:r[j]+' '+x:x;q[j]||=fit(lk(c,l.h),[c]);cs[j].push(c)}R0.push([r,q])}
      const sp=a=>Math.max(...a)-Math.min(...a),al=cs.map(a=>{if(a.length<2)return'center';const l=sp(a.map(c=>c.x0)),r=sp(a.map(c=>c.x1)),m=sp(a.map(c=>(c.x0+c.x1)/2));return Math.max(l,r,m)<.7&&a.every(c=>c.t.length<=4)||Math.min(l,r)>=.7&&m<=Math.min(l,r)+.3?'center':r<l-.5||r<=l+.5&&a.filter(c=>c.rtl).length*2>a.length?'right':'left'}),
        mid=[Math.max(4,iv[0][0]-20),...iv.slice(1).map((v,j)=>(v[0]+iv[j][1])/2),Math.min(W-4,iv[C-1][1]+20)],E=[],at=[];
      iv.forEach(([a,z],j)=>{const e=Math.max(0,Math.min(a-mid[j],mid[j+1]-z)),lo=al[j]==='left'?Math.max(mid[j],a-3):al[j]==='center'?a-e:j?mid[j]:a-3,hi=al[j]==='right'?Math.min(mid[j+1],z+3):al[j]==='center'?z+e:j<C-1?mid[j+1]:z+3;if(!E.length)E.push(lo);else if(lo-E.at(-1)>1)E.push(lo);at.push(E.length-1);E.push(hi)});
      const rows=[],k=[],N=E.length-1;for(const[r,q]of R0){const a=Array(N).fill(''),o=Array(N).fill(null);r.forEach((x,j)=>{a[at[j]]=x;if(q[j])o[at[j]]={...q[j],al:al[j]}});rows.push(a);k.push(o)}
      const w=E.slice(1).map((x,j)=>x-E[j]),mm=L.map(l=>[Math.min(...l.cells.map(c=>c.y-c.h*1.03)),Math.max(...l.cells.map(c=>c.y+c.h*.33))]),cy=mm.map(v=>(v[0]+v[1])/2),ed=n>1?[cy[0]-Math.min((cy[1]-cy[0])/2,L[0].h*1.2),...cy.slice(1).map((v,i)=>(v+cy[i])/2),cy[n-1]+Math.min((cy[n-1]-cy[n-2])/2,L[n-1].h*1.2)]:mm[0],hs=ed.slice(1).map((v,i)=>v-ed[i]),rtl=L.flatMap(l=>l.cells).filter(c=>c.rtl).length*2>=L.flatMap(l=>l.cells).length,top=ed[0];
      // فرق كل خانة عن نص الصف
      L.forEach((l,i)=>l.cells.forEach(c=>{const j=Math.max(0,iv.findIndex(v=>c.x0<v[1]-.5&&c.x1>v[0]+.5)),o=k[i][at[j]],d=c.y-c.h*.35-(ed[i]+ed[i+1])/2,m=Math.max(0,(hs[i]-(o?.sz||9)*1.15)/2);if(o&&Math.abs(d)>.3)o.d=Math.max(-m,Math.min(m,d))}));
      if(rtl){rows.forEach(r=>r.reverse());k.forEach(r=>r.reverse());w.reverse()}
      out.push({t:'table',x:1,nb:1,rtl,rows,k,w,h:hs,m:[],top,bot:ed[n],X0:E[0],X1:E[N]});continue}
    const c=L[0].cells[0],K1=fit(lk(c,L[0].h),n>1&&L.length>2?L.slice(0,-1).flatMap(l=>l.cells):L.flatMap(l=>l.cells)),lh=n>1?(L[n-1].y-L[0].y)/(n-1):Math.max(K1.sz*1.3,h0*1.2),x0=Math.min(...L.map(l=>l.cells[0].x0)),x1=Math.max(...L.map(l=>l.cells.at(-1).x1));
    // محاذاة الفقرة من أطراف سطورها نفسها
    const sd=f=>{const a=L.map(f);return Math.max(...a)-Math.min(...a)},a0=sd(l=>l.cells[0].x0),a1=sd(l=>l.cells.at(-1).x1),am=sd(l=>(l.cells[0].x0+l.cells.at(-1).x1)/2),al=n>1?am<Math.min(a0,a1)-1?'center':b.align==='center'?b.rtl?'right':'left':b.align:Math.abs((x0+x1)/2-W/2)<4&&x1-x0<W*.8?'center':b.rtl?'right':'left';
    out.push({t:'p',x:1,text:heavy(b.text,L.flatMap(l=>l.cells.flatMap(c=>flags(c.q,c.rtl)))),rtl:b.rtl,align:al,bold:L.every(l=>l.cells.every(c=>c.b)),sz:K1.sz,f:K1.f,fg:K1.fg,lh,n,ln:n>1?count(b.text,K1,x1-x0+1.5):1,top:L[0].y-lh*.8,bot:L[n-1].y+lh*.2,X0:x0,X1:x1,q:L.flatMap(l=>l.cells.flatMap(c=>c.q||[]))})}
  // سطر على قد المكان الفاضل بالظبط: بيصغر نص نقطة عشان مايكسرش في Word
  if(pg.bare)for(const b of out)if(b.t==='p'&&b.n===1&&b.align!=='center'){mc.font=`${b.bold?700:400} 100px "${b.f}",Arial`;const need=mc.measureText(b.text).width/100,room=(b.align==='left'?W-10-b.X0:b.X1-10)-2;while(b.sz>5&&need*b.sz*1.02>room)b.sz-=.5}
  if(!out.length)return null;out.sort((a,b)=>a.top-b.top);
  // كلمة صغيرة جنب كلام تاني على نفس الارتفاع (رقم جوه دايرة مثلًا): بتفضل في صورتها مكانها، بدل ما تزق اللي تحتها
  const stay=new Set;let cur=-1e9,pv=null;for(let i=0;i<out.length;i++){const b=out[i];if(b.t==='p'&&pv&&b.top<cur-3&&b.text.length<=12&&(b.X0>=pv.X1||b.X1<=pv.X0)){b.q.forEach(q=>stay.add(q));out.splice(i--,1);continue}
    // نفس الكلام لو الصغيرة جت الأول (نقطة القايمة)
    if(pv?.t==='p'&&b.top<cur-3&&pv.text.length<=3&&(b.X0>=pv.X1||b.X1<=pv.X0)){pv.q.forEach(q=>stay.add(q));out.splice(--i,1);cur=pv.c0;pv=null}
    // سطرين متقاربين: سطر الكلام بيصغر على قد المسافة الحقيقية
    if(pv?.t==='p'&&pv.n===1&&b.top<pv.bot&&b.top-pv.top>pv.sz*.85){cur-=pv.bot-b.top;pv.bot=b.top;pv.lh=pv.bot-pv.top}b.c0=cur;cur=Math.max(cur,b.top)+b.bot-b.top;pv=b}out.forEach(b=>{delete b.q;delete b.c0});
  // الباقي من الصفحة (لوجو، ختم، خط فاصل، شريط ملوّن): بيتاخد صورة وبيتحط في نفس مكانه ورا الكلام
  // صف البكسل بيتمسح بس لو خلفية الكلام واصلة جنبه، عشان المسح مايطلعش برّه شريط ملوّن
  const rule=(x0,x1,y,c)=>{if(x1-x0<24)return false;let n=0;for(let o=(y*CW+x0)*4,e=(y*CW+x1)*4;o<e;o+=4)if(Math.abs(D[o]-c[0])+Math.abs(D[o+1]-c[1])+Math.abs(D[o+2]-c[2])>30)n++;return n>(x1-x0)*.93};// خط بعرض الكلام كله
  // خط منقّط رفيع معدّي تحت الكلام: حبر على طول الصف، وفاضي فوقيه وتحتيه
  const O=D.slice(),dash=(x0,x1,y,c)=>{const e=Math.ceil(1.6*K),s=60*K|0;if(y<e||y+e>=CH)return false;return[[x0-s,x1+s],[x0-s,x1],[x0,x1+s]].some(([a,z])=>{a=Math.max(0,a);z=Math.min(CW,z);const f=y=>{let n=0;for(let x=a;x<z;x++){const o=(y*CW+x)*4;if(Math.abs(O[o]-c[0])+Math.abs(O[o+1]-c[1])+Math.abs(O[o+2]-c[2])>30)n++}return n/(z-a)};return f(y)>.25&&f(y-e)<.06&&f(y+e)<.06})};
  const side=(x0,x1,y,c,low)=>!rule(x0,x1,y,c)&&!(low&&dash(x0,x1,y,c))&&[x0-1,x1].some(x=>{if(x<0||x>=CW)return false;const o=(y*CW+x)*4;return Math.abs(D[o]-c[0])+Math.abs(D[o+1]-c[1])+Math.abs(D[o+2]-c[2])<40});
  const low=i=>/_/.test(i.s)?1e9:(i.y+i.h*.12)*K;// النقط اللي في الكلام نفسه بتقف على السطر، والخط المنقّط تحته
  const wipe=(x0,y0,x1,y1,c,Y)=>{x0=Math.max(0,x0*K|0);x1=Math.min(CW,Math.ceil(x1*K));y0=Math.max(0,y0*K|0);y1=Math.min(CH,Math.ceil(y1*K));for(let y=y0;y<y1;y++)if(side(x0,x1,y,c,y>Y))for(let o=(y*CW+x0)*4,e=(y*CW+x1)*4;o<e;o+=4){D[o]=c[0];D[o+1]=c[1];D[o+2]=c[2]}};
  const near=(i,bg)=>{// نقط وديول الحروف اللي نازلة عن السطر: بلون الكلام بس، عشان خط قريب مايتمسحش
    const f=inkOf([i],bg),fg=f?[0,2,4].map(k=>parseInt(f.slice(k,k+2),16)):[17,17,17],x0=Math.max(0,(i.x-2)*K|0),y0=Math.max(0,(i.y-i.h*1.35)*K|0),w=Math.min(CW,Math.ceil((i.x+i.w+2)*K))-x0,h=Math.min(CH,Math.ceil((i.y+i.h*.75)*K))-y0;if(w<1||h<1)return;const d=D,u=[bg[0]-fg[0],bg[1]-fg[1],bg[2]-fg[2]],n=u[0]**2+u[1]**2+u[2]**2||1;
    for(let y=y0;y<y0+h;y++)if(side(x0,x0+w,y,bg,y>low(i)))for(let o=(y*CW+x0)*4,e=o+w*4;o<e;o+=4){if(d[o]===bg[0]&&d[o+1]===bg[1]&&d[o+2]===bg[2])continue;const c=[d[o],d[o+1],d[o+2]],k=((bg[0]-c[0])*u[0]+(bg[1]-c[1])*u[1]+(bg[2]-c[2])*u[2])/n;if(k>.08&&far(c,bg.map((v,j)=>v-k*u[j]))<24){d[o]=bg[0];d[o+1]=bg[1];d[o+2]=bg[2]}}};
  // الحروف اللي ورا بعض بتتمسح مرة واحدة
  const rn=[];for(const i of all.filter(i=>i.s.trim()&&!stay.has(i)).sort((p,q)=>p.y-q.y||p.x-q.x)){const p=rn.at(-1);if(p&&Math.abs(p.y-i.y)<.3&&Math.abs(p.h-i.h)<.3&&p.b===i.b&&i.x-(p.x+p.w)<i.h*.5&&i.x>=p.x)p.w=Math.max(p.w,i.x+i.w-p.x);else rn.push({...i})}
  for(const i of rn){const bg=tone(i.x-2,i.y-i.h,i.x+i.w+2,i.y+i.h*.35);near(i,bg);wipe(i.x-1,i.y-i.h*.98,i.x+i.w+1,i.y+i.h*.32,bg,low(i))}for(const b of z?.bands||[]){const x0=Math.max(0,(b.xs[0]-2)*K|0),x1=Math.min(CW,Math.ceil((b.xs.at(-1)+2)*K));for(let y=Math.max(0,(b.y0-2)*K|0);y<Math.min(CH,(b.y1+2)*K);y++)D.fill(255,(y*CW+x0)*4,(y*CW+x1)*4)}
  // صورة: كل كلمة بتتمسح من مكانها بالظبط، وأي حاجة ماتقرتش أو هتفضل في مكانها مابتتلمسش
  if(pg.bare){D.set(O);const c=document.createElement('canvas');c.width=CW;c.height=CH;const x=c.getContext('2d',{willReadFrequently:true});let B=null;for(const w of pg.words){if([...stay].some(i=>Math.abs(i.x-w.x)<.01&&Math.abs(i.y-w.y)<.01))continue;const X=Math.max(0,Math.floor(w.x0*K)),Z=Math.min(CW,Math.ceil(w.x1*K)),Y=Math.max(0,Math.floor(w.y0*K)),E=Math.min(CH,Math.ceil(w.y1*K));if(!w.bg&&!B){pg.bare(x,K);B=x.getImageData(0,0,CW,CH).data}
      for(let y=Y;y<E;y++)for(let v=X,o=(y*CW+X)*4;v<Z;v++,o+=4)for(let q=0;q<3;q++)D[o+q]=w.bg?w.bg[q]:B[o+q]}}
  g.putImageData(px,0,0);const R=D,Q=8,gw=Math.ceil(CW/Q),gh=Math.ceil(CH/Q),ink=new Uint16Array(gw*gh),im=[];for(let y=0;y<CH;y++)for(let x=0;x<CW;x++){const o=(y*CW+x)*4;if(Math.min(R[o],R[o+1],R[o+2])<240)ink[(y/Q|0)*gw+(x/Q|0)]++}
  const seen=new Uint8Array(gw*gh);for(let s=pg.bare?ink.length:0;s<ink.length;s++){if(!ink[s]||seen[s])continue;const st=[s];seen[s]=1;let a=gw,b=gh,c=0,d=0,sum=0;while(st.length){const v=st.pop(),x=v%gw,y=v/gw|0;sum+=ink[v];a=Math.min(a,x);c=Math.max(c,x);b=Math.min(b,y);d=Math.max(d,y);for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){const X=x+i,Y=y+j,u=Y*gw+X;if(X>=0&&Y>=0&&X<gw&&Y<gh&&ink[u]&&!seen[u]){seen[u]=1;st.push(u)}}}
    const w=(c-a+1)*Q,h=(d-b+1)*Q;if(sum<30||w*h>CW*CH*.5&&sum>w*h*.12)continue;// ضل سكانر أو خلفية الصفحة كلها
    const o=document.createElement('canvas');o.width=w;o.height=h;const q=o.getContext('2d');q.drawImage(cv,a*Q,b*Q,w,h,0,0,w,h);const I=q.getImageData(0,0,w,h);for(let n=0;n<I.data.length;n+=4){const v=I.data,m=Math.min(v[n],v[n+1],v[n+2]),a=(255-m)/255;if(m>250)v[n+3]=0;else{for(let j=0;j<3;j++)v[n+j]=Math.round((v[n+j]-255*(1-a))/a);v[n+3]=Math.round(a*255)}}q.putImageData(I,0,0);im.push({src:o.toDataURL('image/png'),x:a*Q/K,y:b*Q/K,w:w/K,h:h/K})}
  // صورة: خلفية واحدة للصفحة كلها، عشان مفيش حتة تقع
  if(pg.bare){const o=document.createElement('canvas');o.width=CW;o.height=CH;o.getContext('2d').putImageData(px,0,0);const q=o.getContext('2d'),I=q.getImageData(0,0,CW,CH),v=I.data;for(let n=0;n<v.length;n+=4){const m=Math.min(v[n],v[n+1],v[n+2]),a=(255-m)/255;if(m>250)v[n+3]=0;else{for(let j=0;j<3;j++)v[n+j]=Math.round((v[n+j]-255*(1-a))/a);v[n+3]=Math.round(a*255)}}q.putImageData(I,0,0);im.length=0;im.push({src:o.toDataURL('image/png'),x:0,y:0,w:CW/K,h:CH/K})}
  return{pic:!!pg.bare,W,H,m:Math.max(10,Math.min(...out.map(b=>Math.min(b.X0,W-b.X1)))),t:Math.max(8,Math.min(...out.map(b=>b.top))),b:Math.max(...out.map(b=>b.bot)),im:im.slice(0,40),blocks:out}}
async function fromText(pg,mode){
  const vp=pg.getViewport({scale:1}),W=vp.width,H=vp.height;
  const tc=await pg.getTextContent({disableNormalization:true});await pg.getOperatorList().catch(()=>{});
  const boldOf=n=>{try{const f=pg.commonObjs.get(n);return /bold|black|heavy|semibold|demi/i.test((f?.name||'')+(f?.fallbackName||''))||(f?.bold)}catch{return false}};
  const t3=n=>{try{return!!pg.commonObjs.get(n)?.isType3Font}catch{return false}};const bc={},fn={};const nameOf=n=>{try{const f=pg.commonObjs.get(n),s=(f?.name||'').replace(/^[A-Z]{6}\+/,'');const op=mode==='page'&&openFont(s);if(op)return op;return mode==='page'&&/sakkal/i.test(s)?'Sakkal Majalla':mode==='page'&&/segoe/i.test(s)?'Segoe UI':mode==='page'&&/arabictypesetting/i.test(s.replace(/\s/g,''))?'Arabic Typesetting':mode==='page'&&/times|serif|georgia|garamond|cambria|naskh|amiri|scheherazade/i.test(s)&&!/sans/i.test(s)||/times/i.test(s)?'Times New Roman':/tahoma/i.test(s)?'Tahoma':/calibri/i.test(s)?'Calibri':/simplified/i.test(s)?'Simplified Arabic':/traditional/i.test(s)?'Traditional Arabic':/courier/i.test(s)?'Courier New':/verdana/i.test(s)?'Verdana':'Arial'}catch{return 'Arial'}};
  // كل جزء: مكانه على الصفحة (بنقلب المحور الرأسي عشان فوق = صفر)
  let its=[];for(const i of tc.items){if(!('str' in i)||!i.str)continue;const [a,b,c,d,e,f]=pdfjsLib.Util.transform(vp.transform,i.transform);
    if(Math.abs(b)>Math.abs(a)*.2&&Math.abs(a)>0)continue;// كلام مايل أو بالطول
    const h=Math.hypot(c,d)||i.height||0;its.push({s:i.str,x:e,y:f,w:i.width,h,t3:mode==='page'&&t3(i.fontName),fk:i.fontName,b:bc[i.fontName]??=boldOf(i.fontName),fn:fn[i.fontName]??=nameOf(i.fontName)})}
  // الخط اللي مانزلش (النت فاصل مثلا) بيرجع Arial
  for(const n of new Set(its.map(i=>i.fn)))if(OPEN.includes(n))await Promise.all([fontFile(n,false),fontFile(n,true)]).catch(()=>{for(const i of its)if(i.fn===n)i.fn='Arial'});
  // بعض الملفات بتسمّي التقيل والعادي بنفس الاسم: عرض الحروف في الخط نفسه بيقول أنهي فيهم
  if(!pg.bare){const by={};for(const i of its)if(OPEN.includes(i.fn)&&i.s.trim()&&i.w>0)(by[i.fk]||=[]).push(i);mc||=document.createElement('canvas').getContext('2d');
    for(const v of Object.values(by)){if(v.every(i=>i.b))continue;const g=[];for(const i of [...v].sort((p,q)=>Math.abs(p.y-q.y)>.5?q.y-p.y:p.x-q.x)){const p=g.at(-1)?.at(-1);if(p&&Math.abs(p.y-i.y)<=.5&&i.x-p.x-p.w<i.h*.12&&i.x-p.x-p.w>-i.h*.3)g.at(-1).push(i);else g.push([i])}
      const ws=g.map(w=>{const s=w.map(i=>i.s);return{t:logical(s,rtlOf(s.join('').normalize('NFKC'))).normalize('NFKC'),v:(w.at(-1).x+w.at(-1).w-w[0].x)/w[0].h*100}}).filter(q=>q.t.length>1&&q.v>0);if(!ws.length)continue;const [r,b]=[400,700].map(w=>{mc.font=`${w} 100px "${v[0].fn}"`;let e=0,s=0;for(const q of ws){e+=Math.abs(mc.measureText(q.t).width-q.v);s+=q.v}return e/s});if(self.PICDBG)console.log('ref w',v[0].fk,v[0].fn,v.length,r.toFixed(3),b.toFixed(3));if(b<.03&&b<r*.5)v.forEach(i=>i.b=i.wb=true)}}
  // مسافة مالهاش عرض بين حرفين لازقين (لام ألف في بعض الخطوط) مش مسافة: كانت بتقسم «كلام» نصين
  its=its.filter(i=>i.s.trim()||i.w>i.h*.02||!(its.some(q=>q!==i&&q.s.trim()&&Math.abs(q.y-i.y)<1&&Math.abs(q.x+q.w-i.x)<q.h*.03)&&its.some(q=>q!==i&&q.s.trim()&&q.w>0&&Math.abs(q.y-i.y)<1&&Math.abs(q.x-i.x)<q.h*.03)));
  const chars=its.map(i=>i.s).join(''),bad=(chars.match(/[\ufffd\ue000-\uf8ff\u0000-\u0008]/g)||[]).length,letters=(chars.match(/[\p{L}\p{N}]/gu)||[]).length;
  if(letters<12||bad>chars.length*.03)return null;
  // التشكيل بيتلزق في حرفه
  const marks=its.filter(i=>MARK.test(i.s.trim())&&i.s.trim());its=its.filter(i=>!marks.includes(i));
  for(const m of marks){const cx=m.x+m.w/2,o=its.filter(i=>i.s.trim()&&Math.abs(i.y-m.y)<Math.max(i.h,m.h)*.6).sort((p,q)=>Math.abs(p.x+p.w/2-cx)-Math.abs(q.x+q.w/2-cx))[0];if(o)o.s+=m.s.trim()}
  // علامة ترقيم الملف حطّها جوه جزء تاني: بنرجّعها في مكانها بين الكلمات
  for(const m of its.filter(i=>/^[^\p{L}\p{N}\s]{1,2}$/u.test(i.s.trim()))){const c=its.find(o=>o!==m&&o.s.length>3&&Math.abs(o.y-m.y)<Math.max(o.h,4)*.4&&m.x>o.x+1&&m.x+m.w<o.x+o.w-1);if(!c)continue;
    const f=(m.x+m.w/2-c.x)/c.w,at=spot(c.s,f),sp=[...c.s.matchAll(/ /g)].map(q=>q.index).filter(q=>Math.abs(q-at)<=1).sort((p,q)=>Math.abs(p-at)-Math.abs(q-at)),k=sp.length?sp[0]+(at>sp[0]?1:0):at;if(k<=0||k>=c.s.length)continue;
    c.s=c.s.slice(0,k)+m.s.trim()+c.s.slice(k);its.splice(its.indexOf(m),1)}
  if(mode==='sheet')return sheetOf(its,await rulings(pg,vp).catch(()=>[]),W,H);
  // نفس شكل الورقة: كل جدول بمقاساته لوحده، والكلام اللي برّاه بمكانه وخطه
  let exact=null;if(mode==='page'){const gr=await rulings(pg,vp).catch(()=>[]),z=bandsOf(its,gr),all=its;exact={z,all};if(z)its=z.outside}
  // الجداول المرسومة بخطوط: كل كلمة في خانتها
  const tabs=[];if(!exact)try{for(const g of await rulings(pg,vp)){const inside=its.filter(i=>{const x=i.x+i.w/2,y=i.y-i.h*.3;return x>g.x0&&x<g.x1&&y>g.y0&&y<g.y1});if(!inside.length)continue;const t=gridTable(g,inside,true);if(t.rows.length&&t.rows[0].length>=2){tabs.push(t);its=its.filter(i=>!inside.includes(i))}}}catch(e){console.warn(e)}
  // تجميع السطور
  const L=[];for(const i of [...its].sort((p,q)=>p.y-q.y)){const h=i.h||0;let l=L.find(l=>Math.abs(l.y-i.y)<Math.max(h,l.h,4)*(exact?.25:.45));if(!l){if(!i.s.trim())continue;L.push(l={y:i.y,h,it:[]})}l.it.push(i);if(i.s.trim()&&h>l.h)l.h=h}
  L.sort((p,q)=>p.y-q.y);
  const lines=[];for(const l of L){const it=l.it.sort((p,q)=>p.x-q.x),h=l.h||10;let seg=[],segs=[];const push=()=>{if(seg.some(i=>i.s.trim()))segs.push(seg);seg=[]};
    for(const [k,i] of it.entries()){const p=it[k-1];if(p){const gap=i.x-(p.x+p.w);if(gap>h*.85&&i.s.trim()&&seg.some(q=>q.s.trim()))push();else if(gap>h*.18&&p.s.trim()&&i.s.trim()&&!/\s$/.test(p.s)&&!/^\s/.test(i.s))seg.push({s:' ',x:p.x+p.w,w:gap,h:0})}seg.push(i)}push();
    const cells=segs.map(s=>{const raw=s.map(i=>i.s).join(''),rtl=rtlOf(raw.normalize('NFKC'));let t=punct(fixText(logical(s.map(i=>i.s),rtl)));if(rtl)t=t.replace(/[()[\]{}<>«»]/g,c=>MIRROR[c]||c);return{t,rtl,weak:!(raw.normalize('NFKC').match(ARg)||raw.match(LAT)),x0:Math.min(...(exact?s.filter(i=>i.s.trim()):s).map(i=>i.x)),x1:Math.max(...(exact?s.filter(i=>i.s.trim()):s).map(i=>i.x+i.w)),b:s.filter(i=>i.s.trim()).every(i=>i.b),f:(()=>{const n={};for(const i of s)if(i.s.trim())n[i.fn]=(n[i.fn]||0)+i.s.trim().length;return Object.keys(n).sort((a,b)=>n[b]-n[a])[0]})(),q:exact&&s.filter(i=>i.s.trim())}}).filter(c=>c.t);
    // رقم الصفحة اللي فوق أو تحت بيتشال، لأن الملف الجديد بيكتب أرقام صفحاته
    const all=cells.map(c=>c.t).join(' ');if(cells.length&&(l.y>H*.9||l.y<H*.07)&&/^[\s\-–—|]*((صفحة|page)\s*)?[\d\u0660-\u0669]{1,4}(\s*(من|of|\/)\s*[\d\u0660-\u0669]{1,4})?[\s\-–—|]*$/i.test(all)){if(!exact)continue}
    if(cells.length)lines.push({y:l.y,h,cells})}
  if(exact)return paperOf(pg,W,H,exact,lines);
  const out=group(lines,W);if(!tabs.length)return out;
  // الجداول بترجع مكانها بين الفقرات حسب ارتفاعها في الصفحة
  for(const t of tabs.sort((a,b)=>a.y-b.y)){const k=out.findIndex(b=>(b.y??-1)>t.y);if(k<0)out.push(t);else out.splice(k,0,t)}return out}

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
    if(l.cells.length>=2){let j=i;const near=(a,b)=>b.y-a.y<Math.max(a.h,b.h)*3.2;
      // سطر بخانة واحدة جوه الجدول = كلام الخانة اللي فوقه كمّل على سطر تاني
      const wrap=(a,b)=>b.cells.length===1&&b.y-a.y<Math.max(a.h,b.h)*1.6;
      while(j+1<lines.length){const n=lines[j+1];if(n.cells.length>=2&&near(lines[j],n)){j++;continue}if(wrap(lines[j],n)&&j+2<lines.length&&lines[j+2].cells.length>=2&&near(n,lines[j+2])){j++;continue}break}
      if(j>i){const all=lines.slice(i,j+1),run=all.filter((r,k)=>!(k&&wrap(all[k-1],r))),iv=[];for(const r of run)for(const c of r.cells){const o=iv.filter(v=>c.x0<v[1]-2&&c.x1>v[0]+2);if(o.length){const m=[Math.min(c.x0,...o.map(v=>v[0])),Math.max(c.x1,...o.map(v=>v[1]))];for(const v of o)iv.splice(iv.indexOf(v),1);iv.push(m)}else iv.push([c.x0,c.x1])}
        const rtl=run.flatMap(r=>r.cells).filter(c=>c.rtl).length*2>=run.flatMap(r=>r.cells).length;iv.sort((a,b)=>rtl?b[0]-a[0]:a[0]-b[0]);
        const fit=run.filter(r=>r.cells.length>=iv.length-1&&r.cells.every(c=>iv.filter(v=>c.x0<v[1]-1&&c.x1>v[0]+1).length===1)).length;
        if(iv.length>=2&&iv.length<=14&&fit>=run.length*.7){const col=(r,v)=>r.cells.filter(c=>c.x0<v[1]-1&&c.x1>v[0]+1).map(c=>c.t).join(' '),rows=[];
          all.forEach((r,k)=>{if(k&&wrap(all[k-1],r)&&rows.length){const v=iv.findIndex(v=>col(r,v));if(v>=0)rows.at(-1)[v]=(rows.at(-1)[v]+' '+col(r,iv[v])).trim();return}rows.push(iv.map(v=>col(r,v)))});
          out.push({t:'table',rtl,rows,head:run[0].cells.every(c=>c.b)||run.length>=3,y:l.y,...(o.src&&{L:all,iv})});i=j+1;continue}}}
    const txt=l.cells.map(c=>c.t).join('    '),rtl=l.cells.every(c=>c.weak)&&out.length?!!out.at(-1).rtl:rtlOf(txt),bold=l.cells.every(c=>c.b),r=l.h/body;
    const mid=(l.cells[0].x0+l.cells.at(-1).x1)/2,wide=l.cells.at(-1).x1-l.cells[0].x0,center=Math.abs(mid-(left+right)/2)<cw*.06&&wide<cw*.8;
    if(r>=1.25&&txt.length<140){out.push({t:r>=1.6?'h1':'h2',text:txt,rtl,align:center?'center':rtl?'right':'left',y:l.y,...(o.src&&{L:[l]})});i++;continue}
    let b={t:BUL.test(txt)?'li':'p',text:txt,rtl,bold,align:center?'center':rtl?'right':'left',lines:1,y:l.y,...(o.src&&{L:[l]})};
    // الفقرة بتكمّل لحد سطر قصير أو مسافة كبيرة
    // السطر «مليان» لو عرضه قريب من أعرض سطر بنفس الاتجاه (السطر القصير بيقفل الفقرة)
    const full=q=>{const w=q.cells.at(-1).x1-q.cells[0].x0,ws=lines.filter(z=>z.cells.length===1&&z.cells[0].rtl===rtl).map(z=>z.cells[0].x1-z.cells[0].x0).sort((a,b)=>a-b),m=ws[Math.floor(ws.length*.9)]||cw;return w>=Math.min(m,cw)*.8||(rtl?q.cells[0].x0-left<cw*.12:right-q.cells.at(-1).x1<cw*.12)};
    let p=l;while(i+1<lines.length){const n=lines[i+1];if(n.cells.length!==1)break;const nt=n.cells[0].t,nr=n.h/body;
      if(!full(p)||center||BUL.test(nt)||(!n.cells[0].weak&&rtlOf(nt)!==rtl)||(Math.abs(n.h-p.h)>p.h*(o.tol||.2)&&!(n.cells[0].weak&&n.h<p.h))||n.y-p.y>Math.max(n.h,p.h)*1.9||nr>=1.25||n.cells[0].b!==bold)break;
      b.text+=(/[\u0600-\u06ffA-Za-z0-9]-$/.test(b.text)&&!rtl?'':' ')+nt;b.lines++;b.L?.push(n);p=n;i++}
    if(b.t==='p'&&bold&&b.lines===1&&b.text.length<90&&!/[.:،]$/.test(b.text))b.t='h3';
    if(b.t==='p'&&b.lines>1&&!center)b.align='justify';
    out.push(b);i++}
  return fixParens(out)}


// ---- ورقة متصوّرة (سكانر): كلام المحرك + خطوط الجداول من الصورة → شيت بنفس الشكل ----
// كلمات الحسابات اللي المحرك بيغلط في نقطها (ب/ي، ط/ظ، د/ذ، ح/ج): بتتصلح لو نفس رسم الكلمة من غير نقط
const SK=w=>w.replace(/[أإآ]/g,'ا').replace(/[يئنتثى](?=.)/g,'ب').replace(/ى$/,'ي').replace(/ظ/g,'ط').replace(/ذ/g,'د').replace(/[جخ]/g,'ح').replace(/ض/g,'ص').replace(/ة$/,'ه').replace(/ز/g,'ر').replace(/ش/g,'س').replace(/غ/g,'ع');
const LEX=new Map('يورو دولار جنيه مصري بيان ملاحظات تحويل تحويلات وتحويلات والتحويلات التحويلات تحريرا تحريرها تمويل التمويل اجمالي الاجمالي المطلوب الرصيد شيك شيكات الشيك الشيكات المرتبات مرتبات فاتورة حساب العلاج مصروفات متبقي التامينات الاجتماعية الدكتور التسليم المالية العهدة استعاضة المنصرف والتجارية الهندسية المشروعات المبلغ القومي التليفون الاسم الفعلي المقترح'.split(' ').map(w=>[SK(w),w])),HZ=w=>w.replace(/[أإآ]/g,'ا').replace(/ة$/,'ه').replace(/ى$/,'ي'),LX=new Set([...LEX.values()].map(HZ));
const lex=s=>s.replace(/[\u0621-\u064a]{4,}/g,w=>LX.has(HZ(w))?w:LEX.get(SK(w))||w);
async function scanSheet(o){const {L,WH:[W,H],img}=o,k=(o.pw||595.3)/W;if(!L.length)return null;
  const im=await new Promise(r=>{const i=new Image;i.onload=()=>r(i);i.onerror=()=>r(null);i.src=img});if(!im)return null;
  const cv=document.createElement('canvas');cv.width=W;cv.height=H;const cx=cv.getContext('2d',{willReadFrequently:true});cx.fillStyle='#fff';cx.fillRect(0,0,W,H);cx.drawImage(im,0,0,W,H);
  const gray=c=>{const D=c.getImageData(0,0,W,H).data,g=new Uint8Array(W*H);for(let i=0;i<W*H;i++)g[i]=D[i*4]*.3+D[i*4+1]*.59+D[i*4+2]*.11;return g};
  const G=gray(cx),dk=new Uint8Array(W*H);
  // الخط = أغمق من الورقة حواليه (خطوط السكانر رمادي فاتح، ولون الورقة نفسه بيتغير من حتة لحتة)
  {const B=32,bw=Math.ceil(W/B),bh=Math.ceil(H/B),bg=new Uint8Array(bw*bh);for(let j=0;j<bh;j++)for(let i=0;i<bw;i++){const h=new Uint16Array(256);let n=0;for(let y=j*B;y<Math.min(H,j*B+B);y+=2)for(let x=i*B;x<Math.min(W,i*B+B);x+=2){h[G[y*W+x]]++;n++}let a=0,v=255;while(v>0&&(a+=h[v])<n*.35)v--;bg[j*bw+i]=v}
    for(let y=0;y<H;y++)for(let x=0;x<W;x++)dk[y*W+x]=G[y*W+x]<bg[(y/B|0)*bw+(x/B|0)]-18?1:0}
  const hs0=L.map(l=>l.b.y1-l.b.y0).sort((a,b)=>a-b),hm=hs0[hs0.length>>1]||20;
  // قطع مستقيمة طويلة: at(i,j) = فيه حبر عند الخط i والمكان j (مع سماحية بكسل)
  const strokes=(N,M,at,min)=>{const runs=[];for(let i=1;i<N-1;i++){let s=-1,last=-1,n=0;for(let j=0;j<=M;j++){if(j<M&&at(i,j)){if(s<0){s=j;n=0}n++;last=j}else if(s>=0&&(j-last>4||j===M)){if(last-s+1>=min&&n>=(last-s+1)*.8)runs.push({i,a:s,b:last+1,p:runs.length});s=-1}}}
    const f=x=>{while(runs[x].p!==x)x=runs[x].p=runs[runs[x].p].p;return x};let st=0;for(let q=0;q<runs.length;q++){while(runs[q].i-runs[st].i>2)st++;for(let z=st;z<q;z++)if(runs[z].i<runs[q].i&&runs[z].a<runs[q].b+4&&runs[z].b>runs[q].a-4)runs[f(q)].p=f(z)}
    const g=new Map;runs.forEach((r,x)=>{const y=f(x);g.has(y)?g.get(y).push(r):g.set(y,[r])});
    return[...g.values()].map(R=>{let w=0,mi=0,mj=0;for(const r of R){const l=r.b-r.a;w+=l;mi+=r.i*l;mj+=(r.a+r.b)/2*l}mi/=w;mj/=w;let u=0,v=0;for(const r of R){const l=r.b-r.a,d=(r.a+r.b)/2-mj;u+=l*d*(r.i-mi);v+=l*d*d}
      const a=Math.min(...R.map(r=>r.a)),b=Math.max(...R.map(r=>r.b)),is=R.map(r=>r.i),m=v>b-a?u/v:0;return{a,b,i:mi,j:mj,m:Math.abs(m)<.06?m:0,th:Math.max(...is)-Math.min(...is)}}).filter(s=>s.th<Math.max(10,(s.b-s.a)*.05))};
  // خط باهت جدًا: بيتجمّع السواد على 25 بكسل من طوله، والخط بيبقى أغمق من الناحيتين مع بعض. الحرف والضل لأ
  const RV=new Uint8Array(W*H),RH=new Uint8Array(W*H);{const S=new Float32Array(W*H),R=12,T=3.2;
    for(let x=0;x<W;x++){let s=0;for(let y=0;y<H;y++){s+=G[y*W+x];if(y>=2*R+1)s-=G[(y-2*R-1)*W+x];if(y>=2*R)S[(y-R)*W+x]=s/(2*R+1)}}
    for(let y=R;y<H-R;y++)for(let x=7,o=y*W+7;x<W-7;x++,o++){const c=S[o];if(S[o-5]-c>T&&S[o+5]-c>T&&S[o-6]-c>T&&S[o+6]-c>T)RV[o]=1}
    for(let y=0;y<H;y++){let s=0;for(let x=0;x<W;x++){s+=G[y*W+x];if(x>=2*R+1)s-=G[y*W+x-2*R-1];if(x>=2*R)S[y*W+x-R]=s/(2*R+1)}}
    for(let y=7;y<H-7;y++)for(let x=R,o=y*W+R;x<W-R;x++,o++){const c=S[o];if(S[o-5*W]-c>T&&S[o+5*W]-c>T&&S[o-6*W]-c>T&&S[o+6*W]-c>T)RH[o]=1}
    // أرقام تحت بعض (01، 01…) شكلها خط: اللي جوه الكلام مايتحسبش خط باهت
    for(const l of L)for(const w of l.w||[]){const m=-2,x0=Math.max(0,Math.ceil(w.x0+m)),x1=Math.min(W,w.x1-m);for(let y=Math.max(0,Math.floor(l.b.y0-R));y<Math.min(H,l.b.y1+R);y++)for(let x=x0;x<x1;x++)RV[y*W+x]=0}}
  const V0=strokes(W,H,(x,y)=>dk[y*W+x]|dk[y*W+x-1]|dk[y*W+x+1]|RV[y*W+x],hm*1.5),H0=strokes(H,W,(y,x)=>dk[y*W+x]|dk[(y-1)*W+x]|dk[(y+1)*W+x]|RH[y*W+x],hm*2.6);
  // مكان الخط وميله بالظبط من درجة السواد حواليه، والخط الحقيقي جنبيه فاضي (عكس حروف الكلام)
  const tune=(S,g,d)=>S.filter(s=>{let n=0,sj=0,si=0,jj=0,ij=0,near=[0,0];const st=Math.max(1,(s.b-s.a)>>8);let N=0;for(let j=s.a;j<s.b;j+=st){const c=Math.round(s.i+s.m*(j-s.j));let w=0,m=0,lo=255,hi=0;const P=[];for(let q=-3;q<=3;q++){let v=0;for(let z=-6;z<=6;z+=3)v+=g(c+q,Math.max(s.a,Math.min(s.b-1,j+z)));v/=5;P.push(v);lo=Math.min(lo,v);hi=Math.max(hi,v)}for(let q=-3;q<=3;q++){const v=Math.max(0,(hi+lo)/2-P[q+3]);w+=v;m+=v*(c+q)}
      N++;for(const z of[0,1]){let on=0;for(let q=5;q<=8;q++)on|=d(c+(z?q:-q),j);near[z]+=on}if(w&&hi-lo>5){const i=m/w;n++;sj+=j;si+=i;jj+=j*j;ij+=i*j}}
    if(n<4)return false;const v=jj-sj*sj/n;s.m=v?(ij-si*sj/n)/v:0;s.i=si/n;s.j=sj/n;return Math.max(...near)<N*.42});
  const pix=(x,y)=>x<0||y<0||x>=W||y>=H?255:G[y*W+x],on=(x,y)=>x<0||y<0||x>=W||y>=H?0:dk[y*W+x];
  V0.splice(0,V0.length,...tune(V0,pix,on));H0.splice(0,H0.length,...tune(H0,(y,x)=>pix(x,y),(y,x)=>on(x,y)));
  // الخطوط الباهتة اللي اتأكدت بتتحسب خطوط في باقي الشغل (دمج الخانات مثلًا)
  for(const [S,M,v] of[[V0,RV,1],[H0,RH,0]])for(const s of S)for(let j=Math.max(0,s.a);j<s.b;j++){const c=Math.round(s.i+s.m*(j-s.j));for(let q=-2;q<=2;q++){const o=v?j*W+c+q:(c+q)*W+j;if(M[o])dk[o]=1}}
  const slope=(S,min)=>{const z=S.filter(s=>s.b-s.a>=min).sort((a,b)=>a.m-b.m),t=z.reduce((s,q)=>s+q.b-q.a,0);let a=0;for(const q of z)if((a+=q.b-q.a)>=t/2)return q.m;return 0};
  const sv=slope(V0,hm*4),sh=slope(H0,hm*8),FX=(x,y)=>x-sv*y,FY=(x,y)=>y-sh*x;
  // بعد عدل الميل: كل خط رأسي له X واحدة وكل خط أفقي له Y واحدة
  const join=(S,tol,gap)=>{S.sort((a,b)=>a.p-b.p||a.a-b.a);let on=true;while(on){on=false;for(let i=0;i<S.length;i++)for(let j=S.length-1;j>i;j--){const a=S[i],b=S[j];if(Math.abs(a.p-b.p)<tol&&b.a<a.b+gap&&b.b>a.a-gap){const la=a.b-a.a,lb=b.b-b.a;a.p=(a.p*la+b.p*lb)/(la+lb);a.a=Math.min(a.a,b.a);a.b=Math.max(a.b,b.b);S.splice(j,1);on=true}}}return S};
  const t0=Math.max(4,hm*.22),VL=join(V0.map(s=>({p:FX(s.i,s.j),a:FY(s.i,s.a),b:FY(s.i,s.b)})),t0,hm*1.2),HL=join(H0.map(s=>({p:FY(s.j,s.i),a:FX(s.a,s.i),b:FX(s.b,s.i)})),t0,hm*2);
  // خط الجدول الرأسي بيقابل خطوط أفقية؛ ضل الورقة وحروف الكلام لأ
  const hits=v=>HL.filter(h=>h.p>v.a-hm*.6&&h.p<v.b+hm*.6&&v.p>h.a-hm*.6&&v.p<h.b+hm*.6).length;
  const VG=VL.filter(v=>hits(v)>=2).sort((a,b)=>a.a-b.a);
  // جدول = خطوط رأسية متراكبة في الارتفاع
  const groups=[];for(const v of [...VG].sort((a,b)=>(b.b-b.a)-(a.b-a.a))){const g=groups.find(g=>Math.min(g.b,v.b)-Math.max(g.a,v.a)>(v.b-v.a)*.5);if(g){g.v.push(v);if(v.b-v.a>hm*3){g.a=Math.min(g.a,v.a);g.b=Math.max(g.b,v.b)}}else groups.push({a:v.a,b:v.b,v:[v]})}
  // جدول اتقطع نصين عشان خطوطه باهتة: نفس أماكن الأعمدة، والمسافة أقل من صف، ومفيش بينهم حدّين (آخر جدول وأول جدول)
  for(let again=true;again;){again=false;groups.sort((a,b)=>a.a-b.a);for(let i=0;i<groups.length&&!again;i++)for(let j=i+1;j<groups.length;j++){const a=groups[i],b=groups[j],gap=b.a-a.b;if(gap>hm*2.6)continue;
    const near=(x,g)=>g.v.some(v=>Math.abs(v.p-x)<t0*1.6),ps=g=>g.v.map(v=>v.p).sort((p,q)=>p-q).filter((p,i,z)=>!i||p-z[i-1]>t0*1.6),pa=ps(a),pb=ps(b),same=pa.filter(x=>near(x,b)).length;if(same<2||same<Math.min(pa.length,pb.length)*.6)continue;
    if(gap>hm*.5){const hl=HL.filter(h=>h.p>a.b-hm*.5&&h.p<b.a+hm*.5&&h.b-h.a>hm*4).map(h=>h.p).sort((p,q)=>p-q);if(hl.length&&hl.at(-1)-hl[0]>hm*.5)continue}
    a.v.push(...b.v);a.a=Math.min(a.a,b.a);a.b=Math.max(a.b,b.b);groups.splice(j,1);again=true;break}}
  // الكلام بمكانه بعد عدل الميل. ارتفاع الكلمة = نص سطرها
  const clean=s=>s.replace(/[\ue000\ue001\u2047]/g,'').replace(/\s+/g,' ').trim();let ord=0;
  const words=L.flatMap(l=>{const my=(l.b.y0+l.b.y1)/2,mx=(l.b.x0+l.b.x1)/2,y=FY(mx,my),h=l.b.y1-l.b.y0;const tex=/[$\\{}^]/.test((l.w||[]).map(w=>w.t).join(''));return(l.w||[]).filter(w=>(clean(w.t)||/\u2047/.test(w.t))&&!(tex&&/\ue000|[$\\{}^]/.test(w.t))).map(w=>({t:clean(w.t),bad:/\u2047/.test(w.t),un:/\ue000/.test(w.t),x0:FX(w.x0,my),x1:FX(w.x1,my),y,h,o:ord++,l}))});
  const md=a=>{const s=[...a].sort((p,q)=>p-q);return s[s.length>>1]};
  // برواز الجدول ساعات بيتقري «ـ.٠ـ ١»: علامات من غير كلام وواقعة على خط أفقي = خط مش كتابة
  {const JK=/^[ـ._٠١|\\\-–—'"،,]+$/,ln=new Map;for(const w of words)ln.set(w.l,(ln.get(w.l)??true)&&JK.test(w.t));
    for(let i=words.length-1;i>=0;i--){const w=words[i],near=ln.get(w.l)&&/[ـ_–—]/.test((w.l.w||[]).map(q=>q.t).join(''))?hm*.8:hm*.4;if(JK.test(w.t)&&HL.some(h=>Math.abs(h.p-w.y)<near&&h.a<w.x1&&h.b>w.x0))words.splice(i,1)}}
  // سطرين من المحرك فوق بعض على نفس الكلام: يفضل الأوثق
  for(let i=0;i<words.length;i++)for(let j=words.length-1;j>i;j--){const a=words[i],b=words[j];if(a.l===b.l||Math.abs(a.y-b.y)>Math.min(a.h,b.h)*.45)continue;const o=Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0);if(o<Math.min(a.x1-a.x0,b.x1-b.x0)*.6)continue;// كلمة لازق فيها كلمة تانية مقروءة لوحدها: يفضل الباقي منها بس
    const [L,S]=a.t.length>b.t.length?[a,b]:[b,a];if(S.t.length>3&&L.t.length>S.t.length&&(L.t.endsWith(S.t)||L.t.startsWith(S.t))&&L.x1-L.x0>(S.x1-S.x0)*1.25){L.t=L.t.endsWith(S.t)?L.t.slice(0,-S.t.length):L.t.slice(S.t.length);if((L.x0+L.x1)/2>(S.x0+S.x1)/2)L.x0=S.x1+1;else L.x1=S.x0-1;continue}
    const s=w=>(w.l.c||0)-(w.un?20:0)-(w.bad?40:0);if(s(b)>s(a))words[i]=b;words.splice(j,1);j=Math.min(j,words.length)}
  // مسافة جوه الكلمة ولا بين كلمتين؟ بعد حرف بيتوصل لازم تبقى بين كلمتين، فدي المقياس
  const NC=/[اأإآدذرزوؤةىء]$/,AR=/^[\u0621-\u064a]/,hole=(a,b)=>{const m=(a.x0+b.x1)/2,h=Math.min(a.h,hm*1.6),A=Math.floor(m-h*.7),Z=Math.ceil(m+h*.7);let best=0,run=0;for(let X=A;X<=Z;X++){let k=0;for(let Y=Math.round(a.y-h*.45);Y<=a.y+h*.45;Y++){const x=Math.round(X+sv*Y);if(pix(x,Math.round(Y+sh*x))<150){k=1;break}}if(k)run=0;else best=Math.max(best,++run)}return best/h};
  {const by=new Map;for(const w of words)by.has(w.l)?by.get(w.l).push(w):by.set(w.l,[w]);const P=[];for(const ws of by.values()){ws.sort((a,b)=>a.o-b.o);for(let i=0;i+1<ws.length;i++){const a=ws[i],b=ws[i+1];if(/[\u0621-\u064a]$/.test(a.t)&&AR.test(b.t)&&b.x1<=a.x0+a.h)P.push({a,b,g:hole(a,b),nc:NC.test(a.t)})}}
    const ref=P.filter(p=>!p.nc).map(p=>p.g),T=ref.length>=4?md(ref)*.5:0;
    for(const p of P.reverse()){const lone=p.b.t.length===1&&/[يىفهةنتك]/.test(p.b.t);if(p.nc&&(lone||T&&p.g<T*(p.a.t.length>2&&p.b.t.length>2?.6:1)&&p.a.t!=='و')){p.a.t+=p.b.t;p.a.x0=Math.min(p.a.x0,p.b.x0);p.a.un||=p.b.un;p.a.bad||=p.b.bad;words.splice(words.indexOf(p.b),1)}}}
  const once=s=>{const ls=s.split('\n'),c=x=>x.replace(/\s/g,'');if(/\p{L}/u.test(s)){if(ls.length===2&&c(ls[0])===c(ls[1]))return ls[0].length<=ls[1].length?ls[0]:ls[1];for(let i=0;i<s.length;i++)if(/\s/.test(s[i])){const a=s.slice(0,i).trim(),b=s.slice(i).trim();if(a&&c(a)===c(b))return a.length<=b.length?a:b}}return s};
  const txt=ws=>lex(punct(fixText([...ws].sort((a,b)=>a.o-b.o).map(w=>w.t).filter(Boolean).join(' '))).replace(/([\u0621-\u064a٠-٩])\s*\.$/,'$1')),unsure=ws=>ws.some(w=>w.bad||w.un&&/[0-9٠-٩]/.test(w.t));
  // سطور الكلام: كلمات على نفس الارتفاع
  const linesOf=ws=>{const o=[];for(const w of [...ws].sort((a,b)=>a.y-b.y)){const l=o.find(l=>Math.abs(l.y-w.y)<Math.min(Math.max(l.h,w.h),hm*1.2)*.5);if(l){l.w.push(w);l.y=l.w.reduce((s,q)=>s+q.y,0)/l.w.length;l.h=Math.max(l.h,w.h)}else o.push({y:w.y,h:w.h,w:[w]})}return o.sort((a,b)=>a.y-b.y)};
  // سمك الحبر بالنسبة لحجم الكلمة: بيفرّق الخط التخين من العادي
  const ink=w=>{const y0=Math.max(1,w.l.b.y0|0),y1=Math.min(H-1,w.l.b.y1|0),x0=Math.max(1,(w.x0+sv*w.y)|0),x1=Math.min(W-1,(w.x1+sv*w.y)|0);let d=255;for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(G[y*W+x]<d)d=G[y*W+x];const t=(d+245)/2;let a=0,e=0;for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(G[y*W+x]<t){a++;if(G[y*W+x-1]>=t||G[y*W+x+1]>=t||G[(y-1)*W+x]>=t||G[(y+1)*W+x]>=t)e++}return e?a/e:1};
  for(const w of words)w.ink=ink(w)/Math.pow(Math.min(w.h,hm*1.6),.7);const cls=w=>/[\u0621-\u064a]/.test(w.t)?0:1,base=[0,1].map(c=>md(words.filter(w=>cls(w)===c&&w.t.length>1).map(w=>w.ink))||1);
  const bold=ws=>{const z=ws.filter(w=>w.t.length>1);return z.length>0&&z.reduce((s,w)=>s+w.ink/base[cls(w)]*(w.x1-w.x0),0)/z.reduce((s,w)=>s+w.x1-w.x0,0)>1.16};
  // مقاس الخط زي الورقة: من ارتفاع الأرقام المطبوعة نفسها، مش من البرواز اللي المحرك بيرسمه حوالين السطر
  let cal=1;{const z=[];for(const w of words){if(!/^[\d,.\/-]{4,}$/.test(w.t))continue;const x0=Math.round(w.x0),x1=Math.round(w.x1),r=[];let d=255;for(let Y=Math.round(w.y-w.h*.75);Y<=w.y+w.h*.75;Y++){const q=[];for(let X=x0;X<=x1;X++){const x=Math.round(X+sv*Y),v=pix(x,Math.round(Y+sh*x));q.push(v);d=Math.min(d,v)}r.push(q)}
      if(d>150)continue;const n=r.map(q=>q.filter(v=>v<(d+245)/2).length),m=n.length>>1,top=Math.max(...n.slice(Math.floor(n.length*.25),Math.ceil(n.length*.75)))*.3;let a=m,b=m;while(a>0&&n[a-1]>=top)a--;while(b<n.length-1&&n[b+1]>=top)b++;if(a>0&&b<n.length-1&&b-a>5)z.push((b-a+1)*k/.716/(w.h*k*1.1))}if(z.length>=4)cal=Math.max(.65,Math.min(1.35,md(z)))}
  const look=(ws,x0,x1,h)=>({b:bold(ws),sz:Math.max(6,Math.min(28,Math.round(h*k*1.1*cal*2)/2)),f:'Arial',al:alignIn(Math.min(...ws.map(w=>w.x0)),Math.max(...ws.map(w=>w.x1)),x0,x1)});
  // شرطة «-» لوحدها في نص الخانة: المحرك مابيقراهاش، فبتتعرف من الصورة
  const dash=(X0,Y0,X1,Y1)=>{let a=1e9,b=-1,c=1e9,d=-1,n=0;for(let Y=Math.ceil(Y0+hm*.3);Y<Y1-hm*.3;Y++)for(let X=Math.ceil(X0+hm*.4);X<X1-hm*.4;X++){const x=Math.round(X+sv*Y),y=Math.round(Y+sh*X);if(pix(x,y)<170){n++;a=Math.min(a,X);b=Math.max(b,X);c=Math.min(c,Y);d=Math.max(d,Y)}}
    const w=b-a+1,h=d-c+1;return n>=5&&h<=hm*.25&&w>=h*1.4&&w>hm*.15&&w<hm*.9&&n>=w*h*.55&&Math.abs((a+b)/2-(X0+X1)/2)<(X1-X0)*.2};
  const bands=[],used=new Set;
  // خط رأسي باهت لدرجة العين بالعافية تشوفه: بيتجمّع السواد على طول الجدول كله، والخط الحقيقي أغمق من ناحيتيه في كل ارتفاع
  const faint=(ya,yb)=>{const n=Math.max(1,Math.floor((yb-ya)/8)),B=[];for(let q=0;q<n;q++){const r=new Float32Array(W);for(let x=0;x<W;x++){let s=0;for(let z=0;z<8;z++){const Y=ya+q*8+z,X=Math.round(x+sv*Y),y=Math.round(Y+sh*X);s+=pix(X,y)}r[x]=s/8}B.push(r)}
    const at=(x,d,ok)=>{let c=0,N=0;for(let q=0;q<n;q++){if(ok&&!ok(ya+q*8+4))continue;N++;const r=B[q],X=x+Math.round(d*(n>1?q/(n-1)-.5:0));if(X<9||X>W-10)return 0;const m=(r[X-1]+r[X]+r[X+1])/3,l=(r[X-7]+r[X-6]+r[X-5])/3,e=(r[X+7]+r[X+6]+r[X+5])/3;if(l-m>.9&&e-m>.9)c++}return ok&&N<Math.max(3,n*.2)?0:c/(N||1)};
    return(x,ok)=>{let b=0;for(const d of[0,-2,2,-4,4])b=Math.max(b,at(Math.round(x),d,ok));return b}};
  const near1=(f,x,ok)=>{let b=0;for(let z=-3;z<=3;z++)b=Math.max(b,f(x+z,ok));return b};
  for(const g of groups){const f=g.f=faint(g.a+hm*.2,g.b-hm*.2),up=faint(Math.max(0,g.a-hm*3),Math.max(9,g.a-hm*.7)),dn=faint(Math.min(H-10,g.b+hm*.7),Math.min(H-1,g.b+hm*3)),c=[];
    for(let x=9;x<W-10;x++){const s=f(x);if(s>=.62)c.push({x,s})}
    const pk=[];for(const q of c){const l=pk.at(-1);if(l&&q.x-l.e<=4){l.e=q.x;l.z.push(q)}else pk.push({e:q.x,z:[q]})}
    g.fx=pk.map(q=>{const m=Math.max(...q.z.map(v=>v.s)),k=q.z.filter(v=>v.s>=m-.02);return k[k.length>>1].x}).filter(x=>!(near1(up,x)>.6||near1(dn,x)>.6)||g.v.some(v=>Math.abs(v.p-x)<t0*1.6));
    // مفيش خط عمود بيعدّي في وسط الكلام: حروف فوق بعض مش خط
    const inn=words.filter(w=>w.y>g.a&&w.y<g.b),rows=linesOf(inn).length;g.fx=g.fx.filter(x=>linesOf(inn.filter(w=>w.x0<x-hm*.3&&w.x1>x+hm*.3)).length<=rows*.25);g.gap=x=>{const by=inn.filter(w=>x>w.x0-hm*.4&&x<w.x1+hm*.4);return by.length?near1(f,x,Y=>!by.some(w=>Math.abs(Y-w.y)<w.h*.55+4)):1};g.fx=g.fx.filter(x=>g.gap(x)>=.55)}
  for(const g of groups){// عمود خطه مش باين محتاج دليل: كلمة مقروءة بثقة، أو كلام في صفين على الأقل. الرموز المشوشة ماتعملش عمود
    const real=ws=>{const g=ws.filter(w=>/[\p{L}\p{N}]/u.test(w.t)&&!/[$\\{}^|_~]/.test(w.t));return g.some(w=>!w.un&&!w.bad&&w.t.length>1)||g.some(w=>g.some(v=>!(v.un&&w.un)&&Math.abs(v.y-w.y)>hm))};
    const soft=[],Hs=HL.filter(h=>h.p>g.a-hm*.7&&h.p<g.b+hm*.7);let xs=[];// خط متقطّع من السكانر: القطع اللي على نفس الامتداد بتتجمع وتتحسب خط واحد
    const vv=[];for(const v of g.v.sort((a,b)=>a.p-b.p)){const q=vv.at(-1),l=v.b-v.a;if(q&&v.p-q.p<t0*1.3){q.p=(q.p*q.l+v.p*l)/(q.l+l);q.l+=l}else vv.push({p:v.p,l})}
    for(const v of vv)if(v.l>=(g.b-g.a)*.45&&near1(g.f,v.p)>=.35&&g.gap(v.p)>=.4&&(!xs.length||v.p-xs.at(-1)>hm*.45))xs.push(v.p);
    // خط برّه حدود الجدول (زي ضل السكانر) محتاج دليل: خطوط أفقية واصلة له، أو كلام في عموده هنا أو في جدول تاني
    const lo=xs[0],hi=xs.at(-1),body=(o,p,q)=>real(words.filter(w=>w.y>o.a&&w.y<o.b&&(w.x0+w.x1)/2>p&&(w.x0+w.x1)/2<q)),proof=x=>{const out=x<lo-hm*.45?-1:x>hi+hm*.45?1:0;if(!out||lo==null)return true;const p=out<0?x:hi,q=out<0?lo:x;return Hs.filter(h=>out<0?h.a<x+hm*.7:h.b>x-hm*.7).length>=2||body(g,p,q)||groups.some(o=>o!==g&&o.fx.some(z=>Math.abs(z-x)<hm*.6)&&body(o,p,q))};
    for(const x of g.fx)if(!xs.some(q=>Math.abs(q-x)<hm*.45)&&proof(x))xs.push(x);xs.sort((p,q)=>p-q);
    // الجداول اللي على نفس الأعمدة بتشهد لبعض: خط واضح في جدول ونص باين في التاني
    for(const o of groups)if(o!==g){const ox=o.fx,m=ox.map(x=>xs.map(q=>q-x).filter(d=>Math.abs(d)<hm*.6)[0]).filter(d=>d!=null);if(m.length<3)continue;const dx=md(m);for(const x0 of ox){const x=x0+dx;if(x>xs[0]&&x<xs.at(-1)&&!xs.some(q=>Math.abs(q-x)<hm*.6)&&near1(g.f,x)>=.3)xs.push(x)}xs.sort((p,q)=>p-q)}
    // حرف الجدول اللي خطه باهت بيتعرف من نهايات الخطوط الأفقية
    if(Hs.length>=2&&xs.length){const e=[];for(const h of [...Hs].sort((p,q)=>p.p-q.p)){const q=e.at(-1);if(q&&h.p-q.p<hm*.4){q.a=Math.min(q.a,h.a);q.b=Math.max(q.b,h.b)}else e.push({...h})}const a=md(e.map(h=>h.a)),b=md(e.map(h=>h.b));const at=(p,q)=>real(words.filter(w=>!used.has(w)&&w.y>g.a&&w.y<g.b&&(w.x0+w.x1)/2>p&&(w.x0+w.x1)/2<q));if(xs.length&&a<xs[0]-hm*.8&&at(a,xs[0])){xs.unshift(a);soft.push('L')}if(b>xs.at(-1)+hm*.8&&at(xs.at(-1),b)){xs.push(b);soft.push('R')}}
    if(xs.length<2)continue;
    // كلام على نفس صفوف الجدول وبرّه آخر خط = عمود خطه الخارجي مش ظاهر
    {const near=words.filter(w=>!used.has(w)&&w.y>g.a&&w.y<g.b&&/[\p{L}\p{N}]/u.test(w.t)),L0=near.filter(w=>(w.x0+w.x1)/2<xs[0]-hm*.3),R0=near.filter(w=>(w.x0+w.x1)/2>xs.at(-1)+hm*.3);if(real(L0))soft.push('L'),xs.unshift(Math.min(...L0.map(w=>w.x0))-hm*.3);if(real(R0))soft.push('R'),xs.push(Math.max(...R0.map(w=>w.x1))+hm*.3)}
    if(xs.length<3)continue;const X0=xs[0],X1=xs.at(-1),C=xs.length-1;
    // حدود الصفوف: خطوط أفقية ماسكة جزء كبير من عرض الجدول
    const ys=[];for(const h of Hs.sort((a,b)=>a.p-b.p)){const c=Math.min(h.b,X1)-Math.max(h.a,X0),q=ys.at(-1);if(q&&h.p-q.y<hm*.4)q.c+=c;else ys.push({y:h.p,c})}
    let Y=ys.filter(q=>q.c>(X1-X0)*.45).map(q=>q.y);if(!Y.length||Y[0]>g.a+hm*.7)Y.unshift(g.a);if(Y.at(-1)<g.b-hm*.7)Y.push(g.b);
    // رقم لازق في كلمة وبينهم خط عمود (زي «3كريم»): كل واحد يروح خانته
    for(let i=words.length-1;i>=0;i--){const w=words[i],m=/^([\d٠-٩]{1,4})([\u0621-\u064a].*)$/.exec(w.t);if(!m||w.y<Y[0]||w.y>Y.at(-1))continue;const x=xs.find(x=>x>w.x0+2&&x<w.x1-2&&w.x1-x<(w.x1-w.x0)*.65);if(x)words.splice(i,1,{...w,t:m[1],x0:x+1},{...w,t:m[2],x1:x-1,o:w.o+.5})}
    const col=w=>{const x=(w.x0+w.x1)/2;let c=0;while(c<C-1&&x>=xs[c+1])c++;return c},ins=words.filter(w=>{const x=(w.x0+w.x1)/2;return!used.has(w)&&x>X0-hm*.3&&x<X1+hm*.3&&w.y>Y[0]&&w.y<Y.at(-1)});ins.forEach(w=>used.add(w));
    const R=[];for(let i=0;i+1<Y.length;i++){const ws=ins.filter(w=>w.y>=Y[i]&&w.y<Y[i+1]),by=Array.from({length:C},(_,c)=>linesOf(ws.filter(w=>col(w)===c))),multi=by.filter(l=>l.length>1);
      // خط أفقي باهت ما ظهرش: لو أكتر من عمود فيه كام سطر، يبقوا كام صف
      if(multi.length>=2){const ref=linesOf(ws),cut=[Y[i],...ref.slice(1).map((l,j)=>(l.y+ref[j].y)/2),Y[i+1]];ref.forEach((_,j)=>R.push({a:cut[j],b:cut[j+1],w:ws.filter(w=>w.y>=cut[j]&&w.y<cut[j+1])}))}
      else if(ws.length||Y[i+1]-Y[i]>hm*.6)R.push({a:Y[i],b:Y[i+1],w:ws})}
    // خانة مدموجة = الخط موجود بوضوح في باقي الجدول وناقص هنا بالذات
    const seg=(n,at)=>{let h=0,c=0;for(let q=0;q<n;q+=2){c++;for(let z=-3;z<=3;z++)if(at(q,z)){h++;break}}return c?h/c:1},vc=(x,r)=>seg(r.b-r.a-hm*.5,(q,z)=>on(Math.round(x+z+sv*(r.a+hm*.25+q)),Math.round(r.a+hm*.25+q+sh*x))),hc=(y,a,b)=>seg(b-a-hm*.6,(q,z)=>on(Math.round(a+hm*.3+q+sv*y),Math.round(y+z+sh*(a+hm*.3+q))));
    const vs=xs.map(x=>md(R.map(r=>vc(x,r)))),hs=R.map((r,i)=>i?xs.slice(1).map((x,c)=>hc(r.a,xs[c],x)):[]),noV=(j,r)=>j>0&&j<C&&vs[j]>.8&&vc(xs[j],r)<.3,noH=(i,c)=>i>0&&hs[i][c]<.62&&hs[i].filter(v=>v>.8).length>=C*.5,taken=R.map(()=>[]);
    const cells=[];R.forEach((r,ri)=>{const by=Array.from({length:C},()=>[]);for(const w of r.w)by[col(w)].push(w);
      for(let c=0;c<C;c++){if(taken[ri][c])continue;let e=c;const over=x=>by[e].concat(by[e+1]||[]).some(w=>w.x0<x-hm*.6&&w.x1>x+hm*.6)&&!g.v.some(v=>Math.abs(v.p-x)<t0*1.5&&Math.min(v.b,r.b)-Math.max(v.a,r.a)>(r.b-r.a)*.5);
        while(e+1<C&&!taken[ri][e+1]&&(over(xs[e+1])||noV(e+1,r)&&!(by[c].length&&by[e+1].length))){by[c].push(...by[e+1]);e++}
        // الدمج لتحت: لازم الكلام يكون واحد بس وفي نص الخانة المدموجة، مش صفين كل واحد له كلامه
        const mine=i=>R[i].w.filter(w=>col(w)>=c&&col(w)<=e),fits=d=>{const u=mine(ri),l=mine(d),z=[...u,...l];if(!z.length||u.length&&l.length&&linesOf(z).length>1)return false;const y=z.reduce((s,w)=>s+w.y,0)/z.length,m=(r.a+R[d].b)/2;return Math.abs(y-m)<(R[d].b-r.a)*.17};
        let d=ri;while(d+1<R.length&&fits(d+1)&&Array.from({length:e-c+1},(_,q)=>c+q).every(q=>noH(d+1,q)&&(q===c||noV(q,R[d+1])))){d++;for(let q=c;q<=e;q++)taken[d][q]=1;by[c].push(...R[d].w.filter(w=>col(w)>=c&&col(w)<=e))}
        const ws=by[c],ls=linesOf(ws);if(!ws.length&&dash(xs[c],r.a,xs[e+1],r.b)){cells.push({r:ri,r2:ri,c0:c,c1:e,t:'-',k:{b:false,sz:8,f:'Arial',al:'center'}});c=e;continue}cells.push({r:ri,r2:d,c0:c,c1:e,t:once(ls.map(l=>txt(l.w)).filter(Boolean).join('\n')).replace(/^[-.·•،]\s+(?=\p{L}+$)/u,'').replace(/^[|¦]\s*|\s*[|¦]$/g,''),k:ws.length?look(ws,xs[c],xs[e+1],md(ws.map(w=>w.h))):null,ib:ws.length?md(ws.map(w=>w.ink)):null,u:unsure(ws),q:[xs[c]+4,r.a+4,xs[e+1]-4,R[d].b-4]});c=e}});
    // خط بمقاس واحد لخانات الجدول، زي الورقة
    let m=md(cells.filter(c=>c.k).map(c=>c.k.sz));
    // الرقم لازم يساع عرض عموده، وإلا إكسل بيكتبه ####
    for(const c of cells)if(/^[\d.,٠-٩]{5,}$/.test(c.t))m=Math.min(m,((xs[c.c1+1]-xs[c.c0])*k-5)/(c.t.length*.5+.6));m=Math.max(6,Math.floor(m*2)/2);cells.forEach(c=>{if(c.k)c.k.sz=m});
    // التخين بالصف كله (رأي أغلب الصف)، عشان مايبقاش كلمة تخينة وكلمة لأ
    R.forEach((_,ri)=>{const z=cells.filter(c=>c.r===ri&&c.k&&c.t.length>1),s=z.filter(c=>c.k.b).length;cells.forEach(c=>{if(c.r===ri&&c.k)c.k.b=s>z.length/2})});
    // محاذاة العمود واحدة: رأي الأغلبية بين الصفوف العادية
    for(let c=0;c<C;c++){const z=cells.filter(q=>q.c0===c&&q.c1===c&&q.k&&!q.k.b&&q.r>0),n={};z.forEach(q=>n[q.k.al]=(n[q.k.al]||0)+1);const top=Object.entries(n).sort((a,b)=>b[1]-a[1])[0];if(top&&top[1]>=z.length*.5)z.forEach(q=>q.k.al=top[0])}
    if(R.length)bands.push({soft,xs:xs.map(x=>x*k),y0:Y[0]*k,y1:Y.at(-1)*k,hs:R.map(r=>(r.b-r.a)*k),cells})}
if(!bands.length)return null;
  const lat=s=>String(s).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)),amt=s=>/^-?[\d,]+\.\d\d$/.test(lat(s));
  // عمود المسلسل: رقم مشكوك فيه أو ناقص بين رقمين معروفين بيتعرف من اللي حواليه
  for(const b of bands){const C=b.xs.length-1;for(const c of[0,C-1]){const z=b.cells.filter(q=>q.c0===c&&q.c1===c&&q.r===q.r2).sort((p,q)=>p.r-q.r),num=q=>/^\d{1,3}$/.test(lat(q.t))?+lat(q.t):null;let ok=0;for(let i=0;i+1<z.length;i++)if(num(z[i])!=null&&num(z[i+1])===num(z[i])+1)ok++;if(ok<1||z.some(q=>amt(q.t)))continue;
      const west=z.filter(q=>/\d/.test(q.t)).length>=z.filter(q=>/[٠-٩]/.test(q.t)).length,put=(q,n)=>{q.t=west?String(n):String(n).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);q.u=false;q.k||={...(z.find(v=>v.k)?.k)}},ink=q=>{let n=0;const[X0,Y0,X1,Y1]=q.q;for(let Y=Math.ceil(Y0+hm*.1);Y<Y1-hm*.1;Y++)for(let X=Math.ceil(X0+hm*.2);X<X1-hm*.2;X++){const x=Math.round(X+sv*Y);if(pix(x,Math.round(Y+sh*x))<150)n++}return n>=4};
      for(let i=1;i<z.length-1;i++){const p=num(z[i-1]),n=num(z[i+1]);if(p!=null&&n===p+2&&num(z[i])!==p+1&&ink(z[i]))put(z[i],p+1)}
      const f=z.findIndex((q,i)=>i>0&&num(z[i+1]||{t:''})===2);if(f>0&&num(z[f])!==1&&ink(z[f])&&!z.slice(1,f).some(q=>num(q)===1))put(z[f],1);
      if(z[0].r===0&&(num(z[0])!=null||!z[0].t)&&ink(z[0])&&bands.some(o=>o!==b&&o.cells.some(q=>q.r===0&&q.t==='م')))z[0].t='م',z[0].u=false,z[0].k||={...z[1]?.k}}}
  // اسم عمود اتقرا غلط في جدول وصح في جدولين على نفس الامتداد: يتاخد الصح
  {const H=bands.flatMap(b=>b.cells.filter(q=>q.r===0&&q.c0===q.c1&&q.t).map(q=>({q,x:(b.xs[q.c0]+b.xs[q.c0+1])/2,t:q.t}))),dist=(a,b)=>{let p=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const n=[i];for(let j=1;j<=b.length;j++)n[j]=Math.min(p[j]+1,n[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=n}return p[b.length]};
    for(const h of H){const c={};for(const o of H)if(o!==h&&Math.abs(o.x-h.x)<hm*k*1.2)c[o.t]=(c[o.t]||0)+1;const top=Object.entries(c).sort((a,b)=>b[1]-a[1])[0];if(top&&top[1]>=2&&top[0]!==h.t&&!c[h.t]&&!headWord(h.t)[1]&&!headWord(top[0])[1]&&!HK.has(HZ(h.t))&&top[0].length>3&&dist(top[0],h.t)<=2)h.q.t=top[0]}}
  // نفس نوع الصف في كل الجداول له نفس الشكل: رأس الجدول، الصفوف، الإجمالي
  const TOT=/^\W*(ال)?[اإ]?جمال[يى]|المجموع|^total/i,role=(b,r)=>r===0?'h':b.cells.some(q=>q.r===r&&TOT.test(q.t)&&q.t.length<12)?'t':'n';
  {const f=(r)=>bands.flatMap(b=>b.cells.filter(q=>q.ib&&amt(q.t)&&role(b,q.r)===r).map(q=>q.ib)),n=f('n'),z=f('t');if(n.length>=3&&z.length){const on=md(z)>md(n)*1.1;for(const b of bands)for(const q of b.cells)if(q.k&&role(b,q.r)==='t')q.k.b=on;if(self.__bd)console.log('bold',md(z)/md(n))}}
  if(bands.length>1){const vote={};for(const b of bands)b.hs.forEach((_,r)=>{const z=b.cells.filter(q=>q.r===r&&q.k&&q.t);if(!z.length)return;const v=vote[role(b,r)]||=[];v.push(z[0].k.b)});
    // الإجمالي: أرقامه بتتقارن بأرقام الصفوف العادية، نفس الحروف ونفس المقاس
    for(const b of bands)for(const q of b.cells)if(q.k&&q.t){const v=vote[role(b,q.r)];q.k.b=v.filter(Boolean).length>v.length*.6}
    const sz=md(bands.map(b=>md(b.cells.filter(q=>q.k).map(q=>q.k.sz))));for(const b of bands)for(const q of b.cells)if(q.k&&Math.abs(q.k.sz-sz)<sz*.35)q.k.sz=sz}

  const lines=linesOf(words.filter(w=>!used.has(w))).map(l=>{const segs=[];let cur=[];for(const w of l.w.sort((a,b)=>a.x0-b.x0)){if(cur.length&&w.x0-Math.max(...cur.map(q=>q.x1))>l.h*1.6){segs.push(cur);cur=[]}cur.push(w)}segs.push(cur);
    return{y:l.y*k,h:Math.min(l.h,hm*2)*k,segs:segs.map(q=>({t:txt(q),x0:Math.min(...q.map(w=>w.x0))*k,x1:Math.max(...q.map(w=>w.x1))*k,k:look(q,0,1,Math.min(md(q.map(w=>w.h)),hm*2)),ib:md(q.filter(w=>!cls(w)).map(w=>w.ink)),u:unsure(q)})).filter(s=>/[\p{L}\p{N}]/u.test(s.t))}}).filter(l=>l.segs.length);
  // عناوين الجداول (سطر واحد فوق جدول على طول): كلها بنفس التخن والمقاس
  {const T=bands.map(b=>lines.filter(l=>l.y<b.y0&&b.y0-l.y<hm*4*k&&l.segs.length===1).at(-1)?.segs[0]).filter(q=>q&&q.ib),n=bands.flatMap(b=>b.cells.filter(q=>q.ib&&q.k&&role(b,q.r)==='n'&&/[\u0621-\u064a]{3}/.test(q.t)).map(q=>q.ib));
    if(T.length>1&&n.length>2){const on=md(T.map(q=>q.ib))>md(n)*1.12,sz=md(T.map(q=>q.k.sz));for(const q of T){q.k.b=on;q.k.sz=sz}}}
  {const sz=md(bands.flatMap(b=>b.cells.filter(q=>q.k).map(q=>q.k.sz)));if(sz)for(const l of lines)for(const q of l.segs)if(q.k&&q.k.sz>sz&&q.k.sz<sz*1.45)q.k.sz=q.k.sz>sz*1.2?Math.round(sz*1.12*2)/2:sz}
  const s=compose(bands,lines,hm*.9*k);
  // نفس الصورة بعد عدل الميل، لمراجعة الأرقام خانة خانة
  const c2=document.createElement('canvas');c2.width=W;c2.height=H;const x2=c2.getContext('2d');x2.fillStyle='#fff';x2.fillRect(0,0,W,H);x2.setTransform(1,-sh,-sv,1,0,0);x2.drawImage(im,0,0,W,H);
  tidy(s);for(const q of oddNums(s.rows,s.tabs))if(!s.unsure.some(u=>u[0]===q[0]&&u[1]===q[1]))s.unsure.push(q);
  return{...s,W,H,hm,sh,sv,k,flat:c2}}
// كلمات روس الأعمدة المعتادة: كلمة ناقصها حرف أو نقطة في راس الجدول بتتصلح وتتعلّم أصفر
const HEAD='المبلغ المقترح الفعلي القومي التليفون الموبايل المحمول الاسم الرقم رقم التاريخ تاريخ البيان بيان الكمية السعر الشهر القيمة الاجمالي اجمالي ملاحظات الملاحظات الرصيد مدين دائن العنوان الوظيفة المرتب الصافي صافي الضرائب ضرائب التامينات تامينات الحوافز حوافز البدلات بدلات الاساسي العميل العملاء المورد الصنف الوحدة التوقيع مصري دولار يورو جنيه الشيك الشيكات التسليم المستلم حالة الايصال الفاتورة الحساب البند معلق نقدي شيكات الايرادات المصروفات البنك الفرع القسم الكود النوع العدد المدة اليوم السنة الخصم الضريبة'.split(' '),HS=HEAD.map(w=>[SK(w),w]),HK=new Set(HEAD.map(HZ));
const dist1=(a,b)=>{if(Math.abs(a.length-b.length)>1)return 9;let p=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const n=[i];for(let j=1;j<=b.length;j++)n[j]=Math.min(p[j]+1,n[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=n}return p[b.length]};
const headWord=(s,row='')=>{let hit=false;const t=s.replace(/[\u0621-\u064a]{3,}/g,w=>{if(HK.has(HZ(w)))return w;const k=SK(w),e=HS.filter(q=>q[0]===k),c=e.length?e:HS.filter(q=>q[0].length>=4&&dist1(q[0],k)===1);const u=[...new Set(c.map(q=>q[1]))],z=u.length>1?u.filter(v=>row.split(/\s+/).includes(v)):u;if(z.length===1){hit=true;return z[0]}return w});return[t,hit]};
// تنضيف الخانات من اللي حواليها: رقم لازق فيه كلام زيادة، صفر اتقرا «(» أو «٥»، وتاريخ ناقصه شرطة
function tidy(s){const lat=x=>String(x).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)),un=(r,c)=>{if(!s.unsure.some(u=>u[0]===r&&u[1]===c))s.unsure.push([r,c])},money=/^-?\d{1,3}(,\d{3})*\.\d{2}$/,all=s.rows.flat().map(x=>String(x).trim()),ma=all.filter(x=>money.test(lat(x))),west=ma.length&&ma.filter(x=>money.test(x)).length>ma.length*.7;
  // كلمة الإجمالي فيها حرف غلط («الاجمالس»)، في صف من غير مسلسل وفيه مبلغ: بتتصلح وتتعلّم أصفر
  for(const t of s.tabs)for(let r=t.r+2;r<t.r+t.n;r++){const row=s.rows[r].slice(t.c0,t.c1+1).map(x=>lat(x||'').trim());if(!row.some(x=>money.test(x)||/\d[.,]\d/.test(x))||row.some(x=>/^\d{1,3}$/.test(x)))continue;
    row.forEach((x,i)=>{if(!/^[\u0621-\u064a]{5,9}$/.test(x)||/^(ال)?[اإ]جمال[يى]$|^المجموع$/.test(x))return;const g=['الاجمالي','اجمالي','المجموع'].find(w=>dist1(x,w)===1);if(g){s.rows[r][t.c0+i]=g;un(r,t.c0+i)}})}
  // مبلغ لازق في كلمة الخانة اللي جنبه («592,425.00الاجمالي»): كل واحد بيرجع لعموده، لو نوع العمودين واضح. ولو خانة الكلام فيها باقي الجملة، الكلمة بترجع لمكانها فيها
  for(const t of s.tabs){const sort=(c,r0)=>{let m=0,w=0;for(let r=t.r+1;r<t.r+t.n;r++){if(r===r0)continue;const x=lat(s.rows[r][c]||'').trim();if(money.test(x))m++;else if(/\p{L}{2}/u.test(x))w++}return m>1&&m>w*3?'m':w>1&&w>m*3?'w':''};
    for(let r=t.r+1;r<t.r+t.n;r++)for(let c=t.c0;c<=t.c1;c++){const x=String(s.rows[r][c]||'').trim(),m=/^([-\d٠-٩.,:]+)\s*(\p{L}[^\d٠-٩]*\p{L})$/u.exec(x)||(()=>{const q=/^(\p{L}[^\d٠-٩]*\p{L})\s*([-\d٠-٩.,:]+)$/u.exec(x);return q&&[0,q[2],q[1]]})();if(!m)continue;
      // العلامة العشرية ساعات بتتقرا فاصلة أو نقطتين
      if(!money.test(lat(m[1]))){const f=/^(-?\d{1,3}(?:[.,،]\d{3})*)[.,،:](\d{2})$/.exec(lat(m[1]));if(!f)continue;m[1]=f[1].replace(/[.،]/g,',')+'.'+f[2]}
      const put=(a,b)=>{const k=s.look[r][c]||s.look[r].find(q=>q)||{sz:9,b:false};s.rows[r][c]=a;const o=String(s.rows[r][b[0]]||'').trim();s.rows[r][b[0]]=!o?b[1]:b[0]>c?b[1]+' '+o:o+' '+b[1];s.look[r][b[0]]||={...k,al:b[2]};un(r,c);un(r,b[0])},me=sort(c,r);
      for(const d of[c+1,c-1])if(d>=t.c0&&d<=t.c1){const o=sort(d,r),has=String(s.rows[r][d]||'').trim();if(has&&(me!=='m'||/\d/.test(lat(has))))continue;if(me==='m'&&o==='w'){put(m[1],[d,m[2],'right']);break}if(me==='w'&&o==='m'){put(m[2],[d,m[1],'center']);break}}}}
  for(const t of s.tabs)for(let c=t.c0;c<=t.c1;c++){const n={};let z0=0,z=0;for(let r=t.r;r<t.r+t.n;r++){const x=lat(s.rows[r][c]).trim();if(/^\d{7,}$/.test(x)){n[x.length]=(n[x.length]||0)+1;z++;if(x[0]==='0')z0++}}const top=Object.entries(n).sort((a,b)=>b[1]-a[1])[0],len=top&&top[1]>=3?+top[0]:0;
    const nv=[];for(let r=t.r+1;r<t.r+t.n;r++){const v=lat(s.rows[r][c]||'').trim();if(/^[\d.,]*\d[\d.,]*$/.test(v))nv.push(v)}const most=q=>nv.length>2&&nv.filter(v=>q.test(v)).length>nv.length*.6,isM=most(money),isS=most(/^\d{1,3}$/),date=/^\d{1,2}\/\d{1,2}\/\d{4}$/,dc=[];for(let r=t.r+1;r<t.r+t.n;r++){const v=lat(s.rows[r][c]||'').trim();if(/\d{3}/.test(v))dc.push(date.test(v))}const isD=dc.length>2&&dc.filter(Boolean).length>dc.length*.6;
    for(let r=t.r;r<t.r+t.n;r++){let x=String(s.rows[r][c]||'').trim(),y=x;if(!x)continue;
      if(r===t.r){const[h,hit]=headWord(x,s.rows[r].filter((_,j)=>j!==c).map(v=>headWord(String(v||''))[0]).join(' '));if(hit){s.rows[r][c]=h;un(r,c)}continue}
      if(len&&/\d/.test(lat(x))&&!(/^\d+$/.test(lat(x))&&lat(x).length===len)){const tk=lat(x).split(/[\s\n]+/).filter(q=>/^\d+$/.test(q)&&q.length===len);if(tk.length===1)y=tk[0];else{const d=lat(x).replace(/\D/g,'');if(z0>z*.7&&lat(x).length-d.length<=2&&d.length===len-1&&d[0]!=='0'&&d.length<lat(x).length)y='0'+d;else if(d.length===len)y=d;un(r,c)}}
      // المسلسل: علامة مش رقم بعد رقمين ورا بعض (زي «و» مكان 9) = الرقم اللي عليه الدور، ومتعلّم أصفر
      if(isS&&r>t.r+2&&/^[^\d٠-٩-]{1,2}$/.test(x)&&s.rows[r].some((v,j)=>j!==c&&String(v||'').trim())){const g=i=>{const v=lat(s.rows[i]?.[c]||'').trim();return i>t.r&&i<t.r+t.n&&/^\d{1,3}$/.test(v)?+v:null},a=g(r-1),b=g(r-2),e=g(r+1);if(a!=null&&b===a-1&&(e==null||e===a+2)){y=String(a+1);if(!/\d/.test(s.rows[r-1][c]))y=y.replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);un(r,c)}}
      // جدول قصير: العمود اللي راسه «م»، أو كل أرقامه ماشية 1، 2، 3 مع ترتيب الصفوف: العلامة بتاخد رقم صفها
      else if(/^[^\d٠-٩-]{1,2}$/.test(x)&&s.rows[r].some((v,j)=>j!==c&&/\d/.test(lat(v||'')))){let ok=0,no=0,ar=0;for(let i=t.r+1;i<t.r+t.n;i++){const v=lat(s.rows[i][c]||'').trim();if(/^\d{1,3}$/.test(v)){+v===i-t.r?ok++:no++;if(!/\d/.test(s.rows[i][c]))ar++}}
        if(!no&&ok>=(/^(م|#|مسلسل)$/.test(String(s.rows[t.r][c]||'').trim())?1:2)){y=String(r-t.r);if(ar)y=y.replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);un(r,c)}}
      if(west&&/^[٥0\s.,،]+$/.test(y)&&/[.,،]/.test(y)&&/[٥0]{2}/.test(y))y='0.00';
      // مبلغ جواه مسافة، أو فاصلة مكان العلامة العشرية، أو حرف لازق فيه من الخط
      const m=lat(y).replace(/\s+/g,'').replace(/^[^\d-](?=\d)|(?<=\d)[^\d]$/g,'');if(!money.test(lat(y))&&/^-?[\d,،.]+$/.test(m)){const g=m.split(/[.,،]/),q=g.length>1&&/^-?\d{1,3}$/.test(g[0])&&/^\d{2}$/.test(g.at(-1))&&g.slice(1,-1).every(v=>/^\d{3}$/.test(v))?g.slice(0,-1).join(',')+'.'+g.at(-1):m;if(money.test(q))y=q}
      // عمود مبالغ: رقم شكله مش مبلغ بيتصلّح لو علامته العشرية واقعة، وفي كل الأحوال بيتعلّم. وعمود مسلسل: نقطة زيادة بتتشال
      {const v=lat(y).replace(/\s+/g,'');if(isM&&/^[\d.,]*\d[\d.,]*$/.test(v)&&!money.test(v)){const q=v.replace(/^(\d{1,3}(?:,\d{3})*,\d{3})(\d{2})$/,'$1.$2');if(q!==v&&money.test(q))y=q;un(r,c)}else if(isM&&/\d/.test(v)&&!money.test(v))un(r,c);else if(isD&&/\d{3}/.test(v)&&!date.test(v)){const q=/^(\d{1,2})\/?(\d{2})\/?(20\d\d)$/.exec(v);if(q&&+q[1]<32&&+q[2]<13)y=q.slice(1).join('/');un(r,c)}else if(/^[.,:;،·'`|]*\d{1,3}[.,:;،·'`|]*$/.test(v)&&!/^\d+$/.test(v)&&(isS||[[-1,1],[1,-1]].some(([d,k])=>r+d>t.r&&r+d<t.r+t.n&&lat(s.rows[r+d][c]||'').replace(/\D/g,'')===String(parseInt(v.replace(/\D/g,''))-k)&&!/\d[.,]\d/.test(s.rows[r+d][c]||''))))y=y.replace(/^[.,:;،·'`|\s]+|[.,:;،·'`|\s]+$/g,'')}
      if(y!==x){s.rows[r][c]=y;if(y!==x.replace(/\s+/g,''))un(r,c)}}}
  s.rows.forEach((l,r)=>l.forEach((x,c)=>{if(!x)return;const y=String(x).replace(/(^|[^\d٠-٩])((?:20|٢٠)[\d٠-٩]{2})([\d٠-٩]{2})\/([\d٠-٩]{1,2})(?![\d٠-٩\/])/g,'$1$2/$3/$4');if(y!==x){l[c]=y;un(r,c)}}));return s}
// أرقام طويلة (تليفون، رقم قومي، حساب): اللي طوله غير باقي العمود، أو رقم قومي تاريخ ميلاده مستحيل، لازم يتراجع
function oddNums(rows,tabs){const out=[],lat=s=>String(s).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d));for(const t of tabs)for(let c=t.c0;c<=t.c1;c++){const z=[];for(let r=t.r;r<t.r+t.n;r++){const x=lat(rows[r][c]??'').trim();if(/^\d{7,}$/.test(x))z.push([r,c,x])}
    if(z.length<3)continue;const n={};z.forEach(q=>n[q[2].length]=(n[q[2].length]||0)+1);const top=Object.entries(n).sort((a,b)=>b[1]-a[1])[0];if(top[1]<z.length*.6)continue;
    const nid=+top[0]===14&&z.filter(q=>/^(2[2-9]|3[0-4])\d(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])/.test(q[2])).length>=z.length*.7;
    for(const q of z)if(q[2].length!==+top[0]||nid&&!/^(2[2-9]|3[0-4])\d(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])/.test(q[2]))out.push([q[0],q[1]])}return out}
// مراجعة بالحساب: لو عمود × عمود = عمود في أغلب الصفوف، الصف اللي حسابه مش مظبوط فيه رقم اتقرا غلط. وكذلك الإجمالي ومجموع اللي فوقه
function math(rows,tabs){const out=[],put=(r,c)=>{if(!out.some(q=>q[0]===r&&q[1]===c))out.push([r,c])},num=s=>{const x=String(s??'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[\s,]/g,'');return/^-?\d+(\.\d+)?$/.test(x)?+x:null};
  for(const t of tabs){const R=[];for(let r=t.r+1;r<t.r+t.n;r++)R.push(r);const v=(r,c)=>num(rows[r][c]),tot=r=>rows[r].some(x=>/[اإأ]?لا?[اإأ]جمال|مجموع|total/i.test(String(x||'')));
    for(let a=t.c0;a<=t.c1;a++)for(let b=a+1;b<=t.c1;b++)for(let c=t.c0;c<=t.c1;c++){if(c===a||c===b)continue;const z=R.filter(r=>!tot(r)&&v(r,a)&&v(r,b)&&v(r,c));if(z.length<4)continue;const bad=z.filter(r=>Math.abs(v(r,a)*v(r,b)-v(r,c))>Math.max(.06,v(r,c)*1e-5));if(bad.length&&bad.length<=z.length*.34)for(const r of bad)for(const q of[a,b,c])put(r,q)}
    // كشف حساب: الرصيد = الرصيد اللي قبله ± مبلغ في نفس الصف. لو ده صح في أغلب الصفوف، الصف اللي مش راكب فيه رقم غلط
    for(let c=t.c0;c<=t.c1;c++){const z=R.filter(r=>!tot(r)&&v(r,c)!=null&&/\.\d\d$/.test(String(rows[r][c]).replace(/[٠-٩]/g,'0')));if(z.length<5)continue;const am=r=>{const o=[];for(let j=t.c0;j<=t.c1;j++)if(j!==c&&v(r,j)&&/\./.test(String(rows[r][j])))o.push(j);return o};
      const st=z.slice(1).map((r,i)=>{const d=Math.abs(v(r,c)-v(z[i],c));return{r,ok:am(r).some(j=>Math.abs(Math.abs(v(r,j))-d)<.011)}}),bad=st.filter(q=>!q.ok);if(!bad.length||bad.length>st.length*.4)continue;
      st.forEach((q,i)=>{if(q.ok)return;const nx=st[i+1],pv=st[i-1];if(nx&&!nx.ok){put(q.r,c)}else if(pv&&!pv.ok&&!(st[i-2]&&!st[i-2].ok))return;else{put(q.r,c);for(const j of am(q.r))put(q.r,j);if(!i)put(z[0],c)}})}
    for(let c=t.c0;c<=t.c1;c++){let s=0,n=0;for(const r of R){const x=v(r,c);if(tot(r)){if(n>1&&x&&/\.\d\d$/.test(String(rows[r][c]))&&Math.abs(s-x)>.011)put(r,c);s=n=0}else if(x!=null){s+=x;n++}}}}
  return out}
// ---- صورة تصميم (مربعات وألوان) → نفس سكة ملف الـPDF: الكلام اللي اتقرا بيتحط بمكانه ومقاسه، والباقي صورة وراه ----
// قبل القراية: هل دي صورة تصميم؟ وإطارات المربعات بتتشال من نسخة القراية بس، عشان ماتتقريش حروف
async function design(img){const im=await new Promise(r=>{const i=new Image;i.onload=()=>r(i);i.onerror=()=>r(null);i.src=img});if(!im)return null;const W=im.naturalWidth,H=im.naturalHeight,cv=document.createElement('canvas');cv.width=W;cv.height=H;const x=cv.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,W,H);x.drawImage(im,0,0);const I=x.getImageData(0,0,W,H),D=I.data;
  // تصميم = صورة نضيفة (مش تصوير ورقة) وفيها مساحة ملوّنة
  const n={};let N=0,color=0,top=0,bg=0;for(let y=1;y<H;y+=3)for(let v=1;v<W;v+=3){const o=(y*W+v)*4,a=D[o],b=D[o+1],c=D[o+2],k=(a>>2)*4096+(b>>2)*64+(c>>2);N++;if((n[k]=(n[k]||0)+1)>top){top=n[k];bg=o}if(Math.max(a,b,c)-Math.min(a,b,c)>36)color++}if(color<N*.02)return null;
  // سكرين فيه خلفية متدرّجة: البكسل زي اللي جنبه بالظبط في أغلبه، وتصوير الكاميرا مش كده
  if(top<N*.3){let q=0,m=0;for(let y=2;y<H-1;y+=5)for(let v=2;v<W-1;v+=5){const o=(y*W+v)*4;m++;if([4,W*4].every(e=>Math.abs(D[o]-D[o+e])+Math.abs(D[o+1]-D[o+e+1])+Math.abs(D[o+2]-D[o+e+2])<2))q++}if(self.PICDBG)console.log('ref flat',(q/m).toFixed(2),'top',(top/N).toFixed(2));if(q<m*.6)return null}
  const P=[D[bg],D[bg+1],D[bg+2]],on=new Uint8Array(W*H);for(let i=0;i<W*H;i++)if(Math.abs(D[i*4]-P[0])+Math.abs(D[i*4+1]-P[1])+Math.abs(D[i*4+2]-P[2])>24)on[i]=1;
  const boxes=[],min=Math.max(14,Math.max(W,H)*.011);for(let s=0;s<on.length;s++){if(on[s]!==1)continue;const q=[s];on[s]=2;let a=W,b=H,c=0,d=0;for(let i=0;i<q.length;i++){const v=q[i],X=v%W,Y=v/W|0;a=Math.min(a,X);c=Math.max(c,X);b=Math.min(b,Y);d=Math.max(d,Y);for(const u of [X&&v-1,X<W-1&&v+1,v-W,v+W])if(u>0&&u<on.length&&on[u]===1){on[u]=2;q.push(u)}}
    const w=c-a+1,h=d-b+1;if(w<min||h<min||q.length<(w+h))continue;const T=Math.max(3,Math.min(w,h)*.19),e=[0,0,0,0].map((_,i)=>new Set);let inn=0;for(const v of q){const X=v%W-a,Y=(v/W|0)-b;let z=0;if(Y<T){e[0].add(X);z=1}if(h-Y<=T){e[1].add(X);z=1}if(X<T){e[2].add(Y);z=1}if(w-X<=T){e[3].add(Y);z=1}if(!z)inn++}
    const v0=w>h*1.5?.5:.75;if(e[0].size<w*.7||e[1].size<w*.7||e[2].size<h*v0||e[3].size<h*v0)continue;const full=q.length>w*h*.6;if(!full&&inn>q.length*.06)continue;boxes.push({x0:a/W,x1:(c+1)/W,y0:b/H,y1:(d+1)/H,full});
    if(!full)for(const v of q)for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){const u=v+j*W+i;if(u>=0&&u<on.length&&on[u]!==1){D[u*4]=P[0];D[u*4+1]=P[1];D[u*4+2]=P[2]}}}
  x.putImageData(I,0,0);return{img:cv.toDataURL('image/png'),boxes}}
// خط الصورة: بنرسم كلمات منها بكل خط معروف ونشوف أنهي أقرب لشكلها. مفيش خط واضح = null
const LOCAL=['Arial','Times New Roman','Tahoma','Segoe UI','Simplified Arabic','Traditional Arabic','Sakkal Majalla','Arabic Typesetting'];
// حبر كلمة من الصورة لوحده: 0 خلفية و1 أغمق حتة
const cropOf=(D,W,H,w)=>{const y0=Math.max(0,w.y0-2),y1=Math.min(H,w.y1+2),x0=Math.max(0,w.x0-2),x1=Math.min(W,w.x1+2),cw=x1-x0,ch=y1-y0;if(cw<5||ch<8)return null;
  const bn={};let bt=0,bg=0;for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const o=(y*W+x)*4,q=(D[o]>>3)*1024+(D[o+1]>>3)*32+(D[o+2]>>3);if((bn[q]=(bn[q]||0)+1)>bt){bt=bn[q];bg=o}}
  const v=new Float32Array(cw*ch);let m=0;for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){const o=((y+y0)*W+x+x0)*4,d=Math.abs(D[o]-D[bg])+Math.abs(D[o+1]-D[bg+1])+Math.abs(D[o+2]-D[bg+2]);v[y*cw+x]=d;m=Math.max(m,d)}if(m<90)return null;
  let a=0,z=ch-1,p=0,q=cw-1;const row=y=>{for(let x=0;x<cw;x++)if(v[y*cw+x]>m*.35)return true},col=x=>{for(let y=a;y<=z;y++)if(v[y*cw+x]>m*.35)return true};while(a<z&&!row(a))a++;while(z>a&&!row(z))z--;while(p<q&&!col(p))p++;while(q>p&&!col(q))q--;
  const w2=q-p+1,h2=z-a+1;if(h2<5||w2<2)return null;const u=new Float32Array(w2*h2);for(let y=0;y<h2;y++)for(let x=0;x<w2;x++)u[y*w2+x]=v[(y+a)*cw+x+p]/m;return{t:w.t,w:w2,h:h2,u}};
// نفس الكلمة بخط معروف على نفس المقاس: 1 = نفس الشكل
let big=null;const likeness=(q,n,wt)=>{if(!big){const c=()=>document.createElement('canvas').getContext('2d',{willReadFrequently:true});big=[c(),c()]}const [bx,sx]=big,f=`${wt} 100px "${n}"`;bx.font=f;const m=bx.measureText(q.t),l=m.actualBoundingBoxLeft,w=l+m.actualBoundingBoxRight,h=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent;if(w<1||h<1)return 0;
  bx.canvas.width=Math.ceil(w);bx.canvas.height=Math.ceil(h);bx.font=f;bx.fillText(q.t,l,m.actualBoundingBoxAscent);sx.canvas.width=q.w;sx.canvas.height=q.h;sx.imageSmoothingQuality='high';sx.drawImage(bx.canvas,0,0,q.w,q.h);const d=sx.getImageData(0,0,q.w,q.h).data;let ab=0,aa=0,bb=0,ma=0,mb=0;const N=q.w*q.h;for(let i=0;i<N;i++){ma+=q.u[i];mb+=d[i*4+3]/255}ma/=N;mb/=N;for(let i=0;i<N;i++){const x=q.u[i]-ma,y=d[i*4+3]/255-mb;ab+=x*y;aa+=x*x;bb+=y*y}
  return ab/Math.sqrt(aa*bb||1)-Math.abs(Math.log(w/h/(q.w/q.h)))*1.2};
// خطوط الورقة: كل خط كسب كلمتين على الأقل بشبه واضح. ممكن يبقوا أكتر من خط
async function faceOf(o){const B=await picture({...o,probe:true}),[W,H]=o.WH;if(!B)return[];const back=r=>Object.assign(r,{words:B.words,D:B.D,W,H}),seen=new Set,P=B.words.filter(w=>!w.cut&&/^[\u0621-\u064a]{4,}$/.test(w.t)).map(w=>cropOf(B.D,W,H,w)).filter(q=>q&&q.h>9&&q.w>14).sort((p,q)=>q.w*q.h/q.t.length**.5-p.w*p.h/p.t.length**.5).filter(q=>!seen.has(q.t)&&seen.add(q.t)).slice(0,36);if(P.length<4)return back([]);
  mc||=document.createElement('canvas').getContext('2d');const s='أبجد هوز نموذج',wide=f=>{mc.font=f;return mc.measureText(s).width},here=LOCAL.filter(n=>wide(`100px "${n}",monospace`)!==wide('100px monospace')||wide(`100px "${n}",serif`)!==wide('100px serif'));
  const open=(await Promise.all(OPEN.map(n=>Promise.all([fontFile(n,false),fontFile(n,true)]).then(()=>n,()=>null)))).filter(Boolean),best=P.map(()=>['',-9]);
  for(const n of [...here,...open]){P.forEach((q,i)=>{const v=Math.max(likeness(q,n,400),likeness(q,n,700));if(v>best[i][1]+1e-6)best[i]=[n,v]});await new Promise(r=>setTimeout(r))}
  const c={};for(const [n,v] of best)if(v>.72)c[n]=(c[n]||0)+1;const r=Object.entries(c).filter(e=>e[1]>1&&e[1]>=P.length*.08).sort((a,b)=>b[1]-a[1]);if(self.PICDBG)console.log('ref face',P.length,JSON.stringify(c));return back(r.map(e=>({n:e[0],part:e[1]/P.length})))}
// كلمة مشكوك فيها ومش معروفة، وفيه كلمة معروفة بتفرق عنها في النقط بس (القصل/الفصل): بناخد المعروفة لو شكلها في الصورة أقرب أو زيها. وبتفضل متعلّمة أصفر
const COMMON=new Set((`فصل فصول صف صفوف اسم اسماء طالب طالبة طلاب طلبة تلميذ تلاميذ مدرسة مدارس مدرس معلم معلمة مادة مواد درس دروس دراسي دراسية دراسة عام اعدادي اعدادية ابتدائي ابتدائية ثانوي ثانوية جامعة كلية قسم معهد ازهر ازهري شريف منصة تعليم تعليمي تعليمية تربية امتحان امتحانات اختبار اختبارات نموذج نماذج نموذجي نموذجية استرشادي استرشادية اجابة اجابات اسئلة سؤال اجب اختر اكمل اكتب اذكر وضح علل قارن صحيح صحيحة خطا عبارة عبارات كلمة كلمات جملة جمل معنى مضاد مفرد جمع فقرة نص قصة كتاب كتب مقرر صفحة صفحات محتويات فهرس مقدمة خاتمة موضوع مراجعة شرح تدريب تدريبات تمرين تمارين نشاط انشطة واجب درجة درجات نتيجة نهاية بداية اول اولى ثاني ثانية ثالث ثالثة رابع رابعة خامس خامسة سادس سادسة سابع ثامن تاسع عاشر زمن ساعة ساعات نصف دقيقة دقائق يوم ايام شهر شهور سنة سنوات تاريخ وقت مدة فترة فقه حنفي شافعي مالكي حنبلي حديث تفسير توحيد سيرة قران كريم سورة اية صلاة زكاة صيام صوم حج وضوء طهارة عقيدة اخلاق لغة عربية انجليزية نحو صرف بلاغة ادب قراءة نصوص املاء خط علوم رياضيات هندسة جبر حساب فيزياء كيمياء احياء جغرافيا فلسفة منطق اجتماعية حاسب محافظة محافظات مصر مصري مصرية قاهرة جيزة اسكندرية منطقة مدينة قرية مركز شارع عنوان رقم ارقام تليفون هاتف محمول بريد بطاقة قومي شخصي شخصية ميلاد جنسية وظيفة عمل شركة شركات مؤسسة ادارة مدير رئيس مجلس وزارة وزير هيئة جهاز مكتب فرع بنك مصرف تقرير خطاب طلب قرار عقد اتفاق بيان بيانات جدول كشف قائمة نوع عدد كمية سعر قيمة مبلغ اجمالي صافي مجموع خصم ضريبة ضرائب رصيد دفع قبض صرف ايراد ايرادات مصروف مصروفات حوافز مرتب مرتبات تامين تامينات ملاحظات ملاحظة توقيع ختم مستلم تسليم استلام فاتورة عميل مورد صنف وحدة مخزن مخازن مشتريات مبيعات دائن مدين قيد يومية ميزانية مالية محاسب مراجع نقدي شيك تحويل جنيه دولار يورو فقط لا غير من الى على في عن مع بعد قبل بين كل بعض غير هذا هذه ذلك التي الذي كان كانت يكون تكون تم يتم قد كما حيث حتى اذا عند كيف متى اين لماذا ماذا هل نعم جديد جديدة قديم كبير صغير حسن جيد جيدة ممتاز مقبول ناجح راسب غائب حاضر سيد سيدة استاذ دكتور مهندس شكرا تحية احترام سلام رحمة بركاته`).split(/\s+/).map(HZ)),
  ALT=c=>['بتثنيئ','جحخ','دذ','رز','سش','صض','طظ','عغ','فق'].find(s=>s.includes(c))||c;
function respell(f){if(!f?.words)return;const bare=w=>w.replace(/[\ue000\ue001\u2047]/g,''),doubt=q=>q.cut||/[\ue000\u2047]/.test(q.w.t),page=new Set;
  for(const q of f.words)if(!doubt(q))for(const w of q.w.t.match(/[\u0621-\u064a]{4,}/g)||[])page.add(HZ(w));
  const known=(w,sure)=>{const h=HZ(w);if(!sure&&page.has(h)||COMMON.has(h))return true;const m=/^(?:[وفبكل]?ال|لل|[وفبل])(.{3,})$/.exec(h);return!!m&&COMMON.has(m[1])};
  for(const q of f.words){const sure=!doubt(q),raw=bare(q.w.t),m=/^([^\u0621-\u064a]*)([\u0621-\u064a]{4,12})([^\u0621-\u064a]*)$/.exec(raw);if(!m||known(m[2],sure))continue;
    // كل الأشكال اللي بتفرق في نقط حرف أو حرفين
    const w=[...m[2]],out=new Set;const go=(i,n,a)=>{if(i===w.length){if(n<2){const v=a.join('');if(known(v,sure))out.add(v)}return}for(const c of ALT(w[i])){if(c!==w[i]&&!n)continue;go(i+1,n-(c!==w[i]),[...a,c])}};go(0,2,[]);if(!out.size)continue;
    const fs=f.length?f.map(e=>e.n):['Arial'],see=t=>{const c=cropOf(f.D,f.W,f.H,{...q,t:m[1]+t+m[3]});return c?Math.max(...fs.flatMap(n=>[likeness(c,n,400),likeness(c,n,700)])):-9},own=see(m[2]),R=[...out].map(v=>[v,see(v)]).sort((a,b)=>b[1]-a[1]);
    if(self.PICDBG)console.log('ref spell',m[2],own.toFixed(3),R.map(r=>r[0]+' '+r[1].toFixed(3)).join(' | '));
    if(R[0][1]>=(sure?Math.max(.6,own-.001):own-.005)&&(R.length<2||R[0][1]-R[1][1]>.004)){q.w.t='\ue000'+m[1]+R[0][0]+m[3]+'\ue001'}}}
async function picture({L,WH:[W,H],img,clean,boxes,base,eye,probe,faces=[]}){
  const load=s=>new Promise(r=>{const i=new Image;i.onload=()=>r(i);i.onerror=()=>r(null);i.src=s}),im=await load(img),ci=await load(clean),bi=base==='white'?null:await load(base);if(!im||!ci)return null;
  const cv=document.createElement('canvas');cv.width=W;cv.height=H;const cx=cv.getContext('2d',{willReadFrequently:true});cx.fillStyle='#fff';cx.fillRect(0,0,W,H);cx.imageSmoothingQuality='high';cx.drawImage(ci,0,0,W,H);const D=cx.getImageData(0,0,W,H).data;
  // سطر معدّي على حرف مربع = كلام كل مربع لوحده
  const BX=boxes.map(b=>({x0:b.x0*W,x1:b.x1*W,y0:b.y0*H,y1:b.y1*H}));L=L.flatMap(l=>{const y=(l.b.y0+l.b.y1)/2,ed=BX.filter(b=>y>b.y0&&y<b.y1).flatMap(b=>[b.x0,b.x1]),g=new Map;for(const w of l.w){const m=(w.x0+w.x1)/2,k=ed.filter(e=>e<m).length+','+Math.max(-1,...ed.filter(e=>e<m));g.get(k)?.push(w)||g.set(k,[w])}return[...g.values()].map(w=>({...l,w}))});
  // الصفحة A4، والصورة بعرضها
  const wide=W>H*1.1,PW=wide?841.9:595.3,PH=wide?595.3:841.9,k=Math.min(PW/W,PH/H),ox=(PW-W*k)/2,items=[],un=[];mc||=document.createElement('canvas').getContext('2d');
  const words=[],lines=[],crops=[],pen=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
  // رقم لازق في كلمة = حاجتين، كل واحدة بمكانها. وحرف لوحده أو علامة = حتة من الرسمة، بتفضل زي ماهي
  const parts=w=>{const c=w.t.replace(/[\ue000\ue001]/g,''),m=/^([\d\u0660-\u0669]+)([\u0621-\u064a]{3,})$/.exec(c)||/^([\u0621-\u064a]{3,})([\d\u0660-\u0669]+)$/.exec(c);if(!m)return[w];const f=(w.x1-w.x0)*m[1].length/c.length,k=c===w.t?'':'\ue000';return[{...w,t:k+m[1],x0:w.x1-f},{...w,t:k+m[2],x1:w.x1-f}]};
  L=L.map(l=>({...l,w:l.w.flatMap(parts).map(w=>/^\ue000?[.,،:'`]+[\d\u0660-\u0669]+\ue001?$/.test(w.t)?{...w,t:w.t.replace(/[.,،:'`]/g,'')}:w)})).filter(l=>/\p{N}|\p{L}{2}/u.test(l.w.map(w=>w.t).join('')));
  // كلام بعيد عن بعضه في نفس السطر: كل حتة بخطها
  if(faces.length)L=L.flatMap(l=>{const h=(l.b.y1-l.b.y0)*1.3,g=[];for(const w of [...l.w].sort((a,b)=>a.x0-b.x0)){const p=g.at(-1);if(p&&w.x0-Math.max(...p.map(q=>q.x1))<h)p.push(w);else g.push([w])}return g.map(w=>({...l,w}))}).filter(l=>/\p{N}|\p{L}{2}/u.test(l.w.map(w=>w.t).join('')));
  const cover=faces.reduce((a,f)=>a+f.part,0);
  for(const l of L){let y0=Math.max(0,Math.floor(l.b.y0)),y1=Math.min(H,Math.ceil(l.b.y1));const N0=y1-y0,ws=[...l.w].filter(w=>w.x1>w.x0).sort((a,b)=>a.x0-b.x0);if(N0<4||!ws.length)continue;
    const mm=(ws[0].x0+ws.at(-1).x1)/2,yy0=(y0+y1)/2,ed=BX.filter(b=>yy0>b.y0&&yy0<b.y1).flatMap(b=>[b.x0,b.x1]),X0=Math.max(0,Math.floor(Math.max(ws[0].x0-N0*.4,...ed.filter(e=>e<mm).map(e=>e+2)))),X1=Math.min(W,Math.ceil(Math.min(Math.max(...ws.map(w=>w.x1))+N0*.4,...ed.filter(e=>e>mm).map(e=>e-2)))),bn={};let bg=0,bt=0;for(let y=y0;y<y1;y++)for(let x=X0;x<X1;x+=2){const o=(y*W+x)*4,q=(D[o]>>3)*1024+(D[o+1]>>3)*32+(D[o+2]>>3);if((bn[q]=(bn[q]||0)+1)>bt){bt=bn[q];bg=o}}
    const C=[D[bg],D[bg+1],D[bg+2]],hit=(x,y,m)=>{const o=(y*W+x)*4;return Math.abs(D[o]-C[0])+Math.abs(D[o+1]-C[1])+Math.abs(D[o+2]-C[2])>m};
    // صندوق القراية قاطع الحروف من فوق أو تحت: بيتمد لحد ما الحبر يخلص
    {const any=y=>{for(let x=Math.max(X0,Math.floor(ws[0].x0));x<Math.min(X1,ws.at(-1).x1);x++)if(hit(x,y,60))return true;return false},max=N0*.4|0;let a=y0,z=y1;while(a>0&&y0-a<max&&any(a))a--;while(z<H&&z-y1<max&&any(z-1))z++;if(y0-a<max)y0=a;if(z-y1<max)y1=z;const bx=BX.filter(b=>yy0>b.y0&&yy0<b.y1&&mm>b.x0&&mm<b.x1).sort((p,q)=>(p.y1-p.y0)-(q.y1-q.y0))[0];if(bx){y0=Math.max(y0,Math.ceil(bx.y0+3));y1=Math.min(y1,Math.floor(bx.y1-3))}}const N=y1-y0;if(N<4)continue;
    // صفوف الخطوط (سادة أو منقّطة بعرض السطر) مش من الكلام
    const row=[];for(let y=y0;y<y1;y++){let n=0,bins=new Set;for(let x=X0;x<X1;x++)if(hit(x,y,40)){n++;bins.add((x-X0)*24/(X1-X0)|0)}row.push({n,b:bins.size})}
    const line=new Set;for(let i=0;i<N;){if(!row[i].n){i++;continue}let j=i;while(j<N&&row[j].n)j++;if(j-i<=Math.max(3,N*.13)&&row.slice(i,j).some(r=>r.b>=20)&&(i>N*.6||j<N*.4))for(let y=i;y<j;y++)line.add(y0+y);i=j}
    // قطع الحبر بالعرض، وكل قطعة لأقرب كلمة. عمود مليان بطول السطر = حرف مربع
    const col=[];for(let x=X0;x<X1;x++){let n=0,a=1e9,z=-1;for(let y=y0;y<y1;y++)if(!line.has(y)&&hit(x,y,60)){n++;a=Math.min(a,y);z=y}col.push(n>=(N-line.size)*.93?null:n?[a,z]:0)}
    const B=ws.map(w=>({w,r:[],x0:1e9,x1:-1,y0:1e9,y1:-1}));for(let i=0;i<col.length;){if(!col[i]){i++;continue}let j=i,a=1e9,z=-1;while(j<col.length&&col[j]){a=Math.min(a,col[j][0]);z=Math.max(z,col[j][1]);j++}
      if((!i&&ed.some(e=>Math.abs(e+2-X0)<2))||(j===col.length&&ed.some(e=>Math.abs(e-2-X1)<2))||BX.some(b=>yy0>b.y0&&yy0<b.y1&&b.y1-b.y0<N*3&&(X0+j<b.x0+(b.y1-b.y0)*.5||X0+i>b.x1-(b.y1-b.y0)*.5)&&(a<=y0+1||z>=y1-2)&&z-a<N*.45)){i=j;continue}// ركن المربع المدوّر
      const p=X0+i,q=X0+j,far=w=>Math.max(w.x0-q,p-w.x1,-Math.min(q,w.x1)+Math.max(p,w.x0)),b=[...B].sort((u,v)=>far(u.w)-far(v.w))[0];
      if(far(b.w)<N*.35){const in2=B.filter(u=>Math.min(q,u.w.x1)-Math.max(p,u.w.x0)>(u.w.x1-u.w.x0)*.6);if(in2.length>1){for(const u of in2){u.x0=Math.min(u.x0,Math.max(p,u.w.x0));u.x1=Math.max(u.x1,Math.min(q,u.w.x1));u.y0=Math.min(u.y0,a);u.y1=Math.max(u.y1,z+1)}}else{b.r.push([p,q,a,z+1]);b.x0=Math.min(b.x0,p);b.x1=Math.max(b.x1,q);b.y0=Math.min(b.y0,a);b.y1=Math.max(b.y1,z+1)}}i=j}
    // حبر برّه مكان الكلمة وبينه وبينها مسافة = رقم ماتقراش جنبها: بيفضل ظاهر من الصورة
    {const Z=Math.max(...B.map(b=>b.y1))-Math.min(...B.map(b=>b.y0));for(const b of B){const c=b.w.t.replace(/[\ue000\ue001\u2047]/g,'');if(/^[\d\u0660-\u0669]+$/.test(c))continue;mc.font='400 100px Arial';const m=mc.measureText(c),z=Z/Math.max(.6,(m.actualBoundingBoxAscent+m.actualBoundingBoxDescent)/100),ex=m.width/100*z;
      for(const e of [0,1])while(b.r.length>1){const f=e?b.r.at(-1):b.r[0],g=e?f[0]-b.r.at(-2)[1]:b.r[1][0]-f[1],out=e?(f[0]+f[1])/2-b.w.x1:b.w.x0-(f[0]+f[1])/2,rest=e?b.r.at(-2)[1]-b.x0:b.x1-b.r[1][0];if(self.PICDBG&&g>z*.12)console.log('ref cut?',c,'gap',(g/z).toFixed(2),'out',(out/z).toFixed(2),'rest',(rest/ex).toFixed(2));if(g<z*.14||out<z*.05||f[1]-f[0]>z*.8||rest<ex*.7)break;e?b.r.pop():b.r.shift();b.x0=b.r[0][0];b.x1=b.r.at(-1)[1];b.y0=Math.min(...b.r.map(r=>r[2]));b.y1=Math.max(...b.r.map(r=>r[3]));b.cut=1}}}
    const ok=B.filter(b=>b.x1>b.x0&&!/[\u2047\ufdf0-\ufdfd]/.test(b.w.t)&&!(/\d/.test(b.w.t)&&/[\u0660-\u0669]/.test(b.w.t))// أيقونة اتقرت حروف
      &&/[\p{L}\p{N}\p{P}]/u.test(b.w.t));if(probe){for(const b of ok)crops.push({cut:b.cut,w:b.w,t:b.w.t,x0:b.x0,x1:b.x1,y0:b.y0,y1:b.y1});continue}if(!ok.length)continue;
    const e0=Math.min(...ok.map(b=>b.y0)),e1=Math.max(...ok.map(b=>b.y1)),LT=s=>s.replace(/[\u0660-\u0669]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d));
    // الأرقام بتتراجع على شكل كل رقم: القرايتين متفقتين = تمام، مختلفتين = القراية من الشكل ومتعلّمة أصفر
    const s=ok.map(b=>{const c=b.w.t.replace(/[\ue000\ue001]/g,'');if(!eye||!/^[\d\u0660-\u0669]+$/.test(c))return c;const pad=N*.12+5,v=eye(cx,[b.x0-pad,b.y0-pad,b.x1+pad,b.y1+pad],N,/\d/.test(c)),a=LT(c);if(self.PICDBG)console.log('ref num',c,JSON.stringify(v),b.w.t);if(!v)return c;if(v.s===a){b.ok=v.c>.9;return c}b.odd=1;if(v.c<.97||v.s.length<a.length)return c;return/\d/.test(c)?v.s:v.s.replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d])});if(s.join('').length<3&&ok.some(b=>!b.ok&&(b.odd||/\ue000/.test(b.w.t))))continue;// حرف أو رقم لوحده ومش متأكدين منه: بيفضل صورة
    // خط السطر ده وتقله
    let F='Arial',WT=0;if(faces.length){const qs=ok.map((b,i)=>/[\p{L}\p{N}]/u.test(s[i])&&cropOf(D,W,H,{...b,t:s[i]})).filter(Boolean),n=qs.reduce((a,q)=>a+q.w,0),R=[];if(n)for(const f of faces)for(const w of [400,700])R.push([qs.reduce((a,q)=>a+likeness(q,f.n,w)*q.w,0)/n+(w<500?.015:0),f.n,w]);R.sort((a,b)=>b[0]-a[0]);if(R[0]?.[0]>(s.join('').length<4?.45:.58)){F=R[0][1];WT=R[0][2];const o=R.find(r=>r[1]===F&&r[2]!==WT);if(R[0][0]-o[0]<.03)WT=-WT}else if(cover>.6)F=R[0]?.[0]>.2?R[0][1]:faces[0].n;if(self.PICDBG)console.log('ref font',s.join(' '),F,WT,R[0]?.[0].toFixed(2))}
    const FT=`${Math.abs(WT)||400} 100px "${F}"`;mc.font=FT;const m=mc.measureText(s.join(' ')),asc=m.actualBoundingBoxAscent/100,dsc=m.actualBoundingBoxDescent/100,byH=(e1-e0)/Math.max(.3,asc+dsc),wd=s.map((q,i)=>q.length>1?(ok[i].x1-ok[i].x0)/mc.measureText(q).width*100:0).filter(Boolean).sort((a,b)=>a-b),own=F!=='Arial'&&WT,inkW=q=>{const m=mc.measureText(q);return m.actualBoundingBoxLeft+m.actualBoundingBoxRight},wi=own?s.map((q,i)=>q.length>1?(ok[i].x1-ok[i].x0)/inkW(q)*100:0).filter(Boolean).sort((a,b)=>a-b):wd,byW=wi.length?wi[wi.length>>1]:byH,px=Math.max(byH*(s.join('').length>5?.6:.8),Math.min(byH*1.15,byW)),y=(e0+asc*px+e1-dsc*px)/2;
    // خلفية سادة حوالين السطر = المسح بلونها
    let out=0,tot=0;for(const b of ok)for(let x=b.x0;x<b.x1;x+=2)for(const v of [b.y0-2,b.y1+1])if(v>=0&&v<H&&!line.has(v)){tot++;if(hit(x,v,30))out++}const flat=out<tot*.2;
    // كمية الحبر مقارنة بنفس الكلام بخط عادي: منها بيتعرف التقيل
    let ink=0,mx=1;for(const b of ok)for(let y=b.y0;y<b.y1;y++)for(let x=b.x0;x<b.x1;x++){const o=(y*W+x)*4,d=Math.abs(D[o]-C[0])+Math.abs(D[o+1]-C[1])+Math.abs(D[o+2]-C[2]);if(d>24){ink+=d;mx=Math.max(mx,d)}}
    {const q=pen.canvas,tx=s.join(' '),Z=Math.max(6,Math.min(px,60));q.height=Math.ceil(Z*2.4);const sum=w=>{mc.font=`${w} ${Z}px "${F}"`;q.width=Math.ceil(mc.measureText(tx).width+8);const c=pen;c.font=`${w} ${Z}px "${F}"`;c.fillText(tx,4,Z*1.5);const a=c.getImageData(0,0,q.width,q.height).data;let r=0;for(let i=3;i<a.length;i+=4)r+=a[i];return r},r=sum(400);if(WT<0){const h=ink/mx/(px/Z)**2*255;WT=h*h>r*sum(700)*1.08?700:400}lines.push({px,x0:ok[0].x0,x1:ok.at(-1).x1,h:ink/mx/(r/255*(px/Z)**2||1),n:s.join('').length,F,WT,own,at:items.length,to:0,ar:rtlOf(tx),tx})}
    mc.font=FT;ok.forEach((b,i)=>{const str=rtlOf(s[i])?logical([...s[i]],true).replace(/[()[\]{}<>«»]/g,c=>MIRROR[c]||c):s[i],mt=own&&mc.measureText(s[i]),x=ox+(b.x0+(mt?mt.actualBoundingBoxLeft*px/100:0))*k,yy=y*k;items.push({str,transform:[px*k,0,0,-px*k,x,yy],width:(mt?mt.width*px/100:b.x1-b.x0)*k,height:px*k,fontName:'f'});if(i<ok.length-1){const g=ok[i+1].x0-b.x1;if(g<px*.8)items.push({str:' ',transform:[px*k,0,0,-px*k,ox+b.x1*k,yy],width:Math.max(.03*px,g)*k,height:px*k,fontName:'f'})}
      words.push({x,y:yy,x0:ox+(b.x0-1.5)*k,x1:ox+(b.x1+1.5)*k,y0:(b.y0-1.5)*k,y1:(b.y1+1.5)*k,bg:flat&&C});if(b.cut||!b.ok&&(b.odd||/\ue000/.test(b.w.t)))un.push({t:s[i],x:ox+(b.x0+b.x1)/2*k,y:(y-px*.3)*k})})}
  if(probe)return{words:crops,D};
  // سطور تحت بعض بنفس المقاس والمحاذاة تخانتها واحدة
  for(const l of lines)l.g=lines.filter(o=>Math.abs(o.px-l.px)<l.px*.25&&o.n>3===l.n>3&&Math.min(Math.abs(o.x0-l.x0),Math.abs(o.x1-l.x1),Math.abs(o.x0+o.x1-l.x0-l.x1)/2)<l.px*.35);for(const l of lines)if(l.g.length>2)l.h2=l.g.map(o=>o.h).sort((a,b)=>a-b)[l.g.length>>1];for(const l of lines)l.h=l.h2??l.h;
  // نفس العمود: الخط والتقل اللي كاسب فيه، عشان رقم صغير لوحده مايشذّش
  {const N=lines.map(l=>{if(l.g.length<3||l.n>7)return null;const c={};for(const o of l.g)if(o.WT)c[o.F+'|'+o.WT]=(c[o.F+'|'+o.WT]||0)+1;const b=Object.entries(c).sort((a,b)=>b[1]-a[1])[0];return b&&b[1]>=l.g.length*.55?b[0].split('|'):null});lines.forEach((l,i)=>{if(N[i]){l.F=N[i][0];l.WT=+N[i][1]}})}
  {const S=lines.filter(l=>l.n>3&&!l.WT).sort((a,b)=>a.h-b.h),T=S.reduce((s,l)=>s+l.n,0);let a=0,ref=1;for(const l of S){a+=l.n;ref=l.h;if(a>T*.3)break}if(self.PICDBG)console.log('ref',ref,lines.map(l=>l.h.toFixed(2)+' '+l.tx).join('\n'));lines.forEach((l,i)=>{const b=l.WT?l.WT>500:l.h>ref*1.24;for(let k=l.at;k<(lines[i+1]?.at??items.length);k++)items[k].fontName=l.F+(b?'-Bold':'')})}
  const draw=i=>(x,K)=>{if(i){x.imageSmoothingQuality='high';x.drawImage(i,ox*K,0,W*k*K,H*k*K)}},pg={getViewport:({scale})=>({width:PW,height:PH,scale,transform:[1,0,0,1,0,0]}),getTextContent:async()=>({items}),getOperatorList:async()=>({fnArray:[],argsArray:[]}),commonObjs:{get:n=>({name:n})},render:o=>({promise:Promise.resolve(draw(im)(o.canvasContext,o.viewport.scale))}),bare:draw(bi||im),words};
  const r=await fromText(pg,'page');if(!r)return null;
  // اللي المحرك مش متأكد منه بيفضل متعلّم أصفر في مكانه
  const mark=(s,t)=>{let i=-1;while((i=s.indexOf(t,i+1))>=0)if(!/[\p{L}\p{N}\ue000]/u.test(s[i-1]||' ')&&!/[\p{L}\p{N}\ue001]/u.test(s[i+t.length]||' '))return s.slice(0,i)+'\ue000'+t+'\ue001'+s.slice(i+t.length);return null};
  for(const u of un){const b=r.blocks.filter(b=>u.y>b.top-3&&u.y<b.bot+3&&u.x>b.X0-3&&u.x<b.X1+3).sort((p,q)=>(p.bot-p.top)-(q.bot-q.top))[0];if(!b)continue;const core=punct(fixText(u.t)).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu,'');if(!core)continue;
    if(b.t!=='table'){b.text=mark(b.text,core)??(/\ue000/.test(b.text)?b.text:'\ue000'+b.text+'\ue001');continue}
    let y=b.top,i=0;while(i<b.h.length-1&&u.y>y+b.h[i])y+=b.h[i++];const w=b.rtl?[...b.w].reverse():b.w;let x=b.X0,j=0;while(j<w.length-1&&u.x>x+w[j])x+=w[j++];if(b.rtl)j=w.length-1-j;const c=b.rows[i]?.[j];if(c)b.rows[i][j]=mark(c,core)??(/\ue000/.test(c)?c:'\ue000'+c+'\ue001')}
  return r}
self.PdfLayout={faceOf,respell,OPEN,fontFile,picture,design,oddNums,math,tidy,known:x=>{const w=String(x).match(/[\u0621-\u064a]{3,}/g);return!!w&&w.every(q=>HK.has(HZ(q)))},scanSheet,read:fromText,sheet:pg=>fromText(pg,'sheet'),page:pg=>fromText(pg,'page'),group,rtlOf,punct,fixText};
})();
