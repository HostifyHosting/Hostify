# GoOnline ⚡

Ai vào cũng có thể viết HTML/CSS/JS và bấm **Đăng lên mạng** để nhận ngay một link `https://domain-cua-ban/s/abc12345`.
Link sống **20 phút**, sau đó trang tự bị xoá. Không cần đăng nhập, không dùng database: dữ liệu nằm trong thư mục `data/`.

## Chạy thử trên máy

```bash
npm install
npm start          # http://localhost:3000
```

Muốn test nhanh phần hết hạn thì chạy `TTL_MINUTES=1 npm start`.

## Đưa lên Pterodactyl

1. **Tạo server** với egg **Node.js** (Node 18 trở lên). Startup file: `index.js`.
2. **Upload code**: kéo cả thư mục `goonline` (không cần `node_modules`, không cần `data`) lên qua tab *Files* hoặc SFTP.
   Nếu egg có biến *Git Repo* thì có thể trỏ thẳng tới repo.
3. Egg thường tự chạy `npm install` khi khởi động. Nếu egg của bạn không làm việc đó, điền `express` vào biến *Additional Node packages*.
4. **Port**: app tự đọc biến `SERVER_PORT` mà Pterodactyl cấp, nên không cần chỉnh gì.
5. Bấm **Start**. Khi console in ra `[goonline] chạy tại http://0.0.0.0:<port>` là app đã chạy.
   Lúc này bạn có thể mở `http://IP:port` để dùng thử.

### Gắn domain + HTTPS (rất nên làm)

Pterodactyl chỉ cung cấp `IP:port`, không có HTTPS. Cách đơn giản nhất là dùng **Cloudflare**:

1. Thêm domain vào Cloudflare. Tạo bản ghi `A`, ví dụ `go.example.com`, trỏ về IP node, và bật **Proxied** (đám mây cam).
2. Vào *Rules → Origin Rules*, tạo rule: nếu hostname bằng `go.example.com` thì **Destination port = port Pterodactyl cấp**.
3. Vào *SSL/TLS*, chọn chế độ **Flexible**, vì app chạy HTTP thường.
4. Tạo file `.env` trong thư mục server (hoặc đặt biến ở tab Startup nếu panel cho phép):
   ```
   PUBLIC_ORIGIN=https://go.example.com
   TRUST_PROXY=cloudflare
   ```
   Chỉ đặt `TRUST_PROXY` khi app **thật sự** chạy sau Cloudflare hoặc nginx. Nếu không, người khác có thể giả IP để vượt qua giới hạn.

**Nên làm thêm**: dùng một domain riêng cho trang người dùng (ví dụ `s.example.com`, tốt nhất là hẳn một domain khác) và đặt `SITE_ORIGIN=https://s.example.com`.
Khi đó, nếu một trang lừa đảo bị Google chặn, chỉ domain đó bị ảnh hưởng, còn domain chính vẫn an toàn.

## Cấu hình (biến môi trường hoặc `.env`)

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `TTL_MINUTES` | `20` | Thời gian sống của mỗi link |
| `MAX_KB` | `200` | Tổng dung lượng HTML+CSS+JS mỗi trang |
| `MAX_PER_IP_ACTIVE` | `3` | Số trang còn hạn tối đa của một IP |
| `CREATE_LIMIT` / `CREATE_WINDOW_MINUTES` | `5` / `10` | Mỗi IP tạo tối đa 5 trang trong 10 phút |
| `MAX_TOTAL_ACTIVE` | `500` | Số trang còn hạn tối đa trên toàn server |
| `REPORT_THRESHOLD` | `3` | Số báo cáo (từ các IP khác nhau) để tự gỡ trang |
| `PUBLIC_ORIGIN` | *(theo request)* | URL gốc của editor, ví dụ `https://go.example.com` |
| `SITE_ORIGIN` | *(trống)* | Domain riêng dành cho trang người dùng |
| `TRUST_PROXY` | *(trống)* | `cloudflare` hoặc `1` (nginx) |
| `ALLOW_CONNECT` | *(tắt)* | `1` = cho trang người dùng gọi `fetch`/WebSocket |

## Các lớp chống lạm dụng có sẵn

- Trang người dùng chạy trong **CSP sandbox**: JS của họ không đọc được cookie hay localStorage của GoOnline.
- `form-action 'none'` và `connect-src 'none'`: trang không gửi form và không gọi `fetch` ra ngoài, nên không gửi được dữ liệu người khác nhập vào. Mặc định từ chối nội dung có ô nhập mật khẩu.
- Banner cố định ở cuối trang, có đồng hồ đếm ngược và nút **Báo cáo**. Banner nằm trong Shadow DOM và tự gắn lại nếu bị xoá.
- `X-Robots-Tag: noindex`: công cụ tìm kiếm không index trang người dùng.
- Giới hạn theo IP, giới hạn dung lượng và giới hạn tổng số trang.
- Mã chỉnh sửa (edit token) chỉ lưu dạng băm SHA-256. IP cũng chỉ lưu dạng băm.

## API

| Method | Đường dẫn | Ghi chú |
|---|---|---|
| `POST` | `/api/sites` | body `{html, css, js}` → `{id, url, editToken, expiresAt}` |
| `GET` / `PUT` / `DELETE` | `/api/sites/:id` | cần header `X-Edit-Token`; `PUT` **không** gia hạn thời gian |
| `POST` | `/api/report/:id` | báo cáo trang |
| `GET` | `/s/:id` | xem trang (`410` khi đã hết hạn) |
| `GET` | `/healthz` | trạng thái server |

## Giao diện

Giao diện editor theo Apple Human Interface Guidelines (rà soát bằng [apple-design-skill](https://github.com/dickwu/apple-design-skill)):

- Tự theo chế độ sáng/tối của hệ thống, tôn trọng *Increase Contrast*, *Reduce Motion*, *Reduce Transparency*.
- Mọi chữ đạt tương phản tối thiểu 4.5:1 (số đo ghi ở đầu `public/editor.css`); nút bấm cao 44px trên màn hình cảm ứng.
- Thanh công cụ dạng kính chỉ ở lớp chức năng; nội dung nằm trên nền đặc.
- Điểm nhấn duy nhất: **dây cháy chậm** dọc mép thanh công cụ, ngắn dần theo thời gian sống còn lại của link.
- "Trang mới" có nút **Hoàn tác** thay vì hộp thoại; chỉ "Xoá…" (không hoàn tác được) mới hỏi xác nhận.
- Phím tắt <kbd>⌘/Ctrl</kbd> + <kbd>S</kbd> để đăng hoặc cập nhật.
