/* Komponen UI yang dipakai ulang. Tidak menghitung uang: semua angka datang dari Engine. */
(function () {
  const h = htm.bind(React.createElement);
  const { useState, useEffect, useRef, useId } = React;
  const E = window.Engine, R = E.rupiah;

  const ICONS = { home: 'M3 11 12 4l9 7v9h-6v-6H9v6H3z', wallet: 'M3 6h15v3h3v11H3zM16 14h2', split: 'M12 3v6M5 21v-5l7-7 7 7v5', adapt: 'M4 8h13l-3-3M20 16H7l3 3', list: 'M8 6h12M8 12h12M8 18h12M4 6h0M4 12h0M4 18h0', plan: 'M4 4h16v16H4zM4 10h16M10 10v10', gauge: 'M4 17a8 8 0 1 1 16 0M12 17l4-5', shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z', target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', debt: 'M3 7h18v10H3zM3 11h18', heart: 'M3 12h4l3-7 4 14 3-7h4', sim: 'M4 20V4M4 20h16M7 15l4-4 3 2 5-6', chat: 'M4 5h16v11H9l-5 4z', user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM5 20c1-4 13-4 14 0', gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3M6 6l2 2M16 16l2 2M18 6l-2 2M8 16l-2 2', menu: 'M4 7h16M4 12h16M4 17h16' };
  const Icon = ({ name, size = 18 }) => h`<svg width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d=${ICONS[name]}/></svg>`;

  const Panel = ({ title, action, children, className = '' }) => h`<section className=${'panel ' + className}>${title && h`<header><h2>${title}</h2>${action}</header>`}${children}</section>`;
  const Head = ({ title, sub, children }) => h`<div className="pagehead"><div><h1>${title}</h1>${sub && h`<p className="muted">${sub}</p>`}</div><div className="row">${children}</div></div>`;
  const Note = ({ kind = '', title, children }) => h`<div className=${'note ' + kind} role=${kind === 'bad' ? 'alert' : null}>${title && h`<strong>${title}</strong>`}<div>${children}</div></div>`;
  const Stats = ({ items }) => h`<dl className="stats">${items.map(([k, v, c]) => h`<div className="stat" key=${k}><dt>${k}</dt><dd className=${c || ''}>${v}</dd></div>`)}</dl>`;
  const Bar = ({ value, max, tone = '', short, label }) => { const w = Math.max(0, Math.min(100, E.pct(value, max))); return h`<span className=${'bar' + (short ? ' short' : '')} role="progressbar" aria-label=${label} aria-valuemin="0" aria-valuemax="100" aria-valuenow=${Math.round(w)}><i className=${tone} style=${{ width: w + '%' }}></i></span>`; };
  const Empty = ({ title, children, action }) => h`<div className="empty"><h3>${title}</h3><p className="muted">${children}</p>${action}</div>`;

  function Field({ label, hint, error, children }) {
    const id = useId();
    return h`<div className="field"><label htmlFor=${id}>${label}</label>${React.cloneElement(children, { id })}${hint && h`<small>${hint}</small>`}${error && h`<span className="err" role="alert">${error}</span>`}</div>`;
  }
  /* Input Rupiah: hanya digit, ditampilkan dengan titik ribuan, batas 10 triliun. */
  const Money = ({ value, onChange, id, ...rest }) => h`<div className="money"><span aria-hidden="true">Rp</span><input id=${id} inputMode="numeric" autoComplete="off" value=${value === '' || value == null ? '' : String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} placeholder="0" onChange=${e => { const d = e.target.value.replace(/\D/g, '').slice(0, 13); onChange(d === '' ? '' : Number(d)); }} ...${rest}/></div>`;
  const MoneyField = ({ label, hint, error, ...p }) => { const id = useId(); return h`<div className="field"><label htmlFor=${id}>${label}</label><${Money} id=${id} ...${p}/>${hint && h`<small>${hint}</small>`}${error && h`<span className="err" role="alert">${error}</span>`}</div>`; };
  const NumField = ({ label, value, onChange, hint, min = 0, max }) => h`<${Field} label=${label} hint=${hint}><input type="number" min=${min} max=${max} step="any" value=${value ?? ''} onChange=${e => onChange(e.target.value === '' ? '' : Math.max(min, Math.min(max ?? 1e9, Number(e.target.value))))}/><//>`;
  const Select = ({ label, value, onChange, options, hint }) => h`<${Field} label=${label} hint=${hint}><select value=${value} onChange=${e => onChange(e.target.value)}>${options.map(([v, l]) => h`<option key=${v} value=${v}>${l}</option>`)}</select><//>`;
  const Chips = ({ label, value, onChange, options }) => h`<div className="chips" role="group" aria-label=${label}>${options.map(([v, l]) => h`<button type="button" key=${v} className="chip" aria-pressed=${value === v} onClick=${() => onChange(v)}>${l}</button>`)}</div>`;

  function Modal({ title, onClose, children, className = '' }) {
    const ref = useRef(null), close = useRef(onClose); close.current = onClose;
    useEffect(() => {
      const prev = document.activeElement, box = ref.current;
      const first = box.querySelector('input,select,textarea') || box.querySelector('button,a'); first && first.focus();
      const key = e => {
        if (e.key === 'Escape') close.current();
        if (e.key === 'Tab') { const f = [...box.querySelectorAll('a,button,input,select,textarea')].filter(x => !x.disabled); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
      };
      document.addEventListener('keydown', key);
      return () => { document.removeEventListener('keydown', key); prev && prev.focus && prev.focus(); };
    }, []);
    return h`<div className="overlay" onMouseDown=${e => e.target === e.currentTarget && onClose()}><div ref=${ref} className=${'modal ' + className} role="dialog" aria-modal="true" aria-label=${title}><div className="row between" style=${{ marginBottom: 12 }}><h2>${title}</h2><button className="btn sm" onClick=${onClose}>Tutup</button></div>${children}</div></div>`;
  }
  const Confirm = ({ title, body, yes, onYes, onClose }) => h`<${Modal} title=${title} onClose=${onClose}><p>${body}</p><div className="row" style=${{ marginTop: 16 }}><button className="btn danger" onClick=${() => { onYes(); onClose(); }}>${yes}</button><button className="btn" onClick=${onClose}>Batal</button></div><//>`;

  /* Tangga prioritas: urutan = urutan pendanaan mesin. */
  function Ladder({ al, spent }) {
    const max = Math.max(al.income, 1);
    return h`<ul className="ladder">${E.CATS.map(c => {
      const v = al.alloc[c.id], miss = al.shortfall[c.id], used = spent && spent[c.id] || 0;
      if (!v && !miss && !used) return null;
      const tone = c.group === 'masa depan' ? 'future' : c.group === 'fleksibel' ? 'flex' : '';
      const saving = c.group === 'masa depan' || c.id === 'utang';
      return h`<li key=${c.id}><span>${c.label} ${miss ? h`<span className="tag bad">kurang ${R(miss)}</span>` : null}</span><strong className="num">${R(v)}</strong>
        ${spent ? h`<${Bar} value=${used} max=${v || used} tone=${used > v && !saving ? 'over' : tone} label=${'Terpakai ' + c.label}/><span className="small muted">${saving ? 'Disetor' : 'Terpakai'} ${R(used)}</span><span className="small muted num">${used > v ? (saving ? 'lebih ' : 'lewat ') + R(used - v) : 'sisa ' + R(v - used)}</span>`
          : miss ? h`<span className="bar short" role="img" aria-label=${c.label + ' tidak tercukupi'}><i style=${{ width: E.pct(v, v + miss) + '%' }}></i></span>`
          : h`<${Bar} value=${v} max=${max} tone=${tone} label=${c.label}/>`}</li>`;
    })}</ul>`;
  }

  function CashChart({ data }) {
    const [table, setTable] = useState(false);
    const max = Math.max(1, ...data.map(d => Math.max(d.masuk, d.keluar)));
    const short = n => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',') + ' jt' : Math.round(n / 1e3) + ' rb';
    if (!data.some(d => d.masuk || d.keluar)) return h`<${Empty} title="Belum ada arus kas">Grafik muncul setelah Anda mencatat transaksi.<//>`;
    return h`<div><div className="row between"><div className="legend"><span><i style=${{ background: 'var(--brand)' }}></i>Masuk</span><span><i style=${{ background: 'var(--gold)' }}></i>Keluar</span></div><button className="btn link small" onClick=${() => setTable(!table)}>${table ? 'Lihat grafik' : 'Lihat tabel'}</button></div>
    ${table ? h`<div className="scroll"><table><thead><tr><th>Bulan</th><th className="num">Masuk</th><th className="num">Keluar</th><th className="num">Selisih</th></tr></thead><tbody>${data.map(d => h`<tr key=${d.ym}><td>${d.label}</td><td className="num">${R(d.masuk)}</td><td className="num">${R(d.keluar)}</td><td className="num">${R(d.masuk - d.keluar)}</td></tr>`)}</tbody></table></div>`
      : h`<svg className="chart" viewBox="0 0 520 200" role="img" aria-label="Grafik arus kas enam bulan">
      ${[0, 0.5, 1].map(f => h`<g key=${f}><line x1="48" x2="520" y1=${170 - f * 150} y2=${170 - f * 150} stroke="var(--line)"/><text x="42" y=${174 - f * 150} textAnchor="end">${short(max * f)}</text></g>`)}
      ${data.map((d, i) => { const x = 58 + i * 77; return h`<g key=${d.ym}>${['masuk', 'keluar'].map((k, j) => h`<rect key=${k} x=${x + j * 26} width="22" rx="3" y=${170 - d[k] / max * 150} height=${d[k] / max * 150} fill=${k === 'masuk' ? 'var(--brand)' : 'var(--gold)'}><title>${d.label} ${k}: ${R(d[k])}</title></rect>`)}<text x=${x + 24} y="190" textAnchor="middle">${d.label}</text></g>`; })}</svg>`}</div>`;
  }
  function LineChart({ series, label }) {
    const all = series.flatMap(s => s.values), lo = Math.min(0, ...all), hi = Math.max(1, ...all), n = series[0].values.length;
    const x = i => 56 + (i / Math.max(1, n - 1)) * 456, y = v => 170 - ((v - lo) / (hi - lo)) * 155;
    const short = v => (v < 0 ? '−' : '') + (Math.abs(v) / 1e6).toFixed(Math.abs(v) >= 1e7 ? 0 : 1).replace('.', ',') + ' jt';
    return h`<div><div className="legend">${series.map(s => h`<span key=${s.name}><i style=${{ background: s.color }}></i>${s.name}</span>`)}</div><svg className="chart" style=${{ maxWidth: 640 }} viewBox="0 0 520 195" role="img" aria-label=${label}>
      ${[lo, (lo + hi) / 2, hi].map((v, i) => h`<g key=${i}><line x1="56" x2="512" y1=${y(v)} y2=${y(v)} stroke="var(--line)"/><text x="50" y=${y(v) + 4} textAnchor="end">${short(v)}</text></g>`)}
      ${series.map(s => h`<polyline key=${s.name} fill="none" stroke=${s.color} strokeWidth="2.5" strokeDasharray=${s.dash || null} points=${s.values.map((v, i) => x(i) + ',' + y(v)).join(' ')}/>`)}
      <text x="56" y="190">bulan 1</text><text x="512" y="190" textAnchor="end">bulan ${n}</text></svg></div>`;
  }
  const ResultTable = ({ r }) => h`<div className="stack" style=${{ gap: 8 }}>${r.warn && h`<${Note} kind="warn">${r.warn}<//>`}${r.rows.length > 0 && h`<div className="scroll"><table><thead><tr>${r.head.map((c, i) => h`<th key=${i} className=${i && i === r.head.length - 1 ? 'num' : ''}>${c}</th>`)}</tr></thead><tbody>${r.rows.map((row, i) => h`<tr key=${i}>${row.map((c, j) => h`<td key=${j} className=${j && j === row.length - 1 ? 'num' : ''}>${c}</td>`)}</tr>`)}</tbody></table></div>`}${r.note && h`<p className="small muted">${r.note}</p>`}</div>`;

  const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const tgl = s => { const [y, m, d] = s.split('-').map(Number); return `${d} ${BULAN[m - 1]} ${y}`; };
  const bln = ym => { if (!ym) return '—'; const [y, m] = ym.split('-').map(Number); return `${BULAN[m - 1]} ${y}`; };
  const catLabel = id => id === 'pendapatan' ? 'Pendapatan' : (E.CATS.find(c => c.id === id) || { label: id }).label;

  window.UI = { h, Icon, Panel, Head, Note, Stats, Bar, Empty, Field, Money, MoneyField, NumField, Select, Chips, Modal, Confirm, Ladder, CashChart, LineChart, ResultTable, tgl, bln, catLabel, BULAN };
})();
