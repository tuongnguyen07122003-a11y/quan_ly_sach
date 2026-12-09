import { Router } from "express";
import crypto from "crypto";
import Order from "../models/Order.js";
import Payment from "../models/Payment.js";
import { verifyVnpay } from "../utils/vnpay.js";
import { verifyMomo } from "../utils/momo.js";
import { deductStock } from "../utils/stock.js";

const router = Router();
const clientUrl = () => (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");

const VNPAY_MESSAGES = {
  "07": "Giao dịch đã được ghi nhận nhưng đang bị VNPay đánh dấu nghi ngờ. Vui lòng liên hệ quản trị viên để kiểm tra.",
  "09": "Thẻ/tài khoản chưa đăng ký dịch vụ Internet Banking.",
  "10": "Xác thực thông tin thẻ/tài khoản sai quá số lần cho phép.",
  "11": "Giao dịch đã hết thời gian chờ thanh toán.",
  "12": "Thẻ/tài khoản đã bị khóa.",
  "13": "Bạn nhập sai OTP. Vui lòng thử lại.",
  "24": "Bạn đã hủy giao dịch thanh toán.",
  "51": "Tài khoản không đủ số dư để thanh toán đơn hàng.",
  "65": "Tài khoản đã vượt hạn mức giao dịch trong ngày.",
  "75": "Ngân hàng đang bảo trì. Vui lòng thử lại sau.",
  "79": "Bạn nhập sai mật khẩu thanh toán quá số lần quy định.",
  "99": "Giao dịch không thành công do lỗi không xác định. Vui lòng thử lại."
};

async function settlePaidOrder(order, transactionNo) {
  if (order.status === "cancelled") {
    throw new Error("Đơn hàng đã bị hủy; cần kiểm tra và xử lý hoàn tiền thủ công");
  }
  if (order.status === "paid") return "already";

  // Stock utility claims the order atomically, so duplicate Return/IPN callbacks
  // cannot deduct inventory more than once.
  await deductStock(order);
  const updated = await Order.findOneAndUpdate(
    { _id: order._id, status: { $ne: "cancelled" } },
    {
      $set: {
        status: "paid",
        paidAt: order.paidAt || new Date(),
        transactionNo: transactionNo || order.transactionNo || ""
      }
    },
    { new: true }
  );
  if (!updated) throw new Error("Không thể cập nhật trạng thái đơn hàng");
  Object.assign(order, updated.toObject());
  return "done";
}

async function processVerifiedPayment({ provider, txnRef, amount, success, transactionNo, code, message }) {
  const payment = await Payment.findOne({ txnRef, provider });
  if (!payment) return { ok: false, reason: "not-found" };

  const order = await Order.findById(payment.order);
  if (!order) return { ok: false, reason: "not-found" };
  if (
    String(order.user) !== String(payment.user) ||
    order.paymentMethod !== provider ||
    Number(amount) !== Number(payment.amount) ||
    Number(amount) !== Number(order.total)
  ) {
    return { ok: false, reason: "invalid-amount-or-order", order };
  }

  if (success) {
    await Payment.updateOne(
      { _id: payment._id, status: { $ne: "success" } },
      {
        $set: {
          status: "success",
          transactionNo: transactionNo || "",
          resultCode: String(code ?? ""),
          message: String(message || "Thanh toán thành công"),
          paidAt: payment.paidAt || new Date(),
          lastCallbackAt: new Date()
        },
        $inc: { callbackCount: 1 }
      }
    );

    const latestPayment = await Payment.findById(payment._id);
    if (latestPayment?.status !== "success") {
      return { ok: false, reason: "payment-not-recorded", order };
    }
    const state = await settlePaidOrder(order, transactionNo);
    return { ok: true, success: true, already: state === "already", order };
  }

  // A delayed failure/cancel callback must never overwrite a successful payment.
  await Payment.updateOne(
    { _id: payment._id, status: { $ne: "success" } },
    {
      $set: {
        status: "failed",
        resultCode: String(code ?? ""),
        message: String(message || "Thanh toán thất bại"),
        lastCallbackAt: new Date()
      },
      $inc: { callbackCount: 1 }
    }
  );
  await Order.updateOne(
    { _id: order._id, status: "pending" },
    { $set: { status: "failed" } }
  );
  const latestPayment = await Payment.findById(payment._id).select("status message resultCode");
  const latestOrder = await Order.findById(order._id);
  return {
    ok: true,
    success: latestPayment?.status === "success" || latestOrder?.status === "paid",
    already: latestPayment?.status === "success" || latestOrder?.status === "paid",
    order: latestOrder || order,
    message: latestPayment?.message || message,
    code: latestPayment?.resultCode || code
  };
}

// ================= VNPay =================
async function processVnpay(query) {
  if (!verifyVnpay(query)) return { rsp: "97", message: "Invalid signature", success: false };
  if (String(query.vnp_TmnCode || "") !== String(process.env.VNP_TMN_CODE || "")) {
    return { rsp: "97", message: "Invalid merchant", success: false };
  }

  const txnRef = String(query.vnp_TxnRef || "");
  if (!txnRef) return { rsp: "01", message: "Missing transaction reference", success: false };

  const payment = await Payment.findOne({ txnRef, provider: "vnpay" });
  if (!payment) return { rsp: "01", message: "Payment not found", success: false };
  const rawAmount = Number(query.vnp_Amount);
  const amount = rawAmount / 100;
  if (!Number.isSafeInteger(rawAmount) || amount !== Number(payment.amount)) {
    return { rsp: "04", message: "Invalid amount", success: false };
  }

  const responseCode = String(query.vnp_ResponseCode || "");
  const transactionStatus = String(query.vnp_TransactionStatus || "");
  const success = responseCode === "00" && transactionStatus === "00";
  const message = success
    ? "Thanh toán VNPay thành công"
    : (VNPAY_MESSAGES[responseCode] || "Giao dịch VNPay thất bại. Vui lòng thử lại.");

  const result = await processVerifiedPayment({
    provider: "vnpay",
    txnRef,
    amount,
    success,
    transactionNo: String(query.vnp_TransactionNo || ""),
    code: responseCode,
    message
  });

  if (!result.ok) {
    const rsp = result.reason === "not-found" ? "01" : result.reason === "invalid-amount-or-order" ? "04" : "99";
    return { rsp, message: result.reason, success: false, order: result.order };
  }
  if (result.already) return { rsp: "02", message: "Order already confirmed", success: true, order: result.order };
  return { rsp: "00", message: "Confirm Success", success: result.success, order: result.order, code: responseCode };
}

router.get("/vnpay-return", async (req, res) => {
  try {
    const result = await processVnpay(req.query);
    const status = result.success ? "success" : result.order ? "pending" : "pending";
    const orderId = result.order?._id ? `&orderId=${encodeURIComponent(result.order._id)}` : "";
    res.redirect(`${clientUrl()}/payment-result?status=${status}${orderId}`);
  } catch (error) {
    console.error("VNPay return processing failed:", error.message);
    const txnRef = String(req.query.vnp_TxnRef || "");
    const payment = txnRef ? await Payment.findOne({ txnRef, provider: "vnpay" }).catch(() => null) : null;
    const orderId = payment?.order ? `&orderId=${encodeURIComponent(payment.order)}` : "";
    res.redirect(`${clientUrl()}/payment-result?status=pending${orderId}`);
  }
});

router.get("/vnpay-ipn", async (req, res) => {
  try {
    const result = await processVnpay(req.query);
    return res.status(200).json({ RspCode: result.rsp, Message: result.message });
  } catch (error) {
    console.error("VNPay IPN processing failed:", error.message);
    return res.status(200).json({ RspCode: "99", Message: "Unknown error" });
  }
});

// ================= MoMo =================
async function processMomo(data) {
  if (!verifyMomo(data)) return { ok: false, reason: "invalid-signature" };
  if (String(data.partnerCode || "") !== String(process.env.MOMO_PARTNER_CODE || "")) {
    return { ok: false, reason: "invalid-merchant" };
  }
  const txnRef = String(data.orderId || "");
  return processVerifiedPayment({
    provider: "momo",
    txnRef,
    amount: Number(data.amount),
    success: Number(data.resultCode) === 0,
    transactionNo: String(data.transId || ""),
    code: data.resultCode,
    message: Number(data.resultCode) === 0 ? "Thanh toán MoMo thành công" : String(data.message || "Thanh toán MoMo thất bại")
  });
}

function momoAck(data, resultCode = 0, message = "Success") {
  const responseTime = new Date(Date.now() + 7 * 60 * 60 * 1000)
    .toISOString().replace("T", " ").slice(0, 19);
  const extraData = String(data.extraData || "");
  const orderId = String(data.orderId || "");
  const requestId = String(data.requestId || "");
  const partnerCode = String(process.env.MOMO_PARTNER_CODE || "");
  const raw = `accessKey=${process.env.MOMO_ACCESS_KEY}&extraData=${extraData}&message=${message}` +
    `&orderId=${orderId}&partnerCode=${partnerCode}&requestId=${requestId}` +
    `&responseTime=${responseTime}&resultCode=${resultCode}`;
  const signature = crypto.createHmac("sha256", process.env.MOMO_SECRET_KEY).update(raw).digest("hex");
  return { partnerCode, requestId, orderId, resultCode, message, responseTime, extraData, signature };
}

router.get("/momo-return", async (req, res) => {
  try {
    const result = await processMomo(req.query);
    const status = result.ok && result.success ? "success" : "pending";
    const orderId = result.order?._id ? `&orderId=${encodeURIComponent(result.order._id)}` : "";
    res.redirect(`${clientUrl()}/payment-result?status=${status}${orderId}`);
  } catch (error) {
    console.error("MoMo return processing failed:", error.message);
    res.redirect(`${clientUrl()}/payment-result?status=pending`);
  }
});

router.post("/momo-ipn", async (req, res) => {
  try {
    const result = await processMomo(req.body || {});
    if (!result.ok) {
      const ack = await momoAck(req.body || {}, 1, "Payment notification rejected");
      return res.status(200).json(ack);
    }
    const ack = await momoAck(req.body || {}, 0, "Success");
    return res.status(200).json(ack);
  } catch (error) {
    console.error("MoMo IPN processing failed:", error.message);
    const ack = await momoAck(req.body || {}, 1, "Temporary processing error");
    return res.status(200).json(ack);
  }
});

export default router;
