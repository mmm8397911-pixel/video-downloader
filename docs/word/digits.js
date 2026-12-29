/* قارئ شكل الأرقام (نفس شبكة صفحة الإكسل): كل رقم لوحده بيتعرف من شكله، من غير أي اعتماد على المحرك الأساسي.
   DigitEye.load() ثم DigitEye.read(ctx,[x0,y0,x1,y1],hm) → {s:'الأرقام بس', c:ثقة أضعف رقم} أو null لو الأرقام لازقة في بعض */
self.DigitEye=(()=>{const DC='0123456789'+'0123456789/-.',here=document.currentScript?.src||location.href;let DG=null,go=null;
const load=()=>go||=fetch(new URL('lib/digits.json',here)).then(r=>{if(!r.ok)throw 0;return r.json()}).then(d=>{DG=d.l.map(l=>({...l,w:new Int8Array(Uint8Array.from(atob(l.w),c=>c.charCodeAt(0)).buffer)}))}).catch(e=>{go=null;throw e});
function shapes(P,q){const{b,w}=P,W=q.w,H=q.h,L=new Int32Array(W*H),o=[],st=[];let n=0;
  for(let i=0;i<W*H;i++){if(L[i]||!b[(q.y+(i/W|0))*w+q.x+i%W])continue;n++;L[i]=n;st.push(i);let a=0,x0=W,x1=0,y0=H,y1=0;
    while(st.length){const j=st.pop(),x=j%W,y=j/W|0;a++;x0=Math.min(x0,x);x1=Math.max(x1,x+1);y0=Math.min(y0,y);y1=Math.max(y1,y+1);
      for(let dy=-1;dy<2;dy++)for(let dx=-1;dx<2;dx++){const X=x+dx,Y=y+dy,k=Y*W+X;if(X>=0&&Y>=0&&X<W&&Y<H&&!L[k]&&b[(q.y+Y)*w+q.x+X]){L[k]=n;st.push(k)}}}
    if(a>=Math.max(6,(H*.06)**2))o.push([x0,x1,y0,y1])}
  o.sort((a,b)=>a[0]-b[0]);return o}
function name(P,q,s,H,Y){const[x0,x1,y0,y1]=s,w=x1-x0,h=y1-y0,k=20/Math.max(w,h),W=Math.max(1,Math.round(w*k)),G=Math.max(1,Math.round(h*k)),f=new Float32Array(579),oy=(24-G)>>1,ox=(24-W)>>1;
  const S=new Float64Array((w+1)*(h+1));for(let y=0;y<h;y++)for(let x=0;x<w;x++)S[(y+1)*(w+1)+x+1]=P.b[(q.y+y0+y)*P.w+q.x+x0+x]+S[y*(w+1)+x+1]+S[(y+1)*(w+1)+x]-S[y*(w+1)+x];
  const at=(y,x)=>{const a=Math.min(y|0,h-1),b=Math.min(x|0,w-1),u=y-a,v=x-b,i=a*(w+1)+b,j=i+w+1;return S[i]*(1-u)*(1-v)+S[i+1]*(1-u)*v+S[j]*u*(1-v)+S[j+1]*u*v};
  for(let y=0;y<G;y++)for(let x=0;x<W;x++){const a=y*h/G,b=(y+1)*h/G,c=x*w/W,d=(x+1)*w/W;f[(oy+y)*24+ox+x]=(at(b,d)-at(a,d)-at(b,c)+at(a,c))/((h/G)*(w/W))}
  f[576]=3*h/H;f[577]=3*((y0+y1)/2-Y)/H;f[578]=3*Math.min(2,w/h);
  let v=f;DG.forEach((l,z)=>{const o=new Float64Array(l.m);for(let i=0;i<l.n;i++)if(v[i])for(let j=0;j<l.m;j++)o[j]+=v[i]*l.w[i*l.m+j];for(let j=0;j<l.m;j++){o[j]=o[j]*l.s[j]+l.b[j];if(z<DG.length-1&&o[j]<0)o[j]=0}v=o});
  const m=Math.max(...v),e=[...v].map(x=>Math.exp(x-m)),t=e.reduce((a,b)=>a+b,0);return e.map(x=>x/t)}
function read(ctx,b,hm,west){if(!DG)return null;const m=hm*.12,x0=Math.round(b[0]+m),y0=Math.round(b[1]+m),w0=Math.round(b[2]-m)-x0,h0=Math.round(b[3]-m)-y0;if(w0<6||h0<6)return null;
  const k=Math.max(1,Math.min(3,42/hm)),w=Math.round(w0*k),h=Math.round(h0*k),c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';g.fillStyle='#fff';g.fillRect(0,0,w,h);g.drawImage(ctx.canvas,x0,y0,w0,h0,0,0,w,h);
  const D=g.getImageData(0,0,w,h).data,G=new Uint8Array(w*h),H=new Array(256).fill(0);for(let i=0;i<w*h;i++)H[G[i]=(D[i*4]*3+D[i*4+1]*6+D[i*4+2])/10|0]++;
  let T=0,sB=0,wB=0,mx=0;H.forEach((n,i)=>T+=n*i);let th=128;for(let i=0;i<256;i++){wB+=H[i];if(!wB)continue;const wF=w*h-wB;if(!wF)break;sB+=i*H[i];const v=wB*wF*(sB/wB-(T-sB)/wF)**2;if(v>mx){mx=v;th=i}}
  const P={b:new Uint8Array(w*h),w,h};for(let i=0;i<w*h;i++)P.b[i]=G[i]<=th?1:0;
  // إطار الخانة اللي فاضل على الحرف مش رقم
  let q={x:0,y:0,w,h},s=shapes(P,q).filter(z=>!(z[1]-z[0]>w*.7&&z[1]-z[0]>hm*k*3||z[3]-z[2]>hm*k*1.8||(z[0]<=1||z[1]>=w-1)&&z[1]-z[0]<4*k));if(!s.length||s.length>24)return null;
  const a=Math.min(...s.map(z=>z[2])),e=Math.max(...s.map(z=>z[3])),Hh=e-a,Y=(a+e)/2;let t='',cf=1;
  // رقمين لازقين في بعض: بيتفصلوا عند أقل حبر قريب من مكان الفصل المتوقع
  const tall=s.filter(z=>z[3]-z[2]>Hh*.6),W=tall.map(z=>z[1]-z[0]).filter(v=>v>Hh*.4&&v<Hh*.85).sort((a,b)=>a-b),pw=W.length?W[W.length>>1]:Hh*.62;
  s=s.flatMap(z=>{const v=z[1]-z[0],n=Math.round((v+pw*.1)/(pw*1.1));if(z[3]-z[2]<Hh*.6||n<2||v<pw*1.45)return[z];const col=x=>{let q=0;for(let y=z[2];y<z[3];y++)q+=P.b[y*w+x];return q},cut=[z[0]];
    for(let i=1;i<n;i++){const x=z[0]+v*i/n;let bx=x|0,bv=1e9;for(let u=Math.round(x-pw*.28);u<=x+pw*.28;u++){const q=col(u)+Math.abs(u-x)*.05;if(q<bv){bv=q;bx=u}}cut.push(bx)}cut.push(z[1]);
    return cut.slice(1).map((e,i)=>{let y0=z[3],y1=z[2];for(let y=z[2];y<z[3];y++)for(let x=cut[i];x<e;x++)if(P.b[y*w+x]){y0=Math.min(y0,y);y1=Math.max(y1,y+1)}return[cut[i],e,y0,y1]}).filter(q=>q[1]>q[0]&&q[3]>q[2])});
  for(const z of s){const p=name(P,q,z,Hh,Y);let bi=-1,v=0;let all=0;for(let i=0;i<20;i++)if((i>9)===west)all+=p[i];for(let i=0;i<20;i++)if((i>9)===west&&p[i]>v){v=p[i];bi=i}if(z[3]-z[2]<Hh*.5&&west)continue;t+=DC[bi];cf=Math.min(cf,v/(all||1),p[23]>.5?.5:1)}
  return{s:t,c:cf}}
return{load,read}})();
