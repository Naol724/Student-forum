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
import { testConnection } from "./DB/dbconfig.js";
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
      // Allow non-browser tools (no Origin) and known frontends
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      // Allow Vercel preview deployments for this project
      if (/^https:\/\/.*\.vercel\.app$/i.test(origin)) {
        return callback(null, true);
      }
      // Local LAN / alternate host access during development
      if (
        /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})(:\d+)?$/i.test(
          origin
        )
      ) {
        return callback(null, true);
      }
      // Never throw — throwing turns into axios "Network Error" with no body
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
  res.json({
    message: "Evangadi Forum API is running",
    frontend: clientUrl,
    health: "/test",
  });
});

app.get("/test", (req, res) => {
  res.send("API is running");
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

async function startServer() {
  try {
    await testConnection();
    console.log("Supabase connected...");
  } catch (error) {
    const detail = error.message || error.cause?.code || error.code || error;
    console.log("Database connection failed:", detail);

    const projectRef = (() => {
      try {
        return new URL(process.env.SUPABASE_URL || "").hostname.split(".")[0];
      } catch {
        return "";
      }
    })();
    const sqlEditor = projectRef
      ? `https://supabase.com/dashboard/project/${projectRef}/sql/new`
      : "https://supabase.com/dashboard → SQL Editor";

    if (/tables are missing|PGRST205|schema cache/i.test(String(detail))) {
      console.log(`→ Open: ${sqlEditor}`);
      console.log(
        "→ Paste and Run the full contents of server/DB/supabase_schema.sql"
      );
      console.log("→ Then restart: npm run dev");
    } else if (
      /ENOTFOUND|fetch failed|does not resolve|Cannot reach SUPABASE/i.test(
        String(detail)
      )
    ) {
      console.log(
        "→ If you just created the project, wait 1–2 minutes, then restart."
      );
      console.log(
        "→ Confirm Settings → API Project URL matches SUPABASE_URL in server/.env"
      );
    } else {
      console.log(
        "Make sure SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are set,",
        "and run server/DB/supabase_schema.sql in the Supabase SQL Editor."
      );
    }
    process.exit(1);
  }

  const server = app.listen(PORT, "0.0.0.0");

  server.on("listening", () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Allowed frontend: ${clientUrl}`);
    console.log(
      getGoogleClientId()
        ? "Google login: configured"
        : "Google login: MISSING GOOGLE_CLIENT_ID (set it on Render Environment)"
    );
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
