'use strict';

/**
 * Parseh Multi-Hop Chained Tunnel Manager (Windows parity with Android MultiHopManager.kt)
 *
 * Chains 2 or 3 hops through sing-box `detour` (Hysteria2, TUIC, AnyTLS, WireGuard, SOCKS5,
 * VLESS, VMess, Trojan, Shadowsocks) exposing a unified local mixed proxy on 127.0.0.1:20835,
 * with optional Windows system proxy toggle.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const xrayMgr = require('./xray-manager');

const DATA_DIR = path.join(os.homedir(), '.mlmvpn');
const CFG_FILE = path.join(DATA_DIR, 'multihop-singbox.json');
const STATE_FILE = path.join(DATA_DIR, 'multihop-state.json');
const MULTIHOP_PORT = 20835;

let proc = null;
let logs = [];
let state = {
  running: false,
  port: MULTIHOP_PORT,
  hops: [],
  useSystemProxy: false,
  startedAt: 0,
  lastError: null,
};

function log(msg) {
  const line = `[${new Date().toLocaleTimeString('en-GB', { hour12: false })}] [MultiHop] ${msg}`;
  logs.push(line);
  if (logs.length > 250) logs.length = 250;
}

function getUnpackedDir() {
  return __dirname.toLowerCase().includes('.asar')
    ? __dirname.replace(/\.asar/gi, '.asar.unpacked')
    : __dirname;
}

function findSingBoxExe() {
  const candidates = [
    path.join(getUnpackedDir(), 'core', 'sing-box.exe'),
    path.join(__dirname, 'core', 'sing-box.exe'),
  ];
  try {
    const corePaths = require('./core-paths');
    candidates.unshift(corePaths.file('singbox', 'sing-box.exe', candidates[0]));
  } catch (e) {}
  return candidates.find((p) => p && fs.existsSync(p)) || null;
}

function loadSaved() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch (e) { return { entry: '', middle: '', exit: '' }; }
}

function saveConfig(c) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(STATE_FILE, JSON.stringify(c, null, 2), 'utf8');
  } catch (e) {}
}

function parseHopToSingBox(raw, tag, detourTag) {
  const input = String(raw || '').trim();
  if (!input) throw new Error(`نشانی هاپ «${tag}» خالی است.`);

  let out;
  if (/^(direct|none)$/i.test(input)) {
    return { type: 'direct', tag };
  }

  if (/^socks5?:\/\//i.test(input)) {
    const u = new URL(input.replace(/^socks5:\/\//i, 'socks://'));
    out = {
      type: 'socks',
      tag,
      server: u.hostname,
      server_port: Number(u.port) || 1080,
      version: '5',
    };
    if (u.username) out.username = decodeURIComponent(u.username);
    if (u.password) out.password = decodeURIComponent(u.password);
  } else if (/^https?:\/\//i.test(input)) {
    const u = new URL(input);
    out = {
      type: 'http',
      tag,
      server: u.hostname,
      server_port: Number(u.port) || 8080,
    };
    if (u.username) out.username = decodeURIComponent(u.username);
    if (u.password) out.password = decodeURIComponent(u.password);
  } else if (/^(hy2|hysteria2):\/\//i.test(input)) {
    const u = new URL(input.replace(/^hy2:\/\//i, 'hysteria2://'));
    const q = u.searchParams;
    out = {
      type: 'hysteria2',
      tag,
      server: u.hostname,
      server_port: Number(u.port) || 443,
      password: decodeURIComponent(u.username || ''),
      tls: { enabled: true, server_name: q.get('sni') || u.hostname, insecure: q.get('insecure') === '1' },
    };
    if (q.get('obfs') === 'salamander' && q.get('obfs-password')) {
      out.obfs = { type: 'salamander', password: q.get('obfs-password') };
    }
  } else if (/^tuic:\/\//i.test(input)) {
    const u = new URL(input);
    const q = u.searchParams;
    out = {
      type: 'tuic',
      tag,
      server: u.hostname,
      server_port: Number(u.port) || 443,
      uuid: decodeURIComponent(u.username || ''),
      password: decodeURIComponent(u.password || ''),
      congestion_control: q.get('congestion_control') || 'bbr',
      tls: {
        enabled: true,
        server_name: q.get('sni') || u.hostname,
        alpn: (q.get('alpn') || 'h3').split(','),
        insecure: q.get('allow_insecure') === '1' || q.get('insecure') === '1',
      },
    };
  } else if (/^anytls:\/\//i.test(input)) {
    const u = new URL(input);
    const q = u.searchParams;
    out = {
      type: 'anytls',
      tag,
      server: u.hostname,
      server_port: Number(u.port) || 443,
      password: decodeURIComponent(u.username || ''),
      tls: { enabled: true, server_name: q.get('sni') || u.hostname, insecure: q.get('insecure') === '1' },
    };
  } else if (/^(wg|wireguard):\/\//i.test(input)) {
    const u = new URL(input.replace(/^wg:\/\//i, 'wireguard://'));
    const q = u.searchParams;
    out = {
      type: 'wireguard',
      tag,
      server: u.hostname,
      server_port: Number(u.port) || 2408,
      local_address: (q.get('address') || '172.16.0.2/32').split(',').map((s) => s.trim()).filter(Boolean),
      private_key: decodeURIComponent(u.username || q.get('privateKey') || ''),
      peer_public_key: q.get('publickey') || q.get('publicKey') || '',
      reserved: (q.get('reserved') || '').split(',').map((x) => parseInt(x, 10)).filter(Number.isFinite),
      mtu: Number(q.get('mtu')) || 1280,
    };
  } else if (/^vless:\/\//i.test(input)) {
    const u = new URL(input);
    const q = u.searchParams;
    out = {
      type: 'vless',
      tag,
      server: u.hostname,
      server_port: Number(u.port) || 443,
      uuid: decodeURIComponent(u.username || ''),
    };
    const flow = q.get('flow');
    if (flow) out.flow = flow;
    const sec = (q.get('security') || '').toLowerCase();
    if (sec === 'tls' || sec === 'reality') {
      out.tls = { enabled: true, server_name: q.get('sni') || q.get('host') || u.hostname, insecure: q.get('allowInsecure') === '1' };
      if (q.get('fp')) out.tls.utls = { enabled: true, fingerprint: q.get('fp') };
      if (sec === 'reality' && q.get('pbk')) {
        out.tls.reality = { enabled: true, public_key: q.get('pbk'), short_id: q.get('sid') || '' };
      }
    }
    const netType = (q.get('type') || 'tcp').toLowerCase();
    if (netType === 'ws') {
      out.transport = { type: 'ws', path: q.get('path') || '/', headers: q.get('host') ? { Host: q.get('host') } : undefined };
    } else if (netType === 'grpc') {
      out.transport = { type: 'grpc', service_name: q.get('serviceName') || '' };
    }
  } else if (/^trojan:\/\//i.test(input)) {
    const u = new URL(input);
    const q = u.searchParams;
    out = {
      type: 'trojan',
      tag,
      server: u.hostname,
      server_port: Number(u.port) || 443,
      password: decodeURIComponent(u.username || ''),
      tls: { enabled: true, server_name: q.get('sni') || u.hostname, insecure: q.get('allowInsecure') === '1' },
    };
    if ((q.get('type') || '').toLowerCase() === 'ws') {
      out.transport = { type: 'ws', path: q.get('path') || '/', headers: q.get('host') ? { Host: q.get('host') } : undefined };
    }
  } else if (/^vmess:\/\//i.test(input)) {
    const v = xrayMgr.parseVmessUri(input);
    if (!v) throw new Error('لینک VMess معتبر نیست.');
    out = {
      type: 'vmess',
      tag,
      server: v.address,
      server_port: Number(v.port) || 443,
      uuid: v.id,
      security: v.security || 'auto',
      alter_id: Number(v.alterId) || 0,
    };
    if (v.tls === 'tls') {
      out.tls = { enabled: true, server_name: v.sni || v.host || v.address, insecure: false };
    }
    if (v.net === 'ws') {
      out.transport = { type: 'ws', path: v.path || '/', headers: v.host ? { Host: v.host } : undefined };
    } else if (v.net === 'grpc') {
      out.transport = { type: 'grpc', service_name: v.path || '' };
    }
  } else if (/^ss:\/\//i.test(input)) {
    const ss = xrayMgr.parseShadowsocksUri(input);
    if (!ss) throw new Error('لینک Shadowsocks معتبر نیست.');
    out = {
      type: 'shadowsocks',
      tag,
      server: ss.address,
      server_port: Number(ss.port),
      method: ss.method,
      password: ss.password,
    };
  } else {
    throw new Error(`فرمت لینک هاپ «${tag}» پشتیبانی نمی‌شود.`);
  }

  if (detourTag) out.detour = detourTag;
  return out;
}

function buildChainConfig({ entry, middle = '', exit }) {
  const hopsRaw = [
    { label: 'entry', uri: entry },
    ...(middle && middle.trim() ? [{ label: 'middle', uri: middle }] : []),
    { label: 'exit', uri: exit },
  ];
  const outbounds = [];
  let prevTag = null;
  for (let i = 0; i < hopsRaw.length; i++) {
    const tag = `hop-${i + 1}-${hopsRaw[i].label}`;
    outbounds.push(parseHopToSingBox(hopsRaw[i].uri, tag, prevTag));
    prevTag = tag;
  }
  outbounds.push({ type: 'direct', tag: 'direct' });
  return {
    cfg: {
      log: { level: 'warn' },
      inbounds: [{ type: 'mixed', tag: 'mh-in', listen: '127.0.0.1', listen_port: MULTIHOP_PORT }],
      outbounds,
      route: { final: prevTag },
    },
    hops: outbounds.filter((o) => o.tag.startsWith('hop-')).map((o) => ({ tag: o.tag, type: o.type, server: o.server || 'direct', port: o.server_port || 0, detour: o.detour || null })),
  };
}

async function start({ entry, middle = '', exit, useSystemProxy = false }) {
  const exe = findSingBoxExe();
  if (!exe) throw new Error('فایل اجرایی sing-box.exe در پوشهٔ core یافت نشد.');
  if (!exit || !String(exit).trim()) throw new Error('هاپ خروجی (Exit) الزامی است.');
  const safeEntry = entry && String(entry).trim() ? String(entry).trim() : 'direct';

  await stop();
  const { cfg, hops } = buildChainConfig({ entry: safeEntry, middle, exit });
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(CFG_FILE, JSON.stringify(cfg, null, 2), 'utf8');
  saveConfig({ entry: safeEntry, middle: middle || '', exit });

  proc = spawn(exe, ['run', '-c', CFG_FILE], { windowsHide: true });
  state = {
    running: true,
    port: MULTIHOP_PORT,
    hops,
    useSystemProxy: !!useSystemProxy,
    startedAt: Date.now(),
    lastError: null,
  };
  proc.stderr.on('data', (d) => {
    const msg = String(d || '').trim();
    if (msg) log(msg.slice(0, 220));
  });
  proc.once('exit', (code) => {
    const wasRunning = state.running;
    state.running = false;
    proc = null;
    if (wasRunning && code && code !== 0) {
      state.lastError = `خروج هسته با کد ${code}`;
      log(`خروج غیرمنتظره: کد ${code}`);
    }
  });

  if (useSystemProxy) {
    try { await xrayMgr.enableSystemProxy(true, MULTIHOP_PORT); } catch (e) { log('فعال‌سازی پروکسی سیستم ناموفق: ' + e.message); }
  }
  log(`اتصال زنجیره‌ای ${hops.length}‌پله روی پورت ${MULTIHOP_PORT} فعال شد (${hops.map((h) => h.type).join(' → ')}).`);
  return getStatus();
}

async function stop() {
  const usedProxy = state.useSystemProxy;
  if (proc) {
    try { proc.kill('SIGKILL'); } catch (e) {}
    proc = null;
  }
  if (usedProxy) {
    try { xrayMgr.disableSystemProxySync(); } catch (e) {}
  }
  state.running = false;
  state.useSystemProxy = false;
  return getStatus();
}

function stopSync() {
  if (proc) { try { proc.kill(); } catch (e) {} proc = null; }
  if (state.useSystemProxy) { try { xrayMgr.disableSystemProxySync(); } catch (e) {} }
  state.running = false;
  state.useSystemProxy = false;
}

function getStatus() {
  return Object.assign({ saved: loadSaved() }, state);
}

module.exports = {
  MULTIHOP_PORT,
  buildChainConfig,
  parseHopToSingBox,
  start,
  stop,
  stopSync,
  getStatus,
  getLogs: () => logs.slice(),
};
