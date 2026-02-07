import { Router } from "express";
import bcrypt from "bcryptjs";
import { Doctor } from "../models/Doctor.js";
import { User } from "../models/User.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();

const DAY_KEYS = new Set(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);
const TIME_RE = /^\d{2}:\d{2}$/;

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function parseMinutes(hhmm) {
  if (!TIME_RE.test(String(hhmm || ""))) return null;
  const [h, m] = String(hhmm).split(":").map(Number);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

function sanitizeWorkingHours(list) {
  if (!Array.isArray(list)) return null;
  const out = [];
  for (const w of list) {
    if (!w || !DAY_KEYS.has(w.day)) return null;
    const s = parseMinutes(w.start);
    const e = parseMinutes(w.end);
    if (s === null || e === null || e <= s) return null;
    out.push({ day: w.day, start: w.start, end: w.end });
  }
  return out;
}

router.get("/", requireAuth, async (req, res) => {
  try {
    const doctors = await Doctor.find()
      .sort({ createdAt: -1 })
      .populate("user", "name email phone role")
      .lean();
    return res.json(doctors);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Server error" });
  }
});

router.get("/me", requireAuth, requireRole("doctor"), async (req, res) => {
  try {
    const doctor = await Doctor.findOne({ user: req.user._id })
      .populate("user", "name email phone role")
      .lean();
    if (!doctor) return res.status(404).json({ message: "Doctor not found" });
    return res.json(doctor);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Server error" });
  }
});

router.patch("/me", requireAuth, requireRole("doctor"), async (req, res) => {
  try {
    const doctor = await Doctor.findOne({ user: req.user._id });
    if (!doctor) return res.status(404).json({ message: "Doctor not found" });

    const { specialty, department, licenseNo, workingHours } = req.body || {};

    if (typeof specialty === "string") doctor.specialty = specialty;
    if (typeof department === "string") doctor.department = department;
    if (typeof licenseNo === "string") doctor.licenseNo = licenseNo;

    if (workingHours !== undefined) {
      const cleaned = sanitizeWorkingHours(workingHours);
      if (!cleaned) return res.status(400).json({ message: "Invalid workingHours" });
      doctor.workingHours = cleaned;
    }

    await doctor.save();

    const out = await Doctor.findById(doctor._id).populate("user", "name email phone role").lean();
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
      role: "doctor",
      phone: phone || "",
    });

    const doctor = await Doctor.create({
      user: user._id,
      specialty: "",
      department: "",
      licenseNo: "",
      workingHours: [],
    });

    return res.status(201).json({ id: String(doctor._id) });
  } catch (err) {
    if (err && err.code === 11000) return res.status(409).json({ message: "Email already used" });
    console.error(err);
    return res.status(500).json({ message: "Server error" });
  }
});

export default router;
