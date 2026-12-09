import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { changePasswordApi, deleteAccountApi, requestEmailChangeApi, verifyEmailChangeApi } from "../api.js";
import ImageUpload from "../components/ImageUpload.jsx";

export default function Profile() {
  const { user, saveProfile, changePhone, logout } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState(user.name);
  const [avatar, setAvatar] = useState(user.avatar || "");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordMsg, setPasswordMsg] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [confirmEmail, setConfirmEmail] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [emailOtp, setEmailOtp] = useState("");
  const [emailStep, setEmailStep] = useState(false);
  const [emailMsg, setEmailMsg] = useState("");
  const [emailError, setEmailError] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [newPhone, setNewPhone] = useState("");
  const [phonePassword, setPhonePassword] = useState("");
  const [phoneMsg, setPhoneMsg] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [phoneBusy, setPhoneBusy] = useState(false);


  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    setError("");
    try {
      await saveProfile({ name, avatar });
      setMsg("Đã lưu thay đổi");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const requestEmailChange = async (e) => {
    e.preventDefault();
    setEmailError("");
    setEmailMsg("");
    setEmailBusy(true);
    try {
      const result = await requestEmailChangeApi(newEmail, emailPassword);
      setEmailStep(true);
      setEmailMsg(result.message || "Đã gửi mã xác nhận đến email mới.");
    } catch (err) {
      setEmailError(err.message);
    } finally {
      setEmailBusy(false);
    }
  };

  const verifyEmailChange = async (e) => {
    e.preventDefault();
    setEmailError("");
    setEmailMsg("");
    setEmailBusy(true);
    try {
      const updatedUser = await verifyEmailChangeApi(emailOtp);
      await saveProfile({ name: updatedUser.name, avatar: updatedUser.avatar });
      setNewEmail("");
      setEmailPassword("");
      setEmailOtp("");
      setEmailStep(false);
      setEmailMsg("Đổi email thành công.");
    } catch (err) {
      setEmailError(err.message);
    } finally {
      setEmailBusy(false);
    }
  };

  const submitPhoneChange = async (e) => {
    e.preventDefault();
    setPhoneError("");
    setPhoneMsg("");
    setPhoneBusy(true);
    try {
      const updated = await changePhone(newPhone, phonePassword);
      setNewPhone("");
      setPhonePassword("");
      setPhoneMsg(`Đổi số điện thoại thành công: ${updated.phone}`);
    } catch (err) {
      setPhoneError(err.message);
    } finally {
      setPhoneBusy(false);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setPasswordMsg("");
    setPasswordError("");
    if (newPassword !== confirmPassword) return setPasswordError("Mật khẩu xác nhận không khớp");
    try {
      await changePasswordApi(currentPassword, newPassword);
      setPasswordMsg("Đổi mật khẩu thành công");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setPasswordError(err.message);
    }
  };

  const deleteAccount = async (e) => {
    e.preventDefault();
    setDeleteError("");
    if (!window.confirm("Bạn chắc chắn muốn xóa tài khoản? Thao tác này không thể hoàn tác.")) return;
    setDeleting(true);
    try {
      await deleteAccountApi({ currentPassword: deletePassword, confirmEmail });
      logout();
      navigate("/login", { replace: true });
    } catch (err) {
      setDeleteError(err.message);
      setDeleting(false);
    }
  };

  return (
    <div className="auth-wrap" style={{ flexDirection: "column", alignItems: "center", gap: 18 }}>
      <form className="card auth-card" style={{ maxWidth: 520 }} onSubmit={submit}>
        <h2>Tài khoản của tôi</h2>
        {error && <div className="error">{error}</div>}
        {msg && <div className="success">{msg}</div>}
        <label className="field-label">Ảnh đại diện</label>
        <ImageUpload value={avatar} onChange={setAvatar} type="avatar" shape="round" />
        <label className="field-label">Họ và tên</label>
        <input value={name} onChange={(e) => setName(e.target.value)} required />
        <label className="field-label">Email hiện tại</label>
        <input value={user.email} disabled />
        <label className="field-label">Số điện thoại hiện tại</label>
        <input value={user.phone || "Chưa cập nhật"} disabled />
        <p className="muted small">
          Vai trò: <b>{user.role === "admin" ? "Quản trị viên" : "Người dùng"}</b>
        </p>
        <button className="btn primary" type="submit" disabled={busy}>
          {busy ? "Đang lưu..." : "Lưu thay đổi"}
        </button>
      </form>

      <form className="card auth-card" style={{ maxWidth: 520 }} onSubmit={submitPhoneChange}>
        <h2>Đổi số điện thoại</h2>
        <p className="muted small">Số điện thoại mới sẽ được dùng để đăng nhập. Vì hệ thống hiện chưa tích hợp dịch vụ gửi SMS, thao tác đổi số được xác nhận bằng mật khẩu hiện tại.</p>
        {phoneError && <div className="error">{phoneError}</div>}
        {phoneMsg && <div className="success">{phoneMsg}</div>}
        <label className="field-label">Số điện thoại mới</label>
        <input type="tel" inputMode="tel" autoComplete="tel" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="Ví dụ: 0912345678" pattern="0[0-9]{9}" title="Nhập số điện thoại Việt Nam gồm 10 chữ số, bắt đầu bằng 0" required />
        <label className="field-label">Mật khẩu hiện tại</label>
        <input type="password" autoComplete="current-password" value={phonePassword} onChange={(e) => setPhonePassword(e.target.value)} required />
        <button className="btn primary" type="submit" disabled={phoneBusy}>
          {phoneBusy ? "Đang cập nhật..." : "Xác nhận đổi số điện thoại"}
        </button>
      </form>

      <form className="card auth-card" style={{ maxWidth: 520 }} onSubmit={emailStep ? verifyEmailChange : requestEmailChange}>
        <h2>Đổi email</h2>
        <p className="muted small">Mã xác nhận sẽ được gửi đến địa chỉ email mới. Email chỉ được cập nhật sau khi nhập đúng mã OTP.</p>
        {emailError && <div className="error">{emailError}</div>}
        {emailMsg && <div className="success">{emailMsg}</div>}
        {!emailStep ? <>
          <label className="field-label">Email mới</label>
          <input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="example@gmail.com" required />
          {user.password && <>
            <label className="field-label">Mật khẩu hiện tại</label>
            <input type="password" autoComplete="current-password" value={emailPassword} onChange={(e) => setEmailPassword(e.target.value)} required />
          </>}
          <button className="btn primary" type="submit" disabled={emailBusy}>{emailBusy ? "Đang gửi mã..." : "Gửi mã xác nhận"}</button>
        </> : <>
          <label className="field-label">Mã OTP gửi đến {newEmail}</label>
          <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" value={emailOtp} onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} required />
          <button className="btn primary" type="submit" disabled={emailBusy || emailOtp.length !== 6}>{emailBusy ? "Đang xác minh..." : "Xác nhận đổi email"}</button>
          <button className="btn" type="button" onClick={() => { setEmailStep(false); setEmailOtp(""); setEmailMsg(""); }}>Quay lại</button>
        </>}
      </form>

      <form className="card auth-card" style={{ maxWidth: 520 }} onSubmit={changePassword}>
        <h2>Đổi mật khẩu</h2>
        {passwordError && <div className="error">{passwordError}</div>}
        {passwordMsg && <div className="success">{passwordMsg}</div>}
        <label className="field-label">Mật khẩu hiện tại (nếu tài khoản đã có mật khẩu)</label>
        <input type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
        <label className="field-label">Mật khẩu mới</label>
        <input type="password" autoComplete="new-password" minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
        <label className="field-label">Nhập lại mật khẩu mới</label>
        <input type="password" autoComplete="new-password" minLength={6} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
        <button className="btn primary" type="submit">Cập nhật mật khẩu</button>
      </form>

      <form className="card auth-card" style={{ maxWidth: 520, border: "1px solid #f0b4b4" }} onSubmit={deleteAccount}>
        <h2 style={{ color: "#c92a2a" }}>Xóa tài khoản</h2>
        <p className="muted small">Tài khoản sẽ bị xóa khỏi hệ thống. Nếu bạn còn sách đang mượn, bạn cần trả sách trước. Lịch sử đơn hàng và phiếu mượn đã hoàn tất được giữ lại để đối soát.</p>
        {deleteError && <div className="error">{deleteError}</div>}
        <label className="field-label">Mật khẩu hiện tại (tài khoản đăng nhập bằng mật khẩu)</label>
        <input type="password" autoComplete="current-password" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} />
        <label className="field-label">Email xác nhận (dành cho tài khoản Google/Facebook chưa đặt mật khẩu)</label>
        <input type="email" value={confirmEmail} onChange={(e) => setConfirmEmail(e.target.value)} placeholder={user.email} />
        <button className="btn danger" type="submit" disabled={deleting}>
          {deleting ? "Đang xóa..." : "Xóa tài khoản của tôi"}
        </button>
      </form>
    </div>
  );
}
