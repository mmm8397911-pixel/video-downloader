"""Builds the test papers: invented data only, with the right answer for every cell.
usage: python3 -I papers.py OUTDIR [seed]"""
import json, os, random, subprocess, sys
import numpy as np
from PIL import Image, ImageFilter

out = sys.argv[1]; seed = int(sys.argv[2]) if len(sys.argv) > 2 else 11
os.makedirs(out, exist_ok=True); os.chdir(out); random.seed(seed)
m = lambda a=100, b=90000: f'{random.randint(a, b) + random.choice([0, .5, .25, .75]):,.2f}'
num = lambda x: float(x.replace(',', ''))

def table(rows, al, w, spans=None, bold_last=False):
    h = f'<table style="width:{w}">'
    for i, r in enumerate(rows):
        b = i == 0 or bold_last and i == len(rows) - 1
        h += '<tr>' + ''.join(f'<td style="text-align:{"center" if i == 0 else al[j]};{"font-weight:bold" if b else ""}" {(spans or {}).get((i, j), "")}>{c}</td>' for j, c in enumerate(r) if c is not None) + '</tr>'
    return h + '</table>'

CSS = '<!DOCTYPE html><html dir="%s"><meta charset="utf-8"><style>@page{size:%s;margin:15mm}body{font-family:%s;font-size:%s;margin:0}table{border-collapse:collapse;margin:8pt auto}td{border:%s;padding:3pt 5pt}h3{text-align:center;margin:8pt;font-size:1.05em}</style>'
D = {}
R = [['م', 'الصنف', 'الكمية', 'السعر', 'القيمة']]; T = 0
for i, x in enumerate(['ورق تصوير', 'حبر طابعة', 'كرسي مكتب', 'لمبة ليد', 'كابل شبكة', 'دباسة كبيرة', 'ملفات بلاستيك']):
    q = random.randint(2, 40); p = random.randint(10, 900) + random.choice([0, .5]); T += q * p; R.append([str(i + 1), x, str(q), f'{p:,.2f}', f'{q * p:,.2f}'])
R.append(['', 'الاجمالي', '', '', f'{T:,.2f}'])
D['invoice'] = (CSS % ('rtl', 'A4', 'Arial', '11pt', '.7pt solid #555') + '<h3>فاتورة مبيعات</h3>', [R], ['center', 'right', 'center', 'center', 'center'], '100%', None)
R = [['Date', 'Description', 'Debit', 'Credit', 'Balance']]; b = 50000
for i in range(12):
    d = random.randint(100, 9000) + .5; c = random.random() < .4; b += d if c else -d
    R.append([f'{i + 3:02d}/11/2026', random.choice(['Transfer to supplier', 'Cash deposit', 'Office rent', 'Bank charges', 'Salary payment']), '' if c else f'{d:,.2f}', f'{d:,.2f}' if c else '', f'{b:,.2f}'])
D['bank_en'] = (CSS % ('ltr', 'A4', 'Times New Roman', '10pt', '.5pt solid #999') + '<h3>Account Statement</h3>', [R], ['center', 'left', 'right', 'right', 'right'], '95%', None)
NAMES = ['أحمد حسن', 'منى السيد', 'كريم فتحي', 'هدى علي', 'سامي عادل', 'نادر يوسف', 'رانيا كمال', 'طارق سعيد', 'ليلى مراد']
R = [['م', 'الاسم', 'الأساسي', 'بدلات', 'حوافز', 'تأمينات', 'ضرائب', 'الصافي']] + [[str(i + 1), x] + [m(100, 9000) for _ in range(6)] for i, x in enumerate(NAMES)]
D['payroll_wide'] = (CSS % ('rtl', 'A4 landscape', 'Arial', '10pt', '.6pt solid #888') + '<h3>كشف مرتبات</h3>', [R], ['center', 'right'] + ['center'] * 6, '100%', None)
# phones and 14-digit ids: a lost digit must never pass quietly
R = [['م', 'الاسم', 'رقم التليفون', 'الرقم القومي', 'المبلغ الفعلي', 'المبلغ المقترح']] + [[str(i + 1), x, '01' + random.choice('0125') + ''.join(random.choices('0123456789', k=8)), f'2{random.randint(60, 99)}{random.randint(1, 12):02d}{random.randint(1, 28):02d}' + ''.join(random.choices('0123456789', k=7)), '', ''] for i, x in enumerate(NAMES * 2)]
D['names_ids'] = (CSS % ('rtl', 'A4', 'Arial', '10pt', '.6pt solid #333') + '<h3>بيان بالاسماء</h3>', [R], ['center', 'right', 'center', 'center', 'center', 'center'], '100%', None)
R = [['الشهر', 'الايرادات', None, 'المصروفات', None], [None, 'نقدي', 'شيكات', 'نقدي', 'شيكات']] + [[x] + [m() for _ in range(4)] for x in ['يناير', 'فبراير', 'مارس', 'ابريل', 'مايو']]
D['merged_head'] = (CSS % ('rtl', 'A4', 'Arial', '12pt', '.8pt solid #444') + '<h3>ملخص</h3>', [R], ['center'] * 5, '90%', {(0, 0): 'rowspan=2', (0, 1): 'colspan=2', (0, 3): 'colspan=2'})
# several tables under each other sharing the same columns, small print
S = []
for k in range(4):
    rows = [[str(i + 1), m(), '', '', x, ''] for i, x in enumerate(random.sample(['ايجار المقر', 'كهرباء ومياه', 'صيانة الاجهزة', 'ادوات مكتبية', 'نقل ومواصلات', 'دعاية واعلان'], random.randint(2, 5)))]
    S.append([['م', 'مصري', 'دولار', 'يورو', 'بيان', 'رقم الشيك']] + rows + [['', f'{sum(num(r[1]) for r in rows):,.2f}', '0.00', '0.00', 'الاجمالي', '']])
D['stacked'] = (CSS % ('rtl', 'A4', 'Arial', '8pt', '.5pt solid #999') + '<style>table{table-layout:fixed}td:nth-child(1){width:5%%}td:nth-child(2){width:17%%}td:nth-child(3),td:nth-child(4){width:10%%}td:nth-child(6){width:14%%}</style>'.replace('%%', '%'), S, ['center', 'center', 'center', 'center', 'right', 'center'], '100%', None)

# short statement: few tall rows, one word per header, notes in a few rows only, total row merged across two columns
v = [random.randint(3000, 190000) + random.choice([0, .8, .5]) for _ in range(6)]
R = [['م', 'جنية', 'بيان', 'ملاحظات']] + [[str(i + 1), f'{v[i]:,.2f}', x, 'شركة النور' if i in (2, 3) else ''] for i, x in enumerate(['مرتبات الموظفين لمكتب الادارة', 'أ/ سمير فؤاد', 'كسب عمل ومساهمة تكافلية شهر نوفمبر', 'التامينات الاجتماعية', 'رسوم تجديد الرخصة', 'التامينات الاجتماعية لمجلس الادارة'])] + [['', f'{sum(v):,.2f}', 'الاجمالي', None]]
D['statement'] = (CSS % ('rtl', 'A4', 'Arial', '10pt', '.6pt solid #777') + '<style>td{padding:6pt 5pt!important;white-space:nowrap}</style><div style="display:flex;justify-content:space-between;margin:20pt 0 40pt"><span>شركة المثال</span><span>Sample Co</span></div><h3>بيان شيك</h3>', [R], ['center', 'center', 'right', 'right'], '72%', {(7, 2): 'colspan=2'})

# a designed page: coloured banner with a number in a circle, pills, a framed list, a coloured table head, own page number
STYLED = '''<!DOCTYPE html><html dir="rtl"><meta charset="utf-8"><style>@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;font-family:Arial}.p{height:296mm;padding:16mm 12mm;position:relative;break-after:page}.b{background:#5cc8ce;border-radius:14px;color:#fff;text-align:center;font-weight:700;font-size:22pt;padding:18px 110px;position:relative}.n{position:absolute;right:16px;top:50%;margin-top:-19px;width:38px;height:38px;line-height:38px;border-radius:50%;background:#d93a3a;font-size:14pt}.c{display:flex;justify-content:center;gap:14px;margin:18px}.c span{border:1.5px solid #5cc8ce;border-radius:14px;padding:6px 18px;color:#2a979d}.x{border:1.5px solid #cfe8ea;border-radius:10px;padding:10px 16px}.l{display:flex;align-items:center;border-bottom:1px dotted #9cd;height:32px;font-size:10.5pt}.l b{flex:1;font-weight:400}.l i{font-style:normal;width:26px;height:26px;line-height:24px;text-align:center;border:1.3px solid #5cc8ce;border-radius:6px;color:#2a979d;margin-left:10px}.f{position:absolute;bottom:8mm;left:12mm;right:12mm;display:flex;justify-content:space-between;color:#999;font-size:9pt}table{border-collapse:collapse;width:80%;margin:20px auto;text-align:center}td{border:1px solid #000;padding:4px}</style>
<div class=p><div class=b><span class=n>7</span>اختبارات تجريبية في مادة العلوم العامة للصف الأول</div><div class=c><span>الزمن: ساعة ونصف</span><span>نماذج كثيرة</span></div><div class=x>''' + ''.join(f'<div class=l><i>{i}</i><b>نموذج استرشادي رقم {i}</b><span>{i + 2} أسئلة</span></div>' for i in range(1, 9)) + '''</div><div class=f><span>منصة المثال</span><span>1</span><span>الفصل الأول</span></div></div>
<div class=p><div class=b style="padding:8px">النموذج الأول</div><p>أ) ما هو التبخر؟</p><table><tr style="background:#2a979d;color:#fff"><td>السؤال<td>الدرجة<tr><td>الأول<td>10.00<tr><td>الثاني<td>15.00</table><div class=f><span>منصة المثال</span><span>2</span><span>الفصل الأول</span></div></div>'''
open('styled.html', 'w').write(STYLED)
# the same two pages, then a page with a table from edge to edge: it must not move the other pages
open('wide.html', 'w').write(STYLED + '<div class=p style="padding:16mm 0"><table border=1 style="border-collapse:collapse;width:100%;text-align:center">' + ('<tr>' + ''.join(f'<td>بند {i}<td>{i}00.00' for i in range(1, 4))) * 4 + '</table></div>')
# bold words inside a normal paragraph; one copy in a font whose PDF only draws the letters thicker, one whose font has a real bold
BOLD = '''<meta charset=utf-8><style>@page{size:A4;margin:18mm}body{font:12pt Arial;line-height:1.7;direction:rtl}</style><h2 style="text-align:center">إقرار <span style="font-weight:400">تجريبي</span></h2>
<p>هذه فقرة عادية وفيها <b>كلمة تقيلة</b> في النص، ثم كلام عادي بعدها حتى ينزل السطر إلى سطر ثان، وفيها <b>المبلغ 1,250.75 جنيه</b>، وبعده كلام عادي أيضا لنرى هل يرجع عاديا.</p><p><b>ملحوظة:</b> الموعد يوم 15/3/2027 الساعة العاشرة.</p><p>هذا سطر ينتهي بكلمة <b>مهمة.</b></p><p><b>هذه فقرة كلها تقيلة من أولها إلى آخرها في هذا الملف.</b></p><p dir=ltr>Total is <b>450.00 EGP</b> only, (<b>paid</b>) today.</p><table border=1 style="border-collapse:collapse;width:80%"><tr><td>البيان</td><td><b>القيمة</b> بالجنيه</td></tr><tr><td>إيجار</td><td>100.00</td></tr></table>'''
open('bold.html', 'w').write(BOLD)
# words side by side at slightly different heights, a small number beside a big title, rows over dotted lines
open('rows.html', 'w').write('''<meta charset=utf-8><style>@page{size:A4;margin:0}body{margin:0;font:14px Arial;direction:rtl}div,span{position:absolute;white-space:nowrap}.b{left:50px;right:50px;top:60px;height:80px;background:#5cc8ce;border-radius:14px}.t{left:220px;width:350px;top:80px;text-align:center;color:#fff;font-size:28px}.n{left:680px;top:82px;width:36px;height:36px;line-height:36px;border-radius:50%;background:#d93a3a;color:#fff;text-align:center;font-size:16px}.p{border:1.5px solid #5cc8ce;border-radius:12px;height:36px;width:150px;top:180px}.q{color:#2a979d;width:150px;text-align:center}.l{left:60px;right:60px;height:33px;border-bottom:1px dotted #58a}.l *{position:absolute;text-decoration:none;font-style:normal;font-weight:400}.l i{right:0;top:3px;width:26px;height:26px;line-height:26px;text-align:center;border:1px solid #5cc8ce;border-radius:6px;box-sizing:border-box}.l b{right:40px;top:8px}.l s{left:40px;top:4px;color:#888;font-size:13px}</style><div class=b></div><div class=t>اختبار تجريبي للصفوف</div><div class=n>7</div><div class=p style="left:120px"></div><div class=p style="left:320px"></div><div class=p style="left:520px"></div><span class=q style="left:120px;top:192px">نماذج كثيرة جدا</span><span class=q style="left:320px;top:184px">بالإجابات كلها</span><span class=q style="left:520px;top:190px">الزمن ساعة ونصف</span><span style="right:70px;top:250px;color:#888">اسم الطالب: ............................</span><div class=l style="top:330px"><i>1</i><b>نموذج تجريبي 1</b><s>3 أسئلة</s></div><div class=l style="top:363px"><i>2</i><b>نموذج تجريبي 2</b><s>4 أسئلة</s></div><div class=l style="top:397px"><i>3</i><b>نموذج تجريبي 3</b><s>5 أسئلة</s></div><div class=l style="top:430px"><i>4</i><b>نموذج تجريبي 4</b><s>6 أسئلة</s></div><div class=l style="top:464px"><i>5</i><b>نموذج تجريبي 5</b><s>7 أسئلة</s></div><div class=l style="top:497px"><i>6</i><b>نموذج تجريبي 6</b><s>8 أسئلة</s></div>''')
open('bold2.html', 'w').write(BOLD.replace('font:12pt Arial', 'font:12pt "Noto Naskh Arabic"'))
ans = {}
for n, (h, ts, al, w, sp) in D.items():
    open(n + '.html', 'w').write(h + '<br>'.join(table(t, al, w, sp, n in ('invoice', 'stacked', 'statement')) for t in ts)); ans[n] = ts
json.dump(ans, open('answers.json', 'w'), ensure_ascii=False)
subprocess.run(['node', '-e', "const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();await Promise.all([...%s,'styled','wide','bold','bold2','rows'].map(async n=>{const p=await b.newPage();await p.goto('file://'+process.cwd()+'/'+n+'.html');if(n==='styled'||n==='rows'){await p.emulateMedia({media:'print'});await p.setViewportSize({width:794,height:1123});require('fs').writeFileSync(n+'_pos.json',JSON.stringify(await p.evaluate(n=>{const f=t=>{const w=document.createTreeWalker(document.body,4);for(let n;n=w.nextNode();)if(n.data.includes(t)){const r=document.createRange(),i=n.data.indexOf(t);r.setStart(n,i);r.setEnd(n,i+t.length);const b=r.getBoundingClientRect();return[b.left*.75,b.right*.75,(b.top+b.bottom)*.375]}};return(n==='rows'?['اختبار تجريبي للصفوف','نماذج كثيرة جدا','بالإجابات كلها','الزمن ساعة ونصف','اسم الطالب','نموذج تجريبي 1','3 أسئلة','نموذج تجريبي 6','8 أسئلة']:['الزمن: ساعة ونصف','نماذج كثيرة','نموذج استرشادي رقم 8','10 أسئلة','منصة المثال','للصف الأول']).map(f)},n)))}await p.pdf({path:n+'_digital.pdf',preferCSSPageSize:true,printBackground:true})}));await b.close()})()" % json.dumps(list(D))], check=True)

def runs(d, ax, n):
    d = d if ax else d.T; o = np.zeros_like(d)
    for i, r in enumerate(d):
        e = np.flatnonzero(np.diff(np.r_[0, r.astype(np.int8), 0]))
        for a, b in zip(e[::2], e[1::2]):
            if b - a >= n: o[i, a:b] = 1
    return (o if ax else o.T).astype(bool)

def tilt(im, t):
    w, h = im.size; a = random.choice([-1, 1]) * random.uniform(t / 2, t); b = random.choice([-1, 1]) * random.uniform(t / 2, t)
    return im.transform((w, h), Image.AFFINE, (1, a, -a * h / 2, b, 1, -b * w / 2), resample=Image.BICUBIC, fillcolor=250)

for k, n in enumerate(D):
    subprocess.run(['pdftoppm', '-r', '200', '-png', '-singlefile', n + '_digital.pdf', n], check=True)
    src = Image.open(n + '.png').convert('L'); w, h = src.size; np.random.seed(seed + k)
    save = lambda im, tag, q=88: im.convert('RGB').save(f'{n}_{tag}.pdf', resolution=200, quality=q)
    # scan: ordinary office scanner
    im = tilt(src, .015).filter(ImageFilter.GaussianBlur(.6)).point(lambda v: min(253, int(40 + v * .86))); px = im.load()
    for _ in range(5000): px[random.randrange(w), random.randrange(h)] = random.randrange(150, 240)
    save(im, 'scan')
    # broken: lines cut into pieces, more tilt, shadow of the scanner lid
    im = tilt(src, .024).filter(ImageFilter.GaussianBlur(.7)).point(lambda v: min(253, int(50 + v * .8))); a = np.array(im)
    for _ in range(12000):
        x = random.randrange(w - 7); y = random.randrange(h - 7); q = a[y:y + 6, x:x + 6]; q[(q > 150) & (q < 240)] = 251
    a[:, 40:50] = np.minimum(a[:, 40:50], 215); save(Image.fromarray(a), 'broken')
    # fade: ruling disappears toward the left, soft text
    a = np.array(src).astype(float); d = a < 235; V = runs(d, 0, 38); H = runs(d, 1, 90) & ~V; x = np.linspace(0, 1, w)[None, :].repeat(h, 0); o = a.copy()
    o[V] = np.maximum(a[V], 255 - (7 + 130 * x[V] ** 2.2)); o[H] = np.maximum(a[H], 255 - (16 + 110 * x[H] ** 1.6))
    im = tilt(Image.fromarray(o.astype('uint8')), .012).resize((int(w * .74), int(h * .74)), Image.LANCZOS).filter(ImageFilter.GaussianBlur(.4)).resize((w, h), Image.BICUBIC)
    a = np.minimum(254, 28 + np.array(im).astype(float) * .89) + np.random.normal(0, 1.6, (h, w)); a[:, :26] -= 12
    save(Image.fromarray(a.clip(0, 255).astype('uint8')), 'fade', 76)
    # patchy: hair-thin grey ruling that the scanner caught well only here and there
    a = np.array(src).astype(float); o = a.copy()
    for m0, ax in ((V, 0), (H, 1)):
        L = h if ax == 0 else w; g = np.interp(np.arange(L), np.arange(0, L + 60, 60), [random.choice([16, 20, 24, 30, 30, 110]) for _ in range(0, L + 60, 60)]); f = g[:, None].repeat(w, 1) if ax == 0 else g[None, :].repeat(h, 0)
        o[m0] = np.maximum(a[m0], 255 - f[m0])
    for m0, ax in ((V, 0), (H, 1)):  # and only one pixel thick
        s = np.roll(m0, 1, 1 - ax if ax else 1) if ax == 0 else np.roll(m0, 1, 0); o[m0 & s] = 255
    im = tilt(Image.fromarray(o.astype('uint8')), .010).filter(ImageFilter.GaussianBlur(.45)); a = 30 + np.array(im).astype(float) * .88 + np.random.normal(0, 1.2, (h, w)); a[:, :20] -= 8
    save(Image.fromarray(a.clip(0, 255).astype('uint8')), 'patchy', 80)
