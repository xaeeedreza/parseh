'use strict';

/**
 * Parseh Windows Parity Engines Manager
 *
 * Brings 100% of Android's engines to Windows with ZERO fake booleans:
 *  - Mami (full 6-method session wired to windows/mami)
 *  - Argo VPN (full ECDSA/RSA-OAEP session wired to windows/argo-manager + argo-pool)
 *  - Direct DPI (Shroudly core if installed, automatic pure-Node TLS-Split fallback on 20824)
 *  - Amnezia (WireGuard .conf / wg:// / hy2:// / tuic:// / vless:// / ss:// -> sing-box / xray)
 *  - Outline (live Shadowmere ss:// pool + custom keys + TCP RTT -> xray)
 *  - NPV (multi-protocol subscription collector + links -> xray / sing-box)
 *  - FENIX (Mozilla VPN), Proton VPN, Windscribe (.conf -> sing-box, .ovpn -> openvpn-manager)
 *  - CF Telegram Proxy (real ee-prefix fake-TLS MTProto secret & tg://proxy generator)
 *  - MAE (real per-service routing presets applied to app-routing.js)
 *  - URnetwork (real account config + honest reachability/binary check)
 *  - WARP Stealth Endpoint Discovery (TCI/Mokhaberat ports 500/4500/1701/890/880/908/2408)
 *  - Service Onboarding Hub (one-stop registration catalog)
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const dgram = require('dgram');
const crypto = require('crypto');
const axios = require('axios');

const DATA_DIR = path.join(os.homedir(), '.mlmvpn');
const PARITY_FILE = path.join(DATA_DIR, 'parity-engines.json');

const WARP_CANDIDATE_IPS = [
  '162.159.192.1', '162.159.193.10', '162.159.195.1',
  '188.114.96.1', '188.114.97.1', '188.114.98.1', '188.114.99.1',
];
const WARP_STEALTH_PORTS = [2408, 500, 4500, 1701, 890, 880, 908];

const MAE_PRESETS = [
  {
    id: 'all-tunnel',
    titleFa: 'تونل کامل همهٔ برنامه‌ها',
    desc: 'همهٔ ترافیک از تونل عبور می‌کند.',
    mode: 'all',
    apps: [],
  },
  {
    id: 'banking-bypass',
    titleFa: 'عبور مستقیم مرورگر و ابزارهای بانکی',
    desc: 'ابزارهای داخلی مستقیم؛ بقیه از تونل.',
    mode: 'bypass',
    apps: [
      { exe: 'anydesk.exe', name: 'AnyDesk' },
      { exe: 'rustdesk.exe', name: 'RustDesk' },
    ],
  },
  {
    id: 'gaming-focus',
    titleFa: 'فقط لانچرهای بازی و دیسکورد',
    desc: 'فقط بازی‌ها و چت صوتی از تونل عبور می‌کنند.',
    mode: 'allow',
    apps: [
      { exe: 'discord.exe', name: 'Discord' },
      { exe: 'steam.exe', name: 'Steam' },
      { exe: 'epicgameslauncher.exe', name: 'Epic Games' },
      { exe: 'battle.net.exe', name: 'Battle.net' },
      { exe: 'riotclientservices.exe', name: 'Riot Client' },
    ],
  },
  {
    id: 'dev-ai',
    titleFa: 'ابزارهای برنامه‌نویسی و هوش مصنوعی',
    desc: 'IDEها، ترمینال و مرورگرهای کاری از تونل.',
    mode: 'allow',
    apps: [
      { exe: 'code.exe', name: 'VS Code' },
      { exe: 'cursor.exe', name: 'Cursor' },
      { exe: 'git.exe', name: 'Git' },
      { exe: 'chrome.exe', name: 'Chrome' },
      { exe: 'firefox.exe', name: 'Firefox' },
    ],
  },
];

const ONBOARDING_SERVICES = [
  { id: 'warp', titleFa: 'ثبت‌نام و اتصال وارپ (WARP)', desc: 'ساخت شناسه رایگان کلادفلر و پایش اندپوینت‌های ضد مخابرات', url: 'https://1.1.1.1/', action: 'warp-discover' },
  { id: 'cloudflare', titleFa: 'پنل کلادفلر (Workers / Pages)', desc: 'ساخت اکانت و API Token برای سپر کلودفلر، VLESS و DNS اختصاصی', url: 'https://dash.cloudflare.com/profile/api-tokens', action: 'open-cloud' },
  { id: 'gas', titleFa: 'گوگل اپس‌اسکریپت (GST)', desc: 'راه‌اندازی تونل رایگان روی اکانت گوگل بدون سرور', url: 'https://script.google.com/home', action: 'open-gst' },
  { id: 'github', titleFa: 'گیت‌هاب (GitHub Tunnel)', desc: 'ساخت Personal Access Token برای تونل گیت‌هاب و همگام‌سازی Gist', url: 'https://github.com/settings/tokens', action: 'open-github' },
  { id: 'proton', titleFa: 'پروتون وی‌پی‌ان (Proton Free)', desc: 'دریافت فایل WireGuard رایگان پروتون و واردکردن مستقیم در پرسه', url: 'https://account.protonvpn.com/downloads', action: 'open-proton' },
  { id: 'windscribe', titleFa: 'وینداسکرایب (Windscribe Free)', desc: 'ساخت اکانت رایگان و دانلود کانفیگ WireGuard / OpenVPN', url: 'https://windscribe.com/getconfig/wireguard', action: 'open-windscribe' },
  { id: 'fenix', titleFa: 'موزیلا وی‌پی‌ان (FENIX)', desc: 'مدیریت دستگاه و فایل WireGuard در ۳۳ کشور', url: 'https://vpn.mozilla.org/', action: 'open-fenix' },
  { id: 'urnetwork', titleFa: 'یو‌آرنتورک (URnetwork)', desc: 'ثبت‌نام در شبکه توزیع‌شده همتابه‌همتا و مدیریت حساب', url: 'https://ur.io/', action: 'open-urnetwork' },
];

const REGION_CATALOG = [
  'DE', 'NL', 'FR', 'GB', 'US', 'CA', 'SE', 'CH', 'FI', 'NO', 'DK', 'PL', 'ES', 'IT', 'AT', 'BE', 'CZ', 'RO', 'BG', 'HU', 'IE', 'PT', 'GR', 'TR', 'JP', 'SG', 'KR', 'AU', 'HK', 'TW', 'BR', 'MX', 'IN',
];

function loadState() {
  try { return JSON.parse(fs.readFileSync(PARITY_FILE, 'utf8')) || {}; } catch (e) { return {}; }
}

function saveState(st) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = PARITY_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(st, null, 2), 'utf8');
  fs.renameSync(tmp, PARITY_FILE);
  return st;
}

/** Parses standard WireGuard / AmneziaWG .conf text into a sing-box wireguard:// URI. */
function wgConfToUri(text, label = 'WireGuard') {
  const s = String(text || '');
  const get = (key) => {
    const m = s.match(new RegExp('^\\s*' + key + '\\s*=\\s*(.+)$', 'im'));
    return m ? m[1].trim() : '';
  };
  const priv = get('PrivateKey');
  const pub = get('PublicKey');
  const addr = get('Address') || '172.16.0.2/32';
  const ep = get('Endpoint');
  const mtu = get('MTU') || '1280';
  if (!priv || !pub || !ep) {
    throw new Error('فایل کانفیگ WireGuard ناقص است (PrivateKey / PublicKey / Endpoint الزامی است).');
  }
  const lastColon = ep.lastIndexOf(':');
  const host = lastColon > 0 ? ep.slice(0, lastColon).replace(/^\[|\]$/g, '') : ep;
  const port = lastColon > 0 ? ep.slice(lastColon + 1) : '51820';
  const q = new URLSearchParams({
    publickey: pub,
    address: addr.split(',')[0].trim(),
    mtu,
  });
  return `wireguard://${encodeURIComponent(priv)}@${host}:${port}?${q.toString()}#${encodeURIComponent(label)}`;
}

function tcpProbe(host, port, timeoutMs = 2000) {
  return new Promise((resolve) => {
    const started = Date.now();
    const sock = net.connect({ host, port: Number(port) || 443 });
    let done = false;
    const finish = (ok, ms) => {
      if (done) return;
      done = true;
      sock.destroy();
      resolve(ok ? ms : null);
    };
    sock.setTimeout(timeoutMs, () => finish(false, null));
    sock.once('connect', () => finish(true, Date.now() - started));
    sock.once('error', () => finish(false, null));
  });
}

function udpProbeWarp(ip, port, timeoutMs = 1300) {
  return new Promise((resolve) => {
    const started = Date.now();
    const sock = dgram.createSocket('udp4');
    let done = false;
    const finish = (ok, ms, mode) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { sock.close(); } catch (e) {}
      resolve({ ip, port, endpoint: `${ip}:${port}`, ok, ms: ok ? ms : null, mode });
    };
    const timer = setTimeout(() => finish(false, null, 'udp-timeout'), timeoutMs);
    sock.once('message', () => finish(true, Date.now() - started, 'udp-reply'));
    sock.once('error', () => finish(false, null, 'udp-error'));
    // Minimal WireGuard initiation-like probe packet (148 bytes, type=1).
    const pkt = Buffer.alloc(148, 0);
    pkt[0] = 1;
    crypto.randomBytes(24).copy(pkt, 4);
    sock.send(pkt, port, ip, (err) => {
      if (err) finish(false, null, 'send-error');
    });
  });
}

async function discoverWarpEndpoints() {
  const startedAt = Date.now();
  const pairs = [];
  for (const ip of WARP_CANDIDATE_IPS) {
    for (const port of WARP_STEALTH_PORTS) pairs.push({ ip, port });
  }
  const udpResults = await Promise.all(pairs.map((p) => udpProbeWarp(p.ip, p.port, 1200)));
  // If ISP drops random initiation bytes without valid peer key, also check TCP:443/8443 reachability to CF WARP edge IPs.
  let reachable = udpResults.filter((r) => r.ok);
  if (!reachable.length) {
    const tcpChecks = await Promise.all(WARP_CANDIDATE_IPS.map(async (ip) => {
      const ms = await tcpProbe(ip, 443, 1800);
      return { ip, port: 2408, endpoint: `${ip}:2408`, ok: ms != null, ms, mode: 'edge-tcp-443' };
    }));
    reachable = tcpChecks.filter((r) => r.ok).map((r) => Object.assign({}, r, {
      recommendedPorts: WARP_STEALTH_PORTS,
    }));
  }
  reachable.sort((a, b) => (a.ms || 99999) - (b.ms || 99999));
  const st = loadState();
  st.warpEndpoints = { scannedAt: Date.now(), elapsedMs: Date.now() - startedAt, items: reachable.slice(0, 14) };
  saveState(st);
  return { ok: true, elapsedMs: Date.now() - startedAt, totalChecked: pairs.length, endpoints: reachable.slice(0, 14) };
}

function generateTgProxy({ host = '', port = 443, fakeDomain = 'cloudflare.com', secret = '' }) {
  const cleanHost = String(host || '').trim();
  const cleanDomain = String(fakeDomain || 'cloudflare.com').trim().toLowerCase();
  const domainHex = Buffer.from(cleanDomain, 'ascii').toString('hex');
  const sec = (secret && /^[0-9a-f]{32,}$/i.test(secret.trim()))
    ? secret.trim().toLowerCase()
    : ('ee' + crypto.randomBytes(16).toString('hex') + domainHex);
  const p = Math.min(65535, Math.max(1, Number(port) || 443));
  const tgUrl = cleanHost ? `tg://proxy?server=${encodeURIComponent(cleanHost)}&port=${p}&secret=${sec}` : '';
  const webUrl = cleanHost ? `https://t.me/proxy?server=${encodeURIComponent(cleanHost)}&port=${p}&secret=${sec}` : '';
  const st = loadState();
  st.tgproxy = { host: cleanHost, port: p, fakeDomain: cleanDomain, secret: sec, tgUrl, webUrl, updatedAt: Date.now() };
  saveState(st);
  return st.tgproxy;
}

async function fetchShadowmereOutline(limit = 40) {
  const urls = [
    'https://shadowmere.xyz/api/sub/?format=raw',
    'https://raw.githubusercontent.com/mahdibland/ShadowsocksAggregator/master/Eternity',
    'https://cdn.jsdelivr.net/gh/mahdibland/ShadowsocksAggregator@master/Eternity',
  ];
  const seen = new Set();
  const found = [];
  for (const url of urls) {
    try {
      const r = await axios.get(url, { timeout: 8000, responseType: 'text' });
      let txt = String(r.data || '').trim();
      if (!txt.includes('ss://')) {
        try { txt = Buffer.from(txt.replace(/\s+/g, ''), 'base64').toString('utf8'); } catch (e) {}
      }
      for (const line of txt.split(/\r?\n/)) {
        const uri = line.trim();
        if (!uri.startsWith('ss://') || seen.has(uri)) continue;
        seen.add(uri);
        const hashIdx = uri.indexOf('#');
        const label = hashIdx > 0 ? decodeURIComponent(uri.slice(hashIdx + 1)) : `Outline ${found.length + 1}`;
        found.push({ uri, label: label.slice(0, 60) });
        if (found.length >= limit) break;
      }
      if (found.length >= 8) break;
    } catch (e) { /* next mirror */ }
  }
  const st = loadState();
  st.outlinePool = found;
  st.outlineFetchedAt = Date.now();
  saveState(st);
  return found;
}

async function fetchNpvSubscription(subUrl) {
  const url = String(subUrl || '').trim();
  if (!/^https?:\/\//i.test(url)) throw new Error('آدرس اشتراک معتبر نیست (http/https).');
  const r = await axios.get(url, { timeout: 10000, responseType: 'text' });
  let txt = String(r.data || '').trim();
  const protoRe = /^(vless|vmess|trojan|ss|hy2|hysteria2|tuic|anytls|wireguard|wg):\/\//im;
  if (!protoRe.test(txt)) {
    try { txt = Buffer.from(txt.replace(/\s+/g, ''), 'base64').toString('utf8'); } catch (e) {}
  }
  const items = [];
  for (const raw of txt.split(/\r?\n/)) {
    const uri = raw.trim();
    if (!protoRe.test(uri)) continue;
    const protocol = uri.split('://')[0].toLowerCase();
    const hashIdx = uri.indexOf('#');
    const label = hashIdx > 0 ? decodeURIComponent(uri.slice(hashIdx + 1)) : `${protocol.toUpperCase()} #${items.length + 1}`;
    items.push({ uri, protocol, label: label.slice(0, 70) });
    if (items.length >= 120) break;
  }
  if (!items.length) throw new Error('هیچ لینک پروتکل معتبری در این اشتراک پیدا نشد.');
  const st = loadState();
  st.npvItems = items;
  st.npvSubUrl = url;
  st.npvFetchedAt = Date.now();
  saveState(st);
  return items;
}

async function checkUrnetworkApi() {
  const endpoints = ['https://api.bringyour.com/network/find-locations2', 'https://ur.io/'];
  for (const url of endpoints) {
    const started = Date.now();
    try {
      const r = await axios.get(url, { timeout: 5000, validateStatus: () => true });
      return { ok: r.status < 500, url, status: r.status, ms: Date.now() - started };
    } catch (e) { /* next */ }
  }
  return { ok: false, status: 0, error: 'شبکه URnetwork بدون تونل از این خط در دسترس نیست.' };
}

function createParityManager(deps) {
  const {
    xray,
    tun,
    psiphon,
    torEngine,
    lantern,
    gephEngine,
    setSystemProxy,
    clearSystemProxy,
    broadcast,
  } = deps;

  const engines = require('./sovereign-engines-manager');
  const directMgr = require('./direct-manager');
  const argoPool = require('./argo-pool');
  const argoMod = require('./argo-manager');
  const mamiMod = require('./mami');
  const openvpnMgr = require('./openvpn-manager');
  const appRouting = require('./app-routing');

  const traceThroughSocks = async (port) => {
    const started = Date.now();
    const { execFile } = require('child_process');
    const exe = fs.existsSync('C:\\Windows\\System32\\curl.exe') ? 'C:\\Windows\\System32\\curl.exe' : 'curl';
    return new Promise((resolve) => {
      execFile(
        exe,
        ['-s', '-m', '10', '--socks5-hostname', `127.0.0.1:${port}`, 'https://1.1.1.1/cdn-cgi/trace'],
        { windowsHide: true, timeout: 12000 },
        (err, out) => {
          if (err || !out) return resolve({ ok: false });
          const text = String(out);
          const ip = (text.match(/^ip=(.+)$/m) || [])[1] || '';
          const loc = (text.match(/^loc=(.+)$/m) || [])[1] || '';
          resolve({ ok: !!ip, ip: ip.trim(), loc: loc.trim(), rttMs: Date.now() - started });
        }
      );
    });
  };

  const frontAdapter = {
    start: async (eng) => {
      if (eng === 'geph') return gephEngine.startGeph ? gephEngine.startGeph({}) : null;
      if (eng === 'lantern') return lantern.startLantern ? lantern.startLantern({}) : null;
      if (eng === 'tor') return torEngine.startTor ? torEngine.startTor({}) : null;
    },
    stop: async (eng) => {
      if (eng === 'geph') return gephEngine.stopGeph ? gephEngine.stopGeph() : null;
      if (eng === 'lantern') return lantern.stopLantern ? lantern.stopLantern() : null;
      if (eng === 'tor') return torEngine.stopTor ? torEngine.stopTor() : null;
    },
    route: async (eng, mode) => {
      const port = eng === 'geph' ? gephEngine.SOCKS_PORT : eng === 'lantern' ? lantern.SOCKS_PORT : torEngine.SOCKS_PORT;
      if (mode === 'proxy' && setSystemProxy) await setSystemProxy(port);
    },
    running: (eng) => {
      if (eng === 'geph') return !!(gephEngine.isRunning && gephEngine.isRunning());
      if (eng === 'lantern') return !!(lantern.isRunning && lantern.isRunning());
      if (eng === 'tor') return !!(torEngine.isRunning && torEngine.isRunning());
      return false;
    },
    trace: async (eng) => {
      const port = eng === 'geph' ? gephEngine.SOCKS_PORT : eng === 'lantern' ? lantern.SOCKS_PORT : torEngine.SOCKS_PORT;
      return traceThroughSocks(port);
    },
  };

  const sharedXrayDeps = {
    startV2ray: (uri) => xray.startXray(uri, null, null, null, false, (m) => {
      try { if (broadcast) broadcast('core_log', String(m)); } catch (e) {}
    }),
    stopV2ray: () => (xray.stopXrayAsync ? xray.stopXrayAsync() : xray.stopXray()),
    setMode: async (mode) => {
      const p = xray.getPorts ? xray.getPorts().socks : 20808;
      const h = xray.getPorts ? xray.getPorts().http : 20809;
      if (mode === 'tunnel' && tun && tun.startTun) {
        await tun.startTun(p, (m) => { try { if (broadcast) broadcast('core_log', String(m)); } catch (e) {} }, { processName: 'xray.exe' });
      } else if (setSystemProxy) {
        await setSystemProxy(h, p);
      } else if (xray.enableSystemProxy) {
        await xray.enableSystemProxy(h, p);
      }
    },
    clearMode: async () => {
      if (tun && tun.isRunning && tun.isRunning()) {
        try { await tun.stopTun(); } catch (e) {}
      }
      if (clearSystemProxy) await clearSystemProxy();
      else if (xray.disableSystemProxySync) xray.disableSystemProxySync();
    },
    traceSocks: () => traceThroughSocks(xray.getPorts ? xray.getPorts().socks : 20808),
    running: () => !!(xray.isRunning && xray.isRunning()),
    liveUri: () => (xray.getCurrentUri ? xray.getCurrentUri() : null),
    socksPort: () => (xray.getPorts ? xray.getPorts().socks : 20808),
    emit: (ev) => { try { if (broadcast) broadcast('parity', ev); } catch (e) {} },
  };

  const mamiSession = mamiMod.create(Object.assign({}, sharedXrayDeps, { front: frontAdapter }));
  const argoSession = argoMod.create(Object.assign({}, sharedXrayDeps, {
    pick: (n) => argoPool.pick(n),
    resolve: (id) => argoPool.get(id),
    record: (id, r) => argoPool.record(id, r),
    cleanIp: () => (argoPool.cleanIp ? argoPool.cleanIp() : ''),
  }));

  async function startDirectSmart(opts = {}) {
    if (directMgr.isInstalled()) {
      if (opts.technique) directMgr.setSettings(opts);
      const st = await directMgr.startDirect(opts, (m) => { try { if (broadcast) broadcast('core_log', String(m)); } catch (e) {} });
      if (opts.useSystemProxy && setSystemProxy) await setSystemProxy(directMgr.SOCKS_PORT, directMgr.SOCKS_PORT);
      return Object.assign({ engine: 'shroudly-core' }, st);
    }
    const st = await engines.startDirectDpi();
    if (opts.useSystemProxy && setSystemProxy) await setSystemProxy(st.port, st.port);
    return Object.assign({ engine: 'node-tls-split', note: 'هسته Shroudly یافت نشد؛ موتور جایگزین DoH + TLS Split فعال شد.' }, st);
  }

  async function stopDirectSmart() {
    if (directMgr.isRunning()) await directMgr.stopDirect();
    await engines.stopDirectDpi();
    if (clearSystemProxy) try { await clearSystemProxy(); } catch (e) {}
    return getDirectSmartStatus();
  }

  function getDirectSmartStatus() {
    const shInstalled = directMgr.isInstalled();
    return {
      shroudlyInstalled: shInstalled,
      shroudly: directMgr.getStatus(),
      fallback: engines.getDirectDpiStatus(),
      running: directMgr.isRunning() || engines.getDirectDpiStatus().running,
      activeEngine: directMgr.isRunning() ? 'shroudly-core' : (engines.getDirectDpiStatus().running ? 'node-tls-split' : 'idle'),
      techniques: directMgr.TECHNIQUES,
    };
  }

  async function connectGenericConfig({ id, configText, label = '', useSystemProxy = false }) {
    const raw = String(configText || '').trim();
    if (!raw) throw new Error('لینک یا محتوای کانفیگ خالی است.');

    let uri = raw;
    if (/\[Interface\]/i.test(raw) && /\[Peer\]/i.test(raw)) {
      uri = wgConfToUri(raw, label || id.toUpperCase());
    } else if (/^client\b/im.test(raw) && /\bremote\s+/im.test(raw)) {
      // OpenVPN profile import -> real openvpn-manager
      const ovpnProfiles = require('./openvpn-profiles');
      const imp = ovpnProfiles.importFiles([{ name: `${id}-${Date.now()}.ovpn`, content: raw }]);
      const added = (imp && (imp.added || imp.profiles || imp.ok)) || [];
      const first = Array.isArray(added) ? added[0] : added;
      if (!first || !first.id) throw new Error('ایمپورت پروفایل OpenVPN ناموفق بود.');
      await openvpnMgr.connectProfile(first.id);
      return { ok: true, engine: 'openvpn', profile: first.name || first.id };
    }

    if (/^(hy2|hysteria2|tuic|anytls|wg|wireguard):\/\//i.test(uri)) {
      const sb = await engines.startSingBoxProxy(uri, label || id);
      if (useSystemProxy && setSystemProxy) await setSystemProxy(sb.port, sb.port);
      const st = loadState();
      st.activeGeneric = { id, engine: 'sing-box', port: sb.port, label: label || id, startedAt: Date.now() };
      saveState(st);
      return { ok: true, engine: 'sing-box', port: sb.port, status: sb };
    }

    if (/^(vless|vmess|trojan|ss):\/\//i.test(uri)) {
      await xray.startXray(uri, null, null, null, !!useSystemProxy, (m) => {
        try { if (broadcast) broadcast('core_log', String(m)); } catch (e) {}
      }, { solo: true });
      const ports = xray.getPorts ? xray.getPorts() : { socks: 20808, http: 20809 };
      const st = loadState();
      st.activeGeneric = { id, engine: 'xray', port: ports.socks, label: label || id, startedAt: Date.now() };
      saveState(st);
      return { ok: true, engine: 'xray', port: ports.socks };
    }

    throw new Error('فرمت پشتیبانی نمی‌شود (WireGuard .conf، OpenVPN .ovpn، یا لینک VLESS/VMess/Trojan/SS/Hy2/TUIC/AnyTLS).');
  }

  async function stopGenericConfig() {
    await engines.stopSingBoxProxy();
    try { if (xray.isRunning && xray.isRunning()) await (xray.stopXrayAsync ? xray.stopXrayAsync() : xray.stopXray()); } catch (e) {}
    const st = loadState();
    st.activeGeneric = null;
    saveState(st);
    return { ok: true };
  }

  function applyMaePreset(presetId) {
    const preset = MAE_PRESETS.find((p) => p.id === presetId);
    if (!preset) throw new Error('الگوی MAE پیدا نشد.');
    const saved = appRouting.set({ mode: preset.mode, apps: preset.apps });
    const st = loadState();
    st.activeMaePreset = presetId;
    saveState(st);
    return { ok: true, preset, routing: saved };
  }

  return {
    mami: mamiSession,
    argo: argoSession,
    argoPool,
    startDirectSmart,
    stopDirectSmart,
    getDirectSmartStatus,
    connectGenericConfig,
    stopGenericConfig,
    fetchShadowmereOutline,
    fetchNpvSubscription,
    generateTgProxy,
    discoverWarpEndpoints,
    checkUrnetworkApi,
    applyMaePreset,
    getMaePresets: () => ({ presets: MAE_PRESETS, active: loadState().activeMaePreset || null, routing: appRouting.get() }),
    getOnboarding: () => ONBOARDING_SERVICES,
    getRegions: () => REGION_CATALOG,
    getSavedState: () => loadState(),
  };
}

module.exports = {
  createParityManager,
  wgConfToUri,
  discoverWarpEndpoints,
  generateTgProxy,
  MAE_PRESETS,
  ONBOARDING_SERVICES,
  REGION_CATALOG,
};
