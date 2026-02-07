import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { User } from "../models/User.js";
import { Doctor } from "../models/Doctor.js";
import { Patient } from "../models/Patient.js";

const router = Router();

function signToken(user) {
  return jwt.sign({ sub: String(user._id), role: user.role }, process.env.JWT_SECRET, { expiresIn: "7d" });
}

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

router.post("/bootstrap-admin", async (req, res) => {
  try {
    const already = await User.exists({ role: "admin" });
    if (already) return res.status(400).json({ message: "Admin already exists" });

    const { name, email, password } = req.body || {};
    if (!name || !email || !password) return res.status(400).json({ message: "Missing fields" });

    const normalizedEmail = normalizeEmail(email);
    const exists = await User.exists({ email: normalizedEmail });
    if (exists) return res.status(409).json({ message: "Email already used" });

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      passwordHash,
      role: "admin",
      phone: "",
    });

    return res.status(201).json({ token: signToken(user), role: user.role });
  } catch (err) {
    if (err && err.code === 11000) return res.status(409).json({ message: "Email already used" });
    console.error(err);
    return res.status(500).json({ message: "Server error" });
  }
});

router.post("/register", async (req, res) => {
  try {
    const { name, email, password, role } = req.body || {};
    if (!name || !email || !password || !role) return res.status(400).json({ message: "Missing fields" });
    if (!["patient", "doctor"].includes(role)) return res.status(400).json({ message: "Invalid role" });

    const normalizedEmail = normalizeEmail(email);
    const exists = await User.exists({ email: normalizedEmail });
    if (exists) return res.status(409).json({ message: "Email already used" });

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      passwordHash,
      role,
      phone: "",
    });

    try {
      if (role === "patient") {
        await Patient.create({ user: user._id, gender: "", address: "" });
      } else {
        await Doctor.create({
          user: user._id,
          specialty: "",
          department: "",
          licenseNo: "",
          workingHours: [],
        });
      }
    } catch (childErr) {
      await User.findByIdAndDelete(user._id);
      throw childErr;
    }

    return res.status(201).json({ token: signToken(user), role: user.role });
  } catch (err) {
    if (err && err.code === 11000) return res.status(409).json({ message: "Email already used" });
    console.error(err);
    return res.status(500).json({ message: "Server error" });
  }
});

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ message: "Missing email or password" });

    const normalizedEmail = normalizeEmail(email);
    const user = await User.findOne({ email: normalizedEmail }).lean();
    if (!user) return res.status(401).json({ message: "Invalid credentials" });

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) return res.status(401).json({ message: "Invalid credentials" });

    return res.json({ token: signToken(user), role: user.role });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Server error" });
  }
});

export default router;
