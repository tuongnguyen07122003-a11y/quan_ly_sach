import Book from "../models/Book.js";
import { publishAdminEvent } from "./realtime.js";

// Trừ tồn kho (chỉ trừ một lần cho mỗi đơn)
export async function deductStock(order) {
  if (order.stockDeducted) return;
  for (const it of order.items) {
    await Book.updateOne({ _id: it.book }, { $inc: { quantity: -it.quantity } });
  }
  order.stockDeducted = true;
  await order.save();
  publishAdminEvent("inventory", { bookIds: order.items.map((it) => String(it.book)), reason: "order-stock-deducted" });
}

// Hoàn lại tồn kho khi hủy đơn
export async function restoreStock(order) {
  if (!order.stockDeducted) return;
  for (const it of order.items) {
    await Book.updateOne({ _id: it.book }, { $inc: { quantity: it.quantity } });
  }
  order.stockDeducted = false;
  await order.save();
  publishAdminEvent("inventory", { bookIds: order.items.map((it) => String(it.book)), reason: "order-stock-restored" });
}
