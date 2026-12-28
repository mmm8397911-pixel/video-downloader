// Converts every test paper on the real pages and compares every cell with the right answer.
// usage: node check.js PAPERS_DIR [part/of] [filter]     exit code 1 = do not publish
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const dir=path.resolve(process.argv[2]),[part,of]=(process.argv[3]||'1/1').split('/').map(Number),only=process.argv[4]||'';
const ans=process.argv[2]==='--self'?{}:JSON.parse(fs.readFileSync(dir+'/answers.json')),docs=path.resolve(__dirname,'../../docs');
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.svg':'image/svg+xml'};
const lat=s=>String(s??'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\s+/g,' ').trim();
const isNum=s=>/^-?[\d,]+(\.\d+)?$/.test(s)||/^\d+\/\d+\/\d{4}$/.test(s),key=s=>{s=lat(s);const d=/^(\d+)\/(\d+)\/(\d{4})$/.exec(s);if(d)return+d[1]+'/'+ +d[2]+'/'+d[3];return/^-?[\d,]+\.\d+$/.test(s)?(+s.replace(/,/g,'')).toFixed(2):s};
async function excel(b,f){const p=await b.newPage({viewport:{width:1366,height:657}}),er=[];p.on('pageerror',e=>er.push(e.message));await p.goto(base+'excel/');await p.waitForTimeout(500);await p.setInputFiles('#file',f);await p.waitForTimeout(1200);await p.click('#go');
  await p.waitForFunction(()=>__xl.pages.length&&__xl.pages.every(q=>['done','empty','bad'].includes(q.state))&&!document.getElementById('save').disabled,null,{timeout:100000});
  const r=await p.evaluate(()=>__xl.pages.flatMap(q=>q.tables).flatMap(t=>t.rows.map((r,i)=>r.c.map((_,c)=>({t:String(__xl.cell(t,i,c)??''),u:!!t.u[String.fromCharCode(65+c)+(i+1)]})))));await p.close();return[r,er]}
async function word(b,f){const p=await b.newPage({viewport:{width:1366,height:657}}),er=[];p.on('pageerror',e=>er.push(e.message));await p.goto(base+'word/');await p.setInputFiles('#pick',f);await p.waitForTimeout(700);await p.click('#toW');await p.waitForFunction(()=>window.__w.S.doc,null,{timeout:100000});
  const r=await p.evaluate(()=>__w.S.doc.filter(x=>x.t==='table').flatMap(x=>x.rows.map(r=>r.map(c=>({t:c.replace(/[\ue000\ue001\u2047]/g,''),u:/[\ue000\u2047]/.test(c)})))));await p.close();return[r,er]}
// a wrong number that is not yellow, a lost row, or a value in the wrong column = failure. Wrong letters are only counted
function judge(tables,got){const bad=[],n={num:0,ok:0,yellow:0,txt:0,txtok:0};
  // line the whole paper up with the whole result, in order, so look-alike tables are never compared with each other
  const all=tables.flat(),wk=all.map(r=>r.filter(c=>c!==null).map(key).filter(Boolean)),gk=got.map(r=>r.map(c=>key(c.t)).filter(Boolean)),sc=(i,j)=>{const g=[...gk[j]];let s=0;for(const w of wk[i]){const k=g.indexOf(w);if(k>=0){g.splice(k,1);s+=isNum(w)?2:1}}return s};
  const N=all.length,M=got.length,dp=Array.from({length:N+1},()=>Array(M+1).fill(0));for(let i=N-1;i>=0;i--)for(let j=M-1;j>=0;j--){const s=sc(i,j);dp[i][j]=Math.max(dp[i+1][j],dp[i][j+1],s?s+dp[i+1][j+1]:0)}
  const pair=new Map;for(let i=0,j=0;i<N&&j<M;){const s=sc(i,j);if(s&&dp[i][j]===s+dp[i+1][j+1])pair.set(all[i++],j++);else if(dp[i][j]===dp[i+1][j])i++;else j++}
  for(const t of tables){const cols={};for(const row of t){const want=row.map((c,j)=>[j,key(c)]).filter(q=>q[1]&&row[q[0]]!==null),bi=pair.get(row)??-1;
      const nums=want.filter(q=>isNum(lat(row[q[0]]))),g=got[bi];if(!g){if(nums.length)bad.push('row missing: '+row.join(' | '));n.num+=nums.length;n.txt+=want.length-nums.length;continue}
      for(const[j,w]of want){const same=g.map((c,i)=>key(c.t)===w?i:-1).filter(i=>i>=0),num=isNum(lat(row[j]));num?n.num++:n.txt++;
        const need=want.filter(q=>q[1]===w).length;if(same.length>=need||same.length&&!num){num?n.ok++:n.txtok++;(cols[j]||=[]).push(same)}
        else if(num){const y=g.some(c=>c.u&&!row.some(v=>key(v)===key(c.t)));if(y)n.yellow++;else bad.push(`number wrong and not yellow: ${w} in "${g.map(c=>c.t).join(' | ')}"`)}}
      const extra=g.filter(c=>isNum(lat(c.t))&&!c.u&&!row.some(v=>key(v)===key(c.t)));if(extra.length&&nums.every(([,w])=>g.some(c=>key(c.t)===w)))bad.push('number that is not on the paper: '+extra.map(c=>c.t).join(' , '))}
    if(t[0].includes(null))continue;const used={};for(const j in cols){const cnt={};cols[j].forEach(s=>s.forEach(i=>cnt[i]=(cnt[i]||0)+1));const list=Object.entries(cnt).sort((a,b)=>b[1]-a[1]),top=list.find(q=>q[1]===list[0][1]&&used[q[0]]==null)||list[0];if(top[1]<cols[j].length)bad.push('column scattered: '+t[0][j]);if(used[top[0]]!=null)bad.push(`two columns in one: ${t[0][used[top[0]]]} + ${t[0][j]}`);used[top[0]]=j}}
  return[bad,n]}
if(process.argv[2]==='--self'){const T=[[['م','مبلغ','بيان'],['1','10.50','أ ب'],['2','20.00','ج د'],['3','30.25','هـ و'],['','60.75','جملة']],[['م','مبلغ','بيان'],['1','11.50','أ ب'],['2','20.00','ج د'],['','31.50','جملة']]],mk=()=>T.flat().map(r=>r.map(t=>({t,u:false}))),t=(n,f,want)=>{const g=mk();const r=judge(T,f(g)||g)[0].length>0;if(r!==want){console.log('JUDGE BROKEN: '+n);process.exitCode=1}};
  t('clean paper',()=>{},false);t('wrong number',g=>{g[2][1].t='29.00'},true);t('wrong but yellow',g=>{g[2][1]={t:'29.00',u:true}},false);t('lost row',g=>g.filter((_,i)=>i!==3),true);t('columns merged',g=>g.map(r=>[{t:r[0].t+' '+r[1].t,u:false},r[2]]),true);t('value in another column',g=>{[g[2][1],g[2][2]]=[g[2][2],g[2][1]]},true);t('lost table',g=>g.slice(0,5),true);t('made-up number',g=>{g[4][0].t='99'},true);t('second table wrong',g=>{g[6][1].t='10.50'},true);
  console.log(process.exitCode?'DO NOT PUBLISH':'PASS judge');return}
let base;(async()=>{const srv=http.createServer((q,r)=>{let f=path.join(docs,decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(docs)){r.writeHead(403);return r.end()}if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{r.writeHead(e?404:200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});r.end(e?'':d)})});await new Promise(r=>srv.listen(0,r));base=`http://localhost:${srv.address().port}/`;
  const jobs=[];for(const k of ['scan','broken','fade','digital'])for(const n in ans)for(const[pn,fn]of[['excel',excel],['word',word]])if(!(k==='digital'&&pn==='word'))jobs.push([`${pn} ${n} ${k}`,fn,`${dir}/${n}_${k}.pdf`,ans[n]]);
  const mine=jobs.filter(j=>j[0].includes(only)).filter((_,i)=>i%of===part-1),b=await chromium.launch();let fail=0,S={num:0,ok:0,yellow:0,txt:0,txtok:0};
  const work=async()=>{for(let j;j=mine.shift();){let bad,n;try{const[g,er]=await j[1](b,j[2]);[bad,n]=judge(j[3],g);bad.push(...er.map(e=>'page error: '+e))}catch(e){bad=['did not finish: '+e.message.split('\n')[0]];n={}}
      for(const k in n)S[k]+=n[k];if(bad.length)fail++;console.log((bad.length?'FAIL ':'ok   ')+j[0].padEnd(28)+`numbers ${n.ok}/${n.num}`+(n.yellow?` (+${n.yellow} yellow)`:'')+` words ${n.txtok}/${n.txt}`);bad.slice(0,5).forEach(x=>console.log('       '+x))}};
  await Promise.all([work(),work()]);console.log(`${fail?'DO NOT PUBLISH':'PASS'}: ${fail} failed, numbers ${S.ok}/${S.num}, yellow ${S.yellow}, words ${S.txtok}/${S.txt}`);await b.close();srv.close();process.exit(fail?1:0)})();
