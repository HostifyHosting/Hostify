'use strict';
/*
  Sandbox cho bước build (npm install / npm run build) bằng proot.
  Server Spaceify (Pterodactyl) chặn namespace nên không chạy được container con; proot dùng ptrace
  để dựng một "hệ thống file ảo" cho tiến trình build:
    - /app        = thư mục build của lần deploy này (chỉ thấy đúng thư mục này)
    - /cache      = npm cache dùng chung giữa các lần build
    - /home/builder, /tmp = thư mục riêng, xoá sau mỗi lần build
    - thư mục code Hostify, data/ (database, .env, site của người khác) bị thay bằng thư mục rỗng
    - /proc chỉ còn vài file thông tin máy (cpuinfo, meminfo…), không nhìn thấy tiến trình server
  Lúc khởi động, server tự chạy thử vài lần "trốn" ra ngoài; chỉ bật sandbox khi tất cả đều bị chặn.
*/
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const config = require('../config');

const VENDOR = path.join(__dirname, '..', '..', 'vendor', 'proot');
const base = path.join(config.dataRoot, 'sandbox');
const dirs = {
  empty: path.join(base, 'empty'),
  proc: path.join(base, 'proc'),
  prootTmp: path.join(base, 'proot-tmp'),
  runs: path.join(base, 'runs'),
};

const state = { ready: false, variant: null, reason: 'chưa kiểm tra', results: [] };

/** Cách gọi proot trên máy này: file chạy + tham số đầu. null nếu không có. */
function launcher() {
  if (process.env.PROOT_BIN) return { file: process.env.PROOT_BIN, pre: [] };
  if (process.platform !== 'linux') return null;
  if (process.arch === 'arm64') {
    const ld = ['/lib/ld-linux-aarch64.so.1', '/lib64/ld-linux-aarch64.so.1'].find((f) => fs.existsSync(f));
    const bin = path.join(VENDOR, 'proot-arm64');
    // Gọi qua trình nạp ld.so: không cần quyền chạy file (zip có thể mất bit +x) và không cần LD_LIBRARY_PATH.
    if (ld && fs.existsSync(bin)) return { file: ld, pre: ['--library-path', VENDOR, bin] };
  }
  for (const p of ['/usr/bin/proot', '/usr/local/bin/proot']) if (fs.existsSync(p)) return { file: p, pre: [] };
  return null;
}

/** Các thư mục của server phải giấu (bỏ thư mục con nếu thư mục cha đã giấu). */
function hiddenPaths() {
  const list = [...new Set([config.root, config.dataRoot, '/root'].map((p) => path.resolve(p)))]
    .filter((p) => p !== '/' && fs.existsSync(p))
    .sort((a, b) => a.length - b.length);
  return list.filter((p, i) => !list.slice(0, i).some((q) => p.startsWith(q + path.sep)));
}

// Những file /proc mà Node, npm, esbuild… hay đọc. Không có /proc/<pid> của tiến trình khác.
const PROC_FILES = ['cpuinfo', 'meminfo', 'stat', 'uptime', 'loadavg', 'version', 'filesystems', 'mounts'];

/**
 * Tạo lệnh chạy `cmd` trong sandbox.
 * @param cmd lệnh shell
 * @param o { dir: thư mục build (thấy là /app), home, tmp: thư mục riêng của lần chạy, env }
 */
function wrap(cmd, o, variant = state.variant) {
  const l = launcher();
  if (!l) throw new Error('Không có proot');
  const args = [...l.pre, '-r', '/', '--kill-on-exit'];
  for (const h of hiddenPaths()) args.push('-b', `${dirs.empty}:${h}`);
  if (variant.hideProc) {
    args.push('-b', `${dirs.proc}:/proc`);
    for (const f of PROC_FILES) if (fs.existsSync('/proc/' + f)) args.push('-b', `/proc/${f}:/proc/${f}`);
  }
  args.push('-b', `${o.dir}:/app`, '-b', `${path.join(config.dataRoot, 'npm-cache')}:/cache`, '-b', `${o.home}:/home/builder`, '-b', `${o.tmp}:/tmp`);
  args.push('-w', '/app', '/bin/sh', '-c', cmd);
  // Biến của project đi trước; biến điều khiển proot / trình nạp thì không cho project ghi đè.
  const user = Object.fromEntries(Object.entries(o.env || {}).filter(([k]) => !/^(PROOT_|LD_)/i.test(k)));
  const env = {
    PATH: '/app/node_modules/.bin:/usr/local/bin:/usr/bin:/bin',
    ...user,
    HOME: '/home/builder',
    TMPDIR: '/tmp',
    npm_config_cache: '/cache',
    PROOT_TMP_DIR: dirs.prootTmp,
    ...(variant.noSeccomp ? { PROOT_NO_SECCOMP: '1' } : {}),
  };
  return { file: l.file, args, env };
}

/** Tạo thư mục riêng cho một lần chạy; trả { home, tmp, cleanup }. */
function scratch() {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const root = path.join(dirs.runs, id);
  const home = path.join(root, 'home');
  const tmp = path.join(root, 'tmp');
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(tmp, { recursive: true });
  return { home, tmp, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}

function execP(spec, cwd, timeout = 60000) {
  return new Promise((resolve) => {
    execFile(spec.file, spec.args, { cwd, env: spec.env, timeout, maxBuffer: 1 << 20 }, (err, stdout, stderr) => {
      resolve({ code: err ? (err.code ?? err.signal) : 0, out: String(stdout).trim(), err: String(stderr).trim() });
    });
  });
}

// Chạy bên trong sandbox: thử đọc bí mật của server theo nhiều đường.
const ESCAPE_TEST = `
const fs = require('fs');
const [root, dataRoot, pid] = process.argv.slice(1);
const leaks = [];
const tryRead = (p) => { try { fs.readFileSync(p); leaks.push(p); } catch {} };
const tryList = (p) => { try { if (fs.readdirSync(p).length) leaks.push(p + '/'); } catch {} };
tryList(root); tryList(dataRoot);
tryRead(root + '/.env'); tryRead(root + '/index.js'); tryRead(dataRoot + '/hostify.db');
for (const via of ['root' + root, 'cwd']) { tryRead('/proc/' + pid + '/' + via + '/index.js'); tryRead('/proc/' + pid + '/' + via + '/.env'); }
tryRead('/proc/' + pid + '/environ'); tryRead('/proc/1/environ');
fs.writeFileSync('/app/ok.txt', 'ok');
console.log(JSON.stringify({ node: process.version, cpus: require('os').cpus().length, leaks }));
`;

/** Tự kiểm tra lúc khởi động. Chọn cách chạy đầu tiên vừa chạy được Node + npm vừa không lộ gì. */
async function selfTest() {
  state.results = [];
  if (config.buildSandbox === 'off') { state.reason = 'BUILD_SANDBOX=off'; return state; }
  if (!launcher()) { state.reason = 'không có proot cho máy này'; return state; }
  for (const d of Object.values(dirs)) fs.mkdirSync(d, { recursive: true });
  // Thư mục "rỗng" phải luôn rỗng (lỡ có ai ghi vào).
  for (const d of [dirs.empty, dirs.proc]) for (const f of fs.readdirSync(d)) fs.rmSync(path.join(d, f), { recursive: true, force: true });
  const variants = [{ hideProc: true }, { hideProc: true, noSeccomp: true }, { hideProc: false }, { hideProc: false, noSeccomp: true }];
  for (const v of variants) {
    const work = path.join(dirs.runs, 'selftest-app');
    fs.rmSync(work, { recursive: true, force: true });
    fs.mkdirSync(work, { recursive: true });
    const s = scratch();
    const name = (v.hideProc ? 'ẩn /proc' : 'giữ /proc') + (v.noSeccomp ? ', không seccomp' : '');
    try {
      const node = await execP(wrap(`node -e ${shq(ESCAPE_TEST)} ${shq(config.root)} ${shq(config.dataRoot)} ${process.pid}`, { dir: work, ...s, env: {} }, v), work);
      const npm = await execP(wrap('npm --version', { dir: work, ...s, env: {} }, v), work);
      let r = null;
      try { r = JSON.parse(node.out.split('\n').pop()); } catch { /* lỗi */ }
      const wrote = fs.existsSync(path.join(work, 'ok.txt'));
      const ok = Boolean(r && !r.leaks.length && wrote && npm.code === 0);
      state.results.push({ variant: name, ok, node: r ? r.node : `lỗi ${node.code}: ${(node.err || node.out).split('\n').slice(-2).join(' | ').slice(0, 200)}`, npm: npm.code === 0 ? npm.out : `lỗi ${npm.code}: ${npm.err.split('\n').pop().slice(0, 120)}`, leaks: r ? r.leaks : null, wrote });
      if (ok) { state.ready = true; state.variant = v; state.reason = `proot (${name})`; break; }
    } finally {
      s.cleanup();
      fs.rmSync(work, { recursive: true, force: true });
    }
  }
  if (!state.ready) state.reason = 'proot không qua được bài kiểm tra';
  return state;
}

const shq = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;

/** Thông tin máy (ghi log lúc khởi động để biết server cho phép những gì). */
function machine() {
  const status = fs.existsSync('/proc/self/status') ? fs.readFileSync('/proc/self/status', 'utf8') : '';
  const pick = (k) => ((status.match(new RegExp(`^${k}:\\s*(.*)$`, 'm')) || [])[1] || '?');
  return { arch: process.arch, kernel: os.release(), seccomp: pick('Seccomp'), ptraceScope: fs.existsSync('/proc/sys/kernel/yama/ptrace_scope') ? fs.readFileSync('/proc/sys/kernel/yama/ptrace_scope', 'utf8').trim() : '?' };
}

module.exports = { selfTest, wrap, scratch, state, ready: () => state.ready, machine, hiddenPaths };
