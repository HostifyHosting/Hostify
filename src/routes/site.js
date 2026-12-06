'use strict';
const express = require('express');
const config = require('../config');
const store = require('../store');

const router = express.Router();

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function editorOrigin(req) {
  return config.publicOrigin || `${req.protocol}://${req.get('host')}`;
}

function sitePolicy() {
  const parts = [
    // Origin "opaque": JS của người dùng không chạm được cookie/localStorage của GoOnline.
    'sandbox allow-scripts allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads',
    "form-action 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ];
  if (!config.allowConnect) parts.push("connect-src 'none'");
  return parts.join('; ');
}

function setSiteHeaders(res) {
  res.set({
    'Content-Security-Policy': sitePolicy(),
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Content-Type': 'text/html; charset=utf-8',
  });
}

function bannerScript(meta, reportUrl, homeUrl) {
  const data = JSON.stringify({ exp: meta.expiresAt, now: Date.now(), report: reportUrl, home: homeUrl }).replace(/</g, '\\u003c');
  return `<script>(function(){
var d=${data},skew=Date.now()-d.now;
function make(){
  var host=document.createElement('goonline-banner');
  host.setAttribute('style','all:initial!important;position:fixed!important;left:0!important;right:0!important;bottom:0!important;z-index:2147483647!important;display:block!important;opacity:1!important;visibility:visible!important;transform:none!important;pointer-events:auto!important;');
  var r=host.attachShadow({mode:'closed'});
  r.innerHTML='<style>:host{all:initial}.b{font:13px/1.4 -apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;display:flex;gap:4px 10px;align-items:center;justify-content:center;flex-wrap:wrap;padding:8px 14px calc(8px + env(safe-area-inset-bottom));background:rgba(29,29,31,.86);-webkit-backdrop-filter:saturate(1.8) blur(20px);backdrop-filter:saturate(1.8) blur(20px);color:#f5f5f7;border-top:1px solid rgba(255,255,255,.12)}a{color:#2997ff;text-decoration:none;font-weight:600}a:hover{text-decoration:underline}b{font-variant-numeric:tabular-nums;font-weight:600}@media (prefers-reduced-transparency:reduce){.b{background:#1d1d1f;backdrop-filter:none;-webkit-backdrop-filter:none}}</style><div class="b">Trang tạm do <a target="_blank" rel="noopener" href="'+d.home+'">GoOnline</a> tạo · hết hạn sau <b>--:--</b> · Không nhập thông tin cá nhân · <a target="_blank" rel="noopener" href="'+d.report+'">Báo cáo</a></div>';
  var t=r.querySelector('b');
  function tick(){var s=Math.max(0,Math.round((d.exp-(Date.now()-skew))/1000));t.textContent=String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');if(s<=0)location.reload();}
  tick();setInterval(tick,1000);
  return host;
}
var host=make();
function attach(){if(!host.isConnected)document.documentElement.appendChild(host);}
attach();
new MutationObserver(attach).observe(document.documentElement,{childList:true,subtree:true});
})();<\/script>`;
}

function buildPage(meta, content, reportUrl, homeUrl) {
  const css = content.css ? `<style>\n${content.css.replace(/<\/style/gi, '<\\/style')}\n</style>` : '';
  const js = content.js ? `<script>\n${content.js.replace(/<\/script/gi, '<\\/script')}\n</script>` : '';
  const banner = bannerScript(meta, reportUrl, homeUrl);
  let html = content.html || '';

  if (!/<html[\s>]/i.test(html)) {
    html = `<!DOCTYPE html>\n<html lang="vi">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>GoOnline</title>\n</head>\n<body>\n${html}\n</body>\n</html>`;
  }
  // CSS vào cuối <head>; JS và banner vào cuối <body>.
  html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, `${css}\n</head>`) : css + html;
  const tail = `${js}\n${banner}`;
  const lastBody = html.toLowerCase().lastIndexOf('</body>');
  html = lastBody >= 0 ? html.slice(0, lastBody) + tail + '\n' + html.slice(lastBody) : html + tail;
  return html;
}

function messagePage(title, text, homeUrl) {
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title>
<meta name="color-scheme" content="light dark"><style>:root{--bg:#f5f5f7;--label:#1d1d1f;--secondary:#6e6e73;--link:#0066cc}@media (prefers-color-scheme:dark){:root{--bg:#000;--label:#f5f5f7;--secondary:#a1a1a6;--link:#2997ff}}body{font:17px/1.47 -apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--label);display:grid;place-items:center;min-height:100vh;margin:0;padding:16px;box-sizing:border-box}main{max-width:440px;text-align:center}h1{font-size:28px;letter-spacing:-.4px;margin:0 0 8px}p{color:var(--secondary)}a{color:var(--link);font-weight:600;text-decoration:none}</style>
</head><body><main><h1>${esc(title)}</h1><p>${esc(text)}</p><p><a href="${esc(homeUrl)}">Tạo trang mới với GoOnline →</a></p></main></body></html>`;
}

router.get('/s/:id', (req, res) => {
  // Nếu có domain riêng cho trang người dùng, chuyển hướng sang đó.
  if (config.siteOrigin) {
    const want = new URL(config.siteOrigin).host;
    if (req.get('host') !== want) return res.redirect(302, `${config.siteOrigin}/s/${encodeURIComponent(req.params.id)}`);
  }
  const home = editorOrigin(req) + '/';
  setSiteHeaders(res);
  const meta = store.get(req.params.id);
  if (!meta) {
    return res.status(410).send(messagePage('Trang đã hết hạn', 'Trang này không tồn tại, đã hết thời hạn hoặc đã bị gỡ.', home));
  }
  const reportUrl = `${editorOrigin(req)}/report/${meta.id}`;
  res.send(buildPage(meta, store.readContent(meta.id), reportUrl, home));
});

module.exports = { router, messagePage, esc };
