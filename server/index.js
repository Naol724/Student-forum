import dotenv from "dotenv";
dotenv.config();
import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import multer from "multer";
import answerRoutes from "./routes/answerRoute.js";
import userRoutes from "./routes/userRoutes.js";
import questionRoutes from "./routes/questionRoute.js";
import chatRoutes from "./routes/chatRoutes.js";
import { testConnection, getDbStatus } from "./DB/dbconfig.js";
import authMiddleware from "./middleware/authMiddleware.js";
import { getGoogleClientId } from "./config/env.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

const clientUrl = (process.env.CLIENT_URL || "http://localhost:5173").replace(
  /\/$/,
  ""
);

const allowedOrigins = [
  clientUrl,
  "http://localhost:5173",
  "http://127.0.0.1:5173",
].filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      if (/^https:\/\/.*\.vercel\.app$/i.test(origin)) {
        return callback(null, true);
      }
      if (
        /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})(:\d+)?$/i.test(
          origin
        )
      ) {
        return callback(null, true);
      }
      console.warn(`CORS blocked for origin: ${origin}`);
      return callback(null, false);
    },
    credentials: true,
  })
);

app.use(express.json());
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

const PORT = process.env.PORT || 5500;

app.get("/", (req, res) => {
  const db = getDbStatus();
  res.json({
    message: "Evangadi Forum API is running",
    frontend: clientUrl,
    health: "/health",
    database: db.ready ? "connected" : "unavailable",
    provider: "mongodb",
  });
});

app.get("/test", (req, res) => {
  res.send("API is running");
});

app.get("/health", (req, res) => {
  const db = getDbStatus();
  res.status(db.ready ? 200 : 503).json({
    ok: db.ready,
    database: db,
    google: Boolean(getGoogleClientId()),
    clientUrl,
  });
});

app.use("/api/question", authMiddleware, questionRoutes);
app.use("/api/user", userRoutes);
app.use("/api/chat", authMiddleware, chatRoutes);
app.use("/api/answer", authMiddleware, answerRoutes);

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError || err.message?.includes("image")) {
    return res.status(400).json({ message: err.message });
  }
  console.error(err);
  return res.status(500).json({ message: err.message || "Server error" });
});

function logDbFailure(error) {
  console.log("Database connection failed:", error.message || error);
  console.log(
    "→ Set MONGODB_URI in server/.env and on Render → Environment (replace <db_password> with your Atlas password)."
  );
  console.log(
    "→ Atlas → Network Access → allow 0.0.0.0/0 (or Render outbound IPs)."
  );
}

async function connectDatabaseWithRetry() {
  try {
    await testConnection();
    console.log("MongoDB Atlas connected...");
    return;
  } catch (error) {
    logDbFailure(error);
  }

  const retryMs = 30_000;
  setInterval(async () => {
    if (getDbStatus().ready) return;
    try {
      await testConnection();
      console.log("MongoDB Atlas connected (retry)...");
    } catch (error) {
      console.log(
        "Database still unavailable:",
        error.message || error.code || error
      );
    }
  }, retryMs).unref?.();
}

async function startServer() {
  const server = app.listen(PORT, "0.0.0.0");

  server.on("listening", () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Allowed frontend: ${clientUrl}`);
    console.log(
      getGoogleClientId()
        ? "Google login: configured"
        : "Google login: MISSING GOOGLE_CLIENT_ID (set it on Render Environment)"
    );
    connectDatabaseWithRetry();
  });

  server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      console.error(
        `Port ${PORT} is already in use.\n` +
          `Close the other Node process first, then run npm start again.`
      );
    } else {
      console.error("Server failed to start:", err.message);
    }
    process.exit(1);
  });
}

startServer();
