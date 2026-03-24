/**
 * MIPI POWER HOUSE — Node.js/Express Backend
 * ─────────────────────────────────────────────────────────────────────────
 * Entry point. Registers domain routes, shared middleware, and CSV loaders.
 * Add new domains by creating a file in /routes/ and registering it below.
 */

import express        from "express";
import cors           from "cors";
import dotenv         from "dotenv";
import { fileURLToPath } from "url";
import path           from "path";

import { initAllDataSources } from "./data/csvLoader.js";
import landscapeRouter        from "./routes/landscape.js";
import enrollmentRouter       from "./routes/enrollment.js";
import eligiblesRouter        from "./routes/eligibles.js";
import benefitsRouter         from "./routes/benefits.js";
import starsRouter            from "./routes/stars.js";
import formularyRouter        from "./routes/formulary.js";
import crosswalkRouter        from "./routes/crosswalk.js";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app       = express();
const PORT      = process.env.PORT || 4000;

/* ── Middleware ────────────────────────────────────────────────────────── */
app.use(cors({ origin: process.env.ALLOWED_ORIGIN || "http://localhost:3000" }));
app.use(express.json());

/* Request logger (dev only) */
app.use((req, _res, next) => {
  if (process.env.NODE_ENV !== "production") {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  }
  next();
});

/* ── Domain routes ─────────────────────────────────────────────────────── */
app.use("/api/query/landscape",   landscapeRouter);
app.use("/api/query/enrollment",  enrollmentRouter);
app.use("/api/query/eligibles",   eligiblesRouter);
app.use("/api/query/benefits",    benefitsRouter);
app.use("/api/query/stars",       starsRouter);
app.use("/api/query/formulary",   formularyRouter);
app.use("/api/query/crosswalk",   crosswalkRouter);

/* ── Health check ──────────────────────────────────────────────────────── */
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "MIPI POWER HOUSE API", timestamp: new Date() });
});

/* ── Error handler ─────────────────────────────────────────────────────── */
app.use((err, _req, res, _next) => {
  console.error("[ERROR]", err.message);
  res.status(500).json({ error: err.message || "Internal server error" });
});

/* ── Boot ──────────────────────────────────────────────────────────────── */
async function start() {
  try {
    console.log("Loading CSV data sources...");
    await initAllDataSources();
    app.listen(PORT, () => {
      console.log(`\n✅  MIPI POWER HOUSE API running at http://localhost:${PORT}`);
      console.log(`   Health: http://localhost:${PORT}/api/health\n`);
    });
  } catch (err) {
    console.error("Failed to start server:", err.message);
    process.exit(1);
  }
}

start();
