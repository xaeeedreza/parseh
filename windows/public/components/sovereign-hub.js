// --- «مرکز فرمان هم‌تراز پرسه» (Mami, Argo, Direct-DPI, FLUX, Multi-Hop, Smart DNS, Amnezia, Outline, NPV, Proton, Windscribe, FENIX, URnetwork, TG-Proxy, MAE, Onboarding, Pools, Sing-box) ---
// Zero fake booleans: every control invokes a real backend endpoint.

(function () {
  'use strict';

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
  const $ = (id) => document.getElementById(id);
  const toastOk = (m) => { if (window.toast) window.toast(m); };

  const st = {
    tab: 'engines',
    data: null,
    parity: null,
    catalog: [],
    servers: [],
    argoRows: [],
    outlineItems: [],
    npvItems: [],
    warpEndpoints: [],
    mamiMethod: 'auto',
    mhEntry: 'direct',
    mhMiddle: '',
    mhExit: '',
    mhSysProxy: false,
    dnsTarget: 'global',
    dnsProbing: false,
    genericId: 'amnezia',
    genericText: '',
    genericSysProxy: true,
    npvSubUrl: '',
    argoImportText: '',
    tgHost: '',
    tgPort: '443',
    tgDomain: 'cloudflare.com',
    tgResult: null,
    fetchingPools: false,
    connectingFlux: false,
    busy: '',
    sbUri: '',
  };

  function ensureRoot() {
    let root = $('ls-sovereign-hub');
    if (root) return root;
    root = document.createElement('div');
    root.id = 'ls-sovereign-hub';
    root.style.cssText = 'display:none; width:100%; height:100%; min-height:0; flex:1;';
    document.body.appendChild(root);
    return root;
  }

  async function api(url, opts) {
    const r = await fetch(url, Object.assign({ headers: { 'Content-Type': 'application/json' } }, opts || {}));
    const j = await r.json().catch(() => ({ ok: false, error: `HTTP ${r.status}` }));
    if (j.ok === false || !r.ok) throw new Error(j.error || `HTTP ${r.status}`);
    return j;
  }

  async function refresh() {
    try {
      const [s, c, p] = await Promise.all([
        api('/api/sovereign/status'),
        api('/api/pools/catalog'),
        api('/api/parity/state').catch(() => null),
      ]);
      st.data = s;
      st.catalog = c.sources || [];
      if (p) {
        st.parity = p;
        const mh = p.multihop && p.multihop.saved;
        if (mh && !st.mhExit && mh.exit) {
          st.mhEntry = mh.entry || 'direct';
          st.mhMiddle = mh.middle || '';
          st.mhExit = mh.exit || '';
        }
        if (p.saved) {
          if (Array.isArray(p.saved.outlinePool) && !st.outlineItems.length) st.outlineItems = p.saved.outlinePool;
          if (Array.isArray(p.saved.npvItems) && !st.npvItems.length) st.npvItems = p.saved.npvItems;
          if (p.saved.warpEndpoints && Array.isArray(p.saved.warpEndpoints.items) && !st.warpEndpoints.length) {
            st.warpEndpoints = p.saved.warpEndpoints.items;
          }
          if (p.saved.tgproxy && !st.tgResult) st.tgResult = p.saved.tgproxy;
        }
      }
      render();
    } catch (e) { /* panel loads lazily */ }
  }

  const TABS = [
    ['engines', 'ph-fill ph-cpu', 'var(--mv-orange)', 'مرکز موتورها و WARP'],
    ['mami', 'ph-fill ph-shield-star', 'var(--mv-pink)', 'مامی (۶ حالته)'],
    ['argo', 'ph-fill ph-bird', 'var(--mv-yellow)', 'آرگو VPN'],
    ['multihop', 'ph-fill ph-git-branch', 'var(--mv-indigo)', 'اتصال چندپل'],
    ['smartdns', 'ph-fill ph-dns', 'var(--mv-blue)', 'DNS هوشمند'],
    ['vpns', 'ph-fill ph-stack', 'var(--mv-teal)', 'آمنزیا / اوت‌لاین / NPV و…'],
    ['onboarding', 'ph-fill ph-user-plus', 'var(--mv-purple, #AF52DE)', 'ثبت‌نام سرویس‌ها'],
    ['pools', 'ph-fill ph-globe', 'var(--mv-green)', 'استخر سرورهای رایگان'],
    ['singbox', 'ph-fill ph-lightning', 'var(--mv-blue)', 'Hy2 / TUIC / WG'],
  ];

  function copyText(txt) {
    if (!txt) return;
    if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => toastOk('📋 کپی شد')).catch(() => {});
  }

  function render() {
    const root = ensureRoot();
    if (!root.dataset.built) {
      root.dataset.built = '1';
      root.innerHTML = `
<style id="shb-css">
  .shb-wrap { display:flex; height:100%; min-height:0; flex:1; }
  .shb-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(245px, 1fr)); gap:12px; }
  .shb-card { padding:14px; border-radius:16px; background:var(--mv-surface-2); border:1px solid var(--mv-sep);
              display:flex; flex-direction:column; gap:8px; transition:border-color 150ms ease, transform 150ms ease; }
  .shb-card:hover { border-color:var(--mv-accent-ring); transform:translateY(-1px); }
  .shb-card-head { display:flex; align-items:center; justify-content:space-between; gap:8px; }
  .shb-badge { font-size:10.5px; padding:2px 8px; border-radius:999px; font-weight:700; background:var(--mv-fill-2); color:var(--mv-label-2); white-space:nowrap; }
  .shb-badge.is-on { background:rgba(52,211,153,0.18); color:var(--mv-green-ink); }
  .shb-badge.is-warn { background:rgba(251,191,36,0.18); color:var(--mv-orange-ink, #fbbf24); }
  .shb-srv { display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 12px; border-bottom:1px solid var(--mv-sep); }
  .shb-srv:last-child { border-bottom:0; }
  .shb-input, .shb-textarea, .shb-select {
    width:100%; border-radius:10px; padding:8px 12px; background:var(--mv-field);
    border:1px solid var(--mv-sep); color:var(--mv-label); font-size:12.5px; box-sizing:border-box;
  }
  .shb-textarea { min-height:84px; resize:vertical; font-family:var(--mv-font-tech, ui-monospace, monospace); }
  .shb-row { display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
  .shb-btn { height:32px; padding:0 12px; border-radius:10px; font-size:12px; cursor:pointer; }
</style>
<div dir="rtl" class="shb-wrap mv-split">
  <aside class="mv-side">
    <div class="mv-side-top"></div>
    <div class="mv-eng-ident">
      <span class="mv-side-tile" style="--tint:var(--mv-pink); width:54px; height:54px; border-radius:14px; font-size:26px">
        <i class="ph-fill ph-planet"></i>
      </span>
      <b>مرکز فرمان پرسه</b>
      <small>هم‌تراز کامل اندروید</small>
    </div>
    <nav class="mv-side-list">
      <div class="mv-side-group">
        ${TABS.map(([id, ic, tint, lbl]) => `
          <button type="button" class="mv-side-item" data-shb-tab="${id}">
            <span class="mv-side-tile" style="--tint:${tint}"><i class="${ic}"></i></span>
            <span>${lbl}</span>
          </button>`).join('')}
      </div>
    </nav>
  </aside>
  <section class="mv-pane">
    <header class="mv-pane-bar"><h1 class="mv-pane-title" id="shb-title">مرکز موتورها</h1></header>
    <div class="mv-pane-scroll custom-scrollbar" id="shb-body"></div>
  </section>
</div>`;
      root.querySelectorAll('[data-shb-tab]').forEach((b) => {
        b.onclick = () => {
          st.tab = b.dataset.shbTab;
          if (st.tab === 'argo' && !st.argoRows.length) loadArgoPool();
          render();
        };
      });
    }

    root.querySelectorAll('[data-shb-tab]').forEach((b) => b.classList.toggle('active', b.dataset.shbTab === st.tab));
    const body = $('shb-body');
    const d = st.data || { directDpi: {}, flux: {}, singbox: {}, meta: [], extended: {} };
    const p = st.parity || {};

    if (st.tab === 'engines') return renderEngines(body, d, p);
    if (st.tab === 'mami') return renderMami(body, p);
    if (st.tab === 'argo') return renderArgo(body, p);
    if (st.tab === 'multihop') return renderMultiHop(body, p);
    if (st.tab === 'smartdns') return renderSmartDns(body, p);
    if (st.tab === 'vpns') return renderVpns(body, p);
    if (st.tab === 'onboarding') return renderOnboarding(body, p);
    if (st.tab === 'pools') return renderPools(body);
    if (st.tab === 'singbox') return renderSingBox(body, d);
  }

  function renderEngines(body, d, p) {
    $('shb-title').textContent = 'موتورهای هوشمند، Direct-DPI، MAE و پایش WARP';
    const direct = p.direct || { running: !!(d.directDpi && d.directDpi.running), activeEngine: 'idle' };
    const mae = p.mae || { presets: [], active: null };
    const warpList = st.warpEndpoints || [];
    body.innerHTML = `<div class="mv-form"><div class="mv-form-section is-wide">
      <div class="sv-orb-card" style="margin-bottom:14px;">
        <div>
          <b style="font-size:15px;">FLUX تطبیقی + اتصال مستقیم ضد DPI (${esc(direct.activeEngine || 'idle')})</b>
          <p style="margin:4px 0 0;font-size:12px;color:var(--mv-label-2);">FLUX بهترین مسیر را انتخاب می‌کند؛ Direct-DPI با Shroudly یا موتور جایگزین Node TLS-Split (پورت ۲۰۸۲۴) بدون سرور عمل می‌کند.</p>
        </div>
        <div class="shb-row">
          <button type="button" class="sv-btn-warm" id="shb-flux-btn">${st.connectingFlux ? 'در حال مسابقه…' : (d.flux && d.flux.connected ? 'قطع FLUX' : 'شروع FLUX')}</button>
          <button type="button" class="sv-btn-soft" id="shb-direct-btn">${direct.running ? 'توقف Direct-DPI' : 'روشن‌کردن Direct-DPI'}</button>
        </div>
      </div>

      <div class="shb-card" style="margin-bottom:14px;">
        <div class="shb-card-head">
          <b>پایش خودکار اندپوینت‌های ضد مخابرات WARP</b>
          <button type="button" class="sv-btn-warm shb-btn" id="shb-warp-scan">${st.busy === 'warp' ? 'در حال اسکن…' : 'اسکن پورت‌های مخفی'}</button>
        </div>
        <small style="color:var(--mv-label-2);">پورت‌های 500، 4500، 1701، 890، 880، 908 و 2408 را همزمان بررسی می‌کند تا روی خطوط محدود مثل مخابرات مسیر سالم پیدا شود.</small>
        ${warpList.length ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;">
          ${warpList.slice(0, 10).map((w) => `<button type="button" class="sv-btn-soft shb-btn" dir="ltr" data-copy-ep="${esc(w.endpoint)}">${esc(w.endpoint)} · ${w.ms != null ? w.ms + 'ms' : 'OK'}</button>`).join('')}
        </div>` : ''}
      </div>

      <div class="shb-card" style="margin-bottom:14px;">
        <div class="shb-card-head">
          <b>الگوهای هوشمند MAE (مسیریابی واقعی برنامه‌ها)</b>
          <span class="shb-badge ${mae.active ? 'is-on' : ''}">${esc(mae.active || 'پیش‌فرض')}</span>
        </div>
        <div class="shb-grid">
          ${(mae.presets || []).map((mp) => `<div style="padding:10px;border-radius:12px;background:var(--mv-fill-2);display:flex;flex-direction:column;gap:6px;">
            <b style="font-size:12.5px;">${esc(mp.titleFa)}</b>
            <small style="color:var(--mv-label-2);font-size:11px;">${esc(mp.desc)}</small>
            <button type="button" class="sv-btn-soft shb-btn" data-mae-apply="${esc(mp.id)}">${mae.active === mp.id ? 'فعال ✓' : 'اعمال الگو'}</button>
          </div>`).join('')}
        </div>
      </div>

      <div class="shb-grid">
        ${[
          ['mami', 'مامی (۶ حالته)', 'متصل به موتور واقعی windows/mami', p.mami && p.mami.phase === 'on'],
          ['argo', 'آرگو VPN', 'متصل به argo-manager + argo-pool', p.argo && p.argo.phase === 'on'],
          ['multihop', 'اتصال چندپل', 'زنجیره ۲ یا ۳ پله با sing-box detour', p.multihop && p.multihop.running],
          ['smartdns', 'DNS هوشمند', '۱۸ سرویس ایرانی و جهانی + جفت‌سازی', false],
          ['vpns', 'آمنزیا / اوت‌لاین / NPV / پروتون / وینداسکرایب / فنیکس', 'ایمپورت واقعی کانفیگ و اتصال زنده', false],
          ['onboarding', 'صفحه ثبت‌نام سرویس‌ها', 'WARP، کلادفلر، GAS، گیت‌هاب و VPNها', false],
        ].map(([tab, t, sub, on]) => `<div class="shb-card">
          <div class="shb-card-head"><b>${esc(t)}</b><span class="shb-badge ${on ? 'is-on' : ''}">${on ? 'متصل' : 'آماده'}</span></div>
          <small style="color:var(--mv-label-2);font-size:11.5px;">${esc(sub)}</small>
          <button type="button" class="sv-btn-soft shb-btn" data-jump-tab="${tab}">باز کردن پنل</button>
        </div>`).join('')}
      </div>
    </div></div>`;

    $('shb-flux-btn').onclick = async () => {
      st.connectingFlux = true; render();
      try {
        if (d.flux && d.flux.connected) await api('/api/sovereign/flux/stop', { method: 'POST' });
        else await api('/api/sovereign/flux/start', { method: 'POST', body: JSON.stringify({}) });
      } catch (e) { toastOk('❌ ' + e.message); }
      st.connectingFlux = false; await refresh();
    };
    $('shb-direct-btn').onclick = async () => {
      try {
        if (direct.running) await api('/api/direct/stop', { method: 'POST' });
        else {
          const r = await api('/api/direct/start', { method: 'POST', body: JSON.stringify({ useSystemProxy: true }) });
          toastOk('✅ Direct-DPI فعال شد (' + ((r.status && r.status.engine) || 'active') + ')');
        }
      } catch (e) { toastOk('❌ ' + e.message); }
      await refresh();
    };
    $('shb-warp-scan').onclick = async () => {
      st.busy = 'warp'; render();
      try {
        const r = await api('/api/warp/discover-endpoints', { method: 'POST' });
        st.warpEndpoints = r.endpoints || [];
        toastOk(`✅ ${st.warpEndpoints.length} اندپوینت در دسترس پیدا شد`);
      } catch (e) { toastOk('❌ ' + e.message); }
      st.busy = ''; render();
    };
    body.querySelectorAll('[data-copy-ep]').forEach((b) => { b.onclick = () => copyText(b.dataset.copyEp); });
    body.querySelectorAll('[data-mae-apply]').forEach((b) => {
      b.onclick = async () => {
        try {
          await api('/api/parity/mae/apply', { method: 'POST', body: JSON.stringify({ presetId: b.dataset.maeApply }) });
          toastOk('✅ الگوی مسیریابی MAE اعمال شد');
          await refresh();
        } catch (e) { toastOk('❌ ' + e.message); }
      };
    });
    body.querySelectorAll('[data-jump-tab]').forEach((b) => {
      b.onclick = () => {
        st.tab = b.dataset.jumpTab;
        if (st.tab === 'argo' && !st.argoRows.length) loadArgoPool();
        render();
      };
    });
  }

  function renderMami(body, p) {
    $('shb-title').textContent = 'مامی (Mami) — ۶ روش واقعی اتصال';
    const ms = p.mami || { phase: 'off' };
    const methods = [
      ['auto', 'خودکار'], ['exclusive', 'اختصاصی'], ['meteor', 'سان (Geph)'],
      ['hive', 'لیون (Hive)'], ['smart', 'هوشمند (Lantern)'], ['tor', 'تایگر (Tor)'],
    ];
    body.innerHTML = `<div class="mv-form"><div class="mv-form-section is-wide">
      <div class="shb-card">
        <div class="shb-card-head">
          <b>وضعیت نشست: ${esc(ms.phase || 'off')} ${ms.exit ? '· ' + esc(ms.exit.loc + ' ' + ms.exit.ip) : ''}</b>
          <span class="shb-badge ${ms.phase === 'on' ? 'is-on' : ''}">${esc(ms.stepWord || (ms.phase === 'on' ? 'متصل' : 'خاموش'))}</span>
        </div>
        ${ms.error ? `<small style="color:var(--mv-red-ink);">❌ ${esc(ms.error)}</small>` : ''}
        <div class="shb-row">
          <select id="shb-mami-method" class="shb-select" style="max-width:240px;">
            ${methods.map(([k, n]) => `<option value="${k}" ${st.mamiMethod === k ? 'selected' : ''}>${n}</option>`).join('')}
          </select>
          <button type="button" class="sv-btn-warm shb-btn" id="shb-mami-conn">${st.busy === 'mami' ? 'در حال اتصال…' : 'اتصال مامی'}</button>
          <button type="button" class="sv-btn-soft shb-btn" id="shb-mami-disc">قطع اتصال</button>
          <button type="button" class="sv-btn-soft shb-btn" id="shb-mami-forget">پاک‌سازی نشست</button>
        </div>
      </div>
    </div></div>`;
    $('shb-mami-method').onchange = (e) => { st.mamiMethod = e.target.value; };
    $('shb-mami-conn').onclick = async () => {
      st.busy = 'mami'; render();
      try {
        await api('/api/mami/connect', { method: 'POST', body: JSON.stringify({ method: st.mamiMethod, mode: 'proxy' }) });
        toastOk('✅ مامی متصل شد');
      } catch (e) { toastOk('❌ ' + e.message); }
      st.busy = ''; await refresh();
    };
    $('shb-mami-disc').onclick = async () => {
      try { await api('/api/mami/disconnect', { method: 'POST' }); toastOk('مامی قطع شد'); } catch (e) { toastOk('❌ ' + e.message); }
      await refresh();
    };
    $('shb-mami-forget').onclick = async () => {
      try { await api('/api/mami/forget', { method: 'POST', body: JSON.stringify({ device: false }) }); toastOk('نشست پاک شد'); } catch (e) { toastOk('❌ ' + e.message); }
      await refresh();
    };
  }

  async function loadArgoPool() {
    try {
      const r = await api('/api/argo/pool?limit=120');
      st.argoRows = r.rows || [];
      render();
    } catch (e) {}
  }

  function renderArgo(body, p) {
    $('shb-title').textContent = 'آرگو VPN (پل‌ها و فالکن‌های واقعی)';
    const ag = p.argo || { phase: 'off' };
    body.innerHTML = `<div class="mv-form"><div class="mv-form-section is-wide">
      <div class="shb-card" style="margin-bottom:12px;">
        <div class="shb-card-head">
          <b>وضعیت: ${esc(ag.phase || 'off')} ${ag.exit ? '· ' + esc(ag.exit.loc + ' ' + ag.exit.ip) : ''}</b>
          <span class="shb-badge ${ag.phase === 'on' ? 'is-on' : ''}">${ag.phase === 'on' ? 'متصل' : 'آماده'}</span>
        </div>
        <div class="shb-row">
          <button type="button" class="sv-btn-warm shb-btn" id="shb-argo-conn">${st.busy === 'argo' ? 'در حال اتصال…' : 'اتصال خودکار آرگو'}</button>
          <button type="button" class="sv-btn-soft shb-btn" id="shb-argo-disc">قطع اتصال</button>
          <button type="button" class="sv-btn-soft shb-btn" id="shb-argo-upd">${st.busy === 'argo-upd' ? 'در حال دریافت…' : 'به‌روزرسانی استخر'}</button>
          <button type="button" class="sv-btn-soft shb-btn" id="shb-argo-test">شروع تست</button>
        </div>
        <textarea id="shb-argo-imp" class="shb-textarea" dir="ltr" placeholder="Paste Argo bridge block or Falcon domain...">${esc(st.argoImportText)}</textarea>
        <div class="shb-row"><button type="button" class="sv-btn-soft shb-btn" id="shb-argo-imp-btn">افزودن پل / فالکن</button></div>
      </div>
      <div class="mv-form-group" style="max-height:360px;overflow:auto;">
        ${st.argoRows.length ? st.argoRows.slice(0, 80).map((r) => `<div class="shb-srv">
          <div style="min-width:0;">
            <b dir="ltr" style="font-size:12px;">${esc(r.host)}</b>
            <small dir="ltr" style="display:block;color:var(--mv-label-3);">${esc(r.kind || '')} · ${esc(r.cc || '??')} · ${r.ms ? r.ms + 'ms' : '—'}</small>
          </div>
          <button type="button" class="sv-btn-warm shb-btn" data-argo-pick="${esc(r.id)}">اتصال</button>
        </div>`).join('') : '<div style="padding:18px;text-align:center;color:var(--mv-label-3);">دکمه «به‌روزرسانی استخر» را بزنید یا پل آرگو وارد کنید.</div>'}
      </div>
    </div></div>`;
    $('shb-argo-conn').onclick = async () => {
      st.busy = 'argo'; render();
      try { await api('/api/argo/connect', { method: 'POST', body: JSON.stringify({ mode: 'proxy' }) }); toastOk('✅ آرگو متصل شد'); }
      catch (e) { toastOk('❌ ' + e.message); }
      st.busy = ''; await refresh();
    };
    $('shb-argo-disc').onclick = async () => {
      try { await api('/api/argo/disconnect', { method: 'POST' }); toastOk('آرگو قطع شد'); } catch (e) { toastOk('❌ ' + e.message); }
      await refresh();
    };
    $('shb-argo-upd').onclick = async () => {
      st.busy = 'argo-upd'; render();
      try { await api('/api/argo/update', { method: 'POST', body: JSON.stringify({}) }); await loadArgoPool(); toastOk('✅ استخر آرگو به‌روز شد'); }
      catch (e) { toastOk('❌ ' + e.message); }
      st.busy = ''; render();
    };
    $('shb-argo-test').onclick = async () => {
      try { await api('/api/argo/test', { method: 'POST', body: JSON.stringify({}) }); toastOk('تست پل‌های آرگو آغاز شد'); }
      catch (e) { toastOk('❌ ' + e.message); }
    };
    $('shb-argo-imp-btn').onclick = async () => {
      st.argoImportText = $('shb-argo-imp').value;
      try { await api('/api/argo/import', { method: 'POST', body: JSON.stringify({ text: st.argoImportText }) }); st.argoImportText = ''; await loadArgoPool(); toastOk('✅ پل / فالکن ذخیره شد'); }
      catch (e) { toastOk('❌ ' + e.message); }
    };
    body.querySelectorAll('[data-argo-pick]').forEach((b) => {
      b.onclick = async () => {
        try { await api('/api/argo/connect', { method: 'POST', body: JSON.stringify({ id: b.dataset.argoPick, mode: 'proxy' }) }); toastOk('✅ متصل شد'); await refresh(); }
        catch (e) { toastOk('❌ ' + e.message); }
      };
    });
  }

  function renderMultiHop(body, p) {
    $('shb-title').textContent = 'اتصال چندپل زنجیره‌ای (۲ یا ۳ پله · پورت ۲۰۸۳۵)';
    const mh = p.multihop || { running: false, hops: [], port: 20835 };
    body.innerHTML = `<div class="mv-form"><div class="mv-form-section is-wide"><div class="shb-card">
      <div class="shb-card-head">
        <b>زنجیره واقعی sing-box detour</b>
        <span class="shb-badge ${mh.running ? 'is-on' : ''}">${mh.running ? `فعال · 127.0.0.1:${mh.port}` : 'خاموش'}</span>
      </div>
      <label>هاپ ورودی (مثلاً <code>direct</code>، <code>socks5://127.0.0.1:20810</code> یا لینک VPN)</label>
      <input id="shb-mh-entry" class="shb-input" dir="ltr" value="${esc(st.mhEntry)}" placeholder="direct or socks5://127.0.0.1:20810" />
      <label>هاپ میانی (اختیاری — برای ۳‌پله)</label>
      <input id="shb-mh-mid" class="shb-input" dir="ltr" value="${esc(st.mhMiddle)}" placeholder="optional vless:// / hy2:// / ss://" />
      <label>هاپ خروجی (Exit — الزامی)</label>
      <input id="shb-mh-exit" class="shb-input" dir="ltr" value="${esc(st.mhExit)}" placeholder="vless:// / vmess:// / trojan:// / ss:// / hy2:// / tuic:// / wg://" />
      <label class="shb-row" style="font-size:12px;"><input type="checkbox" id="shb-mh-sys" ${st.mhSysProxy ? 'checked' : ''} /> تنظیم خودکار پروکسی سیستم ویندوز روی پورت ۲۰۸۳۵</label>
      <div class="shb-row">
        <button type="button" class="sv-btn-warm shb-btn" id="shb-mh-start">اتصال زنجیره‌ای</button>
        <button type="button" class="sv-btn-soft shb-btn" id="shb-mh-stop">قطع زنجیره</button>
      </div>
      ${mh.hops && mh.hops.length ? `<small dir="ltr" style="color:var(--mv-green-ink);">${mh.hops.map((h) => esc(h.type + '@' + h.server)).join(' → ')}</small>` : ''}
    </div></div></div>`;
    $('shb-mh-start').onclick = async () => {
      st.mhEntry = $('shb-mh-entry').value.trim();
      st.mhMiddle = $('shb-mh-mid').value.trim();
      st.mhExit = $('shb-mh-exit').value.trim();
      st.mhSysProxy = $('shb-mh-sys').checked;
      try {
        await api('/api/multihop/start', { method: 'POST', body: JSON.stringify({ entry: st.mhEntry, middle: st.mhMiddle, exit: st.mhExit, useSystemProxy: st.mhSysProxy }) });
        toastOk('✅ اتصال چندپل فعال شد');
      } catch (e) { toastOk('❌ ' + e.message); }
      await refresh();
    };
    $('shb-mh-stop').onclick = async () => {
      try { await api('/api/multihop/stop', { method: 'POST' }); toastOk('چندپل متوقف شد'); } catch (e) { toastOk('❌ ' + e.message); }
      await refresh();
    };
  }

  function renderSmartDns(body, p) {
    $('shb-title').textContent = 'DNS هوشمند (ایرانی، تحریم‌گذر و جهانی + جفت‌سازی با VPN)';
    const dns = p.smartdns || { presets: [], engines: [], pairings: {}, lastResults: {}, backendDns: 'system' };
    body.innerHTML = `<div class="mv-form"><div class="mv-form-section is-wide">
      <div class="shb-card" style="margin-bottom:12px;">
        <div class="shb-row" style="justify-content:space-between;">
          <div>
            <b>DNS فعلی هسته: <span dir="ltr">${esc(dns.backendDns || 'system')}</span></b>
            <small style="display:block;color:var(--mv-label-2);">انتخاب کنید DNS روی کدام موتور یا کل سیستم اعمال شود.</small>
          </div>
          <div class="shb-row">
            <select id="shb-dns-target" class="shb-select" style="width:190px;">
              ${(dns.engines || []).map((e) => `<option value="${esc(e.id)}" ${st.dnsTarget === e.id ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}
            </select>
            <button type="button" class="sv-btn-warm shb-btn" id="shb-dns-probe">${st.dnsProbing ? 'در حال سنجش…' : 'تست همزمان همه DNSها'}</button>
          </div>
        </div>
      </div>
      <div class="shb-grid">
        ${(dns.presets || []).map((pr) => {
          const res = dns.lastResults && dns.lastResults[pr.id];
          const badge = res ? (res.ok ? `${res.ms} ms` : 'Timeout') : (pr.group === 'iran' ? 'تحریم‌گذر' : 'جهانی');
          const paired = dns.pairings && dns.pairings[st.dnsTarget] === pr.id;
          return `<div class="shb-card">
            <div class="shb-card-head">
              <b>${esc(pr.name)}</b>
              <span class="shb-badge ${res && res.ok ? 'is-on' : (paired ? 'is-warn' : '')}" dir="ltr">${esc(badge)}</span>
            </div>
            <small dir="ltr" style="color:var(--mv-label-3);">${esc((pr.servers || []).join(' · '))}</small>
            <small style="color:var(--mv-label-2);font-size:11px;">${esc(pr.note || '')}</small>
            <button type="button" class="sv-btn-soft shb-btn" data-dns-apply="${esc(pr.id)}">${paired ? 'جفت‌شده ✓' : 'اعمال / جفت‌سازی'}</button>
          </div>`;
        }).join('')}
      </div>
    </div></div>`;
    $('shb-dns-target').onchange = (e) => { st.dnsTarget = e.target.value; render(); };
    $('shb-dns-probe').onclick = async () => {
      st.dnsProbing = true; render();
      try {
        const r = await api('/api/smartdns/probe', { method: 'POST' });
        if (r.fastest) toastOk(`✅ سریع‌ترین DNS: ${r.fastest.name} (${r.fastest.ms}ms)`);
      } catch (e) { toastOk('❌ ' + e.message); }
      st.dnsProbing = false; await refresh();
    };
    body.querySelectorAll('[data-dns-apply]').forEach((b) => {
      b.onclick = async () => {
        try {
          await api('/api/smartdns/apply', { method: 'POST', body: JSON.stringify({ presetId: b.dataset.dnsApply, targetEngine: st.dnsTarget }) });
          toastOk('✅ DNS اعمال و جفت‌سازی شد');
          await refresh();
        } catch (e) { toastOk('❌ ' + e.message); }
      };
    });
  }

  function renderVpns(body, p) {
    $('shb-title').textContent = 'آمنزیا، پروتون، وینداسکرایب، فنیکس، اوت‌لاین، NPV، URnetwork و تلگرام‌پروکسی';
    const active = p.saved && p.saved.activeGeneric;
    body.innerHTML = `<div class="mv-form"><div class="mv-form-section is-wide">
      <div class="shb-card" style="margin-bottom:12px;">
        <div class="shb-card-head">
          <b>اتصال واقعی کانفیگ (WireGuard .conf · OpenVPN .ovpn · Hy2 · TUIC · VLESS · VMess · Trojan · SS)</b>
          <span class="shb-badge ${active ? 'is-on' : ''}">${active ? esc(active.id + ' · ' + active.engine) : 'آماده'}</span>
        </div>
        <div class="shb-row">
          <select id="shb-gen-id" class="shb-select" style="max-width:220px;">
            ${[['amnezia','آمنزیا (AWG/Hy2)'],['proton','پروتون VPN'],['windscribe','وینداسکرایب'],['fenix','فنیکس (Mozilla VPN)'],['outline','اوت‌لاین (Outline)'],['npv','NPV']].map(([k,n]) => `<option value="${k}" ${st.genericId===k?'selected':''}>${n}</option>`).join('')}
          </select>
          <label style="font-size:12px;"><input type="checkbox" id="shb-gen-sys" ${st.genericSysProxy?'checked':''}/> پروکسی سیستم</label>
        </div>
        <textarea id="shb-gen-txt" class="shb-textarea" dir="ltr" placeholder="Paste WireGuard .conf, OpenVPN .ovpn, or any URI (vless://, ss://, hy2://, tuic://, wireguard://)">${esc(st.genericText)}</textarea>
        <div class="shb-row">
          <button type="button" class="sv-btn-warm shb-btn" id="shb-gen-conn">اتصال واقعی</button>
          <button type="button" class="sv-btn-soft shb-btn" id="shb-gen-disc">قطع اتصال</button>
          <button type="button" class="sv-btn-soft shb-btn" id="shb-ur-chk">بررسی دسترسی URnetwork</button>
        </div>
      </div>

      <div class="shb-grid" style="margin-bottom:12px;">
        <div class="shb-card">
          <div class="shb-card-head"><b>اوت‌لاین / Shadowmere</b><button type="button" class="sv-btn-soft shb-btn" id="shb-ol-fetch">دریافت سرورها</button></div>
          <div style="max-height:190px;overflow:auto;">
            ${st.outlineItems.slice(0, 25).map((it, i) => `<div class="shb-srv"><small style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(it.label)}</small><button type="button" class="sv-btn-warm shb-btn" data-ol-conn="${i}">اتصال</button></div>`).join('') || '<small style="color:var(--mv-label-3);">دکمه دریافت را بزنید.</small>'}
          </div>
        </div>
        <div class="shb-card">
          <div class="shb-card-head"><b>NPV اشتراک چندپروتکله</b></div>
          <input id="shb-npv-url" class="shb-input" dir="ltr" value="${esc(st.npvSubUrl)}" placeholder="https://example.com/sub" />
          <button type="button" class="sv-btn-soft shb-btn" id="shb-npv-fetch">دریافت لینک‌ها</button>
          <div style="max-height:150px;overflow:auto;">
            ${st.npvItems.slice(0, 25).map((it, i) => `<div class="shb-srv"><small>${esc(it.protocol.toUpperCase())} · ${esc(it.label)}</small><button type="button" class="sv-btn-warm shb-btn" data-npv-conn="${i}">اتصال</button></div>`).join('')}
          </div>
        </div>
      </div>

      <div class="shb-card">
        <b>سازنده پروکسی تلگرام MTProto (Fake-TLS ee)</b>
        <div class="shb-row">
          <input id="shb-tg-host" class="shb-input" dir="ltr" style="flex:1;" value="${esc(st.tgHost)}" placeholder="proxy.example.com" />
          <input id="shb-tg-port" class="shb-input" dir="ltr" style="width:90px;" value="${esc(st.tgPort)}" />
          <input id="shb-tg-dom" class="shb-input" dir="ltr" style="flex:1;" value="${esc(st.tgDomain)}" placeholder="cloudflare.com" />
          <button type="button" class="sv-btn-warm shb-btn" id="shb-tg-gen">ساخت کلید</button>
        </div>
        ${st.tgResult && st.tgResult.tgUrl ? `<div class="shb-row"><code dir="ltr" style="font-size:11px;word-break:break-all;flex:1;">${esc(st.tgResult.tgUrl)}</code><button type="button" class="sv-btn-soft shb-btn" id="shb-tg-copy">کپی</button></div>` : ''}
      </div>
    </div></div>`;

    $('shb-gen-id').onchange = (e) => { st.genericId = e.target.value; };
    $('shb-gen-conn').onclick = async () => {
      st.genericText = $('shb-gen-txt').value;
      st.genericSysProxy = $('shb-gen-sys').checked;
      try {
        const r = await api('/api/parity/connect-config', { method: 'POST', body: JSON.stringify({ id: st.genericId, configText: st.genericText, useSystemProxy: st.genericSysProxy }) });
        toastOk(`✅ متصل شد (${r.engine})`);
      } catch (e) { toastOk('❌ ' + e.message); }
      await refresh();
    };
    $('shb-gen-disc').onclick = async () => {
      try { await api('/api/parity/disconnect-config', { method: 'POST' }); toastOk('قطع شد'); } catch (e) { toastOk('❌ ' + e.message); }
      await refresh();
    };
    $('shb-ur-chk').onclick = async () => {
      try {
        const r = await api('/api/parity/urnetwork/check', { method: 'POST' });
        toastOk(r.ok ? `✅ URnetwork در دسترس (${r.ms}ms) — هسته بومی P2P در ویندوز ندارد` : '⚠️ ' + (r.error || 'در دسترس نیست'));
      } catch (e) { toastOk('❌ ' + e.message); }
    };
    $('shb-ol-fetch').onclick = async () => {
      try {
        const r = await api('/api/parity/outline/fetch', { method: 'POST', body: JSON.stringify({ limit: 40 }) });
        st.outlineItems = r.items || []; toastOk(`✅ ${st.outlineItems.length} کلید Outline دریافت شد`); render();
      } catch (e) { toastOk('❌ ' + e.message); }
    };
    body.querySelectorAll('[data-ol-conn]').forEach((b) => {
      b.onclick = async () => {
        const it = st.outlineItems[Number(b.dataset.olConn)];
        if (!it) return;
        try { await api('/api/parity/connect-config', { method: 'POST', body: JSON.stringify({ id: 'outline', label: it.label, configText: it.uri, useSystemProxy: true }) }); toastOk('✅ متصل شد: ' + it.label); }
        catch (e) { toastOk('❌ ' + e.message); }
      };
    });
    $('shb-npv-fetch').onclick = async () => {
      st.npvSubUrl = $('shb-npv-url').value.trim();
      try {
        const r = await api('/api/parity/npv/fetch', { method: 'POST', body: JSON.stringify({ url: st.npvSubUrl }) });
        st.npvItems = r.items || []; toastOk(`✅ ${st.npvItems.length} لینک NPV دریافت شد`); render();
      } catch (e) { toastOk('❌ ' + e.message); }
    };
    body.querySelectorAll('[data-npv-conn]').forEach((b) => {
      b.onclick = async () => {
        const it = st.npvItems[Number(b.dataset.npvConn)];
        if (!it) return;
        try { await api('/api/parity/connect-config', { method: 'POST', body: JSON.stringify({ id: 'npv', label: it.label, configText: it.uri, useSystemProxy: true }) }); toastOk('✅ متصل شد: ' + it.label); }
        catch (e) { toastOk('❌ ' + e.message); }
      };
    });
    $('shb-tg-gen').onclick = async () => {
      st.tgHost = $('shb-tg-host').value.trim();
      st.tgPort = $('shb-tg-port').value.trim();
      st.tgDomain = $('shb-tg-dom').value.trim();
      try {
        const r = await api('/api/parity/tgproxy/generate', { method: 'POST', body: JSON.stringify({ host: st.tgHost, port: Number(st.tgPort) || 443, fakeDomain: st.tgDomain }) });
        st.tgResult = r.tgproxy; toastOk('✅ کلید پروکسی تلگرام ساخته شد'); render();
      } catch (e) { toastOk('❌ ' + e.message); }
    };
    const cpBtn = $('shb-tg-copy');
    if (cpBtn) cpBtn.onclick = () => copyText(st.tgResult && st.tgResult.tgUrl);
  }

  function renderOnboarding(body, p) {
    $('shb-title').textContent = 'صفحه ثبت‌نام و راه‌اندازی سرویس‌ها';
    const items = p.onboarding || [];
    body.innerHTML = `<div class="mv-form"><div class="mv-form-section is-wide"><div class="shb-grid">
      ${items.map((it) => `<div class="shb-card">
        <b>${esc(it.titleFa)}</b>
        <small style="color:var(--mv-label-2);font-size:11.5px;line-height:1.5;">${esc(it.desc)}</small>
        <div class="shb-row" style="margin-top:auto;">
          <button type="button" class="sv-btn-warm shb-btn" data-ob-open="${esc(it.url)}">باز کردن صفحه ثبت‌نام</button>
          <button type="button" class="sv-btn-soft shb-btn" data-ob-go="${esc(it.action)}">اتصال در پرسه</button>
        </div>
      </div>`).join('')}
    </div></div></div>`;
    body.querySelectorAll('[data-ob-open]').forEach((b) => { b.onclick = () => window.open(b.dataset.obOpen, '_blank'); });
    body.querySelectorAll('[data-ob-go]').forEach((b) => {
      b.onclick = () => {
        const act = b.dataset.obGo;
        if (act === 'warp-discover') { st.tab = 'engines'; render(); }
        else if (act === 'open-cloud' && window.MV && MV.wm) MV.wm.open('cloud');
        else if (act === 'open-gst' && window.MV && MV.wm) MV.wm.open('gst');
        else if (act === 'open-github' && window.MV && MV.wm) MV.wm.open('github');
        else { st.tab = 'vpns'; render(); }
      };
    });
  }

  function renderPools(body) {
    $('shb-title').textContent = 'استخر ۱۸ منبع سرور تاییدشده (VLESS / REALITY / Hy2 / Outline / WG)';
    body.innerHTML = `<div class="mv-form"><div class="mv-form-section is-wide">
      <div class="shb-row" style="justify-content:space-between;margin-bottom:10px;">
        <span style="font-size:12.5px;color:var(--mv-label-2);">دریافت از GitHub + آینه jsDelivr و تست TCP روی خط شما.</span>
        <button type="button" class="sv-btn-warm shb-btn" id="shb-fetch-pools" ${st.fetchingPools ? 'disabled' : ''}>${st.fetchingPools ? 'در حال دریافت و تست…' : 'دریافت و تست سرورهای جدید'}</button>
      </div>
      <div class="mv-form-group" style="max-height:460px;overflow:auto;">
        ${st.servers.length ? st.servers.slice(0, 120).map((s, idx) => `<div class="shb-srv">
          <div style="min-width:0;">
            <b style="display:block;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(s.label)}</b>
            <small dir="ltr" style="font-size:11px;color:var(--mv-label-3);">${esc(s.protocol.toUpperCase())} · ${esc(s.host)}:${s.port} · ${s.tcpMs != null ? s.tcpMs + ' ms' : 'UDP/QUIC'}</small>
          </div>
          <div class="shb-row">
            <button type="button" class="sv-btn-soft shb-btn" data-copy-srv="${idx}">کپی</button>
            <button type="button" class="sv-btn-warm shb-btn" data-conn-srv="${idx}">اتصال</button>
          </div>
        </div>`).join('') : '<div style="padding:24px;text-align:center;color:var(--mv-label-3);">دکمه «دریافت و تست سرورهای جدید» را بزنید.</div>'}
      </div>
    </div></div>`;
    $('shb-fetch-pools').onclick = async () => {
      st.fetchingPools = true; render();
      try {
        const r = await api('/api/pools/fetch', { method: 'POST', body: JSON.stringify({ probeTcp: true }) });
        st.servers = r.servers || [];
        toastOk(`✅ ${st.servers.length} سرور سالم پیدا شد`);
      } catch (e) { toastOk('❌ ' + e.message); }
      st.fetchingPools = false; render();
    };
    body.querySelectorAll('[data-copy-srv]').forEach((b) => { b.onclick = () => copyText((st.servers[Number(b.dataset.copySrv)] || {}).uri); });
    body.querySelectorAll('[data-conn-srv]').forEach((b) => {
      b.onclick = async () => {
        const item = st.servers[Number(b.dataset.connSrv)];
        if (!item) return;
        try {
          await api('/api/parity/connect-config', { method: 'POST', body: JSON.stringify({ id: item.protocol, label: item.label, configText: item.uri, useSystemProxy: true }) });
          toastOk('✅ متصل شد: ' + item.label);
        } catch (e) { toastOk('❌ ' + e.message); }
      };
    });
  }

  function renderSingBox(body, d) {
    const sb = d.singbox || {};
    $('shb-title').textContent = 'اجرای مستقیم Hysteria2 / TUIC v5 / AnyTLS / WireGuard';
    body.innerHTML = `<div class="mv-form"><div class="mv-form-section is-wide"><div class="shb-card">
      <label style="font-size:12.5px;">لینک کانفیگ (hysteria2://, hy2://, tuic://, anytls://, wireguard://)</label>
      <input id="shb-sb-uri" class="shb-input" dir="ltr" value="${esc(st.sbUri || sb.activeUri || '')}" placeholder="hysteria2://password@host:443?sni=..." />
      <div class="shb-row" style="justify-content:flex-end;">
        <button type="button" class="sv-btn-soft shb-btn" id="shb-sb-stop" ${!sb.running ? 'disabled' : ''}>قطع اتصال</button>
        <button type="button" class="sv-btn-warm shb-btn" id="shb-sb-start">اتصال با هسته sing-box</button>
      </div>
    </div></div></div>`;
    $('shb-sb-start').onclick = async () => {
      st.sbUri = $('shb-sb-uri').value.trim();
      try { await api('/api/sovereign/singbox/start', { method: 'POST', body: JSON.stringify({ uri: st.sbUri }) }); toastOk('✅ متصل شد (پورت ۲۰۸۲۵)'); }
      catch (e) { toastOk('❌ ' + e.message); }
      await refresh();
    };
    $('shb-sb-stop').onclick = async () => { await api('/api/sovereign/singbox/stop', { method: 'POST' }); await refresh(); };
  }

  window.openSovereignHub = function (opts) {
    const el = ensureRoot();
    el.style.display = 'flex';
    if (opts && opts.tab) st.tab = opts.tab;
    refresh();
  };
  window.closeSovereignHub = function () {
    const el = $('ls-sovereign-hub');
    if (el) el.style.display = 'none';
  };
  window.openSovereignHubTab = function (tab) {
    st.tab = tab || 'engines';
    if (window.MV && MV.wm) MV.wm.open('sovereign_hub');
    else window.openSovereignHub({ tab: st.tab });
    if (st.tab === 'argo' && !st.argoRows.length) loadArgoPool();
    render();
  };

  window.MVProbe = window.MVProbe || {};
  window.MVProbe.flux = () => !!(st.data && st.data.flux && st.data.flux.connected);
  window.MVProbe.directDpi = () => !!(st.parity && st.parity.direct && st.parity.direct.running);
  window.MVProbe.mami = () => !!(st.parity && st.parity.mami && st.parity.mami.phase === 'on');
  window.MVProbe.argo = () => !!(st.parity && st.parity.argo && st.parity.argo.phase === 'on');
  window.MVProbe.multihop = () => !!(st.parity && st.parity.multihop && st.parity.multihop.running);
  window.refreshSovereignHub = refresh;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { ensureRoot(); refresh(); });
  else { ensureRoot(); refresh(); }
})();
