import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    provider: { type: String, enum: ["vnpay", "momo"], required: true },
    txnRef: { type: String, required: true, unique: true, trim: true },
    amount: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ["initiated", "success", "failed"], default: "initiated", index: true },
    transactionNo: String,
    resultCode: String,
    message: String,
    paidAt: Date,
    lastCallbackAt: Date,
    callbackCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

paymentSchema.index({ order: 1, createdAt: -1 });

export default mongoose.model("Payment", paymentSchema);
