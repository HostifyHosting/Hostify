'use strict';
// Build project có package.json (React, Vite, Vue, Svelte, Astro, Next export, Angular…):
// npm install → npm run build → tìm thư mục kết quả → xoá node_modules.
// Lệnh build là mã của chủ repo nên chạy trong sandbox proot (xem sandbox.js): không thấy code, .env,
// database hay site của người khác. Không có sandbox thì chỉ tài khoản được phép mới build (BUILD_FOR).
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const config = require('../config');
const { HttpError } = require('../validate');
const sandbox = require('./sandbox');

const npmCache = path.join(config.dataRoot, 'npm-cache');
fs.mkdirSync(npmCache, { recursive: true });

// Mỗi lần chỉ một build, để không vắt kiệt RAM/CPU của server.
let lock = Promise.resolve();
function exclusive(fn) {
  const run = lock.then(fn, fn);
  lock = run.catch(() => {});
  return run;
}

/**
 * Framework → thư mục kết quả mặc định và có phải SPA (cần trả index.html cho mọi đường dẫn) không.
 * Thứ tự quan trọng: Astro/Nuxt/SvelteKit… cũng dùng Vite bên trong nên phải xét trước Vite.
 */
const FRAMEWORKS = [
  { id: 'next', name: 'Next.js (static export)', dep: 'next', out: ['out'] },
  { id: 'nuxt', name: 'Nuxt', dep: 'nuxt', out: ['.output/public', 'dist'], build: 'generate' },
  { id: 'astro', name: 'Astro', dep: 'astro', out: ['dist'] },
  { id: 'sveltekit', name: 'SvelteKit', dep: '@sveltejs/kit', out: ['build'] },
  { id: 'gatsby', name: 'Gatsby', dep: 'gatsby', out: ['public'] },
  { id: 'docusaurus', name: 'Docusaurus', dep: '@docusaurus/core', out: ['build'] },
  { id: 'vitepress', name: 'VitePress', dep: 'vitepress', out: ['docs/.vitepress/dist', '.vitepress/dist'] },
  { id: 'angular', name: 'Angular', dep: '@angular/core', out: [], spa: true },
  { id: 'cra', name: 'Create React App', dep: 'react-scripts', out: ['build'], spa: true },
  { id: 'vue-cli', name: 'Vue CLI', dep: '@vue/cli-service', out: ['dist'], spa: true },
  { id: 'vite', name: 'Vite', dep: 'vite', out: ['dist'], spa: true },
  { id: 'parcel', name: 'Parcel', dep: 'parcel', out: ['dist'], spa: true },
  { id: 'webpack', name: 'Webpack', dep: 'webpack', out: ['dist', 'build'] },
];

function readPkg(dir) {
  const f = path.join(dir, 'package.json');
  if (!fs.existsSync(f)) return null;
  try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { throw new HttpError(400, 'package.json không phải JSON hợp lệ: ' + e.message); }
}

function detect(pkg) {
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  return FRAMEWORKS.find((f) => deps[f.dep]) || null;
}

/** Có cần build không? Trả kế hoạch hoặc null (web tĩnh như cũ). */
function plan(dir, cfg) {
  const pkg = readPkg(dir);
  if (!pkg) return null;
  const scripts = pkg.scripts || {};
  const fw = detect(pkg);
  let buildCommand = cfg.buildCommand;
  if (buildCommand === undefined) {
    if (fw && fw.build && scripts[fw.build]) buildCommand = `npm run ${fw.build}`;
    else if (scripts.build) buildCommand = 'npm run build';
  }
  if (!buildCommand) return null; // package.json chỉ để khai báo, không có bước build
  let installCommand = cfg.installCommand;
  if (installCommand === undefined) {
    installCommand = fs.existsSync(path.join(dir, 'package-lock.json')) || fs.existsSync(path.join(dir, 'npm-shrinkwrap.json'))
      ? 'npm ci --include=dev'
      : 'npm install --include=dev';
    installCommand += ' --no-audit --no-fund --loglevel=error';
  }
  return { framework: fw, installCommand, buildCommand, lockfile: ['yarn.lock', 'pnpm-lock.yaml', 'bun.lockb'].find((f) => fs.existsSync(path.join(dir, f))) };
}

const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;

/** Chạy một lệnh shell (spec = { file, args, env }) trong thư mục build, đẩy log theo từng dòng. */
function exec(cmd, spec, { cwd, log, timeoutMs }) {
  return new Promise((resolve, reject) => {
    log(`$ ${cmd}`);
    const child = spawn(spec.file, spec.args, { cwd, env: spec.env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let buf = '';
    let lines = 0;
    const flush = (all) => {
      const parts = buf.split(/\r?\n|\r/);
      buf = all ? '' : parts.pop();
      for (const l of parts) {
        const t = l.replace(ANSI, '').trimEnd();
        if (!t) continue;
        if (++lines <= 400) log('  ' + t.slice(0, 400));
        else if (lines === 401) log('  … (bớt log cho gọn)');
      }
    };
    const onData = (d) => { buf += d.toString('utf8'); if (buf.length > 4096 || buf.includes('\n')) flush(false); };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    const kill = () => { try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); } };
    const timer = setTimeout(() => { kill(); reject(new HttpError(400, `Lệnh chạy quá ${Math.round(timeoutMs / 60000)} phút nên bị dừng.`)); }, timeoutMs);
    child.on('error', (e) => { clearTimeout(timer); reject(new HttpError(400, `Không chạy được lệnh: ${e.message}`)); });
    child.on('close', (code) => {
      clearTimeout(timer);
      flush(true);
      if (code === 0) resolve();
      else reject(new HttpError(400, `Lệnh "${cmd}" lỗi (mã ${code}). Xem log phía trên.`));
    });
  });
}

function hasIndex(dir) {
  return fs.existsSync(path.join(dir, 'index.html'));
}

/** Tìm thư mục kết quả sau khi build. */
function findOutput(dir, fw, cfgOut) {
  if (cfgOut) {
    if (!fs.existsSync(path.join(dir, cfgOut))) throw new HttpError(400, `Build xong nhưng không có thư mục "${cfgOut}" (outputDirectory trong hostify.json).`);
    return cfgOut;
  }
  const candidates = [...(fw ? fw.out : []), 'dist', 'build', 'out', 'public', '.output/public'];
  if (fw && fw.id === 'angular') {
    // Angular: dist/<tên>/browser (v17+) hoặc dist/<tên>
    const dist = path.join(dir, 'dist');
    if (fs.existsSync(dist)) {
      for (const name of fs.readdirSync(dist)) candidates.unshift(`dist/${name}`, `dist/${name}/browser`);
    }
  }
  const found = candidates.find((c) => hasIndex(path.join(dir, c)));
  if (found) return found;
  if (fw && fw.id === 'next') throw new HttpError(400, 'Next.js cần xuất tĩnh: thêm output: "export" vào next.config.js. Hostify chưa chạy được Next.js server.');
  const any = candidates.find((c) => fs.existsSync(path.join(dir, c)));
  if (any) return any;
  throw new HttpError(400, 'Build xong nhưng không thấy thư mục kết quả (dist, build, out…). Đặt "outputDirectory" trong hostify.json.');
}

/**
 * Build nếu cần. Trả { outputDirectory, spa, framework } hoặc null nếu không phải project cần build.
 * @param opts { dir, cfg, env (biến môi trường của project), log, allowed }
 */
async function maybeBuild({ dir, cfg, env, log, allowed }) {
  const p = plan(dir, cfg);
  if (!p) return null;
  if (!allowed) {
    log('Có package.json với lệnh build, nhưng tài khoản chưa được bật quyền build trên server.');
    log('Nhờ admin bật "Cho build" cho tài khoản, hoặc build sẵn bằng GitHub Actions (xem Tài liệu). Tạm deploy các file như hiện có.');
    return null;
  }
  return exclusive(async () => {
    const started = Date.now();
    const boxed = sandbox.ready();
    log(`Phát hiện ${p.framework ? p.framework.name : 'project Node'}${p.lockfile ? ` (có ${p.lockfile}, cài bằng npm)` : ''}. Bắt đầu build${boxed ? ' trong sandbox' : ''}…`);
    const common = {
      LANG: 'C.UTF-8',
      TERM: 'dumb',
      NO_COLOR: '1',
      CI: '1',
      npm_config_update_notifier: 'false',
      npm_config_fund: 'false',
      npm_config_audit: 'false',
      NEXT_TELEMETRY_DISABLED: '1',
      ASTRO_TELEMETRY_DISABLED: '1',
      GATSBY_TELEMETRY_DISABLED: '1',
      NODE_OPTIONS: `--max-old-space-size=${config.buildMemoryMb}`,
      HOSTIFY: '1',
    };
    const s = sandbox.scratch();
    // Biến môi trường của project (vd VITE_API_URL) dùng được lúc build.
    const specFor = (cmd, extra) => {
      if (boxed) return sandbox.wrap(cmd, { dir, home: s.home, tmp: s.tmp, env: { ...common, ...env, ...extra } });
      const nodeDir = path.dirname(process.execPath);
      return {
        file: 'sh',
        args: ['-c', cmd],
        env: {
          PATH: `${path.join(dir, 'node_modules', '.bin')}:${nodeDir}:${process.env.PATH || '/usr/local/bin:/usr/bin:/bin'}`,
          HOME: s.home,
          TMPDIR: s.tmp,
          npm_config_cache: npmCache,
          ...common, ...env, ...extra,
        },
      };
    };
    const timeoutMs = config.buildTimeoutMs;
    const deadline = started + timeoutMs;
    const left = () => Math.max(1000, deadline - Date.now());
    try {
      if (p.installCommand) await exec(p.installCommand, specFor(p.installCommand, {}), { cwd: dir, log, timeoutMs: left() });
      await exec(p.buildCommand, specFor(p.buildCommand, { NODE_ENV: 'production' }), { cwd: dir, log, timeoutMs: left() });
      // node_modules chỉ cần lúc build; xoá cho nhẹ ổ đĩa. Symlink do build tạo ra cũng bỏ hết
      // (không để một link trỏ ra ngoài, vd tới file của server, bị phục vụ như file tĩnh).
      cleanup(dir);
      const outputDirectory = findOutput(dir, p.framework, cfg.outputDirectory);
      log(`Build xong sau ${((Date.now() - started) / 1000).toFixed(0)} giây. Thư mục kết quả: ${outputDirectory}/`);
      return { outputDirectory, spa: Boolean(p.framework && p.framework.spa), framework: p.framework ? p.framework.id : 'node' };
    } finally {
      cleanup(dir);
      s.cleanup();
    }
  });
}

/** Xoá node_modules và mọi symlink trong thư mục build. */
function cleanup(dir) {
  fs.rmSync(path.join(dir, 'node_modules'), { recursive: true, force: true });
  const walk = (d) => {
    let entries;
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const p = path.join(d, e.name);
      if (e.isSymbolicLink()) fs.rmSync(p, { force: true });
      else if (e.isDirectory()) walk(p);
      else if (!e.isFile()) fs.rmSync(p, { force: true }); // fifo, socket…
    }
  };
  walk(dir);
}

/** Đếm file + dung lượng của thư mục (sau build). */
function measure(dir) {
  let files = 0;
  let bytes = 0;
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) { files++; bytes += fs.statSync(p).size; }
    }
  };
  walk(dir);
  return { files, bytes };
}

module.exports = { maybeBuild, plan, detect, measure, cleanup, FRAMEWORKS };
