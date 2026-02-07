import mongoose from "mongoose";

const patientSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
    gender: { type: String, default: "" },
    address: { type: String, default: "" },
  },
  { timestamps: true }
);

export const Patient = mongoose.model("Patient", patientSchema);
