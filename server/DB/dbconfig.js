import { createClient } from "@supabase/supabase-js";
import ws from "ws";
import { assertSupabaseConfig } from "../config/env.js";

// Supabase Realtime needs WebSocket; Node 20 on Render does not provide it globally
if (typeof globalThis.WebSocket === "undefined") {
  globalThis.WebSocket = ws;
}

const { url, key } = assertSupabaseConfig();

const supabase = createClient(url, key, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

function isReachabilityError(error) {
  const text = [
    error?.message,
    error?.details,
    error?.hint,
    error?.cause?.code,
    error?.cause?.message,
    error?.code,
  ]
    .filter(Boolean)
    .join(" ");
  return /ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|fetch failed|network|UNABLE_TO_VERIFY_LEAF_SIGNATURE|certificate/i.test(
    text
  );
}

async function probeOnce() {
  try {
    return await supabase.from("users").select("userid").limit(1);
  } catch (err) {
    return { data: null, error: err };
  }
}

export async function testConnection() {
  const maxAttempts = 4;
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const { error } = await probeOnce();

    if (!error) return true;

    if (/schema cache|does not exist|PGRST205/i.test(error.message + error.code)) {
      throw new Error(
        "Supabase tables are missing. Open Supabase → SQL Editor, run server/DB/supabase_schema.sql, then restart the server."
      );
    }

    lastError = error;

    if (isReachabilityError(error) && attempt < maxAttempts) {
      const waitMs = attempt * 1000;
      console.log(
        `Supabase not reachable yet (attempt ${attempt}/${maxAttempts}), retrying in ${waitMs}ms...`
      );
      await new Promise((r) => setTimeout(r, waitMs));
      continue;
    }

    if (isReachabilityError(error)) {
      const cause = error?.cause?.code || error?.cause?.message || "";
      throw new Error(
        `Cannot reach SUPABASE_URL (${url})${cause ? ` [${cause}]` : ""}. ` +
          "If the project is new, wait 1–2 minutes. Otherwise check the URL/key in server/.env."
      );
    }

    throw error;
  }

  throw lastError;
}

export default supabase;
