import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    "Missing SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY. " +
      "Locally: add them to server/.env. " +
      "On Render: Dashboard → your service → Environment → add both variables, then redeploy."
  );
}

const supabase = createClient(supabaseUrl, supabaseKey);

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
