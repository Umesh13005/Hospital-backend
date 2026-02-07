import dotenv from "dotenv";
dotenv.config();

import express from "express";
import cors from "cors";
import { connectDb } from "./db.js";

import authRoutes from "./routes/auth.js";
import doctorRoutes from "./routes/doctors.js";
import patientRoutes from "./routes/patients.js";
import appointmentRoutes from "./routes/appointments.js";

async function main() {
  if (!process.env.JWT_SECRET) {
    console.error("Missing JWT_SECRET. Add it to server/.env");
    process.exit(1);
  }

  await connectDb();

  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get("/", (req, res) => res.send("HMS API running. Try /health"));
  app.get("/health", (req, res) => res.json({ ok: true }));

  app.use("/api/auth", authRoutes);
  app.use("/api/doctors", doctorRoutes);
  app.use("/api/patients", patientRoutes);
  app.use("/api/appointments", appointmentRoutes);

  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  });

  const PORT = process.env.PORT || 5001;
  app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
