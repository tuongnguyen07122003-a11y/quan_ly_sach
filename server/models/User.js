import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { isBcryptHash, plainEquals } from "../utils/passwordFormat.js";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    pendingEmail: { type: String, default: undefined, select: false },
    emailChangeOtpHash: { type: String, default: undefined, select: false },
    emailChangeOtpExpiresAt: { type: Date, default: undefined, select: false },
    emailChangeOtpSentAt: { type: Date, default: undefined, select: false },
    emailChangeOtpAttempts: { type: Number, default: 0, select: false },
    // Tài khoản đăng nhập bằng Google/Facebook không cần mật khẩu
    password: {
      type: String,
      minlength: 6,
      required: function () {
        return !this.googleId && !this.facebookId;
      },
    },
    googleId: { type: String, unique: true, sparse: true },
    facebookId: { type: String, unique: true, sparse: true },
    avatar: { type: String },
    phone: { type: String, trim: true, default: undefined },
    address: { type: String, trim: true, default: "" },
    role: { type: String, enum: ["user", "admin"], default: "user" },
    active: { type: Boolean, default: true },
    // OTP quên mật khẩu: chỉ lưu HMAC hash, không lưu mã OTP dạng rõ.
    passwordResetOtpHash: { type: String, default: undefined, select: false },
    passwordResetOtpExpiresAt: { type: Date, default: undefined, select: false },
    passwordResetOtpAttempts: { type: Number, default: 0, select: false },
    passwordResetOtpSentAt: { type: Date, default: undefined, select: false },
    // Giữ hai trường cũ để xóa dữ liệu reset-link khi nâng cấp từ bản trước.
    passwordResetTokenHash: { type: String, default: undefined, select: false },
    passwordResetExpiresAt: { type: Date, default: undefined, select: false },
  },
  { timestamps: true }
);

// Chỉ số điện thoại đã nhập mới tham gia unique index; tài khoản OAuth cũ chưa có số điện thoại vẫn hợp lệ.
userSchema.index(
  { phone: 1 },
  { unique: true, partialFilterExpression: { phone: { $type: "string", $gt: "" } } }
);

// Luôn mã hóa mật khẩu mới bằng bcrypt. Mật khẩu dạng chữ thường cũ vẫn được
// xác thực tương thích qua matchPassword và sẽ được mã hóa khi người dùng đổi mật khẩu.
userSchema.pre("save", async function (next) {
  if (!this.password || !this.isModified("password")) return next();
  if (isBcryptHash(this.password)) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

// Đọc được cả hai dạng: đã mã hóa (bcrypt) hoặc chữ thường
userSchema.methods.matchPassword = async function (plain) {
  if (!this.password) return false;
  if (isBcryptHash(this.password)) return bcrypt.compare(plain, this.password);
  return plainEquals(this.password, plain);
};

// Không bao giờ trả mật khẩu ra ngoài qua API
userSchema.set("toJSON", {
  transform: (doc, ret) => {
    delete ret.password;
    delete ret.__v;
    return ret;
  },
});

export default mongoose.model("User", userSchema);
