import dns from "dns";
import mongoose from "mongoose";
import { getMongoUri } from "../config/env.js";

// Some Windows/ISP DNS servers break mongodb+srv (querySrv ECONNREFUSED).
// Prefer public resolvers + IPv4 locally. On Render, keep platform DNS unless unset.
try {
  dns.setDefaultResultOrder("ipv4first");
  if (!process.env.RENDER) {
    dns.setServers(["8.8.8.8", "1.1.1.1", "8.8.4.4"]);
  }
} catch {
  // ignore if the runtime disallows changing resolvers
}

let dbReady = false;
let lastDbError = "";

export function getDbStatus() {
  return {
    configured: Boolean(getMongoUri()),
    ready: dbReady && mongoose.connection.readyState === 1,
    provider: "mongodb",
    lastError: lastDbError || null,
  };
}

export function assertDbReady() {
  if (mongoose.connection.readyState === 1 && dbReady) return;
  const err = new Error(
    lastDbError ||
      "MongoDB is not connected yet. Check MONGODB_URI and Atlas Network Access (0.0.0.0/0)."
  );
  err.code = "DB_UNAVAILABLE";
  throw err;
}

async function connectWithUri(uri) {
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 15000,
    family: 4,
  });
  await mongoose.connection.db.admin().command({ ping: 1 });
}

export async function testConnection() {
  const uri = getMongoUri();
  if (!uri) {
    lastDbError =
      "Missing MONGODB_URI. Set it in server/.env and on Render (Environment).";
    dbReady = false;
    throw new Error(lastDbError);
  }

  if (uri.includes("<db_password>") || uri.includes("<PASSWORD>")) {
    lastDbError =
      "MONGODB_URI still contains <db_password>. Replace it with your real Atlas password (URL-encode special characters).";
    dbReady = false;
    throw new Error(lastDbError);
  }

  try {
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.db.admin().command({ ping: 1 });
      dbReady = true;
      lastDbError = "";
      return true;
    }

    // Drop a half-open connection before retrying
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect().catch(() => {});
    }

    await connectWithUri(uri);
    dbReady = true;
    lastDbError = "";
    return true;
  } catch (error) {
    dbReady = false;
    lastDbError = error.message || String(error);
    throw new Error(
      `Cannot connect to MongoDB Atlas: ${lastDbError}. ` +
        "Check MONGODB_URI, Atlas Network Access (allow 0.0.0.0/0), and database user password."
    );
  }
}

export default mongoose;
