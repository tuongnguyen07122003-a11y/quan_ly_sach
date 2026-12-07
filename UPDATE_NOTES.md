# Book Manager - bản cập nhật

## Đã bổ sung trong bản này

### Tài khoản
- Người dùng đổi mật khẩu ở trang **Tài khoản của tôi**.
- Mật khẩu mới được mã hóa bằng bcrypt trước khi lưu.
- Người dùng có thể tự xóa tài khoản sau khi xác nhận lại mật khẩu; tài khoản đăng nhập Google/Facebook chưa có mật khẩu xác nhận bằng email.
- Không cho xóa tài khoản còn sách đang mượn; không cho xóa tài khoản quản trị viên cuối cùng.
- Khi xóa tài khoản, giỏ hàng và đánh giá của tài khoản được xóa; đơn hàng và phiếu mượn lịch sử được giữ để đối soát.

### Mượn sách và realtime
- Người dùng đăng ký mượn ngay tại trang chi tiết sách bằng nút **Mượn sách**.
- Backend kiểm tra tồn kho nguyên tử, số sách tối đa và tình trạng quá hạn trước khi tạo phiếu.
- Admin đang mở website nhận sự kiện SSE để tự cập nhật trang tổng quan, quản lý sách, quản lý mượn trả và người dùng.
- Sự kiện tồn kho được phát khi mượn sách, trả sách, hủy phiếu mượn và thay đổi tồn kho qua đơn hàng.

### AI / các chức năng hiện có
- Chatbot dùng Ollama local (`qwen2.5:3b`), không cần OpenAI API Key.
- Phân trang danh sách sách ở trang người dùng và trang quản trị được giữ lại.
- Form nhập tên người nhận, số điện thoại và địa chỉ giao hàng trước khi đặt/thanh toán được giữ lại.

## Cài đặt

1. Sao chép `server/.env.example` thành `server/.env` và điền `MONGO_URI`, `JWT_SECRET`, thông tin tích hợp thanh toán/đăng nhập nếu có.
2. Cài và chạy Ollama, tải mô hình theo `OLLAMA_SETUP.md`.
3. Chạy `npm install` trong `server` và `client`.
4. Chạy backend bằng `npm run dev` trong `server`, frontend bằng `npm run dev` trong `client`.

**Bảo mật:** Bản ZIP không đóng gói các file `.env` thật hoặc thư mục `node_modules`. Hãy dùng file `.env` riêng của bạn; không đưa secrets lên GitHub.

## Chatbot: lọc kết quả chính xác hơn
- Câu hỏi về sách đắt nhất/rẻ nhất được sắp xếp trực tiếp theo `price` ở backend và chỉ trả về một cuốn.
- Câu hỏi có ngưỡng giá như `dưới 50k`, `dưới 50 nghìn`, `dưới 1 triệu` được đổi sang VND và lọc trực tiếp trong MongoDB.
- Thể loại được lọc bằng trường `category` chính xác; không còn đưa từ khóa thể loại vào điều kiện OR tìm trong tên/mô tả.
- Thẻ sách trên giao diện chỉ lấy từ mảng `books` do backend trả về; phần trả lời về giá cao nhất/thấp nhất được tạo bằng dữ liệu truy vấn, không để mô hình tự đoán.


## Đăng nhập hai tài khoản ở hai tab riêng biệt

Phiên bản này lưu JWT bằng `sessionStorage` thay vì `localStorage`. Mỗi tab có phiên đăng nhập riêng: có thể đăng nhập Admin ở tab thứ nhất và User ở tab thứ hai. Đăng xuất ở một tab không xóa token của tab còn lại. Sau khi cập nhật, mỗi tab cần đăng nhập lại một lần; token `bm_token` cũ trong `localStorage` sẽ được xóa để tránh tiếp tục dùng chung phiên.

Lưu ý: nếu dùng chức năng nhân bản tab (Duplicate Tab), một số trình duyệt có thể sao chép sessionStorage ban đầu sang tab mới. Hãy mở tab mới bình thường và truy cập lại website để tạo phiên độc lập.


## Chức năng quên mật khẩu
- Trang `/forgot-password` gửi yêu cầu đặt lại mật khẩu đến email đăng ký.
- Backend tạo token ngẫu nhiên, chỉ lưu SHA-256 hash trong MongoDB và token hết hạn sau 15 phút.
- Trang `/reset-password` xác thực token, kiểm tra mật khẩu tối thiểu 6 ký tự và chỉ dùng token một lần.
- Cần cấu hình SMTP trong `server/.env` để gửi email thật. Khi chạy local không có SMTP, liên kết thử nghiệm được ghi trong Terminal backend; chế độ production không tự lộ liên kết.
- Cài thư viện mới bằng `cd server && npm install` (nodemailer đã được thêm vào package.json).


## Quên mật khẩu bằng OTP email

- Người dùng nhập email, hệ thống gửi OTP 6 chữ số qua SMTP.
- OTP có hiệu lực 5 phút, chỉ dùng một lần và giới hạn tối đa 5 lần nhập sai.
- Mỗi email cần đợi 60 giây trước khi yêu cầu gửi lại mã.
- MongoDB chỉ lưu HMAC hash của OTP, không lưu mã OTP dạng rõ.
- Cần cấu hình `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` trong `server/.env`.
- Gmail cần App Password; không dùng mật khẩu đăng nhập Gmail thông thường.
- Khi chạy local không có SMTP, OTP chỉ được ghi ở Terminal backend để thử nghiệm; không sử dụng chế độ này khi triển khai production.
