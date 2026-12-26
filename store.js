/* State tunggal (reducer), data contoh, dan penyimpanan lokal per-browser. */
(function (root) {
  const E = root.Engine || require('./engine.js');
  const KEY = 'pfi.v1';
  const uid = () => Math.random().toString(36).slice(2, 9);
  const ex = (planned, floor) => ({ planned, floor });
  const later = (n, today) => E.ymd(new Date(today.getFullYear(), today.getMonth() + n, 1)).slice(0, 7);

  const PERSONAS = {
    rina: { label: 'Rina, karyawan tetap', blurb: 'Gaji Rp5.000.000, satu cicilan, punya dua tujuan', make: t => ({ name: 'Rina', type: 'Pekerja tetap', incomes: [{ id: 'i1', name: 'Gaji bulanan', amount: 5000000, freq: 'bulanan' }], stability: 'stabil', dependents: 0,
      expenses: { tinggal: ex(1100000, 1100000), pokok: ex(1300000, 900000), tagihan: ex(350000, 300000), tanggungan: ex(300000, 300000), transport: ex(450000, 300000), hiburan: ex(500000, 0) },
      debts: [{ id: 'd1', name: 'Cicilan motor', balance: 6300000, rate: 18, minPayment: 450000, dueDay: 7 }], emergencyFund: 3000000, savings: 1500000, savingPlan: 300000, investPlan: 200000,
      goals: [{ id: 'g1', name: 'Laptop baru', target: 9000000, saved: 2500000, deadline: later(13, t) }, { id: 'g2', name: 'Mudik Lebaran', target: 3000000, saved: 1200000, deadline: later(3, t) }], prefs: { style: 'terstruktur', priority: 'seimbang', efMonths: 0 } }) },
    dimas: { label: 'Dimas, mahasiswa', blurb: 'Kiriman dan kerja paruh waktu, tanpa utang', make: t => ({ name: 'Dimas', type: 'Mahasiswa', incomes: [{ id: 'i1', name: 'Kiriman orang tua', amount: 1800000, freq: 'bulanan' }, { id: 'i2', name: 'Les privat', amount: 150000, freq: 'mingguan' }], stability: 'cukup', dependents: 0,
      expenses: { tinggal: ex(700000, 700000), pokok: ex(900000, 650000), tagihan: ex(120000, 100000), tanggungan: ex(0, 0), transport: ex(200000, 120000), hiburan: ex(300000, 0) },
      debts: [], emergencyFund: 500000, savings: 200000, savingPlan: 150000, investPlan: 0, goals: [{ id: 'g1', name: 'Biaya wisuda', target: 2500000, saved: 400000, deadline: later(9, t) }], prefs: { style: 'santai', priority: 'darurat', efMonths: 0 } }) },
    sari: { label: 'Sari, freelancer', blurb: 'Pendapatan naik-turun, menopang satu orang', make: t => ({ name: 'Sari', type: 'Freelancer', incomes: [{ id: 'i1', name: 'Proyek desain (rata-rata)', amount: 8500000, freq: 'bulanan' }], stability: 'tidak', dependents: 1,
      expenses: { tinggal: ex(2000000, 2000000), pokok: ex(2000000, 1500000), tagihan: ex(700000, 600000), tanggungan: ex(1200000, 1000000), transport: ex(500000, 300000), hiburan: ex(900000, 0) },
      debts: [{ id: 'd1', name: 'Kartu kredit', balance: 4200000, rate: 21, minPayment: 420000, dueDay: 15 }], emergencyFund: 12000000, savings: 5000000, savingPlan: 500000, investPlan: 700000, goals: [{ id: 'g1', name: 'Kamera', target: 15000000, saved: 4000000, deadline: later(14, t) }], prefs: { style: 'santai', priority: 'darurat', efMonths: 0 } }) },
    budi: { label: 'Keluarga Budi', blurb: 'Dua anak, KPR, tiga utang', make: t => ({ name: 'Budi', type: 'Keluarga', incomes: [{ id: 'i1', name: 'Gaji Budi', amount: 9000000, freq: 'bulanan' }, { id: 'i2', name: 'Usaha katering', amount: 800000, freq: 'mingguan' }], stability: 'cukup', dependents: 3,
      expenses: { tinggal: ex(500000, 500000), pokok: ex(3800000, 3000000), tagihan: ex(1100000, 900000), tanggungan: ex(1800000, 1500000), transport: ex(1000000, 700000), hiburan: ex(800000, 0) },
      debts: [{ id: 'd1', name: 'KPR', balance: 180000000, rate: 9.5, minPayment: 2200000, dueDay: 2 }, { id: 'd2', name: 'Paylater', balance: 1800000, rate: 36, minPayment: 350000, dueDay: 25 }, { id: 'd3', name: 'Pinjaman koperasi', balance: 8000000, rate: 12, minPayment: 750000, dueDay: 10 }], emergencyFund: 9000000, savings: 4000000, savingPlan: 300000, investPlan: 300000, goals: [{ id: 'g1', name: 'Uang pangkal sekolah', target: 12000000, saved: 3000000, deadline: later(7, t) }], prefs: { style: 'amplop', priority: 'utang', efMonths: 0 } }) }
  };

  /* Riwayat 6 bulan yang konsisten dengan profil; bulan berjalan hanya sampai hari ini. */
  function seedTx(p, today) {
    const tx = [], I = E.monthlyIncome(p), { planned } = E.essentials(p);
    const planFun = E.allocate(p, { today }).alloc.hiburan;
    const wob = [0.96, 1.03, 0.98, 1.05, 0.97, 1];
    for (let back = 5; back >= 0; back--) {
      const y = today.getFullYear(), m = today.getMonth() - back, w = wob[5 - back];
      const fun = back ? Math.min(p.expenses.hiburan.planned, planFun * w) : planFun * 0.8, ketat = back ? w : 0.88;
      const add = (day, type, category, amount, note) => {
        const d = new Date(y, m, day);
        if (d <= today && amount > 0) tx.push({ id: uid(), date: E.ymd(d), type, category, amount: Math.round(amount), note });
      };
      add(1, 'masuk', 'pendapatan', p.stability === 'tidak' ? Math.round(I * [0.7, 1.25, 0.85, 1.15, 0.9, 1][5 - back]) : I, p.incomes[0].name);
      add(2, 'keluar', 'tinggal', planned.tinggal, 'Sewa / rumah');
      add(5, 'keluar', 'tanggungan', planned.tanggungan, 'Kiriman keluarga');
      add(10, 'keluar', 'tagihan', planned.tagihan * w, 'Listrik, air, internet');
      p.debts.forEach(d => add(d.dueDay, 'keluar', 'utang', d.minPayment, d.name));
      [3, 9, 16, 23].forEach((day, i) => add(day, 'keluar', 'pokok', planned.pokok * ketat / 4, ['Belanja mingguan', 'Pasar', 'Belanja mingguan', 'Isi dapur'][i]));
      [4, 18].forEach(day => add(day, 'keluar', 'transport', planned.transport * ketat / 2, 'Bensin / ojek'));
      [12, 21].forEach(day => add(day, 'keluar', 'hiburan', fun / 2, day === 12 ? 'Makan di luar' : 'Nonton dan kopi'));
      add(2, 'keluar', 'tabungan', p.savingPlan * 0.6, 'Transfer tabungan');
    }
    return tx;
  }
  function fromProfile(profile, demo, today) {
    today = today || new Date();
    const tx = demo ? seedTx(profile, today) : [];
    const net = tx.reduce((s, t) => s + (t.type === 'masuk' ? t.amount : -t.amount), 0);
    return { v: 1, onboarded: true, demo: !!demo, profile, tx, opening: demo ? Math.max(750000, 1500000 - net) : profile.cash || 0, budget: null, methodValues: {}, chat: [], previousIncomes: null };
  }
  const empty = () => ({ v: 1, onboarded: false, demo: false, profile: null, tx: [], opening: 0, budget: null, methodValues: {}, chat: [], previousIncomes: null });

  function applyLink(profile, link, sign) {
    if (!link) return profile;
    const p = JSON.parse(JSON.stringify(profile));
    if (link.kind === 'darurat') p.emergencyFund = Math.max(0, p.emergencyFund + sign * link.delta);
    if (link.kind === 'tujuan') { const g = p.goals.find(x => x.id === link.ref); if (g) g.saved = Math.max(0, g.saved + sign * link.delta); }
    if (link.kind === 'utang') { const d = p.debts.find(x => x.id === link.ref); if (d) d.balance = Math.max(0, d.balance - sign * link.delta); }
    return p;
  }

  function reducer(s, a) {
    switch (a.type) {
      case 'load': return a.state;
      case 'profile': return { ...s, profile: { ...s.profile, ...a.patch }, budget: null };
      case 'addTx': return { ...s, tx: [...s.tx, { ...a.tx, id: a.tx.id || uid() }], profile: applyLink(s.profile, a.tx.link, 1) };
      case 'editTx': return { ...s, tx: s.tx.map(t => (t.id === a.tx.id ? a.tx : t)) };
      case 'delTx': { const t = s.tx.find(x => x.id === a.id); return t ? { ...s, tx: s.tx.filter(x => x.id !== a.id), profile: applyLink(s.profile, t.link, -1) } : s; }
      case 'budget': return { ...s, budget: a.budget };
      case 'methodValue': return { ...s, methodValues: { ...s.methodValues, [a.id]: { ...s.methodValues[a.id], [a.key]: a.value } } };
      case 'applyIncome': return { ...s, previousIncomes: { incomes: s.profile.incomes, expenses: s.profile.expenses }, budget: null, profile: { ...s.profile, expenses: a.expenses || s.profile.expenses, incomes: [{ id: 'i1', name: 'Pendapatan bulanan (diperbarui)', amount: E.int(a.income), freq: 'bulanan' }] } };
      case 'undoIncome': return s.previousIncomes ? { ...s, budget: null, previousIncomes: null, profile: { ...s.profile, ...s.previousIncomes } } : s;
      case 'chat': return { ...s, chat: a.chat.slice(-20) };
      case 'reset': return empty();
      default: return s;
    }
  }

  const validState = s => !!s && s.v === 1 && Array.isArray(s.tx) && (!s.onboarded || (s.profile && Array.isArray(s.profile.incomes) && Array.isArray(s.profile.debts) && Array.isArray(s.profile.goals) && s.profile.expenses && s.profile.prefs))
    && s.tx.every(t => t && typeof t.date === 'string' && Number.isFinite(t.amount) && t.amount > 0 && (t.type === 'masuk' || t.type === 'keluar'));
  function load() { try { const s = JSON.parse(localStorage.getItem(KEY)); return validState(s) ? s : empty(); } catch (e) { return empty(); } }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch (e) { return false; } }

  const Store = { PERSONAS, seedTx, fromProfile, empty, reducer, load, save, validState, uid };
  if (typeof module !== 'undefined') module.exports = Store;
  root.Store = Store;
})(typeof window !== 'undefined' ? window : globalThis);
