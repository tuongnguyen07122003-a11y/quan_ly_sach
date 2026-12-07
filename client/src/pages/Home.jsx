import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getBooksPage, getCategories } from "../api.js";
import { formatVND, stars } from "../utils/format.js";
import BookCover from "../components/BookCover.jsx";
import Pagination from "../components/Pagination.jsx";

export default function Home() {
  const [books, setBooks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalBooks, setTotalBooks] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    getCategories().then(setCategories).catch(() => {});
  }, []);

  // Đặt lại về trang 1 khi thay đổi từ khóa hoặc thể loại
  useEffect(() => {
    setPage(1);
  }, [query, category]);

  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        const res = await getBooksPage(query, category, page, 10);
        setBooks(res.items);
        setTotalPages(res.totalPages);
        setTotalBooks(res.total);
        setError("");
      } catch (e) {
        setError(e.message);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [query, category, page]);

  return (
    <div>
      <div className="hero">
        <h1>Tìm kiếm sách</h1>
        <input
          className="search big"
          placeholder="Nhập tên sách, tác giả hoặc thể loại..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="chips">
          <button className={`chip ${category === "" ? "active" : ""}`} onClick={() => setCategory("")}>
            Tất cả
          </button>
          {categories.filter((c) => c.bookCount > 0).map((c) => (
            <button
              key={c._id}
              className={`chip ${category === c.name ? "active" : ""}`}
              onClick={() => setCategory(c.name)}
            >
              {c.name} ({c.bookCount})
            </button>
          ))}
        </div>
      </div>

      {error && <div className="error">{error}</div>}
      {books.length === 0 ? (
        <p className="empty">Không tìm thấy sách nào.</p>
      ) : (
        <>
          <p className="muted small" style={{ marginTop: 12 }}>
            Hiển thị trang {page}/{totalPages} (tổng {totalBooks} quyển sách)
          </p>
          <div className="grid">
            {books.map((b) => (
              <Link to={`/books/${b._id}`} className="book-card card" key={b._id}>
                <BookCover book={b} />
                <h3>{b.title}</h3>
                <p className="muted">{b.author}</p>
                {b.ratingCount > 0 && (
                  <p className="rating small">
                    <span className="star">{stars(b.avgRating)}</span> {b.avgRating} ({b.ratingCount})
                  </p>
                )}
                <p className="price">{formatVND(b.price)}</p>
                <div className="meta">
                  {b.category && <span className="badge">{b.category}</span>}
                  <span className={`badge ${b.quantity > 0 ? "ok" : "off"}`}>
                    {b.quantity > 0 ? `Còn ${b.quantity}` : "Hết sách"}
                  </span>
                </div>
              </Link>
            ))}
          </div>
          <Pagination
            page={page}
            totalPages={totalPages}
            onPageChange={(p) => {
              setPage(p);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        </>
      )}
    </div>
  );
}