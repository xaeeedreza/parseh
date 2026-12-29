'use strict';

/**
 * Parseh Smart DNS Hub (Windows parity with Android SmartDnsManager.kt)
 *
 * Unifies dns-manager.PROVIDERS with DoH templates, global + Iranian anti-sanction
 * resolvers, live concurrent RTT probing, and per-engine DNS pairing persisted in
 * ~/.mlmvpn/smart-dns-hub.json.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const dgram = require('dgram');
const dnsMgr = require('./dns-manager');
const netSettings = require('./network-settings');

const DATA_DIR = path.join(os.homedir(), '.mlmvpn');
const FILE = path.join(DATA_DIR, 'smart-dns-hub.json');

const DOH_MAP = {
  cloudflare: 'https://1.1.1.1/dns-query',
  google: 'https://8.8.8.8/dns-query',
  quad9: 'https://9.9.9.9/dns-query',
  opendns: 'https://doh.opendns.com/dns-query',
  adguard: 'https://dns.adguard-dns.com/dns-query',
  shecan: 'https://free.shecan.ir/dns-query',
  'shecan-pro': 'https://pro.shecan.ir/dns-query',
  '403': 'https://dns.403.online/dns-query',
  begzar: 'https://dns.begzar.ir/dns-query',
  electro: 'https://dns.electrotm.org/dns-query',
  radar: 'https://dns.radar.game/dns-query',
};

const EXTRA_PRESETS = [
  {
    id: 'controld',
    name: 'کنترل دی',
    en: 'Control D',
    servers: ['76.76.2.0', '76.76.10.0'],
    doh: 'https://freedns.controld.com/p0',
    group: 'global',
    note: 'سریع و قابل تنظیم برای حریم خصوصی و دور زدن محدودیت‌های نرم.',
  },
  {
    id: 'nextdns',
    name: 'نکست‌دی‌ان‌اس',
    en: 'NextDNS',
    servers: ['45.90.28.0', '45.90.30.0'],
    doh: 'https://dns.nextdns.io',
    group: 'global',
    note: 'فایروال ابری DNS با فیلتر تبلیغات و ردیاب.',
  },
];

const ENGINE_SLOTS = [
  { id: 'system', name: 'کل سیستم (ویندوز)' },
  { id: 'global', name: 'پیش‌فرض همهٔ موتورها' },
  { id: 'v2ray', name: 'V2Ray / Xray' },
  { id: 'warp', name: 'WARP / MASQUE / WG' },
  { id: 'mami', name: 'مامی (Mami)' },
  { id: 'argo', name: 'آرگو (Argo)' },
  { id: 'direct', name: 'اتصال مستقیم (DPI)' },
  { id: 'psiphon', name: 'سایفون' },
  { id: 'tor', name: 'تور' },
  { id: 'lantern', name: 'لنترن' },
  { id: 'geph', name: 'گف' },
  { id: 'gateway', name: 'گیت‌وی (SoftEther)' },
  { id: 'openvpn', name: 'اوپن‌وی‌پی‌ان' },
  { id: 'flux', name: 'فلاکس (FLUX)' },
  { id: 'multihop', name: 'چندپل (Multi-Hop)' },
  { id: 'amnezia', name: 'آمنزیا' },
  { id: 'proton', name: 'پروتون' },
  { id: 'windscribe', name: 'وینداسکرایب' },
  { id: 'fenix', name: 'فنیکس (Mozilla)' },
  { id: 'outline', name: 'اوت‌لاین' },
  { id: 'npv', name: 'NPV' },
];

function getPresets() {
  const base = (dnsMgr.PROVIDERS || []).map((p) => Object.assign({}, p, {
    doh: DOH_MAP[p.id] || null,
    category: p.group === 'iran' ? 'anti-sanction' : 'global',
  }));
  const extra = EXTRA_PRESETS.map((p) => Object.assign({}, p, { category: 'global' }));
  return [...base, ...extra];
}

function loadState() {
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (raw && typeof raw === 'object') {
      return {
        pairings: raw.pairings && typeof raw.pairings === 'object' ? raw.pairings : {},
        custom: Array.isArray(raw.custom) ? raw.custom : [],
        lastResults: raw.lastResults && typeof raw.lastResults === 'object' ? raw.lastResults : {},
        updatedAt: raw.updatedAt || null,
      };
    }
  } catch (e) { /* fresh state */ }
  return { pairings: { global: 'cloudflare' }, custom: [], lastResults: {}, updatedAt: null };
}

function saveState(st) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  st.updatedAt = Date.now();
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(st, null, 2), 'utf8');
  fs.renameSync(tmp, FILE);
  return st;
}

function buildDnsQuery(domain) {
  const labels = domain.split('.');
  const header = Buffer.from([
    0x12, 0x34, 0x01, 0x00,
    0x00, 0x01, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00,
  ]);
  const parts = [header];
  for (const l of labels) {
    const b = Buffer.from(l, 'ascii');
    parts.push(Buffer.from([b.length]), b);
  }
  parts.push(Buffer.from([0x00, 0x00, 0x01, 0x00, 0x01]));
  return Buffer.concat(parts);
}

function probeUdpDns(ip, timeoutMs = 2200) {
  return new Promise((resolve) => {
    const started = Date.now();
    const sock = dgram.createSocket('udp4');
    let done = false;
    const finish = (ok, ms, err) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { sock.close(); } catch (e) {}
      resolve({ ip, ok, ms: ok ? ms : null, error: err || null });
    };
    const timer = setTimeout(() => finish(false, null, 'timeout'), timeoutMs);
    sock.once('message', () => finish(true, Date.now() - started, null));
    sock.once('error', (e) => finish(false, null, e.message));
    const pkt = buildDnsQuery('example.com');
    sock.send(pkt, 53, ip, (err) => {
      if (err) finish(false, null, err.message);
    });
  });
}

function probeTcp53(ip, timeoutMs = 1800) {
  return new Promise((resolve) => {
    const started = Date.now();
    const sock = net.connect({ host: ip, port: 53 });
    let done = false;
    const finish = (ok, ms) => {
      if (done) return;
      done = true;
      sock.destroy();
      resolve({ ip, ok, ms: ok ? ms : null });
    };
    sock.setTimeout(timeoutMs, () => finish(false, null));
    sock.once('connect', () => finish(true, Date.now() - started));
    sock.once('error', () => finish(false, null));
  });
}

async function probeAll() {
  const st = loadState();
  const presets = [
    ...getPresets(),
    ...st.custom.map((c) => Object.assign({ category: 'custom', group: 'custom' }, c)),
  ];
  const results = await Promise.all(presets.map(async (p) => {
    const ip = (p.servers || [])[0];
    if (!ip || !net.isIP(ip)) return { id: p.id, name: p.name, ok: false, ms: null, group: p.group };
    let r = await probeUdpDns(ip, 2200);
    if (!r.ok) r = await probeTcp53(ip, 1600);
    return { id: p.id, name: p.name, en: p.en, ip, ok: r.ok, ms: r.ms, group: p.group, doh: p.doh || null };
  }));
  results.sort((a, b) => {
    if (a.ok !== b.ok) return a.ok ? -1 : 1;
    return (a.ms || 99999) - (b.ms || 99999);
  });
  st.lastResults = {};
  for (const r of results) st.lastResults[r.id] = r;
  saveState(st);
  return { ok: true, results, fastest: results.find((r) => r.ok) || null };
}

function getStatus() {
  const st = loadState();
  return {
    presets: getPresets(),
    custom: st.custom,
    engines: ENGINE_SLOTS,
    pairings: st.pairings,
    lastResults: st.lastResults,
    updatedAt: st.updatedAt,
    backendDns: netSettings.get().backendDns,
  };
}

function findPreset(presetId) {
  const st = loadState();
  return [...getPresets(), ...st.custom].find((p) => p.id === presetId) || null;
}

function setPairing(engineId, presetId) {
  const st = loadState();
  if (!ENGINE_SLOTS.some((e) => e.id === engineId)) {
    throw new Error('موتور انتخاب‌شده معتبر نیست.');
  }
  if (!presetId || presetId === 'auto' || presetId === 'none') {
    delete st.pairings[engineId];
  } else {
    const p = findPreset(presetId);
    if (!p) throw new Error('سرویس DNS انتخاب‌شده پیدا نشد.');
    st.pairings[engineId] = presetId;
  }
  saveState(st);
  return st.pairings;
}

function addCustom({ name, primary, secondary = '', doh = '' }) {
  const cleanName = String(name || '').trim().slice(0, 60);
  const ip1 = String(primary || '').trim();
  const ip2 = String(secondary || '').trim();
  if (!cleanName || !net.isIP(ip1)) throw new Error('نام و IP اولیهٔ معتبر وارد کنید.');
  if (ip2 && !net.isIP(ip2)) throw new Error('IP ثانویه معتبر نیست.');
  const st = loadState();
  const id = 'custom-' + Date.now();
  st.custom.push({
    id,
    name: cleanName,
    en: cleanName,
    servers: ip2 ? [ip1, ip2] : [ip1],
    doh: doh && /^https:\/\//i.test(doh.trim()) ? doh.trim() : null,
    group: 'custom',
    category: 'custom',
    note: 'سرویس DNS سفارشی کاربر',
  });
  saveState(st);
  return getStatus();
}

function removeCustom(id) {
  const st = loadState();
  st.custom = st.custom.filter((c) => c.id !== id);
  for (const [k, v] of Object.entries(st.pairings)) {
    if (v === id) delete st.pairings[k];
  }
  saveState(st);
  return getStatus();
}

async function applyPreset(presetId, targetEngine = 'global') {
  const p = findPreset(presetId);
  if (!p) throw new Error('سرویس DNS پیدا نشد.');
  const st = loadState();
  st.pairings[targetEngine] = presetId;
  saveState(st);

  if (targetEngine === 'system') {
    if ((dnsMgr.PROVIDERS || []).some((x) => x.id === p.id)) {
      await dnsMgr.applyProvider(p.id);
    } else {
      await dnsMgr.applyServers(p.servers, p.name);
    }
    return { ok: true, applied: 'system', preset: p };
  }

  if (targetEngine === 'global' || targetEngine === 'v2ray') {
    const val = p.doh || (p.servers && p.servers[0]) || 'system';
    netSettings.set({ backendDns: val });
    return { ok: true, applied: targetEngine, backendDns: val, preset: p };
  }

  return { ok: true, applied: targetEngine, preset: p };
}

function dnsForEngine(engineId) {
  const st = loadState();
  const id = st.pairings[engineId] || st.pairings.global;
  return id ? findPreset(id) : null;
}

module.exports = {
  getPresets,
  getStatus,
  probeAll,
  setPairing,
  addCustom,
  removeCustom,
  applyPreset,
  dnsForEngine,
  ENGINE_SLOTS,
};
