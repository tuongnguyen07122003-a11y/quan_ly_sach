import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { resetPasswordApi, forgotPasswordApi } from "../api.js";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const email = (params.get("email") || "").trim().toLowerCase();
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);

  const submit = async (e) => {
    e.preventDefault(); setError(""); setMessage("");
    if (!email) return setError("Thiếu email. Vui lòng quay lại trang quên mật khẩu.");
    if (!/^\d{6}$/.test(otp)) return setError("Mã OTP phải gồm đúng 6 chữ số");
    if (password.length < 6) return setError("Mật khẩu phải có ít nhất 6 ký tự");
    if (password !== confirm) return setError("Mật khẩu xác nhận không khớp");
    setBusy(true);
    try {
      const result = await resetPasswordApi(email, otp, password);
      setMessage(result.message);
      setOtp(""); setPassword(""); setConfirm("");
      setTimeout(() => navigate("/login", { replace: true }), 1800);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const resend = async () => {
    if (!email) return;
    setResending(true); setError(""); setMessage("");
    try { const result = await forgotPasswordApi(email); setMessage(result.message); }
    catch (err) { setError(err.message); }
    finally { setResending(false); }
  };

  return (
    <div className="auth-wrap">
      <form className="card auth-card" onSubmit={submit}>
        <h2>Xác minh OTP</h2>
        <p className="muted">Nhập mã OTP 6 chữ số đã gửi đến <b>{email || "email của bạn"}</b>. Mã có hiệu lực trong 5 phút.</p>
        {!email && <div className="error">Thiếu email. Vui lòng quay lại trang quên mật khẩu.</div>}
        {error && <div className="error">{error}</div>}
        {message && <div className="hint" role="status">{message}</div>}
        <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" placeholder="Mã OTP gồm 6 chữ số" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} required disabled={!email || Boolean(message)} />
        <input type="password" autoComplete="new-password" placeholder="Mật khẩu mới (ít nhất 6 ký tự)" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} disabled={!email || Boolean(message)} />
        <input type="password" autoComplete="new-password" placeholder="Nhập lại mật khẩu mới" value={confirm} onChange={(e) => setConfirm(e.target.value)} required disabled={!email || Boolean(message)} />
        <button className="btn primary" type="submit" disabled={busy || !email || Boolean(message)}>{busy ? "Đang xác minh..." : "Xác minh OTP và đổi mật khẩu"}</button>
        <button className="btn" type="button" onClick={resend} disabled={resending || !email || Boolean(message)}>{resending ? "Đang gửi..." : "Gửi lại mã OTP"}</button>
        <p className="muted"><Link to="/forgot-password">Đổi email</Link> · <Link to="/login">Quay lại đăng nhập</Link></p>
      </form>
    </div>
  );
}
