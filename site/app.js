"use strict";
const $=id=>document.getElementById(id);
const fmt=(n,d=2)=>n.toLocaleString("ru-RU",{minimumFractionDigits:d,maximumFractionDigits:d});
const mean=a=>a.reduce((s,n)=>s+n,0)/a.length;
const quantile=(a,p)=>{const s=[...a].sort((a,b)=>a-b),k=(s.length-1)*p,i=Math.floor(k);return s[i]+(s[Math.min(i+1,s.length-1)]-s[i])*(k-i)};
function simulate(v,h,count,seed,shift=0){
 const growth=v.slice(1).map((b,i)=>b/v[i]-1),cols=Array.from({length:h},()=>[]);let z=seed;
 for(let s=0;s<count;s++){let y=v.at(-1);for(let j=0;j<5;j++){z=(16807*z)%2147483647;const k=Math.floor(z/2147483647*growth.length);y*=Math.max(.001,1+growth[k]+shift);if(j<h)cols[j].push(y)}}
 return {mean:cols.map(mean),lo:cols.map(a=>quantile(a,.05)),hi:cols.map(a=>quantile(a,.95))};
}
function errors(actual,pred){const e=pred.map((p,i)=>p-actual[i]);return {mae:mean(e.map(Math.abs)),rmse:Math.sqrt(mean(e.map(x=>x*x))),mape:100*mean(e.map((x,i)=>Math.abs(x)/actual[i]))}}
const years=DATA.rows.map(r=>r.year), y=DATA.rows.map(r=>r.gdp);
const palette=['#182d42','#c46c3b','#226d9b'];
const charts={};
function plot(id,labels,sets,band=null){
 charts[id]={labels,sets,band};const cv=$(id);const bounds=cv.getBoundingClientRect(),DPR=window.devicePixelRatio||1,W=bounds.width,H=bounds.height;
 cv.width=Math.round(W*DPR);cv.height=Math.round(H*DPR);const c=cv.getContext('2d');c.scale(DPR,DPR);c.clearRect(0,0,W,H);
 const pad={l:60,r:18,t:12,b:34};let all=sets.flatMap(s=>s.values.filter(Number.isFinite));if(band)all.push(...band.lo.filter(Number.isFinite),...band.hi.filter(Number.isFinite));
 let lo=Math.min(...all),hi=Math.max(...all);lo=Math.max(0,lo-(hi-lo)*.12);hi=hi+(hi-lo)*.12||1;
 const X=i=>pad.l+i*(W-pad.l-pad.r)/(labels.length-1||1),Y=v=>H-pad.b-(v-lo)/(hi-lo)*(H-pad.t-pad.b);
 c.font='11px system-ui';c.fillStyle='#637385';c.strokeStyle='#e2e8ef';
 for(let j=0;j<5;j++){let v=lo+(hi-lo)*j/4,x=Y(v);c.beginPath();c.moveTo(pad.l,x);c.lineTo(W-pad.r,x);c.stroke();c.textAlign='right';c.fillText(fmt(v,hi<30?1:0),pad.l-8,x+4)}
 c.textAlign='center';for(let i=0;i<labels.length;i++)if(i===0||i===labels.length-1||i%Math.max(1,Math.ceil(labels.length/7))===0)c.fillText(labels[i],X(i),H-12);
 if(band){const indexes=band.lo.map((v,i)=>Number.isFinite(v)?i:-1).filter(i=>i>=0);c.fillStyle='rgba(138,190,224,.29)';c.beginPath();indexes.forEach((i,j)=>j?c.lineTo(X(i),Y(band.hi[i])):c.moveTo(X(i),Y(band.hi[i])));indexes.reverse().forEach(i=>c.lineTo(X(i),Y(band.lo[i])));c.closePath();c.fill()}
 for(const s of sets){c.strokeStyle=s.color;c.fillStyle=s.color;c.lineWidth=2.3;c.setLineDash(s.dash?[6,4]:[]);c.beginPath();let fresh=true;s.values.forEach((v,i)=>{if(!Number.isFinite(v)){fresh=true;return;}if(fresh){c.moveTo(X(i),Y(v));fresh=false}else c.lineTo(X(i),Y(v))});c.stroke();c.setLineDash([]);s.values.forEach((v,i)=>{if(Number.isFinite(v)){c.beginPath();c.arc(X(i),Y(v),3.1,0,Math.PI*2);c.fill()}})}
 const tip=cv.nextElementSibling;
 cv.onpointermove=e=>{const i=Math.min(labels.length-1,Math.max(0,Math.round((e.clientX-cv.getBoundingClientRect().left-pad.l)/(W-pad.l-pad.r)*(labels.length-1))));if(tip)tip.textContent=labels[i]+' · '+sets.filter(s=>Number.isFinite(s.values[i])).map(s=>s.name+': '+fmt(s.values[i])).join(' · ')};
 cv.onpointerleave=()=>{if(tip)tip.textContent=''};
}
function table(id,head,rows){$(id).innerHTML='<thead><tr>'+head.map(s=>'<th>'+s+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr'+(r.highlight?' class="highlight"':'')+'>'+r.map(s=>'<td>'+s+'</td>').join('')+'</tr>').join('')+'</tbody>'}
function update(count,seed,shock){
 const c=simulate(y.slice(0,10),3,count,seed),f=simulate(y,5,count,seed,shock/100),em=errors(y.slice(10),DATA.control_math),ec=errors(y.slice(10),c.mean),winner=ec.rmse<em.rmse?'Монте-Карло':'Регрессия';
 $('winner').textContent=winner;$('winner-rmse').textContent=fmt(Math.min(em.rmse,ec.rmse));
 table('errors',['Метрика','Регрессия','Монте-Карло'],[['MAE, млрд',fmt(em.mae),fmt(ec.mae)],['RMSE, млрд',fmt(em.rmse),fmt(ec.rmse)],['MAPE, %',fmt(em.mape),fmt(ec.mape)]]);
 $('verdict').textContent='Минимальный RMSE: '+winner+'.';
 plot('control',[2023,2024,2025],[{name:'Факт',values:y.slice(10),color:palette[0]},{name:'Регрессия',values:DATA.control_math,color:palette[1],dash:true},{name:'Монте-Карло',values:c.mean,color:palette[2],dash:true}]);
 const labels=[...years,2026,2027,2028,2029,2030],nulls=Array(12).fill(null),forecast=[...nulls,y.at(-1),...f.mean],band={lo:[...nulls,y.at(-1),...f.lo],hi:[...nulls,y.at(-1),...f.hi]};
 plot('future',labels,[{name:'Факт',values:[...y,...Array(5).fill(null)],color:palette[0]},{name:'Монте-Карло',values:forecast,color:palette[2],dash:true}],band);
 const rows=f.mean.map((m,i)=>{let r=[2026+i,fmt(m),fmt(f.lo[i]),fmt(f.hi[i])];r.highlight=i>=2;return r});
 table('forecast-table',['Год','Средний прогноз','P05','P95'],rows);
 $('status').textContent=(count===1000&&seed===2026&&shock===0?'Базовый расчёт':'Пользовательский сценарий')+' · '+count+' траекторий';
 return {control:c,forecast:f,em,ec};
}
function init(){
 $('source-gdp').href=DATA.sources.gdp;$('source-cbr').href=DATA.sources.cbr;
 $('raw').innerHTML=DATA.rows.map(r=>'<tr><td>'+r.year+'</td><td>'+fmt(r.gdp)+'</td><td>'+fmt(r.rate)+'</td><td>'+fmt(r.inflation)+'</td></tr>').join('');
 const statkeys=[['Среднее','mean'],['Медиана','median'],['Выборочная дисперсия','variance'],['Ст. отклонение','sd'],['Мин.','min'],['Макс.','max'],['Коэффициент вариации, %','cv']];
 table('stats',['Показатель','ВВП, млрд долл.','Ставка, %','Инфляция, %'],statkeys.map(([label,key])=>[label,...['gdp','rate','inflation'].map(k=>fmt(DATA.stats[k][key]))]));
 $('correlation').textContent='Корреляции темпа изменения ВВП со ставкой: '+fmt(DATA.correlations.growth_rate,4)+'; с инфляцией: '+fmt(DATA.correlations.growth_inflation,4)+'. Корреляция не доказывает причинность.';
 plot('history',years,[{name:'ВВП',values:y,color:palette[2]}]);plot('monetary',years,[{name:'Ставка',values:DATA.rows.map(r=>r.rate),color:palette[2]},{name:'Инфляция',values:DATA.rows.map(r=>r.inflation),color:palette[1]}]);
 const result=update(1000,2026,0);
 if(Math.abs(result.ec.rmse-DATA.errors_mc.rmse)>1e-8||result.forecast.mean.some((v,i)=>Math.abs(v-DATA.future_mc[i])>1e-8))throw Error('Несовпадение базового расчёта');
 $('shock').addEventListener('input',()=>{$('shockval').textContent=fmt(+ $('shock').value,1)});
 $('run').addEventListener('click',()=>{let seed=+$('seed').value,n=+$('count').value;if(!Number.isInteger(seed)||seed<1||seed>1e6||!Number.isInteger(n)||n<100||n>10000){$('status').textContent='Введите целое начальное состояние 1–1 000 000 и число сценариев 100–10 000.';return;}update(n,seed,+$('shock').value)});
 $('reset').addEventListener('click',()=>{$('seed').value=2026;$('count').value=1000;$('shock').value=0;$('shockval').textContent='0,0';update(1000,2026,0)});
 new ResizeObserver(()=>{for(const [id,d] of Object.entries(charts))plot(id,d.labels,d.sets,d.band)}).observe(document.querySelector('main'));
}
if(typeof document!=='undefined')init();
if(typeof module!=='undefined')module.exports={simulate,errors};
