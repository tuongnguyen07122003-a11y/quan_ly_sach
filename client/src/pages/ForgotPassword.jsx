import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { forgotPasswordApi } from "../api.js";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setMessage(""); setError("");
    try {
      const result = await forgotPasswordApi(email);
      setMessage(result.message);
      navigate(`/reset-password?email=${encodeURIComponent(email.trim().toLowerCase())}`, { state: { notice: result.message } });
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="auth-wrap">
      <form className="card auth-card" onSubmit={submit}>
        <h2>Quên mật khẩu</h2>
        <p className="muted">Nhập email đã đăng ký. Nếu email tồn tại, mã OTP gồm 6 chữ số sẽ được gửi đến bạn.</p>
        {error && <div className="error">{error}</div>}
        {message && <div className="hint" role="status">{message}</div>}
        <input type="email" placeholder="Email đăng ký" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        <button className="btn primary" type="submit" disabled={busy}>{busy ? "Đang gửi mã..." : "Gửi mã OTP"}</button>
        <p className="muted"><Link to="/login">Quay lại đăng nhập</Link></p>
      </form>
    </div>
  );
}
