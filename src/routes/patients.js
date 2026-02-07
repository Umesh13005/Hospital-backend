import { Router } from "express";
import bcrypt from "bcryptjs";
import { Patient } from "../models/Patient.js";
import { User } from "../models/User.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

router.get("/", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    const patients = await Patient.find()
      .sort({ createdAt: -1 })
      .populate("user", "name email phone role")
      .lean();
    return res.json(patients);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Server error" });
  }
});

router.get("/me", requireAuth, requireRole("patient"), async (req, res) => {
  try {
    const patient = await Patient.findOne({ user: req.user._id }).populate("user", "name email phone role").lean();
    if (!patient) return res.status(404).json({ message: "Patient not found" });
    return res.json(patient);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Server error" });
  }
});

router.patch("/me", requireAuth, requireRole("patient"), async (req, res) => {
  try {
    const patient = await Patient.findOne({ user: req.user._id });
    if (!patient) return res.status(404).json({ message: "Patient not found" });

    const { gender, address } = req.body || {};
    if (typeof gender === "string") patient.gender = gender;
    if (typeof address === "string") patient.address = address;

    await patient.save();

    const out = await Patient.findById(patient._id).populate("user", "name email phone role").lean();
    return res.json(out);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Server error" });
  }
});

router.post("/", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    const { name, email, password, phone } = req.body || {};
    if (!name || !email || !password) return res.status(400).json({ message: "Missing fields" });

    const normalizedEmail = normalizeEmail(email);
    const exists = await User.exists({ email: normalizedEmail });
    if (exists) return res.status(409).json({ message: "Email already used" });

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      passwordHash,
      role: "patient",
      phone: phone || "",
    });

    const patient = await Patient.create({ user: user._id, gender: "", address: "" });

    return res.status(201).json({ id: String(patient._id) });
  } catch (err) {
    if (err && err.code === 11000) return res.status(409).json({ message: "Email already used" });
    console.error(err);
    return res.status(500).json({ message: "Server error" });
  }
});

export default router;
