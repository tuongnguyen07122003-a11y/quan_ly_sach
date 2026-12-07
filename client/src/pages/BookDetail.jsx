import { useEffect, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { getBook, createMyLoan, getLoanRules } from "../api.js";
import { useCart } from "../context/CartContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import Reviews from "../components/Reviews.jsx";
import BookCover from "../components/BookCover.jsx";
import { formatVND, stars } from "../utils/format.js";

export default function BookDetail() {
  const { id } = useParams();
  const { add } = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [book, setBook] = useState(null);
  const [error, setError] = useState("");
  const [added, setAdded] = useState(false);
  const [borrowBusy, setBorrowBusy] = useState(false);
  const [borrowMsg, setBorrowMsg] = useState("");
  const [borrowError, setBorrowError] = useState("");
  const todayVN = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
  const addDays = (ymd, n) => {
    if (!ymd || !Number.isFinite(Number(n))) return "";
    const d = new Date(`${ymd}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + Number(n));
    return d.toISOString().slice(0, 10);
  };
  const [loanRules, setLoanRules] = useState({ loanDays: 14 });
  const [borrowDate, setBorrowDate] = useState(todayVN);
  const [dueDate, setDueDate] = useState(() => addDays(todayVN(), 14));
  const [dueDateTouched, setDueDateTouched] = useState(false);

  useEffect(() => {
    getLoanRules().then(setLoanRules).catch(() => {});
  }, []);

  useEffect(() => {
    if (!dueDateTouched) setDueDate(addDays(borrowDate, loanRules.loanDays || 14));
  }, [borrowDate, loanRules.loanDays, dueDateTouched]);

  const load = () => getBook(id).then(setBook).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [id]);

  if (error) return <div className="error">{error}</div>;
  if (!book) return <p className="empty">Đang tải...</p>;

  const canBuy = book.price > 0 && book.quantity > 0;

  const addToCart = () => {
    add(book, 1);
    setAdded(true);
    setTimeout(() => setAdded(false), 1500);
  };

  const borrowBook = async () => {
    if (!user) return navigate("/login");
    if (!borrowDate || !dueDate || dueDate <= borrowDate) {
      setBorrowError("Vui lòng chọn ngày mượn và hạn trả hợp lệ (hạn trả phải sau ngày mượn).");
      return;
    }
    setBorrowBusy(true);
    setBorrowError("");
    setBorrowMsg("");
    try {
      const loan = await createMyLoan(book._id, 1, { borrowDate, dueDate });
      setBorrowMsg(`Đã đăng ký mượn sách thành công. Mã phiếu: ${loan.code}`);
      await load();
    } catch (err) {
      setBorrowError(err.message);
    } finally {
      setBorrowBusy(false);
    }
  };

  return (
    <div>
      <Link to="/" className="back">← Quay lại danh sách</Link>
      <div className="card detail">
        <BookCover book={book} className="large" />
        <div className="detail-info">
          <h1>{book.title}</h1>
          <p className="muted">Tác giả: <b>{book.author}</b></p>
          <p className="rating">
            {book.ratingCount > 0 ? (
              <>
                <span className="star">{stars(book.avgRating)}</span> {book.avgRating}/5 · {book.ratingCount} đánh giá
              </>
            ) : (
              <span className="muted">Chưa có đánh giá</span>
            )}
          </p>
          <table className="info-table">
            <tbody>
              <tr><th>Thể loại</th><td>{book.category || "—"}</td></tr>
              <tr><th>Năm xuất bản</th><td>{book.year || "—"}</td></tr>
              <tr>
                <th>Tình trạng</th>
                <td>
                  <span className={`badge ${book.quantity > 0 ? "ok" : "off"}`}>
                    {book.quantity > 0 ? `Còn ${book.quantity} cuốn` : "Hết sách"}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>

          <div className="buy">
            <span className="price big">{formatVND(book.price)}</span>
            <button className="btn primary" disabled={!canBuy} onClick={addToCart}>
              {added ? "✓ Đã thêm" : "Thêm vào giỏ hàng"}
            </button>
            <button className="btn" disabled={book.quantity < 1 || borrowBusy} onClick={borrowBook}>
              {borrowBusy ? "Đang đăng ký..." : "Mượn sách"}
            </button>
          </div>
          <div className="borrow-dates" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginTop: 12 }}>
            <div>
              <label className="field-label">Ngày mượn</label>
              <input type="date" value={borrowDate} max={todayVN()} onChange={(e) => {
                const next = e.target.value;
                setBorrowDate(next);
                if (dueDate <= next) { setDueDate(addDays(next, loanRules.loanDays || 14)); setDueDateTouched(false); }
              }} />
            </div>
            <div>
              <label className="field-label">Hạn trả sách</label>
              <input type="date" value={dueDate} min={addDays(borrowDate, 1)} onChange={(e) => { setDueDateTouched(true); setDueDate(e.target.value); }} />
            </div>
          </div>
          <p className="hint">Bạn có thể chọn ngày mượn không vượt quá hôm nay. Hạn trả phải sau ngày mượn.</p>
          {borrowMsg && <div className="success">{borrowMsg} · Xem tại <Link to="/my-loans">Sách tôi mượn</Link></div>}
          {borrowError && <div className="error">{borrowError}</div>}

          <h3>Mô tả</h3>
          <p>{book.description || "Chưa có mô tả cho cuốn sách này."}</p>
        </div>
      </div>

      <Reviews bookId={book._id} onChange={load} />
    </div>
  );
}
