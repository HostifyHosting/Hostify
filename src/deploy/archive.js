'use strict';
// Giải nén tar / tar.gz / zip vào bộ nhớ rồi trả danh sách file đã làm sạch đường dẫn.
// Không ghi symlink, không cho ../, giới hạn số file và tổng dung lượng.
const zlib = require('zlib');
const { promisify } = require('util');
const { HttpError } = require('../validate');

const gunzip = promisify(zlib.gunzip);

/** Chuẩn hoá đường dẫn tương đối; trả null nếu không an toàn. */
function cleanPath(p) {
  const parts = [];
  for (const seg of String(p).replace(/\\/g, '/').split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') return null;
    if (/[\x00-\x1f]/.test(seg) || seg.length > 255) return null;
    parts.push(seg);
  }
  if (!parts.length || parts.join('/').length > 1024) return null;
  return parts.join('/');
}

class Collector {
  constructor(limits) {
    this.limits = limits;
    this.files = new Map();
    this.bytes = 0;
    this.meta = {};
  }
  add(rawPath, data) {
    const p = cleanPath(rawPath);
    if (!p) return;
    // Rác của macOS / git: không deploy.
    if (/(^|\/)(\._[^/]*|\.DS_Store|__MACOSX|\.git|node_modules)(\/|$)/.test(p)) return;
    if (this.files.size >= this.limits.maxFiles) throw new HttpError(413, `Quá nhiều file (tối đa ${this.limits.maxFiles}).`);
    this.bytes += data.length;
    if (this.bytes > this.limits.maxBytes) throw new HttpError(413, `Mã nguồn quá lớn (tối đa ${Math.round(this.limits.maxBytes / 1048576)} MB).`);
    this.files.set(p, data);
  }
}

function parseOctal(buf, start, len) {
  const s = buf.toString('latin1', start, start + len).replace(/\0.*$/, '').trim();
  return s ? parseInt(s, 8) : 0;
}

function parsePax(data) {
  const out = {};
  let i = 0;
  while (i < data.length) {
    const sp = data.indexOf(0x20, i);
    if (sp < 0) break;
    const len = parseInt(data.toString('latin1', i, sp), 10);
    if (!len || len < 0) break;
    const rec = data.toString('utf8', sp + 1, i + len - 1);
    const eq = rec.indexOf('=');
    if (eq > 0) out[rec.slice(0, eq)] = rec.slice(eq + 1);
    i += len;
  }
  return out;
}

function untar(buf, col) {
  let off = 0;
  let longName = null;
  let pax = {};
  while (off + 512 <= buf.length) {
    const h = buf.subarray(off, off + 512);
    if (h.every((b) => b === 0)) break;
    const size = parseOctal(h, 124, 12);
    const type = String.fromCharCode(h[156] || 48);
    let name = h.toString('utf8', 0, 100).replace(/\0.*$/s, '');
    const prefix = h.toString('utf8', 345, 500).replace(/\0.*$/s, '');
    if (prefix && h.toString('latin1', 257, 262) === 'ustar') name = prefix + '/' + name;
    const start = off + 512;
    const end = start + size;
    if (end > buf.length) throw new HttpError(400, 'File tar bị hỏng.');
    const body = buf.subarray(start, end);
    off = start + Math.ceil(size / 512) * 512;

    if (type === 'g') { Object.assign(col.meta, parsePax(body)); continue; }
    if (type === 'x') { pax = parsePax(body); continue; }
    if (type === 'L') { longName = body.toString('utf8').replace(/\0.*$/s, ''); continue; }
    const finalName = pax.path || longName || name;
    pax = {};
    longName = null;
    if (type === '0' || type === '\0' || type === '7') col.add(finalName, Buffer.from(body));
    // Thư mục, symlink, hardlink, thiết bị… đều bỏ qua.
  }
}

function unzip(buf, col) {
  // Tìm End Of Central Directory.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new HttpError(400, 'File zip không hợp lệ.');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new HttpError(400, 'File zip bị hỏng.');
    const flags = buf.readUInt16LE(p + 8);
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const usize = buf.readUInt32LE(p + 24);
    const nlen = buf.readUInt16LE(p + 28);
    const xlen = buf.readUInt16LE(p + 30);
    const clen = buf.readUInt16LE(p + 32);
    const extAttr = buf.readUInt32LE(p + 38);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString(flags & 0x800 ? 'utf8' : 'latin1', p + 46, p + 46 + nlen);
    p += 46 + nlen + xlen + clen;
    if (name.endsWith('/')) continue;
    if (((extAttr >>> 16) & 0o170000) === 0o120000) continue; // symlink
    if (flags & 1) throw new HttpError(400, 'Không hỗ trợ zip có mật khẩu.');
    if (local + 30 > buf.length || buf.readUInt32LE(local) !== 0x04034b50) throw new HttpError(400, 'File zip bị hỏng.');
    const dataStart = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(dataStart, dataStart + csize);
    const room = col.limits.maxBytes - col.bytes;
    if (usize > room) throw new HttpError(413, `Mã nguồn quá lớn (tối đa ${Math.round(col.limits.maxBytes / 1048576)} MB).`);
    let data;
    if (method === 0) data = Buffer.from(raw);
    else if (method === 8) {
      try { data = zlib.inflateRawSync(raw, { maxOutputLength: Math.max(1, room) }); }
      catch { throw new HttpError(413, 'Mã nguồn quá lớn hoặc zip bị hỏng.'); }
    } else throw new HttpError(400, `Không hỗ trợ kiểu nén zip ${method}.`);
    col.add(name, data);
  }
}

/** Nếu mọi file cùng nằm trong một thư mục gốc (vd repo-main/) thì bỏ thư mục đó. */
function stripCommonRoot(files) {
  const keys = [...files.keys()];
  if (!keys.length) return files;
  const first = keys[0].split('/')[0];
  if (!keys.every((k) => k.startsWith(first + '/'))) return files;
  const out = new Map();
  for (const [k, v] of files) out.set(k.slice(first.length + 1), v);
  return out;
}

/**
 * @param {Buffer} buf  nội dung file nén
 * @param {{maxFiles:number, maxBytes:number}} limits
 * @returns {{files: Map<string,Buffer>, bytes:number, meta:object}}
 */
async function extract(buf, limits) {
  const col = new Collector(limits);
  let data = buf;
  if (buf[0] === 0x1f && buf[1] === 0x8b) {
    try { data = await gunzip(buf, { maxOutputLength: limits.maxBytes + 64 * 1024 * 1024 }); }
    catch { throw new HttpError(413, 'File nén quá lớn hoặc bị hỏng.'); }
  }
  if (data.length < 4) throw new HttpError(400, 'File nén rỗng.');
  if (data.readUInt32LE(0) === 0x04034b50 || data.readUInt32LE(0) === 0x06054b50) unzip(data, col);
  else if (data.length >= 512 && data.toString('latin1', 257, 262) === 'ustar') untar(data, col);
  else throw new HttpError(400, 'Chỉ hỗ trợ .zip, .tar hoặc .tar.gz.');
  return { files: stripCommonRoot(col.files), bytes: col.bytes, meta: col.meta };
}


/**
 * Giải nén tarball GitHub theo luồng: tải tới đâu giải nén tới đó, chỉ giữ file nằm trong
 * thư mục `rootDir` (nếu có). Nhờ vậy repo lớn vẫn deploy được một thư mục con nhỏ.
 * Bỏ thư mục gốc kiểu "owner-repo-sha/" của GitHub.
 * @param body  ReadableStream (fetch Response.body) của file .tar.gz
 * @param opts {maxFiles, maxBytes, maxDownload, rootDir, onProgress}
 */
async function extractGithubStream(body, opts) {
  const col = new Collector({ maxFiles: opts.maxFiles, maxBytes: opts.maxBytes });
  const pre = opts.rootDir ? opts.rootDir.replace(/^\/+|\/+$/g, '') + '/' : '';
  let downloaded = 0;
  let scanned = 0;
  let pending = Buffer.alloc(0);
  let state = null; // { remaining, pad, keep, name, chunks, type }
  let longName = null;
  let pax = {};
  let ended = false;

  const finishEntry = () => {
    const { type, keep, name, chunks } = state;
    const data = Buffer.concat(chunks);
    if (type === 'g') Object.assign(col.meta, parsePax(data));
    else if (type === 'x') pax = parsePax(data);
    else if (type === 'L') longName = data.toString('utf8').replace(/\0.*$/s, '');
    else if (keep) col.add(name, data);
    state = null;
  };

  const consume = () => {
    for (;;) {
      if (ended) return;
      if (!state) {
        if (pending.length < 512) return;
        const h = pending.subarray(0, 512);
        pending = pending.subarray(512);
        if (h.every((b) => b === 0)) { ended = true; return; }
        const size = parseOctal(h, 124, 12);
        const type = String.fromCharCode(h[156] || 48);
        let name = h.toString('utf8', 0, 100).replace(/\0.*$/s, '');
        const prefix = h.toString('utf8', 345, 500).replace(/\0.*$/s, '');
        if (prefix && h.toString('latin1', 257, 262) === 'ustar') name = prefix + '/' + name;
        let keep = false;
        let finalName = name;
        if (type === '0' || type === '\0' || type === '7') {
          finalName = pax.path || longName || name;
          // Bỏ thư mục gốc "owner-repo-sha/".
          const rel = finalName.replace(/^[^/]*\//, '');
          if (!pre || rel.startsWith(pre)) { keep = true; finalName = rel.slice(pre.length); }
          scanned++;
        }
        if (type !== 'x' && type !== 'g' && type !== 'L') { pax = {}; longName = null; }
        const isMeta = type === 'x' || type === 'g' || type === 'L';
        if (isMeta && size > 1024 * 1024) throw new HttpError(400, 'File tar bị hỏng.');
        state = { remaining: size, pad: (512 - (size % 512)) % 512, keep: keep || isMeta, name: finalName, chunks: [], type };
        if (size === 0) { state.remaining = 0; }
      }
      if (state.remaining > 0) {
        if (!pending.length) return;
        const take = Math.min(state.remaining, pending.length);
        if (state.keep) state.chunks.push(Buffer.from(pending.subarray(0, take)));
        pending = pending.subarray(take);
        state.remaining -= take;
        if (state.remaining > 0) return;
      }
      if (state.pad > 0) {
        const take = Math.min(state.pad, pending.length);
        pending = pending.subarray(take);
        state.pad -= take;
        if (state.pad > 0) return;
      }
      finishEntry();
    }
  };

  const gunzip = zlib.createGunzip();
  const done = new Promise((resolve, reject) => {
    gunzip.on('data', (chunk) => {
      try {
        pending = pending.length ? Buffer.concat([pending, chunk]) : chunk;
        consume();
      } catch (e) { gunzip.destroy(e); }
    });
    gunzip.on('end', resolve);
    gunzip.on('error', (e) => reject(e instanceof HttpError ? e : new HttpError(400, 'File nén từ GitHub bị hỏng.')));
  });
  try {
    for await (const chunk of body) {
      downloaded += chunk.length;
      if (downloaded > opts.maxDownload) throw new HttpError(413, `Repo quá lớn để tải (tối đa ${Math.round(opts.maxDownload / 1048576)} MB sau khi nén).`);
      if (!gunzip.write(chunk)) await new Promise((r) => gunzip.once('drain', r));
      if (gunzip.destroyed) break;
    }
    gunzip.end();
    await done;
  } catch (e) {
    gunzip.destroy();
    done.catch(() => {});
    throw e;
  }
  if (opts.onProgress) opts.onProgress({ downloaded, scanned });
  return { files: col.files, bytes: col.bytes, meta: col.meta, downloaded, scanned };
}

module.exports = { extract, extractGithubStream, cleanPath };
