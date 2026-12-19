// 구리네 냉장고 — 로그인, 두 기기 동기화(Firebase), AI(Gemini)
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, doc, collection, onSnapshot, setDoc, getDoc, getDocFromServer, deleteDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const cfg = window.GURI_CONFIG;
const app = initializeApp(cfg.firebase);
const auth = getAuth(app);
const db = initializeFirestore(app, { localCache: persistentLocalCache() });
const homeRef = doc(db, 'households', cfg.household);
const adminEmail = cfg.adminEmail.toLowerCase();

let unsubs = [];
let aiCfg = null;
let pushTimer = null;
const listeners = [];

const Cloud = {
  user: null,
  status: 'loading', // loading | signedOut | pending | ready | error
  isAdmin: false,
  requests: [],
  members: [],
  error: '',
  on(fn) { listeners.push(fn); },
  emit(type, data) { listeners.forEach((f) => { try { f(type, data); } catch (e) { console.error(e); } }); },
  setStatus(s, err) { this.status = s; this.error = err || ''; this.emit('status'); },

  async login() {
    const p = new GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account' });
    try {
      await signInWithPopup(auth, p);
    } catch (e) {
      if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) {
        await signInWithRedirect(auth, p);
      } else if (e.code !== 'auth/popup-closed-by-user') {
        throw e;
      }
    }
  },
  logout() { return signOut(auth); },

  // 관리자: 승인·거절·내보내기
  approve(r) {
    return setDoc(doc(db, 'members', r.uid), { email: r.email, name: r.name || '', at: serverTimestamp() })
      .then(() => deleteDoc(doc(db, 'requests', r.uid)));
  },
  reject(r) { return deleteDoc(doc(db, 'requests', r.uid)); },
  removeMember(m) { return deleteDoc(doc(db, 'members', m.uid)); },

  // 상태 전체를 한 문서에 저장 (0.3초 모아서 한 번)
  push(state) {
    if (this.status !== 'ready') return;
    clearTimeout(pushTimer);
    const body = JSON.stringify(state);
    pushTimer = setTimeout(() => {
      setDoc(homeRef, { state: body, by: this.user.email, at: serverTimestamp() })
        .catch((e) => console.error('저장 실패', e));
    }, 300);
  },

  // Gemini 호출: 텍스트(+사진) → 답 텍스트
  async gemini(prompt, file, opts = {}) {
    if (!navigator.onLine) throw { code: 'offline' };
    if (!aiCfg) {
      const ref = doc(db, 'config', 'ai');
      const snap = await getDocFromServer(ref).catch(() => getDoc(ref));
      aiCfg = snap.exists() ? snap.data() : null;
    }
    if (!aiCfg || !aiCfg.key) throw { code: 'nokey' };
    const parts = [];
    if (file) parts.push({ inline_data: { mime_type: 'image/jpeg', data: await toJpegBase64(file) } });
    parts.push({ text: prompt });
    // 생각 단계: flash-lite는 minimal(가장 빠름), helium은 low (안 정하면 느려짐)
    const thinkOf = (m) => /helium/.test(m) ? 'low' : /flash-lite/.test(m) ? 'minimal' : null;
    const bodyFor = (m, withThink) => {
      const gc = { responseMimeType: 'application/json', temperature: 0.4, maxOutputTokens: 8192 };
      const tl = withThink ? thinkOf(m) : null; if (tl) gc.thinkingConfig = { thinkingLevel: tl };
      return JSON.stringify({ contents: [{ parts }], generationConfig: gc });
    };
    // 무료 등급에서 빠르게 답하는 모델 순서 (config/ai의 model이 맨 앞)
    const models = opts.models || [...new Set([aiCfg.model, 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest'].filter(Boolean))];
    let last = null;
    for (const m of models) {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), opts.timeout || 30000); // 30초 안에 답 없으면 다음 모델
      let res;
      try {
        const call = (withThink) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': aiCfg.key },
          body: bodyFor(m, withThink),
          signal: ac.signal,
        });
        res = await call(true);
        if (res.status === 400 && thinkOf(m)) res = await call(false); // 생각 설정을 모르는 모델이면 빼고 다시
      } catch (e) {
        clearTimeout(timer);
        last = { code: 'timeout' };
        continue;
      }
      clearTimeout(timer);
      if (res.status === 404 || res.status === 503) { last = { code: 'model' }; continue; }
      if (res.status === 429) throw { code: 'quota' };
      if (!res.ok) throw { code: 'http', status: res.status };
      const j = await res.json();
      const text = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
      if (!text) { last = { code: 'empty', finish: j.candidates?.[0]?.finishReason }; continue; }
      return text;
    }
    throw last || { code: 'model' };
  },
};

// 사진을 1600px 이하 JPEG로 줄여서 보냄 (빠르고 무료 한도 절약)
async function toJpegBase64(file) {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) {
    const buf = new Uint8Array(await file.arrayBuffer());
    let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return btoa(s);
  }
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85).split(',')[1];
}

getRedirectResult(auth).catch(() => {});

function stopAll() { unsubs.forEach((u) => u()); unsubs = []; }

function startHome() {
  unsubs.push(onSnapshot(homeRef, (snap) => {
    if (Cloud.status !== 'ready') Cloud.setStatus('ready');
    if (snap.metadata.hasPendingWrites) return; // 내가 방금 쓴 것
    if (!snap.exists()) { Cloud.emit('state', null); return; }
    let st; try { st = JSON.parse(snap.data().state); } catch (e) { console.error(e); return; }
    if (!st.items) { backupOld(snap.data()).finally(() => Cloud.emit('state', st)); return; }
    Cloud.emit('state', st);
  }, (err) => Cloud.setStatus('error', err.message)));
}

// v2로 바뀌기 전 데이터를 한 번만 그대로 보관 (households/guri-backup-v1)
let backedUp = false;
async function backupOld(data) {
  if (backedUp) return; backedUp = true;
  try {
    const ref = doc(db, 'households', cfg.household + '-backup-v1');
    const ex = await getDocFromServer(ref).catch(() => null);
    if (ex && ex.exists()) return;
    await setDoc(ref, { state: data.state, by: data.by || '', at: serverTimestamp(), note: 'v2 업데이트 전 자동 백업' });
  } catch (e) { console.error('백업 실패', e); }
}

function startAdmin() {
  unsubs.push(onSnapshot(collection(db, 'requests'), (q) => {
    Cloud.requests = q.docs.map((d) => ({ uid: d.id, ...d.data() }));
    Cloud.emit('admin');
  }));
  unsubs.push(onSnapshot(collection(db, 'members'), (q) => {
    Cloud.members = q.docs.map((d) => ({ uid: d.id, ...d.data() }));
    Cloud.emit('admin');
  }));
}

onAuthStateChanged(auth, (user) => {
  stopAll();
  aiCfg = null;
  Cloud.user = user;
  Cloud.isAdmin = false;
  if (!user) { Cloud.setStatus('signedOut'); return; }
  if ((user.email || '').toLowerCase() === adminEmail && user.emailVerified) {
    Cloud.isAdmin = true;
    startHome();
    startAdmin();
    return;
  }
  // 승인된 가족인지 확인, 아니면 승인 요청을 남기고 기다림
  let started = false;
  unsubs.push(onSnapshot(doc(db, 'members', user.uid), (m) => {
    if (m.exists()) {
      if (!started) { started = true; startHome(); }
    } else {
      if (started) { location.reload(); return; } // 승인이 취소됨
      Cloud.setStatus('pending');
      setDoc(doc(db, 'requests', user.uid), { email: user.email, name: user.displayName || '', at: serverTimestamp() })
        .catch((e) => console.error('요청 실패', e));
    }
  }, (err) => Cloud.setStatus('error', err.message)));
});

window.Cloud = Cloud;
window.dispatchEvent(new Event('cloud-ready'));
