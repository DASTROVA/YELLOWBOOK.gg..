import { firebaseConfig } from './firebase-config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getAuth, onAuthStateChanged, signOut, GoogleAuthProvider, signInWithPopup, signInWithRedirect,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, sendEmailVerification,
  updateProfile, updatePassword, reauthenticateWithCredential, reauthenticateWithPopup, EmailAuthProvider, deleteUser
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc, runTransaction, serverTimestamp, collection, getDocs, query, where
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const configured = firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith('YOUR_');
const $ = s => document.querySelector(s);
const ERR = {
  'auth/invalid-email': 'Email manzili noto‘g‘ri yozilgan.',
  'auth/missing-password': 'Parolni kiriting.',
  'auth/weak-password': 'Parol kamida 6 ta belgidan iborat bo‘lsin.',
  'auth/email-already-in-use': 'Bu email bilan hisob allaqachon mavjud. “Kirish” ni bosing.',
  'auth/invalid-credential': 'Email yoki parol noto‘g‘ri.',
  'auth/user-not-found': 'Bunday hisob topilmadi.',
  'auth/wrong-password': 'Email yoki parol noto‘g‘ri.',
  'auth/too-many-requests': 'Juda ko‘p urinish. Birozdan keyin qayta urinib ko‘ring.',
  'auth/network-request-failed': 'Internet bilan aloqa yo‘q.',
  'auth/popup-closed-by-user': 'Google oynasi yopildi.',
  'auth/cancelled-popup-request': 'Google oynasi yopildi.',
  'auth/unauthorized-domain': 'Bu sayt manzili Firebase’da ruxsat etilmagan (Authentication → Settings → Authorized domains).',
  'auth/requires-recent-login': 'Xavfsizlik uchun qayta kirish kerak. Chiqib, qaytadan kiring.',
  'nick/invalid': 'Nickname 3–20 belgidan iborat bo‘lsin: kichik lotin harflari, raqam, _ yoki nuqta.',
  'nick/taken': 'Bu nickname band. Boshqasini tanlang.',
  'permission-denied': 'Ruxsat yo‘q. firestore.rules fayli Firebase’ga joylanganini tekshiring.',
  'auth/operation-not-allowed': 'Bu kirish usuli Firebase’da yoqilmagan (Authentication → Sign-in method).'
};
window.ybAuth = null;
const msg = e => ERR[e.code] || ('Xatolik: ' + (e.code || e.message));

if (configured) {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = getFirestore(app);
  let profileCache = null, pendingMsg = '';
  let mode = 'login';
  document.body.classList.add('auth-locked');

  const overlay = document.createElement('div');
  overlay.id = 'authOverlay';
  overlay.hidden = true;
  document.body.appendChild(overlay);

  function render() {
    const signup = mode === 'signup';
    overlay.innerHTML = `<div class="auth-card">
      <div class="onboard-brand"><span class="brand-mark">Y</span><span>YELLOWBOOK<span class="dot">.GG</span></span></div>
      <h1>${signup ? 'Hisob yaratish' : 'Kirish'}</h1>
      <p class="muted">${signup ? 'Email va parol bilan ro‘yxatdan o‘ting.' : 'Davom etish uchun hisobingizga kiring.'}</p>
      <button class="btn auth-google" id="gBtn" type="button"><svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.5 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6C12.3 13.5 17.6 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.5 5.8c4.4-4.1 6.8-10.1 6.8-17.2z"/><path fill="#FBBC05" d="M10.4 28.8A14.5 14.5 0 0 1 9.5 24c0-1.7.3-3.3.9-4.8l-7.8-6A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.8-6z"/><path fill="#34A853" d="M24 48c6.2 0 11.4-2 15.2-5.5l-7.5-5.8c-2.1 1.4-4.7 2.2-7.7 2.2-6.4 0-11.7-4-13.6-9.8l-7.8 6C6.5 42.6 14.6 48 24 48z"/></svg> Google bilan davom etish</button>
      <div class="auth-or"><span>yoki</span></div>
      <form id="authForm" novalidate>
        <input id="aEmail" type="email" autocomplete="email" placeholder="Email" required>
        <input id="aPass" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" placeholder="Parol" required>
        <button class="btn primary auth-submit" type="submit">${signup ? 'Ro‘yxatdan o‘tish' : 'Kirish'}</button>
      </form>
      <div id="aMsg" class="auth-msg" role="alert"></div>
      <div class="auth-links">
        ${signup ? '' : '<a href="#" id="aReset">Parolni unutdingizmi?</a>'}
        <a href="#" id="aSwitch">${signup ? 'Hisobim bor — kirish' : 'Hisobingiz yo‘qmi? Ro‘yxatdan o‘ting'}</a>
      </div></div>`;
    $('#aSwitch').onclick = e => { e.preventDefault(); mode = signup ? 'login' : 'signup'; render(); };
    if (!signup) $('#aReset').onclick = async e => {
      e.preventDefault();
      const email = $('#aEmail').value.trim();
      if (!email) return say('Avval email manzilingizni kiriting.', true);
      try { await sendPasswordResetEmail(auth, email); say('Parolni tiklash havolasi emailingizga yuborildi.'); }
      catch (err) { say(msg(err), true); }
    };
    $('#gBtn').onclick = google;
    $('#authForm').onsubmit = submit;
  }

  function say(text, bad) { const m = $('#aMsg'); if (m) { m.textContent = text; m.className = 'auth-msg' + (bad ? ' bad' : ' ok'); } }
  function busy(on) { overlay.querySelectorAll('button').forEach(b => b.disabled = on); }

  async function submit(e) {
    e.preventDefault();
    const email = $('#aEmail').value.trim(), pass = $('#aPass').value;
    if (!email || !pass) return say('Email va parolni kiriting.', true);
    busy(true); say('');
    try {
      if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, email, pass);
        try { await sendEmailVerification(cred.user); } catch (_) {}
      } else await signInWithEmailAndPassword(auth, email, pass);
    } catch (err) { say(msg(err), true); busy(false); }
  }

  async function google() {
    busy(true); say('');
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try { await signInWithPopup(auth, provider); }
    catch (err) {
      if (err.code === 'auth/popup-blocked' || err.code === 'auth/operation-not-supported-in-this-environment') {
        try { await signInWithRedirect(auth, provider); return; } catch (e2) { err = e2; }
      }
      say(msg(err), true); busy(false);
    }
  }

  function userBox(user) {
    let box = $('#userBox');
    if (!user) { if (box) box.remove(); return; }
    if (!box) {
      box = document.createElement('span');
      box.id = 'userBox';
      box.className = 'user-box';
      $('.topbar > div').prepend(box);
    }
    box.innerHTML = `<span class="user-email" id="userLink" title="Akkaun" style="cursor:pointer"></span><button class="icon-btn" id="logoutBtn" type="button">Chiqish</button>`;
    $('#userLink').textContent = profileCache?.nickname ? '@' + profileCache.nickname : (user.displayName || user.email || '');
    $('#userLink').onclick = () => window.nav && window.nav('account');
    $('#logoutBtn').onclick = () => signOut(auth);
  }



  const statsNow = () => (window.ybStats ? window.ybStats() : {});
  async function syncProfile(user) {
    const ref = doc(db, 'users', user.uid), snap = await getDoc(ref);
    const cur = snap.exists() ? snap.data() : null;
    const base = { email: user.email || '', displayName: user.displayName || '', photoURL: user.photoURL || '', lastSeen: serverTimestamp(), stats: statsNow() };
    if (!cur) await setDoc(ref, { ...base, nickname: '', createdAt: serverTimestamp() });
    else await updateDoc(ref, base);
    profileCache = cur || { nickname: '' };
    return profileCache;
  }
  async function loadRemoteTests() {
    try {
      const s = await getDocs(query(collection(db, 'tests'), where('published', '==', true)));
      window.ybRemoteTests = s.docs.map(d => ({ ...d.data(), id: 'r_' + d.id }));
      if (document.querySelector('.nav.active')?.dataset.page === 'test' && window.renderTest) window.renderTest();
    } catch (e) { console.warn('tests', e); }
  }
  const reauth = async current => {
    const u = auth.currentUser;
    if (u.providerData.some(p => p.providerId === 'password')) {
      if (!current) throw { code: 'auth/missing-password' };
      await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, current));
    } else await reauthenticateWithPopup(u, new GoogleAuthProvider());
  };
  window.ybAuth = {
    get user() { return auth.currentUser; },
    msg,
    get nickname() { return profileCache?.nickname || ''; },
    async setNickname(raw) {
      const nick = String(raw || '').trim().toLowerCase();
      if (!/^[a-z0-9_.]{3,20}$/.test(nick)) throw { code: 'nick/invalid' };
      const uid = auth.currentUser.uid, uref = doc(db, 'users', uid), nref = doc(db, 'nicknames', nick);
      await runTransaction(db, async tx => {
        const us = await tx.get(uref), ns = await tx.get(nref);
        if (ns.exists() && ns.data().uid !== uid) throw { code: 'nick/taken' };
        const old = us.exists() ? us.data().nickname : '';
        if (old && old !== nick) tx.delete(doc(db, 'nicknames', old));
        tx.set(nref, { uid });
        tx.set(uref, { nickname: nick, updatedAt: serverTimestamp() }, { merge: true });
      });
      profileCache = { ...(profileCache || {}), nickname: nick };
      userBox(auth.currentUser);
    },
    async clearNickname() {
      const uid = auth.currentUser.uid, uref = doc(db, 'users', uid);
      const old = profileCache?.nickname;
      if (old) await deleteDoc(doc(db, 'nicknames', old));
      await setDoc(uref, { nickname: '', updatedAt: serverTimestamp() }, { merge: true });
      profileCache = { ...(profileCache || {}), nickname: '' };
      userBox(auth.currentUser);
    },
    async syncStats() { try { if (auth.currentUser) await updateDoc(doc(db, 'users', auth.currentUser.uid), { stats: statsNow(), lastSeen: serverTimestamp() }); } catch (e) {} },
    hasPassword: () => !!auth.currentUser?.providerData.some(p => p.providerId === 'password'),
    async setName(name) { await updateProfile(auth.currentUser, { displayName: name }); userBox(auth.currentUser); },
    async changePassword(current, next) { await reauth(current); await updatePassword(auth.currentUser, next); },
    async verifyEmail() { await sendEmailVerification(auth.currentUser); },
    async reload() { await auth.currentUser.reload(); userBox(auth.currentUser); return auth.currentUser; },
    async remove(current) {
      await reauth(current);
      const uid = auth.currentUser.uid;
      try { if (profileCache?.nickname) await deleteDoc(doc(db, 'nicknames', profileCache.nickname)); await deleteDoc(doc(db, 'users', uid)); } catch (e) {}
      await deleteUser(auth.currentUser);
    },
    logout: () => signOut(auth)
  };

  onAuthStateChanged(auth, async user => {
    if (user) {
      let p = null;
      try { p = await syncProfile(user); } catch (e) { console.warn('profile', e); profileCache = profileCache || { nickname: '' }; }
      if (p && p.blocked) { pendingMsg = 'Akkauntingiz bloklangan. Admin bilan bog‘laning.'; await signOut(auth); return; }
      loadRemoteTests();
    } else profileCache = null;
    userBox(user);
    document.body.classList.toggle('auth-locked', !user);
    overlay.hidden = !!user;
    if (!user) { mode = 'login'; render(); if (pendingMsg) { say(pendingMsg, true); pendingMsg = ''; } }
  });
}
