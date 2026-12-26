/* Modul prioritas: onboarding, ringkasan, keuangan, alokasi, anggaran adaptif, transaksi. */
(function () {
  const { h, Panel, Head, Note, Stats, Bar, Empty, MoneyField, NumField, Select, Field, Chips, Modal, Confirm, Ladder, CashChart, tgl, bln, catLabel, BULAN } = window.UI;
  const { useState, useEffect } = React;
  const E = window.Engine, S = window.Store, R = E.rupiah;
  const Pages = (window.Pages = window.Pages || {});

  /* ---------- ONBOARDING ---------- */
  const blankProfile = () => ({ name: '', type: 'Pekerja tetap', incomes: [{ id: S.uid(), name: 'Gaji', amount: '', freq: 'bulanan' }], stability: 'stabil', dependents: 0,
    expenses: Object.fromEntries(['tinggal', 'pokok', 'tagihan', 'tanggungan', 'transport', 'hiburan'].map(k => [k, { planned: '', floor: '' }])),
    debts: [], emergencyFund: '', savings: '', cash: '', savingPlan: '', investPlan: '', goals: [], prefs: { style: 'terstruktur', priority: 'seimbang', efMonths: 0 } });
  const clean = p => {
    const q = JSON.parse(JSON.stringify(p));
    ['emergencyFund', 'savings', 'cash', 'savingPlan', 'investPlan', 'dependents'].forEach(k => (q[k] = E.int(q[k])));
    q.incomes = q.incomes.map(i => ({ ...i, amount: E.int(i.amount) })).filter(i => i.amount > 0);
    for (const k in q.expenses) { const e = q.expenses[k]; e.planned = E.int(e.planned); e.floor = k === 'hiburan' ? 0 : Math.min(e.planned, e.floor === '' ? e.planned : E.int(e.floor)); }
    q.debts = q.debts.filter(d => E.int(d.balance) > 0).map(d => ({ ...d, balance: E.int(d.balance), minPayment: E.int(d.minPayment), rate: Number(d.rate) || 0, dueDay: Math.min(31, Math.max(1, E.int(d.dueDay) || 1)) }));
    q.goals = q.goals.filter(g => E.int(g.target) > 0).map(g => ({ ...g, target: E.int(g.target), saved: E.int(g.saved) }));
    return q;
  };

  const IncomeEditor = ({ p, set }) => { const up = (i, k, v) => set({ incomes: p.incomes.map((x, j) => j === i ? { ...x, [k]: v } : x) }); return h`<div className="stack">
    ${p.incomes.map((x, i) => h`<div className="fields" key=${x.id}>
      <${Field} label="Sumber pendapatan"><input value=${x.name} maxLength="60" onChange=${e => up(i, 'name', e.target.value)}/><//>
      <${MoneyField} label="Nominal per penerimaan" value=${x.amount} onChange=${v => up(i, 'amount', v)} hint=${x.freq !== 'bulanan' && x.amount ? '≈ ' + R(E.monthlyIncome({ incomes: [x] })) + ' per bulan' : null}/>
      <${Select} label="Frekuensi" value=${x.freq} onChange=${v => up(i, 'freq', v)} options=${[['bulanan', 'Bulanan'], ['dua-mingguan', 'Dua mingguan'], ['mingguan', 'Mingguan'], ['harian', 'Harian'], ['tahunan', 'Tahunan']]}/>
      ${p.incomes.length > 1 && h`<div style=${{ alignSelf: 'end' }}><button className="btn danger sm" onClick=${() => set({ incomes: p.incomes.filter((_, j) => j !== i) })}>Hapus sumber</button></div>`}</div>`)}
    <div><button className="btn sm" onClick=${() => set({ incomes: [...p.incomes, { id: S.uid(), name: 'Sumber lain', amount: '', freq: 'bulanan' }] })}>Tambah sumber</button></div></div>`; };

  const EXP = [['tinggal', 'Tempat tinggal', 'Sewa, kos, atau iuran rumah. Cicilan KPR dicatat sebagai utang.'], ['pokok', 'Kebutuhan pokok', 'Makan dan kebutuhan harian'], ['tagihan', 'Tagihan', 'Listrik, air, internet, pulsa, asuransi'], ['tanggungan', 'Tanggungan', 'Sekolah, orang tua, anak'], ['transport', 'Transportasi', 'Bensin, ongkos, parkir']];
  const ExpenseEditor = ({ p, set }) => { const up = (k, f, v) => set({ expenses: { ...p.expenses, [k]: { ...p.expenses[k], [f]: v } } }); return h`<div className="stack">
    ${EXP.map(([k, l, hint]) => h`<div className="fields" key=${k}><${MoneyField} label=${l + ' per bulan'} value=${p.expenses[k].planned} onChange=${v => up(k, 'planned', v)} hint=${hint}/><${MoneyField} label=${'Batas minimum ' + l.toLowerCase()} value=${p.expenses[k].floor} onChange=${v => up(k, 'floor', v)} hint="Paling hemat yang masih bisa dijalani. Kosong = tidak bisa dikurangi." error=${E.int(p.expenses[k].floor) > E.int(p.expenses[k].planned) ? 'Melebihi biaya bulanan; akan disamakan.' : null}/></div>`)}
    <div className="fields"><${MoneyField} label="Hiburan & lainnya per bulan" value=${p.expenses.hiburan.planned} onChange=${v => up('hiburan', 'planned', v)} hint="Fleksibel: dipangkas pertama saat pendapatan turun."/></div></div>`; };

  const DebtFields = ({ d, up }) => h`<div className="fields">
    <${Field} label="Nama utang"><input value=${d.name} maxLength="60" onChange=${e => up('name', e.target.value)}/><//>
    <${MoneyField} label="Sisa pokok" value=${d.balance} onChange=${v => up('balance', v)}/>
    <${NumField} label="Bunga per tahun (%)" value=${d.rate} max=${200} onChange=${v => up('rate', v)} hint="Bunga efektif. Flat 1% per bulan kira-kira setara 21% efektif per tahun."/>
    <${MoneyField} label="Cicilan minimum per bulan" value=${d.minPayment} onChange=${v => up('minPayment', v)}/>
    <${NumField} label="Tanggal jatuh tempo" value=${d.dueDay} min=${1} max=${31} onChange=${v => up('dueDay', v)}/></div>`;
  const GoalFields = ({ g, up }) => h`<div className="fields">
    <${Field} label="Nama tujuan"><input value=${g.name} maxLength="60" onChange=${e => up('name', e.target.value)}/><//>
    <${MoneyField} label="Nominal target" value=${g.target} onChange=${v => up('target', v)}/>
    <${MoneyField} label="Sudah terkumpul" value=${g.saved} onChange=${v => up('saved', v)}/>
    <${Field} label="Tenggat (bulan)"><input type="month" value=${g.deadline} onChange=${e => up('deadline', e.target.value)}/><//></div>`;
  const newDebt = () => ({ id: S.uid(), name: 'Utang', balance: '', rate: 0, minPayment: '', dueDay: 1 });
  const nextYear = () => { const d = new Date(); return `${d.getFullYear() + 1}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  const newGoal = () => ({ id: S.uid(), name: 'Tujuan baru', target: '', saved: 0, deadline: nextYear() });
  const ListEditor = ({ items, set, make, Fields, add, empty }) => h`<div className="stack">${items.length === 0 && h`<p className="muted">${empty}</p>`}
    ${items.map((x, i) => h`<div key=${x.id} className="panel stack"><${Fields} d=${x} g=${x} up=${(k, v) => set(items.map((y, j) => j === i ? { ...y, [k]: v } : y))}/><div><button className="btn danger sm" onClick=${() => set(items.filter((_, j) => j !== i))}>Hapus</button></div></div>`)}
    <div><button className="btn sm" onClick=${() => set([...items, make()])}>${add}</button></div></div>`;

  const AboutFields = ({ p, set }) => h`<div className="stack"><div className="fields"><${Field} label="Nama panggilan"><input value=${p.name} maxLength="40" onChange=${e => set({ name: e.target.value })}/><//>
    <${Select} label="Situasi Anda" value=${p.type} onChange=${v => set({ type: v, stability: ['Freelancer', 'Pendapatan tidak tetap', 'Pelaku usaha'].includes(v) ? 'tidak' : v === 'Mahasiswa' ? 'cukup' : 'stabil' })} options=${['Mahasiswa', 'Pekerja tetap', 'Freelancer', 'Pendapatan tidak tetap', 'Pelaku usaha', 'Keluarga'].map(x => [x, x])}/>
    <${NumField} label="Jumlah tanggungan" value=${p.dependents} max=${30} onChange=${v => set({ dependents: v })}/></div></div>`;
  const StabilityField = ({ p, set }) => h`<div className="field"><span className="lbl">Seberapa stabil pendapatan Anda?</span><${Chips} label="Stabilitas pendapatan" value=${p.stability} onChange=${v => set({ stability: v })} options=${[['stabil', 'Stabil tiap bulan'], ['cukup', 'Kadang berubah'], ['tidak', 'Sangat berubah-ubah']]}/></div>`;
  const FundFields = ({ p, set, cash }) => h`<div className="fields">
    ${cash && h`<${MoneyField} label="Saldo yang bisa dipakai sekarang" value=${p.cash} onChange=${v => set({ cash: v })} hint="Menjadi saldo awal."/>`}
    <${MoneyField} label="Dana darurat terkumpul" value=${p.emergencyFund} onChange=${v => set({ emergencyFund: v })}/>
    <${MoneyField} label="Tabungan lain" value=${p.savings} onChange=${v => set({ savings: v })}/>
    <${MoneyField} label="Niat menabung per bulan" value=${p.savingPlan} onChange=${v => set({ savingPlan: v })}/>
    <${MoneyField} label="Niat investasi per bulan" value=${p.investPlan} onChange=${v => set({ investPlan: v })} hint="Didanai bila dana darurat ≥ 3 bulan dan tanpa utang berbunga ≥ 12%."/></div>`;
  const PrefFields = ({ p, set }) => { const up = (k, v) => set({ prefs: { ...p.prefs, [k]: v } }); return h`<div className="stack">
    <div className="field"><span className="lbl">Cara mengatur uang yang Anda sukai</span><${Chips} label="Gaya" value=${p.prefs.style} onChange=${v => up('style', v)} options=${[['terstruktur', 'Rinci per pos'], ['santai', 'Ringan saja'], ['amplop', 'Sistem amplop']]}/></div>
    <div className="field"><span className="lbl">Prioritas saat ada uang lebih</span><${Chips} label="Prioritas" value=${p.prefs.priority} onChange=${v => up('priority', v)} options=${[['seimbang', 'Seimbang'], ['utang', 'Lunasi utang'], ['darurat', 'Dana darurat'], ['tujuan', 'Tujuan']]}/></div>
    <div className="fields"><${Select} label="Target dana darurat" value=${String(p.prefs.efMonths)} onChange=${v => up('efMonths', Number(v))} options=${[['0', 'Otomatis sesuai profil'], ['3', '3 bulan'], ['6', '6 bulan'], ['9', '9 bulan'], ['12', '12 bulan']]}/></div></div>`; };

  Pages.Onboarding = ({ dispatch }) => {
    const saved = (window.claude && window.claude.hot && window.claude.hot.data) || {};
    const [step, setStep] = useState(saved.step ?? -1), [p, setP] = useState(saved.p || blankProfile()), [err, setErr] = useState('');
    useEffect(() => { window.claude?.hot?.snapshot?.(() => ({ step, p })); }, [step, p]);
    const set = patch => { setErr(''); setP(x => ({ ...x, ...patch })); };
    const titles = ['Tentang Anda', 'Pendapatan', 'Biaya hidup', 'Utang & kewajiban', 'Dana & tujuan', 'Preferensi', 'Periksa hasilnya'];
    const next = () => {
      if (step === 0 && !p.name.trim()) return setErr('Isi nama panggilan dulu.');
      if (step === 1 && !clean(p).incomes.length) return setErr('Isi minimal satu nominal pendapatan.');
      if (step === 2 && !E.int(p.expenses.pokok.planned)) return setErr('Isi biaya kebutuhan pokok.');
      if (step === 3 && p.debts.some(d => E.int(d.balance) > 0 && !E.int(d.minPayment))) return setErr('Setiap utang perlu cicilan minimum.');
      setErr(''); setStep(step + 1); window.scrollTo(0, 0);
    };
    if (step < 0) return h`<main className="onboard stack">
      <div className="hero"><div><p className="muted">Personal Finance Intelligence</p><h1 className="big">Understand your money. Control your future.</h1></div><p>Saat pendapatan atau kewajiban berubah, seluruh rencana uang Anda dihitung ulang, dan setiap perubahan dijelaskan.</p></div>
      <div className="row"><button className="btn primary" onClick=${() => setStep(0)}>Mulai dengan data saya</button></div>
      <h2>Atau coba dengan data contoh</h2>
      <div className="grid g2">${Object.entries(S.PERSONAS).map(([k, v]) => h`<button key=${k} className="persona" onClick=${() => dispatch({ type: 'load', state: S.fromProfile(v.make(new Date()), true) })}><strong>${v.label}</strong><span className="muted small">${v.blurb}</span></button>`)}</div>
      <p className="small muted">Tanpa akun dan tanpa sambungan bank. Data disimpan di browser ini saja.</p></main>`;
    const q = clean(p), al = step === 6 ? E.allocate(q) : null;
    return h`<main className="onboard"><p className="muted small">Langkah ${step + 1} dari ${titles.length}</p><h1>${titles[step]}</h1>
      <div className="steps" aria-hidden="true">${titles.map((t, i) => h`<i key=${t} className=${i <= step ? 'on' : ''}></i>`)}</div>
      <div className="panel stack">
      ${step === 0 && h`<${AboutFields} p=${p} set=${set}/>`}
      ${step === 1 && h`<${IncomeEditor} p=${p} set=${set}/><${StabilityField} p=${p} set=${set}/>`}
      ${step === 2 && h`<${ExpenseEditor} p=${p} set=${set}/>`}
      ${step === 3 && h`<${ListEditor} items=${p.debts} set=${v => set({ debts: v })} make=${newDebt} Fields=${DebtFields} add="Tambah utang" empty="Tidak punya utang? Lanjutkan saja."/>`}
      ${step === 4 && h`<${FundFields} p=${p} set=${set} cash=${true}/><h3>Tujuan finansial</h3><${ListEditor} items=${p.goals} set=${v => set({ goals: v })} make=${newGoal} Fields=${GoalFields} add="Tambah tujuan" empty="Boleh dilewati."/>`}
      ${step === 5 && h`<${PrefFields} p=${p} set=${set}/>`}
      ${step === 6 && h`<p>Pendapatan bulanan <strong>${R(al.income)}</strong>. Ini alokasi awal Anda.</p>${al.deficit > 0 && h`<${Note} kind="bad" title=${'Defisit ' + R(al.deficit) + ' per bulan'}>Kebutuhan wajib lebih besar dari pendapatan. Angka di bawah menunjukkan pos yang belum tercukupi.<//>`}<${Ladder} al=${al}/>`}
      ${err && h`<${Note} kind="bad">${err}<//>`}
      <div className="row between"><button className="btn" onClick=${() => { setErr(''); setStep(step - 1); }}>Kembali</button>${step < 6 ? h`<button className="btn primary" onClick=${next}>Lanjut</button>` : h`<button className="btn primary" onClick=${() => dispatch({ type: 'load', state: S.fromProfile(q, false) })}>Simpan dan buka aplikasi</button>`}</div></div></main>`;
  };

  /* ---------- RINGKASAN ---------- */
  const months6 = tx => { const t = new Date(); return [5, 4, 3, 2, 1, 0].map(b => { const d = new Date(t.getFullYear(), t.getMonth() - b, 1), ym = E.ymd(d).slice(0, 7); return { ym, label: BULAN[d.getMonth()], ...E.monthTotals(tx, ym) }; }); };

  Pages.overview = ({ s, al, budget, month, go, openTx }) => {
    const bal = E.balance(s), hs = E.healthScore(s.profile, al), d = E.daily(s, budget), mt = month;
    const actualIncome = mt.masuk, diff = actualIncome && al.income ? (actualIncome - al.income) / al.income : 0;
    const planTotal = E.sum(Object.values(budget)), over = E.CATS.filter(c => c.group !== 'masa depan' && c.id !== 'utang' && (mt.byCat[c.id] || 0) > budget[c.id]);
    const recent = [...s.tx].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
    return h`<div className="stack">
      <${Head} title=${'Halo, ' + (s.profile.name || 'Anda')} sub=${s.demo ? 'Anda sedang memakai data contoh.' : null}><button className="btn primary" onClick=${() => openTx()}>Catat transaksi</button><//>
      <div className="hero"><div><div className="muted">Saldo tersedia</div><div className="big">${R(bal)}</div><div className="muted">Aman dibelanjakan hari ini: <strong style=${{ color: '#fff' }}>${R(Math.max(0, d.leftToday))}</strong></div></div>
        <dl><div><dt>Pemasukan bulan ini</dt><dd>${R(mt.masuk)}</dd></div><div><dt>Pengeluaran bulan ini</dt><dd>${R(mt.keluar)}</dd></div><div><dt>Anggaran bulanan</dt><dd>${R(planTotal)}</dd></div><div><dt>Kesehatan finansial</dt><dd><a href="#kesehatan" style=${{ color: '#fff' }}>${hs.score}/100 · ${hs.band}</a></dd></div></dl></div>
      ${bal < 0 && h`<${Note} kind="bad" title="Saldo negatif">Pengeluaran yang dicatat melebihi saldo awal ditambah pemasukan sebesar ${R(-bal)}. Periksa apakah ada pemasukan yang belum dicatat.<//>`}
      ${al.deficit > 0 && h`<${Note} kind="bad" title=${'Kebutuhan wajib melebihi pendapatan ' + R(al.deficit)}><button className="btn link" onClick=${() => go('adaptif')}>Lihat rencana menghadapi defisit</button><//>`}
      ${Math.abs(diff) >= 0.1 && (diff > 0 || new Date().getDate() >= 25) && h`<${Note} kind="warn" title="Pendapatan bulan ini berbeda dari profil">Tercatat ${R(actualIncome)}, sedangkan profil ${R(al.income)}. <button className="btn link" onClick=${() => go('adaptif', actualIncome)}>Hitung ulang alokasi</button><//>`}
      <div className="grid g-main"><div className="stack">
        <${Panel} title="Arus kas 6 bulan"><${CashChart} data=${months6(s.tx)}/><//>
        <${Panel} title="Aktivitas terbaru" action=${h`<a href="#transaksi">Semua transaksi</a>`}>${recent.length ? h`<div className="scroll"><table><tbody>${recent.map(t => h`<tr key=${t.id}><td>${t.note || catLabel(t.category)}<div className="small muted">${tgl(t.date)} · ${catLabel(t.category)}</div></td><td className=${'num ' + (t.type === 'masuk' ? 'good' : '')}>${t.type === 'masuk' ? '+' : '−'}${R(t.amount)}</td></tr>`)}</tbody></table></div>` : h`<${Empty} title="Belum ada transaksi" action=${h`<button className="btn primary" onClick=${() => openTx()}>Catat yang pertama</button>`}>Saldo dan grafik mengikuti transaksi Anda.<//>`}<//>
      </div><div className="stack">
        <${Panel} title="Kondisi Anda"><ul style=${{ margin: 0, paddingLeft: 18 }} className="stack">
          <li>${al.deficit ? `Pendapatan ${R(al.income)} belum menutup kewajiban ${R(al.mandatory)}.` : `Kewajiban minimum ${R(al.mandatory)} dari pendapatan ${R(al.income)}.`}</li>
          <li>Dana darurat menutup ${E.emergency(s.profile, al.alloc.darurat).coverage.toFixed(1).replace('.', ',')} bulan.</li>
          <li>${over.length ? 'Melewati anggaran: ' + over.map(c => c.label).join(', ') + '.' : 'Belum ada pos yang melewati anggaran bulan ini.'}</li>
          <li>Perbaikan utama: ${[...hs.items].sort((a, b) => a.score - b.score)[0].tip}</li></ul><//>
        <${Panel} title="Ringkasan anggaran" action=${h`<a href="#anggaran">Ubah</a>`}><${Ladder} al=${{ ...al, alloc: budget }} spent=${mt.byCat}/><//>
      </div></div></div>`;
  };

  /* ---------- KEUANGAN SAYA ---------- */
  Pages.keuangan = ({ s, al }) => {
    const p = s.profile, debt = E.sum(p.debts.map(d => d.balance)), goals = E.sum(p.goals.map(g => g.saved));
    const assets = Math.max(0, E.balance(s)) + p.emergencyFund + p.savings + goals;
    return h`<div className="stack"><${Head} title="Keuangan Saya" sub="Posisi Anda saat ini: apa yang dimiliki, apa yang ditanggung, dan dari mana uang datang."/>
      <${Panel}><${Stats} items=${[['Total dana', R(assets)], ['Total utang', R(debt), debt ? 'bad' : ''], ['Kekayaan bersih likuid', R(assets + Math.min(0, E.balance(s)) - debt)], ['Pendapatan bulanan', R(al.income)]]}/><//>
      <div className="grid g2"><${Panel} title="Dana Anda"><table><tbody>${[['Saldo tersedia', E.balance(s)], ['Dana darurat', p.emergencyFund], ['Tabungan lain', p.savings], ['Terkumpul untuk tujuan', goals]].map(([k, v]) => h`<tr key=${k}><td>${k}</td><td className="num">${R(v)}</td></tr>`)}</tbody></table><//>
      <${Panel} title="Sumber pendapatan" action=${h`<a href="#profil">Ubah</a>`}><table><tbody>${p.incomes.map(i => h`<tr key=${i.id}><td>${i.name}<div className="small muted">${R(i.amount)} · ${i.freq}</div></td><td className="num">${R(E.monthlyIncome({ incomes: [i] }))}/bln</td></tr>`)}</tbody></table><//></div>
      <${Panel} title="Kewajiban rutin"><div className="scroll"><table><thead><tr><th>Pos</th><th className="num">Biasanya</th><th className="num">Minimum</th></tr></thead><tbody>${E.LIVING.map(k => h`<tr key=${k}><td>${catLabel(k)}</td><td className="num">${R(p.expenses[k].planned)}</td><td className="num">${R(p.expenses[k].floor)}</td></tr>`)}<tr><td>Cicilan utang</td><td className="num">${R(E.minDebt(p))}</td><td className="num">${R(E.minDebt(p))}</td></tr></tbody></table></div><//></div>`;
  };

  /* ---------- ALOKASI ---------- */
  Pages.alokasi = ({ s, al, dispatch, toast }) => {
    const [sim, setSim] = useState(al.income);
    useEffect(() => setSim(al.income), [al.income]);
    const view = E.allocate(s.profile, { income: E.int(sim) });
    const groups = ['wajib', 'masa depan', 'fleksibel'].map(g => [g, E.sum(E.CATS.filter(c => c.group === g).map(c => view.alloc[c.id]))]);
    return h`<div className="stack"><${Head} title="Alokasi Pendapatan" sub="Uang mengalir dari pos teratas ke bawah: batas minimum wajib dulu, baru masa depan dan keinginan."/>
      <div className="grid g-main"><${Panel} title="Tangga prioritas"><${Ladder} al=${view}/><p className="small muted" style=${{ marginTop: 12 }}>Total ${R(view.total)} = pendapatan ${R(view.income)}.${view.surplusTo ? ' Sisa setelah semua target diarahkan ke ' + catLabel(view.surplusTo).toLowerCase() + '.' : ''}</p><//>
      <div className="stack"><${Panel} title="Coba nominal lain">
        <${MoneyField} label="Pendapatan bulanan" value=${sim} onChange=${setSim}/>
        <input type="range" aria-label="Geser pendapatan" min="0" max=${Math.max(al.income * 2, 1000000)} step="50000" value=${E.int(sim)} onChange=${e => setSim(Number(e.target.value))}/>
        <div className="row"><button className="btn primary" disabled=${E.int(sim) === al.income} onClick=${() => { dispatch({ type: 'applyIncome', income: sim }); toast('Pendapatan dan alokasi diperbarui.'); }}>Jadikan pendapatan saya</button><button className="btn" onClick=${() => setSim(al.income)}>Kembalikan</button></div><//>
        ${view.deficit > 0 && h`<${Note} kind="bad" title=${'Defisit ' + R(view.deficit)}>Alokasi berhenti di ${R(view.income)}. Kekurangannya tidak disamarkan.<//>`}
        <${Panel} title="Komposisi"><table><tbody>${groups.map(([g, v]) => h`<tr key=${g}><td style=${{ textTransform: 'capitalize' }}>${g}</td><td className="num">${R(v)}</td><td className="num muted">${E.pct(v, view.income).toFixed(0)}%</td></tr>`)}</tbody></table><//>
        <${Panel} title="Dasar personalisasi"><ul style=${{ margin: 0, paddingLeft: 18 }}><li>Target dana darurat ${E.efTarget(s.profile).months} bulan.</li><li>Prioritas uang lebih: ${s.profile.prefs.priority}.</li><li>${view.investReady ? 'Investasi didanai.' : 'Investasi ditahan sampai dana darurat ≥ 3 bulan dan tanpa utang berbunga ≥ 12%.'}</li></ul><//></div></div></div>`;
  };

  /* ---------- ANGGARAN ADAPTIF ---------- */
  Pages.adaptif = ({ s, al, dispatch, toast, preset }) => {
    const [income, setIncome] = useState(preset != null ? preset : Math.round(al.income * 0.4));
    const [cost, setCost] = useState(0), [extra, setExtra] = useState('');
    const r = E.reallocate(s.profile, { income: E.int(income), costUp: Number(cost) || 0, extraObligation: E.int(extra) });
    const a = r.after, delta = a.income - r.before.income;
    const cut = r.rows.filter(x => x.delta < 0), cutSum = -E.sum(cut.map(x => x.delta));
    const essentialsSum = E.sum(E.CATS.filter(c => c.group === 'wajib').map(c => a.alloc[c.id]));
    const goalsAfter = r.before.goals.map(g => ({ ...g, after: (a.goals.find(x => x.id === g.id) || { allocated: 0 }).allocated }));
    const steps = [
      ['Kapasitas dihitung ulang', `${R(r.before.income)} menjadi ${R(a.income)} (${delta >= 0 ? '+' : '−'}${R(Math.abs(delta))}).`],
      ['Kebutuhan pokok dan kewajiban didahulukan', `${R(essentialsSum)} dari kebutuhan minimum ${R(a.mandatory)} terdanai.`],
      ['Pengeluaran non-esensial', `Hiburan ${R(r.before.alloc.hiburan)} menjadi ${R(a.alloc.hiburan)}.`],
      ['Target finansial disesuaikan', `Dana darurat ${R(a.alloc.darurat)}, tujuan ${R(a.alloc.tujuan)}, tabungan ${R(a.alloc.tabungan)}, investasi ${R(a.alloc.investasi)}.`],
      ['Kategori terdampak', r.affected.length ? r.affected.map(x => x.label).join(', ') + '.' : 'Tidak ada.'],
      ['Penjelasan', cutSum ? `Total pemangkasan ${R(cutSum)} dari ${cut.length} pos.` : delta > 0 ? 'Tidak ada pos yang dipangkas.' : 'Kondisi sama dengan sekarang.']];
    const presets = [['Turun 60%', 0.4], ['Turun 30%', 0.7], ['Turun 10%', 0.9], ['Naik 20%', 1.2], ['Berhenti total', 0]];
    return h`<div className="stack"><${Head} title="Anggaran Adaptif" sub="Ubah kondisi, lalu lihat seluruh rencana menyesuaikan diri sebelum Anda menerapkannya.">${s.previousIncomes && h`<button className="btn" onClick=${() => { dispatch({ type: 'undoIncome' }); toast('Pendapatan sebelumnya dipulihkan.'); }}>Batalkan penerapan terakhir</button>`}<//>
      <${Panel} title="Apa yang berubah?"><div className="chips" style=${{ marginBottom: 12 }}>${presets.map(([l, f]) => h`<button key=${l} className="chip" aria-pressed=${E.int(income) === Math.round(al.income * f)} onClick=${() => setIncome(Math.round(al.income * f))}>${l}</button>`)}</div>
        <div className="fields"><${MoneyField} label="Pendapatan baru per bulan" value=${income} onChange=${setIncome} hint=${'Sekarang ' + R(al.income)}/><${NumField} label="Kenaikan biaya hidup (%)" value=${cost} max=${500} onChange=${setCost}/><${MoneyField} label="Kewajiban baru per bulan" value=${extra} onChange=${setExtra}/></div><//>
      ${a.deficit > 0 ? h`<${Note} kind="bad" title=${'Defisit ' + R(a.deficit) + ' per bulan'}>Kebutuhan wajib ${R(a.mandatory)} lebih besar dari pendapatan ${R(a.income)}. Belum tercukupi: ${Object.entries(a.shortfall).map(([k, v]) => catLabel(k) + ' ' + R(v)).join(', ')}.
          <ul><li>Dana darurat dan tabungan (${R(s.profile.emergencyFund + s.profile.savings)}) dapat menutup selisih ini sekitar ${Math.floor(r.runway)} bulan.</li><li>Hubungi pemberi pinjaman untuk restrukturisasi sebelum jatuh tempo.</li><li>Cari tambahan pemasukan minimal ${R(a.deficit)} atau turunkan biaya minimum (misalnya pindah tempat tinggal).</li><li>Hindari menutup selisih dengan utang berbunga tinggi.</li></ul><//>`
        : h`<${Note} kind="ok" title="Seluruh kewajiban minimum tertutup">Rencana baru berjumlah ${R(a.total)}, sama dengan pendapatan baru.<//>`}
      <${Panel} title="Sebelum dan sesudah" action=${h`<button className="btn primary" disabled=${delta === 0 && !Number(cost) && !E.int(extra)} onClick=${() => { dispatch({ type: 'applyIncome', income, expenses: r.profile.expenses }); setCost(0); setExtra(''); toast('Rencana baru diterapkan ke seluruh aplikasi.'); }}>Terapkan rencana ini</button>`}>
        <div className="scroll"><table><thead><tr><th>Pos</th><th className="num">Sebelum</th><th className="num">Sesudah</th><th className="num">Selisih</th></tr></thead><tbody>${r.rows.filter(x => x.before || x.after || a.shortfall[x.id]).map(x => h`<tr key=${x.id}><td>${x.label}<div className="small muted">${x.reason}</div></td><td className="num">${R(x.before)}</td><td className="num"><strong>${R(x.after)}</strong></td><td className=${'num ' + (x.delta < 0 ? 'bad' : x.delta > 0 ? 'good' : 'muted')}>${x.delta > 0 ? '+' : x.delta < 0 ? '−' : ''}${R(Math.abs(x.delta))}</td></tr>`)}<tr><th>Total</th><th className="num">${R(r.before.total)}</th><th className="num">${R(a.total)}</th><th></th></tr></tbody></table></div><//>
      <div className="grid g2"><${Panel} title="Bagaimana mesin memutuskan"><ol style=${{ margin: 0, paddingLeft: 20 }} className="stack">${steps.map(([t, d]) => h`<li key=${t}><strong>${t}.</strong> ${d}</li>`)}</ol><//>
      <${Panel} title="Dampak pada tujuan">${goalsAfter.length ? h`<table><thead><tr><th>Tujuan</th><th className="num">Sebelum</th><th className="num">Sesudah</th></tr></thead><tbody>${goalsAfter.map(g => h`<tr key=${g.id}><td>${g.name}<div className="small muted">perlu ${R(g.required)}/bln</div></td><td className="num">${R(g.allocated)}</td><td className="num">${R(g.after)}</td></tr>`)}</tbody></table>` : h`<p className="muted">Belum ada tujuan.</p>`}<//></div></div>`;
  };

  /* ---------- TRANSAKSI ---------- */
  Pages.TxModal = ({ s, init, onClose, dispatch, toast }) => {
    const editing = !!(init && init.id), linked = editing && !!init.link;
    const [t, setT] = useState(init && init.id ? { ...init } : { date: E.ymd(new Date()), type: 'keluar', category: 'pokok', amount: '', note: '', ...init });
    const [err, setErr] = useState(''), [dup, setDup] = useState(false);
    const up = (k, v) => { setErr(''); setDup(false); setT(x => ({ ...x, [k]: v, ...(k === 'type' ? { category: v === 'masuk' ? 'pendapatan' : 'pokok' } : {}) })); };
    const save = e => {
      e.preventDefault();
      if (!E.int(t.amount)) return setErr('Nominal harus lebih dari nol.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(t.date)) return setErr('Pilih tanggal.');
      if (t.date > E.ymd(new Date())) return setErr('Tanggal tidak boleh di masa depan.');
      const tx = { ...t, amount: E.int(t.amount), note: t.note.trim() };
      if (!dup && E.isDuplicate(s.tx, tx)) return setDup(true);
      dispatch({ type: editing ? 'editTx' : 'addTx', tx }); toast(editing ? 'Transaksi diperbarui.' : 'Transaksi dicatat. Saldo diperbarui.'); onClose();
    };
    return h`<${Modal} title=${editing ? 'Ubah transaksi' : 'Catat transaksi'} onClose=${onClose}><form className="stack" onSubmit=${save} noValidate>
      ${linked ? h`<${Note}>Transaksi ini tertaut ke ${init.link.kind}. Hanya tanggal dan catatan yang bisa diubah; hapus lalu catat ulang untuk mengganti nominal.<//>` : h`<${Chips} label="Jenis" value=${t.type} onChange=${v => up('type', v)} options=${[['keluar', 'Pengeluaran'], ['masuk', 'Pemasukan']]}/>
      <${MoneyField} label="Nominal" value=${t.amount} onChange=${v => up('amount', v)}/>
      ${t.type === 'keluar' && h`<${Select} label="Kategori" value=${t.category} onChange=${v => up('category', v)} options=${E.CATS.map(c => [c.id, c.label])}/>`}`}
      <${Field} label="Tanggal"><input type="date" max=${E.ymd(new Date())} value=${t.date} onChange=${e => up('date', e.target.value)}/><//>
      <${Field} label="Catatan"><input value=${t.note} maxLength="80" onChange=${e => up('note', e.target.value)}/><//>
      ${err && h`<${Note} kind="bad">${err}<//>`}${dup && h`<${Note} kind="warn" title="Sepertinya sudah tercatat">Ada transaksi dengan tanggal, kategori, nominal, dan catatan yang sama. Tekan simpan lagi bila memang dua transaksi berbeda.<//>`}
      <button className="btn primary" type="submit">${dup ? 'Tetap simpan' : 'Simpan transaksi'}</button></form><//>`;
  };
  Pages.transaksi = ({ s, dispatch, openTx, toast }) => {
    const [f, setF] = useState({ q: '', cat: '', type: '', from: '', to: '' }), [del, setDel] = useState(null), [n, setN] = useState(30);
    const up = (k, v) => { setF({ ...f, [k]: v }); setN(30); };
    const list = s.tx.filter(t => (!f.cat || t.category === f.cat) && (!f.type || t.type === f.type) && (!f.from || t.date >= f.from) && (!f.to || t.date <= f.to) && (!f.q || (t.note + ' ' + catLabel(t.category) + ' ' + t.amount).toLowerCase().includes(f.q.toLowerCase()))).sort((a, b) => b.date.localeCompare(a.date));
    const tot = type => E.sum(list.filter(t => t.type === type).map(t => t.amount));
    return h`<div className="stack"><${Head} title="Transaksi"><button className="btn" onClick=${() => openTx({ type: 'masuk', category: 'pendapatan' })}>Catat pemasukan</button><button className="btn primary" onClick=${() => openTx({ type: 'keluar' })}>Catat pengeluaran</button><//>
      <${Panel}><div className="fields">
        <${Field} label="Cari"><input type="search" value=${f.q} placeholder="Catatan, kategori, nominal" onChange=${e => up('q', e.target.value)}/><//>
        <${Select} label="Jenis" value=${f.type} onChange=${v => up('type', v)} options=${[['', 'Semua'], ['masuk', 'Pemasukan'], ['keluar', 'Pengeluaran']]}/>
        <${Select} label="Kategori" value=${f.cat} onChange=${v => up('cat', v)} options=${[['', 'Semua kategori'], ['pendapatan', 'Pendapatan'], ...E.CATS.map(c => [c.id, c.label])]}/>
        <${Field} label="Dari tanggal"><input type="date" value=${f.from} onChange=${e => up('from', e.target.value)}/><//>
        <${Field} label="Sampai tanggal"><input type="date" value=${f.to} onChange=${e => up('to', e.target.value)}/><//></div>
        <div className="row between" style=${{ marginTop: 12 }}><span className="small muted">${list.length} transaksi · masuk ${R(tot('masuk'))} · keluar ${R(tot('keluar'))}</span><button className="btn link small" onClick=${() => setF({ q: '', cat: '', type: '', from: '', to: '' })}>Hapus filter</button></div><//>
      <${Panel}>${list.length ? h`<div>${list.slice(0, n).map(t => h`<div key=${t.id} className="row between" style=${{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
          <div style=${{ flex: '1 1 180px' }}><strong>${t.note || catLabel(t.category)}</strong><div className="small muted">${tgl(t.date)} · ${catLabel(t.category)}</div></div>
          <strong className=${t.type === 'masuk' ? 'good' : ''}>${t.type === 'masuk' ? '+' : '−'}${R(t.amount)}</strong>
          <div className="row"><button className="btn sm" onClick=${() => openTx(t)} aria-label=${'Ubah ' + (t.note || catLabel(t.category))}>Ubah</button><button className="btn sm danger" onClick=${() => setDel(t)} aria-label=${'Hapus ' + (t.note || catLabel(t.category))}>Hapus</button></div></div>`)}
          ${list.length > n && h`<button className="btn" style=${{ marginTop: 12 }} onClick=${() => setN(n + 30)}>Tampilkan lebih banyak</button>`}</div>`
        : h`<${Empty} title=${s.tx.length ? 'Tidak ada yang cocok' : 'Belum ada transaksi'}>${s.tx.length ? 'Ubah atau hapus filter.' : 'Catat pemasukan atau pengeluaran pertama Anda.'}<//>`}<//>
      ${del && h`<${Confirm} title="Hapus transaksi?" body=${`${del.note || catLabel(del.category)}, ${R(del.amount)}. Saldo akan dihitung ulang${del.link ? ' dan ' + del.link.kind + ' dikembalikan' : ''}.`} yes="Hapus transaksi" onYes=${() => { dispatch({ type: 'delTx', id: del.id }); toast('Transaksi dihapus.'); }} onClose=${() => setDel(null)}/>`}</div>`;
  };

  Object.assign(Pages, { parts: { AboutFields, IncomeEditor, StabilityField, ExpenseEditor, DebtFields, GoalFields, FundFields, PrefFields, ListEditor, newDebt, newGoal, clean } });
})();
