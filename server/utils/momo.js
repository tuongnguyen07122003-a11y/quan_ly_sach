import crypto from "crypto";

export const momoConfigured = () => Boolean(
  process.env.MOMO_PARTNER_CODE &&
  process.env.MOMO_ACCESS_KEY &&
  process.env.MOMO_SECRET_KEY &&
  process.env.MOMO_ENDPOINT &&
  process.env.MOMO_REDIRECT_URL &&
  process.env.MOMO_IPN_URL
);

const hmac = (raw) => crypto.createHmac("sha256", process.env.MOMO_SECRET_KEY).update(raw, "utf8").digest("hex");

function safeEqualHex(a, b) {
  if (!/^[a-f0-9]{64}$/i.test(String(a || "")) || !/^[a-f0-9]{64}$/i.test(String(b || ""))) return false;
  const left = Buffer.from(String(a).toLowerCase(), "hex");
  const right = Buffer.from(String(b).toLowerCase(), "hex");
  return crypto.timingSafeEqual(left, right);
}

export async function createMomoPayment(order, txnRef) {
  const {
    MOMO_PARTNER_CODE: partnerCode,
    MOMO_ACCESS_KEY: accessKey,
    MOMO_ENDPOINT: endpoint,
    MOMO_REDIRECT_URL: redirectUrl,
    MOMO_IPN_URL: ipnUrl,
  } = process.env;

  const requestId = String(txnRef || `${order._id}${Date.now()}`);
  const orderId = requestId;
  const amount = Number(order.total);
  const orderInfo = `Thanh toan don hang ${order._id}`;
  const extraData = "";
  const requestType = "captureWallet";
  const rawSignature =
    `accessKey=${accessKey}&amount=${amount}&extraData=${extraData}&ipnUrl=${ipnUrl}` +
    `&orderId=${orderId}&orderInfo=${orderInfo}&partnerCode=${partnerCode}` +
    `&redirectUrl=${redirectUrl}&requestId=${requestId}&requestType=${requestType}`;

  const base = endpoint.replace(/\/$/, "");
  const response = await fetch(`${base}/v2/gateway/api/create`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=UTF-8" },
    body: JSON.stringify({
      partnerCode,
      partnerName: "Thu vien sach",
      storeId: "BookManager",
      requestId,
      amount,
      orderId,
      orderInfo,
      redirectUrl,
      ipnUrl,
      lang: "vi",
      requestType,
      autoCapture: true,
      extraData,
      signature: hmac(rawSignature),
    }),
    signal: AbortSignal.timeout(30000),
  });

  if (!response.ok) throw new Error(`MoMo trả về HTTP ${response.status}`);
  const data = await response.json();
  if (
    Number(data.resultCode) !== 0 ||
    !data.payUrl ||
    String(data.partnerCode) !== String(partnerCode) ||
    String(data.orderId) !== orderId ||
    String(data.requestId) !== requestId ||
    Number(data.amount) !== amount
  ) {
    throw new Error(`MoMo: ${data.message || "Phản hồi tạo giao dịch không hợp lệ"}`);
  }

  const payUrl = new URL(data.payUrl);
  if (payUrl.protocol !== "https:" || !/(^|\.)momo\.vn$/i.test(payUrl.hostname)) {
    throw new Error("MoMo trả về đường dẫn thanh toán không hợp lệ");
  }
  return payUrl.toString();
}

export function verifyMomo(data) {
  if (!data || typeof data !== "object" || Array.isArray(data) || typeof data.signature !== "string") return false;
  const field = (key) => (data[key] === undefined || data[key] === null ? "" : String(data[key]));
  const raw =
    `accessKey=${process.env.MOMO_ACCESS_KEY}&amount=${field("amount")}&extraData=${field("extraData")}` +
    `&message=${field("message")}&orderId=${field("orderId")}&orderInfo=${field("orderInfo")}` +
    `&orderType=${field("orderType")}&partnerCode=${field("partnerCode")}&payType=${field("payType")}` +
    `&requestId=${field("requestId")}&responseTime=${field("responseTime")}&resultCode=${field("resultCode")}` +
    `&transId=${field("transId")}`;
  return safeEqualHex(hmac(raw), data.signature);
}
