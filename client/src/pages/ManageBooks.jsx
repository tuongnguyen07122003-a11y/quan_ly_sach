import { useEffect, useState } from "react";
import BookForm from "../components/BookForm.jsx";
import BookList from "../components/BookList.jsx";
import Pagination from "../components/Pagination.jsx";
import { getBooksPage, createBook, updateBook, deleteBook } from "../api.js";

const LIMIT = 10;

export default function ManageBooks() {
  const [books, setBooks] = useState([]);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalBooks, setTotalBooks] = useState(0);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");

  const load = async (q = query, targetPage = page) => {
    try {
      const res = await getBooksPage(q, "", targetPage, LIMIT);
      if (res.items.length === 0 && targetPage > 1) {
        setPage(targetPage - 1);
        return;
      }
      setBooks(res.items);
      setTotalPages(res.totalPages);
      setTotalBooks(res.total);
      setError("");
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => {
    setPage(1);
  }, [query]);

  useEffect(() => {
    const t = setTimeout(() => load(query, page), 300);
    return () => clearTimeout(t);
  }, [query, page]);

  const handleSubmit = async (data) => {
    try {
      if (editing) {
        await updateBook(editing._id, data);
        setEditing(null);
        await load(query, page);
      } else {
        await createBook(data);
        if (page === 1) {
          await load(query, 1);
        } else {
          setPage(1);
        }
      }
    } catch (e) {
      setError(e.message);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm("Bạn chắc chắn muốn xóa cuốn sách này?")) return;
    try {
      await deleteBook(id);
      if (editing?._id === id) setEditing(null);
      await load(query, page);
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div>
      <h1>Quản lý sách</h1>
      {error && <div className="error">{error}</div>}
      <div className="layout">
        <BookForm editing={editing} onSubmit={handleSubmit} onCancel={() => setEditing(null)} />
        <div>
          <input
            className="search"
            placeholder="Tìm theo tên, tác giả, thể loại..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <p className="muted small">
            Trang {page}/{totalPages} — Tổng {totalBooks} đầu sách
          </p>
          <BookList books={books} onEdit={setEditing} onDelete={handleDelete} />
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </div>
      </div>
    </div>
  );
}
