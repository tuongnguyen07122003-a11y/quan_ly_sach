const BASE = "/api";
// Phiên đăng nhập được lưu riêng cho từng tab. sessionStorage không chia sẻ
// thay đổi giữa các tab cùng origin như localStorage.
const TOKEN_KEY = "bm_token";

// Xóa token cũ dùng chung từ các phiên bản trước để tránh tự động dùng chung
// tài khoản giữa các tab sau khi nâng cấp. Không chuyển token cũ sang sessionStorage.
try { localStorage.removeItem(TOKEN_KEY); } catch { /* storage có thể bị chặn */ }

export const getToken = () => {
  try { return sessionStorage.getItem(TOKEN_KEY); }
  catch { return null; }
};
export const setToken = (t) => {
  try {
    if (t) sessionStorage.setItem(TOKEN_KEY, t);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch { /* storage có thể bị chặn */ }
};

async function request(url, options = {}) {
  const token = getToken();
  const res = await fetch(BASE + url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "Có lỗi xảy ra");
  return data;
}

const post = (url, body) => request(url, { method: "POST", body: JSON.stringify(body) });
const put = (url, body) => request(url, { method: "PUT", body: JSON.stringify(body) });

// Sách
export const getBooks = (q = "", category = "") =>
  request(`/books?q=${encodeURIComponent(q)}&category=${encodeURIComponent(category)}`);
export const getBook = (id) => request(`/books/${id}`);
export const createBook = (b) => post("/books", b);
export const updateBook = (id, b) => put(`/books/${id}`, b);
export const deleteBook = (id) => request(`/books/${id}`, { method: "DELETE" });

// Xác thực
export const loginApi = (identifier, password) => post("/auth/login", { identifier, password });
export const forgotPasswordApi = (email) => post("/auth/forgot-password", { email });
export const resetPasswordApi = (email, otp, newPassword) => post("/auth/reset-password", { email, otp, newPassword });
export const registerApi = (data) => post("/auth/register", data);
export const googleLoginApi = (credential) => post("/auth/google", { credential });
export const facebookLoginApi = (accessToken) => post("/auth/facebook", { accessToken });
export const getMe = () => request("/auth/me");
export const changePasswordApi = (currentPassword, newPassword) => put("/auth/password", { currentPassword, newPassword });
export const deleteAccountApi = (data) => request("/auth/account", { method: "DELETE", body: JSON.stringify(data) });

// Người dùng (admin)
export const getUsers = (q = "") => request(`/users?q=${encodeURIComponent(q)}`);
export const updateUser = (id, changes) => put(`/users/${id}`, changes);
export const deleteUser = (id) => request(`/users/${id}`, { method: "DELETE" });

// Đơn hàng & thanh toán
export const createOrder = (data) => post("/orders", data);
export const getMyOrders = () => request("/orders/mine");
export const getPayUrl = (orderId, provider) => post(`/orders/${orderId}/${provider}`, {});
export const getOrderPaymentStatus = (orderId) => request(`/orders/${encodeURIComponent(orderId)}/payment-status`);
export const getAllOrders = () => request("/orders");
export const updateOrderStatus = (id, status) => put(`/orders/${id}/status`, { status });

// Tải ảnh lên (type: "book" chỉ admin, "avatar" mọi người dùng đã đăng nhập)
export async function uploadImage(file, type = "book") {
  const form = new FormData();
  form.append("image", file);
  const token = getToken();
  const res = await fetch(`${BASE}/uploads?type=${type}`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {}, // không tự đặt Content-Type để trình duyệt thêm boundary
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "Tải ảnh lên thất bại");
  return data; // { url }
}
export const updateProfileApi = (data) => put("/auth/profile", data);
export const changePhoneApi = (phone, currentPassword) => put("/auth/profile/phone", { phone, currentPassword });
export const requestEmailChangeApi = (newEmail, currentPassword) => post("/auth/profile/email/request", { newEmail, currentPassword });
export const verifyEmailChangeApi = (otp) => post("/auth/profile/email/verify", { otp });

// Giỏ hàng (lưu trên MongoDB cho người đã đăng nhập)
export const getCart = () => request("/cart");
export const saveCart = (items) => put("/cart", { items });
export const mergeCart = (items) => post("/cart/merge", { items });

// Thể loại
export const getCategories = () => request("/categories");
export const createCategory = (c) => post("/categories", c);
export const updateCategory = (id, c) => put(`/categories/${id}`, c);
export const deleteCategory = (id) => request(`/categories/${id}`, { method: "DELETE" });

// Đánh giá
export const getReviews = (bookId) => request(`/reviews/book/${bookId}`);
export const saveReview = (bookId, data) => post(`/reviews/book/${bookId}`, data);
export const deleteReview = (id) => request(`/reviews/${id}`, { method: "DELETE" });

// Giao dịch thanh toán & nhật ký (admin)
export const getTransactions = () => request("/transactions");
export const getLogs = (q = "") => request(`/logs?q=${encodeURIComponent(q)}`);

// Mượn trả sách
export const getLoanRules = () => request("/loans/rules");
export const getLoanStats = () => request("/loans/stats");
export const getLoanItems = (scope, q = "") => request(`/loans/items?scope=${scope}&q=${encodeURIComponent(q)}`);
export const getLoans = (status = "all", q = "") => request(`/loans?status=${status}&q=${encodeURIComponent(q)}`);
export const getMyLoans = () => request("/loans/mine");
export const getLoan = (id) => request(`/loans/${id}`);
export const createLoan = (data) => post("/loans", data);
export const createMyLoan = (bookId, quantity = 1, dates = {}) => post("/loans/mine", { bookId, quantity, ...dates });
export const resolveLoan = (id, items) => post(`/loans/${id}/resolve`, { items });
export const renewLoan = (id, days) => post(`/loans/${id}/renew`, days ? { days } : {});
export const cancelLoan = (id) => post(`/loans/${id}/cancel`, {});
export const setLoanFinePaid = (id, paid) => post(`/loans/${id}/fine`, { paid });

// Trang chủ quản trị
export const getAdminSummary = () => request("/admin/summary");
// Thêm vào client/src/api.js

export const getBooksPage = (q = "", category = "", page = 1, limit = 10) =>
  request(`/books?q=${encodeURIComponent(q)}&category=${encodeURIComponent(category)}&page=${page}&limit=${limit}`);

// Trợ lý AI Ollama
export const getAiStatus = () => request("/ai/status");
export const chatWithAi = (message, history = [], model = "") =>
  post("/ai/chat", { message, history, ...(model ? { model } : {}) });