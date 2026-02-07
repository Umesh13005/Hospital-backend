import mongoose from "mongoose";

const workingHourSchema = new mongoose.Schema(
  {
    day: { type: String, required: true, enum: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] },
    start: { type: String, required: true }, // "HH:MM"
    end: { type: String, required: true },   // "HH:MM"
  },
  { _id: false }
);

const doctorSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
    specialty: { type: String, default: "" },
    department: { type: String, default: "" },
    licenseNo: { type: String, default: "" },
    workingHours: { type: [workingHourSchema], default: [] },
  },
  { timestamps: true }
);

export const Doctor = mongoose.model("Doctor", doctorSchema);
