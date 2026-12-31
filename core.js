/* حِسبة — قواعد الحساب. مفيش هنا أي DOM، عشان نقدر نختبرها لوحدها.
   كل حركة = مبلغ ماشي من مكان لمكان (from -> to):
   a: حساب · c: كارت · p: شخص · g: جمعية · o:gold دهب · x: فئة مصروف · i: نوع دخل */
(function (root) {
'use strict';
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
const diff = (a, b) => Math.round((day(b) - day(a)) / 864e5);
const lastDom = (y, m) => new Date(y, m + 1, 0).getDate();
const onDay = (y, m, dom) => { const f = new Date(y, m, 1); return iso(new Date(f.getFullYear(), f.getMonth(), Math.min(dom, lastDom(f.getFullYear(), f.getMonth())))); };
const addMonths = (s, n, dom) => { const d = day(s); return onDay(d.getFullYear(), d.getMonth() + n, dom || d.getDate()); };
/* أول ميعاد شهري في اليوم ده أو بعده / آخر ميعاد في اليوم ده أو قبله */
const nextOn = (today, dom) => { const d = day(today), t = onDay(d.getFullYear(), d.getMonth(), dom); return t >= today ? t : onDay(d.getFullYear(), d.getMonth() + 1, dom); };
const prevOn = (today, dom) => { const d = day(today), t = onDay(d.getFullYear(), d.getMonth(), dom); return t <= today ? t : onDay(d.getFullYear(), d.getMonth() - 1, dom); };

const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
const flow = (S, node) => sum(S.tx, t => (t.to === node ? t.amount : 0) - (t.from === node ? t.amount : 0));
const accBal = (S, a) => a.open + flow(S, 'a:' + a.id);
const personBal = (S, p) => (p.open || 0) + flow(S, 'p:' + p.id);

const EARLY = 6;
/* رسالة شبه المرتب: مكتوب فيها راتب، أو مبلغ قريب منه أو أكبر حوالين يوم القبض */
const payLike = (S, x) => !!x.pay || (S.set.salary > 0 && x.amount >= S.set.salary * .8 && x.amount <= S.set.salary * 3 && Math.min(diff(x.date, nextOn(x.date, S.set.payday)), diff(prevOn(x.date, S.set.payday), x.date)) <= EARLY);
const payFix = (S, x) => { if (x.kind === 'buy' && !x.where && !x.wallet && x.avail == null && !x.flip && payLike(S, x)) { x.kind = 'in'; x.peer = 'i:salary'; } return x; };
function cycle(S, today) {
  /* المرتب ساعات بينزل قبل ميعاده بكام يوم (إجازة أو آخر الشهر): الدورة بتبدأ من يوم ما نزل فعلا */
  const early = d => S.tx.reduce((m, t) => t.from === 'i:salary' && t.amount >= (S.set.salary || 0) / 2 && t.date < d && t.date >= addDays(d, -EARLY) && t.date <= today && (!m || t.date < m) ? t.date : m, '');
  let start = prevOn(today, S.set.payday), next = nextOn(addDays(today, 1), S.set.payday); const e = early(next);
  if (e) { start = e; next = nextOn(addDays(next, 1), S.set.payday); } else start = early(start) || start;
  return { start, next, left: diff(today, next), days: diff(start, next), passed: diff(start, today) + 1 };
}
function planInfo(p, today) {
  let done = 0; while (done < p.months && addMonths(p.first, done) < today) done++;
  return { done, left: p.months - done, rem: (p.months - done) * p.monthly, next: done < p.months ? addMonths(p.first, done) : null };
}
function cardInfo(S, c, today) {
  const node = 'c:' + c.id, debt = c.open - flow(S, node);
  const due = nextOn(today, c.due), stmt = prevOn(addDays(due, -1), c.stmt);
  const plans = S.plans.filter(p => p.card === c.id).map(p => Object.assign({}, p, planInfo(p, today)));
  const rem = sum(plans, p => p.rem);
  const inst = sum(plans, p => p.next && p.next <= due ? p.monthly : 0);
  const after = sum(S.tx, t => t.from === node && t.date > stmt && !t.plan ? t.amount : 0);
  /* السداد بيقلل المطلوب الأول، ولو زاد بيغطي قسط الشهر */
  const mustPay = Math.max(0, debt - rem - after + inst);
  return { debt, due, stmt, issued: stmt <= today, plans, inst, after, mustPay,
    later: Math.max(0, Math.min(rem - inst, debt - mustPay - Math.min(after, debt))),
    /* ربح الأقساط بينزل شهر بشهر، والبنك مش بيحسبه في المديونية قبل ما ينزل */
    profit: sum(plans, p => (p.left - (p.next && p.next <= due ? 1 : 0)) * (p.fee || 0)),
    installments: Math.max(0, Math.min(rem, debt)), regular: Math.max(0, debt - rem), avail: c.limit - debt };
}
/* أدوار الجمعية: "1، 9 نص، 10". كل سهم بياخد نصيبه من القسط × عدد الشهور */
function parseTurns(text, members) {
  const L = latin(String(text)).split(/[،,+]|\sو\s?/).map(x => x.trim()).filter(Boolean).map(x => { const n = parseInt(x.match(/\d+/), 10), half = /نص|½|:\s*0?\.5/.test(x); return { n, share: half ? .5 : 1 }; });
  return L.length && L.every(t => t.n >= 1 && t.n <= members) && new Set(L.map(t => t.n)).size === L.length ? L.sort((a, b) => a.n - b.n) : null;
}
const turnsOf = g => { const L = g.turns || [{ n: g.turn, share: 1 }], all = sum(L, t => t.share), pot = g.members * g.monthly; return L.map(t => ({ n: t.n, share: t.share, amt: Math.round(pot * t.share / all * 100) / 100 })); };
function gamInfo(S, g) {
  const node = 'g:' + g.id, turns = turnsOf(g), openGot = g.got != null ? g.got : g.received ? 1 : 0;
  const paid = g.openPaid + S.tx.filter(t => t.to === node).length, got = Math.min(turns.length, openGot + S.tx.filter(t => t.from === node).length);
  turns.forEach((t, k) => { t.got = k < got; t.date = addMonths(g.start, t.n - 1); });
  const nextTurn = turns[got] || null, received = !nextTurn;
  const bal = g.openPaid * g.monthly - sum(turns.slice(0, openGot), t => t.amt) + flow(S, node);
  return { pot: nextTurn ? nextTurn.amt : turns[turns.length - 1].amt, all: sum(turns, t => t.amt), shares: sum(turns, t => t.share), turns, got, paid, received, bal, left: g.members - paid, turnDate: (nextTurn || turns[turns.length - 1]).date, next: paid < g.members ? addMonths(g.start, paid) : null };
}
function goldInfo(S) {
  const items = S.gold.map(x => Object.assign({}, x, { value: x.grams * (S.price[x.karat] || 0) }));
  const value = sum(items, x => x.value), cost = sum(items, x => x.cost);
  return { items, value, cost, gain: value - cost, grams: sum(items, x => x.grams) };
}
/* البورصة: العدد والمتوسط بيتحسبوا من رصيد البداية + حركات الشراء والبيع، فمسح أي حركة بيظبطهم لوحدهم */
function stockPos(S, x) {
  let qty = x.qty0 || 0, cost = qty * (x.avg0 || 0), realized = 0;
  for (const t of S.tx.filter(t => t.stock === x.id).reverse()) {
    if (t.to === 'o:stock') { qty += t.qty; cost += t.amount; }
    else { const q = Math.min(qty, t.qty), c = qty ? cost / qty * q : 0; realized += t.amount - c; cost -= c; qty -= q; }
  }
  if (qty < 1e-9) qty = cost = 0;
  const value = qty * x.price; return Object.assign({}, x, { qty, cost, avg: qty ? cost / qty : 0, value, gain: value - cost, realized });
}
/* وقت أقدم سعر في القايمة. لو ناقصه الساعة بنكتب اليوم بس */
const oldest = L => { const d = L.map(x => x.date).sort()[0], t = L.filter(x => x.date === d).map(x => x.at || ''); return { date: d, at: t.some(x => !x) ? '' : t.sort()[0] }; };
function stockInfo(S) {
  const all = (S.stocks || []).map(x => stockPos(S, x)), items = all.filter(x => x.qty > 0), value = sum(items, x => x.value), cost = sum(items, x => x.cost);
  return { all, items, value, cost, gain: value - cost, pct: cost ? (value - cost) / cost : 0, realized: sum(all, x => x.realized), ...oldest(items) };
}
/* Telda: السعر بيتحدّث على طول. لو العدد مختلف بنعرض الفرق بس، عشان البيع والشرا ليهم فلوس لازم تتسجل */
function readTelda(S, p, today) {
  const L = p && Array.isArray(p.holdings) ? p.holdings : null; if (!L) return { err: 'رد Telda مش مفهوم' };
  const n = v => { const r = +(v && typeof v === 'object' ? v.value : v); return isFinite(r) ? r : 0; }, prices = [], diffs = [], seen = {};
  for (const h of L) { const sym = String(h && h.security && h.security.symbol || '').toUpperCase().slice(0, 12), qty = n(h && h.quantity), price = n(h && h.price) || (qty ? n(h && h.market_value) / qty : 0);
    if (!sym || !(price > 0)) continue; seen[sym] = 1;
    const x = S.stocks.find(y => y.sym === sym), have = x ? stockPos(S, x).qty : 0; if (x) prices.push({ id: x.id, price });
    if (Math.abs(have - qty) > 1e-6) { const N = h.security.name || {}; diffs.push({ id: x && x.id, sym, name: x ? x.name : String(N.ar || N.en || sym).trim().slice(0, 40), kind: /fund/i.test(h.type || '') ? 'fund' : 'stock', have, qty, avg: n(h.average_cost), price }); } }
  for (const x of S.stocks) { const have = stockPos(S, x).qty; if (x.src === 'telda' && have > 0 && !seen[x.sym]) diffs.push({ id: x.id, sym: x.sym, name: x.name, have, qty: 0, gone: 1 }); }
  if (!prices.length && !diffs.length) return { err: 'مفيش أسهم في حساب Telda' };
  return { prices, diffs, note: !!p.prices_note };
}
function teldaPrices(S, r, today) { for (const q of r.prices) { const x = S.stocks.find(y => y.id === q.id); if (x) Object.assign(x, { price: q.price, date: today, at: clock().slice(0, 5), src: 'telda', late: r.note || undefined }); } }
function teldaMatch(S, diffs, today, uid) { for (const d of diffs) { let x = d.id && S.stocks.find(y => y.id === d.id);
  if (x) S.tx.forEach(t => { if (t.stock === x.id) { delete t.stock; delete t.qty; } });
  if (d.gone) { S.stocks = S.stocks.filter(y => y !== x); continue; }
  if (!x) { x = { id: uid(), sym: d.sym, name: d.name, kind: d.kind }; S.stocks.push(x); }
  Object.assign(x, { qty0: d.qty, avg0: d.avg, price: d.price, date: today, src: 'telda' }); } }
/* النسخة المستقلة: الأسعار بتيجي من المساعد جاهزة بالرمز والتاريخ. السعر الأقدم أو الغريب بيتساب */
function feedStocks(S, f, today) {
  let n = 0; for (const x of S.stocks || []) { const q = f && f[x.sym]; if (!q || !(q.p > 0) || !/^\d{4}-\d\d-\d\d$/.test(q.d || '') || q.d > today || (x.date && q.d < x.date) || (q.d === x.date && x.at && isHM(q.t) && q.t < x.at)) continue;
    if (x.price > 0 && Math.abs(diff(x.date || q.d, q.d)) < 8 && (q.p / x.price > 2 || q.p / x.price < .5)) continue;
    if (x.price !== q.p || x.date !== q.d) n++; x.price = q.p; x.date = q.d; if (isHM(q.t)) x.at = q.t; else delete x.at; if (q.s === 'telda') x.src = 'telda'; else x.via = q.s; if (q.s === 'telda') delete x.via; }
  return n;
}
const usdValue = S => (S.usd || 0) * (S.fx ? S.fx.rate : 0);
/* السعر اللي رجع من البحث: لازم يكون رقم معقول ومن أيام قليلة، ولو بعيد عن القديم بنسأل قبل ما نغيّره */
const isHM = t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t || '');
function checkPrice(kind, x, S, today) {
  if (!x || typeof x !== 'object' || x.error) return { err: 'مالقاش سعر واضح النهارده' };
  const n = v => { const r = +String(v == null ? '' : v).replace(/,/g, ''); return isFinite(r) && r > 0 ? Math.round(r * 100) / 100 : 0; };
  const date = /^\d{4}-\d\d-\d\d$/.test(x.date || '') ? x.date : '', url = /^https:\/\/[^\s"'<>]+$/.test(x.source || '') ? x.source : '';
  if (!date || date > addDays(today, 1) || diff(date, today) > 4) return { err: 'السعر اللي لقاه قديم' };
  let v, now, was;
  if (kind === 'usd') { v = { rate: n(x.rate) }; now = v.rate; was = S.fx && S.fx.rate; if (now < 5 || now > 1000) return { err: 'السعر اللي لقاه مش منطقي' }; }
  else { const k21 = n(x.k21), k24 = n(x.k24) || Math.round(k21 * 8 / 7); if (!k21 || Math.abs(k24 / k21 * 7 / 8 - 1) > .03) return { err: 'السعر اللي لقاه مش منطقي' };
    const k18 = n(x.k18); v = { 24: k24, 21: k21, 18: k18 && Math.abs(k18 / k21 * 7 / 6 - 1) < .03 ? k18 : Math.round(k21 * 6 / 7) }; now = k21; was = S.price && S.price[21]; }
  return { v: Object.assign(v, { date: date > today ? today : date, url }, isHM(x.t) && date <= today ? { at: x.t } : {}), far: !!was && Math.abs(now / was - 1) > .15 };
}
function worth(S, today) {
  const acc = sum(S.accounts, a => accBal(S, a)), gold = goldInfo(S).value, stock = stockInfo(S).value, usd = usdValue(S);
  const pp = S.people.map(p => personBal(S, p)), gg = S.gams.map(g => gamInfo(S, g).bal), cc = S.cards.map(c => cardInfo(S, c, today).debt);
  const pos = a => sum(a, v => Math.max(0, v)), neg = a => sum(a, v => Math.max(0, -v));
  const r = { acc, gold, stock, usd, owedToMe: pos(pp), iOwe: neg(pp), gamPlus: pos(gg), gamMinus: neg(gg), cards: sum(cc, v => v) };
  r.assets = acc + gold + stock + usd + r.owedToMe + r.gamPlus; r.debts = r.iOwe + r.gamMinus + r.cards; r.net = r.assets - r.debts;
  return r;
}
/* كل اللي جاي: فلوس خارجة وفلوس داخلة */
/* فاتورة كل كام شهر: بتتعد من أول ميعاد (since). دفعها قبل ميعادها بأقل من شهر بيتحسب ليها */
function billNext(S, b, start) {
  const every = b.every || 1, paid = d => S.tx.some(t => t.bill === b.id && t.date >= d);
  if (every === 1) { const d = nextOn(b.since && b.since > start ? b.since : start, b.day); return paid(start) ? addMonths(d, 1, b.day) : d; }
  let d = b.since, n = 0; while (n++ < 200 && (d < start || paid(addDays(d, -31)))) d = addMonths(d, every, b.day);
  return d;
}
function upcoming(S, today, until) {
  const c = cycle(S, today), L = [];
  for (const b of S.bills) {
    const d = billNext(S, b, c.start);
    L.push({ kind: 'bill', id: b.id, name: b.name, est: b.est, amount: b.amount, date: d, dir: -1 });
  }
  for (const g of S.gams) { const i = gamInfo(S, g);
    if (i.next) L.push({ kind: 'gam', id: g.id, name: 'قسط ' + g.name, amount: g.monthly, date: i.next, dir: -1 });
    for (const t of i.turns) if (!t.got) L.push({ kind: 'turn', id: g.id, name: 'قبض ' + g.name, amount: t.amt, date: t.date, dir: 1 }); }
  for (const k of S.cards) { const i = cardInfo(S, k, today); if (i.mustPay > 0) L.push({ kind: 'card', id: k.id, name: 'سداد ' + k.name, amount: i.mustPay, date: i.due, dir: -1 }); }
  for (const p of S.people) { const b = personBal(S, p); if (b && p.due) L.push({ kind: 'person', id: p.id, name: b > 0 ? 'هتاخد من ' + p.name : 'هتسدد لـ ' + p.name, amount: Math.abs(b), date: p.due, dir: b > 0 ? 1 : -1 }); }
  if (S.set.salary > 0) L.push({ kind: 'salary', id: 'salary', name: 'المرتب', amount: S.set.salary, date: c.next, dir: 1 });
  return L.filter(x => x.date <= until).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : b.dir - a.dir);
}
/* المسموح في الأسبوع (من السبت للجمعة):
   المتاح بعد الالتزامات والمبلغ اللي مايتلمسش، متقسم على الأيام لحد المرتب، مضروب في أيام الأسبوع ده */
function addPure(S, v, id) { let p = S.people.find(x => x.pure); if (!p) { p = { id, name: 'تطهير الأسهم', open: 0, pure: 1 }; S.people.push(p); } p.open = Math.round((p.open - v) * 100) / 100; return p; }
function safe(S, today) {
  const c = cycle(S, today), cash = sum(S.accounts, a => accBal(S, a)), last = addDays(c.next, -1);
  const soon = sum(upcoming(S, today, last).filter(x => x.dir < 0 && x.kind !== 'card'), x => x.amount);
  /* كارت ميعاده قبل المرتب: بنحجز المطلوب كله. ميعاده بعد المرتب: بنحجز اللي اتشترى بيه في الدورة دي بس */
  const cards = sum(S.cards, k => { const i = cardInfo(S, k, today); if (i.due < c.next) return i.mustPay + Math.min(i.after, i.debt); const n = 'c:' + k.id, bought = sum(S.tx, t => t.date >= c.start && !t.plan ? (t.from === n ? t.amount : t.to === n ? -t.amount : 0) : 0); return Math.min(i.regular, Math.max(0, bought)); });
  /* فلوس التطهير مش بتاعته، فبتتحجز لحد ما يخرّجها */
  const pure = sum(S.people.filter(p => p.pure), p => Math.max(0, -personBal(S, p)));
  const held = soon + cards + pure, free = cash - held - S.set.reserve;
  const sat = addDays(today, -((day(today).getDay() + 1) % 7)), from = sat > c.start ? sat : c.start, fri = addDays(sat, 6), to = fri < last ? fri : last;
  const used = sum(S.tx, t => isExp(t) && !t.bill && t.date >= from && t.date <= today ? t.amount : 0);
  const budget = Math.max(0, Math.floor((free + used) * (diff(from, to) + 1) / diff(from, c.next) / 10) * 10);
  return { cash, held, free, from, to, used, budget, left: budget - used, days: diff(today, to) + 1, toPay: c.left };
}
const isExp = t => t.to.startsWith('x:'), isInc = t => t.from.startsWith('i:');
const spent = (S, a, b) => sum(S.tx, t => isExp(t) && t.date >= a && t.date <= b ? t.amount : 0);
const earned = (S, a, b) => sum(S.tx, t => isInc(t) && t.date >= a && t.date <= b ? t.amount : 0);
/* الدخل راح فين: كل اللي خرج من الحسابات فعلا. مشتريات الكارت بتتحسب لما تتسدد، عشان ماتتكررش */
function trail(S, a, b) {
  const L = S.tx.filter(t => t.date >= a && t.date <= b), acc = k => k[0] === 'a', go = f => sum(L, t => acc(t.from) && f(t.to) ? t.amount : 0);
  const income = sum(L, t => isInc(t) && acc(t.to) ? t.amount : 0), extra = sum(L, t => 'gop'.includes(t.from[0]) && acc(t.to) ? t.amount : 0);
  const out = [['exp', go(k => k[0] === 'x')], ['gam', go(k => k[0] === 'g')], ['card', go(k => k[0] === 'c')], ['save', go(k => k[0] === 'o')], ['lend', go(k => k[0] === 'p')]].filter(x => x[1] > 0), used = sum(out, x => x[1]);
  return { income, extra, total: income + extra, out, used, left: Math.round((income + extra - used) * 100) / 100 };
}
function stats(S, range, today) {
  let bars = [], a, b = today, pa = null, pb = null;
  if (range === 'week') { a = addDays(today, -6); pa = addDays(a, -7); pb = addDays(a, -1);
    for (let i = 0; i < 7; i++) { const d = addDays(a, i); bars.push({ a: d, b: d }); } }
  else if (range === 'month') { const c = cycle(S, today); a = c.start; pa = cycle(S, addDays(a, -1)).start; pb = addDays(pa, c.passed - 1); if (pb >= a) pb = addDays(a, -1);
    for (let d = a; d < c.next; d = addDays(d, 7)) { const e = addDays(d, 6); bars.push({ a: d, b: e < c.next ? e : addDays(c.next, -1), future: d > today }); } }
  else { const t = day(today); for (let i = 11; i >= 0; i--) { const m = onDay(t.getFullYear(), t.getMonth() - i, 1), e = addDays(addMonths(m, 1), -1); bars.push({ a: m, b: e }); } a = bars[0].a; }
  bars.forEach(x => x.v = spent(S, x.a, x.b));
  const by = (f, t) => { const o = {}; S.tx.forEach(x => { if (isExp(x) && x.date >= f && x.date <= t) { const k = x.to.slice(2); o[k] = (o[k] || 0) + x.amount; } }); return o; };
  const now = by(a, b), old = pa ? by(pa, pb) : {}, total = sum(Object.values(now), v => v), prev = pa ? sum(Object.values(old), v => v) : 0;
  const cats = Object.keys(now).map(k => ({ id: k, v: now[k], pct: total ? now[k] / total : 0, prev: old[k] || 0 })).sort((x, y) => y.v - x.v);
  return { bars, total, prev, cats, a, b, income: earned(S, a, b) };
}

/* ---- قراية رسالة البنك ---- */
const latin = s => s.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g, '.').replace(/٬/g, ',').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '');
const GUESS = [['food', /rest|cafe|coffee|pizza|burger|talabat|elmenus|مطعم|كافيه|كشري/i], ['market', /market|carrefour|hyper|kazyon|bim|seoudi|ماركت|كارفور|كازيون|بيم/i], ['move', /uber|careem|didi|fuel|petrol|wataniya|بنزين|أوبر|اوبر/i], ['health', /pharm|clinic|hospital|lab|صيدلي|مستشفى|معمل/i], ['bills', /vodafone|orange|etisalat|e&|telecom|fawry|electric|فوري|فودافون|كهرب/i], ['clothes', /fashion|zara|lc waikiki|defacto|ملابس/i], ['shop', /amazon|noon|jumia|أمازون|نون|جوميا/i]];
const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
/* البنوك بتكتب التاريخ بترتيبات مختلفة (23/12/26 و 10/18/26 و 2026-12-23)، فبناخد أقرب تاريخ صحيح مش في المستقبل */
const MON = 'jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec'.split('|'), MONA = 'يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر'.split('|');
const MRE = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?|(' + MONA.join('|').replace(/أ/g, '[أا]') + ')';
const monthNo = w => { const e = MON.indexOf(w.slice(0, 3).toLowerCase()); return (e >= 0 ? e : MONA.findIndex(x => x.replace(/أ/g, 'ا') === w.replace(/أ/g, 'ا'))) + 1; };
const DAYNAME = new RegExp('(\\d{1,2})\\s+(' + MRE + ')،?,?\\s+(\\d{4})|(' + MRE + ')\\s+(\\d{1,2}),?\\s+(\\d{4})', 'i');
const bare = s => latin(String(s)).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/[\u202f\u00a0]/g, ' ').trim();
/* سطر فيه تاريخ ووقت بس: ده أول كل رسالة في الـ Note */
const isStamp = l => { const x = bare(l); if (/^@/.test(x)) return true; if (x.length > 60 || !/\d/.test(x)) return false;
  const y = x.replace(DAYNAME, '#').replace(/\d{1,4}[\/-]\d{1,2}[\/-]\d{2,4}/, '#'); return y !== x && /^(?:[a-zء-ي]+\s*[,،]?\s*)?#\s*(?:[,،]|at|في|الساعة|\s)*(?:\d{1,2}[:.]\d{2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.|ص|م)?)?$/i.test(y); };
function readDate(s, today, mdy) {
  const nm = bare(s).match(DAYNAME); if (nm) { const [d, w, y] = nm[1] ? [nm[1], nm[2], nm[5]] : [nm[9], nm[6], nm[10]]; const x = iso(new Date(+y, monthNo(w) - 1, +d)); if (x <= today && diff(x, today) <= 200) return x; }
  const L = []; let m; const re = /(?:^|[^\d.,*])(\d{1,4})[\/-](\d{1,2})[\/-](\d{4}|\d{2})(?!\d)/g;
  const put = (y, mo, d, w) => { y = +y; mo = +mo; d = +d; if (y < 100) y += 2000; if (mo < 1 || mo > 12 || d < 1 || d > lastDom(y, mo - 1)) return; const x = iso(new Date(y, mo - 1, d)); if (x <= today && diff(x, today) <= 200) L.push([w, diff(x, today), x]); };
  while ((m = re.exec(s))) { const [, a, b, c] = m; if (a.length > 2) put(a, b, c, 0); else { put(c, b, a, mdy ? 1 : 0); put(c, a, b, 0); if (c.length === 2) put(a, b, c, 0); } }
  if (!L.length && (m = s.match(/(?:^|[^\d.,\/*-])(\d{1,2})\/(\d{1,2})(?![\d,\/])/))) put(today.slice(0, 4), m[2], m[1], 0);
  L.sort((x, y) => x[0] - y[0] || x[1] - y[1]); return L.length ? L[0][2] : null;
}
/* رسايل كتير مرة واحدة: كل رسالة بينها وبين التانية سطر --- ، وفوقها سطر تاريخ بيبدأ بـ @ */
/* رسايل جت من Google Calendar: كل event عنوانه hesba وبعدها نص الرسالة، أو النص في الـ notes */
const CALTAG = /hesba|حِ?سب[ةه]/i;
function readCal(events, own) {
  return (Array.isArray(events) ? events : []).filter(e => e && e.status !== 'cancelled' && (own || CALTAG.test(e.summary || ''))).map(e => {
    const full = String(e.start && (e.start.dateTime || e.start.date) || e.created || ''), when = full.slice(0, 10), hm = e.start && e.start.dateTime ? ' ' + full.slice(11, 19) : '', clean = String(e.summary || '').replace(/^\s*(?:hesba|حِ?سب[ةه])\s*[:：\-–]?\s*/i, '').trim();
    const note = String(e.description || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').trim();
    const body = note.length > clean.length ? note : clean; return body && /^\d{4}-/.test(when) ? '@' + when + hm + '\n' + body.replace(/^\s*[-–—_=*]{2,}\s*$/gm, '') + '\n---' : ''; }).filter(Boolean).join('\n');
}
function parseMany(text, today, seen) {
  /* الـ iPhone بيقلب --- لشرطة طويلة وهو بيكتب، فبنقبل الاتنين */
  const raw = String(text).replace(/\r/g, ''), sep = /^\s*[-–—_=*]{2,}\s*$|^\s*—\s*$/, lines = raw.split('\n');
  const parts = (lines.some(l => sep.test(l) || isStamp(l)) ? lines.reduce((A, l) => { if (sep.test(l)) A.push(''); else if (isStamp(l)) A.push(l + '\n'); else A[A.length - 1] += l + '\n'; return A; }, ['']) : raw.split(/\n\s*\n/)).map(x => x.trim()).filter(Boolean);
  const out = { items: [], says: [], dup: 0, bad: 0, ad: 0, secret: 0, info: 0, err: '' }, done = new Set(seen || []);
  for (const part of parts) { const m = isStamp(part.split('\n')[0]) && part.match(/^@?([^\n]*)\n?/), body = m ? part.slice(m[0].length).trim() : part; if (!body) continue; const r = parseSMS(body);
    const date = (m && readDate(latin(m[1]), today)) || readDate(latin(body), today, /16990/.test(body)) || today, hm = m && /^@\d{4}-/.test(part) && (m[1].match(/ (\d\d:\d\d(?::\d\d)?)$/) || [])[1], at = hm ? { at: hm } : {};
    if (r.avail != null) out.says.push(Object.assign({ key: r.wallet ? 'wallet' : r.last4, v: r.avail, date }, at));
    if (r.err) { if (r.secret) out.secret++; else if (r.ad) out.ad++; else if (r.info) out.info++; else out.bad++; out.err = r.err; continue; }
    const key = hash(latin(body).replace(/\s+/g, ' ').trim());
    if (done.has(key)) { out.dup++; continue; } done.add(key); out.items.push(Object.assign(r, { date, key }, at)); }
  return out;
}
/* الأنواع: buy شراء · atm سحب كاش · in تحويل داخل · out تحويل خارج · pay سداد كارت · refund استرداد */
function parseSMS(text) {
  const s = latin(text).replace(/ـ/g, '').replace(/\s+/g, ' ').trim();
  if (!s) return { err: 'الرسالة فاضية' };
  if (/\bOTP\b|one[- ]?time|verification code|passcode|رمز (?:التحقق|التأكيد|التفعيل|السري)|كود (?:التحقق|التأكيد|التفعيل)|كلمة (?:السر|المرور)/i.test(s)) return { secret: true, err: 'دي رسالة كود سري. مش بتتقرا ولا بتتحفظ.' };
  const N = '(\\d[\\d,]*(?:\\.\\d+)?)', C = '(?:EGP|\\bL\\.?E\\b\\.?|ج\\.?\\s?م\\.?(?![\\u0600-\\u06ff])|جنيه(?:ا)?(?: مصري)?|ج(?![\\u0600-\\u06ff.]))', val = x => parseFloat(x.replace(/,/g, ''));
  const av = s.match(new RegExp('(?:available (?:card )?(?:limit|balance)|الرصيد(?: المتاح| المتوفر| الحالي)?|الحد المتاح|المتاح|كاش الحالي)\\s*(?:is|هو|:)?\\s*' + C + '?\\s*' + N + '(?:\\s*' + C + ')?', 'i')), avail = av ? val(av[1]) : null, q = av ? s.replace(av[0], ' ') : s;
  const am = q.match(new RegExp('(?:بمبلغ|مبلغ|charged(?: for)?|paying|خصم)\\s*' + C + '?\\s*' + N, 'i')) || q.match(new RegExp(C + '\\s*' + N, 'i')) || q.match(new RegExp(N + '\\s*' + C, 'i')) || q.match(/(\d[\d,]*\.\d\d)\s*سحب/) || q.match(/سحب\D{0,30}(\d[\d,]*\.\d\d)/);
  const wallet = /فودافون كاش|محفظتك|محفظتكم/.test(s), amount = am ? val(am[1]) : 0;
  const c = s.match(/\*+\s*(\d{4})(?!\d)/) || s.match(/(?<!\d)(\d{4})\*+/) || s.match(/(?:[xX]{2,}|#)\s*(\d{4})(?!\d)/) || s.match(/(?:حسابكم|حسابك)\D{0,14}(\d{4})(?!\d)/) || s.match(/(?:ending(?: with| in)?|المنتهية?|منتهية?|card|بطاقت?[كه]?ة?|كارت)[^\d]{0,24}(\d{4})(?!\d)/i), last4 = c ? c[1] : '';
  /* إعلانات: خصم % أو كود أو لينك، ومفيهاش رقم حساب ولا رصيد ولا محفظة */
  if (!last4 && !wallet && avail == null && /\d\s*%|%\s*\d|(?:استخدم|بكود|ادخل) (?:ال)?كود|برومو|promo ?code|استمتع|عرض خاص|اشترك|اربح|تطبق الشروط/i.test(s)) return { ad: true, err: 'دي رسالة إعلان، مش حركة' };
  if (!amount) return avail != null ? { info: true, err: 'الرسالة فيها رصيد بس', avail, last4, wallet } : { err: 'مالقيتش مبلغ في الرسالة' };
  const pay = /(?:قيد|[إا]يداع|تحويل|[إا]ضافة|صرف|نزول)\s+(?:ال)?(?:راتب|مرتب)|\b(?:salary|payroll)\b/i.test(s) && !/من (?:حساب|محفظت)(?:ك|كم)/.test(s);
  const kind = pay ? 'in' : /refund|revers|card\b.{0,20}was credited by|استرداد|مرتجع|رد مبلغ/i.test(s) ? 'refund' : /thank you for paying|payment (?:received|of)|(?:تحويل|[إا]يداع|[إا]ضافة|سداد).{0,60}(?:إلى|الى) بطاقت(?:ك|كم)|تم سداد|سداد مستحقات/i.test(s) ? 'pay' : /سحب صراف|تم سحب|cash withdrawal|\bATM\b/i.test(s) ? 'atm' : /(?:إلى|الى) حساب(?:ك|كم)(?![\u0600-\u06ff])|[إا]ستقبال تحويل|credited|deposit|إيداع|ايداع|تم إضافة|تم اضافة/i.test(s) ? 'in' : /تحويل/.test(s) && /من (?:حساب|محفظت)(?:ك|كم)/.test(s) ? 'out' : 'buy';
  let where = '', w;
  if (kind === 'in') w = s.match(/(?:\sمن|\bfrom)\s+(?!حساب)([A-Za-z\u0600-\u06ff][A-Za-z\u0600-\u06ff .'-]*?)\s+(?=برقم|رقم|في|بتاريخ|يوم|on\b)/i);
  else if (kind === 'out') w = s.match(/(?:إلى|الى|لصالح)\s+(.+?)\s*(?=[.،]|برقم|رقم|بتاريخ|في \d|$)/);
  else if (kind === 'buy') w = /شحن رصيد/.test(s) ? [0, 'شحن موبايل'] : s.match(/(?:\bat\b|\bfrom\b|عند|لدى|من خلال|من تاجر)\s+([^\d.,،]{2,40}?)(?=\s+(?:on|at|avail)\b|\s*[\d.,،]|\s+(?:في|بتاريخ|يوم|الساعة|الرصيد|المتاح|الحد)(?![\u0600-\u06ff])|$)/i);
  if (!w && kind === 'refund') w = s.match(/\bfrom\s+([^,]{2,40}),/i);
  if (w) where = w[1].trim().replace(/^(?:GEIDEA|PAYMOB(?: ?SOLUTIONS)?)\s*[*-]?\s+/i, '');
  const g = where === 'شحن موبايل' ? ['bills'] : GUESS.find(x => x[1].test(where));
  return { amount, last4, where: pay ? '' : where, kind, avail, wallet, ...(pay ? { pay: true } : {}), ...(kind === 'pay' && /لحظي|instapay/i.test(s) ? { fast: true } : {}), cat: g ? g[0] : 'other' };
}
const words = s => String(s || '').toUpperCase().split(/[^A-Z\u0600-\u06ff]+/).filter(x => x.length > 1);
const sameName = (a, b) => { const A = words(a), B = words(b); if (A.length < 2 || B.length < 2) return false; return A.filter(x => B.includes(x)).length >= Math.min(3, A.length, B.length); };

/* ---- ملف التجهيز: سطر لكل حساب أو كارت أو سهم ---- */
function parseSetup(text) {
  const t = latin(String(text)).trim(), P = { accounts: [], cards: [], stocks: [], plans: [], tx: [], gold: [], gams: [], bills: [], pure: 0, me: '', bad: 0 };
  if (t[0] === '{') { try { const J = JSON.parse(t); return J && J.v === 1 && Array.isArray(J.tx) && Array.isArray(J.accounts) ? { full: J } : { err: 'الملف ده مش نسخة من حِسبة' }; } catch (e) { return { err: 'النص ناقص. انسخه كله مرة تانية.' }; } }
  const nums = x => (x || '').split(',').map(y => y.trim()).filter(y => /^\d{4}$/.test(y)), num = x => x && isFinite(x.replace(/,/g, '')) ? +x.replace(/,/g, '') : null, dt = x => /^\d{4}-\d\d-\d\d$/.test(x || '') ? x : '';
  for (const line of t.split(/\n+/)) { const f = line.split('|').map(x => x.trim()), k = f[0].toLowerCase();
    if (k === 'acc' && f[1]) P.accounts.push({ name: f[1], kind: ['cash', 'bank', 'wallet'].includes(f[2]) ? f[2] : 'bank', skin: f[3] || '', nums: nums(f[4]), bal: num(f[5]), date: dt(f[6]) });
    else if (k === 'card' && f[1]) P.cards.push({ name: f[1], skin: f[2] || 'blue', last4: nums(f[3])[0] || '', avail: num(f[4]), date: dt(f[5]), link: nums(f[6])[0] || '', limit: num(f[7]), stmt: num(f[8]), due: num(f[9]) });
    else if (k === 'stock' && f[1] && num(f[3]) > 0 && num(f[4]) != null && num(f[5]) != null) P.stocks.push({ sym: f[1].toUpperCase(), name: f[2] || f[1], qty: num(f[3]), avg: num(f[4]), price: num(f[5]), date: dt(f[6]) });
    else if (k === 'plan' && nums(f[1])[0] && num(f[3]) > 0 && num(f[4]) >= 1 && num(f[5]) >= 0 && num(f[5]) <= num(f[4])) P.plans.push({ card: nums(f[1])[0], name: f[2], total: num(f[3]), months: num(f[4]), left: num(f[5]), monthly: num(f[6]) || Math.round(num(f[3]) / num(f[4]) * 100) / 100, stmt: dt(f[7]), group: f[8] || '', on: num(f[9]) || 0, fee: num(f[10]) || 0 });
    else if (k === 'tx' && dt(f[1]) && num(f[2]) && nums(f[3])[0]) P.tx.push({ date: f[1], amount: num(f[2]), num: nums(f[3])[0], cat: f[4] || 'other', note: f[5] || '' });
    else if (k === 'gam' && f[1] && num(f[2]) >= 2 && num(f[3]) > 0 && parseTurns(f[4], num(f[2])) && num(f[5]) >= 0 && num(f[5]) <= num(f[2]) && dt(f[7])) P.gams.push({ name: f[1], members: num(f[2]), monthly: num(f[3]), turns: parseTurns(f[4], num(f[2])), openPaid: num(f[5]), got: num(f[6]) || 0, start: addMonths(f[7], -num(f[5])) });
    else if (k === 'bill' && f[1] && num(f[2]) > 0 && num(f[3]) >= 1 && num(f[3]) <= 31) P.bills.push({ name: f[1], amount: num(f[2]), day: num(f[3]), cat: f[4] || 'bills', est: f[5] === '~' ? 1 : 0, since: dt(f[6]), every: dt(f[6]) && [2, 3, 4, 6, 12].includes(num(f[7])) ? num(f[7]) : 1 });
    else if (k === 'gold' && f[1] && [24, 21, 18].includes(num(f[2])) && num(f[3]) > 0) P.gold.push({ name: f[1], karat: num(f[2]), grams: num(f[3]), cost: num(f[4]) || 0 });
    else if (k === 'price' && num(f[1]) > 0 && num(f[2]) > 0 && num(f[3]) > 0) P.price = { 24: num(f[1]), 21: num(f[2]), 18: num(f[3]), date: dt(f[4]) };
    else if (k === 'usd' && num(f[1]) >= 0 && num(f[2]) > 0) P.usd = { n: num(f[1]), rate: num(f[2]), date: dt(f[3]) };
    else if (k === 'pure' && num(f[1]) > 0) P.pure = num(f[1]);
    else if (k === 'me' && f[1]) P.me = f[1]; else if (k === 'salary' && num(f[1]) > 0 && num(f[2]) >= 1 && num(f[2]) <= 31) P.salary = [num(f[1]), num(f[2])]; else if (line.trim() && !k.startsWith('hesba')) P.bad++; }
  if (!P.accounts.length && !P.cards.length && !P.stocks.length && !P.plans.length && !P.pure && !P.gold.length && !P.usd && !P.gams.length && !P.bills.length) return { err: 'مالقيتش حسابات ولا كروت ولا أسهم في النص' };
  return P;
}
const numsOf = o => o.nums && o.nums.length ? o.nums : o.last4 ? [o.last4] : [];
const stampOf = x => x.date + ' ' + (x.at || '00:00');
function heard(S, key, v, date, at, me) { if (!key) return; const o = S.bank[key], n = { v, date }; if (at) n.at = at; if (me) n.me = 1; if (!o || stampOf(n) >= stampOf(o)) S.bank[key] = n; }
const bankSays = (S, o) => (o.kind === 'wallet' ? ['wallet'] : []).concat(numsOf(o), ['id:' + o.id]).map(k => S.bank[k]).filter(Boolean).sort((a, b) => stampOf(a) < stampOf(b) ? 1 : -1)[0] || null;
const bankKey = o => o.kind === 'wallet' ? 'wallet' : numsOf(o)[0] || 'id:' + o.id;
/* الحركة دي كانت داخلة في آخر رصيد معروف؟ */
const counted = (o, t) => !!o.asof && (t.date < o.asof || (t.date === o.asof && (!o.asofAt || !t.at || t.at <= o.asofAt)));
/* الفرق بين حِسبة والبنك وقت آخر رقم من البنك. v موجب = فلوس خرجت من غير ما تتسجل، سالب = زيادة عند البنك */
function gap(S, o, today) {
  const x = !o.need && o.kind !== 'cash' && bankSays(S, o); if (!x) return null; const card = S.cards.includes(o), n = (card ? 'c:' : 'a:') + o.id, r = v => Math.round(v * 100) / 100;
  if (o.asof && (x.date < o.asof || (x.date === o.asof && o.asofAt && x.at && x.at < o.asofAt))) return null;
  const own = y => { const k = y.last4 ? numsOf(o).includes(y.last4) : y.wallet && o.kind === 'wallet'; return k || y.peer === n; }; if ((S.inbox || []).some(own)) return null;
  const late = t => t.date > x.date || (t.date === x.date && x.at && t.at && t.at > x.at), adj = (t, s) => t.adj && t.adj[s];
  const later = sum(S.tx, t => !late(t) ? 0 : t.from === n && !adj(t, 'from') ? t.amount : t.to === n && !adj(t, 'to') ? -t.amount : 0);
  const mine = r((card ? o.limit - cardInfo(S, o, today).debt : accBal(S, o)) + later); return { k: n, name: o.name, mine, bank: x.v, v: r(mine - x.v), date: x.date, at: x.at, me: x.me, id: x.v + '|' + stampOf(x) };
}
const gaps = (S, today) => S.cards.concat(S.accounts).map(o => gap(S, o, today)).filter(g => g && Math.abs(g.v) >= 1).sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
/* رصيد بتاريخ النهارده: اللي هيتسجل بعد اللحظة دي لازم يتخصم */
const clock = () => { const d = new Date(); return d.toTimeString().slice(0, 8) + '.' + String(d.getMilliseconds()).padStart(3, '0'); };
const setAt = (o, today) => { if (o.asof === today && today === iso(new Date())) o.asofAt = clock(); else delete o.asofAt; };
function applySetup(S, P, today, uid) {
  if (P.full) return upgrade(P.full, today);
  const nodeOf = n => { const c = S.cards.find(x => x.last4 === n), a = !c && S.accounts.find(x => numsOf(x).includes(n)); return c ? 'c:' + c.id : a ? 'a:' + a.id : null; };
  if (S.demo && (P.accounts.length || P.cards.length)) S = upgrade({ v: 1, demo: false, set: { name: S.set.name, payday: 1, salary: 0, reserve: 0, hide: S.set.hide }, accounts: [], cards: [], plans: [], people: [], gams: [], gold: [], price: S.price, bills: [], inbox: [], tx: [], stocks: [], seen: [] }, today);
  if (P.me) S.set.me = P.me; if (P.salary) { S.set.salary = P.salary[0]; S.set.payday = P.salary[1]; }
  for (const f of P.accounts) { let a = S.accounts.find(x => numsOf(x).some(n => f.nums.includes(n))) || S.accounts.find(x => x.name === f.name); const old = !!a, dupe = a && S.accounts.find(x => x !== a && x.name === f.name && !numsOf(x).length && !accBal(S, x) && !S.tx.some(t => t.from === 'a:' + x.id || t.to === 'a:' + x.id));
    if (dupe) S.accounts = S.accounts.filter(x => x !== dupe); if (a) a.name = f.name; if (!a) { a = { id: uid(), name: f.name, kind: f.kind, open: 0, need: true }; S.accounts.push(a); }
    if (f.nums.length) a.nums = f.nums; if (f.skin) a.skin = f.skin; if (f.bal != null && (!old || a.need || !a.asof || (f.date || today) > a.asof)) { a.open += f.bal - accBal(S, a); a.asof = f.date || today; setAt(a, today); a.need = false; (a.kind === 'wallet' ? ['wallet'] : numsOf(a).slice(0, 1)).forEach(k => heard(S, k, f.bal, a.asof)); } }
  if (!S.accounts.length) S.accounts.push({ id: uid(), name: 'كاش', kind: 'cash', open: 0 });
  const fresh = [];
  const addTx = () => P.tx.forEach(f => { const me = nodeOf(f.num), v = Math.abs(f.amount), back = f.amount < 0, side = back ? 'to' : 'from'; if (!me) return;
    const twin = S.tx.find(t => !fresh.includes(t) && t[side] === me && t.date === f.date && Math.abs(t.amount - v) < .005); if (twin) { fresh.push(twin); return; }
    const t = { id: uid(), date: f.date, amount: v, from: back ? 'i:other' : me, to: back ? me : 'x:' + f.cat, note: f.note }; fresh.push(t); S.tx.push(t);
    /* حركة أقدم من آخر رصيد معروف: محسوبة فيه، فمش بتغيّره */
    const o = me[0] === 'c' ? S.cards.find(c => 'c:' + c.id === me) : S.accounts.find(a => 'a:' + a.id === me); if (o.asof && t.date <= o.asof) { o.open += (back ? -1 : 1) * (me[0] === 'a' ? 1 : -1) * v; t.adj = { [side]: 1 }; } });
  const addPlans = () => P.plans.forEach(f => { const c = S.cards.find(x => x.last4 === f.card); if (!c || c.need) return; const paid = f.months - f.left; let p = S.plans.find(x => x.card === c.id && x.name === f.name); if (!p) { p = { id: uid() }; S.plans.push(p); }
    /* left = الباقي بعد آخر كشف، فآخر قسط نزل ميعاده هو ميعاد سداد الكشف ده */
    const own = P.cards.find(x => x.last4 === f.card), due = nextOn(addDays(f.stmt || (own && own.date) || today, 1), c.due); Object.assign(p, { card: c.id, name: f.name, monthly: f.monthly, months: f.months, first: addMonths(due, 1 - paid, c.due), group: f.group, on: f.on, fee: f.fee }); });
  for (const f of P.cards) { let c = S.cards.find(x => x.name === f.name || (f.last4 && x.last4 === f.last4)); if (!c) { c = { id: uid(), name: f.name, last4: f.last4, limit: 0, open: 0, stmt: 1, due: 25, need: true }; S.cards.push(c); } c.skin = f.skin; if (f.last4) c.last4 = f.last4; const k = f.link && S.accounts.find(a => numsOf(a).includes(f.link)); if (k) c.acc = k.id; if (f.avail != null) heard(S, c.last4, f.avail, f.date || today);
    const says = bankSays(S, c); if (c.need && f.limit > 0 && f.stmt >= 1 && f.stmt <= 31 && f.due >= 1 && f.due <= 31 && says && says.v <= f.limit) { Object.assign(c, { limit: f.limit, stmt: f.stmt, due: f.due, need: false, asof: says.date }); c.open += f.limit - says.v - cardInfo(S, c, today).debt; }
    else if (!c.need && f.avail != null && f.date > (c.asof || '')) { if (f.stmt) c.stmt = f.stmt; if (f.due) c.due = f.due; const n = 'c:' + c.id, later = sum(S.tx, t => t.date > f.date ? (t.from === n ? t.amount : t.to === n ? -t.amount : 0) : 0); c.open += c.limit - f.avail + later - cardInfo(S, c, today).debt; c.asof = f.date; setAt(c, today); } }
  addTx(); addPlans(); S.tx.sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
  /* جمعية اتسجل عليها دفع أو قبض جوه التطبيق مبنلمسهاش */
  P.gams.forEach(f => { let g = S.gams.find(x => x.name === f.name); if (g && S.tx.some(t => t.from === 'g:' + g.id || t.to === 'g:' + g.id)) return; if (!g) { g = { id: uid() }; S.gams.push(g); } Object.assign(g, f); });
  P.bills.forEach(f => { let b = S.bills.find(x => x.name === f.name); if (b && S.tx.some(t => t.bill === b.id)) return; if (!b) { b = { id: uid() }; S.bills.push(b); } Object.assign(b, f); });
  if (P.gold.length && S.demo) S.gold = [];
  P.gold.forEach(f => { let g = S.gold.find(x => x.name === f.name && x.grams === f.grams); if (!g) { g = { id: uid() }; S.gold.push(g); } Object.assign(g, f); });
  /* السعر الأحدث هو اللي بيفضل، عشان نص قديم ما يرجّعش سعر قديم */
  if (P.price && (P.price.date || today) >= (S.price.date || '')) S.price = Object.assign({}, P.price, { date: P.price.date || today });
  if (P.usd) { S.usd = P.usd.n; if (!S.fx || (P.usd.date || today) >= S.fx.date) S.fx = { rate: P.usd.rate, date: P.usd.date || today }; }
  if (P.pure && !S.people.some(p => p.pure)) addPure(S, P.pure, uid());
  if (P.stocks.length) { if (S.demo) { S.stocks = []; S.tx = S.tx.filter(t => !t.stock); }
    for (const f of P.stocks) { let x = S.stocks.find(y => y.sym === f.sym); if (x && x.date >= (f.date || today)) continue; if (!x) { x = { id: uid(), kind: 'stock', sym: f.sym }; S.stocks.push(x); } S.tx.forEach(t => { if (t.stock === x.id) { delete t.stock; delete t.qty; } }); Object.assign(x, { name: f.name, qty0: f.qty, avg0: f.avg, price: f.price, date: f.date || today }); } }
  return S;
}
const demoStocks = t => [{ id: 's1', name: 'سهم بنك', sym: '', kind: 'stock', qty0: 200, avg0: 78, price: 84.5 }, { id: 's2', name: 'سهم اتصالات', sym: '', kind: 'stock', qty0: 300, avg0: 42, price: 39.2 }, { id: 's3', name: 'صندوق استثمار', sym: '', kind: 'fund', qty0: 1000, avg0: 12, price: 13.1 }].map(x => Object.assign(x, { sym: '', date: addDays(t, -2) }));
/* بيانات اتحفظت من نسخة أقدم */
function upgrade(S, today) { if (!S.stocks) S.stocks = S.demo ? demoStocks(today) : []; if (!S.seen) S.seen = []; if (!S.bank) S.bank = {}; if (!S.alias) S.alias = {}; if (!S.hush) S.hush = {}; if (!S.cats) S.cats = []; S.accounts.forEach(a => { if (a.last4 && !a.nums) a.nums = [a.last4]; delete a.last4; });
  /* حركات اتسجلت على حسابات التجربة بعد ما اتمسحت: نرجّعها لأول حساب من نفس النوع */
  const fix = k => { const kind = { 'a:cash': 'cash', 'a:bank': 'bank', 'a:wal': 'wallet' }[k]; if (!kind || S.accounts.some(a => 'a:' + a.id === k)) return k; const a = S.accounts.find(x => x.kind === kind) || S.accounts[0]; return a ? 'a:' + a.id : k; };
  S.tx.forEach(t => { t.from = fix(t.from); t.to = fix(t.to); }); return S; }
const calc = e => { const p = (e || '').match(/[+\-]?\d*\.?\d+/g); return p ? Math.round(sum(p, x => parseFloat(x)) * 100) / 100 : 0; };

/* ---- بيانات وهمية للتجربة، تواريخها نسبة لليوم ---- */
function demo(today) {
  const D = n => addDays(today, n), dom = s => day(s).getDate(), T = []; let id = 1;
  const t = (n, amount, from, to, note, x) => T.push(Object.assign({ id: 't' + id++, date: typeof n === 'number' ? D(n) : n, amount, from, to, note: note || '' }, x));
  const payday = Math.min(28, dom(D(-14)));
  const S = { v: 1, demo: true, set: { name: 'يوسف', payday, salary: 22000, reserve: 20000, hide: false },
    accounts: [{ id: 'cash', name: 'كاش', kind: 'cash', open: 0 }, { id: 'bank', name: 'حساب البنك', kind: 'bank', open: 0 }, { id: 'wal', name: 'محفظة الموبايل', kind: 'wallet', open: 0 }],
    cards: [{ id: 'k1', name: 'الكارت الأزرق', last4: '4821', limit: 40000, open: 0, stmt: dom(D(-8)), due: dom(D(9)), skin: 'blue' }, { id: 'k2', name: 'الكارت الأسود', last4: '7730', limit: 15000, open: 0, stmt: dom(D(-12)), due: dom(D(5)), skin: 'black' }],
    plans: [{ id: 'q1', card: 'k1', name: 'موبايل', monthly: 1500, months: 12, first: addMonths(nextOn(today, dom(D(9))), -6) }, { id: 'q2', card: 'k2', name: 'سماعة', monthly: 650, months: 6, first: addMonths(nextOn(today, dom(D(5))), -3) }],
    people: [{ id: 'p1', name: 'أحمد', open: 0, due: D(6) }, { id: 'p2', name: 'منى', open: 0 }, { id: 'p3', name: 'خالد', open: 0, due: D(11) }],
    gams: [{ id: 'g1', name: 'جمعية الشغل', members: 10, monthly: 2000, turn: 7, start: addMonths(D(3), -4), openPaid: 4 }, { id: 'g2', name: 'جمعية العيلة', members: 8, monthly: 1500, turn: 3, start: addMonths(D(8), -5), openPaid: 5, received: true }],
    gold: [{ id: 'o1', name: 'جنيه دهب', karat: 21, grams: 8, cost: 45900 }, { id: 'o2', name: 'غويشة', karat: 21, grams: 10, cost: 58250 }],
    price: { 24: 6406, 21: 5605, 18: 4804, date: '2026-12-25' },
    bills: [{ id: 'b1', name: 'إيجار', amount: 4500, day: dom(D(-11)), cat: 'home' }, { id: 'b2', name: 'نت البيت', amount: 450, day: dom(D(2)), cat: 'bills' }, { id: 'b3', name: 'كهربا', amount: 600, day: dom(D(7)), cat: 'bills' }],
    inbox: [{ id: 'm1', date: D(0), amount: 385, last4: '4821', where: 'سوبر ماركت', kind: 'buy', cat: 'market' }, { id: 'm2', date: D(-1), amount: 140, last4: '7730', where: 'صيدلية', kind: 'buy', cat: 'health' }], tx: T };
  const pay = prevOn(today, payday);
  t(pay, 22000, 'i:salary', 'a:bank', 'مرتب الشهر');
  t(-11, 4500, 'a:bank', 'x:home', 'إيجار', { bill: 'b1' });
  [[0, 65, 'a:cash', 'food', 'فطار'], [0, 45, 'a:cash', 'move', 'مواصلات'], [-1, 320, 'a:bank', 'market', 'طلبات البيت'], [-2, 180, 'a:cash', 'food', 'غدا'], [-2, 700, 'c:k2', 'clothes', 'تيشيرت'], [-3, 90, 'a:cash', 'move', 'مواصلات'], [-4, 240, 'a:wal', 'fun', 'خروجة'], [-5, 150, 'a:cash', 'food', 'عشا'], [-6, 110, 'a:cash', 'move', 'بنزين'], [-7, 275, 'a:cash', 'health', 'صيدلية'], [-9, 1650, 'c:k1', 'shop', 'مستلزمات البيت'], [-10, 420, 'a:cash', 'market', 'خضار وفاكهة'], [-13, 1200, 'c:k2', 'clothes', 'جزمة'], [-13, 380, 'a:wal', 'bills', 'شحن موبايل']]
    .forEach(r => t(r[0], r[1], r[2], 'x:' + r[3], r[4]));
  t(-10, 1000, 'a:cash', 'p:p1', 'سلفة لأحمد'); t(-8, 3000, 'a:bank', 'a:cash', 'سحب كاش');
  const base = { food: 2900, market: 3100, move: 1500, home: 4500, bills: 1300, health: 500, clothes: 700, fun: 800, shop: 900 };
  for (let m = 1; m <= 12; m++) { const s = addMonths(pay, -m, payday); t(s, 22000, 'i:salary', 'a:bank', 'مرتب الشهر');
    Object.keys(base).forEach((k, i) => [4, 13, 22].forEach((off, j) => { const w = 0.72 + ((m * 37 + i * 53 + j * 29) % 61) / 100; t(addDays(s, off), Math.round(base[k] * w / 3 / 5) * 5, i % 3 ? 'a:bank' : 'a:cash', 'x:' + k, ''); })); }
  /* نظبط أرصدة البداية عشان الأرصدة الحالية تطلع بالقيم دي */
  const want = { cash: 3200, bank: 41500, wal: 1450 }; S.accounts.forEach(a => a.open = want[a.id] - flow(S, 'a:' + a.id));
  const wp = { p1: 3000, p2: 1200, p3: -2000 }; S.people.forEach(p => p.open = wp[p.id] - flow(S, 'p:' + p.id));
  const wc = { k1: 14200, k2: 3850 }; S.cards.forEach(c => c.open = wc[c.id] + flow(S, 'c:' + c.id));
  T.sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
  return upgrade(S, today);
}
root.H = { flow: trail, payLike, payFix, clock, gap, gaps, counted, bankKey, feedStocks, readCal, CALTAG, billNext, parseTurns, readTelda, teldaPrices, teldaMatch, checkPrice, usdValue, addPure, iso, day, addDays, addMonths, diff, nextOn, prevOn, accBal, personBal, cycle, planInfo, cardInfo, gamInfo, goldInfo, stockPos, stockInfo, upgrade, parseMany, parseSetup, applySetup, bankSays, heard, numsOf, sameName, readDate, worth, upcoming, safe, stats, spent, earned, isExp, isInc, parseSMS, calc, demo, latin };
if (typeof module !== 'undefined') module.exports = root.H;
})(typeof window !== 'undefined' ? window : globalThis);
