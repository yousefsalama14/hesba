/* شاشة الفتح: الـ logo هو نفسه كروت الرئيسية، فبيكبر ويبقى مكانها. ولو البيانات اتأخرت بيبقى skeleton */
window.SPLASH = (() => {
  const B = document.body, $ = s => document.querySelector(s), el = $('#splash'), sk = el.querySelector('.sk'), P = ['pa', 'pb', 'pc'].map(k => el.querySelector('.' + k));
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches; let state = 'logo', timer = 0;
  /* الـ logo بيفضل ظاهر نص ثانية على الأقل من بداية الفتح */
  const hold = f => { clearTimeout(timer); timer = setTimeout(f, Math.max(0, 550 - performance.now())); };
  const box = e => { const r = e.getBoundingClientRect(), o = el.getBoundingClientRect(); return { left: r.left - o.left, top: r.top - o.top, width: r.width, height: r.height }; };
  const px = b => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v + 'px']));
  /* بينقل الـ 3 أشكال من مكانهم الحالي لمكان العناصر المطلوبة */
  const move = (to, ms) => to.forEach((t, i) => { const e = P[i], a = box(e), b = box(t), cs = getComputedStyle(e), r0 = cs.borderRadius, w0 = cs.borderWidth, c0 = cs.backgroundColor;
    e.getAnimations().forEach(x => x.cancel()); Object.assign(e.style, px(b), { margin: 0, transform: 'none' }); e.classList.add('big'); const c1 = getComputedStyle(e);
    if (ms) e.animate([{ ...px(a), borderRadius: r0, borderWidth: w0, backgroundColor: c0 }, { ...px(b), borderRadius: c1.borderRadius, borderWidth: c1.borderWidth, backgroundColor: c1.backgroundColor }], { duration: ms, easing: 'cubic-bezier(.3,.9,.25,1)' }); });
  const skeleton = now => { if (!now) return hold(grow); grow(now); };
  const grow = now => { clearTimeout(timer); if (state !== 'logo') return; state = 'sk'; Object.assign(sk.style, px(box($('#app')))); el.classList.add('on'); el.setAttribute('aria-label', 'بيجيب بياناتك'); move([...sk.querySelectorAll('.t')], now || calm ? 0 : 420); };
  const bye = () => { el.classList.add('bye'); setTimeout(() => el.classList.remove('bye', 'on'), 260); };
  const done = () => hold(show);
  const show = () => { if (state === 'end') return; state = 'end'; const to = ['.worth', '.safe', '.join'].map(k => $('#view .hero ' + k)), ok = to.every(Boolean) && !document.hidden, ms = ok && !calm ? 340 : 0;
    if (ok) move(to, ms); setTimeout(() => { bye(); B.className = ''; }, ms && ms - 60); };
  const out = () => { clearTimeout(timer); state = 'end'; bye(); B.className = 'out'; };
  /* بعد تسجيل الدخول على جهاز جديد: الـ skeleton بيظهر لحد ما البيانات توصل */
  const again = () => { state = 'logo'; B.className = 'wait'; skeleton(true); };
  try { if (Object.keys(localStorage).some(k => /^hesba:[^:]{6,}$/.test(k))) timer = setTimeout(skeleton, 700); } catch (e) {}
  return { skeleton, done, out, again };
})();
