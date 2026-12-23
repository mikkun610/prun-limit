// data.js（GitHub Pages 版）— 同梱の記録を読み、選んだ品は FIO から最新の ask・bid と日足を取る
// onData({ticker: rows}), onMeta(meta), onError(message)
window.loadData = function (onData, onMeta, onError) {
  fetch('data/meta.json', { cache: 'no-cache' }).then(r => r.json()).then(onMeta).catch(() => {});
  fetch('data/daily.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw 0; return r.json(); })
    .then(j => { const out = {}; for (const [t, rows] of Object.entries(j)) out[t] = rows.filter(r => r.length >= 6 && r[5] > 0 && r[3] > 0); onData(out); })
    .catch(() => onError('同梱の記録を読み込めませんでした。'));
};
// 日足 1行 = [UTCの通算日, 終値, 高値, 安値, 取引額, 取引数]。今日（UTC）の途中の行は入れない
window.loadLive = function (t, cb) {
  const FIO = 'https://rest.fnar.net/exchange/', TTL = 10 * 60 * 1000, key = 'live:' + t;
  try { const c = JSON.parse(localStorage.getItem(key) || 'null'); if (c && Date.now() - c.at < TTL) { cb(c); return; } } catch (e) {}
  const today = Math.floor(Date.now() / 86400000);
  const start = (today - 14) * 86400000;
  const pq = fetch(FIO + encodeURIComponent(t) + '.IC1').then(r => r.ok ? r.json() : null).then(j => {
    if (!j) return null;
    const ask = +(j.Ask ?? j.ask), bid = +(j.Bid ?? j.bid), ts = Date.parse(j.Timestamp ?? j.timestamp) || Date.now();
    return { ask: ask > 0 ? ask : NaN, bid: bid > 0 ? bid : NaN, ts };
  }).catch(() => null);
  const pd = fetch(FIO + 'cxpc/' + encodeURIComponent(t) + '.IC1/' + start).then(r => r.ok ? r.json() : null).then(j => {
    if (!Array.isArray(j)) return null;
    return j.filter(d => d.Interval === 'DAY_ONE' && d.Traded > 0 && d.Low > 0 && d.DateEpochMs < today * 86400000)
      .map(d => [Math.floor(d.DateEpochMs / 86400000), +d.Close, +d.High, +d.Low, +d.Volume, +d.Traded]);
  }).catch(() => null);
  Promise.all([pq, pd]).then(([quote, rows]) => {
    const r = { at: Date.now(), quote, rows };
    if (quote || rows) { try { localStorage.setItem(key, JSON.stringify(r)); } catch (e) {} }
    cb(r);
  });
};
