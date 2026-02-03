# Xử lý 403 "Access to sandbox.ob.hsbcnet.com was denied"

**Đã sửa trong code:** App giờ làm đúng flow HSBC UK AIS ([docs](https://develop.hsbc.com/ob-api-documentation/account-information-uk-hsbcnet)):

1. Lấy access token (client_credentials, scope `accounts`)
2. POST tạo Account Access Consent → lấy **Consent ID**
3. Build URL authorize với Request JWT có **claims.userinfo.openbanking_intent_id** và **claims.token.openbanking_intent_id** = Consent ID

Nếu vẫn 403 sau khi đã đăng ký đúng redirect URI, kiểm tra thêm các mục dưới.

## 1. Đăng ký đúng Redirect URI trên HSBC Developer Portal

- Đăng nhập **HSBC Developer Portal** (sandbox): https://developer.hsbc.com hoặc https://develop.hsbc.com
- Vào ứng dụng sandbox của bạn (app có Client ID `DlbC6jdpKjvTpCUcghD5Kcve2ljhNIyu`)
- Tìm mục **Redirect URIs** / **Callback URLs** / **Authorized redirect URIs**
- Thêm **chính xác** (không thừa dấu `/` ở cuối):
  ```
  https://7d21e1c83af9.ngrok-free.app/callback
  ```
- **Lưu** và đợi vài phút nếu portal báo cập nhật có độ trễ

Nếu bạn chỉ mới đăng ký `http://localhost:3000/callback` thì **phải thêm riêng** URL ngrok ở trên.

## 2. Kiểm tra Software Statement / quyền AIS

403 có thể do:

- Software Statement của TPP **không active** hoặc không tồn tại
- App **không có role/scope** cho AIS (accounts, transactions)
- Scope yêu cầu: `openid accounts transactions` — cần được phép trong cấu hình app

Trong portal, kiểm tra:

- Trạng thái app / Software Statement: **Active**
- Roles / Scopes: có **Account Information (AIS)** và scope **accounts**, **transactions**

## 3. Thử với localhost (để chắc là do redirect URI)

Để tách lỗi do redirect URI vs lỗi khác:

1. Chạy app local: `pnpm dev`
2. Trong `.env` đặt:
   ```
   HSBC_REDIRECT_URI=http://localhost:3000/callback
   ```
3. Trên HSBC Portal, đảm bảo có redirect URI: `http://localhost:3000/callback`
4. Mở trình duyệt: http://localhost:3000 → click "Get Transactions"

- Nếu **localhost vẫn 403**: lỗi có thể do Software Statement, scope, hoặc cấu hình app (bước 2).
- Nếu **localhost OK, ngrok 403**: chắc chắn do redirect URI ngrok chưa được thêm/đúng trên portal (bước 1).

## 4. Khi đổi URL ngrok

Mỗi lần chạy ngrok (free), URL có thể đổi (ví dụ `https://xxxx.ngrok-free.app`). Khi đó:

- Cập nhật `.env`: `HSBC_REDIRECT_URI=https://<url-mới>/callback`
- Vào HSBC Portal, thêm (hoặc sửa) Redirect URI tương ứng và lưu.

## 5. Liên hệ HSBC nếu vẫn 403

Nếu đã làm đủ bước 1–3 mà vẫn 403:

- Dùng mục **Help / Contact** trên https://develop.hsbc.com
- Gửi kèm: Client ID, redirect URI đang dùng, và mô tả "403 on authorize page when opening authorization URL in browser".
