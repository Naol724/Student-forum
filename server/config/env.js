import dotenv from "dotenv";

dotenv.config();

function pickEnv(...keys) {
  for (const key of keys) {
    const value = process.env[key]?.trim();
    if (value) return value;
  }
  return "";
}

export function getMongoUri() {
  return pickEnv("MONGODB_URI", "MONGO_URI", "DATABASE_URL");
}

export function getGoogleClientId() {
  return pickEnv(
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENTID",
    "Client_ID",
    "CLIENT_ID",
    "VITE_GOOGLE_CLIENT_ID"
  );
}

export function getGoogleClientSecret() {
  return pickEnv(
    "GOOGLE_CLIENT_SECRET",
    "GOOGLE_CLIENTSECRET",
    "Client_secret",
    "CLIENT_SECRET"
  );
}
