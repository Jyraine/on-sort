// Connexion par e-mail seul, réservée aux adresses listées ci-dessous (et membres du duo).
// Renvoie un jeton à usage unique que l'app échange contre une session (verifyOtp).
const SANS_MDP = ["laura.mag04@gmail.com"];
const SB = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let email = "";
  try { email = String((await req.json()).email || "").trim().toLowerCase(); } catch { return json({ error: "bad" }, 400); }
  if (!SANS_MDP.includes(email)) return json({ error: "password" }, 403);
  const h = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
  const m = await fetch(`${SB}/rest/v1/members?select=email&email=ilike.${encodeURIComponent(email)}`, { headers: h });
  const rows = m.ok ? await m.json() : [];
  if (!rows.length) return json({ error: "member" }, 403);
  const r = await fetch(`${SB}/auth/v1/admin/generate_link`, { method: "POST", headers: h, body: JSON.stringify({ type: "magiclink", email }) });
  const d = await r.json().catch(() => ({}));
  const token_hash = d.hashed_token ?? d.properties?.hashed_token;
  if (!r.ok || !token_hash) return json({ error: "link" }, 500);
  return json({ token_hash });
});
