// داش بورد التحويل: بيظهر مكان الورقة وهي لسه فاضية، ويختفي أول ما الملف يطلع.
// كل حاجة فيه من الشغل الحقيقي (رسالة المحرك والنسبة)، مفيش أرقام متألفة
self.dash=(()=>{let box=null,q={},t0=0,tick=0,top=0;
const ST=['فتح الملف','قراية الورقة','ترتيب الجدول','مراجعة الأرقام'],E=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const CSS=`body.dashing #status{visibility:hidden}
.dash{box-sizing:border-box;width:100%;max-width:794px;margin:18px auto;padding:28px 24px;background:#fff;border:1px solid #d3dfee;border-radius:12px;box-shadow:0 10px 30px -12px rgba(31,59,115,.3);color:#1F3B73;font-family:"Cairo",Tahoma,sans-serif;direction:rtl;text-align:center;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px}
.dash[hidden]{display:none}.dash .nm{font-weight:700;font-size:16px;overflow-wrap:anywhere;max-width:100%}
.dash .rg{position:relative;width:148px;height:148px;border-radius:50%;background:conic-gradient(#06B025 calc(var(--p)*1%),#e3eaf4 0);display:grid;place-items:center}
.dash .rg::before{content:"";position:absolute;inset:13px;border-radius:50%;background:#fff}.dash .rg::after{content:"";position:absolute;inset:-7px;border-radius:50%;border:3px solid transparent;border-top-color:#2f9be6;animation:dashr 1.1s linear infinite}
.dash .rg b{position:relative;font-size:34px;line-height:1;font-variant-numeric:tabular-nums}.dash .tx{font-size:17px;font-weight:700;min-height:1.5em;margin:0}
.dash ol{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;width:100%;max-width:560px}.dash li{border:1.5px solid #d3dfee;border-radius:12px;padding:8px 4px;font-size:14px;font-weight:700;color:#566681;background:#f7f9fc}
.dash li i{display:block;font-style:normal;font-size:18px;line-height:1.3}.dash li.on{border-color:#2f9be6;color:#1F3B73;background:#eaf5fe}.dash li.ok{border-color:#06B025;color:#0b6b22;background:#eefaf0}
.dash .ft{display:flex;gap:8px 20px;flex-wrap:wrap;justify-content:center;font-size:14px;color:#4a5b78}.dash .st{font:700 15px "Cairo",Tahoma,sans-serif;color:#b3261e;background:#fff;border:1.5px solid #e3b4b0;border-radius:10px;min-height:44px;padding:4px 24px;cursor:pointer}
.view>.dash{margin:0;max-width:none;min-height:100%;border:0;box-shadow:none;border-radius:0}
@media(max-width:480px){.dash{padding:20px 12px}.dash ol{grid-template-columns:repeat(2,1fr)}}@media(max-height:700px) and (min-width:700px){.dash{gap:9px;padding:12px}.dash .rg{width:116px;height:116px}.dash .rg b{font-size:27px}}
@keyframes dashr{to{transform:rotate(1turn)}}@media(prefers-reduced-motion:reduce){.dash .rg::after{animation:none}}@media print{.dash{display:none!important}}`;
const make=()=>{const s=E('style');s.textContent=CSS;document.head.append(s);box=E('div','dash');box.setAttribute('role','status');q={nm:E('div','nm'),rg:E('div','rg'),b:E('b'),tx:E('p','tx'),ol:E('ol'),pg:E('span'),tm:E('span'),st:E('button','st','إيقاف')};q.st.type='button';q.rg.append(q.b);ST.forEach(x=>{const l=E('li');l.append(E('i','','○'),x);q.ol.append(l)});const f=E('div','ft');f.append(q.pg,q.tm);box.append(q.nm,q.rg,q.tx,q.ol,f,q.st)};
// المرحلة والنسبة من رسالة المحرك نفسها
const read=t=>{const n=/(\d+)\s*%/.exec(t),m=/(\d+)\s*من\s*(\d+)\s*(?:خلية|…|$)/.exec(t),v=n?+n[1]/100:m&&+m[2]?+m[1]/+m[2]:null;if(/بيتأكد|بيراجع/.test(t))return[3,.9];if(/بيرتب|بيرسم/.test(t)||n&&v>=1)return[2,.82];if(/بفتح|بيفتح|بجهز|بيجهّز/.test(t))return[0,.02];return[1,.05+.75*(v||0)]};
const time=()=>{const s=Math.round((Date.now()-t0)/1000);q.tm.textContent='الوقت: '+(s<60?s+' ثانية':Math.floor(s/60)+':'+String(s%60).padStart(2,'0')+' دقيقة')};
return{show(host,o){if(!box)make();if(!t0){t0=Date.now();top=0;tick=setInterval(time,1000)}const[st,p]=read(o.text||''),N=o.pages||1,k=o.page||0;top=Math.max(top,Math.min(99,Math.round((k+p)/N*100)));
    q.nm.textContent=o.name||'';q.b.textContent=top+'%';q.rg.style.setProperty('--p',top);q.tx.textContent=(o.text||'').replace(/\s*\d+\s*%/,'');[...q.ol.children].forEach((l,i)=>{l.className=i<st?'ok':i===st?'on':'';l.firstChild.textContent=i<st?'✔':i===st?'●':'○'});q.pg.textContent=N>1?`صفحة ${k+1} من ${N}`:'';q.pg.hidden=N<2;q.st.hidden=!o.stop;q.st.onclick=o.stop||null;time();
    if(host&&box.parentNode!==host)host.append(box);box.hidden=false;document.body.classList.add('dashing');return box},
  hide(){document.body.classList.remove('dashing');clearInterval(tick);t0=0;if(box){box.hidden=true;box.remove()}},get on(){return!!t0}}})();
