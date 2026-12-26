/* Modul lanjutan: perencana, kendali belanja, dana darurat, tujuan, utang, kesehatan, simulator, asisten, profil, pengaturan. */
(function () {
  const { h, Panel, Head, Note, Stats, Bar, Empty, MoneyField, NumField, Select, Field, Chips, Modal, Confirm, Ladder, LineChart, ResultTable, Money, tgl, bln, catLabel } = window.UI;
  const { useState, useEffect, useRef } = React;
  const E = window.Engine, S = window.Store, M = window.Methods, R = E.rupiah, Pages = window.Pages, X = Pages.parts;
  const today = () => E.ymd(new Date());

  Pages.anggaran = ({ s, al, budget, month, dispatch, toast }) => {
    const [sel, setSel] = useState(() => M.recommend(s.profile)[0].method.id), [group, setGroup] = useState('');
    const m = M.METHODS.find(x => x.id === sel), sim = M.simulate(m, s.profile, s.methodValues[sel], month), rec = M.recommend(s.profile);
    const total = E.sum(Object.values(budget)), left = al.income - total;
    const groups = [...new Set(M.METHODS.map(x => x.group))];
    const pick = id => { setSel(id); setTimeout(() => document.getElementById('detail')?.scrollIntoView({ block: 'start' }), 0); };
    return h`<div className="stack"><${Head} title="Perencana Anggaran" sub="Atur batas tiap pos, lalu bandingkan dengan 27 metode penganggaran."/>
      <div className="grid g-main"><${Panel} title="Anggaran bulan ini" action=${s.budget && h`<button className="btn sm" onClick=${() => { dispatch({ type: 'budget', budget: null }); toast('Kembali ke rekomendasi mesin.'); }}>Pakai rekomendasi</button>`}>
          <div className="fields">${E.CATS.map(c => h`<${MoneyField} key=${c.id} label=${c.label} value=${budget[c.id]} onChange=${v => dispatch({ type: 'budget', budget: { ...budget, [c.id]: E.int(v) } })} hint=${al.floor[c.id] > budget[c.id] ? 'Di bawah minimum ' + R(al.floor[c.id]) : 'Terpakai ' + R(month.byCat[c.id] || 0)}/>`)}</div>
          <div style=${{ marginTop: 12 }}>${left < 0 ? h`<${Note} kind="bad" title=${'Anggaran melebihi pendapatan ' + R(-left)}>Kurangi beberapa pos. Total ${R(total)}, pendapatan ${R(al.income)}.<//>` : h`<${Note} kind=${left ? 'warn' : 'ok'}>Total ${R(total)}. ${left ? 'Belum diberi tugas: ' + R(left) + '.' : 'Semua rupiah sudah diberi tugas.'}<//>`}</div><//>
        <div className="stack"><${Panel} title="Porsi anggaran"><${Ladder} al=${{ income: Math.max(al.income, total), alloc: budget, shortfall: {} }}/><//></div></div>
      <${Panel} title="Disarankan untuk profil Anda"><div className="grid g3">${rec.map((r, i) => h`<button key=${r.method.id} className="persona" onClick=${() => pick(r.method.id)}><strong>${i + 1}. ${r.method.name}</strong><span className="small muted">${r.reasons.join(' ')}</span></button>`)}</div><//>
      <div className="grid g-main" style=${{ gridTemplateColumns: undefined }}>
        <${Panel} title=${m.name} className="" action=${h`<span className="tag brand">${m.group}</span>`}><div className="stack" id="detail">
          <p>${m.desc}</p><div><h3>Cara kerja</h3><p>${m.how}</p></div><div><h3>Cocok untuk</h3><p>${m.fits}</p></div>
          <div className="grid g2"><div><h3>Kelebihan</h3><ul>${m.pros.map(x => h`<li key=${x}>${x}</li>`)}</ul></div><div><h3>Kekurangan</h3><ul>${m.cons.map(x => h`<li key=${x}>${x}</li>`)}</ul></div></div>
          <h3>Simulasi dengan data Anda</h3>
          ${m.params.length ? h`<div className="fields">${m.params.map(q => q.unit === 'rp' ? h`<${MoneyField} key=${sel + q.key} label=${q.label} value=${s.methodValues[sel]?.[q.key] ?? sim.values[q.key]} onChange=${v => dispatch({ type: 'methodValue', id: sel, key: q.key, value: v })}/>` : h`<${NumField} key=${sel + q.key} label=${q.label + (q.unit === '%' ? ' (%)' : '')} value=${s.methodValues[sel]?.[q.key] ?? sim.values[q.key]} max=${q.unit === '%' ? 100 : 600} onChange=${v => dispatch({ type: 'methodValue', id: sel, key: q.key, value: v })}/>`)}</div>` : h`<p className="small muted">Parameter diambil langsung dari profil Anda.</p>`}
          <${ResultTable} r=${sim.result}/></div><//>
        <${Panel} title="Katalog 27 metode"><${Select} label="Kelompok" value=${group} onChange=${setGroup} options=${[['', 'Semua kelompok'], ...groups.map(g => [g, g])]}/>
          <div style=${{ maxHeight: 520, overflow: 'auto', marginTop: 8 }}>${M.METHODS.filter(x => !group || x.group === group).map(x => h`<button key=${x.id} className="method" aria-pressed=${x.id === sel} onClick=${() => pick(x.id)}><strong>${x.name}</strong><div className="small muted">${x.desc}</div></button>`)}</div><//></div></div>`;
  };

  Pages.belanja = ({ s, budget, month, openTx }) => {
    const d = E.daily(s, budget), used = d.todaySpent;
    const last7 = [...Array(7)].map((_, i) => { const x = new Date(); x.setDate(x.getDate() - (6 - i)); const k = E.ymd(x); return [k, E.sum(s.tx.filter(t => t.date === k && t.type === 'keluar' && ['pokok', 'transport', 'hiburan'].includes(t.category)).map(t => t.amount))]; });
    const tips = [];
    if (d.over) tips.push(`Anggaran harian bulan ini sudah terlewati ${R(d.over)}. Tunda belanja yang tidak mendesak.`);
    if (d.cashBound) tips.push(`Saldo dikurangi kewajiban yang belum dibayar (${R(d.unpaid)}) lebih kecil daripada anggaran, jadi batas mengikuti saldo.`);
    if ((month.byCat.hiburan || 0) > budget.hiburan * 0.8) tips.push('Hiburan sudah di atas 80% anggaran. Ganti dengan kegiatan gratis sampai bulan depan.');
    if (d.limit > 0 && used > d.limit) tips.push(`Besok kurangi sekitar ${R(Math.ceil((used - d.limit) / Math.max(1, d.days - 1)))} per hari untuk mengimbangi.`);
    if (!tips.length) tips.push('Laju belanja aman. Catat setiap pengeluaran agar batas tetap akurat.');
    return h`<div className="stack"><${Head} title="Kendali Belanja Harian" sub="Untuk makan, transportasi, dan hiburan."><button className="btn primary" onClick=${() => openTx({ type: 'keluar' })}>Catat pengeluaran</button><//>
      <div className="hero"><div><div className="muted">Sisa aman hari ini</div><div className="big">${R(Math.max(0, d.leftToday))}</div></div><${Bar} value=${used} max=${d.limit || used} tone=${used > d.limit ? 'over' : ''} label="Pemakaian batas harian"/>
        <dl><div><dt>Batas harian</dt><dd>${R(d.limit)}</dd></div><div><dt>Terpakai hari ini</dt><dd>${R(used)}</dd></div><div><dt>Hari tersisa</dt><dd>${d.days}</dd></div><div><dt>Aman sampai akhir bulan</dt><dd>${R(d.safe)}</dd></div></dl></div>
      ${used > d.limit && h`<${Note} kind="bad" title="Pengeluaran berlebihan">Hari ini melewati batas ${R(used - d.limit)}.<//>`}
      <div className="grid g2"><${Panel} title="Saran"><ul style=${{ margin: 0, paddingLeft: 18 }}>${tips.map(t => h`<li key=${t}>${t}</li>`)}</ul><//>
      <${Panel} title="7 hari terakhir"><ul className="ladder">${last7.map(([k, v]) => h`<li key=${k}><span>${tgl(k)}</span><span className="num">${R(v)}</span><${Bar} value=${v} max=${Math.max(d.limit, ...last7.map(x => x[1]), 1)} tone=${v > d.limit ? 'over' : ''} label=${tgl(k)}/></li>`)}</ul><//></div></div>`;
  };

  /* Setoran yang mencatat transaksi sekaligus memperbarui saldo pos. */
  const Deposit = ({ title, link, category, note, max, dispatch, toast, onClose }) => {
    const [v, setV] = useState(''), [err, setErr] = useState('');
    return h`<${Modal} title=${title} onClose=${onClose}><form className="stack" onSubmit=${e => { e.preventDefault(); const n = E.int(v); if (!n) return setErr('Isi nominal.'); if (max != null && n > max) return setErr('Maksimal ' + R(max) + '.'); dispatch({ type: 'addTx', tx: { date: today(), type: 'keluar', category, amount: n, note, link: { ...link, delta: n } } }); toast('Tercatat sebagai transaksi.'); onClose(); }}>
      <${MoneyField} label="Nominal" value=${v} onChange=${x => { setErr(''); setV(x); }} error=${err} hint="Diambil dari saldo tersedia."/><button className="btn primary">Simpan</button></form><//>`;
  };

  Pages.darurat = ({ s, al, dispatch, toast }) => {
    const [dep, setDep] = useState(false), [plan, setPlan] = useState(al.alloc.darurat);
    useEffect(() => setPlan(al.alloc.darurat), [al.alloc.darurat]);
    const ef = E.emergency(s.profile, E.int(plan));
    return h`<div className="stack"><${Head} title="Dana Darurat"><button className="btn primary" onClick=${() => setDep(true)}>Setor dana darurat</button><//>
      <${Panel}><${Stats} items=${[['Terkumpul', R(ef.have)], ['Target', R(ef.amount)], ['Kekurangan', R(ef.gap)], ['Menutup', E.dec(ef.coverage) + ' bulan']]}/><div style=${{ margin: '16px 0 4px' }}><${Bar} value=${ef.have} max=${ef.amount || 1} tone="future" label="Progres dana darurat"/></div><p className="small muted">${ef.progress.toFixed(0)}% tercapai. Target = ${ef.months} bulan × ${R(ef.base)} kebutuhan minimum dan cicilan.</p><//>
      <div className="grid g2"><${Panel} title="Kapan tercapai?"><${MoneyField} label="Kontribusi per bulan" value=${plan} onChange=${setPlan} hint=${'Rekomendasi mesin: ' + R(al.alloc.darurat)}/><p style=${{ marginTop: 12 }}>${ef.gap === 0 ? 'Target sudah tercapai.' : ef.eta == null ? 'Tanpa kontribusi, target tidak akan tercapai.' : h`Sekitar <strong>${ef.eta} bulan</strong> lagi.`}</p>${E.int(plan) > al.alloc.darurat + al.alloc.tabungan + al.alloc.hiburan && h`<${Note} kind="warn">Kontribusi ini melebihi ruang yang tersedia di anggaran Anda.<//>`}<//>
      <${Panel} title="Target disesuaikan"><${Select} label="Jumlah bulan" value=${String(s.profile.prefs.efMonths)} onChange=${v => dispatch({ type: 'profile', patch: { prefs: { ...s.profile.prefs, efMonths: Number(v) } } })} options=${[['0', 'Otomatis'], ['3', '3 bulan'], ['6', '6 bulan'], ['9', '9 bulan'], ['12', '12 bulan']]}/><p className="small muted" style=${{ marginTop: 8 }}>Otomatis: 3, 6, atau 9 bulan menurut stabilitas pendapatan, ditambah 3 bila ada tanggungan (maksimal 12).</p><//></div>
      ${dep && h`<${Deposit} title="Setor dana darurat" link=${{ kind: 'darurat' }} category="darurat" note="Setoran dana darurat" dispatch=${dispatch} toast=${toast} onClose=${() => setDep(false)}/>`}</div>`;
  };

  const ItemModal = ({ title, init, Fields, onSave, onClose, check }) => { const [v, setV] = useState(init), [err, setErr] = useState('');
    return h`<${Modal} title=${title} onClose=${onClose}><div className="stack"><${Fields} d=${v} g=${v} up=${(k, x) => { setErr(''); setV(y => ({ ...y, [k]: x })); }}/>${err && h`<${Note} kind="bad">${err}<//>`}<button className="btn primary" onClick=${() => { const e = check(v); if (e) return setErr(e); onSave(v); onClose(); }}>Simpan</button></div><//>`; };

  Pages.tujuan = ({ s, al, dispatch, toast }) => {
    const [edit, setEdit] = useState(null), [dep, setDep] = useState(null), [del, setDel] = useState(null);
    const p = s.profile, save = goals => { dispatch({ type: 'profile', patch: { goals } }); toast('Tujuan disimpan. Alokasi dihitung ulang.'); };
    return h`<div className="stack"><${Head} title="Tujuan Finansial"><button className="btn primary" onClick=${() => setEdit(X.newGoal())}>Buat tujuan</button><//>
      ${!p.goals.length && h`<${Panel}><${Empty} title="Belum ada tujuan">Tentukan nominal dan tenggat, lalu setoran bulanannya dihitung.<//><//>`}
      <div className="grid g2">${p.goals.map(g => { const pl = E.goalPlan(g), got = (al.goals.find(x => x.id === g.id) || { allocated: 0 }).allocated; return h`<${Panel} key=${g.id} title=${g.name} action=${h`<span className="small muted">${bln(g.deadline)}</span>`}>
        <${Bar} value=${g.saved} max=${g.target} tone="future" label=${'Progres ' + g.name}/><p style=${{ margin: '8px 0' }}>${R(g.saved)} dari ${R(g.target)} (${pl.progress.toFixed(0)}%)</p>
        ${pl.remaining === 0 ? h`<${Note} kind="ok">Target tercapai.<//>` : pl.overdue ? h`<${Note} kind="bad">Tenggat sudah lewat atau jatuh bulan ini. Perbarui tenggatnya.<//>` : h`<p>Perlu <strong>${R(pl.required)}</strong> per bulan selama ${pl.months} bulan. Saat ini dialokasikan ${R(got)}.</p>${got < pl.required && h`<${Note} kind="warn">Belum realistis: dengan ${got ? R(got) + ' per bulan butuh ' + Math.ceil(pl.remaining / got) + ' bulan.' : 'kapasitas sekarang belum ada dana untuk tujuan ini.'}<//>`}`}
        <div className="row" style=${{ marginTop: 12 }}><button className="btn sm primary" disabled=${!pl.remaining} onClick=${() => setDep(g)}>Setor</button><button className="btn sm" onClick=${() => setEdit(g)}>Ubah</button><button className="btn sm danger" onClick=${() => setDel(g)}>Hapus</button></div><//>`; })}</div>
      ${edit && h`<${ItemModal} title="Tujuan" init=${edit} Fields=${X.GoalFields} onClose=${() => setEdit(null)} check=${v => !v.name.trim() ? 'Beri nama tujuan.' : !E.int(v.target) ? 'Isi nominal target.' : !v.deadline ? 'Pilih tenggat.' : null} onSave=${v => { const g = { ...v, target: E.int(v.target), saved: E.int(v.saved) }; save(p.goals.some(x => x.id === g.id) ? p.goals.map(x => x.id === g.id ? g : x) : [...p.goals, g]); }}/>`}
      ${dep && h`<${Deposit} title=${'Setor untuk ' + dep.name} link=${{ kind: 'tujuan', ref: dep.id }} category="tujuan" note=${'Setoran ' + dep.name} max=${E.goalPlan(dep).remaining} dispatch=${dispatch} toast=${toast} onClose=${() => setDep(null)}/>`}
      ${del && h`<${Confirm} title="Hapus tujuan?" body=${del.name + ' akan dihapus. Transaksi setorannya tetap tercatat.'} yes="Hapus tujuan" onYes=${() => save(p.goals.filter(x => x.id !== del.id))} onClose=${() => setDel(null)}/>`}</div>`;
  };

  Pages.utang = ({ s, al, dispatch, toast }) => {
    const [edit, setEdit] = useState(null), [del, setDel] = useState(null), [pay, setPay] = useState(null), [extra, setExtra] = useState(Math.max(0, al.alloc.utang - E.minDebt(s.profile)) || 200000);
    const p = s.profile, live = p.debts.filter(d => d.balance > 0), total = E.sum(live.map(d => d.balance));
    const save = debts => { dispatch({ type: 'profile', patch: { debts } }); toast('Utang disimpan. Rekomendasi dihitung ulang.'); };
    const sims = [['Bayar minimum saja', 'minimum', 0], ['Snowball', 'snowball', E.int(extra)], ['Avalanche', 'avalanche', E.int(extra)], ['Hybrid', 'hybrid', E.int(extra)]].map(([l, st, x]) => [l, E.payoff(p.debts, x, st)]);
    const n = new Date();
    return h`<div className="stack"><${Head} title="Utang"><button className="btn primary" onClick=${() => setEdit(X.newDebt())}>Tambah utang</button><//>
      <${Panel}><${Stats} items=${[['Total kewajiban', R(total), total ? 'bad' : ''], ['Cicilan minimum', R(E.minDebt(p))], ['Bunga bulan ini', R(E.sum(live.map(d => E.monthInterest(d.balance, d.rate))))], ['Porsi pendapatan', E.dec(E.pct(E.minDebt(p), al.income)) + '%']]}/><//>
      <${Panel} title="Daftar utang">${p.debts.length ? h`<div>${p.debts.map(d => { const due = d.dueDay - n.getDate(); const interest = E.monthInterest(d.balance, d.rate); return h`<div key=${d.id} style=${{ padding: '12px 0', borderBottom: '1px solid var(--line)' }} className="stack">
        <div className="row between"><div><strong>${d.name}</strong><div className="small muted">Bunga ${d.rate}%/tahun · minimum ${R(d.minPayment)} · jatuh tempo tanggal ${d.dueDay}</div></div><strong>${R(d.balance)}</strong></div>
        ${d.balance === 0 ? h`<span className="tag good">Lunas</span>` : d.minPayment <= interest ? h`<${Note} kind="bad">Cicilan minimum tidak menutup bunga ${R(interest)} per bulan. Utang akan terus membesar.<//>` : due >= 0 && due <= 7 && h`<span className="tag gold">Jatuh tempo ${due === 0 ? 'hari ini' : due + ' hari lagi'}</span>`}
        <div className="row"><button className="btn sm primary" disabled=${!d.balance} onClick=${() => setPay(d)}>Bayar</button><button className="btn sm" onClick=${() => setEdit(d)}>Ubah</button><button className="btn sm danger" onClick=${() => setDel(d)}>Hapus</button></div></div>`; })}</div>` : h`<${Empty} title="Tidak ada utang tercatat">Simulasi pelunasan muncul setelah Anda menambahkan utang.<//>`}<//>
      ${live.length > 0 && h`<${Panel} title="Simulasi pelunasan"><div className="fields"><${MoneyField} label="Dana ekstra per bulan" value=${extra} onChange=${setExtra}/></div>
        <div className="scroll"><table><thead><tr><th>Strategi</th><th>Urutan</th><th className="num">Bulan</th><th className="num">Total bunga</th></tr></thead><tbody>${sims.map(([l, r]) => h`<tr key=${l}><td>${l}</td><td className="small">${l.startsWith('Bayar') ? '—' : r.order.join(' → ')}</td><td className="num">${r.finished ? r.months : 'tidak lunas'}</td><td className="num">${r.finished ? R(r.interest) : '—'}</td></tr>`)}</tbody></table></div>
        <${LineChart} label="Sisa utang per bulan" series=${(() => { const sb = sims[1][1].timeline.slice(0, 121), av = sims[2][1].timeline.slice(0, 121), len = Math.max(sb.length, av.length); const pad = a => Array.from({ length: len }, (_, i) => a[i] ?? 0); return [{ name: 'Snowball', color: 'var(--gold)', values: pad(sb) }, { name: 'Avalanche', color: 'var(--brand)', dash: '6 4', values: pad(av) }]; })()}/>
        <p className="small muted">Bunga dihitung bulanan dari sisa pokok (metode efektif). Denda dan biaya pelunasan dipercepat tidak dihitung.</p><//>`}
      ${edit && h`<${ItemModal} title="Utang" init=${edit} Fields=${X.DebtFields} onClose=${() => setEdit(null)} check=${v => !v.name.trim() ? 'Beri nama utang.' : !E.int(v.balance) && !p.debts.some(x => x.id === v.id) ? 'Isi sisa pokok.' : !E.int(v.minPayment) ? 'Isi cicilan minimum.' : null} onSave=${v => { const d = { ...v, balance: E.int(v.balance), minPayment: E.int(v.minPayment), rate: Number(v.rate) || 0, dueDay: Math.max(1, Math.min(31, E.int(v.dueDay) || 1)) }; save(p.debts.some(x => x.id === d.id) ? p.debts.map(x => x.id === d.id ? d : x) : [...p.debts, d]); }}/>`}
      ${pay && h`<${PayModal} d=${pay} dispatch=${dispatch} toast=${toast} onClose=${() => setPay(null)}/>`}
      ${del && h`<${Confirm} title="Hapus utang?" body=${del.name + ' akan dihapus dari daftar. Riwayat pembayaran tetap ada.'} yes="Hapus utang" onYes=${() => save(p.debts.filter(x => x.id !== del.id))} onClose=${() => setDel(null)}/>`}</div>`;
  };
  const PayModal = ({ d, dispatch, toast, onClose }) => {
    const interest = E.monthInterest(d.balance, d.rate), [v, setV] = useState(Math.min(d.minPayment, d.balance + interest)), [err, setErr] = useState(''), [withInt, setWith] = useState(true);
    const i = withInt ? interest : 0, max = d.balance + i, principal = E.int(v) - i;
    return h`<${Modal} title=${'Bayar ' + d.name} onClose=${onClose}><form className="stack" onSubmit=${e => { e.preventDefault(); const n = E.int(v); if (!n) return setErr('Isi nominal.'); if (n > max) return setErr('Maksimal ' + R(max) + '.'); dispatch({ type: 'addTx', tx: { date: today(), type: 'keluar', category: 'utang', amount: n, note: 'Bayar ' + d.name, link: { kind: 'utang', ref: d.id, delta: n - i } } }); toast('Pembayaran dicatat.'); onClose(); }}>
      <${MoneyField} label="Nominal pembayaran" value=${v} onChange=${x => { setErr(''); setV(x); }} error=${err}/>
      <label className="row"><input type="checkbox" checked=${withInt} onChange=${e => setWith(e.target.checked)}/> Termasuk bunga bulan ini (${R(interest)}). Hilangkan centang untuk pembayaran kedua di bulan yang sama.</label>
      <p className="small muted">Pokok ${principal >= 0 ? 'berkurang' : 'bertambah'} ${R(Math.abs(principal))} menjadi ${R(Math.max(0, d.balance - principal))}.</p><button className="btn primary">Catat pembayaran</button></form><//>`;
  };

  Pages.kesehatan = ({ s, al }) => {
    const hs = E.healthScore(s.profile, al);
    return h`<div className="stack"><${Head} title="Kesehatan Finansial" sub="Skor adalah rata-rata berbobot enam indikator. Semua aturannya terbuka."/>
      <div className="hero"><div><div className="muted">Skor Anda</div><div className="big">${hs.score}<span style=${{ fontSize: 20 }}>/100</span></div><div>${hs.band}${hs.capped ? '. Dibatasi maksimal 39 karena ada defisit.' : ''}</div></div><${Bar} value=${hs.score} max=${100} label="Skor kesehatan finansial"/></div>
      <${Panel} title="Indikator"><ul className="ladder">${hs.items.map(i => h`<li key=${i.id}><span><strong>${i.label}</strong> <span className="small muted">bobot ${i.weight}%</span></span><strong className="num">${i.score}/100</strong><${Bar} value=${i.score} max=${100} tone=${i.score >= 70 ? 'future' : i.score >= 40 ? 'flex' : 'over'} label=${i.label}/><span className="small">Nilai Anda: ${i.value}. <span className="muted">${i.rule}.</span></span><span className="small num">+${E.dec(i.score * i.weight / 100)} poin</span>${i.score < 70 && h`<span className="small" style=${{ gridColumn: '1/-1' }}><strong>Perbaikan:</strong> ${i.tip}</span>`}</li>`)}</ul><//></div>`;
  };

  Pages.simulator = ({ s, al }) => {
    const zero = { incomePct: 0, costUp: 0, extraObligation: '', saveTarget: s.profile.savingPlan, extraDebt: '', months: 24 };
    const [v, setV] = useState(zero), up = (k, x) => setV({ ...v, [k]: x });
    const base = E.project(s.profile, {}, v.months), sc = E.project(s.profile, { incomePct: Number(v.incomePct), costUp: Number(v.costUp) || 0, extraObligation: E.int(v.extraObligation), saveTarget: E.int(v.saveTarget), extraDebt: E.int(v.extraDebt) }, v.months);
    const po = r => !s.profile.debts.some(d => d.balance > 0) ? 'tanpa utang' : r.payoffMonth ? 'bulan ke-' + r.payoffMonth : 'belum lunas';
    const rows = [['Pendapatan bulanan', base.income, sc.income], ['Dana darurat', base.last.ef, sc.last.ef], ['Tabungan & investasi', base.last.save, sc.last.save], ['Dana tujuan', base.last.goal, sc.last.goal], ['Sisa utang', base.last.debt, sc.last.debt], ['Kekurangan tak tertutup', base.last.gap, sc.last.gap], ['Posisi bersih', base.last.net, sc.last.net]];
    const slider = (k, label, min, max) => h`<div className="field"><label htmlFor=${'sim-' + k}>${label}: <strong>${v[k] > 0 ? '+' : ''}${v[k]}%</strong></label><input id=${'sim-' + k} type="range" min=${min} max=${max} step="5" value=${v[k]} onChange=${e => up(k, Number(e.target.value))}/></div>`;
    return h`<div className="stack"><${Head} title="Simulator Masa Depan" sub="Bandingkan skenario dengan kondisi sekarang. Data Anda tidak berubah."><button className="btn" onClick=${() => setV(zero)}>Atur ulang</button><//>
      <${Panel} title="Skenario"><div className="fields">${slider('incomePct', 'Perubahan pendapatan', -100, 100)}${slider('costUp', 'Kenaikan biaya hidup', 0, 100)}
        <${MoneyField} label="Kewajiban baru per bulan" value=${v.extraObligation} onChange=${x => up('extraObligation', x)}/><${MoneyField} label="Target tabungan per bulan" value=${v.saveTarget} onChange=${x => up('saveTarget', x)}/><${MoneyField} label="Tambahan pelunasan utang" value=${v.extraDebt} onChange=${x => up('extraDebt', x)} hint="Diambil dari tabungan dan hiburan."/>
        <${Select} label="Rentang waktu" value=${String(v.months)} onChange=${x => up('months', Number(x))} options=${[['12', '1 tahun'], ['24', '2 tahun'], ['60', '5 tahun']]}/></div><//>
      ${sc.points.some(p => p.deficit) && h`<${Note} kind="bad" title="Skenario ini mengalami defisit">Defisit pertama ${R(sc.points.find(p => p.deficit).deficit)} per bulan, ditutup dari dana darurat lalu tabungan.<//>`}
      <${Panel} title=${'Posisi bersih, ' + v.months + ' bulan'}><${LineChart} label="Proyeksi posisi bersih" series=${[{ name: 'Sekarang', color: 'var(--gold)', dash: '6 4', values: base.points.map(p => p.net) }, { name: 'Skenario', color: 'var(--brand)', values: sc.points.map(p => p.net) }]}/>
        <div className="scroll"><table><thead><tr><th>Di akhir periode</th><th className="num">Sekarang</th><th className="num">Skenario</th><th className="num">Selisih</th></tr></thead><tbody>${rows.map(([l, a, b]) => h`<tr key=${l}><td>${l}</td><td className="num">${R(a)}</td><td className="num">${R(b)}</td><td className="num">${b - a > 0 ? '+' : ''}${R(b - a)}</td></tr>`)}<tr><td>Utang lunas</td><td className="num">${po(base)}</td><td className="num">${po(sc)}</td><td></td></tr></tbody></table></div>
        <p className="small muted">Asumsi: tanpa imbal hasil investasi dan inflasi otomatis; pendapatan dan biaya tetap sepanjang periode.</p><//></div>`;
  };

  /* ---------- ASISTEN ---------- */
  const summary = (s, al, month) => {
    const p = s.profile, hs = E.healthScore(p, al), ef = E.emergency(p, al.alloc.darurat);
    const lab = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [catLabel(k), R(v)]));
    return { nama: p.name, jenis: p.type, pendapatanBulanan: R(al.income), saldo: R(E.balance(s)), kewajibanMinimum: R(al.mandatory), defisit: R(al.deficit), alokasi: lab(al.alloc), terpakaiBulanIni: lab(month.byCat), pemasukanBulanIni: R(month.masuk), pengeluaranBulanIni: R(month.keluar),
      danaDarurat: { terkumpul: R(ef.have), target: R(ef.amount), bulanTertutup: E.dec(ef.coverage), estimasiBulan: ef.eta }, tabungan: R(p.savings), utang: p.debts.map(d => ({ nama: d.name, sisa: R(d.balance), bungaPersenPerTahun: d.rate, minimum: R(d.minPayment) })),
      tujuan: p.goals.map(g => ({ nama: g.name, target: R(g.target), terkumpul: R(g.saved), tenggat: g.deadline, perluPerBulan: R(E.goalPlan(g).required) })), skor: { nilai: hs.score, kategori: hs.band, indikator: hs.items.map(i => [i.label, i.score, i.value]) } };
  };
  /* Setiap nominal dalam jawaban harus ada di data mesin. */
  const amounts = t => (t.match(/Rp\s?\d[\d.]*(?:,\d+)?(?:\s?(?:ribu|rb|juta|jt|miliar))?/gi) || []).map(x => x.replace(/\.+$/, ''));
  const value = x => { const m = x.match(/Rp\s?([\d.]+(?:,\d+)?)\s?(ribu|rb|juta|jt|miliar)?/i); const n = Number(m[1].replace(/\./g, '').replace(',', '.')); return Math.round(n * ({ ribu: 1e3, rb: 1e3, juta: 1e6, jt: 1e6, miliar: 1e9 }[(m[2] || '').toLowerCase()] || 1)); };
  const unverified = (answer, grounds) => { const ok = new Set(amounts(grounds).map(value)); return [...new Set(amounts(answer).filter(x => value(x) !== 0 && !ok.has(value(x))))]; };

  function ruleAnswer(q, s, al) {
    const p = s.profile, t = q.toLowerCase(), hs = E.healthScore(p, al);
    const m = t.match(/(\d+(?:[.,]\d+)*)\s*(juta|jt|ribu|rb)?/);
    if (/turun|naik|jadi|kalau|jika|banding|skenario/.test(t) && m) {
      let n = m[2] ? Number(m[1].replace(',', '.')) * (/j/.test(m[2]) ? 1e6 : 1e3) : Number(m[1].replace(/\D/g, ''));
      if (n >= 1000) { const r = E.reallocate(p, { income: n }); return `Jika pendapatan menjadi ${R(n)} (sekarang ${R(al.income)}):\n` + (r.after.deficit ? `Defisit ${R(r.after.deficit)} per bulan.\n` : 'Kewajiban minimum tetap tertutup.\n') + r.affected.map(x => `• ${x.label}: ${R(x.before)} → ${R(x.after)}`).join('\n'); }
    }
    if (/utang|cicil/.test(t)) { if (!p.debts.some(d => d.balance > 0)) return 'Tidak ada utang yang tercatat.'; const x = Math.max(0, al.alloc.utang - E.minDebt(p)); const a = E.payoff(p.debts, x, 'avalanche'), b = E.payoff(p.debts, x, 'snowball'); return `Total utang ${R(E.sum(p.debts.map(d => d.balance)))}, cicilan minimum ${R(E.minDebt(p))}.\nDengan dana ekstra ${R(x)}: Avalanche ${a.finished ? a.months + ' bulan, bunga ' + R(a.interest) : 'belum lunas'}; Snowball ${b.finished ? b.months + ' bulan, bunga ' + R(b.interest) : 'belum lunas'}.`; }
    if (/darurat/.test(t)) { const e = E.emergency(p, al.alloc.darurat); return `Dana darurat ${R(e.have)} dari target ${R(e.amount)} (${e.months} bulan). ${e.gap === 0 ? 'Sudah tercapai.' : e.eta ? `Dengan ${R(al.alloc.darurat)} per bulan, sekitar ${e.eta} bulan lagi.` : 'Saat ini belum ada ruang untuk menyetor.'}`; }
    if (/skor|sehat|kondisi/.test(t)) { const w = [...hs.items].sort((a, b) => a.score - b.score).slice(0, 2); return `Skor Anda ${hs.score}/100 (${hs.band}). Paling lemah: ${w.map(i => i.label + ' ' + i.score).join(', ')}.\n${w.map(i => '• ' + i.tip).join('\n')}`; }
    if (/hemat|kurangi|boros/.test(t)) return `Kurangi pos fleksibel lebih dulu. Hiburan dianggarkan ${R(al.alloc.hiburan)}. Kewajiban minimum ${R(al.mandatory)} sebaiknya tidak disentuh.`;
    return `Pendapatan ${R(al.income)}, kewajiban minimum ${R(al.mandatory)}${al.deficit ? `, defisit ${R(al.deficit)}` : ''}. Saldo ${R(E.balance(s))}. Skor ${hs.score}/100.\nTanyakan tentang utang, dana darurat, skor, penghematan, atau "kalau pendapatan jadi 3 juta".`;
  }

  Pages.asisten = ({ s, al, month, dispatch }) => {
    const [q, setQ] = useState(''), [busy, setBusy] = useState(false), [stream, setStream] = useState(''), [sampler, setSampler] = useState(undefined);
    const ctl = useRef(null), end = useRef(null);
    useEffect(() => { let on = true; Promise.resolve(window.claude?.use ? window.claude.use('sample') : null).then(x => on && setSampler(() => x || null), () => on && setSampler(null)); return () => { on = false; ctl.current && ctl.current.abort(); }; }, []);
    useEffect(() => { const b = end.current; if (b) b.scrollTop = b.scrollHeight; }, [s.chat.length, stream]);
    const ask = async text => {
      text = text.trim(); if (!text || busy) return;
      const history = [...s.chat, { role: 'user', content: text }]; dispatch({ type: 'chat', chat: history }); setQ('');
      const fallback = why => dispatch({ type: 'chat', chat: [...history, { role: 'assistant', content: ruleAnswer(text, s, al), source: 'aturan', why }] });
      if (!sampler) return fallback(sampler === null ? 'Claude tidak tersedia di tampilan ini.' : 'Claude belum siap.');
      setBusy(true); setStream(''); ctl.current = new AbortController();
      let grounds = JSON.stringify(summary(s, al, month)) + ' ' + history.filter(x => x.role === 'user').map(x => x.content).join(' ');
      const tools = [{ name: 'simulasi_pendapatan', description: 'Hitung ulang alokasi dengan mesin keuangan untuk pendapatan bulanan tertentu (rupiah).', inputSchema: { type: 'object', properties: { pendapatan: { type: 'number' } }, required: ['pendapatan'] },
        execute: ({ pendapatan }) => { const r = E.reallocate(s.profile, { income: pendapatan }); const out = { pendapatan: R(r.after.income), defisit: R(r.after.deficit), pos: r.rows.filter(x => x.before || x.after).map(x => ({ pos: x.label, sebelum: R(x.before), sesudah: R(x.after), selisih: R(Math.abs(x.delta)) })) }; grounds += JSON.stringify(out); return out; } }];
      const rules = 'Anda asisten keuangan pribadi di aplikasi Personal Finance Intelligence. Jawab dalam bahasa Indonesia, ringkas (maksimal 180 kata), teks biasa tanpa markdown. Semua nominal HARUS disalin persis dari DATA atau hasil alat simulasi_pendapatan; jangan menghitung atau memperkirakan sendiri. Jika angka yang dibutuhkan tidak ada, katakan tidak tersedia. Jangan merekomendasikan produk investasi tertentu.\nDATA: ' + JSON.stringify(summary(s, al, month));
      const msgs = history.slice(-8).map(x => ({ role: x.role, content: x.content }));
      msgs[0] = { role: 'user', content: msgs[0].role === 'user' ? msgs[0].content : '(lanjutan percakapan)' };
      msgs[msgs.length - 1] = { role: 'user', content: rules + '\n\nPERTANYAAN: ' + text };
      try {
        const res = await sampler(msgs, { tools, cache: false, signal: ctl.current.signal, onText: ({ text }) => setStream(text) });
        dispatch({ type: 'chat', chat: [...history, { role: 'assistant', content: res.text, source: 'claude', flags: unverified(res.text, grounds) }] });
      } catch (e) {
        if (e && e.code === 'not_granted') setSampler(null);
        fallback(e && e.code === 'rate_limited' ? 'Batas pemakaian tercapai, coba lagi nanti.' : 'Claude tidak dapat menjawab saat ini.');
      } finally { setBusy(false); setStream(''); }
    };
    const ideas = ['Bagaimana kondisi keuangan saya?', 'Bandingkan kalau pendapatan jadi 3 juta', 'Utang mana yang dilunasi dulu?', 'Kapan dana darurat saya tercapai?'];
    return h`<div className="stack"><${Head} title="Asisten AI" sub="Mesin keuangan yang menghitung; asisten menjelaskan.">${s.chat.length > 0 && h`<button className="btn" disabled=${busy} onClick=${() => dispatch({ type: 'chat', chat: [] })}>Hapus percakapan</button>`}<//>
      <${Note} kind=${sampler === null ? 'warn' : ''}>${sampler ? 'Dijawab oleh Claude. Saat Anda bertanya, ringkasan data keuangan di aplikasi ini dikirim ke Claude, memakai kuota akun Anda.' : sampler === null ? 'Claude tidak tersedia di tampilan ini. Jawaban berasal dari aturan bawaan, bukan AI.' : 'Menyiapkan asisten…'}<//>
      <${Panel}>${s.chat.length === 0 && !busy && h`<${Empty} title="Tanyakan kondisi uang Anda">Pilih contoh di bawah atau tulis pertanyaan sendiri.<//>`}
        <div className="chat" ref=${end} aria-live="polite">${s.chat.map((c, i) => h`<div key=${i} className=${'msg ' + c.role}>${c.content}${c.role === 'assistant' && h`<div className="small muted" style=${{ marginTop: 6 }}>${c.source === 'claude' ? (c.flags?.length ? 'Claude. Periksa: nominal ' + c.flags.join(', ') + ' tidak ada di hasil mesin.' : 'Claude. Semua nominal cocok dengan data mesin.') : 'Aturan bawaan. ' + (c.why || '')}</div>`}</div>`)}
        ${busy && h`<div className="msg assistant">${stream || h`<div className="skeleton" style=${{ width: 180 }} aria-label="Menyusun jawaban"></div>`}</div>`}</div>
        <div className="chips" style=${{ margin: '12px 0' }}>${ideas.map(t => h`<button key=${t} className="chip" disabled=${busy} onClick=${() => ask(t)}>${t}</button>`)}</div>
        <form className="row" style=${{ flexWrap: 'nowrap' }} onSubmit=${e => { e.preventDefault(); ask(q); }}><input aria-label="Pertanyaan" value=${q} maxLength="400" placeholder="Tulis pertanyaan" onChange=${e => setQ(e.target.value)}/>${busy ? h`<button type="button" className="btn" onClick=${() => ctl.current.abort()}>Berhenti</button>` : h`<button className="btn primary" disabled=${!q.trim()}>Kirim</button>`}</form><//></div>`;
  };

  Pages.profil = ({ s, dispatch, toast }) => {
    const [p, setP] = useState(() => JSON.parse(JSON.stringify(s.profile))), [err, setErr] = useState('');
    const set = patch => { setErr(''); setP(x => ({ ...x, ...patch })); };
    const save = () => { const q = X.clean(p); if (!q.incomes.length) return setErr('Minimal satu sumber pendapatan dengan nominal.'); q.debts = s.profile.debts; q.goals = s.profile.goals; dispatch({ type: 'profile', patch: q }); setP(q); toast('Profil disimpan. Seluruh rencana dihitung ulang.'); };
    return h`<div className="stack"><${Head} title="Profil Finansial" sub="Dasar semua rekomendasi. Utang dan tujuan diubah di menunya masing-masing."><button className="btn primary" onClick=${save}>Simpan profil</button><//>
      <${Panel} title="Tentang Anda"><${X.AboutFields} p=${p} set=${set}/><//>
      <${Panel} title="Pendapatan"><div className="stack"><${X.IncomeEditor} p=${p} set=${set}/><${X.StabilityField} p=${p} set=${set}/></div><//>
      <${Panel} title="Biaya hidup"><${X.ExpenseEditor} p=${p} set=${set}/><//>
      <${Panel} title="Dana dan niat bulanan"><${X.FundFields} p=${p} set=${set}/><//>
      <${Panel} title="Preferensi"><${X.PrefFields} p=${p} set=${set}/><//>
      ${err && h`<${Note} kind="bad">${err}<//>`}<div><button className="btn primary" onClick=${save}>Simpan profil</button></div></div>`;
  };

  Pages.pengaturan = ({ s, dispatch, toast, theme, setTheme, persisted }) => {
    const [dl, setDl] = useState(null), [confirm, setConfirm] = useState(null), [err, setErr] = useState('');
    useEffect(() => { let on = true; Promise.resolve(window.claude?.use ? window.claude.use('downloads') : null).then(x => on && setDl(x), () => {}); return () => { on = false; }; }, []);
    const json = JSON.stringify(s);
    const csv = () => '\uFEFFtanggal,jenis,kategori,nominal,catatan\n' + s.tx.map(t => [t.date, t.type, catLabel(t.category), t.amount, '"' + String(t.note || '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""') + '"'].join(',')).join('\n');
    const exportAs = async (filename, data) => { try { if (dl) await dl.save({ filename, data }); else { await navigator.clipboard.writeText(data); toast('Disalin ke papan klip.'); } } catch (e) { toast('Ekspor dibatalkan atau tidak diizinkan.'); } };
    const importFile = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { if (f.size > 3e6) throw 0; const st = JSON.parse(await f.text()); if (!S.validState(st) || !st.onboarded) throw 0; setErr(''); setConfirm({ title: 'Ganti data dengan isi berkas?', body: 'Data saat ini akan tertimpa.', yes: 'Impor data', run: () => { dispatch({ type: 'load', state: { ...S.empty(), ...st } }); toast('Data diimpor.'); } }); } catch (x) { setErr('Berkas tidak dikenali. Gunakan cadangan JSON dari aplikasi ini.'); } };
    return h`<div className="stack"><${Head} title="Pengaturan"/>
      <${Panel} title="Tampilan"><${Chips} label="Tema" value=${theme} onChange=${setTheme} options=${[['auto', 'Ikuti perangkat'], ['light', 'Terang'], ['dark', 'Gelap']]}/><//>
      <${Panel} title="Data Anda"><div className="stack"><p>${persisted ? 'Data tersimpan di browser ini saja. Tidak ada basis data server, akun, atau sambungan bank. Menghapus data browser akan menghapusnya.' : 'Browser ini menolak penyimpanan. Data hilang saat halaman ditutup.'}</p>
        <div className="row"><button className="btn" onClick=${() => exportAs('pfi-cadangan.json', json)}>${dl ? 'Unduh cadangan JSON' : 'Salin cadangan JSON'}</button><button className="btn" onClick=${() => exportAs('pfi-transaksi.csv', csv())}>${dl ? 'Unduh transaksi CSV' : 'Salin transaksi CSV'}</button></div>
        <${Field} label="Pulihkan dari cadangan JSON"><input type="file" accept=".json,application/json" onChange=${importFile}/><//>${err && h`<${Note} kind="bad">${err}<//>`}</div><//>
      <${Panel} title="Data contoh"><div className="row">${Object.entries(S.PERSONAS).map(([k, v]) => h`<button key=${k} className="btn" onClick=${() => setConfirm({ title: 'Muat ' + v.label + '?', body: 'Data saat ini akan diganti data contoh.', yes: 'Ganti data', run: () => { dispatch({ type: 'load', state: S.fromProfile(v.make(new Date()), true) }); toast('Data contoh dimuat.'); } })}>${v.label}</button>`)}</div><//>
      <${Panel} title="Mulai dari awal"><button className="btn danger" onClick=${() => setConfirm({ title: 'Hapus semua data?', body: 'Profil, transaksi, dan tujuan di browser ini dihapus.', yes: 'Hapus semua data', run: () => dispatch({ type: 'reset' }) })}>Hapus semua data</button><//>
      ${confirm && h`<${Confirm} ...${confirm} onYes=${confirm.run} onClose=${() => setConfirm(null)}/>`}</div>`;
  };
  Pages.ai = { unverified, ruleAnswer };
})();
