/* إشعار «فيه تحديث جديد»: بيقارن وقت نشر الموقع بوقت نسخة الصفحة المفتوحة. مابيبعتش أي بيانات */
(function(){'use strict';
if(self!==top||!/^https?:$/.test(location.protocol))return;
var mine=Date.parse(document.lastModified),page=location.pathname,box=null,later=0,last=0;
if(!mine)return;
function check(){if(box||document.hidden||Date.now()<later||Date.now()-last<60000)return;last=Date.now();
  fetch(page+'?v='+Date.now(),{method:'HEAD',cache:'no-store'}).then(function(r){var t=Date.parse(r.ok&&r.headers.get('last-modified')||'');if(t-mine>5000)show()}).catch(function(){})}
function fresh(){var u=[page];document.querySelectorAll('script[src],link[rel=stylesheet][href]').forEach(function(e){var a=e.src||e.href;if(a.indexOf(location.origin)===0&&!/\/lib\//.test(a))u.push(a)});
  return Promise.race([Promise.all(u.map(function(a){return fetch(a,{cache:'reload'}).catch(function(){})})),new Promise(function(r){setTimeout(r,8000)})])}
function show(){if(box)return;
  var s=document.createElement('style');s.textContent='#mbUp{position:fixed;z-index:99999;top:10px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:14px;direction:rtl;text-align:right;box-sizing:border-box;width:max-content;max-width:calc(100vw - 20px);padding:14px 16px;border-radius:18px;background:linear-gradient(180deg,#fff,#edf5fd);color:#1F3B73;border:4px solid #fff;outline:1.5px solid #9fc3e6;box-shadow:0 18px 44px -14px rgba(31,59,115,.55);font:700 15px/1.45 Cairo,"Segoe UI",Tahoma,sans-serif;animation:mbIn .35s ease-out}#mbUp svg{flex:none;width:52px;height:52px}#mbUp .tt{display:block;font-size:18px;font-weight:800}#mbUp small{display:block;font-size:13px;font-weight:600;color:#4a5b78}#mbUp .rw{display:flex;gap:12px}#mbUp button{font:inherit;cursor:pointer;border-radius:12px;min-height:44px;padding:4px 18px;margin:0;width:auto;min-width:0;white-space:nowrap}#mbUp .go{background:#16A34A;color:#fff;border:3px solid #fff;outline:2px solid #16A34A}#mbUp .no{background:#fff;color:#1F3B73;border:3px solid #fff;outline:2px solid #bccde4}#mbUp button:focus-visible{outline:3px solid #ffb703}#mbUp.wt svg .sp{transform-origin:26px 26px;animation:mbSp 1s linear infinite}@keyframes mbSp{to{transform:rotate(1turn)}}@keyframes mbIn{from{opacity:0;transform:translate(-50%,-14px)}}@media(max-width:560px){#mbUp{flex-wrap:wrap;width:min(340px,calc(100vw - 20px))}#mbUp .tx{flex:1}#mbUp .rw{width:100%}#mbUp .rw button{flex:1}}@media(prefers-reduced-motion:reduce){#mbUp,#mbUp.wt svg .sp{animation:none}}@media print{#mbUp{display:none!important}}';
  document.head.append(s);box=document.createElement('div');box.id='mbUp';box.setAttribute('role','status');
  var t=document.createElement('span'),g=document.createElement('button'),n=document.createElement('button');t.className='tx';t.innerHTML='<span class="tt">فيه تحديث جديد</span><small>نسخة أحسن من الصفحة جاهزة</small>';var w=document.createElement('span');w.className='rw';g.className='go';g.type=n.type='button';g.textContent='تحديث';n.className='no';n.textContent='بعدين';
  g.onclick=function(){g.disabled=true;box.classList.add('wt');g.textContent='بيحدّث…';fresh().then(function(){location.reload();setTimeout(function(){g.disabled=false;g.textContent='تحديث'},4000)})};
  n.onclick=function(){box.remove();box=null;later=Date.now()+36e5};
  box.innerHTML='<svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24" fill="#16A34A" stroke="#fff" stroke-width="3"/><g class="sp" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 24a11.5 11.5 0 0 1 20-6l3 3.4M38 14v7.6h-7.6M37 28a11.5 11.5 0 0 1-20 6l-3-3.4M14 38v-7.6h7.6"/></g></svg>';w.append(g,n);box.append(t,w);document.body.append(box);place()}
// فوق، تحت شريط الصفحات على طول عشان مايغطيش الأزرار
function place(){if(!box)return;var h=document.querySelector('.mbar,.mb-top'),b=h?h.getBoundingClientRect().bottom:0;box.style.top=Math.max(0,Math.min(b,innerHeight-90))+10+'px'}
addEventListener('scroll',place,{passive:true});addEventListener('resize',place);
setTimeout(check,4000);setInterval(check,180000);document.addEventListener('visibilitychange',check);addEventListener('focus',check);
})();
