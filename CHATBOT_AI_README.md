# Chatbot AI Book Manager - Ollama

Chatbot sử dụng Ollama chạy local, mặc định mô hình `qwen2.5:3b`. Không cần OpenAI API Key hoặc credits.

Xem hướng dẫn cài đặt đầy đủ tại `OLLAMA_SETUP.md`.

API chatbot: `POST /api/chatbot/recommend` với JSON `{ "message": "Tìm sách lập trình dưới 300000 đồng" }`.

AI chỉ chuyển câu hỏi thành bộ lọc JSON; backend xác thực/giới hạn bộ lọc và tự truy vấn MongoDB collection `books`. AI không được phép thực thi truy vấn MongoDB tự sinh.

## Cập nhật tìm kiếm

- Bộ lọc văn bản tìm trên tên sách, tác giả, thể loại và mô tả; không bắt buộc từ khóa, thể loại và tác giả phải đồng thời khớp.
- Kết quả được chấm điểm để ưu tiên sách khớp tên, tác giả hoặc thể loại rõ nhất.
- Nếu Ollama tạm thời không kết nối được, API vẫn thử tìm theo từ khóa trong câu hỏi để không làm mất chức năng tra cứu MongoDB.
- Nếu Ollama không tạo được phần giải thích, API vẫn trả về các sách đã tìm thấy.
- Cấu hình `OLLAMA_URL` và `OLLAMA_MODEL` được đọc lúc gọi API, sau khi server nạp `.env`.

Sau khi cập nhật, hãy khởi động lại backend (`Ctrl + C`, sau đó `npm run dev`).
