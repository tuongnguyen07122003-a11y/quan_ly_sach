import Book from "../models/Book.js";
import Order from "../models/Order.js";
import { publishAdminEvent } from "./realtime.js";

// Claim stock deduction atomically so duplicate IPN/Return callbacks cannot
// decrement inventory more than once for the same order.
export async function deductStock(order) {
  const claimed = await Order.findOneAndUpdate(
    { _id: order._id, stockDeducted: { $ne: true } },
    { $set: { stockDeducted: true } },
    { new: true }
  );

  if (!claimed) {
    const current = await Order.findById(order._id).select("stockDeducted");
    if (current?.stockDeducted) {
      order.stockDeducted = true;
      return;
    }
    throw new Error("Không thể khóa tồn kho cho đơn hàng");
  }

  const decremented = [];
  try {
    for (const item of claimed.items) {
      const result = await Book.updateOne(
        { _id: item.book, quantity: { $gte: item.quantity } },
        { $inc: { quantity: -item.quantity } }
      );
      if (result.modifiedCount !== 1) {
        throw new Error(`Sách \"${item.title}\" không còn đủ số lượng tồn kho`);
      }
      decremented.push(item);
    }
    order.stockDeducted = true;
    publishAdminEvent("inventory", {
      bookIds: claimed.items.map((item) => String(item.book)),
      reason: "order-stock-deducted",
    });
  } catch (error) {
    for (const item of decremented) {
      await Book.updateOne({ _id: item.book }, { $inc: { quantity: item.quantity } });
    }
    await Order.updateOne({ _id: order._id, stockDeducted: true }, { $set: { stockDeducted: false } });
    order.stockDeducted = false;
    throw error;
  }
}

// Claim restoration atomically to avoid adding stock more than once.
export async function restoreStock(order) {
  const claimed = await Order.findOneAndUpdate(
    { _id: order._id, stockDeducted: true },
    { $set: { stockDeducted: false } },
    { new: true }
  );
  if (!claimed) {
    order.stockDeducted = false;
    return;
  }

  const restored = [];
  try {
    for (const item of claimed.items) {
      await Book.updateOne({ _id: item.book }, { $inc: { quantity: item.quantity } });
      restored.push(item);
    }
    order.stockDeducted = false;
    publishAdminEvent("inventory", {
      bookIds: claimed.items.map((item) => String(item.book)),
      reason: "order-stock-restored",
    });
  } catch (error) {
    for (const item of restored) {
      await Book.updateOne({ _id: item.book }, { $inc: { quantity: -item.quantity } });
    }
    await Order.updateOne({ _id: order._id, stockDeducted: false }, { $set: { stockDeducted: true } });
    order.stockDeducted = true;
    throw error;
  }
}
