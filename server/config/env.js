import dotenv from "dotenv";

dotenv.config();

function pickEnv(...keys) {
  for (const key of keys) {
    const value = process.env[key]?.trim();
    if (value) return value;
  }
  return "";
}

export function getSupabaseConfig() {
  const url = pickEnv("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL");
  const key = pickEnv(
    "SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_ANON_KEY",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"
  );

  return { url, key };
}

export function assertSupabaseConfig() {
  const { url, key } = getSupabaseConfig();
  const missing = [];
  if (!url) missing.push("SUPABASE_URL");
  if (!key) missing.push("SUPABASE_PUBLISHABLE_KEY");

  if (missing.length === 0) return { url, key };

  const isRender = Boolean(process.env.RENDER);
  const hint = isRender
    ? "Render → your Web Service → Environment → Add Environment Variable → Save (redeploy). Names must match exactly."
    : "Add them to server/.env locally.";

  const related = Object.keys(process.env)
    .filter((k) => /SUPABASE|JWT|GROQ|CLIENT/i.test(k))
    .sort();

  console.error(
    `[config] Missing: ${missing.join(", ")}. ${hint}\n` +
      `[config] Env keys currently visible (names only): ${related.join(", ") || "(none)"}`
  );

  throw new Error(`Missing required env: ${missing.join(", ")}`);
}
