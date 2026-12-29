/* إشعار «فيه تحديث جديد»: بيقارن وقت نشر الموقع بوقت نسخة الصفحة المفتوحة. مابيبعتش أي بيانات.
   بيظهر في الصفحة الرئيسية بس، والتحديث منها بيجدّد كل الصفحات */
(function(){'use strict';
if(self!==top||!/^https?:$/.test(location.protocol))return;
var mine=Date.parse(document.lastModified),page=location.pathname,box=null,later=0,last=0,srv=0,icon=new URL('icon.png',document.currentScript&&document.currentScript.src||location.href).href,KEY='mbUpd';
if(!mine)return;
var CSS='#mbUp{position:fixed;z-index:99999;top:10px;left:50%;transform:translateX(-50%);direction:rtl;text-align:right;box-sizing:border-box;width:min(290px,calc(100vw - 20px));border-radius:12px;overflow:hidden;background:#fff;color:#1F3B73;border:3px solid #fff;box-shadow:0 0 0 1px #c9d8ea,0 22px 54px -12px rgba(20,40,85,.6);font:600 13px/1.45 Cairo,"Segoe UI",Tahoma,sans-serif;animation:mbIn .3s ease-out}#mbUp .hd{display:flex;align-items:center;gap:6px;padding:2px 8px;border-radius:8px;background:linear-gradient(90deg,#2c5a93,#1F3B73);color:#fff;font-size:12px;font-weight:700}#mbUp .hd img{width:18px;height:18px;border-radius:5px;background:#fff}#mbUp .hd span{flex:1}#mbUp .bd{display:flex;align-items:center;gap:10px;padding:9px 10px 6px}#mbUp svg{flex:none;width:34px;height:34px}#mbUp .tx{flex:1;min-width:0}#mbUp .tt{display:block;font-size:15px;font-weight:800}#mbUp small{display:block;font-size:12px;color:#4a5b78}#mbUp .pg{height:8px;margin:0 10px 10px;border-radius:99px;background:#e1e9f4;overflow:hidden}#mbUp .pg i{display:block;height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,#16A34A,#34c56b);transition:width .25s}#mbUp .rw{display:flex;gap:8px;padding:2px 10px 9px}#mbUp button{font:inherit;cursor:pointer;margin:0;width:auto;min-width:0;white-space:nowrap}#mbUp .rw button{flex:1;min-height:32px;padding:0 6px;border-radius:8px;font-weight:700;font-size:13px}#mbUp .go{background:#16A34A;color:#fff;border:0}#mbUp .go:hover{background:#12883d}#mbUp .no{background:#fff;color:#1F3B73;border:1.5px solid #bccde4}#mbUp .x{background:none;border:0;color:#fff;font-size:17px;line-height:1;width:26px;height:22px;padding:0;border-radius:7px}#mbUp .x:hover{background:#d13438}#mbUp button:focus-visible{outline:3px solid #ffb703}#mbUp [hidden]{display:none!important}#mbUp.wt svg .sp{transform-origin:26px 26px;animation:mbSp 1s linear infinite}@keyframes mbSp{to{transform:rotate(1turn)}}@keyframes mbIn{from{opacity:0;transform:translate(-50%,-14px)}}@media(prefers-reduced-motion:reduce){#mbUp,#mbUp.wt svg .sp{animation:none}}@media(min-width:761px){#mbUp{left:20px;transform:none;animation-name:mbUpIn}}@keyframes mbUpIn{from{opacity:0;transform:translateY(-10px)}}@media print{#mbUp{display:none!important}}';
function check(){if(box||document.hidden||Date.now()<later||Date.now()-last<60000)return;last=Date.now();
  fetch(page+'?v='+Date.now(),{method:'HEAD',cache:'no-store'}).then(function(r){var t=Date.parse(r.ok&&r.headers.get('last-modified')||'');if(t-mine>5000&&!box){srv=t;show()}}).catch(function(){})}
// بينزّل كل صفحات البرنامج وملفاتها، وشريط التقدّم بيعدّ الملفات اللي نزلت فعلًا
var PAGES=['','excel/','word/','tool/','pdf/','edit/','about/'],root=new URL('.',icon).href;
function fresh(tell){var n=0,all=PAGES.length,seen={},get=function(u){return fetch(u,{cache:'reload'})},tick=function(){tell(++n,all)};tell(0,all);
  return Promise.race([Promise.all(PAGES.map(function(p){var base=p?root+p:new URL(page,location.href).href;return get(base).then(function(r){return r.text()}).then(function(h){
      var u=[];h.replace(/(?:src|href)="([^"#]+\.(?:js|css)(?:\?v=\d+)?)"/g,function(_,a){a=new URL(a,base).href;if(a.indexOf(root)===0&&!/\/lib\//.test(a)&&!seen[a]){seen[a]=1;u.push(a)}});all+=u.length;tick();
      return Promise.all(u.map(function(a){return get(a).then(function(r){return r.blob()}).catch(function(){}).then(tick)}))}).catch(tick)})),new Promise(function(r){setTimeout(r,15000)})])}
// الدايرة: أحمر لما يكون فيه تحديث، وأخضر الموبايل النشط لما يخلص
function win(sp,col){if(!document.getElementById('mbUpCss')){var s=document.createElement('style');s.id='mbUpCss';s.textContent=CSS;document.head.append(s)}
  box=document.createElement('div');box.id='mbUp';box.setAttribute('role','status');
  box.innerHTML='<div class="hd"><img alt=""><span>تحديث برامج مبروك</span><button type="button" class="x" aria-label="قفل">×</button></div><div class="bd"><svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24" fill="'+col+'"/><g class="sp" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="'+sp+'"/></g></svg><div class="tx"><span class="tt"></span><small></small></div></div>';
  box.querySelector('img').src=icon;document.body.append(box);place();return function(c){return box&&box.querySelector(c)}}
function shut(){if(box){box.remove();box=null}}
function show(){var q=win('M15 24a11.5 11.5 0 0 1 20-6l3 3.4M38 14v7.6h-7.6M37 28a11.5 11.5 0 0 1-20 6l-3-3.4M14 38v-7.6h7.6','#E53935'),d=new Date(srv),day=d.toDateString()===new Date().toDateString()?'النهارده':d.toLocaleDateString('ar-EG',{day:'numeric',month:'long'}),sm=q('small'),tt=q('.tt'),
    p=document.createElement('div'),w=document.createElement('div');p.className='pg';p.hidden=true;p.innerHTML='<i></i>';w.className='rw';w.innerHTML='<button type="button" class="go">حدّث دلوقتي</button><button type="button" class="no">بعدين</button>';box.append(p,w);
  tt.textContent='إصدار جديد وارد من محمد مبروك';
  sm.textContent='نزل '+day+' الساعة '+d.toLocaleTimeString('ar-EG',{hour:'numeric',minute:'2-digit'});
  q('.go').onclick=function(){var top=0;box.classList.add('wt');w.hidden=true;q('.x').hidden=true;p.hidden=false;tt.textContent='بينزّل التحديث…';
    var cr=q('circle');fresh(function(n,all){var v=Math.max(top,Math.round(n/all*100));top=v;p.firstChild.style.width=v+'%';sm.textContent=v+'%'}).then(function(){tt.textContent='بيفتح النسخة الجديدة…';cr.setAttribute('fill','#34C759');try{sessionStorage.setItem(KEY,srv)}catch(e){}
      setTimeout(function(){location.reload()},350);setTimeout(function(){shut()},6000)})};
  q('.x').onclick=q('.no').onclick=function(){shut();later=Date.now()+36e5}}
// بعد التحديث: تأكيد صغير، بس لو الصفحة المفتوحة بقت فعلًا النسخة الجديدة
function done(){var t=0;try{t=+sessionStorage.getItem(KEY);sessionStorage.removeItem(KEY)}catch(e){}if(!t||mine<t-5000)return;
  var q=win('M15 27l8 8 15-17','#34C759');q('.tt').textContent='تم التحديث';q('small').textContent='إنت دلوقتي على آخر نسخة.';q('.x').onclick=shut;var me=box;setTimeout(function(){if(box===me)shut()},5000)}
// فوق، تحت شريط الصفحات على طول عشان مايغطيش الأزرار
function place(){if(!box)return;var h=document.querySelector('.mbar,.mb-top'),b=h?h.getBoundingClientRect().bottom:0;box.style.top=Math.max(0,Math.min(b,innerHeight-140))+10+'px'}
addEventListener('scroll',place,{passive:true});addEventListener('resize',place);
done();setTimeout(check,4000);setInterval(check,180000);document.addEventListener('visibilitychange',check);addEventListener('focus',check);
})();
