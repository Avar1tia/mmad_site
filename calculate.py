"""Учебный прототип Data Lake. Python 3.10+, стандартная библиотека.
Запуск: python calculate.py. Raw — зафиксированная ручная выписка из таблиц источников."""
import csv, json, statistics as st, math
from pathlib import Path
ROOT=Path(__file__).resolve().parent
SEED=2026
N=1000
M=2147483647
A=16807
SOURCES={
 'gdp':'https://fred.stlouisfed.org/data/MKTGDPRUA646NWDB',
 'cbr':'https://www.cbr.ru/hd_base/infl/?UniDbQuery.From=17.09.2013&UniDbQuery.Posted=True&UniDbQuery.To=14.12.2026'
}
def read_data():
    with (ROOT/'lake/raw/wdi_gdp.csv').open() as f:
        gd=list(csv.DictReader(f))
    cb=json.loads((ROOT/'lake/raw/cbr_december.json').read_text())
    g={int(r['date'][:4]):float(r['value_usd']) for r in gd}
    c={int(r['period'][3:]):[float(r[k].replace(',','.')) for k in ('rate','inflation')] for r in cb if r['period'].startswith('12.')}
    assert len(g)==len(gd)==len(c)==len(cb)==13 and set(g)==set(c)==set(range(2013,2026)), 'Нарушена полнота/уникальность ключей'
    rows=[]
    for year in sorted(g):
        y=g[year]/1e9
        rate,inf=c[year]
        assert math.isfinite(y) and y>0 and rate>=0 and all(map(math.isfinite,[rate,inf]))
        rows.append(dict(year=year,gdp_usd=g[year],gdp=y,rate=rate,inflation=inf))
    return rows
def stats(v):
    return dict(n=len(v),mean=st.mean(v),median=st.median(v),variance=st.variance(v),sd=st.stdev(v),min=min(v),max=max(v),cv=st.stdev(v)/st.mean(v)*100)
def regression(v):
    t=list(range(len(v))); xbar=st.mean(t); ybar=st.mean(v)
    sxx=sum((x-xbar)**2 for x in t); sxy=sum((x-xbar)*(y-ybar) for x,y in zip(t,v))
    b=sxy/sxx;a=ybar-b*xbar
    fits=[a+b*x for x in t]; sse=sum((y-f)**2 for y,f in zip(v,fits)); sst=sum((y-ybar)**2 for y in v)
    return dict(a=a,b=b,xbar=xbar,ybar=ybar,sxx=sxx,sxy=sxy,r2=1-sse/sst,fits=fits,sse=sse)
def growth(v):return [b/a-1 for a,b in zip(v,v[1:])]
def sim(v,h,n=N,seed=SEED,shift=0):
    assert 1<=seed<M and n>=1
    gs=growth(v); paths=[]; state=seed
    for _ in range(n):
        p=[]; y=v[-1]
        # Five draws regardless of horizon: same uniforms in control and forecast
        for j in range(5):
            state=A*state%M
            k=state*len(gs)//M
            y*=max(0.001,1+gs[k]+shift)
            if j<h:p.append(y)
        paths.append(p)
    cols=list(zip(*paths))
    def q(v,p):
        a=sorted(v); k=(len(a)-1)*p; i=int(k);return a[i]+(a[min(i+1,len(a)-1)]-a[i])*(k-i)
    return dict(mean=[st.mean(c) for c in cols],lo=[q(c,.05) for c in cols],hi=[q(c,.95) for c in cols],paths=paths,growth=gs,mean_growth=st.mean(gs))
def errors(actual,pred):
    e=[p-a for p,a in zip(pred,actual)]
    return dict(mae=st.mean(map(abs,e)),rmse=math.sqrt(st.mean(x*x for x in e)),mape=100*st.mean(abs(x)/a for x,a in zip(e,actual)),e=e)
def main():
    rows=read_data(); y=[r['gdp'] for r in rows]; tr=y[:10]; act=y[10:]
    rt=regression(tr); rf=regression(y)
    control_math=[rt['a']+rt['b']*t for t in range(10,13)]
    mc1=sim(tr,3); mc2=sim(y,5)
    future_math=[rf['a']+rf['b']*t for t in range(13,18)]
    em=errors(act,control_math); ec=errors(act,mc1['mean']); best='mc' if ec['rmse']<em['rmse'] else 'linear'
    result=dict(rows=rows,stats={k:stats([r[k] for r in rows]) for k in ['gdp','rate','inflation']},
        correlations=dict(growth_rate=st.correlation(growth(y),[r['rate'] for r in rows[1:]]),growth_inflation=st.correlation(growth(y),[r['inflation'] for r in rows[1:]])),
        rt=rt,rf=rf,control_math=control_math,control_mc=mc1['mean'],control_lo=mc1['lo'],control_hi=mc1['hi'],
        errors_math=em,errors_mc=ec,best=best,future_math=future_math,future_mc=mc2['mean'],future_lo=mc2['lo'],future_hi=mc2['hi'],
        growth_train=mc1['growth'],growth_all=mc2['growth'],mean_growth_train=mc1['mean_growth'],mean_growth_all=mc2['mean_growth'],n=N,seed=SEED,sources=SOURCES)
    (ROOT/'lake/curated').mkdir(exist_ok=True,parents=True)
    with (ROOT/'lake/curated/economy.csv').open('w',newline='',encoding='utf-8') as f:
        w=csv.DictWriter(f, fieldnames=rows[0].keys());w.writeheader();w.writerows(rows)
    with (ROOT/'lake/curated/scenarios.csv').open('w',newline='') as f:
        w=csv.writer(f);w.writerow(['scenario','test_2023','test_2024','test_2025']+['forecast_'+str(a) for a in range(2026,2031)])
        for i,(a,b) in enumerate(zip(mc1['paths'],mc2['paths']),1):w.writerow([i,*a,*b])
    (ROOT/'results.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    (ROOT/'site/data.js').write_text('const DATA = '+json.dumps(result,ensure_ascii=False)+';\n',encoding='utf-8')
    print(json.dumps({k:result[k] for k in ['stats','correlations','rt','rf','control_math','control_mc','errors_math','errors_mc','best','future_math','future_mc','future_lo','future_hi']},ensure_ascii=False,indent=2))
if __name__=='__main__':main()
