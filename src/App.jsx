import React, { useState, useEffect } from 'react';
import { Gift, Lock, Settings, User, CheckCircle, AlertTriangle, LogOut, ArrowRight, RefreshCw, Upload, Key, Trash2, Shield, Sparkles, Copy, MessageCircle, ShoppingCart, Clock, EyeOff, BellRing, Timer, Type, LayoutTemplate } from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, doc, setDoc, onSnapshot, deleteDoc, updateDoc, getDocs } from 'firebase/firestore';

// -------------------------------------------------------------------
// ⚠️ KONFIGURASI FIREBASE KAMU
// -------------------------------------------------------------------
const myFirebaseConfig = {
  apiKey: "AIzaSyCLWF1bsACU1ANVzhSalOmH2PVchB-ZYAU",
  authDomain: "gacha-rezeki.firebaseapp.com",
  projectId: "gacha-rezeki",
  storageBucket: "gacha-rezeki.firebasestorage.app",
  messagingSenderId: "716228756297",
  appId: "1:716228756297:web:0a10e571f2c2f4f126d098",
  measurementId: "G-E42DFM751F"
};

let firebaseConfig = myFirebaseConfig;
try { if (typeof __firebase_config !== 'undefined') { firebaseConfig = JSON.parse(__firebase_config); } } catch (e) {}

const app = Object.keys(firebaseConfig).length > 0 ? initializeApp(firebaseConfig) : null;
const auth = app ? getAuth(app) : null;
const db = app ? getFirestore(app) : null;
const appId = typeof __app_id !== 'undefined' ? __app_id : 'gacha-app-arsyad';

// --- UTILITIES: AUDIO SYNTHESIZER ---
const playSFX = (type) => {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    const playTone = (freq, type, duration, vol=0.1, startTime=ctx.currentTime) => {
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      osc.type = type; osc.frequency.setValueAtTime(freq, startTime);
      gain.gain.setValueAtTime(vol, startTime); gain.gain.exponentialRampToValueAtTime(0.01, startTime + duration);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(startTime); osc.stop(startTime + duration);
    };

    if (type === 'tick') { playTone(800, 'sine', 0.1, 0.05); } 
    else if (type === 'win') { playTone(400, 'sine', 0.2, 0.1); playTone(500, 'sine', 0.2, 0.1, ctx.currentTime + 0.1); playTone(600, 'sine', 0.4, 0.1, ctx.currentTime + 0.2); } 
    else if (type === 'error') { playTone(200, 'sawtooth', 0.3, 0.1); playTone(150, 'sawtooth', 0.4, 0.1, ctx.currentTime + 0.2); }
  } catch (e) {}
};

// --- UTILITIES: CONFETTI COMPONENT ---
const Confetti = () => {
  const colors = ['#f59e0b', '#10b981', '#3b82f6', '#ef4444', '#ec4899'];
  return (
    <div className="fixed inset-0 pointer-events-none z-[100] overflow-hidden">
      {[...Array(50)].map((_, i) => (
        <div key={i} className="absolute w-3 h-3 animate-confetti-fall"
             style={{
               left: `${Math.random() * 100}vw`, top: `-10vh`, backgroundColor: colors[Math.floor(Math.random() * colors.length)],
               animationDuration: `${Math.random() * 3 + 2}s`, animationDelay: `${Math.random() * 0.5}s`, transform: `rotate(${Math.random() * 360}deg)`
             }}></div>
      ))}
      <style>{`@keyframes confetti-fall { 0% { transform: translateY(0) rotate(0deg); opacity: 1; } 100% { transform: translateY(110vh) rotate(720deg); opacity: 0; } }`}</style>
    </div>
  );
};

// --- KOMPONEN UTAMA ---
export default function App() {
  const [user, setUser] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  
  // State dari Server
  const [accounts, setAccounts] = useState([]);
  const [settings, setSettings] = useState({
    eventTitle: 'Gacha Arsyad', prizeName: 'Akun Premium', 
    allowChoice: false, hideCreds: false, hideCredsTimer: 5,
    tokenExpiry: false, tokenExpiryTimer: 24, enableDropTime: false,
    dropTime: '', enableConsolation: false, consolationMsg: 'Gunakan kode DISKON20K ke WA Admin!'
  });
  const [tokens, setTokens] = useState([]); 
  const [adminPin, setAdminPin] = useState(null); 
  
  // State Lokal User
  const [userClaims, setUserClaims] = useState([]); // Array untuk simpan banyak hadiah
  const [extraRolls, setExtraRolls] = useState(0); // Tambahan kuota gacha user
  const [showMyItems, setShowMyItems] = useState(false); // Toggle lihat inventaris
  
  const [isSpinning, setIsSpinning] = useState(false);
  const [spinText, setSpinText] = useState(''); 
  const [inputToken, setInputToken] = useState('');
  const [showConfetti, setShowConfetti] = useState(false);
  const [currentTime, setCurrentTime] = useState(Date.now()); // Timer global

  // 3D Tilt Effect State
  const [tiltStyle, setTiltStyle] = useState({ transform: 'perspective(1000px) rotateX(0deg) rotateY(0deg)' });

  // Modals
  const [alertMessage, setAlertMessage] = useState(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showPinPrompt, setShowPinPrompt] = useState(false);
  const [newPinValue, setNewPinValue] = useState('');

  // 1. Inisialisasi Auth
  useEffect(() => {
    if (!auth) return;
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) { await signInWithCustomToken(auth, __initial_auth_token); } 
        else { await signInAnonymously(auth); }
      } catch (e) {}
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return () => unsubscribe();
  }, []);

  // 2. Fetch Data Realtime
  useEffect(() => {
    if (!user || !db) return;

    // A. Akun / Hadiah
    const accountsRef = collection(db, 'artifacts', appId, 'public', 'data', 'gacha_accounts');
    const unsubAccounts = onSnapshot(accountsRef, (snapshot) => {
      const accs = []; snapshot.forEach(d => accs.push({ id: d.id, ...d.data() }));
      accs.sort((a,b) => (b.claimedAt || 0) - (a.claimedAt || 0));
      setAccounts(accs);
      
      const myClaims = accs.filter(acc => acc.claimedBy === user.uid).sort((a,b) => (b.claimedAt || 0) - (a.claimedAt || 0));
      setUserClaims(myClaims);
    });

    // B. Pengaturan
    const settingsRef = doc(db, 'artifacts', appId, 'public', 'data', 'gacha_settings', 'config');
    const unsubSettings = onSnapshot(settingsRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setSettings(prev => ({ ...prev, ...data, eventTitle: data.eventTitle || 'Gacha Arsyad', prizeName: data.prizeName || 'Akun Premium' }));
        setAdminPin(data.adminPin || null);
      }
    });

    // C. Daftar Token
    const tokensRef = collection(db, 'artifacts', appId, 'public', 'data', 'gacha_tokens');
    const unsubTokens = onSnapshot(tokensRef, (snapshot) => {
      const tks = []; snapshot.forEach(d => tks.push({ id: d.id, ...d.data() }));
      setTokens(tks);
    });

    // D. Statistik Ekstra Roll User
    const statsRef = doc(db, 'artifacts', appId, 'public', 'data', 'gacha_user_stats', user.uid);
    const unsubStats = onSnapshot(statsRef, (docSnap) => {
      if(docSnap.exists()) setExtraRolls(docSnap.data().extraRolls || 0);
      else setExtraRolls(0);
    });

    return () => { unsubAccounts(); unsubSettings(); unsubTokens(); unsubStats(); };
  }, [user]);

  // 3. Timer Global (Untuk Countdown Drop & Sensor Kredensial)
  useEffect(() => {
    const timerInterval = setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => clearInterval(timerInterval);
  }, []);

  if (!user) return <div className="min-h-screen bg-slate-950 flex justify-center items-center"><RefreshCw className="animate-spin text-amber-500 w-10 h-10" /></div>;

  // --- LOGIKA UTAMA: APAKAH USER BISA GACHA? ---
  const totalAllowedRolls = 1 + extraRolls;
  const canGacha = userClaims.length < totalAllowedRolls;

  // Cek Waktu Drop Gacha
  let timeRemainingStr = null;
  if (settings.enableDropTime && settings.dropTime) {
    const dropDate = new Date(settings.dropTime).getTime();
    if (dropDate > currentTime) {
      const diff = dropDate - currentTime;
      const h = Math.floor(diff / (1000 * 60 * 60));
      const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const s = Math.floor((diff % (1000 * 60)) / 1000);
      timeRemainingStr = `${h}j ${m}m ${s}d`;
    }
  }

  // --- INTERAKSI 3D TILT ---
  const handleMouseMove = (e) => {
    if(isSpinning) return;
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - left) / width; const y = (e.clientY - top) / height;
    const rotateX = (0.5 - y) * 15; const rotateY = (x - 0.5) * 15;
    setTiltStyle({ transform: `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`, transition: 'transform 0.1s ease-out' });
  };
  const handleMouseLeave = () => setTiltStyle({ transform: 'perspective(1000px) rotateX(0deg) rotateY(0deg)', transition: 'transform 0.5s ease-out' });

  // --- LOGIKA GACHA ---
  const handleGacha = () => {
    if (timeRemainingStr) { playSFX('error'); setAlertMessage("Sabar ya, Gacha belum dibuka!"); return; }
    
    const currentAvailable = accounts.filter(acc => !acc.isClaimed);
    if (currentAvailable.length === 0) { playSFX('error'); setAlertMessage("Maaf, hadiah sudah habis!"); return; }

    setIsSpinning(true);
    setShowMyItems(false);
    let counter = 0;
    const interval = setInterval(() => {
      playSFX('tick'); 
      const randomApp = currentAvailable[Math.floor(Math.random() * currentAvailable.length)].appName;
      setSpinText(randomApp);
      counter++;
      if(counter > 20) { clearInterval(interval); finalizeGacha(); }
    }, 80);
  };

  const finalizeGacha = async () => {
    const currentAvailable = accounts.filter(acc => !acc.isClaimed);
    if (currentAvailable.length === 0) { playSFX('error'); setAlertMessage("Wah keduluan! Hadiah ludes."); setIsSpinning(false); return; }
    
    const wonAccount = currentAvailable[Math.floor(Math.random() * currentAvailable.length)];
    try {
      await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'gacha_accounts', wonAccount.id), {
        isClaimed: true, claimedBy: user.uid, claimedAt: Date.now()
      });
      playSFX('win');
      setShowConfetti(true); setTimeout(() => setShowConfetti(false), 5000);
      setShowMyItems(true); // Otomatis ke layar hadiah setelah menang
    } catch(e) { playSFX('error'); setAlertMessage("Gagal mengklaim! Mungkin baru saja diambil orang lain."); }
    setIsSpinning(false);
  };

  const claimSpecific = async (acc) => {
    try {
      await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'gacha_accounts', acc.id), {
        isClaimed: true, claimedBy: user.uid, claimedAt: Date.now()
      });
      playSFX('win');
      setShowConfetti(true); setTimeout(() => setShowConfetti(false), 5000);
      setShowMyItems(true);
    } catch(e) { playSFX('error'); setAlertMessage("Gagal! Mungkin sudah keduluan diambil orang."); }
  };

  const handleUseToken = async (e) => {
    e.preventDefault();
    const upperToken = inputToken.toUpperCase();
    const tokenObj = tokens.find(t => t.id === upperToken);
    
    if (tokenObj) {
      if (settings.tokenExpiry) {
        const ageHours = (Date.now() - tokenObj.createdAt) / (1000 * 60 * 60);
        if (ageHours > settings.tokenExpiryTimer) {
          playSFX('error'); setAlertMessage(`Token hangus! Berlaku hanya ${settings.tokenExpiryTimer} jam.`);
          await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'gacha_tokens', upperToken)); 
          return;
        }
      }
      
      if (tokenObj.type === 'TAMBAH') {
        // Mode Tambah: Beri ekstra gacha
        await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'gacha_user_stats', user.uid), { extraRolls: extraRolls + 1 }, { merge: true });
        setAlertMessage("Tiket Extra valid! Kamu dapat +1 kesempatan gacha tanpa kehilangan hadiah lamamu. 🎲");
        setShowMyItems(false); // Bawa kembali ke layar gacha
      } else {
        // Mode Tukar (Default): Reset semua hadiah user
        for (const claim of userClaims) {
          await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'gacha_accounts', claim.id), { isClaimed: false, claimedBy: null, claimedAt: null });
        }
        await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'gacha_user_stats', user.uid), { extraRolls: 0 }, { merge: true });
        setAlertMessage("Token Tukar valid! Hadiah lamamu telah dikembalikan. Silakan gacha ulang dari awal. 🎲");
        setShowMyItems(false);
      }

      await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'gacha_tokens', upperToken));
      setInputToken(''); playSFX('win');
    } else {
      playSFX('error'); setAlertMessage("Kode token tidak valid.");
    }
  };

  const copyToClipboard = (text) => { 
    try {
      const textArea = document.createElement("textarea");
      textArea.value = text;
      textArea.style.top = "0";
      textArea.style.left = "0";
      textArea.style.position = "fixed";
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      const successful = document.execCommand('copy');
      document.body.removeChild(textArea);
      
      if (successful) {
        setAlertMessage("Berhasil disalin ke clipboard! ✅");
      } else {
        setAlertMessage(`Gagal menyalin. Silakan salin manual: ${text}`);
      }
    } catch (err) {
      setAlertMessage(`Gagal menyalin. Silakan salin manual: ${text}`);
    }
  };

  // --- LOGIKA ADMIN ---
  const saveSetting = async (key, val) => { await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'gacha_settings', 'config'), { [key]: val }, { merge: true }); };

  const handleAdminLogin = async (e) => {
    e.preventDefault(); const pin = e.target.pin.value;
    if (!adminPin) { await saveSetting('adminPin', pin); setIsAdmin(true); setShowAdminLogin(false); setAlertMessage("PIN Admin dibuat!"); } 
    else if (pin === adminPin) { setIsAdmin(true); setShowAdminLogin(false); } 
    else { playSFX('error'); setAlertMessage("PIN Salah! ❌"); }
  };

  const handleBulkAdd = async (e) => {
    e.preventDefault();
    const lines = e.target.bulkData.value.split('\n'); let added = 0;
    for (const line of lines) {
      if (line.trim() === '') continue; const parts = line.split('|');
      await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'gacha_accounts', crypto.randomUUID()), {
        appName: parts[0]?.trim() || "Premium App", content: parts[1]?.trim() || "No Data", message: parts[2]?.trim() || "",
        isClaimed: false, claimedBy: null, claimedAt: null
      }); added++;
    }
    e.target.reset(); setAlertMessage(`${added} Hadiah berhasil di-push ke server! 🚀`);
  };

  const confirmReset = async () => {
    for (const acc of accounts) await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'gacha_accounts', acc.id));
    for (const t of tokens) await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'gacha_tokens', t.id));
    const sSnap = await getDocs(collection(db, 'artifacts', appId, 'public', 'data', 'gacha_user_stats'));
    sSnap.forEach(d => deleteDoc(d.ref));
    setShowResetConfirm(false); setAlertMessage("Database berhasil disapu bersih! 🧹");
  };

  const generateToken = async (type) => {
    const newToken = Math.random().toString(36).substring(2, 8).toUpperCase();
    await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'gacha_tokens', newToken), { type: type, createdAt: Date.now() });
  };

  const removeToken = async (id) => { await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'gacha_tokens', id)); };

  // --- MODALS RENDERER ---
  const renderModals = () => (
    <>
      {alertMessage && (
        <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center z-[999] p-4 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-3xl p-8 max-w-sm w-full shadow-2xl text-center border border-slate-100 animate-in zoom-in-95">
            <p className="mb-8 font-semibold text-lg text-slate-700 leading-relaxed break-all">{alertMessage}</p>
            <button onClick={() => setAlertMessage(null)} className="w-full bg-gradient-to-r from-indigo-600 to-violet-600 text-white px-6 py-3.5 rounded-2xl font-bold active:scale-95 transition-all shadow-lg">Tutup</button>
          </div>
        </div>
      )}
      {showResetConfirm && (
        <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center z-[999] p-4 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white text-slate-800 rounded-3xl p-8 max-w-sm w-full shadow-2xl animate-in zoom-in-95 duration-300">
            <div className="mx-auto w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-4"><AlertTriangle className="text-red-500 w-8 h-8" /></div>
            <h3 className="font-bold text-2xl mb-2 text-center text-slate-800">Reset Server?</h3>
            <p className="mb-8 text-center text-slate-500 text-sm">Menghapus semua akun, riwayat pemenang, dan token.</p>
            <div className="flex gap-3">
              <button onClick={() => setShowResetConfirm(false)} className="flex-1 px-4 py-3.5 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-2xl font-semibold transition-all active:scale-95">Batal</button>
              <button onClick={confirmReset} className="flex-1 bg-red-500 text-white px-4 py-3.5 rounded-2xl font-bold hover:bg-red-600 transition-all shadow-lg active:scale-95">Ya, Reset</button>
            </div>
          </div>
        </div>
      )}
      {showPinPrompt && (
        <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center z-[999] p-4 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white text-slate-800 rounded-3xl p-8 max-w-sm w-full shadow-2xl animate-in zoom-in-95 duration-300">
            <div className="mx-auto w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center mb-4"><Shield className="text-indigo-600 w-8 h-8" /></div>
            <h3 className="font-bold text-2xl mb-2 text-center text-slate-800">Ganti PIN</h3>
            <input type="text" value={newPinValue} onChange={e => setNewPinValue(e.target.value)} className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl mb-8 text-center text-xl tracking-widest outline-none transition-all font-mono" placeholder="PIN Baru..." autoFocus />
            <div className="flex gap-3">
              <button onClick={() => setShowPinPrompt(false)} className="flex-1 px-4 py-3.5 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-2xl font-semibold transition-all active:scale-95">Batal</button>
              <button onClick={async () => {
                 if (newPinValue && newPinValue.trim() !== "") { await saveSetting('adminPin', newPinValue); setShowPinPrompt(false); setAlertMessage("PIN Admin berhasil diperbarui! 🔒"); }
              }} className="flex-1 bg-indigo-600 text-white px-4 py-3.5 rounded-2xl font-bold transition-all shadow-lg active:scale-95">Simpan</button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  // ====================================================================================
  // TAMPILAN ADMIN
  // ====================================================================================
  if (isAdmin) {
    return (
      <div className="min-h-screen bg-slate-50 font-sans text-slate-800 pb-10">
        <nav className="bg-white border-b border-slate-200 sticky top-0 z-10 px-6 py-4 flex justify-between items-center shadow-sm">
          <div className="flex items-center gap-3">
             <div className="bg-indigo-600 p-2 rounded-xl"><Settings className="text-white w-6 h-6" /></div>
             <div><h1 className="text-xl font-bold leading-tight">Admin Dashboard</h1><p className="text-xs font-medium text-emerald-600 flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span> Live Server</p></div>
          </div>
          <button onClick={() => setIsAdmin(false)} className="flex items-center gap-2 bg-slate-100 px-4 py-2 rounded-xl text-sm font-semibold active:scale-95 transition-all"><LogOut size={16} /> Keluar</button>
        </nav>

        <div className="max-w-6xl mx-auto p-4 md:p-6 grid lg:grid-cols-12 gap-6 mt-4">
          <div className="lg:col-span-7 space-y-6">
            
            {/* CARD: TAMBAH DATA */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
              <h2 className="text-lg font-bold flex items-center gap-2 mb-4"><Upload size={20} className="text-emerald-500"/> Tambah Data Hadiah</h2>
              <form onSubmit={handleBulkAdd}>
                <textarea name="bulkData" rows="4" className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm font-mono mb-3" placeholder="Nama Aplikasi | Email:Password | Pesan Khusus (Opsional)" required></textarea>
                <button type="submit" className="w-full bg-slate-800 text-white font-bold py-3 rounded-2xl hover:bg-slate-900 active:scale-95 transition-all">Push Data ke Server</button>
              </form>
            </div>

            {/* CARD: PERSONALISASI */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
              <h2 className="text-lg font-bold flex items-center gap-2 mb-4"><LayoutTemplate size={20} className="text-pink-500"/> Personalisasi Tampilan</h2>
              <div className="space-y-4">
                <div><label className="block text-xs font-bold text-slate-700 mb-1">Judul Utama Web</label><div className="flex items-center bg-slate-50 border rounded-xl px-3 py-2"><Type size={16} className="text-slate-400 mr-2" /><input type="text" value={settings.eventTitle} onChange={e => saveSetting('eventTitle', e.target.value)} className="bg-transparent flex-1 outline-none text-sm font-medium" /></div></div>
                <div><label className="block text-xs font-bold text-slate-700 mb-1">Label Nama Hadiah</label><div className="flex items-center bg-slate-50 border rounded-xl px-3 py-2"><Gift size={16} className="text-slate-400 mr-2" /><input type="text" value={settings.prizeName} onChange={e => saveSetting('prizeName', e.target.value)} className="bg-transparent flex-1 outline-none text-sm font-medium" /></div></div>
              </div>
            </div>

            {/* CARD: ATURAN */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
              <div className="flex justify-between items-center mb-6"><h2 className="text-lg font-bold flex items-center gap-2"><Shield size={20} className="text-indigo-500"/> Aturan & Keamanan</h2><button onClick={() => { setNewPinValue(''); setShowPinPrompt(true); }} className="text-[10px] bg-indigo-50 text-indigo-600 px-2 py-1 rounded font-bold border border-indigo-100">Ganti PIN</button></div>
              <div className="space-y-5">
                <div className="flex justify-between items-center pb-4 border-b"><p className="font-semibold text-sm">Bebas Pilih Manual</p><input type="checkbox" checked={settings.allowChoice} onChange={(e) => saveSetting('allowChoice', e.target.checked)} className="w-5 h-5 accent-indigo-600" /></div>
                <div className="flex justify-between items-center pb-4 border-b"><div className="flex-1 mr-4"><p className="font-semibold text-sm">Sembunyikan Akses</p></div><div className="flex items-center gap-2"><input type="number" value={settings.hideCredsTimer} onChange={e => saveSetting('hideCredsTimer', Number(e.target.value))} className="w-14 p-1 text-center border rounded text-sm" disabled={!settings.hideCreds} /> <span className="text-[10px] font-bold">MNT</span><input type="checkbox" checked={settings.hideCreds} onChange={(e) => saveSetting('hideCreds', e.target.checked)} className="w-5 h-5 accent-indigo-600 ml-2" /></div></div>
                <div className="flex justify-between items-center pb-4 border-b"><div className="flex-1 mr-4"><p className="font-semibold text-sm">Token Kedaluwarsa</p></div><div className="flex items-center gap-2"><input type="number" value={settings.tokenExpiryTimer} onChange={e => saveSetting('tokenExpiryTimer', Number(e.target.value))} className="w-14 p-1 text-center border rounded text-sm" disabled={!settings.tokenExpiry} /> <span className="text-[10px] font-bold">JAM</span><input type="checkbox" checked={settings.tokenExpiry} onChange={(e) => saveSetting('tokenExpiry', e.target.checked)} className="w-5 h-5 accent-indigo-600 ml-2" /></div></div>
                <div className="flex justify-between items-center pb-4 border-b"><div className="flex-1 mr-4"><p className="font-semibold text-sm">Jadwal Gacha Dibuka</p></div><div className="flex items-center gap-2"><input type="datetime-local" value={settings.dropTime} onChange={e => saveSetting('dropTime', e.target.value)} className="p-1 border rounded text-xs w-32" disabled={!settings.enableDropTime} /><input type="checkbox" checked={settings.enableDropTime} onChange={(e) => saveSetting('enableDropTime', e.target.checked)} className="w-5 h-5 accent-indigo-600" /></div></div>
                <div className="flex justify-between items-start pt-2"><div className="flex-1 mr-4"><p className="font-semibold text-sm mb-2">Pesan Hadiah Hiburan</p>{settings.enableConsolation && <input type="text" value={settings.consolationMsg} onChange={e => saveSetting('consolationMsg', e.target.value)} className="w-full p-2 border rounded-lg text-xs" />}</div><input type="checkbox" checked={settings.enableConsolation} onChange={(e) => saveSetting('enableConsolation', e.target.checked)} className="w-5 h-5 accent-indigo-600 mt-1" /></div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-6">
            
            {/* CARD: TOKEN */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
              <div className="flex justify-between items-center mb-5">
                <div className="font-bold flex items-center gap-2"><Key size={18} className="text-amber-500"/> Token Tiket</div>
                <div className="flex gap-1.5">
                  <button onClick={() => generateToken('TUKAR')} className="bg-orange-50 hover:bg-orange-100 text-orange-700 text-[10px] px-2 py-1.5 rounded-lg font-bold transition-all active:scale-95 border border-orange-200">Buat TUKAR</button>
                  <button onClick={() => generateToken('TAMBAH')} className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[10px] px-2 py-1.5 rounded-lg font-bold transition-all active:scale-95 border border-emerald-200">Buat TAMBAH</button>
                </div>
              </div>
              <p className="text-xs text-slate-500 mb-3 border-b pb-3">TUKAR (Ganti hadiah, yang lama hangus). TAMBAH (Dapat +1 ekstra gacha).</p>
              <div className="space-y-2 max-h-40 overflow-y-auto custom-scrollbar">
                {tokens.length===0 ? <p className="text-xs text-slate-400 text-center py-4">Belum ada token</p> : tokens.map(t => (
                  <div key={t.id} className="flex justify-between items-center bg-slate-50 p-2.5 border border-slate-100 rounded-xl">
                    <div>
                      <span className="font-bold text-sm tracking-widest block">{t.id}</span>
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase mt-0.5 inline-block ${t.type === 'TAMBAH' ? 'bg-emerald-100 text-emerald-600' : 'bg-orange-100 text-orange-600'}`}>Mode: {t.type || 'TUKAR'}</span>
                    </div>
                    <div className="flex gap-1">
                      <button onClick={() => copyToClipboard(t.id)} className="text-slate-400 hover:text-emerald-500 p-1.5" title="Salin"><Copy size={16}/></button>
                      <button onClick={() => removeToken(t.id)} className="text-slate-400 hover:text-red-500 p-1.5" title="Hapus"><Trash2 size={16}/></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* CARD: DATA HADIAH */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm flex flex-col" style={{height: 'calc(100% - 19.5rem)'}}>
              <div className="flex justify-between items-center mb-6"><h2 className="font-bold flex items-center gap-2"><User size={18} className="text-blue-500"/> Manajemen Hadiah</h2><button onClick={() => setShowResetConfirm(true)} className="text-xs text-red-500 font-bold bg-red-50 px-3 py-1.5 rounded-lg border border-red-100">Reset Semua DB</button></div>
              <div className="flex gap-3 mb-6">
                <div className="flex-1 bg-gradient-to-br from-emerald-50 to-teal-50 text-center p-3 rounded-2xl border border-emerald-100 shadow-sm"><div className="font-black text-3xl text-emerald-600">{accounts.filter(a=>!a.isClaimed).length}</div><div className="text-[10px] font-bold text-emerald-800 uppercase mt-1">Sisa</div></div>
                <div className="flex-1 bg-gradient-to-br from-slate-50 to-gray-50 text-center p-3 rounded-2xl border border-slate-200 shadow-sm"><div className="font-black text-3xl text-slate-600">{accounts.filter(a=>a.isClaimed).length}</div><div className="text-[10px] font-bold text-slate-500 uppercase mt-1">Diklaim</div></div>
              </div>
              <div className="bg-slate-50 rounded-2xl border border-slate-200 p-3 space-y-3 flex-1 overflow-y-auto custom-scrollbar">
                {accounts.length===0 ? <div className="text-sm font-medium text-center text-slate-400 py-10">Data hadiah kosong</div> : accounts.map(acc => (
                  <div key={acc.id} className={`p-4 rounded-xl border text-sm transition-all ${acc.isClaimed ? 'bg-white opacity-50 grayscale-[50%]' : 'bg-white shadow-sm border-emerald-100'}`}>
                    <div className="flex justify-between font-bold mb-1"><span className="truncate pr-2">{acc.appName}</span> {acc.isClaimed ? <span className="text-[10px] bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">Diambil</span> : <span className="text-[10px] bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">Tersedia</span>}</div>
                    <div className="text-[11px] text-slate-500 font-mono bg-slate-50 p-2 rounded-lg truncate border">{acc.content}</div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        </div>
        {renderModals()}
      </div>
    );
  }

  // ====================================================================================
  // TAMPILAN USER LOGIN ADMIN
  // ====================================================================================
  if (showAdminLogin) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 relative">
        <form onSubmit={handleAdminLogin} className="bg-white/10 backdrop-blur-xl p-8 rounded-3xl shadow-2xl w-full max-w-sm border border-white/10 z-10">
          <h2 className="text-2xl font-bold text-center mb-6 text-white">{adminPin ? "Akses Dasbor" : "Setup PIN"}</h2>
          <input type="password" name="pin" placeholder="••••••" className="w-full p-4 bg-black/20 border border-white/10 rounded-2xl mb-6 text-center text-2xl tracking-[0.5em] text-white outline-none focus:border-indigo-400 transition-colors font-mono" required autoFocus />
          <button type="submit" className="w-full bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-bold py-4 rounded-2xl hover:from-indigo-400 hover:to-violet-500 active:scale-95 transition-all">Masuk</button>
          <button type="button" onClick={() => setShowAdminLogin(false)} className="w-full text-white/50 text-sm mt-5 hover:text-white transition-colors">← Kembali</button>
        </form>
        {renderModals()}
      </div>
    );
  }

  // ====================================================================================
  // TAMPILAN USER (GACHA UI TIER-A)
  // ====================================================================================
  const recentWinners = accounts.filter(a => a.isClaimed).slice(0,3);
  const availableCount = accounts.filter(a => !a.isClaimed).length;

  return (
    <div className="min-h-screen bg-[#050511] flex flex-col items-center justify-center p-4 font-sans text-white relative overflow-hidden selection:bg-amber-500/30">
      {showConfetti && <Confetti />}
      
      <div className="absolute top-0 left-0 w-[500px] h-[500px] bg-violet-600/20 rounded-full mix-blend-screen filter blur-[120px] animate-pulse"></div>
      <div className="absolute bottom-0 right-0 w-[500px] h-[500px] bg-amber-500/10 rounded-full mix-blend-screen filter blur-[120px] animate-pulse" style={{ animationDelay: '1s' }}></div>

      <div className="w-full max-w-md z-10 flex flex-col items-center" onMouseMove={handleMouseMove} onMouseLeave={handleMouseLeave}>
        
        <div className="text-center mb-6 relative w-full">
          {recentWinners.length > 0 && (
            <div className="absolute -top-10 left-0 right-0 overflow-hidden flex justify-center">
              <div className="bg-white/5 border border-white/10 rounded-full px-4 py-1.5 flex items-center gap-2 text-[10px] text-white/70 animate-pulse backdrop-blur-sm">
                <BellRing size={12} className="text-amber-400"/>
                Terbaru didapat: <strong className="text-white">{recentWinners[0].appName}</strong> 🎉
              </div>
            </div>
          )}
          <h1 className="text-4xl md:text-5xl font-black tracking-tight mb-2 text-transparent bg-clip-text bg-gradient-to-b from-amber-200 to-orange-500 drop-shadow-[0_0_15px_rgba(245,158,11,0.2)] leading-tight">{settings.eventTitle}</h1>
          <p className="text-amber-300/80 font-bold tracking-[0.2em] uppercase text-[10px] bg-white/5 inline-block px-3 py-1 rounded-full border border-white/10">Official Drop Event</p>
        </div>

        <div className="w-full" style={tiltStyle}>
          <div className="bg-white/10 backdrop-blur-2xl p-1.5 rounded-[2.5rem] border border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.5)]">
            <div className="bg-slate-900/60 rounded-[2.2rem] p-6 md:p-8 h-full border border-white/5">
              
              {(!canGacha || showMyItems) && userClaims.length > 0 ? (
                // --- LAYAR INVENTARIS / WINNER ---
                <div className="text-center animate-in zoom-in duration-300">
                  <div className="relative inline-block mb-3">
                     <div className="absolute inset-0 bg-emerald-500 blur-xl opacity-30 animate-pulse"></div>
                     <CheckCircle size={50} className="text-emerald-400 relative z-10 drop-shadow-[0_0_15px_rgba(52,211,113,0.5)] mx-auto" />
                  </div>
                  <h2 className="text-2xl font-black mb-1">Berhasil! 🎉</h2>
                  <p className="text-white/60 mb-5 text-xs font-medium">Kamu memiliki <span className="text-amber-400 font-bold">{userClaims.length} hadiah</span> tersimpan.</p>
                  
                  <div className="space-y-4 mb-6 max-h-[250px] overflow-y-auto custom-scrollbar pr-2 text-left">
                    {userClaims.map(claim => {
                      const isHidden = settings.hideCreds && claim.claimedAt && (currentTime > (claim.claimedAt + settings.hideCredsTimer * 60000));
                      return (
                        <div key={claim.id} className="bg-black/50 p-4 rounded-2xl border border-white/10 relative overflow-hidden group">
                          <div className="absolute top-0 left-0 w-1 h-full bg-gradient-to-b from-emerald-400 to-teal-500"></div>
                          <div className="text-[10px] text-white/40 uppercase tracking-widest font-bold mb-1">Item Diterima</div>
                          <div className="text-xl font-black text-amber-400 mb-3 drop-shadow-md leading-tight">{claim.appName}</div>
                          <div className="text-[10px] text-white/40 uppercase tracking-widest font-bold mb-2 flex justify-between">Kredensial Akses 
                            {settings.hideCreds && !isHidden && <span className="text-red-400 flex items-center gap-1"><Timer size={10}/> Hilang dlm {settings.hideCredsTimer}m</span>}
                          </div>
                          <div className="bg-white/5 p-3 rounded-xl font-mono text-sm break-all border border-white/5 transition-all shadow-inner">
                            {isHidden ? (
                               <div className="text-white/30 flex items-center gap-2 text-xs italic justify-center py-2"><EyeOff size={16}/> Akses disembunyikan.</div>
                            ) : (
                              <div className="flex justify-between items-center text-white">
                                <span className="font-medium">{claim.content}</span>
                                <button onClick={() => copyToClipboard(claim.content)} className="bg-white/10 p-2 rounded-lg hover:bg-emerald-500/20 hover:text-emerald-400 active:scale-95 transition-all"><Copy size={16}/></button>
                              </div>
                            )}
                          </div>
                          {claim.message && <div className="mt-3 p-3 bg-indigo-900/30 border border-indigo-400/20 rounded-xl text-xs text-indigo-200 flex gap-3 shadow-inner"><Sparkles size={16} className="text-indigo-400 mt-0.5 flex-shrink-0" /><p className="leading-relaxed">{claim.message}</p></div>}
                        </div>
                      );
                    })}
                  </div>

                  {canGacha && (
                    <button onClick={() => setShowMyItems(false)} className="w-full bg-amber-500 hover:bg-amber-400 text-black font-black py-4 rounded-xl mb-4 shadow-lg transition-all active:scale-95">
                      🎁 LANJUT GACHA LAGI! ({totalAllowedRolls - userClaims.length} Tiket Tersisa)
                    </button>
                  )}

                  <form onSubmit={handleUseToken} className="mt-4 flex flex-col gap-2 border-t border-white/10 pt-5">
                    <label className="text-[10px] text-white/50 font-bold uppercase tracking-widest text-left pl-1">Punya Tiket Re-Roll / Extra?</label>
                    <div className="flex gap-2">
                      <input type="text" placeholder="MASUKKAN KODE TOKEN" value={inputToken} onChange={e => setInputToken(e.target.value)} className="flex-1 bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-xs text-white outline-none focus:border-amber-400/50 font-mono uppercase tracking-widest" required />
                      <button type="submit" className="bg-white/10 hover:bg-white/20 border border-white/10 px-6 py-3 rounded-xl text-xs font-bold active:scale-95 transition-all">Gunakan</button>
                    </div>
                  </form>
                </div>

              ) : (
                // --- LAYAR GACHA ---
                <div className="text-center py-2 min-h-[250px] flex flex-col justify-center">
                  
                  {userClaims.length > 0 && !isSpinning && (
                    <button onClick={() => setShowMyItems(true)} className="w-full mb-6 bg-indigo-900/40 border border-indigo-500/30 hover:bg-indigo-800/40 p-4 rounded-2xl flex justify-between items-center transition-all active:scale-95 group">
                      <div className="flex items-center gap-3">
                        <div className="bg-indigo-500/20 p-2 rounded-lg"><Gift size={18} className="text-indigo-400"/></div>
                        <div className="text-left"><p className="text-[10px] text-indigo-300/70 font-bold uppercase tracking-widest">Inventaris</p><p className="text-sm font-bold text-white">Lihat {userClaims.length} Hadiahmu</p></div>
                      </div>
                      <ArrowRight size={18} className="text-indigo-400 group-hover:translate-x-1 transition-all"/>
                    </button>
                  )}

                  {timeRemainingStr ? (
                    <div className="py-8">
                       <Lock size={48} className="mx-auto text-white/20 mb-5" />
                       <h3 className="text-sm font-bold text-white/50 uppercase tracking-widest mb-2">Drop Dibuka Dalam</h3>
                       <div className="text-5xl font-black text-amber-400 font-mono drop-shadow-[0_0_15px_rgba(251,191,36,0.3)]">{timeRemainingStr}</div>
                    </div>
                  ) : availableCount === 0 ? (
                    <div className="py-6 animate-in fade-in">
                       <Gift size={48} className="mx-auto text-white/10 mb-4 grayscale" />
                       <h3 className="text-2xl font-black text-white mb-2">Hadiah Ludes!</h3>
                       <p className="text-white/50 text-sm mb-6 font-medium">Wah, kamu keduluan sama yang lain.</p>
                       {settings.enableConsolation && (
                         <div className="bg-gradient-to-r from-pink-500/10 to-purple-500/10 border border-pink-500/20 p-5 rounded-2xl">
                           <p className="text-xs font-bold text-pink-400 uppercase tracking-widest mb-2">🎁 HADIAH HIBURAN</p>
                           <p className="text-sm text-white font-medium leading-relaxed">{settings.consolationMsg}</p>
                         </div>
                       )}
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-between items-center bg-black/40 px-5 py-4 rounded-2xl mb-8 border border-white/5 shadow-inner">
                        <div className="text-[11px] font-bold text-white/50 uppercase tracking-widest">SISA {settings.prizeName}</div>
                        <div className="font-black text-2xl text-emerald-400 font-mono transition-all duration-500">{availableCount}</div>
                      </div>

                      {settings.allowChoice ? (
                        <div className="grid grid-cols-1 gap-3 max-h-[220px] overflow-y-auto custom-scrollbar pr-2">
                          {accounts.filter(a=>!a.isClaimed).map(acc => (
                            <button key={acc.id} onClick={() => { playSFX('tick'); setTimeout(()=>claimSpecific(acc), 300); }} className="bg-white/5 hover:bg-amber-500/20 border border-white/5 hover:border-amber-500/30 text-white p-5 rounded-2xl text-left font-bold text-sm flex justify-between items-center group transition-all shadow-md active:scale-95">
                              <span className="truncate pr-4 leading-relaxed">{acc.appName}</span> 
                              <span className="text-[10px] uppercase tracking-widest font-black bg-white/10 group-hover:bg-amber-500 group-hover:text-black px-3 py-1.5 rounded-lg transition-all">Ambil</span>
                            </button>
                          ))}
                        </div>
                      ) : isSpinning ? (
                        <div className="w-full h-24 bg-black/60 rounded-2xl border border-amber-400/40 flex items-center justify-center mb-6 relative overflow-hidden shadow-[0_0_30px_rgba(251,191,36,0.2)]">
                           <div className="absolute inset-0 bg-amber-400/5 animate-pulse"></div>
                           <h3 className="text-2xl font-black text-white tracking-widest truncate px-6 z-10 w-full text-center drop-shadow-[0_0_8px_rgba(255,255,255,0.8)]">{spinText}</h3>
                        </div>
                      ) : (
                        <button onClick={handleGacha} className="w-full bg-gradient-to-b from-amber-400 to-orange-600 rounded-[1.2rem] p-[2px] active:scale-95 transition-all shadow-[0_0_30px_rgba(245,158,11,0.3)] mb-6 group">
                          <div className="bg-gradient-to-b from-amber-500 to-orange-600 rounded-2xl py-5 px-8 flex items-center justify-center gap-3 group-hover:from-amber-400 group-hover:to-orange-500 transition-colors">
                             <span className="font-black text-2xl tracking-widest drop-shadow-md">PUTAR GACHA</span><RefreshCw size={24} className="drop-shadow-md group-hover:rotate-180 transition-transform duration-700"/>
                          </div>
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <a href={`https://wa.me/6283833283731?text=${encodeURIComponent("Halo Admin Arsyad, saya tertarik beli akun aplikasi premium nih.")}`} target="_blank" rel="noopener noreferrer" className="mt-8 w-full group relative animate-in slide-in-from-bottom-8 duration-700">
          <div className="absolute inset-0 bg-gradient-to-r from-pink-500 via-purple-500 to-indigo-500 rounded-3xl blur-md opacity-40 group-hover:opacity-100 transition duration-500 animate-pulse" style={{ animationDuration: '3s' }}></div>
          <div className="relative bg-slate-900/80 backdrop-blur-xl border border-white/10 p-4 md:p-5 rounded-3xl flex items-center gap-4 hover:bg-slate-900/90 transition-all active:scale-95 shadow-xl overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full blur-2xl -translate-y-1/2 translate-x-1/4 pointer-events-none"></div>
            <div className="bg-gradient-to-br from-pink-500 to-purple-600 w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 shadow-lg group-hover:scale-110 transition-transform duration-300 z-10"><ShoppingCart className="text-white w-6 h-6" /></div>
            <div className="flex-1 z-10"><h3 className="text-white font-bold text-sm md:text-base mb-0.5 group-hover:text-pink-300 transition-colors">Beli Akun Premium</h3><p className="text-white/60 text-[10px] md:text-xs leading-tight">Anti ribet, langsung aktif. Chat WA Admin sekarang.</p></div>
            <div className="bg-white/5 p-2 md:p-3 rounded-xl border border-white/10 group-hover:bg-green-500 group-hover:border-green-400 transition-colors duration-300 z-10"><MessageCircle className="text-white w-5 h-5" /></div>
          </div>
        </a>
      </div>

      <div className="absolute bottom-5 text-[9px] text-white/20 font-mono tracking-widest">TIER-A CLOUD ENGINE</div>
      <button onClick={() => setShowAdminLogin(true)} className="absolute bottom-4 right-4 w-10 h-10 flex items-center justify-center rounded-full bg-white/5 border border-white/10 text-white/20 hover:text-white/80 hover:bg-white/10 transition-all z-20 shadow-lg"><Lock size={14} /></button>
      {renderModals()}
      <style>{`.custom-scrollbar::-webkit-scrollbar{width:4px} .custom-scrollbar::-webkit-scrollbar-thumb{background:rgba(255,255,255,0.2);border-radius:4px} .custom-scrollbar::-webkit-scrollbar-track{background:transparent}`}</style>
    </div>
  );
}