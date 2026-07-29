import { createClient } from "@supabase/supabase-js";
import { assertSupabaseConfig } from "../config/env.js";

const { url, key } = assertSupabaseConfig();
const supabase = createClient(url, key);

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
