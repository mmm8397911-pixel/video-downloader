// Converts every test paper on the real pages and compares every cell with the right answer.
// usage: node check.js PAPERS_DIR [part/of] [filter]     exit code 1 = do not publish
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const dir=path.resolve(process.argv[2]),[part,of]=(process.argv[3]||'1/1').split('/').map(Number),only=process.argv[4]||'';
const ans=JSON.parse(fs.readFileSync(dir+'/answers.json')),docs=path.resolve(__dirname,'../../docs');
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.svg':'image/svg+xml'};
const lat=s=>String(s??'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\s+/g,' ').trim();
const isNum=s=>/^-?[\d,]+(\.\d+)?$/.test(s)||/^\d+\/\d+\/\d{4}$/.test(s),key=s=>{s=lat(s);const d=/^(\d+)\/(\d+)\/(\d{4})$/.exec(s);if(d)return+d[1]+'/'+ +d[2]+'/'+d[3];return/^-?[\d,]+\.\d+$/.test(s)?(+s.replace(/,/g,'')).toFixed(2):s};
async function excel(b,f){const p=await b.newPage({viewport:{width:1366,height:657}}),er=[];p.on('pageerror',e=>er.push(e.message));await p.goto(base+'excel/');await p.waitForTimeout(500);await p.setInputFiles('#file',f);await p.waitForTimeout(1200);await p.click('#go');
  await p.waitForFunction(()=>__xl.pages.length&&__xl.pages.every(q=>['done','empty','bad'].includes(q.state))&&!document.getElementById('save').disabled,null,{timeout:100000});
  const r=await p.evaluate(()=>__xl.pages.flatMap(q=>q.tables).flatMap(t=>t.rows.map((r,i)=>r.c.map((_,c)=>({t:String(__xl.cell(t,i,c)??''),u:!!t.u[String.fromCharCode(65+c)+(i+1)]})))));await p.close();return[r,er]}
async function word(b,f){const p=await b.newPage({viewport:{width:1366,height:657}}),er=[];p.on('pageerror',e=>er.push(e.message));await p.goto(base+'word/');await p.setInputFiles('#pick',f);await p.waitForTimeout(700);await p.click('#toW');await p.waitForFunction(()=>window.__w.S.doc,null,{timeout:100000});
  const r=await p.evaluate(()=>__w.S.doc.filter(x=>x.t==='table').flatMap(x=>x.rows.map(r=>r.map(c=>({t:c.replace(/[\ue000\ue001\u2047]/g,''),u:/[\ue000\u2047]/.test(c)})))));await p.close();return[r,er]}
// a wrong number that is not yellow, a lost row, or a value in the wrong column = failure. Wrong letters are only counted
function judge(tables,got){const bad=[],n={num:0,ok:0,yellow:0,txt:0,txtok:0};let at=0;
  for(const t of tables){const cols={};for(const row of t){const want=row.map((c,j)=>[j,key(c)]).filter(q=>q[1]&&row[q[0]]!==null),hit=g=>want.filter(([,w])=>g.some(c=>key(c.t)===w)).length;
      let best=-1,bi=-1;for(let i=at;i<Math.min(got.length,at+9);i++){const h=hit(got[i]);if(h>best){best=h;bi=i}}
      const nums=want.filter(q=>isNum(lat(row[q[0]]))),g=got[bi];if(!g||!best&&nums.length){bad.push('row missing: '+row.join(' | '));n.num+=nums.length;continue}at=bi+1;
      for(const[j,w]of want){const same=g.map((c,i)=>key(c.t)===w?i:-1).filter(i=>i>=0),num=isNum(lat(row[j]));num?n.num++:n.txt++;
        if(same.length){num?n.ok++:n.txtok++;(cols[j]||=[]).push(same)}
        else if(num){const y=g.some(c=>c.u&&!row.some(v=>key(v)===key(c.t)));if(y)n.yellow++;else bad.push(`number wrong and not yellow: ${w} in "${g.map(c=>c.t).join(' | ')}"`)}}
      const extra=g.filter(c=>isNum(lat(c.t))&&!c.u&&!row.some(v=>key(v)===key(c.t)));if(extra.length&&nums.every(([,w])=>g.some(c=>key(c.t)===w)))bad.push('number that is not on the paper: '+extra.map(c=>c.t).join(' , '))}
    if(t[0].includes(null))continue;const used={};for(const j in cols){const cnt={};cols[j].forEach(s=>s.forEach(i=>cnt[i]=(cnt[i]||0)+1));const list=Object.entries(cnt).sort((a,b)=>b[1]-a[1]),top=list.find(q=>q[1]===list[0][1]&&used[q[0]]==null)||list[0];if(top[1]<cols[j].length)bad.push('column scattered: '+t[0][j]);if(used[top[0]]!=null)bad.push(`two columns in one: ${t[0][used[top[0]]]} + ${t[0][j]}`);used[top[0]]=j}}
  return[bad,n]}
let base;(async()=>{const srv=http.createServer((q,r)=>{let f=path.join(docs,decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(docs)){r.writeHead(403);return r.end()}if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{r.writeHead(e?404:200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});r.end(e?'':d)})});await new Promise(r=>srv.listen(0,r));base=`http://localhost:${srv.address().port}/`;
  const jobs=[];for(const k of ['scan','broken','fade','digital'])for(const n in ans)for(const[pn,fn]of[['excel',excel],['word',word]])if(!(k==='digital'&&pn==='word'))jobs.push([`${pn} ${n} ${k}`,fn,`${dir}/${n}_${k}.pdf`,ans[n]]);
  const mine=jobs.filter(j=>j[0].includes(only)).filter((_,i)=>i%of===part-1),b=await chromium.launch();let fail=0,S={num:0,ok:0,yellow:0,txt:0,txtok:0};
  const work=async()=>{for(let j;j=mine.shift();){let bad,n;try{const[g,er]=await j[1](b,j[2]);[bad,n]=judge(j[3],g);bad.push(...er.map(e=>'page error: '+e))}catch(e){bad=['did not finish: '+e.message.split('\n')[0]];n={}}
      for(const k in n)S[k]+=n[k];if(bad.length)fail++;console.log((bad.length?'FAIL ':'ok   ')+j[0].padEnd(28)+`numbers ${n.ok}/${n.num}`+(n.yellow?` (+${n.yellow} yellow)`:'')+` words ${n.txtok}/${n.txt}`);bad.slice(0,5).forEach(x=>console.log('       '+x))}};
  await Promise.all([work(),work()]);console.log(`${fail?'DO NOT PUBLISH':'PASS'}: ${fail} failed, numbers ${S.ok}/${S.num}, yellow ${S.yellow}, words ${S.txtok}/${S.txt}`);await b.close();srv.close();process.exit(fail?1:0)})();
