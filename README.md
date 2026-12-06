# Hostify ⚡

Nền tảng host web kiểu Vercel, chạy trên một server Node duy nhất (ví dụ Pterodactyl):

- **Tài khoản**: đăng ký, đăng nhập, đăng xuất, đăng xuất mọi thiết bị, đổi mật khẩu, xoá tài khoản; tuỳ chọn đăng nhập bằng GitHub.
- **Project**: mỗi project có subdomain riêng, chọn được domain gốc (vd `hostify.ccwu.cc`, `onlinehost.cc.cd`), đổi tên bất cứ lúc nào, gắn thêm domain riêng.
- **Build**: repo React, Vite, Vue, Svelte, Astro, Next (export), Angular… được `npm install` + `npm run build` ngay trên server.
- **Deploy**: từ repo GitHub (public, hoặc private khi đã liên kết GitHub), kéo thả thư mục hay file `.zip` ngay trên dashboard, webhook tự deploy khi push, deploy hook.
- **Bản deploy bất biến**: mỗi bản có link xem trước `ten--abcd1234.PROJECTS_DOMAIN`. Đưa bản cũ lên production chỉ bằng một nút.
- **Web tĩnh**: không có bước build. Hỗ trợ clean URL, `404.html`, SPA fallback, redirects/rewrites/headers qua `hostify.json`, và đọc được phần tương tự trong `vercel.json`.
- **Serverless function**: mỗi file trong `api/` là một endpoint. Function chạy trong sandbox **QuickJS (WebAssembly)** với giới hạn thời gian và bộ nhớ.
  - Hỗ trợ `fetch` có chặn SSRF, biến môi trường, `console` (log xem được trong dashboard).
- **KV**: lưu dữ liệu trong SQLite trên máy, có TTL, tăng số đếm và liệt kê theo tiền tố; xem và sửa được trong dashboard.
- **Quản trị**: khoá project hoặc người dùng vi phạm.

Toàn bộ dữ liệu nằm trong thư mục `data/`:
- `hostify.db` (SQLite)
- `deployments/` (file đã deploy)
- `secret.key` (khoá mã hoá)

Không cần database ngoài. Chỉ có 2 dependency là `express` và `quickjs-emscripten`.

## Yêu cầu

**Node.js 22.13 trở lên**, vì Hostify dùng `node:sqlite` có sẵn trong Node. Khuyên dùng Node 24.

## Chạy thử trên máy

```bash
npm install
SERVER_PORT=3100 PROJECTS_PORT=3100 ADMIN_EMAILS=ban@example.com npm start
```

- Trang chủ: http://localhost:3100. Đăng ký tài khoản bằng email trong `ADMIN_EMAILS` để có quyền quản trị.
- Project tên `demo` sẽ chạy ở http://demo.localhost:3100. Trình duyệt tự trỏ `*.localhost` về máy bạn.

## Đưa lên Pterodactyl + Cloudflare

1. Egg **Node.js**, phiên bản Node từ 22.13 trở lên, startup file `index.js`. Egg sẽ tự chạy `npm install`.
2. Upload code: dùng zip từ `git archive` hoặc qua SFTP. Không cần `node_modules` và `data/`.
3. **DNS (Cloudflare)**:
   - Domain chính, ví dụ `hostify.cc.cd`: bản ghi `A @` trỏ về IP node, bật Proxied.
   - Domain cho project, ví dụ `hostify.ccwu.cc`: thêm bản ghi `A @` **và** bản ghi `A *` (wildcard), cả hai trỏ về IP node và bật Proxied.
4. **Origin Rules** (ở cả hai zone): mọi request đều chuyển tới **Destination port = port Pterodactyl cấp**.
   Với zone project, dùng điều kiện *Hostname ends with* `hostify.ccwu.cc` hoặc *All incoming requests*.
5. **SSL/TLS**: chọn **Flexible**. Universal SSL của Cloudflare đã bao luôn `*.hostify.ccwu.cc`.
6. Tạo file `.env` (xem bảng dưới), rồi **Restart**.

```env
PUBLIC_ORIGIN=https://hostify.cc.cd
PROJECTS_DOMAIN=hostify.ccwu.cc
TRUST_PROXY=cloudflare
ADMIN_EMAILS=email-cua-ban@example.com
FN_BLOCK_IPS=130.61.235.135
```

### Bật đăng nhập / deploy repo private bằng GitHub (tuỳ chọn)

1. Vào GitHub → **Settings → Developer settings → OAuth Apps → New OAuth App**. Phải là **OAuth App**, không phải GitHub App.
   - Homepage URL: `https://hostify.cc.cd`
   - Authorization callback URL: `https://hostify.cc.cd/auth/github/callback`
2. Bấm **Generate a new client secret** và copy ngay (GitHub chỉ hiện một lần; secret là 40 ký tự hex).
3. Thêm vào `.env` hai dòng `GITHUB_CLIENT_ID=...` và `GITHUB_CLIENT_SECRET=...`, rồi restart.
   Lúc khởi động, console in dòng `[oauth] …` cho biết cấu hình có đúng định dạng không.

Người dùng đã liên kết GitHub sẽ được:
- chọn repo private,
- tự gắn webhook vào repo khi tạo project.

Nếu không bật OAuth, repo công khai vẫn deploy được. Webhook thì người dùng tự dán Payload URL và Secret có sẵn trong mục Cài đặt của project.

## Cấu hình (biến môi trường hoặc `.env`)

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `PUBLIC_ORIGIN` | *(theo request)* | URL trang chính, ví dụ `https://hostify.cc.cd` |
| `PROJECTS_DOMAIN` | `localhost` | Domain gốc mặc định cho project: `<tên>.PROJECTS_DOMAIN` |
| `PROJECTS_DOMAINS` | *(trống)* | Domain gốc thêm, cách nhau bằng dấu phẩy. Admin cũng thêm được trong trang Quản trị |
| `PROJECTS_SCHEME` / `PROJECTS_PORT` | `https` khi có domain / *(trống)* | Dùng để tạo link project |
| `TRUST_PROXY` | *(trống)* | `cloudflare` hoặc `1` (nginx). Chỉ bật khi app thật sự chạy sau proxy |
| `ADMIN_EMAILS` | *(trống)* | Danh sách email admin, cách nhau bằng dấu phẩy |
| `ALLOW_SIGNUP` | `1` | Đặt `0` để đóng đăng ký |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | *(trống)* | Bật GitHub OAuth |
| `GITHUB_TOKEN` | *(trống)* | Token chỉ đọc (tuỳ chọn), giúp tăng hạn mức khi tải repo công khai |
| `SECRET_KEY` | *(tự tạo `data/secret.key`)* | Khoá mã hoá token GitHub và biến môi trường |
| `MAX_PROJECTS_PER_USER` | `50` | |
| `MAX_DEPLOY_MB` / `MAX_DEPLOY_FILES` | `300` / `30000` | Giới hạn mỗi lần deploy |
| `DEPLOYS_PER_HOUR` | `120` | Số lần deploy mỗi tài khoản mỗi giờ |
| `BUILD_FOR` | `auto` | Ai được build (`npm install` + `npm run build`): `auto` (mọi người nếu sandbox chạy được, không thì chỉ admin và tài khoản được bật), `trusted`, `all`, `off` |
| `BUILD_SANDBOX` | `auto` | Chạy build trong sandbox proot (`vendor/proot`, Linux ARM64 hoặc proot có sẵn / `PROOT_BIN`). Server tự kiểm tra lúc khởi động. `off` để tắt |
| `BUILD_TIMEOUT_MINUTES` / `BUILD_MEMORY_MB` | `15` / `2048` | Thời gian và RAM tối đa cho một lần build |
| `KEEP_DEPLOYMENTS` | `10` | Số bản deploy giữ lại cho mỗi project |
| `FN_TIMEOUT_SECONDS` / `FN_MAX_TIMEOUT_SECONDS` | `30` / `120` | Thời gian chạy mặc định / tối đa (khi đặt `maxDuration`) |
| `FN_MEMORY_MB` | `256` | RAM tối đa mỗi lần gọi function |
| `FN_CONCURRENCY` / `FN_PROJECT_CONCURRENCY` | `16` / `8` | Số function chạy cùng lúc trên toàn server / mỗi project |
| `FN_RATE_PER_MINUTE` | `1000` | Số lượt gọi mỗi IP mỗi project mỗi phút |
| `FN_FETCH_LIMIT` | `100` | Số lần `fetch` mỗi lượt gọi |
| `FN_BLOCK_IPS` | *(trống)* | Chặn thêm IP cho `fetch` (nên đặt IP public của node) |
| `KV_QUOTA_MB` | `200` | Dung lượng KV mỗi project |
| `FN_BODY_MB` | `10` | Body request tối đa gửi vào function |

## Viết serverless function

```js
// api/hello.js  →  /api/hello
import { kv } from 'hostify';

export default async function (req) {
  const views = await kv.incr('views');
  return Response.json({ views, secret: process.env.MY_SECRET ? 'có' : 'không' });
}
```

```js
// api/users/[id].js  →  /api/users/42   (kiểu Express/Vercel, dùng được CommonJS)
module.exports = (req, res) => res.status(200).json({ id: req.query.id, body: req.body });
```

Quy tắc route:
- `api/[...path].js` bắt mọi đường dẫn con.
- Có thể export theo method: `export function GET`, `POST`, ….
- File hoặc thư mục bắt đầu bằng `_` không thành route, dùng làm thư viện.

Trong sandbox có sẵn:
- `fetch`, `Request`, `Response`, `Headers`
- `URL`, `URLSearchParams`, `TextEncoder`/`TextDecoder`
- `crypto.randomUUID`, `crypto.getRandomValues`, `crypto.hash`, `crypto.hmac`
- `atob`/`btoa`, `setTimeout`, `console`, `process.env`
- `import` và `require` các file JS hoặc JSON trong project

Trong sandbox **không có** `fs`, `child_process` và package npm.

## `hostify.json`

```json
{
  "outputDirectory": "dist",
  "cleanUrls": true,
  "spa": true,
  "maxDuration": 20,
  "redirects": [{ "source": "/blog/:slug", "destination": "/posts/:slug" }],
  "rewrites": [{ "source": "/app/(.*)", "destination": "/app.html" }],
  "headers": [{ "source": "/assets/(.*)", "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000" }] }]
}
```

## Bảo mật

### Function của người dùng
- Code **không chạy trong Node**. Nó chạy trong QuickJS biên dịch ra WebAssembly. Mỗi lượt gọi dùng một runtime mới, có giới hạn bộ nhớ, stack và thời gian (ngắt cả vòng lặp vô hạn).
- `import`/`require` chỉ đọc được file nằm trong thư mục deployment.
- `fetch` đi qua máy chủ:
  - chặn IP nội bộ, loopback, link-local và các IP trong `FN_BLOCK_IPS`;
  - kiểm tra lại IP sau khi phân giải DNS và ở mỗi lần chuyển hướng;
  - giới hạn số lần gọi, dung lượng và thời gian;
  - chặn function tự gọi lòng vòng quá 3 tầng.
- Cookie do function đặt bị bỏ thuộc tính `Domain=`, nên project này không ghi đè cookie của project khác.

### Deploy
- Giải nén tar/zip ngay trong bộ nhớ:
  - bỏ symlink, chặn `../`;
  - giới hạn số file và dung lượng (chống zip bomb);
  - bỏ qua `.git`, `.DS_Store` và `__MACOSX`.
- Không phục vụ file ẩn (`.env`, `.git/…`), `hostify.json` hay mã nguồn trong `api/`.

### Tài khoản và dữ liệu
- Mật khẩu băm bằng scrypt.
- Cookie phiên là HttpOnly, SameSite=Lax và chỉ có hiệu lực trên domain chính. DB chỉ lưu SHA-256 của token phiên.
- Mọi request thay đổi dữ liệu đều phải có `Origin` trùng với domain (chống CSRF).
- Giới hạn số lần đăng nhập, đăng ký và deploy.
- Webhook GitHub được xác thực bằng chữ ký HMAC-SHA256.
- Token GitHub và biến môi trường được mã hoá AES-256-GCM khi lưu.

## Trang công khai và điều khoản

- `/` trang giới thiệu, `/docs` tài liệu, `/terms` Điều khoản sử dụng, `/privacy` Chính sách quyền riêng tư.
- Đăng ký, đăng nhập (kể cả bằng GitHub) đều phải đánh dấu đồng ý với Điều khoản và Chính sách. Máy chủ lưu phiên bản đã đồng ý trong cột `users.terms_version`.
- Khi sửa nội dung `terms.html` hoặc `privacy.html`, đổi `TERMS_VERSION` trong `src/auth.js`: người dùng sẽ phải đồng ý lại ở lần đăng nhập sau.

## Giao diện

Thiết kế theo skill [baseline-ui](https://github.com/ibelick/skills) (bộ [UI Skills](https://github.com/ibelick/ui-skills)):
- Đơn sắc theo bảng màu zinc của Tailwind; nút chính màu đen (sáng) hoặc trắng (tối). Màu xanh, vàng, đỏ chỉ dùng cho trạng thái và luôn kèm chữ.
- Không gradient, glow, blur hay icon trong ô màu. Bóng theo thang mặc định của Tailwind.
- Logo là chữ H có cột phải nhô lên, gợi ý "đẩy lên"; vẽ bằng `currentColor` nên tự đổi màu theo chế độ sáng / tối.
- Font Inter. Tiêu đề `text-wrap: balance`, đoạn văn `pretty`, số liệu `tabular-nums`. Không đổi letter-spacing.
- Chuyển động chỉ để phản hồi (≤ 200ms). Có focus ring, tôn trọng *Reduce Motion* và *Increase Contrast*.
