// model.js — 指値の約定確率の計算（画面やデータの読み込みに依存しない）
// 日足 1行 = [日(UTCの通算日), 終値, 高値, 安値, 取引額, 取引数]
// 使い方: Model.load({HOP:[[...],...], ...}) → Model.priceFor(...), Model.bestEV(...)

const N0=30,LB=7,TS=[1,2,3,5,7];
let DATA={},POOL=null,TICK={};
const fmt=v=>{if(!isFinite(v))return'–';const a=Math.abs(v);return a>=1000?Math.round(v).toLocaleString('ja-JP'):a>=100?v.toFixed(0):a>=10?v.toFixed(1):v.toFixed(2)};
const erf=x=>{const s=Math.sign(x);x=Math.abs(x);const t=1/(1+.3275911*x);return s*(1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-x*x))};
const Phi=z=>.5*(1+erf(z/Math.SQRT2));
const phi=z=>Math.exp(-z*z/2)/Math.sqrt(2*Math.PI);
function solve(A,b){const n=b.length,M=A.map((r,i)=>[...r,b[i]]);for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;[M[c],M[p]]=[M[p],M[c]];const d=M[c][c]||1e-12;for(let r=0;r<n;r++){if(r===c)continue;const f=M[r][c]/d;for(let k=c;k<=n;k++)M[r][k]-=f*M[c][k]}}return M.map((r,i)=>r[n]/(r[i]||1e-12))}
function lstsq(X,y){const k=X[0].length,A=Array.from({length:k},()=>Array(k).fill(0)),b=Array(k).fill(0);X.forEach((r,n)=>{for(let i=0;i<k;i++){b[i]+=r[i]*y[n];for(let j=0;j<k;j++)A[i][j]+=r[i]*r[j]}});return solve(A,b)}
const sg=v=>(v>=0?'+ ':'− ')+Math.abs(v).toFixed(2);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
// rows: [day, close, high, low, volume, traded]
function refAt(a,i){let v=0,n=0;for(let j=Math.max(0,i-LB);j<i;j++){v+=a[j][4];n+=a[j][5]}return v/n}
function feats(a){const r=a.map(d=>Math.log(d[2]/d[3])).sort((x,y)=>x-y),vw=a.map(d=>d[4]/d[5]),dl=[];for(let i=1;i<vw.length;i++)dl.push(Math.log(vw[i]/vw[i-1]));const m=dl.reduce((s,v)=>s+v,0)/dl.length;const sd=Math.sqrt(dl.reduce((s,v)=>s+(v-m)**2,0)/dl.length);const u=a.map(d=>d[5]).sort((x,y)=>x-y);return{rng:r[r.length>>1],vol:sd||.03,units:u[u.length>>1]}}
function windows(a,T,side){const o=[];for(let i=LB;i<=a.length-T;i++){const ref=refAt(a,i);let ex=side==='buy'?Infinity:0;for(let j=i;j<i+T;j++)ex=side==='buy'?Math.min(ex,a[j][3]):Math.max(ex,a[j][2]);o.push([Math.log(ex/ref),ref,i])}return o}
function fit(){POOL={};TICK={};for(const side of['buy','sell']){const X=[],S=[],Y=[];for(const[t,a]of Object.entries(DATA)){if(a.length<LB+3)continue;const f=feats(a),xs=[],ys=[];for(const T of TS)for(const[y]of windows(a,T,side)){X.push([1,f.rng,f.vol,Math.log(T)]);S.push([1,Math.log(f.rng+.005),Math.log(f.vol+.005),Math.log(T)]);Y.push(y);xs.push([1,Math.log(T)]);ys.push(y)}if(ys.length<5)continue;const cb=lstsq(xs,ys);const res=ys.map((y,i)=>y-dot(cb,xs[i]));const sd=Math.sqrt(res.reduce((s,v)=>s+v*v,0)/res.length)+1e-4;TICK[t+side]=[cb[0],cb[1],sd,a.length]}if(!Y.length)continue;const bm=lstsq(X,Y);const r=Y.map((y,i)=>Math.log(Math.abs(y-dot(bm,X[i]))+1e-6));const bs=lstsq(S,r);bs[0]+=.635;POOL[side]=[bm,bs]}}
function params(side,T,f){const[bm,bs]=POOL[side];return[dot(bm,[1,f.rng,f.vol,Math.log(T)]),Math.exp(dot(bs,[1,Math.log(f.rng+.005),Math.log(f.vol+.005),Math.log(T)]))]}
function pPrice(t,side,x,T,f){const[m2,s2]=params(side,T,f);const p2=side==='buy'?Phi((x-m2)/s2):1-Phi((x-m2)/s2);const k=TICK[t+side];if(!k)return p2;const m1=k[0]+k[1]*Math.log(T),w=k[3]/(k[3]+N0);const p1=side==='buy'?Phi((x-m1)/k[2]):1-Phi((x-m1)/k[2]);return w*p1+(1-w)*p2}
function dens(t,side,x,T,f){const[m2,s2]=params(side,T,f);let d=phi((x-m2)/s2)/s2;const k=TICK[t+side];if(!k)return d;const m1=k[0]+k[1]*Math.log(T),w=k[3]/(k[3]+N0);return w*phi((x-m1)/k[2])/k[2]+(1-w)*d}
function avail(seg,p,side){let s=0;for(const d of seg){const h=d[2],l=d[3],n=d[5],vw=d[4]/n;if(side==='buy'&&l<p)s+=(h<=p||h===l)?n:n*Math.max(0,Math.min(1,(h-vw)/(h-l)));if(side==='sell'&&h>p)s+=(l>=p||h===l)?n:n*Math.max(0,Math.min(1,(vw-l)/(h-l)))}return s}
const QC={};
function qf(t,side,x,T,q){if(!q||!DATA[t])return 1;const a=DATA[t],Ti=Math.max(1,Math.round(T));const key=t+side+Ti;const W=QC[key]||(QC[key]=windows(a,Ti,side));let hit=0,ok=0;for(const[y,ref,i]of W){if(side==='buy'?y<x:y>x){hit++;if(avail(a.slice(i,i+Ti),ref*Math.exp(x),side)>=q)ok++}}return hit?(ok+1)/(hit+2):.5}
function pFill(t,side,x,T,q,f){return pPrice(t,side,x,T,f)*qf(t,side,x,T,q)}
// 約定しなかったとき、期限の日の気配（買い=高値をaskの代わり、売り=安値をbidの代わり）が今からどれだけ動くか。y と同時の正規分布とみなす
let QT={},QP={};
function pearson(a,b){const n=a.length,ma=a.reduce((s,v)=>s+v,0)/n,mb=b.reduce((s,v)=>s+v,0)/n;let c=0,va=0,vb=0;for(let i=0;i<n;i++){c+=(a[i]-ma)*(b[i]-mb);va+=(a[i]-ma)**2;vb+=(b[i]-mb)**2}return c/Math.sqrt(va*vb||1)}
const med=v=>{const s=[...v].sort((x,y)=>x-y);return s[s.length>>1]};
function fitQuote(){QT={};QP={};for(const side of['buy','sell']){const rows=[];for(const[t,a]of Object.entries(DATA)){if(a.length<LB+3)continue;const X=[],D=[],Y=[],L=[];for(const T of TS)for(const[y,ref,i]of windows(a,T,side)){const q0=side==='buy'?a[i-1][2]:a[i-1][3],qT=side==='buy'?a[i+T-1][2]:a[i+T-1][3];X.push([1,Math.log(T)]);D.push(Math.log(qT/q0));Y.push(y);L.push(T)}if(D.length<8)continue;const cm=lstsq(X,D);const res=D.map((d,i)=>d-dot(cm,X[i]));const cs=lstsq(X,res.map(r=>Math.abs(r)*1.2533));const my={};L.forEach((T,i)=>{(my[T]=my[T]||[]).push(Y[i])});const mm={};for(const T in my)mm[T]=my[T].reduce((s,v)=>s+v,0)/my[T].length;const rho=pearson(Y.map((y,i)=>y-mm[L[i]]),res);QT[t+side]=[cm,cs,rho,a.length];rows.push([cm,cs,rho,feats(a).vol])}if(!rows.length)continue;QP[side]=[[med(rows.map(r=>r[0][0])),med(rows.map(r=>r[0][1]))],[med(rows.map(r=>r[1][0]/Math.max(r[3],1e-3))),med(rows.map(r=>r[1][1]/Math.max(r[3],1e-3)))],med(rows.map(r=>r[2]))]}}
function qParams(t,side,T,f){const p=QP[side];if(!p)return[0,.03,0];const lt=Math.log(T),mdp=p[0][0]+p[0][1]*lt,sdp=Math.max((p[1][0]+p[1][1]*lt)*f.vol,1e-3);const k=QT[t+side];if(!k)return[mdp,sdp,p[2]];const w=k[3]/(k[3]+N0);return[w*(k[0][0]+k[0][1]*lt)+(1-w)*mdp,w*Math.max(k[1][0]+k[1][1]*lt,1e-3)+(1-w)*sdp,w*k[2]+(1-w)*p[2]]}
function ppf(p){let lo=-8,hi=8;for(let k=0;k<60;k++){const m=(lo+hi)/2;if(Phi(m)<p)lo=m;else hi=m}return(lo+hi)/2}
function quoteIfUnfilled(t,side,P,T,f,q0){const[md,sd,rho]=qParams(t,side,T,f);P=Math.min(Math.max(P,1e-6),1-1e-6);const z=ppf(P),lam=phi(z)/(1-P);return q0*Math.exp(md+(side==='buy'?1:-1)*rho*sd*lam+sd*sd/2)}
// 1個あたりの期待値。買い=費用、売り=受取。期限で注文を取り消し、残りは買い：min(なしの損, 期限のask)、売り：max(持ち続ける値打ち, 期限のbid)
function expVal(c,x){const P=pFill(c.t,c.side,x,c.T,c.q,c.f),p=c.ref*Math.exp(x);let alt=quoteIfUnfilled(c.t,c.side,P,c.T,c.f,c.q0);if(c.side==='buy'&&isFinite(c.loss))alt=Math.min(alt,c.loss);if(c.side==='sell'&&isFinite(c.keep))alt=Math.max(alt,c.keep);const lk=c.rate?lockDays(c,x):0;const v=P*p+(1-P)*alt;return{v:c.side==='buy'?v+c.rate*p*lk:v-c.rate*p*lk,P,alt}}
function bestEV(c){let best=null;for(let k=0;k<=160;k++){const x=-.4+.8*k/160,p=c.ref*Math.exp(x);if(c.side==='buy'?p>=c.q0:p<=c.q0)continue;const e=expVal(c,x);if(!best||(c.side==='buy'?e.v<best.v:e.v>best.v))best={...e,x,p}}if(!best||(c.side==='buy'?best.v>=c.q0:best.v<=c.q0))return{x:Math.log(c.q0/c.ref),p:c.q0,v:c.q0,P:1,alt:c.q0,now:true};return best}
function priceFor(t,side,P,T,q,f,ref){let lo=-.6,hi=.6;if(pFill(t,side,side==='buy'?hi:lo,T,q,f)<P)return NaN;for(let k=0;k<40;k++){const m=(lo+hi)/2,p=pFill(t,side,m,T,q,f);if((p<P)===(side==='buy'))lo=m;else hi=m}return ref*Math.exp((lo+hi)/2)}

function lockDays(c,x){let s=0;const n=40;for(let k=0;k<n;k++){const tt=c.T*(k+.5)/n;s+=1-pPrice(c.t,c.side,x,Math.max(tt,.05),c.f)}return s*c.T/n}

function load(data){DATA={};for(const[t,rows]of Object.entries(data))DATA[t]=rows;for(const k in QC)delete QC[k];fit();fitQuote()}
const Model={load,get data(){return DATA},get pool(){return POOL},get tick(){return TICK},N0,LB,TS,refAt,feats,windows,params,pPrice,pFill,dens,qf,priceFor,expVal,bestEV,lockDays,quoteIfUnfilled,fmt,Phi};
if(typeof window!=='undefined')window.Model=Model;
if(typeof module!=='undefined')module.exports=Model;
