// app.js — 画面（入力を読み、Model で計算し、結果を描く）
{
const $ = i => document.getElementById(i);
const M = window.Model, fmt = M.fmt;
const num = (i, d = NaN) => { const v = $(i).value; return v === '' ? d : (isFinite(+v) ? +v : d); };
let META = {}, DATA0 = {};
const LIVE = {};   // 品ごとの最新の ask・bid（取れる置き場のときだけ）

function state() {
  const side = $('side_sell').checked ? 'sell' : 'buy';
  const mode = side === 'buy' ? ($('bm_prob').checked ? 'prob' : 'ev') : ($('sm_money').checked ? 'money' : $('sm_ev').checked ? 'ev' : 'prob');
  const t = $('tk').value, a = M.data[t];
  let f, ref;
  if (!a) { f = { rng: num('mrng', 6) / 100, vol: num('mvol', 3) / 100 }; ref = num('mref', 1000) || 1000; }
  else { f = M.feats(a); ref = M.refAt(a, a.length); }
  const typed = side === 'buy' ? num('ask') : num('bid');
  const lv = LIVE[t], live = lv ? (side === 'buy' ? lv.ask : lv.bid) : NaN;
  const quote = isFinite(typed) ? typed : live;
  const q0 = isFinite(quote) ? quote : a ? (side === 'buy' ? a[a.length - 1][2] : a[a.length - 1][3]) : ref * (side === 'buy' ? 1.04 : 0.96);
  return {
    t, a, side, mode, f, ref, q0, quoteGiven: isFinite(quote), liveUsed: !isFinite(typed) && isFinite(live), liveTs: lv && lv.ts,
    q: Math.max(0, num('qty', 0)), T: Math.min(14, Math.max(0.5, num('days', 3))),
    P: Math.min(0.99, Math.max(0.05, num('target', 80) / 100)), money: num('money'),
    price: num('price'), loss: side === 'buy' ? num('loss') : NaN, keep: side === 'sell' ? num('keep') : NaN,
    rate: Math.max(0, num('rate', 0)) / 100
  };
}

function recommend(c) {
  if (c.mode === 'ev') return M.bestEV(c).p;
  if (c.mode === 'money') return c.q > 0 && isFinite(c.money) ? c.money / c.q : NaN;
  return M.priceFor(c.t, c.side, c.P, c.T, c.q, c.f, c.ref);
}

function draw(c, xp) {
  const svg = $('ch'), W = svg.clientWidth || 360, H = 300, L = 40, R = 10, T0 = 12, B = 34;
  const xs = []; for (let k = 0; k <= 120; k++) xs.push(-.3 + .6 * k / 120);
  const P = xs.map(x => M.pFill(c.t, c.side, x, c.T, c.q, c.f)), D = xs.map(x => M.dens(c.t, c.side, x, c.T, c.f));
  const dm = Math.max(...D) || 1, X = x => L + (x + .3) / .6 * (W - L - R), Y = p => T0 + (1 - p) * (H - T0 - B);
  const ticks = W < 420 ? [-.2, 0, .2] : [-.3, -.2, -.1, 0, .1, .2, .3];
  let g = '';
  for (const p of [0, .5, 1]) g += `<line x1="${L}" x2="${W - R}" y1="${Y(p)}" y2="${Y(p)}" stroke="var(--line)"/><text x="${L - 5}" y="${Y(p) + 4}" text-anchor="end">${p * 100}%</text>`;
  for (const x of ticks) g += `<text x="${X(x)}" y="${H - 16}" text-anchor="middle">${fmt(c.ref * Math.exp(x))}</text><text x="${X(x)}" y="${H - 3}" text-anchor="middle">${x === 0 ? '基準' : (x > 0 ? '+' : '') + Math.round(x * 100) + '%'}</text>`;
  const area = 'M' + X(xs[0]) + ',' + Y(0) + xs.map((x, i) => 'L' + X(x).toFixed(1) + ',' + Y(D[i] / dm * .9).toFixed(1)).join('') + 'L' + X(xs[xs.length - 1]) + ',' + Y(0) + 'Z';
  const line = xs.map((x, i) => (i ? 'L' : 'M') + X(x).toFixed(1) + ',' + Y(P[i]).toFixed(1)).join('');
  g += `<path d="${area}" fill="var(--fill)"/><path d="${line}" fill="none" stroke="var(--ink)" stroke-width="2.5"/>`;
  const mk = (v, col, lab, dy, dash) => { if (!isFinite(v)) return ''; const x = Math.log(v / c.ref); if (x < -.3 || x > .3) return ''; return `<line x1="${X(x)}" x2="${X(x)}" y1="${T0}" y2="${H - B}" stroke="${col}" stroke-width="2" ${dash ? 'stroke-dasharray="4 3"' : ''}/><text x="${X(x) + 4}" y="${T0 + 12 + dy}" style="fill:${col}">${lab}</text>`; };
  g += mk(c.q0, 'var(--acc)', c.side === 'buy' ? 'ask' : 'bid', 16, true) + mk(c.ref * Math.exp(xp), 'var(--red)', '指値', 0, false);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = g;
}

function render() {
  const c = state();
  document.body.dataset.side = c.side;
  document.querySelectorAll('.only-buy').forEach(e => { e.hidden = c.side !== 'buy'; });
  document.querySelectorAll('.only-sell').forEach(e => { e.hidden = c.side !== 'sell'; });
  $('manual').hidden = !!c.a;
  $('l_target').hidden = c.mode !== 'prob';
  $('l_money').hidden = c.mode !== 'money';
  if (!M.pool || !M.pool.buy) { $('o_rec').textContent = '–'; return; }

  const rec = recommend(c);
  $('o_rec_l').textContent = { ev: c.side === 'buy' ? '期待費用が最小の指値' : '期待収入が最大の指値', prob: `${Math.round(c.P * 100)}%で約定する指値`, money: '欲しい金額になる指値' }[c.mode];
  $('o_rec').textContent = isFinite(rec) ? fmt(rec) : (c.mode === 'money' ? '数量と金額を入れてください' : '届かない');

  const pr = isFinite(c.price) ? c.price : rec;
  const xp = isFinite(pr) ? Math.log(pr / c.ref) : NaN;
  const ok = isFinite(xp);
  const p = ok ? M.pFill(c.t, c.side, xp, c.T, c.q, c.f) : NaN;
  const ev = ok ? M.expVal(c, xp) : null;
  const lock = ok ? M.lockDays(c, xp) : NaN;
  $('o_p').textContent = ok ? Math.round(p * 100) + '%' : '–';
  $('o_lock').textContent = ok ? lock.toFixed(1) + '日' : '–';
  $('o_ev').textContent = ev ? fmt(ev.v) : '–';
  if (ev) { const d = (c.side === 'buy' ? c.q0 - ev.v : ev.v - c.q0) * Math.max(c.q, 1); $('o_gain').textContent = (d >= 0 ? '+' : '') + fmt(d); } else $('o_gain').textContent = '–';
  $('o_alt').textContent = !ev ? '' : c.side === 'buy'
    ? (isFinite(c.loss) && ev.alt === c.loss ? `買えなかった分は、なしで出荷（1個 ${fmt(c.loss)} の損）として計算。` : `買えなかった分は、期限に ask で買うとして計算（見込み1個 ${fmt(ev.alt)}）。`)
    : (isFinite(c.keep) && ev.alt === c.keep ? `売れ残った分は、持ち続ける（1個 ${fmt(c.keep)} の値打ち）として計算。` : `売れ残った分は、期限に bid で売るとして計算（見込み1個 ${fmt(ev.alt)}）。`);

  const msgs = [];
  if (isFinite(rec) && (c.side === 'buy' ? rec >= c.q0 : rec <= c.q0)) msgs.push(c.side === 'buy' ? '待つより、今 ask で買うほうがいい。' : '待つより、今 bid に売るほうがいい。');
  if (c.mode === 'prob' && !isFinite(rec)) msgs.push(`この数量は${c.T}日では目標の確率に届きません。期限を延ばすか数量を減らしてください。`);
  if (c.q && c.a) { const sh = c.q / (c.f.units * c.T); if (sh > .15) msgs.push(`数量は期間中の取引量の約${Math.round(sh * 100)}%で、市場シェアの上限15%を超えます。`); }
  if (!c.quoteGiven && c.a) msgs.push(c.side === 'buy' ? '今の ask が空なので、前の日の高値で代わりに計算しています。' : '今の bid が空なので、前の日の安値で代わりに計算しています。');
  $('msg').replaceChildren(...msgs.map(m => { const d = document.createElement('p'); d.className = 'warn'; d.textContent = m; return d; }));

  const k = M.tick[c.t + c.side];
  $('info').textContent = !c.a ? '記録のない品は、全品に共通の式だけで計算します。' : `基準価格 ${fmt(c.ref)}（直近7日の平均）・記録 ${c.a.length}日・品ごとの式の比重 ${k ? Math.round(k[3] / (k[3] + M.N0) * 100) : 0}%・1日の取引数 ${fmt(c.f.units)}` + (c.liveUsed ? `・${c.side === 'buy' ? 'ask' : 'bid'} は FIO の最新値（${new Date(c.liveTs).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} 時点）` : '');
  draw(c, xp);

  let h = '<tr><th>期限</th><th>50%</th><th>80%</th><th>90%</th></tr>';
  for (const T of [1, 2, 3, 5, 7]) h += '<tr><td>' + T + '日</td>' + [.5, .8, .9].map(P => { const v = M.priceFor(c.t, c.side, P, T, c.q, c.f, c.ref); return '<td>' + (isFinite(v) ? fmt(v) : '届かない') + '</td>'; }).join('') + '</tr>';
  $('tbl').innerHTML = h;

  const pm = M.pool[c.side], sg = v => (v >= 0 ? '+ ' : '− ') + Math.abs(v).toFixed(2);
  $('model').textContent = `全品共通の式（${c.side === 'buy' ? '期限までの最安値' : '期限までの最高値'}の基準からの対数の差）：平均 = ${pm[0][0].toFixed(3)} ${sg(pm[0][1])}×値幅 ${sg(pm[0][2])}×値動き ${sg(pm[0][3])}×ln(日数)、σ = exp(${pm[1][0].toFixed(2)} ${sg(pm[1][1])}×ln値幅 ${sg(pm[1][2])}×ln値動き ${sg(pm[1][3])}×ln日数)。約定確率 = Φ((ln(指値/基準) − 平均)/σ)。`;
  $('calib').textContent = META.calib ? String(META.calib) : '';
}

document.addEventListener('input', render);
function live(t) {
  if (!window.loadLive || !t || t === '__new') return;
  window.loadLive(t, r => {
    if (r.quote) { LIVE[t] = r.quote; $('ask').placeholder = isFinite(r.quote.ask) ? 'FIO ' + fmt(r.quote.ask) + '（空ならこの値）' : '空なら前の日の高値'; $('bid').placeholder = isFinite(r.quote.bid) ? 'FIO ' + fmt(r.quote.bid) + '（空ならこの値）' : '空なら前の日の安値'; }
    if (r.rows && r.rows.length) {
      const m = new Map((DATA0[t] || []).map(x => [x[0], x])); for (const x of r.rows) m.set(x[0], x);
      DATA0[t] = [...m.values()].sort((a, b) => a[0] - b[0]); M.load(DATA0);
    }
    render();
  });
}
document.addEventListener('change', e => { if (e.target.id === 'tk') { $('price').value = ''; $('ask').value = ''; $('bid').value = ''; $('ask').placeholder = '空なら前の日の高値'; $('bid').placeholder = '空なら前の日の安値'; live(e.target.value); } render(); });
$('f').addEventListener('submit', e => e.preventDefault());
new ResizeObserver(() => render()).observe($('ch'));

window.loadData(data => {
  DATA0 = data; M.load(data);
  const sel = $('tk'), was = sel.value; sel.innerHTML = '';
  Object.keys(M.data).sort().forEach(t => { const o = document.createElement('option'); o.value = t; o.textContent = t; sel.appendChild(o); });
  const o = document.createElement('option'); o.value = '__new'; o.textContent = '記録のない品（手入力）'; sel.appendChild(o);
  const first = !was;
  sel.value = was && (M.data[was] || was === '__new') ? was : (M.data.HOP ? 'HOP' : sel.options[0].value);
  render(); if (first) live(sel.value);
}, meta => { META = meta || {}; render(); }, msg => { $('msg').textContent = msg; });
render();
}
