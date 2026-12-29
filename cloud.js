/* الدخول والحفظ على Firebase. كل حساب بيقرا ويكتب بياناته هو بس (قواعد Firestore) */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, doc, collection, onSnapshot, getDocsFromServer, setDoc, writeBatch, waitForPendingWrites } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
const CONFIG = { apiKey: 'AIzaSyB70PV3fZJY7KsQtACZ1mwtUO1mtdq7ewE', authDomain: 'tawazun-app-3bdb3.firebaseapp.com', projectId: 'tawazun-app-3bdb3', storageBucket: 'tawazun-app-3bdb3.firebasestorage.app', messagingSenderId: '511120928576', appId: '1:511120928576:web:0a2655af5600efee1bd4a5' };
const HELPER = 'https://script.google.com/macros/s/AKfycbzoIA9lfn40PJTeCnbjri0MWCSPhIbE4zhPvKT1sa7k9rdcAb8ACwCX-choNblv4XiRkQ/exec';
const $ = s => document.querySelector(s), B = document.body, app = initializeApp(CONFIG), auth = getAuth(app);
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });

/* ---------- شاشة الدخول ---------- */
const MSG = { 'auth/invalid-credential': 'الإيميل أو كلمة السر غلط', 'auth/wrong-password': 'الإيميل أو كلمة السر غلط', 'auth/user-not-found': 'الإيميل أو كلمة السر غلط', 'auth/invalid-email': 'اكتب الإيميل صح', 'auth/missing-password': 'اكتب كلمة السر', 'auth/missing-email': 'اكتب الإيميل', 'auth/email-already-in-use': 'الإيميل ده ليه حساب. ارجع وادخل بيه', 'auth/weak-password': 'كلمة السر لازم 6 حروف على الأقل', 'auth/network-request-failed': 'مفيش نت دلوقتي', 'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '', 'auth/popup-blocked': 'المتصفح قفل نافذة Google. اسمح بيها وجرّب تاني', 'auth/too-many-requests': 'محاولات كتير. استنى شوية وجرّب تاني' };
const say = (t, ok) => { const e = $('#lerr'); e.textContent = t; e.className = ok ? 'ok' : ''; };
let fresh = false; const lock = on => ['#lgoogle', '#lmail', '#lgo'].forEach(k => $(k).disabled = on);
const run = p => { say(''); lock(true); return p.catch(e => say(e.code in MSG ? MSG[e.code] : 'الدخول ماكملش. جرّب تاني')).finally(() => lock(false)); };
const mail = isNew => { fresh = isNew; B.classList.add('mail'); $('#lbtns').hidden = true; $('#lform').hidden = false; $('#lgo').textContent = isNew ? 'اعمل الحساب' : 'دخول'; $('#lforgot').hidden = isNew; $('#lpw').autocomplete = isNew ? 'new-password' : 'current-password'; say(''); $('#le').focus(); };
$('#lgoogle').onclick = () => run(signInWithPopup(auth, new GoogleAuthProvider()));
$('#lmail').onclick = () => mail(false); $('#lnew').onclick = () => mail(true);
$('#lback').onclick = () => { B.classList.remove('mail'); $('#lbtns').hidden = false; $('#lform').hidden = true; say(''); };
$('#leye').onclick = () => { const i = $('#lpw'), on = i.type === 'password'; i.type = on ? 'text' : 'password'; $('#leye').setAttribute('aria-pressed', on); };
$('#lform').onsubmit = e => { e.preventDefault(); e.stopPropagation(); const m = $('#le').value.trim(), p = $('#lpw').value; if (!m) return say('اكتب الإيميل'); if (!p) return say('اكتب كلمة السر'); run((fresh ? createUserWithEmailAndPassword : signInWithEmailAndPassword)(auth, m, p)); };
$('#lforgot').onclick = () => { const m = $('#le').value.trim(); if (!m) return say('اكتب الإيميل الأول'); run(sendPasswordResetEmail(auth, m).then(() => say('لو الإيميل ده ليه حساب، هيوصلك لينك تغيير كلمة السر', true))); };

/* ---------- الحفظ ----------
   main = كل حاجة ما عدا الحركات، و tx-السنة = حركات السنة دي. كل جزء نص JSON واحد */
const ME = (() => { try { let d = localStorage.getItem('hesba:dev'); if (!d) localStorage.setItem('hesba:dev', d = Math.random().toString(36).slice(2, 10)); return d; } catch (e) { return 'x' + Math.random().toString(36).slice(2, 10); } })();
const split = S => { const { tx, ...rest } = S, P = { main: JSON.stringify(rest) }, Y = {}; for (const t of tx) (Y['tx-' + t.date.slice(0, 4)] = Y['tx-' + t.date.slice(0, 4)] || []).push(t); for (const k in Y) P[k] = JSON.stringify(Y[k]); return P; };
const join = P => { if (!P.main) return null; const S = JSON.parse(P.main); S.tx = [].concat(...Object.keys(P).filter(k => /^tx-/.test(k)).map(k => JSON.parse(P[k]))).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0); return S; };
const read = s => { const P = {}; let at = 0, by = ''; s.forEach(d => { const v = d.data(); P[d.id] = v.j; if (v.at > at) { at = v.at; by = v.by; } }); return { P, at, by }; };
const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, put = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };

async function start(u) {
  const key = 'hesba:' + u.uid, base = `data/users/${u.uid}/hesba`, col = collection(db, base + '/state');
  let last = {}, timer = 0, sent = +get(key + ':at') || 0, waiting = false, cur = null, loaded = false;
  const push = () => { clearTimeout(timer); timer = 0; if (!cur || cur.demo) return; const P = split(cur), ch = Object.keys(P).filter(k => P[k] !== last[k]), gone = Object.keys(last).filter(k => !(k in P) && last[k] !== '[]'); if (!ch.length && !gone.length) return put(key + ':dirty', null);
    const b = writeBatch(db), at = Math.max(Date.now(), sent + 1); ch.forEach(k => b.set(doc(col, k), { j: P[k], at, by: ME })); gone.forEach(k => b.set(doc(col, k), { j: '[]', at, by: ME }));
    last = P; sent = at; put(key + ':at', at); waiting = true; b.commit().then(() => { if (sent === at) { waiting = false; put(key + ':dirty', null); } }).catch(() => { last = {}; }); };
  const keep = (id, S, why) => setDoc(doc(db, `${base}/backup/${id}`), { j: JSON.stringify(S), at: Date.now(), why }).catch(() => {});
  window.HESBA = { key, email: u.email || '', status: () => waiting || timer ? 'هيترفع لما النت يرجع' : 'محفوظ على حسابك',
    saved: S => { cur = S; if (S.demo || !loaded) return; put(key + ':dirty', '1'); clearTimeout(timer); timer = setTimeout(push, 700); },
    signOut: async () => { push(); await Promise.race([waitForPendingWrites(db).catch(() => {}), new Promise(r => setTimeout(r, 4000))]); if (get(key + ':dirty') && !confirm('فيه تعديلات لسه ماترفعتش. لو خرجت دلوقتي هتضيع. تخرج؟')) return; [key, key + ':at', key + ':dirty'].forEach(k => put(k, null)); await signOut(auth); location.reload(); },
    feed: async syms => { if (!/^https:/.test(HELPER)) throw { t: 'المساعد لسه ماتركبش' }; if (!navigator.onLine) throw { t: 'مفيش نت دلوقتي' }; const r = await (await fetch(HELPER, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ t: await u.getIdToken(), syms }) })).json(); if (r.err === 'user') throw { t: 'المساعد شغال مع حساب Google صاحب التطبيق بس' }; if (r.err) throw { t: 'المساعد ماردّش. جرّب بعد شوية' }; return r; } };
  let local = null; try { local = JSON.parse(get(key)); } catch (e) {} if (local && local.demo) local = null;
  const dirty = !!get(key + ':dirty');
  /* على جهاز جديد لازم نستنى نسخة الحساب، عشان مانكتبش فوقها ببيانات فاضية */
  let cloud = null; try { cloud = read(await Promise.race([getDocsFromServer(col), new Promise((_, no) => setTimeout(() => no(0), local ? 2500 : 15000))])); } catch (e) { if (!local) { B.className = 'out'; return say('محتاج نت أول مرة بس، عشان نجيب بياناتك. افتح التطبيق تاني لما النت يرجع'); } }
  const there = cloud && join(cloud.P);
  if (there && (!local || !dirty || cloud.at > sent && cloud.by !== ME)) { if (local && dirty) { const mine = +new Date(); keep('conflict-' + mine, local, 'other device was newer'); } last = cloud.P; sent = cloud.at; put(key, JSON.stringify(there)); put(key + ':at', sent); put(key + ':dirty', null); }
  else if (there) last = cloud.P;
  await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'app.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
  loaded = true; try { cur = JSON.parse(get(key)); } catch (e) {}
  if (cur && !cur.demo && (dirty || (cloud && !there))) push();
  if (cur && !cur.demo) keep('day-' + new Date().getDay(), cur, 'daily');
  onSnapshot(col, { includeMetadataChanges: false }, s => { if (s.metadata.hasPendingWrites || s.metadata.fromCache) return; const c = read(s); if (c.by === ME || c.at <= sent || timer) return; const S = join(c.P); if (!S) return; last = c.P; sent = c.at; cur = S; put(key, JSON.stringify(S)); put(key + ':at', sent); window.HESBA.replace && window.HESBA.replace(S); }, () => {});
  addEventListener('pagehide', push); document.addEventListener('visibilitychange', () => { if (document.hidden) push(); });
  if (B.classList.contains('out')) { B.classList.add('in'); $('#login').classList.add('bye'); setTimeout(() => { B.className = ''; }, 380); } else B.className = '';
}
let on = null;
onAuthStateChanged(auth, u => { if (u) { if (on) return; on = u.uid; start(u); } else if (!on) B.className = 'out'; });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
