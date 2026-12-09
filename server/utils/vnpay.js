import crypto from "crypto";

export const vnpayConfigured = () => Boolean(
  process.env.VNP_TMN_CODE &&
  process.env.VNP_HASH_SECRET &&
  process.env.VNP_URL &&
  process.env.VNP_RETURN_URL
);

const toQuery = (obj) => Object.keys(obj).map((key) => `${key}=${obj[key]}`).join("&");

function sortObject(obj) {
  const sorted = {};
  for (const key of Object.keys(obj).sort()) {
    if (obj[key] !== undefined && obj[key] !== null && obj[key] !== "") {
      sorted[key] = encodeURIComponent(String(obj[key])).replace(/%20/g, "+");
    }
  }
  return sorted;
}

function sign(params) {
  const signData = toQuery(sortObject(params));
  return crypto.createHmac("sha512", process.env.VNP_HASH_SECRET)
    .update(signData, "utf8")
    .digest("hex");
}

function safeEqualHex(a, b) {
  if (!/^[a-f0-9]+$/i.test(String(a)) || !/^[a-f0-9]+$/i.test(String(b))) return false;
  const left = Buffer.from(String(a).toLowerCase(), "hex");
  const right = Buffer.from(String(b).toLowerCase(), "hex");
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function vnDate(date = new Date()) {
  return new Date(date.getTime() + 7 * 60 * 60 * 1000)
    .toISOString().replace(/[-:T.]/g, "").slice(0, 14);
}

export function buildPaymentUrl({ order, ipAddr, txnRef }) {
  const params = {
    vnp_Version: "2.1.0",
    vnp_Command: "pay",
    vnp_TmnCode: process.env.VNP_TMN_CODE,
    vnp_Amount: Number(order.total) * 100,
    vnp_CreateDate: vnDate(),
    vnp_ExpireDate: vnDate(new Date(Date.now() + 15 * 60 * 1000)),
    vnp_CurrCode: "VND",
    vnp_IpAddr: ipAddr,
    vnp_Locale: "vn",
    vnp_OrderInfo: `Thanh toan don hang ${order._id}`,
    vnp_OrderType: "other",
    vnp_ReturnUrl: process.env.VNP_RETURN_URL,
    vnp_TxnRef: String(txnRef || `${order._id}${Date.now()}`),
  };
  const sorted = sortObject(params);
  sorted.vnp_SecureHash = sign(params);
  return `${process.env.VNP_URL}?${toQuery(sorted)}`;
}

export function verifyVnpay(query) {
  if (!query || typeof query !== "object" || Array.isArray(query)) return false;
  const secureHash = query.vnp_SecureHash;
  if (typeof secureHash !== "string" || !secureHash) return false;
  const fields = Object.fromEntries(
    Object.entries(query).filter(([key, value]) =>
      key.startsWith("vnp_") && !["vnp_SecureHash", "vnp_SecureHashType"].includes(key) &&
      typeof value === "string"
    )
  );
  return safeEqualHex(sign(fields), secureHash);
}
