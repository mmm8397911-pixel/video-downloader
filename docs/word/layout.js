// قراءة ملف PDF مكتوب بالكمبيوتر: الكلام بمكانه → عناوين وفقرات وجداول (مشترك بين «PDF إلى Word» و«صورة إلى إكسل»)
(()=>{
// ---- قراءة الكلام من ملف PDF مكتوب بالكمبيوتر ----
const AR=/[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufefc]/,ARg=new RegExp(AR.source,'g'),LAT=/[A-Za-z\u00c0-\u024f]/g,MARK=/^[\u064b-\u065f\u0670\u06d6-\u06ed]+$/;
const kind=s=>/[A-Za-z0-9\u00c0-\u024f\u0660-\u0669\u06f0-\u06f9]/.test(s)?'L':AR.test(s)?'R':'N';
const rtlOf=s=>{const a=(s.match(ARg)||[]).length,l=(s.match(LAT)||[]).length;return a>0&&a>=l*.3};
// السطر في ملف PDF متخزن بالترتيب اللي بيتشاف بيه، فبنرجّعه لترتيب القراية
function logical(parts,rtl){
  // الكلام جاي بترتيب ظهوره على الصفحة (من الشمال لليمين)، حرف حرف
  const vis=parts.flatMap(s=>s.length>1?[...s]:[s]),out=rtl?vis.reverse():vis;
  // نوع كل حرف: L إنجليزي، E رقم، R عربي، C فاصل بين الأرقام، N مسافة أو علامة
  const ty=out.map(s=>/[A-Za-z\u00c0-\u024f]/.test(s)?'L':/[0-9\u0660-\u0669\u06f0-\u06f9]/.test(s)?'E':AR.test(s)?'R':/^[.,٫٬/:]$/.test(s)?'C':'N');
  const n=out.length;
  if(rtl){let last='R';for(let i=0;i<n;i++){if(ty[i]==='E'&&last==='L')ty[i]='L';if(ty[i]==='L'||ty[i]==='R')last=ty[i]}
    const runs=[];for(let i=0;i<n;){const t0=ty[i];if(t0!=='L'&&t0!=='E'){i++;continue}let k=i;
      if(t0==='L'){let j=i;while(j+1<n&&ty[j+1]!=='R'&&ty[j+1]!=='E'){j++;if(ty[j]==='L')k=j}}
      else for(;;){if(k+1<n&&ty[k+1]==='E')k++;else if(k+2<n&&(ty[k+1]==='C'||out[k+1]==='-')&&ty[k+2]==='E')k+=2;else break}
      runs.push([i,k]);i=k+1}
    for(const [i,k] of runs)out.splice(i,k-i+1,...out.slice(i,k+1).reverse())}
  else for(let i=0;i<n;){if(ty[i]!=='R'){i++;continue}let j=i,k=i;while(j+1<n&&ty[j+1]!=='L'){j++;if(ty[j]==='R')k=j}out.splice(i,k-i+1,...out.slice(i,k+1).reverse());i=k+1}
  return out.join('').normalize('NFKC')}
// علامة الترقيم اللي في آخر الجملة بتظهر في أول السطر لما اتجاه الصفحة عكس اتجاه الجملة
const punct=s=>{const m=/^(\ue000?)([.،,:;؛!?؟]+)\s*(\S.*)$/s.exec(s);return m&&!/^[.]{2,}/.test(m[2])?m[1]+m[3]+m[2]:s};
const MIRROR={'(':')',')':'(','[':']',']':'[','{':'}','}':'{','<':'>','>':'<','«':'»','»':'«'};
const fixText=s=>s.replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,'').replace(/\u00a0/g,' ').replace(/[ \t]+/g,' ').replace(/ ([،.,:؛!?؟)\]»])/g,'$1').replace(/([(\[«]) /g,'$1').trim();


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
let mc=null;const spot=(s,f)=>{mc||=document.createElement('canvas').getContext('2d');mc.font='100px Arial';const ch=[...s],W=ch.map(c=>mc.measureText(c).width),T=W.reduce((a,b)=>a+b,0)||1;let acc=0,best=0,bd=1e9;for(let k=0;k<=ch.length;k++){const d=Math.abs(acc/T-f);if(d<bd){bd=d;best=k}acc+=W[k]||0}return ch.slice(0,best).join('').length};

// ---- شيت إكسل بنفس شكل الورقة: نفس عرض الأعمدة وارتفاع الصفوف والخط والمحاذاة ----
function lineText(it){const s=[...it].sort((p,q)=>p.x-q.x),ss=[];s.forEach((i,k)=>{const p=s[k-1];if(p&&i.x-(p.x+p.w)>i.h*.18&&p.s.trim()&&i.s.trim()&&!/\s$/.test(p.s)&&!/^\s/.test(i.s))ss.push(' ');ss.push(i.s)});const raw=ss.join(''),rtl=rtlOf(raw.normalize('NFKC'));let x=punct(fixText(logical(ss,rtl)));if(rtl)x=x.replace(/[()[\]{}<>«»]/g,ch=>MIRROR[ch]||ch);return x}
const lineGroups=it=>{const ls=[];for(const i of [...it].sort((p,q)=>p.y-q.y)){let l=ls.find(l=>Math.abs(l.y-i.y)<Math.max(i.h,l.h,4)*.45);if(!l)ls.push(l={y:i.y,h:i.h,it:[]});l.it.push(i);if(i.s.trim()&&i.h>l.h)l.h=i.h}return ls.sort((p,q)=>p.y-q.y)};
const lookOf=(it,x0,x1)=>{const v=it.filter(i=>i.s.trim());if(!v.length)return null;const hs=v.map(i=>i.h).sort((a,b)=>a-b),sz=Math.round(hs[hs.length>>1]*2)/2,l=Math.min(...v.map(i=>i.x)),r=Math.max(...v.map(i=>i.x+i.w)),w=x1-x0,mid=(l+r)/2-(x0+x1)/2;
  const f={};for(const i of v)f[i.fn]=(f[i.fn]||0)+1;return{b:v.every(i=>i.b),sz:Math.max(6,Math.min(40,sz)),f:Object.entries(f).sort((a,b)=>b[1]-a[1])[0][0],al:Math.abs(mid)<w*.12?'center':mid>0?'right':'left'}};
function sheetOf(its,grids,W,H){
  const g=grids.sort((a,b)=>(b.x1-b.x0)*(b.y1-b.y0)-(a.x1-a.x0)*(a.y1-a.y0))[0];if(!g||g.xs.length<3)return null;
  const xs=g.xs,C=xs.length-1,colOf=x=>{for(let c=0;c<C;c++)if(x<xs[c+1])return c;return C-1};
  const inG=i=>{const x=i.x+i.w/2,y=i.y-i.h*.3;return x>g.x0&&x<g.x1&&y>g.y0&&y<g.y1},inside=its.filter(inG),outside=its.filter(i=>!inG(i));
  const rows=[],look=[],heights=[],merges=[],border=[];
  const addLine=l=>{const r=rows.length,row=Array(C).fill(''),lk=Array(C).fill(null);
    // قطع السطر: الكلام اللي بينه مسافة كبيرة
    const s=l.it.filter(i=>i.s.trim()||1).sort((p,q)=>p.x-q.x),segs=[];let cur=[];for(const i of s){const p=cur.filter(q=>q.s.trim()).at(-1);if(p&&i.s.trim()&&i.x-(p.x+p.w)>l.h*1.6){segs.push(cur);cur=[]}cur.push(i)}if(cur.length)segs.push(cur);
    const real=segs.filter(q=>q.some(i=>i.s.trim()));
    if(real.length===1){const q=real[0],k=lookOf(q,g.x0,g.x1);row[0]=lineText(q);lk[0]=k;merges.push([r,0,r,C-1])}
    else{// كل جزء من السطر ياخد الأعمدة الأقرب له، ويتدمجوا عشان الكلام ما يتكسرش
      const mid=q=>(Math.min(...q.map(i=>i.x))+Math.max(...q.map(i=>i.x+i.w)))/2,M=real.map(mid),own=Array.from({length:C},(_,c)=>{const x=(xs[c]+xs[c+1])/2;let k=0;M.forEach((m,j)=>{if(Math.abs(m-x)<Math.abs(M[k]-x))k=j});return k});
      real.forEach((q,j)=>{let cs=own.map((o,c)=>o===j?c:-1).filter(c=>c>=0);if(!cs.length)cs=[colOf(M[j])];const c0=cs[0],c1=cs.at(-1),x=lineText(q);row[c0]=row[c0]?row[c0]+' '+x:x;lk[c0]=lookOf(q,xs[c0],xs[c1+1]);if(c1>c0)merges.push([r,c0,r,c1])})}
    rows.push(row);look.push(lk);heights.push(Math.max(14,l.h*1.55))};
  const before=lineGroups(outside.filter(i=>i.y<g.y0+2)),after=lineGroups(outside.filter(i=>i.y>=g.y0+2));
  let py=null;const gap=l=>{if(py!=null&&l.y-py>l.h*2.6){rows.push(Array(C).fill(''));look.push(Array(C).fill(null));heights.push(Math.min(30,(l.y-py)-l.h*1.5))}py=l.y};
  for(const l of before){gap(l);addLine(l)}
  // الجدول نفسه: كل خانة بمكانها ودمجها
  const R0=rows.length,Rn=g.ys.length-1,box=Array.from({length:Rn},()=>Array.from({length:C},()=>[]));
  const inR=y=>{for(let r=0;r<Rn;r++)if(y>=g.ys[r]-1&&y<=g.ys[r+1]+1)return r;return -1};
  for(const i of inside){const r=inR(i.y-i.h*.3),c=colOf(i.x+i.w/2);if(r>=0)box[r][c].push(i)}
  const hasV=(x,y0,y1)=>g.V.some(v=>Math.abs(v.x-x)<2.5&&v.y0<=y0+2&&v.y1>=y1-2),hasH=(y,x0,x1)=>g.H.some(h=>Math.abs(h.y-y)<2.5&&h.x0<=x0+2&&h.x1>=x1-2),own=Array.from({length:Rn},()=>Array(C).fill(null));
  for(let r=0;r<Rn;r++){rows.push(Array(C).fill(''));look.push(Array(C).fill(null));heights.push(Math.max(12,g.ys[r+1]-g.ys[r]))}
  for(let r=0;r<Rn;r++)for(let c=0;c<C;c++){border.push([R0+r,c]);if(own[r][c])continue;let c2=c;while(c2+1<C&&!hasV(xs[c2+1],g.ys[r],g.ys[r+1]))c2++;let r2=r;while(r2+1<Rn&&!hasH(g.ys[r2+1],xs[c],xs[c2+1]))r2++;
    const it=[];for(let a=r;a<=r2;a++)for(let b=c;b<=c2;b++){own[a][b]=1;it.push(...box[a][b])}if(r2>r||c2>c)merges.push([R0+r,c,R0+r2,c2]);
    if(it.length){rows[R0+r][c]=lineGroups(it).map(l=>lineText(l.it)).join('\n');look[R0+r][c]=lookOf(it,xs[c],xs[c2+1])}}
  py=null;for(const l of after){if(py==null){py=g.y1}gap(l);addLine(l)}
  const all=rows.flat().filter(Boolean),rtl=all.filter(x=>rtlOf(x)).length*2>=all.length;
  let widths=xs.slice(1).map((x,c)=>x-xs[c]);
  if(rtl){const f=a=>[...a].reverse();for(let i=0;i<rows.length;i++){rows[i]=f(rows[i]);look[i]=f(look[i])}widths=f(widths);for(const m of merges){const [a,b,c,d]=m;m[1]=C-1-d;m[3]=C-1-b}for(const q of border)q[1]=C-1-q[1]}
  // شكل الخلية المدموجة بيتحط في أول خانة فيها
  for(const [a,b,c,d] of merges)if(!look[a][b])for(let r=a;r<=c&&!look[a][b];r++)for(let k=b;k<=d;k++)if(look[r][k]){look[a][b]=look[r][k];break}
  return{rtl,rows,look,heights,widths,merges,border}}
async function fromText(pg,mode){
  const vp=pg.getViewport({scale:1}),W=vp.width,H=vp.height;
  const tc=await pg.getTextContent({disableNormalization:true});await pg.getOperatorList().catch(()=>{});
  const boldOf=n=>{try{const f=pg.commonObjs.get(n);return /bold|black|heavy|semibold|demi/i.test((f?.name||'')+(f?.fallbackName||''))||(f?.bold)}catch{return false}};
  const bc={},fn={};const nameOf=n=>{try{const f=pg.commonObjs.get(n),s=(f?.name||'').replace(/^[A-Z]{6}\+/,'');return /times/i.test(s)?'Times New Roman':/tahoma/i.test(s)?'Tahoma':/calibri/i.test(s)?'Calibri':/simplified/i.test(s)?'Simplified Arabic':/traditional/i.test(s)?'Traditional Arabic':/courier/i.test(s)?'Courier New':/verdana/i.test(s)?'Verdana':'Arial'}catch{return 'Arial'}};
  // كل جزء: مكانه على الصفحة (بنقلب المحور الرأسي عشان فوق = صفر)
  let its=[];for(const i of tc.items){if(!('str' in i)||!i.str)continue;const [a,b,c,d,e,f]=pdfjsLib.Util.transform(vp.transform,i.transform);
    if(Math.abs(b)>Math.abs(a)*.2&&Math.abs(a)>0)continue;// كلام مايل أو بالطول
    const h=Math.hypot(c,d)||i.height||0;its.push({s:i.str,x:e,y:f,w:i.width,h,b:bc[i.fontName]??=boldOf(i.fontName),fn:fn[i.fontName]??=nameOf(i.fontName)})}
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
  // الجداول المرسومة بخطوط: كل كلمة في خانتها
  const tabs=[];try{for(const g of await rulings(pg,vp)){const inside=its.filter(i=>{const x=i.x+i.w/2,y=i.y-i.h*.3;return x>g.x0&&x<g.x1&&y>g.y0&&y<g.y1});if(!inside.length)continue;const t=gridTable(g,inside,true);if(t.rows.length&&t.rows[0].length>=2){tabs.push(t);its=its.filter(i=>!inside.includes(i))}}}catch(e){console.warn(e)}
  // تجميع السطور
  const L=[];for(const i of [...its].sort((p,q)=>p.y-q.y)){const h=i.h||0;let l=L.find(l=>Math.abs(l.y-i.y)<Math.max(h,l.h,4)*.45);if(!l){if(!i.s.trim())continue;L.push(l={y:i.y,h,it:[]})}l.it.push(i);if(i.s.trim()&&h>l.h)l.h=h}
  L.sort((p,q)=>p.y-q.y);
  const lines=[];for(const l of L){const it=l.it.sort((p,q)=>p.x-q.x),h=l.h||10;let seg=[],segs=[];const push=()=>{if(seg.some(i=>i.s.trim()))segs.push(seg);seg=[]};
    for(const [k,i] of it.entries()){const p=it[k-1];if(p){const gap=i.x-(p.x+p.w);if(gap>h*.85&&i.s.trim()&&seg.some(q=>q.s.trim()))push();else if(gap>h*.18&&p.s.trim()&&i.s.trim()&&!/\s$/.test(p.s)&&!/^\s/.test(i.s))seg.push({s:' ',x:p.x+p.w,w:gap,h:0})}seg.push(i)}push();
    const cells=segs.map(s=>{const raw=s.map(i=>i.s).join(''),rtl=rtlOf(raw.normalize('NFKC'));let t=punct(fixText(logical(s.map(i=>i.s),rtl)));if(rtl)t=t.replace(/[()[\]{}<>«»]/g,c=>MIRROR[c]||c);return{t,rtl,weak:!(raw.normalize('NFKC').match(ARg)||raw.match(LAT)),x0:Math.min(...s.map(i=>i.x)),x1:Math.max(...s.map(i=>i.x+i.w)),b:s.filter(i=>i.s.trim()).every(i=>i.b)}}).filter(c=>c.t);
    // رقم الصفحة اللي فوق أو تحت بيتشال، لأن الملف الجديد بيكتب أرقام صفحاته
    const all=cells.map(c=>c.t).join(' ');if(cells.length&&(l.y>H*.9||l.y<H*.07)&&/^[\s\-–—|]*((صفحة|page)\s*)?[\d\u0660-\u0669]{1,4}(\s*(من|of|\/)\s*[\d\u0660-\u0669]{1,4})?[\s\-–—|]*$/i.test(all))continue;
    if(cells.length)lines.push({y:l.y,h,cells})}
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
          out.push({t:'table',rtl,rows,head:run[0].cells.every(c=>c.b)||run.length>=3,y:l.y});i=j+1;continue}}}
    const txt=l.cells.map(c=>c.t).join('    '),rtl=l.cells.every(c=>c.weak)&&out.length?!!out.at(-1).rtl:rtlOf(txt),bold=l.cells.every(c=>c.b),r=l.h/body;
    const mid=(l.cells[0].x0+l.cells.at(-1).x1)/2,wide=l.cells.at(-1).x1-l.cells[0].x0,center=Math.abs(mid-(left+right)/2)<cw*.06&&wide<cw*.8;
    if(r>=1.25&&txt.length<140){out.push({t:r>=1.6?'h1':'h2',text:txt,rtl,align:center?'center':rtl?'right':'left',y:l.y});i++;continue}
    let b={t:BUL.test(txt)?'li':'p',text:txt,rtl,bold,align:center?'center':rtl?'right':'left',lines:1,y:l.y};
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


// ---- ورقة متصوّرة (سكانر): كلام المحرك + خطوط الجدول من الصورة → شيت بنفس الشكل ----
async function scanSheet(o){const {L,WH:[W,H],img}=o,pw=o.pw||595.3,k=pw/W;if(!L.length)return null;
  const im=await new Promise(r=>{const i=new Image;i.onload=()=>r(i);i.onerror=()=>r(null);i.src=img});if(!im)return null;
  const cv=document.createElement('canvas');cv.width=W;cv.height=H;const cx=cv.getContext('2d',{willReadFrequently:true});cx.fillStyle='#fff';cx.fillRect(0,0,W,H);cx.drawImage(im,0,0,W,H);
  const D=cx.getImageData(0,0,W,H).data,dk=new Uint8Array(W*H),lum=i=>D[i*4]*.3+D[i*4+1]*.59+D[i*4+2]*.11;
  // لون الورقة = أكتر لون منتشر؛ الخط = أغمق منها بشكل واضح (خطوط الجدول في السكانر بتبقى رمادي فاتح)
  const hist=new Uint32Array(256);for(let i=0;i<W*H;i+=7)hist[lum(i)|0]++;let bg=255,mx=0;for(let v=0;v<256;v++)if(hist[v]>mx){mx=hist[v];bg=v}const th=bg-18;
  for(let i=0;i<W*H;i++)dk[i]=lum(i)<th?1:0;
  const hs=L.map(l=>l.b.y1-l.b.y0).sort((a,b)=>a-b),hm=hs[hs.length>>1]||20;
  // خط رأسي جوه سطر: عمود غامق في معظم ارتفاع السطر
  const vcut=(y0,y1)=>{y0=Math.max(0,Math.floor(y0));y1=Math.min(H,Math.ceil(y1));const n=y1-y0,out=[];if(n<4)return out;let run=null;
    for(let x=0;x<W;x++){let c=0;for(let y=y0;y<y1;y++)c+=dk[y*W+x];if(c>=n*.8){if(run&&x-run[1]<=2)run[1]=x;else out.push(run=[x,x])}}return out.filter(r=>r[1]-r[0]<hm*.5).map(r=>(r[0]+r[1])/2)};
  // خط أفقي بين سطرين
  const hline=(y0,y1,x0,x1)=>{y0=Math.max(0,Math.floor(y0));y1=Math.min(H-1,Math.ceil(y1));x0=Math.max(0,Math.floor(x0));x1=Math.min(W,Math.ceil(x1));const n=x1-x0;if(n<10)return null;
    for(let y=y0;y<=y1;y++){let c=0;for(let x=x0;x<x1;x++)c+=dk[y*W+x]|dk[Math.min(H-1,y+1)*W+x]|dk[Math.max(0,y-1)*W+x];if(c>=n*.8)return y}return null};
  const words=l=>(l.w||[]).filter(w=>w.t&&w.t.replace(/[\u2047\ue000\ue001]/g,'').trim());
  const ls=L.map(l=>({b:l.b,w:words(l),y:(l.b.y0+l.b.y1)/2,h:l.b.y1-l.b.y0})).filter(l=>l.w.length).sort((a,b)=>a.y-b.y);
  // سطور المحرك اللي على نفس الارتفاع (خانات جنب بعض) تبقى سطر واحد
  const rows=[];for(const l of ls){const r=rows.find(r=>Math.min(r.y1,l.b.y1)-Math.max(r.y0,l.b.y0)>.5*Math.min(l.h,r.y1-r.y0));if(r){r.w.push(...l.w.map(w=>({...w,o:r.n++})));r.y0=Math.min(r.y0,l.b.y0);r.y1=Math.max(r.y1,l.b.y1)}else rows.push({y0:l.b.y0,y1:l.b.y1,n:l.w.length,w:l.w.map((w,i)=>({...w,o:i}))})}
  rows.forEach(r=>{r.y=(r.y0+r.y1)/2;r.h=r.y1-r.y0;const h=Math.min(r.h,hm*1.4);r.cut=vcut(r.y-h*.4,r.y+h*.4)});
  // أعمدة الجدول = خطوط رأسية متكررة في سطور كتير
  const T0=rows.filter(r=>r.cut.length>=2);if(T0.length<2)return null;const all=T0.flatMap(r=>r.cut).sort((a,b)=>a-b),cl=[];
  for(const x of all){const c=cl.at(-1);if(c&&x-c.x<hm*.6){c.s+=x;c.n++;c.x=c.s/c.n}else cl.push({x,s:x,n:1})}
  // الخط الحقيقي ماشي متصل طول الجدول؛ حروف الكلام مش كده
  const run=x=>{let best=[0,0],s=-1,miss=0;for(let y=0;y<H;y++){let d=0;for(let j=-2;j<=2;j++)d|=dk[y*W+Math.max(0,Math.min(W-1,Math.round(x)+j))];
      if(d){if(s<0)s=y;miss=0}else if(s>=0&&++miss>6){if(y-miss-s>best[1]-best[0])best=[s,y-miss];s=-1;miss=0}}if(s>=0&&H-s>best[1]-best[0])best=[s,H];return best};
  const V=[];for(const x of [...new Set(all.map(Math.round))]){const r=run(x);if(r[1]-r[0]<hm*3)continue;const v=V.find(v=>Math.abs(v.x-x)<hm*.6);if(v){if(r[1]-r[0]>v.r[1]-v.r[0]){v.x=x;v.r=r}}else V.push({x,r})}if(V.length<3)return null;
  const med=a=>[...a].sort((p,q)=>p-q)[a.length>>1],Y0=med(V.map(v=>v.r[0])),Y1=med(V.map(v=>v.r[1]));
  const xs=V.filter(v=>Math.min(v.r[1],Y1)-Math.max(v.r[0],Y0)>=(Y1-Y0)*.75).map(v=>v.x).sort((a,b)=>a-b);if(xs.length<3)return null;
  const T=rows.filter(r=>r.y>Y0&&r.y<Y1);if(!T.length)return null;
  const t0=rows.indexOf(T[0]),t1=rows.indexOf(T.at(-1)),C=xs.length-1;
  const colOf=x=>{for(let c=0;c<C;c++)if(x<xs[c+1])return c;return C-1};
  const clean=s=>s.replace(/[\ue000\ue001]/g,'').replace(/\u2047/g,'').replace(/\s+/g,' ').trim(),doubtful=ws=>ws.some(w=>/\u2047/.test(w.t)||/\ue000/.test(w.t)&&/[0-9٠-٩]/.test(w.t));
  const txt=ws=>punct(fixText(clean([...ws].sort((a,b)=>a.o-b.o).map(w=>w.t).join(' '))));
  const look=(ws,x0,x1,h)=>{const l=Math.min(...ws.map(w=>w.x0)),r=Math.max(...ws.map(w=>w.x1)),mid=(l+r)/2-(x0+x1)/2,w=x1-x0;return{b:false,sz:Math.max(7,Math.min(28,Math.round(h*k*.85*2)/2)),f:'Arial',al:Math.abs(mid)<w*.12?'center':mid>0?'right':'left'}};
  const out=[],lk=[],hts=[],merges=[],border=[],unsure=[],box={};
  const put=(r,ws)=>{const R=out.length,row=Array(C).fill(''),lo=Array(C).fill(null);
    const s=[...ws].sort((a,b)=>a.x0-b.x0),segs=[];let cur=[];for(const w of s){const p=cur.at(-1);if(p&&w.x0-p.x1>r.h*1.6){segs.push(cur);cur=[]}cur.push(w)}if(cur.length)segs.push(cur);
    const M=segs.map(q=>(Math.min(...q.map(w=>w.x0))+Math.max(...q.map(w=>w.x1)))/2);
    if(segs.length===1){row[0]=txt(segs[0]);lo[0]=look(segs[0],xs[0],xs[C],r.h);if(C>1)merges.push([R,0,R,C-1]);if(doubtful(segs[0]))unsure.push([R,0])}
    else{const own=Array.from({length:C},(_,c)=>{const x=(xs[c]+xs[c+1])/2;let j=0;M.forEach((m,i)=>{if(Math.abs(m-x)<Math.abs(M[j]-x))j=i});return j});
      segs.forEach((q,j)=>{let cs=own.map((o,c)=>o===j?c:-1).filter(c=>c>=0);if(!cs.length)cs=[colOf(M[j])];const c0=cs[0],c1=cs.at(-1);row[c0]=row[c0]?row[c0]+' '+txt(q):txt(q);lo[c0]=look(q,xs[c0],xs[c1+1],r.h);if(c1>c0)merges.push([R,c0,R,c1]);if(doubtful(q))unsure.push([R,c0])})}
    out.push(row);lk.push(lo);hts.push(Math.max(12,r.h*k*1.5))};
  let py=null;const gap=r=>{if(py!=null&&r.y-py>r.h*2.6){out.push(Array(C).fill(''));lk.push(Array(C).fill(null));hts.push(Math.min(30,(r.y-py-r.h*1.5)*k))}py=r.y};
  for(let i=0;i<t0;i++){gap(rows[i]);put(rows[i],rows[i].w)}
  // الجدول: كل كلمة في خانتها، والسطر اللي مافيش خط فوقه يكمّل الخانة اللي قبله
  const R0=out.length;let last=-1;
  for(let i=t0;i<=t1;i++){const r=rows[i],by=Array.from({length:C},()=>[]);for(const w of r.w)by[colOf((w.x0+w.x1)/2)].push(w);
    const p=rows[i-1],sep=i===t0||hline(p.y1-2,r.y0+2,xs[0]+4,xs[C]-4)!=null;
    if(!sep&&last>=0){const R=last;by.forEach((ws,c)=>{if(!ws.length)return;out[R][c]=(out[R][c]?out[R][c]+'\n':'')+txt(ws);lk[R][c]||=look(ws,xs[c],xs[c+1],r.h);if(doubtful(ws))unsure.push([R,c])});hts[R]+=r.h*k*1.2;for(let c=0;c<C;c++)box[R+','+c][3]=r.y1+r.h*.25;continue}
    const R=out.length;for(let c=0;c<C;c++)box[R+','+c]=[xs[c]+3,r.y0-r.h*.25,xs[c+1]-3,r.y1+r.h*.25];out.push(by.map(ws=>ws.length?txt(ws):''));lk.push(by.map((ws,c)=>ws.length?look(ws,xs[c],xs[c+1],r.h):null));by.forEach((ws,c)=>{if(doubtful(ws))unsure.push([R,c])});hts.push(Math.max(14,r.h*k*1.7));last=R}
  for(let r=R0;r<out.length;r++)for(let c=0;c<C;c++)border.push([r,c]);
  // خط واحد بنفس المقاس لكل خانات الجدول، زي الورقة
  {const z=[];for(let r=R0;r<out.length;r++)for(const q of lk[r])if(q)z.push(q.sz);z.sort((a,b)=>a-b);const m=z[z.length>>1];if(m)for(let r=R0;r<out.length;r++)for(const q of lk[r])if(q)q.sz=m}
  py=rows[t1].y;for(let i=t1+1;i<rows.length;i++){gap(rows[i]);put(rows[i],rows[i].w)}
  const txts=out.flat().filter(Boolean),rtl=txts.filter(x=>rtlOf(x)).length*2>=txts.length;let widths=xs.slice(1).map((x,c)=>(x-xs[c])*k);
  if(rtl){const f=a=>[...a].reverse();for(let i=0;i<out.length;i++){out[i]=f(out[i]);lk[i]=f(lk[i])}widths=f(widths);for(const m of merges){const [a,b,c,d]=m;m[1]=C-1-d;m[3]=C-1-b}for(const q of border)q[1]=C-1-q[1];for(const q of unsure)q[1]=C-1-q[1];const b2={};for(const kk in box){const [a,c]=kk.split(',').map(Number);b2[a+','+(C-1-c)]=box[kk]}Object.keys(box).forEach(kk=>delete box[kk]);Object.assign(box,b2)}
  for(const [a,b,c,d] of merges)if(!lk[a][b])for(let r=a;r<=c&&!lk[a][b];r++)for(let j=b;j<=d;j++)if(lk[r][j]){lk[a][b]=lk[r][j];break}
  return{rtl,rows:out,look:lk,heights:hts,widths,merges,border,unsure,box,W,H}}
self.PdfLayout={scanSheet,read:fromText,sheet:pg=>fromText(pg,'sheet'),group,rtlOf,punct,fixText};
})();
