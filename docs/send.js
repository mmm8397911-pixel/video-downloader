// لوحة الإرسال لصفحتين الـWord والإكسل.
// كروم وإيدج بيرفضوا مشاركة docx و xlsx من أي موقع (canShare بترد بنعم وبعدين share بترفض)، والـPDF مسموح.
// فالملفات دي بتتحفظ وبعدين واتساب أو الإيميل بيتفتح، والـPDF بيتبعت على طول.
self.sendBox=(()=>{
const chromium=!!navigator.userAgentData||/Chrome\/|Edg\//.test(navigator.userAgent)&&!/CriOS|EdgiOS/.test(navigator.userAgent);
const can=f=>{try{return!!navigator.share&&!!navigator.canShare?.({files:[f]})&&(!chromium||/\.(pdf|png|jpe?g)$/i.test(f.name))}catch{return false}};
const down=f=>{const u=URL.createObjectURL(f),a=document.createElement('a');a.href=u;a.download=f.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)};
const CSS='#sendbox{position:fixed;z-index:2000;inset:auto 0 0 0;margin:auto;bottom:24px;width:min(560px,calc(100% - 24px));box-sizing:border-box;background:#fff;border:1.5px solid #cfdbea;border-radius:16px;box-shadow:0 18px 40px -12px rgba(31,59,115,.45);padding:14px 16px;font-family:"Cairo",Tahoma,sans-serif;color:#1F3B73;direction:rtl;text-align:right}#sendbox h3{margin:0 0 10px;padding-left:34px;font-size:16px;overflow-wrap:anywhere}#sendbox .r{display:flex;flex-wrap:wrap;gap:8px}#sendbox .r button{flex:1 1 140px;min-height:48px;border-radius:12px;border:0;color:#fff;font:700 15px "Cairo",Tahoma,sans-serif;cursor:pointer}#sendbox .x{position:absolute;top:6px;left:8px;width:36px;height:36px;border:0;background:none;font-size:22px;color:#5b6b85;cursor:pointer}#sendbox p{margin:10px 0 0;font-size:14px;font-weight:700;color:#14532d}';
// file: الملف الجاهز، pdf: ملف PDF جاهز لنفس الورقة (اختياري)
return({file:f,pdf})=>{document.getElementById('sendbox')?.remove();if(!document.getElementById('sendcss')){const s=document.createElement('style');s.id='sendcss';s.textContent=CSS;document.head.append(s)}
  const mob=/Android|iPhone|iPad/i.test(navigator.userAgent),E=(t,x)=>{const e=document.createElement(t);if(x)e.textContent=x;return e};
  const box=E('div'),x=E('button','×'),r=E('div'),tip=E('p');box.id='sendbox';box.setAttribute('role','dialog');box.setAttribute('aria-label','إرسال الملف');x.className='x';x.type='button';x.setAttribute('aria-label','قفل');x.onclick=()=>box.remove();r.className='r';tip.setAttribute('role','status');
  const B=(t,bg,fn)=>{const b=E('button',t);b.type='button';b.style.background=bg;b.onclick=fn;r.append(b)};
  let saved=false;const keep=()=>{if(!saved){down(f);saved=true}},share=g=>async()=>{try{await navigator.share({files:[g],title:g.name})}catch(e){if(e?.name!=='AbortError'){console.warn(e);keep();tip.textContent='الجهاز رفض المشاركة، فالملف اتحفظ في «التنزيلات». افتح واتساب أو الإيميل وارفقه.'}}};
  const after=w=>tip.textContent=`«${f.name}» اتحفظ في «التنزيلات». في ${w} دوس 📎 واختاره.`;
  if(can(f))B('مشاركة على طول','#1F3B73',share(f));
  // على ويندوز بيتفتح برنامج واتساب نفسه: لو واتساب ويب مفتوح في تاب، التاب التاني بيرفض يشتغل
  const win=/Windows/i.test(navigator.userAgent),web=()=>window.open('https://web.whatsapp.com/','_blank','noopener');let wb=false;
  B('واتساب','#128C4A',()=>{keep();after('واتساب');if(mob||win)location.href='whatsapp://send?text=';else web();
    if(win){tip.textContent=`«${f.name}» اتحفظ في «التنزيلات». لو المتصفح سألك دوس «فتح»، وبعدها اختار الشخص ودوس 📎. لو واتساب مفتوح في تاب، ارجعله.`;if(!wb){wb=true;B('واتساب ويب','#128C4A',()=>{web();after('واتساب')})}}});
  B(mob?'الإيميل':'Gmail','#C62828',()=>{keep();after('الإيميل');const s=encodeURIComponent(f.name.replace(/\.\w+$/,''));if(mob)location.href='mailto:?subject='+s;else window.open('https://mail.google.com/mail/?view=cm&fs=1&su='+s,'_blank','noopener')});
  if(pdf&&can(pdf))B('ابعته PDF على طول','#1F3B73',share(pdf));
  tip.textContent=can(f)?'اختار هتبعته إزاي.':'هيتحفظ في «التنزيلات» ويفتحلك البرنامج، وانت ترفقه من 📎.';
  box.append(x,E('h3',`الملف «${f.name}» جاهز. ابعته بـ:`),r,tip);document.body.append(box);const bar=document.querySelector('.bar');if(bar&&getComputedStyle(bar).position==='fixed')box.style.bottom=bar.offsetHeight+10+'px';r.firstChild.focus({preventScroll:true})}})();
