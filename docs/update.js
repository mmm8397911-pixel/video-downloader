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
  var s=document.createElement('style');s.textContent='#mbUp{position:fixed;z-index:99999;top:10px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:12px;direction:rtl;box-sizing:border-box;width:max-content;max-width:calc(100vw - 20px);padding:10px 16px;border-radius:14px;background:#1f3a7a;color:#fff;border:2px solid #fff;box-shadow:0 6px 24px rgba(0,0,0,.35);font:700 17px/1.4 Cairo,"Segoe UI",Tahoma,sans-serif}#mbUp button{font:inherit;cursor:pointer;border-radius:10px;padding:7px 18px;border:2px solid #fff;margin:0;width:auto;min-width:0}#mbUp .go{background:#fff;color:#1f3a7a}#mbUp .no{background:transparent;color:#fff;font-weight:400}#mbUp button:focus-visible{outline:3px solid #ffd54a}@media print{#mbUp{display:none!important}}';
  document.head.append(s);box=document.createElement('div');box.id='mbUp';box.setAttribute('role','status');
  var t=document.createElement('span'),g=document.createElement('button'),n=document.createElement('button');t.textContent='فيه تحديث جديد';g.className='go';g.type=n.type='button';g.textContent='تحديث';n.className='no';n.textContent='بعدين';
  g.onclick=function(){g.disabled=true;g.textContent='بيحدّث…';fresh().then(function(){location.reload();setTimeout(function(){g.disabled=false;g.textContent='تحديث'},4000)})};
  n.onclick=function(){box.remove();box=null;later=Date.now()+36e5};
  box.append(t,g,n);document.body.append(box);place()}
// فوق، تحت شريط الصفحات على طول عشان مايغطيش الأزرار
function place(){if(!box)return;var h=document.querySelector('.mbar,.mb-top'),b=h?h.getBoundingClientRect().bottom:0;box.style.top=Math.max(0,Math.min(b,innerHeight-90))+10+'px'}
addEventListener('scroll',place,{passive:true});addEventListener('resize',place);
setTimeout(check,4000);setInterval(check,180000);document.addEventListener('visibilitychange',check);addEventListener('focus',check);
})();
