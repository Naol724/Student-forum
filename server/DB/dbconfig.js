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

export async function testConnection() {
  const { error } = await supabase.from("users").select("userid").limit(1);
  if (error) {
    if (/schema cache|does not exist|PGRST205/i.test(error.message + error.code)) {
      throw new Error(
        "Supabase tables are missing. Open Supabase → SQL Editor, run server/DB/supabase_schema.sql, then restart the server."
      );
    }
    throw error;
  }
  return true;
}

export default supabase;
