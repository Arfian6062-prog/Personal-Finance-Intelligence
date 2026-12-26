/* Kerangka aplikasi: state tunggal, navigasi berbasis hash, modal transaksi, notifikasi. */
(function () {
  const { h, Icon, Modal } = window.UI;
  const { useReducer, useState, useEffect, useCallback } = React;
  const E = window.Engine, S = window.Store, Pages = window.Pages;
  const NAV = [['ringkasan', 'Ringkasan', 'home', 'overview'], ['keuangan', 'Keuangan Saya', 'wallet'], ['alokasi', 'Alokasi Pendapatan', 'split'], ['adaptif', 'Anggaran Adaptif', 'adapt'], ['transaksi', 'Transaksi', 'list'], ['anggaran', 'Perencana Anggaran', 'plan'], ['belanja', 'Kendali Belanja', 'gauge'], ['darurat', 'Dana Darurat', 'shield'], ['tujuan', 'Tujuan Finansial', 'target'], ['utang', 'Utang', 'debt'], ['kesehatan', 'Kesehatan Finansial', 'heart'], ['simulator', 'Simulator', 'sim'], ['asisten', 'Asisten AI', 'chat'], ['profil', 'Profil Finansial', 'user'], ['pengaturan', 'Pengaturan', 'gear']];
  const route = () => { const r = location.hash.slice(1); return NAV.some(n => n[0] === r) ? r : 'ringkasan'; };

  class Boundary extends React.Component {
    constructor(p) { super(p); this.state = { error: null }; }
    static getDerivedStateFromError(error) { return { error }; }
    render() { return this.state.error ? h`<div className="note bad" role="alert"><strong>Halaman ini gagal ditampilkan.</strong>${String(this.state.error.message || this.state.error)} Pilih menu lain, atau hapus data di Pengaturan.</div>` : this.props.children; }
  }

  function App() {
    const [s, dispatch] = useReducer(S.reducer, null, S.load);
    const [page, setPage] = useState(route()), [preset, setPreset] = useState(null), [tx, setTx] = useState(null), [menu, setMenu] = useState(false), [msg, setMsg] = useState(''), [persisted, setPersisted] = useState(true);
    const [theme, setTheme] = useState(() => { try { return localStorage.getItem('pfi.theme') || 'auto'; } catch (e) { return 'auto'; } });
    useEffect(() => { theme === 'auto' ? document.documentElement.removeAttribute('data-theme') : document.documentElement.setAttribute('data-theme', theme); try { localStorage.setItem('pfi.theme', theme); } catch (e) {} }, [theme]);
    useEffect(() => setPersisted(S.save(s)), [s]);
    useEffect(() => { const f = () => { setPage(route()); setMenu(false); window.scrollTo(0, 0); }; window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
    useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 2800); return () => clearTimeout(t); }, [msg]);
    const toast = useCallback(m => setMsg(m), []);
    if (!s.onboarded) return h`<${Pages.Onboarding} dispatch=${dispatch}/>`;

    const al = E.allocate(s.profile), budget = s.budget || al.alloc;
    const month = E.monthTotals(s.tx, E.ymd(new Date()).slice(0, 7));
    const go = (r, value) => { setPreset(value ?? null); if (route() === r) setPage(r); else location.hash = r; };
    const item = NAV.find(n => n[0] === page), Page = Pages[item[3] || item[0]];
    const links = () => NAV.map(([id, label, icon]) => h`<a key=${id} href=${'#' + id} aria-current=${page === id ? 'page' : null} onClick=${() => { setPreset(null); setMenu(false); }}><${Icon} name=${icon}/>${label}</a>`);
    return h`<div className="shell">
      <nav className="side" aria-label="Menu utama"><div className="inner"><div className="brand"><span>Personal Finance Intelligence<small>Understand your money. Control your future.</small></span></div>${links()}</div></nav>
      <main><${Boundary} key=${page}><${Page} s=${s} dispatch=${dispatch} al=${al} budget=${budget} month=${month} go=${go} preset=${preset} openTx=${init => setTx(init || {})} toast=${toast} theme=${theme} setTheme=${setTheme} persisted=${persisted}/><//></main>
      <nav className="bottom" aria-label="Menu ringkas">${[NAV[0], NAV[4], NAV[3], NAV[12]].map(([id, label, icon]) => h`<a key=${id} href=${'#' + id} aria-current=${page === id ? 'page' : null}><${Icon} name=${icon}/>${label.replace('Anggaran ', '')}</a>`)}<button onClick=${() => setMenu(true)} aria-haspopup="dialog"><${Icon} name="menu"/>Menu</button></nav>
      ${menu && h`<${Modal} title="Menu" className="drawer" onClose=${() => setMenu(false)}>${links()}<//>`}
      ${tx && h`<${Pages.TxModal} s=${s} init=${tx} dispatch=${dispatch} toast=${toast} onClose=${() => setTx(null)}/>`}
      ${msg && h`<div className="toast" role="status">${msg}</div>`}</div>`;
  }
  ReactDOM.createRoot(document.getElementById('root')).render(h`<${App}/>`);
})();
