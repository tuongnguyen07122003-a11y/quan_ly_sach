# Cấu hình AI Chatbot bằng Ollama (miễn phí)

Chatbot đã được chuyển từ OpenAI API sang Ollama chạy local. Không cần `OPENAI_API_KEY` và không cần nạp credits.

## 1. Cài Ollama trên Windows

1. Tải và cài đặt: https://ollama.com/download/windows
2. Mở PowerShell hoặc Terminal.
3. Tải mô hình:

```bash
ollama pull qwen2.5:3b
```

4. Kiểm tra:

```bash
ollama list
ollama run qwen2.5:3b
```

## 2. Cấu hình backend

Trong `server/.env`, thêm:

```env
OLLAMA_URL=http://127.0.0.1:11434
OLLAMA_MODEL=qwen2.5:3b
```

Không cần `OPENAI_API_KEY`. Nếu file `.env` vẫn còn biến này thì có thể xóa; chatbot không sử dụng nó nữa.

## 3. Chạy dự án

Terminal 1:

```bash
cd server
npm install
npm run dev
```

Terminal 2:

```bash
cd client
npm install
npm run dev
```

Đảm bảo ứng dụng Ollama đang chạy và lệnh `ollama list` hiển thị `qwen2.5:3b`.

## 4. Chatbot lấy dữ liệu thế nào?

Luồng xử lý: câu hỏi tự nhiên -> Ollama trích xuất bộ lọc JSON -> backend kiểm tra/giới hạn bộ lọc -> MongoDB truy vấn collection `books` -> Ollama viết lời tư vấn dựa trên kết quả thật. Mô hình không được phép gửi câu lệnh MongoDB tùy ý hoặc tự truy cập toàn bộ cơ sở dữ liệu.

## 5. Các tính năng tài khoản và realtime mới

- Trang `/profile`: đổi mật khẩu và tự xóa tài khoản.
- Người dùng đăng ký mượn sách tại trang chi tiết sách bằng nút **Mượn sách**.
- Không cho mượn nếu còn sách quá hạn hoặc vượt hạn mức.
- Không cho tự xóa tài khoản khi còn sách chưa trả; tài khoản OAuth chưa có mật khẩu xác nhận bằng email.
- Admin đang mở trang quản lý sẽ nhận sự kiện SSE và tự tải lại danh sách tồn kho, phiếu mượn, người dùng mà không cần F5.
- Phiếu mượn/đơn hàng đã hoàn tất được giữ lại làm lịch sử đối soát; giỏ hàng và đánh giá của tài khoản bị xóa sẽ được xóa.

## 6. Ghi chú

Ollama local phù hợp khi backend chạy trên cùng máy với Ollama. Nếu deploy website lên hosting/cloud, máy chủ đó cũng phải chạy Ollama hoặc kết nối đến một máy chủ Ollama riêng. Model cần RAM phù hợp; tốc độ phụ thuộc cấu hình máy.
