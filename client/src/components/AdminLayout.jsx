import { useEffect } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { getToken } from "../api.js";
import Avatar from "./Avatar.jsx";

const LINKS = [
  { to: "/admin", label: "📊 Tổng quan", end: true },
  { to: "/admin/books", label: "📚 Quản lý sách" },
  { to: "/admin/categories", label: "🏷️ Thể loại" },
  { to: "/admin/loans", label: "🔖 Mượn trả sách" },
  { to: "/admin/orders", label: "🧾 Đơn hàng" },
  { to: "/admin/transactions", label: "💳 Giao dịch" },
  { to: "/admin/users", label: "👥 Người dùng" },
  { to: "/admin/logs", label: "📝 Nhật ký" },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Server-Sent Events: cập nhật dữ liệu quản trị ngay khi có người mượn/trả/xóa tài khoản.
  useEffect(() => {
    let stopped = false;
    let controller;
    const connect = async () => {
      while (!stopped) {
        try {
          controller = new AbortController();
          const response = await fetch("/api/admin/events", {
            headers: { Authorization: `Bearer ${getToken()}` },
            signal: controller.signal,
          });
          if (!response.ok || !response.body) throw new Error("Không thể kết nối cập nhật realtime");
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          while (!stopped) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            let boundary;
            while ((boundary = buffer.indexOf("\n\n")) >= 0) {
              const frame = buffer.slice(0, boundary);
              buffer = buffer.slice(boundary + 2);
              const dataLine = frame.split("\n").find((line) => line.startsWith("data:"));
              if (!dataLine) continue;
              try {
                const detail = JSON.parse(dataLine.slice(5).trim());
                if (detail.type) window.dispatchEvent(new CustomEvent("bookmanager:admin-update", { detail }));
              } catch { /* Bỏ qua dữ liệu sự kiện lỗi định dạng */ }
            }
          }
        } catch (error) {
          if (stopped || error.name === "AbortError") break;
        }
        if (!stopped) await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    };
    connect();
    return () => {
      stopped = true;
      controller?.abort();
    };
  }, []);

  return (
    <div className="admin-shell">
      <aside className="admin-side">
        <Link to="/admin" className="admin-brand">⚙️ Quản trị thư viện</Link>
        <nav>
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end}>{l.label}</NavLink>
          ))}
        </nav>
        <Link to="/" className="admin-back">← Xem trang người dùng</Link>
      </aside>

      <div className="admin-body">
        <header className="admin-top">
          <span className="muted small">Khu vực dành cho quản trị viên · Kết nối cập nhật trực tiếp</span>
          <div className="nav-user">
            <Link to="/profile" className="hello" title="Tài khoản của tôi">
              <Avatar user={user} size={28} />
              <span>{user.name}</span>
              <span className="badge admin">Admin</span>
            </Link>
            <button className="btn" onClick={() => { logout(); navigate("/login"); }}>Đăng xuất</button>
          </div>
        </header>
        <main className="admin-main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
