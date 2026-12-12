'use strict';
/*
  Sandbox for the build step (npm install / npm run build) using proot.
  Container hosts such as Pterodactyl block namespaces, so nested containers are not possible; proot uses
  ptrace to give the build process a virtual filesystem:
    - /app        = this deployment's build folder (the only project folder it can see)
    - /cache      = npm cache shared between builds
    - /home/builder, /tmp = private folders, wiped after each build
    - Hostify's code and data/ (database, .env, other sites) are replaced by empty folders
    - /proc only exposes a few machine info files (cpuinfo, meminfo…), not the server process;
      /proc/self is a small static stand-in (Node's process.memoryUsage() reads /proc/self/stat)
  At startup the server runs several escape attempts; the sandbox is enabled only if all of them fail.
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

const state = { ready: false, variant: null, reason: 'not tested yet', results: [] };

/** How to launch proot on this machine: executable + leading args, or null. */
function launcher() {
  if (process.env.PROOT_BIN) return { file: process.env.PROOT_BIN, pre: [] };
  if (process.platform !== 'linux') return null;
  if (process.arch === 'arm64') {
    const ld = ['/lib/ld-linux-aarch64.so.1', '/lib64/ld-linux-aarch64.so.1'].find((f) => fs.existsSync(f));
    const bin = path.join(VENDOR, 'proot-arm64');
    // Launch through the ld.so loader: no exec bit needed (zips may drop +x) and no LD_LIBRARY_PATH.
    if (ld && fs.existsSync(bin)) return { file: ld, pre: ['--library-path', VENDOR, bin] };
  }
  for (const p of ['/usr/bin/proot', '/usr/local/bin/proot']) if (fs.existsSync(p)) return { file: p, pre: [] };
  return null;
}

/** Server folders to hide (children are skipped when a parent is already hidden). */
function hiddenPaths() {
  const list = [...new Set([config.root, config.dataRoot, '/root'].map((p) => path.resolve(p)))]
    .filter((p) => p !== '/' && fs.existsSync(p))
    .sort((a, b) => a.length - b.length);
  return list.filter((p, i) => !list.slice(0, i).some((q) => p.startsWith(q + path.sep)));
}

// /proc files that Node, npm, esbuild… read. No /proc/<pid> of other processes.
const PROC_FILES = ['cpuinfo', 'meminfo', 'stat', 'uptime', 'loadavg', 'version', 'filesystems', 'mounts'];

/**
 * Build the command that runs `cmd` in the sandbox.
 * @param cmd shell command
 * @param o { dir: build folder (seen as /app), home, tmp: private folders for this run, env }
 */
function wrap(cmd, o, variant = state.variant) {
  const l = launcher();
  if (!l) throw new Error('proot is not available');
  const args = [...l.pre, '-r', '/', '--kill-on-exit'];
  for (const h of hiddenPaths()) args.push('-b', `${dirs.empty}:${h}`);
  if (variant.hideProc) {
    args.push('-b', `${o.proc || dirs.proc}:/proc`);
    for (const f of PROC_FILES) if (fs.existsSync('/proc/' + f)) args.push('-b', `/proc/${f}:/proc/${f}`);
  }
  args.push('-b', `${o.dir}:/app`, '-b', `${path.join(config.dataRoot, 'npm-cache')}:/cache`, '-b', `${o.home}:/home/builder`, '-b', `${o.tmp}:/tmp`);
  args.push('-w', '/app', '/bin/sh', '-c', cmd);
  // Project variables first; projects may not override variables that control proot or the loader.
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

// Static stand-ins for /proc/self. Tools only need them to parse: memory (rss = field 24 of stat, in pages),
// status (VmRSS) and cgroup. Values are fixed and say nothing about the host.
const FAKE_SELF = {
  stat: '2 (node) R 1 2 2 0 -1 4194560 1000 0 0 0 100 10 0 0 20 0 8 0 100 1073741824 32768 18446744073709551615 0 0 0 0 0 0 0 0 0 0 0 0 17 0 0 0 0 0 0 0 0 0 0 0 0 0 0\n',
  statm: '262144 32768 4096 1 0 65536 0\n',
  status: 'Name:\tnode\nState:\tR (running)\nPid:\t2\nPPid:\t1\nVmPeak:\t1048576 kB\nVmSize:\t1048576 kB\nVmHWM:\t131072 kB\nVmRSS:\t131072 kB\nThreads:\t8\n',
  cgroup: '0::/\n',
};

/** Create private folders for one run; returns { home, tmp, proc, cleanup }. */
function scratch() {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const root = path.join(dirs.runs, id);
  const home = path.join(root, 'home');
  const tmp = path.join(root, 'tmp');
  const proc = path.join(root, 'proc');
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(tmp, { recursive: true });
  // Per-run /proc (so one build cannot leave files for the next), with /proc/self stand-ins.
  fs.mkdirSync(path.join(proc, 'self'), { recursive: true });
  for (const [f, text] of Object.entries(FAKE_SELF)) fs.writeFileSync(path.join(proc, 'self', f), text);
  return { home, tmp, proc, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}

function execP(spec, cwd, timeout = 60000) {
  return new Promise((resolve) => {
    execFile(spec.file, spec.args, { cwd, env: spec.env, timeout, maxBuffer: 1 << 20 }, (err, stdout, stderr) => {
      resolve({ code: err ? (err.code ?? err.signal) : 0, out: String(stdout).trim(), err: String(stderr).trim() });
    });
  });
}

// Runs inside the sandbox: tries several ways to read the server's secrets.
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
let rss = 0; try { rss = process.memoryUsage().rss; } catch {}
console.log(JSON.stringify({ node: process.version, cpus: require('os').cpus().length, rss, leaks }));
`;

/** Startup self-test. Picks the first variant where Node + npm work and nothing leaks. */
async function selfTest() {
  state.results = [];
  if (config.buildSandbox === 'off') { state.reason = 'BUILD_SANDBOX=off'; return state; }
  if (!launcher()) { state.reason = 'no proot for this machine'; return state; }
  for (const d of Object.values(dirs)) fs.mkdirSync(d, { recursive: true });
  // The "empty" folders must stay empty (in case anything was written there).
  for (const d of [dirs.empty, dirs.proc]) for (const f of fs.readdirSync(d)) fs.rmSync(path.join(d, f), { recursive: true, force: true });
  const variants = [{ hideProc: true }, { hideProc: true, noSeccomp: true }, { hideProc: false }, { hideProc: false, noSeccomp: true }];
  for (const v of variants) {
    const work = path.join(dirs.runs, 'selftest-app');
    fs.rmSync(work, { recursive: true, force: true });
    fs.mkdirSync(work, { recursive: true });
    const s = scratch();
    const name = (v.hideProc ? 'hidden /proc' : 'host /proc') + (v.noSeccomp ? ', no seccomp' : '');
    try {
      const node = await execP(wrap(`node -e ${shq(ESCAPE_TEST)} ${shq(config.root)} ${shq(config.dataRoot)} ${process.pid}`, { dir: work, ...s, env: {} }, v), work);
      const npm = await execP(wrap('npm --version', { dir: work, ...s, env: {} }, v), work);
      let r = null;
      try { r = JSON.parse(node.out.split('\n').pop()); } catch { /* failed */ }
      const wrote = fs.existsSync(path.join(work, 'ok.txt'));
      const ok = Boolean(r && !r.leaks.length && wrote && npm.code === 0);
      state.results.push({ variant: name, ok, node: r ? r.node : `error ${node.code}: ${(node.err || node.out).split('\n').slice(-2).join(' | ').slice(0, 200)}`, npm: npm.code === 0 ? npm.out : `error ${npm.code}: ${npm.err.split('\n').pop().slice(0, 120)}`, leaks: r ? r.leaks : null, memoryUsage: Boolean(r && r.rss > 0), wrote });
      if (ok) { state.ready = true; state.variant = v; state.reason = `proot (${name})`; break; }
    } finally {
      s.cleanup();
      fs.rmSync(work, { recursive: true, force: true });
    }
  }
  if (!state.ready) state.reason = 'proot failed the self-test';
  return state;
}

const shq = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;

/** Machine info (logged at startup to show what the host allows). */
function machine() {
  const status = fs.existsSync('/proc/self/status') ? fs.readFileSync('/proc/self/status', 'utf8') : '';
  const pick = (k) => ((status.match(new RegExp(`^${k}:\\s*(.*)$`, 'm')) || [])[1] || '?');
  return { arch: process.arch, kernel: os.release(), seccomp: pick('Seccomp'), ptraceScope: fs.existsSync('/proc/sys/kernel/yama/ptrace_scope') ? fs.readFileSync('/proc/sys/kernel/yama/ptrace_scope', 'utf8').trim() : '?' };
}

module.exports = { selfTest, wrap, scratch, state, ready: () => state.ready, machine, hiddenPaths };
