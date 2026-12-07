import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import "./AIChatBox.css";

const money = (value) => new Intl.NumberFormat("vi-VN").format(value || 0) + " đ";

export default function AIChatBox() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([
    { role: "assistant", content: "Xin chào! Mình là trợ lý tư vấn sách AI. Bạn đang muốn tìm sách về chủ đề gì, tác giả nào hoặc trong khoảng giá bao nhiêu?" },
  ]);
  const bottomRef = useRef(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, loading, open]);

  const sendMessage = async (event) => {
    event?.preventDefault();
    const message = input.trim();
    if (!message || loading) return;
    setInput("");
    setMessages((current) => [...current, { role: "user", content: message }]);
    setLoading(true);
    try {
      const response = await fetch("/api/chatbot/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Không thể gửi câu hỏi.");
      setMessages((current) => [...current, { role: "assistant", content: data.message, books: data.books || [] }]);
    } catch (error) {
      setMessages((current) => [...current, { role: "assistant", content: error.message || "Không thể kết nối chatbot. Hãy kiểm tra server." }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="ai-chat-widget">
      {open && (
        <section className="ai-chat-panel" aria-label="Trợ lý tư vấn sách">
          <header className="ai-chat-header">
            <div><strong>🤖 Trợ lý sách AI</strong><small>Đề xuất từ kho sách MongoDB</small></div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Đóng chat">×</button>
          </header>
          <div className="ai-chat-messages">
            {messages.map((item, index) => (
              <div className={`ai-chat-message ${item.role}`} key={index}>
                <p>{item.content}</p>
                {item.books?.length > 0 && (
                  <div className="ai-chat-books">
                    {item.books.map((book) => (
                      <article className="ai-chat-book" key={book._id}>
                        {book.image ? <img src={book.image} alt={book.title} /> : <div className="ai-chat-no-image">📚</div>}
                        <div className="ai-chat-book-info">
                          <strong>{book.title}</strong>
                          <span>{book.author}</span>
                          <b>{money(book.price)}</b>
                          <small>{book.category || "Chưa phân loại"} · Còn {book.quantity}</small>
                          <Link to={`/books/${book._id}`} onClick={() => setOpen(false)}>Xem sách</Link>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {loading && <div className="ai-chat-typing">AI đang tìm sách phù hợp…</div>}
            <div ref={bottomRef} />
          </div>
          <form className="ai-chat-form" onSubmit={sendMessage}>
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ví dụ: Tìm sách kỹ năng sống dưới 100k…" maxLength={1000} disabled={loading} />
            <button type="submit" disabled={loading || !input.trim()}>Gửi</button>
          </form>
        </section>
      )}
      <button className="ai-chat-launcher" type="button" onClick={() => setOpen((value) => !value)} aria-label="Mở trợ lý AI">
        {open ? "×" : "💬 Hỏi AI về sách"}
      </button>
    </div>
  );
}
