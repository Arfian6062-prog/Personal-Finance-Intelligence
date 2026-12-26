/* Financial Engine — deterministik, tanpa UI, tanpa AI. Semua nominal = Rupiah bulat. */
(function (root) {
  'use strict';
  const CATS = [
    { id: 'tinggal', label: 'Tempat tinggal', group: 'wajib' },
    { id: 'pokok', label: 'Kebutuhan pokok', group: 'wajib' },
    { id: 'utang', label: 'Cicilan utang', group: 'wajib' },
    { id: 'tagihan', label: 'Tagihan', group: 'wajib' },
    { id: 'tanggungan', label: 'Tanggungan', group: 'wajib' },
    { id: 'transport', label: 'Transportasi', group: 'wajib' },
    { id: 'darurat', label: 'Dana darurat', group: 'masa depan' },
    { id: 'tujuan', label: 'Tujuan finansial', group: 'masa depan' },
    { id: 'tabungan', label: 'Tabungan', group: 'masa depan' },
    { id: 'investasi', label: 'Investasi', group: 'masa depan' },
    { id: 'hiburan', label: 'Hiburan & lainnya', group: 'fleksibel' }
  ];
  const LIVING = ['tinggal', 'pokok', 'tagihan', 'tanggungan', 'transport'];
  const FREQ = { bulanan: 1, mingguan: 52 / 12, 'dua-mingguan': 26 / 12, harian: 30, tahunan: 1 / 12 };
  const int = v => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(n, 1e13) : 0; };
  const sum = a => a.reduce((s, x) => s + x, 0);
  const rupiah = n => (n < 0 ? '−' : '') + 'Rp' + Math.abs(Math.round(n || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const pct = (a, b) => (b > 0 ? (a / b) * 100 : 0);
  const dec = n => Number(n || 0).toFixed(1).replace('.', ',');

  /* Bagi total sesuai bobot tanpa kehilangan 1 rupiah pun (largest remainder). */
  function splitExact(total, weights) {
    total = int(total);
    const w = weights.map(x => Math.max(0, x || 0)), W = sum(w);
    if (!W) return w.map(() => 0);
    const raw = w.map(x => (total * x) / W), out = raw.map(Math.floor);
    let rest = total - sum(out);
    raw.map((r, i) => [r - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1])
      .forEach(([, i]) => { if (rest > 0 && w[i] > 0) { out[i]++; rest--; } });
    return out;
  }

  const monthlyIncome = p => Math.round(sum((p.incomes || []).map(i => int(i.amount) * (FREQ[i.freq] || 1))));
  const minDebt = p => sum((p.debts || []).filter(d => d.balance > 0)
    .map(d => Math.min(int(d.minPayment), int(d.balance) + monthInterest(d.balance, d.rate))));
  const monthInterest = (bal, rate) => Math.round(int(bal) * (Math.max(0, Number(rate) || 0) / 100) / 12);

  function monthsUntil(ym, today) {
    if (!ym) return 0;
    const [y, m] = ym.split('-').map(Number), t = today || new Date();
    return (y - t.getFullYear()) * 12 + (m - 1 - t.getMonth());
  }
  function goalPlan(g, today) {
    const remaining = Math.max(0, int(g.target) - int(g.saved));
    const months = monthsUntil(g.deadline, today);
    const overdue = remaining > 0 && months <= 0;
    return { remaining, months: Math.max(0, months), overdue,
      required: remaining === 0 ? 0 : Math.ceil(remaining / Math.max(1, months)),
      progress: Math.min(100, pct(int(g.saved), int(g.target))) };
  }

  function essentials(p) {
    const e = p.expenses || {};
    const floor = {}, planned = {};
    LIVING.forEach(k => {
      planned[k] = int(e[k] && e[k].planned);
      floor[k] = Math.min(planned[k], int(e[k] && e[k].floor));
    });
    return { floor, planned };
  }

  function efTarget(p) {
    const { floor } = essentials(p);
    const base = sum(Object.values(floor)) + minDebt(p);
    let months = Number(p.prefs && p.prefs.efMonths) || 0;
    const auto = !months;
    if (auto) {
      months = p.stability === 'tidak' ? 9 : p.stability === 'cukup' ? 6 : 3;
      if (int(p.dependents) > 0) months += 3;
      months = Math.min(12, months);
    }
    return { months, auto, base, amount: base * months };
  }
  function emergency(p, contribution) {
    const t = efTarget(p), have = int(p.emergencyFund), gap = Math.max(0, t.amount - have);
    return { ...t, have, gap, progress: t.amount ? Math.min(100, pct(have, t.amount)) : 100,
      coverage: t.base ? have / t.base : 0,
      eta: gap === 0 ? 0 : contribution > 0 ? Math.ceil(gap / contribution) : null };
  }

  /* Alokasi bertingkat: 1) batas minimum wajib  2) bantalan kecil  3) pulihkan wajib
     4) masa depan & fleksibel  5) sisa diarahkan sesuai prioritas. */
  function allocate(p, opts) {
    opts = opts || {};
    const income = opts.income != null ? int(opts.income) : monthlyIncome(p);
    const today = opts.today || new Date();
    const { floor, planned } = essentials(p);
    const debtMin = minDebt(p);
    const a = {}; CATS.forEach(c => (a[c.id] = 0));
    const shortfall = {};
    let left = income;
    const give = (k, want) => { const g = Math.min(left, Math.max(0, int(want))); a[k] += g; left -= g; return g; };

    const floorAll = { ...floor, utang: debtMin };
    ['pokok', 'tinggal', 'utang', 'tagihan', 'tanggungan', 'transport'].forEach(k => {
      const got = give(k, floorAll[k]);
      if (got < floorAll[k]) shortfall[k] = floorAll[k] - got;
    });
    const mandatory = sum(Object.values(floorAll));
    const deficit = Math.max(0, mandatory - income);

    const ef = efTarget(p), efGap = Math.max(0, ef.amount - int(p.emergencyFund));
    const oneMonth = Math.max(0, ef.base - int(p.emergencyFund));
    if (oneMonth > 0) give('darurat', Math.min(oneMonth, Math.floor(left * 0.1)));

    const restKeys = LIVING.filter(k => planned[k] > floor[k]);
    const restWant = sum(restKeys.map(k => planned[k] - floor[k]));
    const restGive = Math.min(restWant, left);
    splitExact(restGive, restKeys.map(k => planned[k] - floor[k])).forEach((v, i) => give(restKeys[i], v));

    const prio = (p.prefs && p.prefs.priority) || 'seimbang';
    const goals = (p.goals || []).map(g => ({ g, plan: goalPlan(g, today) })).filter(x => x.plan.remaining > 0);
    const goalWant = sum(goals.map(x => Math.min(x.plan.required, x.plan.remaining)));
    const efWant = Math.max(0, Math.min(efGap - a.darurat, Math.ceil(efGap / 12)));
    const highDebt = (p.debts || []).some(d => d.balance > 0 && d.rate >= 12);
    const investReady = int(p.emergencyFund) >= ef.base * 3 && !highDebt && !deficit;
    const debtLeft = Math.max(0, sum((p.debts || []).map(d => int(d.balance))) - a.utang);
    const want = {
      darurat: efWant,
      tujuan: goalWant,
      tabungan: int(p.savingPlan),
      investasi: investReady ? int(p.investPlan) : 0,
      hiburan: int(p.expenses && p.expenses.hiburan && p.expenses.hiburan.planned),
      utang: prio === 'utang' ? Math.min(debtLeft, Math.round(income * 0.1)) : 0
    };
    const weight = { darurat: 3, tujuan: 2, tabungan: 1.5, investasi: 1, hiburan: 2, utang: 1 };
    if (prio === 'darurat') weight.darurat = 6;
    if (prio === 'tujuan') weight.tujuan = 6;
    if (prio === 'utang') weight.utang = 6;
    let pool = Math.min(left, sum(Object.values(want)));
    const open = Object.keys(want).filter(k => want[k] > 0), got = {};
    open.forEach(k => (got[k] = 0));
    let active = open.slice();
    while (pool > 0 && active.length) {
      const parts = splitExact(pool, active.map(k => weight[k]));
      pool = 0;
      active.forEach((k, i) => {
        const v = Math.min(parts[i], want[k] - got[k]);
        got[k] += v; pool += parts[i] - v;
      });
      active = active.filter(k => got[k] < want[k]);
    }
    open.forEach(k => give(k, got[k]));

    let unallocated = 0, surplusTo = null;
    if (left > 0) {
      if (prio === 'utang' && debtLeft - (got.utang || 0) > 0) { give('utang', debtLeft - (got.utang || 0)); surplusTo = 'utang'; }
      if (left > 0 && efGap - a.darurat > 0) { give('darurat', efGap - a.darurat); surplusTo = surplusTo || 'darurat'; }
      if (left > 0) { surplusTo = surplusTo || 'tabungan'; give('tabungan', left); }
      unallocated = left;
    }
    /* Pos fleksibel dibulatkan ke bawah per Rp1.000; pecahannya masuk tabungan sehingga total tetap pas. */
    ['darurat', 'tujuan', 'investasi', 'hiburan'].forEach(k => { const r = a[k] % 1000; a[k] -= r; a.tabungan += r; });
    const goalShare = splitExact(a.tujuan, goals.map(x => Math.min(x.plan.required, x.plan.remaining)));
    return { income, alloc: a, floor: floorAll, planned: { ...planned, utang: debtMin, ...{ hiburan: want.hiburan, darurat: efWant, tujuan: goalWant, tabungan: want.tabungan, investasi: int(p.investPlan) } },
      shortfall, deficit, mandatory, unallocated, surplusTo, investReady, highDebt,
      total: sum(Object.values(a)) + unallocated,
      goals: goals.map((x, i) => ({ id: x.g.id, name: x.g.name, required: x.plan.required, allocated: goalShare[i] })) };
  }

  /* Bandingkan kondisi sebelum & sesudah perubahan, lengkap dengan alasan. */
  function reallocate(p, change, today) {
    change = change || {};
    const before = allocate(p, { today });
    const q = JSON.parse(JSON.stringify(p));
    const newIncome = change.income != null ? int(change.income) : before.income;
    if (change.extraObligation > 0) {
      q.expenses.tagihan = q.expenses.tagihan || { planned: 0, floor: 0 };
      q.expenses.tagihan.planned = int(q.expenses.tagihan.planned) + int(change.extraObligation);
      q.expenses.tagihan.floor = int(q.expenses.tagihan.floor) + int(change.extraObligation);
    }
    if (change.costUp) {
      ['pokok', 'tinggal', 'transport', 'tagihan', 'tanggungan'].forEach(k => {
        const e = q.expenses[k]; if (!e) return;
        e.planned = Math.round(e.planned * (1 + change.costUp / 100)); e.floor = Math.round(e.floor * (1 + change.costUp / 100));
      });
    }
    const after = allocate(q, { income: newIncome, today });
    const rows = CATS.map(c => {
      const b = before.alloc[c.id], n = after.alloc[c.id], d = n - b;
      let reason;
      if (after.shortfall[c.id]) reason = `Kurang ${rupiah(after.shortfall[c.id])} dari batas minimum. Pendapatan tidak mencukupi.`;
      else if (d === 0) reason = c.group === 'wajib' && b > 0 ? 'Dilindungi: kewajiban tidak diubah.' : 'Tidak berubah.';
      else if (d < 0 && c.group === 'wajib') reason = n <= after.floor[c.id] ? 'Diturunkan sampai batas minimum yang Anda tetapkan.' : 'Dipangkas sebagian; masih di atas batas minimum.';
      else if (d < 0 && c.id === 'hiburan') reason = 'Pengeluaran fleksibel dipangkas lebih dulu agar kewajiban aman.';
      else if (d < 0 && c.id === 'investasi') reason = after.investReady ? 'Ditunda sampai arus kas pulih.' : 'Dijeda: dana darurat, utang berbunga tinggi, atau defisit harus dibereskan dulu.';
      else if (d < 0 && c.id === 'darurat') reason = n ? 'Kontribusi diperkecil, tetapi tetap berjalan.' : 'Dijeda sementara sampai kewajiban tertutup.';
      else if (d < 0) reason = 'Target disesuaikan dengan kapasitas baru.';
      else if (c.id === 'utang') reason = 'Dana lebih dipakai mempercepat pelunasan utang.';
      else if (c.group === 'wajib') reason = 'Naik karena biaya atau kewajiban bertambah, atau kembali ke kebiasaan normal.';
      else reason = 'Kapasitas bertambah, porsi dinaikkan.';
      return { id: c.id, label: c.label, group: c.group, before: b, after: n, delta: d, floor: after.floor[c.id] || 0, reason };
    });
    return { before, after, rows, profile: q,
      affected: rows.filter(r => r.delta !== 0 || after.shortfall[r.id]),
      runway: after.deficit ? (int(p.emergencyFund) + int(p.savings)) / after.deficit : null };
  }

  function healthScore(p, al) {
    al = al || allocate(p);
    const I = al.income, { planned } = essentials(p), debt = minDebt(p);
    const fun = int(p.expenses && p.expenses.hiburan && p.expenses.hiburan.planned);
    const spend = sum(Object.values(planned)) + debt + fun;
    const clamp = v => Math.max(0, Math.min(100, Math.round(v)));
    const lin = (v, zero, full) => clamp(((v - zero) / (full - zero)) * 100);
    const surplus = I ? ((I - spend) / I) * 100 : -100;
    const essRatio = I ? ((sum(Object.values(planned)) + debt) / I) * 100 : 200;
    const dti = I ? (debt / I) * 100 : debt ? 100 : 0;
    const ef = emergency(p, al.alloc.darurat);
    const saveRate = I ? ((al.alloc.darurat + al.alloc.tabungan + al.alloc.investasi + al.alloc.tujuan) / I) * 100 : 0;
    const items = [
      { id: 'arus', label: 'Arus kas', weight: 25, score: lin(surplus, -10, 20), value: dec(surplus) + '% sisa', rule: '0 poin pada −10%, penuh pada sisa ≥ 20% dari pendapatan', tip: 'Turunkan pengeluaran fleksibel atau tambah pemasukan sampai ada sisa minimal 10%.' },
      { id: 'rasio', label: 'Rasio pengeluaran wajib', weight: 15, score: lin(essRatio, 90, 50), value: dec(essRatio) + '%', rule: 'Penuh bila ≤ 50%, 0 poin bila ≥ 90%', tip: 'Tinjau biaya tempat tinggal dan tagihan; dua pos ini paling berpengaruh.' },
      { id: 'utang', label: 'Beban utang', weight: 20, score: lin(dti, 45, 0), value: dec(dti) + '% pendapatan', rule: 'Penuh bila tanpa cicilan, 0 poin bila cicilan ≥ 45%', tip: 'Jaga total cicilan di bawah 30% dan hindari utang baru.' },
      { id: 'darurat', label: 'Dana darurat', weight: 20, score: clamp(ef.progress), value: dec(ef.coverage) + ' dari ' + ef.months + ' bulan', rule: 'Persentase dana terkumpul terhadap target', tip: 'Sisihkan kontribusi rutin di awal bulan sampai minimal 3 bulan kebutuhan.' },
      { id: 'tabung', label: 'Kemampuan menabung', weight: 10, score: lin(saveRate, 0, 20), value: dec(saveRate) + '%', rule: 'Penuh bila ≥ 20% pendapatan masuk pos masa depan', tip: 'Otomatiskan transfer tabungan saat gajian.' },
      { id: 'stabil', label: 'Stabilitas pendapatan', weight: 10, score: p.stability === 'stabil' ? 100 : p.stability === 'cukup' ? 65 : 35, value: p.stability === 'stabil' ? 'Stabil' : p.stability === 'cukup' ? 'Cukup stabil' : 'Tidak tetap', rule: 'Stabil 100, cukup 65, tidak tetap 35', tip: 'Bangun penyangga pendapatan (income smoothing) dan sumber kedua.' }
    ];
    let score = Math.round(sum(items.map(i => i.score * i.weight)) / 100);
    if (al.deficit) score = Math.min(score, 39);
    if (!I) score = 0;
    return { score, items, capped: !!al.deficit, band: score >= 80 ? 'Sehat' : score >= 60 ? 'Cukup baik' : score >= 40 ? 'Perlu perhatian' : 'Kritis' };
  }

  /* Pelunasan utang bulanan. strategy: snowball | avalanche | hybrid | minimum */
  function payoff(debts, extra, strategy) {
    let ds = (debts || []).filter(d => int(d.balance) > 0).map(d => ({ ...d, balance: int(d.balance), rate: Math.max(0, Number(d.rate) || 0), minPayment: int(d.minPayment) }));
    const budget = sum(ds.map(d => d.minPayment)) + int(extra);
    const order = list => {
      const l = list.slice();
      if (strategy === 'avalanche') return l.sort((a, b) => b.rate - a.rate || a.balance - b.balance);
      if (strategy === 'snowball') return l.sort((a, b) => a.balance - b.balance || b.rate - a.rate);
      return l.sort((a, b) => ((b.balance <= budget) - (a.balance <= budget)) || (a.balance <= budget && b.balance <= budget ? a.balance - b.balance : b.rate - a.rate));
    };
    const first = order(ds).map(d => d.name);
    let months = 0, interest = 0, paid = 0; const done = [], timeline = [sum(ds.map(d => d.balance))];
    while (ds.some(d => d.balance > 0) && months < 600) {
      months++;
      let avail = strategy === 'minimum' ? Infinity : budget;
      ds.forEach(d => { if (d.balance > 0) { const i = monthInterest(d.balance, d.rate); d.balance += i; interest += i; } });
      ds.forEach(d => { const x = Math.min(d.minPayment, d.balance, avail); d.balance -= x; avail -= x; paid += x; });
      if (strategy !== 'minimum') order(ds.filter(d => d.balance > 0)).forEach(d => { const x = Math.min(d.balance, avail); d.balance -= x; avail -= x; paid += x; });
      ds.forEach(d => { if (d.balance === 0 && !done.find(x => x.id === d.id)) done.push({ id: d.id, name: d.name, month: months }); });
      timeline.push(sum(ds.map(d => d.balance)));
      if (timeline[months] > 1e14) break;
    }
    const finished = ds.every(d => d.balance === 0);
    return { finished, months: finished ? months : null, interest, paid, order: first, done, timeline, budget };
  }

  /* Cicilan anuitas untuk konsolidasi. */
  function annuity(principal, rate, n) {
    principal = int(principal); n = Math.max(1, int(n));
    const r = Math.max(0, Number(rate) || 0) / 1200;
    const pay = Math.ceil(r ? (principal * r) / (1 - Math.pow(1 + r, -n)) : principal / n);
    let bal = principal, interest = 0;
    for (let i = 0; i < n && bal > 0; i++) { const it = Math.round(bal * r); interest += it; bal = bal + it - Math.min(pay, bal + it); }
    return { pay, interest, total: principal + interest, months: n };
  }

  /* Proyeksi bulanan. */
  function project(p, s, months, today) {
    s = s || {};
    const q = JSON.parse(JSON.stringify(p));
    let ef = int(q.emergencyFund), save = int(q.savings), goal = sum((q.goals || []).map(g => int(g.saved))), gap = 0;
    const base = monthlyIncome(q), income = Math.max(0, Math.round(base * (1 + (s.incomePct || 0) / 100)));
    if (s.costUp || s.extraObligation) {
      const r = reallocate(q, { income, costUp: s.costUp, extraObligation: s.extraObligation }, today); q.expenses = r.profile.expenses;
    }
    if (s.saveTarget != null) q.savingPlan = int(s.saveTarget);
    const points = [], t0 = today || new Date();
    let payoffMonth = null;
    for (let m = 1; m <= months; m++) {
      const d = new Date(t0.getFullYear(), t0.getMonth() + m, 1);
      q.emergencyFund = ef;
      const al = allocate(q, { income, today: d });
      let extra = Math.max(0, al.alloc.utang - minDebt(q));
      const moved = Math.min(int(s.extraDebt), al.alloc.tabungan + al.alloc.hiburan);
      extra += moved;
      let tab = al.alloc.tabungan, fun = al.alloc.hiburan;
      const fromTab = Math.min(tab, moved); tab -= fromTab; fun -= moved - fromTab;
      let debtPool = minDebt(q) + extra;
      q.debts.forEach(x => { if (x.balance > 0) x.balance += monthInterest(x.balance, x.rate); });
      q.debts.forEach(x => { const v = Math.min(int(x.minPayment), x.balance, debtPool); x.balance -= v; debtPool -= v; });
      q.debts.slice().sort((a, b) => b.rate - a.rate).forEach(x => { const v = Math.min(x.balance, debtPool); x.balance -= v; debtPool -= v; });
      tab += debtPool;
      ef += al.alloc.darurat; save += tab + al.alloc.investasi;
      al.goals.forEach(g => { const t = q.goals.find(x => x.id === g.id); t.saved += g.allocated; goal += g.allocated; });
      if (al.deficit) { let need = al.deficit; const u = Math.min(need, ef); ef -= u; need -= u; const v = Math.min(need, save); save -= v; need -= v; gap += need; }
      const debt = sum(q.debts.map(x => x.balance));
      if (debt === 0 && payoffMonth == null && p.debts.some(x => x.balance > 0)) payoffMonth = m;
      points.push({ m, ef, save, goal, debt, gap, net: ef + save + goal - debt - gap, deficit: al.deficit });
    }
    return { income, points, last: points[points.length - 1], payoffMonth };
  }

  function balance(state) {
    return (state.opening || 0) + sum((state.tx || []).map(t => (t.type === 'masuk' ? 1 : -1) * t.amount));
  }
  const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  function monthTotals(tx, ym) {
    const m = (tx || []).filter(t => t.date.startsWith(ym));
    const byCat = {};
    m.filter(t => t.type === 'keluar').forEach(t => (byCat[t.category] = (byCat[t.category] || 0) + t.amount));
    return { masuk: sum(m.filter(t => t.type === 'masuk').map(t => t.amount)), keluar: sum(m.filter(t => t.type === 'keluar').map(t => t.amount)), byCat };
  }
  const isDuplicate = (tx, n) => (tx || []).some(t => t.id !== n.id && t.date === n.date && t.type === n.type && t.category === n.category && t.amount === n.amount && (t.note || '').trim().toLowerCase() === (n.note || '').trim().toLowerCase());

  /* Kendali harian: hanya pos variabel; dibatasi juga oleh saldo dikurangi kewajiban yang belum dibayar. */
  function daily(state, budget, today) {
    today = today || new Date();
    const ym = ymd(today).slice(0, 7), t = monthTotals(state.tx, ym), todayStr = ymd(today);
    const VAR = ['pokok', 'transport', 'hiburan'];
    const varBudget = sum(VAR.map(k => budget[k] || 0));
    const todaySpent = sum(state.tx.filter(x => x.date === todayStr && x.type === 'keluar' && VAR.includes(x.category)).map(x => x.amount));
    const spent = sum(VAR.map(k => t.byCat[k] || 0));
    const unpaid = sum(['tinggal', 'utang', 'tagihan', 'tanggungan'].map(k => Math.max(0, (budget[k] || 0) - (t.byCat[k] || 0))));
    const bal = balance(state);
    const days = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate() - today.getDate() + 1;
    const beforeToday = spent - todaySpent;
    const byBudget = Math.max(0, varBudget - beforeToday), byCash = Math.max(0, bal + todaySpent - unpaid);
    const pool = Math.min(byBudget, byCash);
    const limit = Math.floor(pool / days);
    return { varBudget, spent, todaySpent, unpaid, days, limit, leftToday: limit - todaySpent, safe: Math.max(0, pool - todaySpent), cashBound: byCash < byBudget, over: Math.max(0, spent - varBudget) };
  }

  const Engine = { CATS, LIVING, FREQ, int, sum, rupiah, pct, dec, splitExact, monthlyIncome, minDebt, monthInterest, monthsUntil, goalPlan, essentials, efTarget, emergency, allocate, reallocate, healthScore, payoff, annuity, project, balance, monthTotals, isDuplicate, daily, ymd };
  if (typeof module !== 'undefined') module.exports = Engine;
  root.Engine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
