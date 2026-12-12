# Kịch bản kiểm thử VNPay Sandbox – Book Manager

> Chỉ dùng môi trường Sandbox và dữ liệu thẻ do VNPay công bố. Không dùng thẻ/tài khoản thật cho các bài kiểm thử này.

## 1. Thanh toán thành công

- Tạo đơn hàng có giá trị hợp lệ (VNPay yêu cầu tối thiểu 5.000 VND).
- Chọn VNPay và dùng thẻ NCB test do VNPay công bố:
  - Số thẻ: `9704198526191432198`
  - Tên chủ thẻ: `NGUYEN VAN A`
  - Ngày phát hành: `07/15`
  - OTP: `123456`
- Kết quả mong đợi: `Payment.status = success`, `Order.status = paid`, tồn kho giảm đúng một lần.

## 2. Thanh toán thất bại do không đủ số dư

- Tạo đơn mới và dùng thẻ NCB test không đủ số dư do VNPay công bố:
  - Số thẻ: `9704195798459170488`
  - Tên chủ thẻ: `NGUYEN VAN A`
  - Ngày phát hành: `07/15`
- Kết quả mong đợi: VNPay trả `vnp_ResponseCode = 51`; đơn hiển thị thất bại, thông báo không đủ số dư; tồn kho không thay đổi; người dùng có thể thanh toán lại.

## 3. Người dùng chủ động hủy giao dịch

- Tạo đơn mới, chuyển sang VNPay.
- Tại trang thanh toán VNPay Sandbox, chọn chức năng hủy/quay lại (nếu giao diện sandbox hiển thị).
- Kết quả mong đợi: VNPay trả `vnp_ResponseCode = 24`; website hiển thị thông báo đã hủy; tồn kho không thay đổi; người dùng có thể thanh toán lại.

## 4. Thanh toán thành công nhưng đóng trình duyệt trước khi quay về

- Tạo đơn mới và hoàn tất thanh toán thành công bằng thẻ test.
- Sau khi xác thực thanh toán, không cần đợi trang Return của website; đóng tab hoặc không quay lại website.
- Chờ VNPay gửi IPN đến backend Render.
- Mở website lại, vào **Đơn hàng của tôi**.
- Kết quả mong đợi: IPN xác minh chữ ký và cập nhật đơn thành `paid`; trang Đơn hàng tự làm mới định kỳ và hiển thị trạng thái đã thanh toán; tồn kho giảm đúng một lần.

## Lưu ý

- Return URL dùng để hiển thị kết quả cho người dùng; IPN mới là kênh server-to-server để cập nhật đơn khi người dùng không quay lại website.
- Không tự giả lập `vnp_ResponseCode` bằng cách sửa URL. Các kết quả phải đến từ Sandbox và có chữ ký hợp lệ.
- Mã phản hồi thường gặp: `00` thành công, `24` khách hàng hủy, `51` không đủ số dư.
- Kiểm tra thêm MongoDB: Payment, Order và số lượng Book sau mỗi bài test.
