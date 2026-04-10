import { ensureSession } from "@/lib/supabase/auth";
import { supabase } from "@/lib/supabase/client";
import { CreateHuntInput, Hunt } from "./types";

function generateJoinCode(length = 6) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < length; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export async function createHunt(input: CreateHuntInput): Promise<Hunt> {
  await ensureSession();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = generateJoinCode();

    const { data, error } = await supabase
      .from("hunts")
      .insert({
        code,
        name: input.name,
        mode: "teams",
        timer_limit_seconds: input.timerLimitSeconds ?? null,
        host_user_id: input.hostUserId ?? null,
      })
      .select("*")
      .single<Hunt>();

    if (!error) return data;

    // Retry only for unique code collisions.
    if (!String(error.message).toLowerCase().includes("duplicate")) {
      throw error;
    }
  }

  throw new Error("Unable to generate a unique hunt code.");
}

export async function getHuntByCode(code: string): Promise<Hunt | null> {
  await ensureSession();

  const { data, error } = await supabase.from("hunts").select("*").eq("code", code.toUpperCase()).maybeSingle<Hunt>();
  if (error) throw error;
  return data;
}
