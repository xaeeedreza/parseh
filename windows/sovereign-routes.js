'use strict';

/**
 * Sovereign Express Routes for MLMVPN Windows
 * Wires:
 *  - /api/cf-bypass/*       (Zero-VPN Cloudflare Edge Pass + PAC + Worker Deploy + Probe)
 *  - /api/pools/*           (Multi-Source Aggregator across VLESS/VMess/Trojan/SS/Hy2/TUIC/WG)
 *  - /api/sovereign/*       (Direct DPI, FLUX, MAE, Sing-box proxy, Extended VPNs)
 *  - /api/sync/*            (Cross-device mlmsync:// AES-GCM, LAN P2P, CF KV, GitHub Gist)
 */

const cfBypass = require('./cf-bypass-manager');
const multiPool = require('./multi-pool-aggregator');
const engines = require('./sovereign-engines-manager');
const syncMgr = require('./sovereign-sync-manager');
const smartDnsHub = require('./smart-dns-hub');
const multihopMgr = require('./multihop-manager');
const { createParityManager } = require('./parity-engines-manager');

module.exports = function registerSovereignRoutes(app, deps) {
  const { storageManager, broadcast, getPort } = deps || {};
  const parity = (deps && deps.xray) ? createParityManager(deps) : null;
  process.once('exit', () => {
    try { multihopMgr.stopSync(); } catch (e) {}
    try { engines.stopSync(); } catch (e) {}
  });
  // ── Zero-VPN Cloudflare Edge Pass ───────────────────────────────────────────
  app.get('/api/cf-bypass/status', (req, res) => {
    try { res.json({ ok: true, status: cfBypass.getStatus(), logs: cfBypass.getLogs() }); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });

  app.post('/api/cf-bypass/config', (req, res) => {
    try {
      const cfg = cfBypass.setConfig(req.body || {});
      res.json({ ok: true, config: cfg, status: cfBypass.getStatus() });
    } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });

  app.post('/api/cf-bypass/deploy-worker', async (req, res) => {
    try {
      const b = req.body || {};
      let account = b.account;
      if (!account && b.accountId && storageManager) {
        const raw = storageManager.getItem('cf_accounts');
        const list = typeof raw === 'string' ? JSON.parse(raw || '[]') : (raw || []);
        account = list.find((a) => a.id === b.accountId);
      }
      const r = await cfBypass.deployEdgePassWorker(account, b);
      if (broadcast) broadcast('core_log', `[CF-EdgePass] ورکر مستقر شد: ${r.workerUrl}`);
      res.json(r);
    } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });

  app.post('/api/cf-bypass/start', async (req, res) => {
    try {
      const port = typeof getPort === 'function' ? getPort() : 0;
      if (port) cfBypass.setAppPort(port);
      const st = await cfBypass.start(req.body || null);
      if (broadcast) broadcast('cf_bypass', st);
      res.json({ ok: true, status: st });
    } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });

  app.post('/api/cf-bypass/stop', async (req, res) => {
    try {
      const st = await cfBypass.stop();
      if (broadcast) broadcast('cf_bypass', st);
      res.json({ ok: true, status: st });
    } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });

  app.post('/api/cf-bypass/probe', async (req, res) => {
    try {
      const r = await cfBypass.probeDomain((req.body || {}).domain);
      res.json({ ok: true, result: r });
    } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });

  app.get('/api/cf-bypass/pac.js', (req, res) => {
    try {
      res.setHeader('Content-Type', 'application/x-ns-proxy-autoconfig; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(cfBypass.buildPacScript());
    } catch (e) { res.status(500).send('function FindProxyForURL(){return "DIRECT";}'); }
  });

  // ── Expanded Multi-Pool Server Aggregator ───────────────────────────────────
  app.get('/api/pools/catalog', (req, res) => {
    try { res.json({ ok: true, sources: multiPool.getCatalog() }); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });

  app.post('/api/pools/fetch', async (req, res) => {
    try {
      const b = req.body || {};
      const r = await multiPool.fetchPool(b.sources || null, {
        force: !!b.force,
        limitPerSource: Number(b.limitPerSource) || 200,
        probeTcp: b.probeTcp !== false,
      });
      res.json(Object.assign({ ok: true }, r));
    } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });

  // ── Sovereign Extended Engines (Direct DPI, FLUX, MAE, Sing-box, Extended VPNs) ─
  app.get('/api/sovereign/status', (req, res) => {
    try {
      res.json({
        ok: true,
        directDpi: engines.getDirectDpiStatus(),
        singbox: engines.getSingBoxStatus(),
        flux: engines.getFluxStatus(),
        mae: engines.getMaeState(),
        extended: engines.getExtendedState(),
        meta: engines.EXTENDED_VPNS_META,
        logs: engines.getLogs(),
      });
    } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });

  app.post('/api/sovereign/direct/start', async (req, res) => {
    try { res.json({ ok: true, status: await engines.startDirectDpi() }); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });

  app.post('/api/sovereign/direct/stop', async (req, res) => {
    try { res.json({ ok: true, status: await engines.stopDirectDpi() }); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });

  app.post('/api/sovereign/singbox/start', async (req, res) => {
    try {
      const b = req.body || {};
      res.json({ ok: true, status: await engines.startSingBoxProxy(b.uri, b.label) });
    } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });

  app.post('/api/sovereign/singbox/stop', async (req, res) => {
    try { res.json({ ok: true, status: await engines.stopSingBoxProxy() }); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });

  app.post('/api/sovereign/flux/start', async (req, res) => {
    try { res.json({ ok: true, status: await engines.startFlux(req.body || {}) }); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });

  app.post('/api/sovereign/flux/stop', async (req, res) => {
    try { res.json({ ok: true, status: await engines.stopFlux() }); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });

  app.post('/api/sovereign/mae/save', (req, res) => {
    try { res.json({ ok: true, mae: engines.saveMaePolicy(req.body || {}) }); }
    catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });

  app.post('/api/sovereign/extended/save', (req, res) => {
    try { res.json({ ok: true, extended: engines.mergeExtendedState(req.body || {}) }); }
    catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });

  // ── Sovereign Cross-Device Sync ─────────────────────────────────────────────
  app.get('/api/sync/status', (req, res) => {
    try { res.json({ ok: true, config: syncMgr.getSyncConfig() }); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });

  app.post('/api/sync/export-uri', (req, res) => {
    try {
      const snap = syncMgr.exportSnapshot(storageManager);
      const uri = syncMgr.encryptBundle(snap, (req.body || {}).passphrase);
      res.json({ ok: true, uri, summary: { nodes: snap.v2rayNodes.length, accounts: snap.cloudAccounts.length, bypassDomains: (snap.cfBypass.customDomains || []).length } });
    } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });

  app.post('/api/sync/import-uri', (req, res) => {
    try {
      const b = req.body || {};
      const snap = syncMgr.decryptBundle(b.uri, b.passphrase);
      const result = syncMgr.importSnapshot(snap, storageManager, { merge: b.merge !== false });
      res.json(result);
    } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });

  app.post('/api/sync/cloud/push', async (req, res) => {
    try {
      const b = req.body || {};
      res.json(await syncMgr.pushToCloudWorker(storageManager, b.passphrase, b));
    } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });

  app.post('/api/sync/cloud/pull', async (req, res) => {
    try {
      const b = req.body || {};
      res.json(await syncMgr.pullFromCloudWorker(storageManager, b.passphrase, b));
    } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });

  app.post('/api/sync/gist/push', async (req, res) => {
    try {
      const b = req.body || {};
      res.json(await syncMgr.pushToGithubGist(storageManager, b.passphrase, b));
    } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });

  app.post('/api/sync/gist/pull', async (req, res) => {
    try {
      const b = req.body || {};
      res.json(await syncMgr.pullFromGithubGist(storageManager, b.passphrase, b));
    } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });

  app.post('/api/sync/lan/host', (req, res) => {
    try {
      const port = typeof getPort === 'function' ? getPort() : 35281;
      res.json(Object.assign({ ok: true }, syncMgr.createLanPairingCode(port)));
    } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });

  app.get('/api/sync/lan/pull', (req, res) => {
    try {
      const { code, token, passphrase } = req.query || {};
      if (!syncMgr.verifyLanPairing(code, token)) {
        return res.status(401).json({ ok: false, error: 'کد یا توکن جفت‌سازی منقضی یا نامعتبر است.' });
      }
      const snap = syncMgr.exportSnapshot(storageManager);
      const uri = syncMgr.encryptBundle(snap, passphrase || String(code));
      res.json({ ok: true, uri });
    } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });

  // ── Smart DNS Hub (Iranian / Anti-Sanction / Global + Per-Engine Pairing) ──
  app.get('/api/smartdns/status', (req, res) => {
    try { res.json(Object.assign({ ok: true }, smartDnsHub.getStatus())); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });
  app.post('/api/smartdns/probe', async (req, res) => {
    try { res.json(await smartDnsHub.probeAll()); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });
  app.post('/api/smartdns/pair', (req, res) => {
    try {
      const b = req.body || {};
      res.json({ ok: true, pairings: smartDnsHub.setPairing(b.engineId, b.presetId) });
    } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });
  app.post('/api/smartdns/apply', async (req, res) => {
    try {
      const b = req.body || {};
      res.json(await smartDnsHub.applyPreset(b.presetId, b.targetEngine || 'global'));
    } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });
  app.post('/api/smartdns/custom/add', (req, res) => {
    try { res.json(Object.assign({ ok: true }, smartDnsHub.addCustom(req.body || {}))); }
    catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });
  app.post('/api/smartdns/custom/remove', (req, res) => {
    try { res.json(Object.assign({ ok: true }, smartDnsHub.removeCustom((req.body || {}).id))); }
    catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });

  // ── Multi-Hop Chained Tunnels (2-Hop / 3-Hop via sing-box detour) ──────────
  app.get('/api/multihop/status', (req, res) => {
    try { res.json({ ok: true, status: multihopMgr.getStatus(), logs: multihopMgr.getLogs() }); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });
  app.post('/api/multihop/start', async (req, res) => {
    try { res.json({ ok: true, status: await multihopMgr.start(req.body || {}) }); }
    catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });
  app.post('/api/multihop/stop', async (req, res) => {
    try { res.json({ ok: true, status: await multihopMgr.stop() }); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });
  app.get('/api/multihop/logs', (req, res) => {
    res.json({ ok: true, logs: multihopMgr.getLogs() });
  });

  // ── Full Android -> Windows Parity Engines (Mami / Argo / Direct / Extended) ──
  const needParity = (res) => {
    if (!parity) {
      res.status(503).json({ ok: false, error: 'موتورهای هم‌تراز در این اجرا مقداردهی نشده‌اند.' });
      return false;
    }
    return true;
  };

  // Mami (real 6-method backend)
  app.get('/api/mami/status', (req, res) => {
    if (!needParity(res)) return;
    res.json({ ok: true, status: parity.mami.status(), prefs: parity.mami.prefs() });
  });
  app.get('/api/mami/overview', (req, res) => {
    if (!needParity(res)) return;
    try { res.json(Object.assign({ ok: true }, parity.mami.overview())); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });
  app.post('/api/mami/prefs', (req, res) => {
    if (!needParity(res)) return;
    res.json({ ok: true, prefs: parity.mami.setPrefs(req.body || {}) });
  });
  app.post('/api/mami/connect', async (req, res) => {
    if (!needParity(res)) return;
    try { res.json({ ok: true, status: await parity.mami.connect(req.body || {}) }); }
    catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });
  app.post('/api/mami/disconnect', async (req, res) => {
    if (!needParity(res)) return;
    try { res.json({ ok: true, status: await parity.mami.disconnect('user') }); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });
  app.post('/api/mami/forget', (req, res) => {
    if (!needParity(res)) return;
    try { res.json(Object.assign({ ok: true }, parity.mami.forget(req.body || {}))); }
    catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });
  app.get('/api/mami/logs', (req, res) => {
    if (!needParity(res)) return;
    res.json({ ok: true, logs: parity.mami.logs.slice() });
  });

  // Argo VPN (real ECDSA / RSA-OAEP session + pool)
  app.get('/api/argo/status', (req, res) => {
    if (!needParity(res)) return;
    res.json({ ok: true, status: parity.argo.status(), pool: parity.argoPool.summary() });
  });
  app.get('/api/argo/pool', (req, res) => {
    if (!needParity(res)) return;
    try {
      res.json({
        ok: true,
        summary: parity.argoPool.summary(),
        rows: parity.argoPool.rows({
          kind: req.query.kind || 'all',
          cc: req.query.cc || '',
          q: req.query.q || '',
          limit: Number(req.query.limit) || 120,
        }),
      });
    } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });
  app.post('/api/argo/update', async (req, res) => {
    if (!needParity(res)) return;
    try { res.json(Object.assign({ ok: true }, await parity.argoPool.update(req.body || {}))); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });
  app.post('/api/argo/test', (req, res) => {
    if (!needParity(res)) return;
    try { res.json(Object.assign({ ok: true }, parity.argoPool.test(req.body || {}))); }
    catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });
  app.post('/api/argo/import', (req, res) => {
    if (!needParity(res)) return;
    try { res.json(Object.assign({ ok: true }, parity.argoPool.importText((req.body || {}).text || ''))); }
    catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });
  app.post('/api/argo/remove', (req, res) => {
    if (!needParity(res)) return;
    try {
      const b = req.body || {};
      res.json(Object.assign({ ok: true }, b.deadOnly ? parity.argoPool.removeDead() : parity.argoPool.remove(b.ids || [])));
    } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });
  app.post('/api/argo/connect', async (req, res) => {
    if (!needParity(res)) return;
    try {
      const b = req.body || {};
      const ep = b.id ? parity.argoPool.get(b.id) : null;
      res.json({ ok: true, status: await parity.argo.connect({ ep, mode: b.mode || 'proxy' }) });
    } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });
  app.post('/api/argo/disconnect', async (req, res) => {
    if (!needParity(res)) return;
    try { res.json({ ok: true, status: await parity.argo.disconnect('user') }); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });
  app.get('/api/argo/logs', (req, res) => {
    if (!needParity(res)) return;
    res.json({ ok: true, logs: parity.argo.logs.slice() });
  });

  // Direct DPI (Shroudly core + automatic pure-Node TLS-Split fallback)
  app.get('/api/direct/status', (req, res) => {
    if (!needParity(res)) return;
    res.json(Object.assign({ ok: true }, parity.getDirectSmartStatus()));
  });
  app.post('/api/direct/start', async (req, res) => {
    if (!needParity(res)) return;
    try { res.json({ ok: true, status: await parity.startDirectSmart(req.body || {}) }); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });
  app.post('/api/direct/stop', async (req, res) => {
    if (!needParity(res)) return;
    try { res.json({ ok: true, status: await parity.stopDirectSmart() }); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });
  app.get('/api/direct/logs', (req, res) => {
    if (!needParity(res)) return;
    const dm = require('./direct-manager');
    res.json({ ok: true, logs: [...dm.getLogs(), ...engines.getLogs()] });
  });

  // Parity Hub: Amnezia / Outline / NPV / FENIX / Proton / Windscribe / TG-Proxy / MAE / URnetwork / Onboarding / WARP Stealth
  app.get('/api/parity/state', (req, res) => {
    if (!needParity(res)) return;
    res.json({
      ok: true,
      saved: parity.getSavedState(),
      mae: parity.getMaePresets(),
      onboarding: parity.getOnboarding(),
      regions: parity.getRegions(),
      direct: parity.getDirectSmartStatus(),
      mami: parity.mami.status(),
      argo: parity.argo.status(),
      multihop: multihopMgr.getStatus(),
      smartdns: smartDnsHub.getStatus(),
    });
  });
  app.post('/api/parity/connect-config', async (req, res) => {
    if (!needParity(res)) return;
    try { res.json(await parity.connectGenericConfig(req.body || {})); }
    catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });
  app.post('/api/parity/disconnect-config', async (req, res) => {
    if (!needParity(res)) return;
    try { res.json(await parity.stopGenericConfig()); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });
  app.post('/api/parity/outline/fetch', async (req, res) => {
    if (!needParity(res)) return;
    try { res.json({ ok: true, items: await parity.fetchShadowmereOutline((req.body || {}).limit || 40) }); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });
  app.post('/api/parity/npv/fetch', async (req, res) => {
    if (!needParity(res)) return;
    try { res.json({ ok: true, items: await parity.fetchNpvSubscription((req.body || {}).url) }); }
    catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });
  app.post('/api/parity/tgproxy/generate', (req, res) => {
    if (!needParity(res)) return;
    try { res.json({ ok: true, tgproxy: parity.generateTgProxy(req.body || {}) }); }
    catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });
  app.post('/api/parity/mae/apply', (req, res) => {
    if (!needParity(res)) return;
    try { res.json(parity.applyMaePreset((req.body || {}).presetId)); }
    catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });
  app.post('/api/parity/urnetwork/check', async (req, res) => {
    if (!needParity(res)) return;
    try { res.json(Object.assign({ ok: true }, await parity.checkUrnetworkApi())); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });
  app.post('/api/warp/discover-endpoints', async (req, res) => {
    if (!needParity(res)) return;
    try { res.json(await parity.discoverWarpEndpoints()); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });
};
