// Lit une page (site, billetterie, réel Instagram…) et renvoie ses infos : titre, description, image, dates, lieu.
// Réservé aux membres de On sort ? (vérifié avec le jeton de connexion).
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

function dec(s: string) {
  return s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
}
function meta(h: string, k: string) {
  const re = new RegExp(`<meta[^>]+(?:property|name)\\s*=\\s*["']${k}["'][^>]*>`, "i");
  const m = h.match(re);
  if (!m) return "";
  const c = m[0].match(/content\s*=\s*"([^"]*)"/i) || m[0].match(/content\s*=\s*'([^']*)'/i);
  return c ? dec(c[1]).trim() : "";
}
function flat(x: any, out: any[] = []) {
  if (Array.isArray(x)) x.forEach((y) => flat(y, out));
  else if (x && typeof x === "object") { out.push(x); if (x["@graph"]) flat(x["@graph"], out); }
  return out;
}
const T = (o: any) => [].concat(o?.["@type"] || []).join(" ");
const str = (v: any) => (typeof v === "string" ? v : Array.isArray(v) ? str(v[0]) : v?.url || v?.name || "");

function privateHost(h: string) {
  return /^(localhost|0\.|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1|\[?f[cd])/i.test(h) || !h.includes(".");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const auth = req.headers.get("Authorization") || "";
  const SB = Deno.env.get("SUPABASE_URL"), ANON = req.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY");
  try {
    const r = await fetch(`${SB}/rest/v1/members?select=email&limit=1`, { headers: { apikey: ANON!, Authorization: auth } });
    const m = r.ok ? await r.json() : [];
    if (!Array.isArray(m) || !m.length) return json({ error: "Réservé aux membres" }, 403);
  } catch { return json({ error: "Vérification impossible" }, 403); }

  let url = "";
  try { url = String((await req.json()).url || "").trim(); } catch { /* vide */ }
  let u: URL;
  try { u = new URL(url); } catch { return json({ error: "Lien invalide" }, 400); }
  if (!/^https?:$/.test(u.protocol) || privateHost(u.hostname)) return json({ error: "Lien non pris en charge" }, 400);

  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), 9000);
  let html = "", final = u.href;
  try {
    const r = await fetch(u.href, {
      signal: ctl.signal, redirect: "follow",
      headers: {
        "User-Agent": "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "fr-FR,fr;q=0.9",
      },
    });
    final = r.url || u.href;
    const reader = r.body?.getReader();
    const chunks: Uint8Array[] = []; let n = 0;
    while (reader) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); n += value.length; if (n > 1_500_000) { reader.cancel(); break; } }
    const all = new Uint8Array(n); let o = 0; for (const c of chunks) { all.set(c.subarray(0, Math.min(c.length, n - o)), o); o += c.length; if (o >= n) break; }
    html = new TextDecoder().decode(all);
  } catch { clearTimeout(tm); return json({ error: "Page injoignable" }, 502); }
  clearTimeout(tm);

  const out: Record<string, string> = {
    url: final,
    title: meta(html, "og:title") || meta(html, "twitter:title") || dec((html.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1] || "").trim(),
    desc: meta(html, "og:description") || meta(html, "description") || meta(html, "twitter:description"),
    img: meta(html, "og:image") || meta(html, "og:image:url") || meta(html, "twitter:image"),
    site: meta(html, "og:site_name"),
    start: "", end: "", venue: "", city: "", address: "", type: "", price: "",
  };
  // Données structurées (événements, restaurants, films…)
  const blocks = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)];
  const objs: any[] = [];
  for (const b of blocks) { try { flat(JSON.parse(b[1].trim()), objs); } catch { /* ignoré */ } }
  const ev = objs.find((o) => /Event/.test(T(o))) || objs.find((o) => /Restaurant|FoodEstablishment|CafeOrCoffeeShop|Bakery|LocalBusiness|Museum|Movie/.test(T(o)));
  if (ev) {
    out.type = T(ev);
    if (ev.name && !out.title) out.title = str(ev.name);
    if (ev.startDate) out.start = String(ev.startDate).slice(0, 10);
    if (ev.endDate) out.end = String(ev.endDate).slice(0, 10);
    const loc = [].concat(ev.location || [])[0] as any || (/Event/.test(out.type) ? null : ev);
    const ad = loc?.address || ev.address;
    if (loc?.name && loc !== ev) out.venue = str(loc.name);
    if (ad) { out.city = typeof ad === "string" ? "" : str(ad.addressLocality); out.address = typeof ad === "string" ? ad : [ad.streetAddress, ad.postalCode, ad.addressLocality].filter(Boolean).join(" "); }
    if (!out.img && ev.image) out.img = str(ev.image);
    const of = [].concat(ev.offers || [])[0] as any;
    if (of?.price) out.price = `${of.price} ${of.priceCurrency === "EUR" || !of.priceCurrency ? "€" : of.priceCurrency}`;
    if (ev.description && out.desc.length < 40) out.desc = dec(str(ev.description));
  }
  if (out.img && !/^https?:/.test(out.img)) { try { out.img = new URL(out.img, final).href; } catch { out.img = ""; } }
  return json(out);
});
