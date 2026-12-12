# Hoàn thiện thanh toán VNPay và MoMo

## 1. Bảo mật

- Không commit `server/.env` lên GitHub.
- Chỉ khai báo khóa VNPay/MoMo trong Environment Variables của Render.
- Dùng bộ thông tin Sandbox khi kiểm thử; thông tin Production phải được cấp riêng bởi cổng thanh toán.
- Không đặt bất kỳ Secret Key nào trong `client/.env` hoặc biến `VITE_*`.

## 2. Render Environment Variables

Tham khảo `server/.env.example`. Thay các URL mẫu bằng URL thật:

- `CLIENT_URL`: domain frontend Vercel, không có dấu `/` cuối.
- `VNP_TMN_CODE`, `VNP_HASH_SECRET`: thông tin merchant VNPay.
- `VNP_URL`: Sandbox `https://sandbox.vnpayment.vn/paymentv2/vpcpay.html`; Production dùng URL do VNPay cấp.
- `VNP_RETURN_URL`: `https://<render-domain>/api/payment/vnpay-return`.
- `MOMO_PARTNER_CODE`, `MOMO_ACCESS_KEY`, `MOMO_SECRET_KEY`: thông tin MoMo Sandbox.
- `MOMO_ENDPOINT`: Sandbox `https://test-payment.momo.vn`; Production `https://payment.momo.vn`.
- `MOMO_REDIRECT_URL`: `https://<render-domain>/api/payment/momo-return`.
- `MOMO_IPN_URL`: `https://<render-domain>/api/payment/momo-ipn`.

Trong cấu hình Merchant VNPay, đặt IPN URL thành:
`https://<render-domain>/api/payment/vnpay-ipn`.

## 3. Luồng xử lý

- Backend tạo bản ghi Payment `initiated` trước khi gọi cổng thanh toán.
- Callback phải có chữ ký hợp lệ, đúng mã merchant, đúng mã giao dịch đã tạo, đúng đơn hàng, đúng phương thức và đúng số tiền.
- Return URL chỉ giúp trình duyệt quay lại website. IPN server-to-server là nguồn xác nhận quan trọng.
- Trang kết quả đọc trạng thái đơn hàng từ API backend, không tin `?status=success` trên URL.
- Cập nhật tồn kho dùng thao tác claim nguyên tử theo đơn để tránh trừ lặp khi cổng gửi callback nhiều lần.

## 4. Kiểm thử Sandbox

1. Cấu hình đầy đủ biến môi trường Sandbox trên Render.
2. Deploy backend và kiểm tra `https://<render-domain>/` trả về thông báo API đang chạy.
3. Đặt một đơn hàng thử với tổng tiền nằm trong giới hạn cổng thanh toán.
4. Chọn VNPay hoặc MoMo, hoàn tất thanh toán bằng tài khoản/thẻ thử nghiệm do cổng cấp.
5. Kiểm tra trang kết quả, mục Đơn hàng của tôi và lịch sử giao dịch quản trị.
6. Xác nhận mỗi giao dịch chỉ chuyển trạng thái một lần và số lượng sách chỉ giảm đúng một lần.
7. Thử hủy giao dịch, thanh toán lại và gửi lại callback (nếu môi trường Sandbox hỗ trợ) để kiểm tra tính lặp an toàn.

Không sử dụng giao dịch thật cho tới khi VNPay/MoMo duyệt cấu hình Production.
