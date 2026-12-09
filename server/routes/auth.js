import { Router } from "express";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import nodemailer from "nodemailer";
import bcrypt from "bcryptjs";
import { OAuth2Client } from "google-auth-library";
import User from "../models/User.js";
import { protect } from "../middleware/auth.js";
import { releaseImage } from "../utils/uploads.js";
import Review from "../models/Review.js";
import Loan from "../models/Loan.js";
import Cart from "../models/Cart.js";
import { logActivity } from "../utils/activity.js";
import { publishAdminEvent } from "../utils/realtime.js";

const router = Router();
const GRAPH = "https://graph.facebook.com/v25.0";

const signToken = (user) =>
  jwt.sign({ id: user._id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES || "7d",
  });

// ---------- Đăng ký / đăng nhập thường ----------
function normalizeVietnamPhone(value) {
  let phone = String(value || "").trim().replace(/[\\s().-]/g, "");
  if (phone.startsWith("+84")) phone = `0${phone.slice(3)}`;
  else if (phone.startsWith("84") && phone.length === 11) phone = `0${phone.slice(2)}`;
  return phone;
}

function isValidVietnamPhone(phone) {
  return /^0[0-9]{9}$/.test(phone);
}

router.post("/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;
    const phone = normalizeVietnamPhone(req.body?.phone);
    if (!name || !email || !password || !phone) {
      return res.status(400).json({ message: "Vui lòng nhập đầy đủ họ tên, email, số điện thoại và mật khẩu" });
    }
    if (!isValidVietnamPhone(phone)) {
      return res.status(400).json({ message: "Số điện thoại không hợp lệ. Vui lòng nhập số điện thoại Việt Nam gồm 10 chữ số." });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: "Mật khẩu phải có ít nhất 6 ký tự" });
    }
    if (await User.findOne({ email: email.toLowerCase().trim() })) {
      return res.status(400).json({ message: "Email đã được sử dụng" });
    }
    if (await User.exists({ phone })) {
      return res.status(409).json({ message: "Số điện thoại đã được sử dụng" });
    }
    const user = await User.create({ name, email, phone, password, role: "user" });
    res.status(201).json({ token: signToken(user), user });
  } catch (err) {
    if (err.code === 11000 && err.keyPattern?.phone) {
      return res.status(409).json({ message: "Số điện thoại đã được sử dụng" });
    }
    res.status(400).json({ message: err.message });
  }
});

// ---------- Quên mật khẩu bằng OTP email ----------
const resetRequestWindow = new Map();
const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_RESEND_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

function createMailTransport() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return null;
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE || "false") === "true",
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
}

function hashResetOtp(email, otp) {
  // HMAC dùng JWT_SECRET làm pepper, giảm khả năng dò OTP nếu DB bị lộ.
  return crypto.createHmac("sha256", process.env.JWT_SECRET)
    .update(`${email}:${otp}`)
    .digest("hex");
}

const genericOtpMessage = "Nếu email tồn tại trong hệ thống, mã OTP sẽ được gửi đến email đó. Mã có hiệu lực trong 5 phút.";

router.post("/forgot-password", async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: "Vui lòng nhập địa chỉ email hợp lệ" });
    }

    // Giới hạn theo IP/email; cooldown được lưu cả trong MongoDB để không mất khi restart.
    const rateKey = `${req.ip}:${email}`;
    const lastRequest = resetRequestWindow.get(rateKey) || 0;
    if (Date.now() - lastRequest < OTP_RESEND_MS) {
      return res.status(429).json({ message: "Vui lòng đợi 1 phút trước khi gửi lại mã OTP" });
    }
    resetRequestWindow.set(rateKey, Date.now());

    const user = await User.findOne({ email }).select(
      "+passwordResetOtpHash +passwordResetOtpExpiresAt +passwordResetOtpAttempts +passwordResetOtpSentAt"
    );
    if (!user || !user.active) return res.json({ message: genericOtpMessage });

    if (user.passwordResetOtpSentAt && Date.now() - user.passwordResetOtpSentAt.getTime() < OTP_RESEND_MS) {
      return res.status(429).json({ message: "Vui lòng đợi 1 phút trước khi gửi lại mã OTP" });
    }

    const transporter = createMailTransport();
    if (!transporter && process.env.NODE_ENV === "production") {
      return res.status(503).json({ message: "Chức năng gửi email chưa được cấu hình. Vui lòng liên hệ quản trị viên." });
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    user.passwordResetOtpHash = hashResetOtp(email, otp);
    user.passwordResetOtpExpiresAt = new Date(Date.now() + OTP_TTL_MS);
    user.passwordResetOtpAttempts = 0;
    user.passwordResetOtpSentAt = new Date();
    // Xóa dữ liệu reset-link cũ nếu người dùng nâng cấp từ phiên bản trước.
    user.set("passwordResetTokenHash", undefined);
    user.set("passwordResetExpiresAt", undefined);
    await user.save();

    try {
      if (transporter) {
        await transporter.sendMail({
          from: process.env.SMTP_FROM || process.env.SMTP_USER,
          to: user.email,
          subject: "Mã OTP đặt lại mật khẩu Book Manager",
          text: `Xin chào ${user.name},\n\nMã OTP đặt lại mật khẩu của bạn là: ${otp}\nMã có hiệu lực trong 5 phút và chỉ sử dụng được một lần. Không chia sẻ mã này với bất kỳ ai.\n\nNếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này.`,
          html: `<p>Xin chào ${String(user.name).replace(/[&<>"']/g, "")},</p><p>Mã OTP đặt lại mật khẩu Book Manager của bạn:</p><p style="font-size:30px;font-weight:700;letter-spacing:8px">${otp}</p><p>Mã có hiệu lực trong <b>5 phút</b> và chỉ sử dụng được một lần. Không chia sẻ mã này với bất kỳ ai.</p><p>Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này.</p>`,
        });
      } else {
        // Chỉ dùng khi chạy local; tuyệt đối không ghi OTP vào log production.
        console.info(`[BOOK MANAGER DEV] OTP reset for ${user.email}: ${otp}`);
      }
    } catch (mailError) {
      user.passwordResetOtpHash = undefined;
      user.passwordResetOtpExpiresAt = undefined;
      user.passwordResetOtpAttempts = 0;
      user.passwordResetOtpSentAt = undefined;
      await user.save();
      throw mailError;
    }

    return res.json({ message: genericOtpMessage });
  } catch (err) {
    console.error("Forgot password OTP error:", err.message);
    return res.status(500).json({ message: "Không thể gửi mã OTP lúc này. Vui lòng thử lại sau." });
  }
});

router.post("/reset-password", async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const otp = String(req.body?.otp || "").trim();
    const newPassword = req.body?.newPassword;
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: "Email không hợp lệ" });
    }
    if (!/^\d{6}$/.test(otp)) {
      return res.status(400).json({ message: "Mã OTP phải gồm đúng 6 chữ số" });
    }
    if (typeof newPassword !== "string" || newPassword.length < 6) {
      return res.status(400).json({ message: "Mật khẩu mới phải có ít nhất 6 ký tự" });
    }

    const otpHash = hashResetOtp(email, otp);
    const user = await User.findOne({ email }).select(
      "+passwordResetOtpHash +passwordResetOtpExpiresAt +passwordResetOtpAttempts"
    );
    if (!user || !user.active || !user.passwordResetOtpHash ||
        !user.passwordResetOtpExpiresAt || user.passwordResetOtpExpiresAt <= new Date()) {
      return res.status(400).json({ message: "Mã OTP không hợp lệ hoặc đã hết hạn. Vui lòng yêu cầu mã mới." });
    }
    if ((user.passwordResetOtpAttempts || 0) >= OTP_MAX_ATTEMPTS) {
      user.passwordResetOtpHash = undefined;
      user.passwordResetOtpExpiresAt = undefined;
      user.passwordResetOtpAttempts = 0;
      user.passwordResetOtpSentAt = undefined;
      await user.save();
      return res.status(429).json({ message: "Bạn đã nhập sai OTP quá số lần cho phép. Vui lòng yêu cầu mã mới." });
    }

    const expected = Buffer.from(user.passwordResetOtpHash, "hex");
    const received = Buffer.from(otpHash, "hex");
    const validOtp = expected.length === received.length && crypto.timingSafeEqual(expected, received);
    if (!validOtp) {
      user.passwordResetOtpAttempts = (user.passwordResetOtpAttempts || 0) + 1;
      if (user.passwordResetOtpAttempts >= OTP_MAX_ATTEMPTS) {
        user.passwordResetOtpHash = undefined;
        user.passwordResetOtpExpiresAt = undefined;
        user.passwordResetOtpSentAt = undefined;
      }
      await user.save();
      const remaining = Math.max(0, OTP_MAX_ATTEMPTS - user.passwordResetOtpAttempts);
      return res.status(400).json({
        message: remaining
          ? `Mã OTP không chính xác. Bạn còn ${remaining} lần thử.`
          : "Bạn đã nhập sai OTP quá số lần cho phép. Vui lòng yêu cầu mã mới.",
      });
    }

    // Cập nhật mật khẩu và tiêu thụ OTP trong một thao tác MongoDB nguyên tử.
    // Điều kiện hash + hạn dùng ngăn OTP bị sử dụng hai lần trong các request đồng thời.
    const passwordHash = await bcrypt.hash(newPassword, 10);
    const updated = await User.findOneAndUpdate(
      {
        _id: user._id,
        passwordResetOtpHash: otpHash,
        passwordResetOtpExpiresAt: { $gt: new Date() },
        passwordResetOtpAttempts: { $lt: OTP_MAX_ATTEMPTS },
      },
      {
        $set: { password: passwordHash },
        $unset: {
          passwordResetOtpHash: 1,
          passwordResetOtpExpiresAt: 1,
          passwordResetOtpAttempts: 1,
          passwordResetOtpSentAt: 1,
        },
      },
      { new: true, runValidators: true }
    );
    if (!updated) {
      return res.status(400).json({ message: "Mã OTP không hợp lệ, đã hết hạn hoặc đã được sử dụng." });
    }
    return res.json({ message: "Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới." });
  } catch (err) {
    console.error("Reset password OTP error:", err.message);
    return res.status(400).json({ message: err.message || "Không thể đặt lại mật khẩu" });
  }
});

router.post("/login", async (req, res) => {
  try {
    const identifier = String(req.body?.phone || req.body?.identifier || req.body?.email || "").trim();
    const password = req.body?.password || "";
    const normalizedPhone = normalizeVietnamPhone(identifier);
    // Ưu tiên số điện thoại; giữ đăng nhập email cho tài khoản cũ chưa cập nhật số điện thoại.
    const user = identifier.includes("@")
      ? await User.findOne({ email: identifier.toLowerCase() })
      : await User.findOne({ phone: normalizedPhone });
    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({ message: "Số điện thoại hoặc mật khẩu không đúng" });
    }
    if (!user.active) return res.status(403).json({ message: "Tài khoản đã bị khóa" });
    res.json({ token: signToken(user), user });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get("/me", protect, (req, res) => res.json(req.user));

// Người dùng tự sửa tên và ảnh đại diện của mình
router.put("/profile", protect, async (req, res) => {
  try {
    const user = req.user;
    const { name, avatar } = req.body;
    const oldAvatar = user.avatar;

    if (name !== undefined) {
      const n = String(name).trim();
      if (!n) return res.status(400).json({ message: "Tên không được để trống" });
      user.name = n.slice(0, 60);
    }
    if (avatar !== undefined) {
      const a = String(avatar).trim();
      if (a && !/^(\/uploads\/[\w.-]+|https?:\/\/\S+)$/.test(a)) {
        return res.status(400).json({ message: "Đường dẫn ảnh không hợp lệ" });
      }
      user.avatar = a;
    }
    await user.save();
    if (oldAvatar && oldAvatar !== user.avatar) await releaseImage(oldAvatar);
    res.json(user);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Người dùng đổi số điện thoại; yêu cầu mật khẩu hiện tại nếu tài khoản có mật khẩu.
router.put("/profile/phone", protect, async (req, res) => {
  try {
    const phone = normalizeVietnamPhone(req.body?.phone);
    const currentPassword = String(req.body?.currentPassword || "");
    if (!isValidVietnamPhone(phone)) {
      return res.status(400).json({ message: "Số điện thoại không hợp lệ. Vui lòng nhập số điện thoại Việt Nam gồm 10 chữ số." });
    }
    if (phone === req.user.phone) {
      return res.status(400).json({ message: "Số điện thoại mới phải khác số hiện tại" });
    }
    if (!req.user.password) {
      return res.status(400).json({ message: "Tài khoản Google/Facebook chưa có mật khẩu. Vui lòng thiết lập mật khẩu trong mục Đổi mật khẩu trước khi đổi số điện thoại." });
    }
    if (!(await req.user.matchPassword(currentPassword))) {
      return res.status(400).json({ message: "Mật khẩu hiện tại không chính xác" });
    }
    if (await User.exists({ phone, _id: { $ne: req.user._id } })) {
      return res.status(409).json({ message: "Số điện thoại này đã được tài khoản khác sử dụng" });
    }
    req.user.phone = phone;
    await req.user.save();
    logActivity({ user: req.user }, "Người dùng đổi số điện thoại", "user", req.user._id, phone);
    return res.json(req.user);
  } catch (err) {
    if (err.code === 11000 && err.keyPattern?.phone) {
      return res.status(409).json({ message: "Số điện thoại này vừa được tài khoản khác sử dụng" });
    }
    return res.status(400).json({ message: err.message || "Không thể đổi số điện thoại" });
  }
});

// Yêu cầu đổi email: gửi OTP đến địa chỉ email mới để xác minh quyền sở hữu.
const emailChangeRequests = new Map();
const EMAIL_CHANGE_OTP_TTL_MS = 10 * 60 * 1000;
const EMAIL_CHANGE_RESEND_MS = 60 * 1000;
const EMAIL_CHANGE_MAX_ATTEMPTS = 5;

function hashEmailChangeOtp(userId, email, otp) {
  return crypto.createHmac("sha256", process.env.JWT_SECRET)
    .update(`email-change:${userId}:${email}:${otp}`)
    .digest("hex");
}

router.post("/profile/email/request", protect, async (req, res) => {
  try {
    const newEmail = String(req.body?.newEmail || "").trim().toLowerCase();
    const currentPassword = String(req.body?.currentPassword || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      return res.status(400).json({ message: "Vui lòng nhập địa chỉ email hợp lệ" });
    }
    if (newEmail === req.user.email) {
      return res.status(400).json({ message: "Email mới phải khác email hiện tại" });
    }
    if (req.user.password && !(await req.user.matchPassword(currentPassword))) {
      return res.status(400).json({ message: "Mật khẩu hiện tại không chính xác" });
    }
    if (await User.exists({ email: newEmail, _id: { $ne: req.user._id } })) {
      return res.status(409).json({ message: "Email này đã được sử dụng bởi tài khoản khác" });
    }

    const key = `${req.user._id}:${newEmail}`;
    const lastSent = emailChangeRequests.get(key) || 0;
    if (Date.now() - lastSent < EMAIL_CHANGE_RESEND_MS) {
      return res.status(429).json({ message: "Vui lòng đợi 1 phút trước khi gửi lại mã xác nhận" });
    }

    const user = await User.findById(req.user._id).select(
      "+pendingEmail +emailChangeOtpHash +emailChangeOtpExpiresAt +emailChangeOtpSentAt +emailChangeOtpAttempts"
    );
    if (user.emailChangeOtpSentAt && Date.now() - user.emailChangeOtpSentAt.getTime() < EMAIL_CHANGE_RESEND_MS) {
      return res.status(429).json({ message: "Vui lòng đợi 1 phút trước khi gửi lại mã xác nhận" });
    }

    const transporter = createMailTransport();
    if (!transporter && process.env.NODE_ENV === "production") {
      return res.status(503).json({ message: "Chức năng gửi email chưa được cấu hình" });
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    user.pendingEmail = newEmail;
    user.emailChangeOtpHash = hashEmailChangeOtp(user._id, newEmail, otp);
    user.emailChangeOtpExpiresAt = new Date(Date.now() + EMAIL_CHANGE_OTP_TTL_MS);
    user.emailChangeOtpSentAt = new Date();
    user.emailChangeOtpAttempts = 0;
    await user.save();
    emailChangeRequests.set(key, Date.now());

    try {
      if (transporter) {
        await transporter.sendMail({
          from: process.env.SMTP_FROM || process.env.SMTP_USER,
          to: newEmail,
          subject: "Mã xác nhận đổi email Book Manager",
          text: `Mã xác nhận đổi email Book Manager của bạn là: ${otp}. Mã có hiệu lực trong 10 phút. Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email.`,
          html: `<p>Mã xác nhận đổi email Book Manager của bạn:</p><p style="font-size:30px;font-weight:700;letter-spacing:8px">${otp}</p><p>Mã có hiệu lực trong <b>10 phút</b>.</p><p>Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email.</p>`,
        });
      } else {
        console.info(`[BOOK MANAGER DEV] Email change OTP for ${newEmail}: ${otp}`);
      }
    } catch (mailError) {
      user.pendingEmail = undefined;
      user.emailChangeOtpHash = undefined;
      user.emailChangeOtpExpiresAt = undefined;
      user.emailChangeOtpSentAt = undefined;
      user.emailChangeOtpAttempts = 0;
      await user.save();
      throw mailError;
    }
    return res.json({ message: `Mã xác nhận đã được gửi đến ${newEmail}. Mã có hiệu lực trong 10 phút.` });
  } catch (err) {
    console.error("Email change request error:", err.message);
    return res.status(500).json({ message: "Không thể gửi mã xác nhận. Vui lòng thử lại sau." });
  }
});

router.post("/profile/email/verify", protect, async (req, res) => {
  try {
    const otp = String(req.body?.otp || "").trim();
    if (!/^\d{6}$/.test(otp)) {
      return res.status(400).json({ message: "Mã xác nhận phải gồm đúng 6 chữ số" });
    }
    const user = await User.findById(req.user._id).select(
      "+pendingEmail +emailChangeOtpHash +emailChangeOtpExpiresAt +emailChangeOtpAttempts +emailChangeOtpSentAt"
    );
    if (!user.pendingEmail || !user.emailChangeOtpHash || !user.emailChangeOtpExpiresAt || user.emailChangeOtpExpiresAt <= new Date()) {
      return res.status(400).json({ message: "Mã xác nhận không hợp lệ hoặc đã hết hạn. Hãy yêu cầu mã mới." });
    }
    if ((user.emailChangeOtpAttempts || 0) >= EMAIL_CHANGE_MAX_ATTEMPTS) {
      user.pendingEmail = undefined;
      user.emailChangeOtpHash = undefined;
      user.emailChangeOtpExpiresAt = undefined;
      user.emailChangeOtpSentAt = undefined;
      user.emailChangeOtpAttempts = 0;
      await user.save();
      return res.status(429).json({ message: "Bạn đã nhập sai mã quá số lần cho phép. Hãy yêu cầu mã mới." });
    }

    const expected = Buffer.from(user.emailChangeOtpHash, "hex");
    const received = Buffer.from(hashEmailChangeOtp(user._id, user.pendingEmail, otp), "hex");
    const valid = expected.length === received.length && crypto.timingSafeEqual(expected, received);
    if (!valid) {
      user.emailChangeOtpAttempts = (user.emailChangeOtpAttempts || 0) + 1;
      await user.save();
      return res.status(400).json({ message: `Mã xác nhận không chính xác. Bạn còn ${Math.max(0, EMAIL_CHANGE_MAX_ATTEMPTS - user.emailChangeOtpAttempts)} lần thử.` });
    }

    const oldEmail = user.email;
    user.email = user.pendingEmail;
    user.pendingEmail = undefined;
    user.emailChangeOtpHash = undefined;
    user.emailChangeOtpExpiresAt = undefined;
    user.emailChangeOtpSentAt = undefined;
    user.emailChangeOtpAttempts = 0;
    await user.save();
    logActivity({ user: req.user }, "Người dùng đổi email", "user", user._id, `${oldEmail} → ${user.email}`);
    return res.json(user);
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: "Email này vừa được tài khoản khác sử dụng. Vui lòng chọn email khác." });
    return res.status(400).json({ message: err.message || "Không thể đổi email" });
  }
});

// Người dùng tự đổi mật khẩu. Tài khoản OAuth chưa có mật khẩu được phép thiết lập mật khẩu đầu tiên.
router.put("/password", protect, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof newPassword !== "string" || newPassword.length < 6) {
      return res.status(400).json({ message: "Mật khẩu mới phải có ít nhất 6 ký tự" });
    }
    if (req.user.password && !(await req.user.matchPassword(currentPassword || ""))) {
      return res.status(400).json({ message: "Mật khẩu hiện tại không chính xác" });
    }
    req.user.password = newPassword;
    await req.user.save();
    res.json({ message: "Đổi mật khẩu thành công" });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Người dùng tự xóa tài khoản. Chặn xóa khi còn sách đang mượn để bảo toàn trách nhiệm trả sách.
router.delete("/account", protect, async (req, res) => {
  try {
    const user = req.user;
    if (user.password) {
      if (!(await user.matchPassword(req.body?.currentPassword || ""))) {
        return res.status(400).json({ message: "Vui lòng nhập đúng mật khẩu hiện tại để xác nhận xóa tài khoản" });
      }
    } else if (String(req.body?.confirmEmail || "").trim().toLowerCase() !== user.email) {
      return res.status(400).json({ message: "Vui lòng nhập đúng email tài khoản để xác nhận xóa" });
    }

    if (user.role === "admin" && await User.countDocuments({ role: "admin", active: true }) <= 1) {
      return res.status(400).json({ message: "Không thể xóa tài khoản quản trị viên cuối cùng" });
    }

    const activeLoan = await Loan.exists({
      borrower: user._id,
      status: "borrowing",
      items: { $elemMatch: { status: "borrowed" } },
    });
    if (activeLoan) {
      return res.status(400).json({
        message: "Bạn còn sách chưa trả. Vui lòng trả hết sách đang mượn trước khi xóa tài khoản.",
      });
    }

    logActivity({ user }, "Người dùng tự xóa tài khoản", "user", user._id, user.email);
    await Review.deleteMany({ user: user._id });
    await Cart.deleteOne({ user: user._id });
    await User.deleteOne({ _id: user._id });
    if (user.avatar) await releaseImage(user.avatar);
    publishAdminEvent("users", { action: "account-deleted", userId: String(user._id), email: user.email });
    res.json({ message: "Tài khoản đã được xóa" });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// ---------- Đăng nhập mạng xã hội ----------
// Tìm tài khoản theo id của Google/Facebook; nếu chưa có thì liên kết theo email
// hoặc tạo tài khoản mới (luôn là vai trò "user").
async function findOrCreateSocialUser({ provider, providerId, email, name, avatar, emailVerified }) {
  const field = provider === "google" ? "googleId" : "facebookId";
  let user = await User.findOne({ [field]: providerId });

  if (!user && emailVerified) {
    user = await User.findOne({ email });
    if (user) {
      user[field] = providerId;
      if (!user.avatar && avatar) user.avatar = avatar;
      await user.save();
    }
  }
  if (!user) {
    user = await User.create({
      name: name || email.split("@")[0],
      email,
      [field]: providerId,
      avatar,
      role: "user",
    });
  }
  return user;
}

async function finishSocialLogin(res, profile) {
  try {
    const user = await findOrCreateSocialUser(profile);
    if (!user.active) return res.status(403).json({ message: "Tài khoản đã bị khóa" });
    res.json({ token: signToken(user), user });
  } catch (err) {
    const msg = err.code === 11000 ? "Email này đã thuộc về một tài khoản khác" : err.message;
    res.status(400).json({ message: msg });
  }
}

router.post("/google", async (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return res.status(503).json({ message: "Chưa cấu hình đăng nhập Google" });

  let payload;
  try {
    const ticket = await new OAuth2Client(clientId).verifyIdToken({
      idToken: req.body.credential,
      audience: clientId,
    });
    payload = ticket.getPayload();
  } catch {
    return res.status(401).json({ message: "Đăng nhập Google thất bại" });
  }

  await finishSocialLogin(res, {
    provider: "google",
    providerId: payload.sub,
    email: payload.email.toLowerCase(),
    name: payload.name,
    avatar: payload.picture,
    emailVerified: payload.email_verified,
  });
});

router.post("/facebook", async (req, res) => {
  const { FACEBOOK_APP_ID: appId, FACEBOOK_APP_SECRET: secret } = process.env;
  if (!appId || !secret) return res.status(503).json({ message: "Chưa cấu hình đăng nhập Facebook" });

  let me;
  try {
    const token = encodeURIComponent(req.body.accessToken || "");
    // 1) Xác minh token thật sự được cấp cho ứng dụng của bạn
    const debug = await (
      await fetch(`${GRAPH}/debug_token?input_token=${token}&access_token=${appId}|${secret}`)
    ).json();
    if (!debug.data?.is_valid || String(debug.data.app_id) !== String(appId)) throw new Error("invalid");
    // 2) Lấy thông tin hồ sơ
    me = await (await fetch(`${GRAPH}/me?fields=id,name,email,picture.type(large)&access_token=${token}`)).json();
    if (!me.id) throw new Error("no id");
  } catch {
    return res.status(401).json({ message: "Đăng nhập Facebook thất bại" });
  }

  await finishSocialLogin(res, {
    provider: "facebook",
    providerId: me.id,
    // Facebook có thể không trả email -> dùng email tạm
    email: me.email ? me.email.toLowerCase() : `fb_${me.id}@facebook.local`,
    name: me.name,
    avatar: me.picture?.data?.url,
    emailVerified: Boolean(me.email),
  });
});

export default router;
