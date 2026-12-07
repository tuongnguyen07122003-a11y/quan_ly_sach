import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { useCart } from "../context/CartContext.jsx";
import { createOrder, getPayUrl } from "../api.js";
import { formatVND } from "../utils/format.js";
import BookCover from "../components/BookCover.jsx";

export default function Cart() {
  const { user } = useAuth();
  const { items, setQty, remove, clear, total } = useCart();
  const navigate = useNavigate();

  const [method, setMethod] = useState("vnpay");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [saveAddress, setSaveAddress] = useState(false);

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    setFullName((prev) => prev || user.name || "");
    setPhone((prev) => prev || user.phone || "");
    setAddress((prev) => prev || user.address || "");
  }, [user]);

  if (items.length === 0) {
    return (
      <div className="empty">
        <p>Giỏ hàng của bạn đang trống.</p>
        <Link to="/" className="btn primary" style={{ textDecoration: "none" }}>
          Tìm sách
        </Link>
      </div>
    );
  }

  const checkout = async (e) => {
    e?.preventDefault();
    if (!user) return navigate("/login");

    const cleanFullName = fullName.trim();
    const cleanPhone = phone.trim();
    const cleanAddress = address.trim();
    const cleanNote = note.trim();

    if (!cleanFullName || !cleanPhone || !cleanAddress) {
      setError("Vui lòng nhập đầy đủ họ tên, số điện thoại và địa chỉ giao hàng.");
      return;
    }

    setBusy(true);
    setError("");
    let order;
    try {
      order = await createOrder({
        items: items.map((i) => ({ bookId: i._id, quantity: i.qty })),
        paymentMethod: method,
        shippingAddress: {
          fullName: cleanFullName,
          phone: cleanPhone,
          address: cleanAddress,
          note: cleanNote,
        },
        saveAddress,
      });
    } catch (err) {
      setError(err.message);
      setBusy(false);
      return;
    }

    clear();
    if (method === "cod") return navigate("/orders");
    try {
      const { url } = await getPayUrl(order._id, method);
      window.location.href = url; // chuyển sang trang thanh toán của VNPay/MoMo
    } catch (err) {
      navigate("/orders", {
        state: { error: `Đơn hàng đã được tạo nhưng chưa thể thanh toán: ${err.message}` },
      });
    }
  };

  return (
    <div>
      <h1>Giỏ hàng</h1>
      {error && <div className="error">{error}</div>}
      <div className="layout cart-layout">
        <div className="card">
          <table>
            <thead>
              <tr>
                <th>Sách</th>
                <th>Đơn giá</th>
                <th>Số lượng</th>
                <th>Thành tiền</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i._id}>
                  <td>
                    <div className="with-thumb">
                      <BookCover book={i} className="thumb" />
                      <div>
                        <Link to={`/books/${i._id}`}>{i.title}</Link>
                        <div className="muted small">{i.author}</div>
                      </div>
                    </div>
                  </td>
                  <td>{formatVND(i.price)}</td>
                  <td>
                    <input
                      className="qty"
                      type="number"
                      min="1"
                      max={i.stock}
                      value={i.qty}
                      onChange={(e) => setQty(i._id, Number(e.target.value) || 1)}
                    />
                  </td>
                  <td>{formatVND(i.price * i.qty)}</td>
                  <td className="actions">
                    <button className="btn danger" onClick={() => remove(i._id)}>
                      Xóa
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <form className="card form" onSubmit={checkout}>
          <h2>Thông tin giao hàng</h2>

          <label className="field">
            <span>Họ và tên *</span>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nhập họ tên người nhận"
              required
            />
          </label>

          <label className="field">
            <span>Số điện thoại *</span>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Nhập số điện thoại"
              required
            />
          </label>

          <label className="field">
            <span>Địa chỉ giao hàng *</span>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành"
              required
            />
          </label>

          <label className="field">
            <span>Ghi chú</span>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ghi chú giao hàng (không bắt buộc)"
            />
          </label>

          {user && (
            <label className="checkbox">
              <input
                type="checkbox"
                checked={saveAddress}
                onChange={(e) => setSaveAddress(e.target.checked)}
              />
              Lưu số điện thoại và địa chỉ vào hồ sơ
            </label>
          )}

          <h2>Thanh toán</h2>
          <div className="total-line">
            <span>Tổng cộng</span>
            <b className="price big">{formatVND(total)}</b>
          </div>

          <label className="radio">
            <input
              type="radio"
              name="paymentMethod"
              checked={method === "vnpay"}
              onChange={() => setMethod("vnpay")}
            />
            Thanh toán online qua VNPay
          </label>
          <label className="radio">
            <input
              type="radio"
              name="paymentMethod"
              checked={method === "momo"}
              onChange={() => setMethod("momo")}
            />
            Thanh toán online qua ví MoMo
          </label>
          <label className="radio">
            <input
              type="radio"
              name="paymentMethod"
              checked={method === "cod"}
              onChange={() => setMethod("cod")}
            />
            Thanh toán khi nhận hàng (COD)
          </label>

          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? "Đang xử lý..." : user ? "Đặt hàng" : "Đăng nhập để đặt hàng"}
          </button>
        </form>
      </div>
    </div>
  );
}