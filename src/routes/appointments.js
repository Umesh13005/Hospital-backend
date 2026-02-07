import { Router } from "express";
import { Appointment } from "../models/Appointment.js";
import { Doctor } from "../models/Doctor.js";
import { Patient } from "../models/Patient.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const TIME_RE = /^\d{2}:\d{2}$/;

function parseMinutes(hhmm) {
  if (!TIME_RE.test(String(hhmm || ""))) return null;
  const [h, m] = String(hhmm).split(":").map(Number);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

function checkWorkingHours(doctor, when) {
  const wh = Array.isArray(doctor.workingHours) ? doctor.workingHours : [];
  if (wh.length === 0) return { ok: false, message: "Doctor has not set working hours yet" };

  const key = DAY_KEYS[when.getDay()];
  const today = wh.find((w) => w && w.day === key);
  if (!today) return { ok: false, message: "Doctor is not available on that day" };

  const s = parseMinutes(today.start);
  const e = parseMinutes(today.end);
  if (s === null || e === null || e <= s) return { ok: false, message: "Doctor working hours invalid" };

  const whenMin = when.getHours() * 60 + when.getMinutes();
  if (whenMin < s || whenMin >= e) return { ok: false, message: "Doctor is not available at that time" };

  return { ok: true };
}

async function getPatientForUser(userId) {
  return Patient.findOne({ user: userId }).lean();
}

async function getDoctorForUser(userId) {
  return Doctor.findOne({ user: userId }).lean();
}

router.get("/", requireAuth, async (req, res) => {
  try {
    const filter = {};

    if (req.user.role === "patient") {
      const patient = await getPatientForUser(req.user._id);
      if (!patient) return res.status(404).json({ message: "Patient not found" });
      filter.patient = patient._id;
    }

    if (req.user.role === "doctor") {
      const doctor = await getDoctorForUser(req.user._id);
      if (!doctor) return res.status(404).json({ message: "Doctor not found" });
      filter.doctor = doctor._id;
    }

    const list = await Appointment.find(filter)
      .sort({ scheduledAt: 1 })
      .populate({ path: "patient", populate: { path: "user", select: "name email phone role" } })
      .populate({ path: "doctor", populate: { path: "user", select: "name email phone role" } })
      .lean();

    return res.json(list);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Server error" });
  }
});

router.post("/", requireAuth, async (req, res) => {
  try {
    const { patientId, doctorId, scheduledAt, reason } = req.body || {};
    if (!doctorId || !scheduledAt) return res.status(400).json({ message: "Missing fields" });
    if (req.user.role === "doctor") return res.status(403).json({ message: "Doctors cannot create appointments" });

    const when = new Date(scheduledAt);
    if (Number.isNaN(when.getTime())) return res.status(400).json({ message: "Invalid scheduledAt" });

    let patientRef = patientId;

    if (req.user.role === "patient") {
      const patient = await getPatientForUser(req.user._id);
      if (!patient) return res.status(404).json({ message: "Patient not found" });
      patientRef = patient._id;
    }

    if (req.user.role === "admin" && !patientRef) {
      return res.status(400).json({ message: "Missing patient" });
    }

    const doctor = await Doctor.findById(doctorId).lean();
    if (!doctor) return res.status(404).json({ message: "Doctor not found" });

    const availability = checkWorkingHours(doctor, when);
    if (!availability.ok) return res.status(400).json({ message: availability.message });

    const appt = await Appointment.create({
      patient: patientRef,
      doctor: doctorId,
      scheduledAt: when,
      reason: reason || "",
      status: "pending",
    });

    return res.status(201).json({ id: String(appt._id) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Server error" });
  }
});

router.patch("/:id", requireAuth, async (req, res) => {
  try {
    const { status, scheduledAt, reason } = req.body || {};
    const appt = await Appointment.findById(req.params.id);
    if (!appt) return res.status(404).json({ message: "Appointment not found" });

    if (req.user.role === "patient") {
      const patient = await getPatientForUser(req.user._id);
      if (!patient || String(appt.patient) !== String(patient._id)) return res.status(403).json({ message: "Forbidden" });
      if (appt.status === "completed") return res.status(400).json({ message: "Completed appointments cannot be changed" });
      if (status && status !== "cancelled") return res.status(400).json({ message: "Patients can only cancel" });
    }

    if (req.user.role === "doctor") {
      const doctor = await getDoctorForUser(req.user._id);
      if (!doctor || String(appt.doctor) !== String(doctor._id)) return res.status(403).json({ message: "Forbidden" });
      if (status && !["approved", "declined", "completed"].includes(status)) {
        return res.status(400).json({ message: "Invalid status for doctor" });
      }
    }

    if (status) appt.status = status;

    if (req.user.role === "admin") {
      if (scheduledAt) {
        const when = new Date(scheduledAt);
        if (Number.isNaN(when.getTime())) return res.status(400).json({ message: "Invalid scheduledAt" });

        const doctor = await Doctor.findById(appt.doctor).lean();
        if (!doctor) return res.status(404).json({ message: "Doctor not found" });

        const availability = checkWorkingHours(doctor, when);
        if (!availability.ok) return res.status(400).json({ message: availability.message });

        appt.scheduledAt = when;
      }
      if (reason !== undefined) appt.reason = reason;
    }

    await appt.save();
    return res.json({ message: "Updated" });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Server error" });
  }
});

export default router;
