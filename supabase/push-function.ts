// Supabase Edge Function, naam: push
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";

const env = (k: string) => Deno.env.get(k)!;
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
  const { data: { user } } = await db.auth.getUser(req.headers.get("Authorization")?.replace("Bearer ", "") ?? "");
  if (!user) return new Response("no", { status: 401, headers: cors });
  const { to, type } = await req.json();
  webpush.setVapidDetails(env("VAPID_SUBJECT"), env("VAPID_PUBLIC"), env("VAPID_PRIVATE"));
  const { data: subs } = await db.from("push_subs").select().eq("user_id", to);
  const { data: from } = await db.from("profiles").select("name").eq("id", user.id).single();
  const note = JSON.stringify({ title: "Whyapp", tag: user.id, body: (type === "call" ? "Incoming call: " : "New message: ") + from!.name });
  await Promise.all((subs ?? []).map((s) => webpush.sendNotification(s.sub, note, { TTL: type === "call" ? 45 : 86400, urgency: "high" })
    .catch((e) => e.statusCode === 410 && db.from("push_subs").delete().eq("endpoint", s.endpoint))));
  return new Response("ok", { headers: cors });
});
