import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getOrderPaymentStatus } from "../api.js";

const VNPAY_MESSAGES = {
  "07": "Giao dịch được ghi nhận nhưng đang bị đánh dấu nghi ngờ. Vui lòng liên hệ quản trị viên.",
  "09": "Thẻ/tài khoản chưa đăng ký Internet Banking.",
  "10": "Xác thực thông tin thẻ/tài khoản sai quá số lần cho phép.",
  "11": "Giao dịch đã hết thời gian chờ thanh toán.",
  "12": "Thẻ/tài khoản đã bị khóa.",
  "13": "Bạn nhập sai OTP.",
  "24": "Bạn đã hủy giao dịch thanh toán.",
  "51": "Tài khoản không đủ số dư để thanh toán đơn hàng.",
  "65": "Tài khoản đã vượt hạn mức giao dịch trong ngày.",
  "75": "Ngân hàng đang bảo trì. Vui lòng thử lại sau.",
  "79": "Bạn nhập sai mật khẩu thanh toán quá số lần quy định."
};

export default function PaymentResult() {
  const [params] = useSearchParams();
  const orderId = params.get("orderId");
  const [state, setState] = useState({ loading: Boolean(orderId), orderStatus: "pending", payment: null, checked: false, error: "" });

  useEffect(() => {
    if (!orderId) {
      setState({ loading: false, orderStatus: "pending", payment: null, checked: true, error: "Không tìm thấy mã đơn hàng để kiểm tra trạng thái." });
      return undefined;
    }

    let active = true;
    let timer;
    let attempts = 0;
    const check = async () => {
      try {
        const data = await getOrderPaymentStatus(orderId);
        if (!active) return;
        setState({ loading: false, orderStatus: data.orderStatus, payment: data.payment, checked: true, error: "" });
        // IPN is server-to-server. Poll briefly so the result page can reflect
        // the authoritative database state even if Return arrives first.
        if (data.orderStatus !== "paid" && data.orderStatus !== "cancelled" && attempts < 30) {
          attempts += 1;
          timer = setTimeout(check, 2500);
        }
      } catch (error) {
        if (!active) return;
        setState((old) => ({ ...old, loading: false, checked: true, error: error.message }));
        if (attempts < 5) {
          attempts += 1;
          timer = setTimeout(check, 3000);
        }
      }
    };
    check();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [orderId]);

  const paid = state.orderStatus === "paid";
  const cancelled = state.orderStatus === "cancelled";
  const code = String(state.payment?.resultCode || "");
  const failureMessage = VNPAY_MESSAGES[code] || state.payment?.message || "Giao dịch chưa được xác nhận thành công.";

  return (
    <div className="card auth-card" style={{ margin: "40px auto", textAlign: "center" }}>
      <h2>{state.loading ? "Đang kiểm tra thanh toán…" : paid ? "✅ Thanh toán thành công" : cancelled ? "Đơn hàng đã bị hủy" : state.orderStatus === "failed" ? "❌ Thanh toán chưa thành công" : "⏳ Đang chờ xác nhận thanh toán"}</h2>
      <p className="muted">
        {state.loading
          ? "Hệ thống đang đối chiếu kết quả với máy chủ thanh toán. Vui lòng không thanh toán lại trong lúc kiểm tra."
          : paid
            ? "Đơn hàng đã được xác nhận từ máy chủ. Bạn có thể xem chi tiết trong mục Đơn hàng của tôi."
            : cancelled
              ? "Đơn hàng đã bị hủy. Nếu bạn đã bị trừ tiền, vui lòng liên hệ quản trị viên để được đối soát."
              : state.orderStatus === "failed"
                ? failureMessage
                : "Chúng tôi chưa nhận được xác nhận cuối cùng từ cổng thanh toán. Nếu bạn đã thanh toán, hãy chờ IPN cập nhật hoặc kiểm tra lại trong mục Đơn hàng của tôi."}
      </p>
      {state.error && <p className="error">{state.error}</p>}
      {state.checked && !paid && !cancelled && state.orderStatus !== "failed" && (
        <p className="muted small">Trạng thái được lấy từ cơ sở dữ liệu, không dựa riêng vào đường dẫn quay về.</p>
      )}
      <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
        <Link className="btn primary" to="/orders" style={{ textDecoration: "none" }}>Xem đơn hàng</Link>
        <Link className="btn" to="/" style={{ textDecoration: "none" }}>Về trang chủ</Link>
      </div>
    </div>
  );
}
