// Bonjour Clem – porte d'entrée simple pour les Raccourcis iOS.
// Un raccourci n'a qu'à ouvrir une adresse, sans en-têtes ni JSON :
//   .../functions/v1/bc?k=CODE&pas=8432
//   .../functions/v1/bc?k=CODE&coucher=23:40&lever=07:20
//   .../functions/v1/bc?k=CODE&coucher=maintenant    (ou lever=maintenant)
//   .../functions/v1/bc?k=CODE&ecran=125            (minutes, ou 2h05)
//   .../functions/v1/bc?k=CODE&agenda=09:30 Réunion%0A19:30 Salle
//   .../functions/v1/bc?k=CODE&seance=salle          (ou natation)
//   .../functions/v1/bc?k=CODE&note=Rappeler le garage
//   .../functions/v1/bc?k=CODE&agenda=sync          (relit Google Agenda, 8 jours)
//   .../functions/v1/bc?k=CODE&voir=1                (résumé du jour, pour un widget)
// Le code d'accès est vérifié par la base à chaque appel.

import ICAL from "npm:ical.js@2";
import { expandAgenda } from "./agenda.js";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };

async function rpc(fn: string, body: Record<string, unknown>) {
  const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: KEY, Authorization: `Bearer ${KEY}` },
    body: JSON.stringify(body),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(/incorrect/.test(t) ? "Code d'accès incorrect" : t);
  return t ? JSON.parse(t) : null;
}

// « 8 432 », « 8432,6 » → 8433
const num = (s?: string) => {
  if (s == null || s === "") return null;
  const n = parseFloat(String(s).replace(/[\s\u00a0\u202f]/g, "").replace(",", "."));
  return isFinite(n) ? n : null;
};
// « 23:40 », « 23h40 », « 7:05 » → « 23:40 »
const hhmm = (s?: string) => {
  const m = String(s ?? "").match(/(\d{1,2})\s*[:h]\s*(\d{2})/);
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : null;
};
// « 125 », « 2h05 », « 2:05 » → minutes
const minutes = (s?: string) => {
  if (!s) return null;
  const m = String(s).match(/(\d+)\s*[:h]\s*(\d{1,2})/);
  return m ? +m[1] * 60 + +m[2] : num(s);
};
// Lignes « 09:30 Réunion d'équipe » → [{t, title}]
const events = (s: string) =>
  s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const t = hhmm(l);
    const title = t ? l.replace(/^\s*\d{1,2}\s*[:h]\s*\d{2}\s*[-–·]?\s*/, "") : l;
    return { t: t ?? "Jour", title: title || "Événement" };
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const u = new URL(req.url);
  const p: Record<string, string> = Object.fromEntries(u.searchParams);
  if (req.method === "POST") {
    try {
      const ct = req.headers.get("content-type") ?? "";
      Object.assign(p, ct.includes("json") ? await req.json() : Object.fromEntries(new URLSearchParams(await req.text())));
    } catch { /* corps vide */ }
  }
  const secret = p.k ?? p.code ?? "";
  try {
    if (p.voir) return Response.json(await rpc("bc_today", { p_secret: secret }), { headers: cors });
    const done: string[] = [];
    if (p.agenda === "sync") {
      const url = await rpc("bc_get_ical", { p_secret: secret });
      if (!url) throw new Error("Aucun lien Google Agenda enregistré");
      const r = await fetch(url);
      if (!r.ok) throw new Error(`Google Agenda inaccessible (${r.status})`);
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
      const days = expandAgenda(ICAL, await r.text(), today, 8);
      for (const [day, events] of Object.entries(days)) {
        await rpc("bc_patch_day", { p_secret: secret, p_date: day, p_patch: { events } });
      }
      delete p.agenda; done.push("agenda");
    }
    if (p.seance) { await rpc("bc_add_session", { p_secret: secret, p_type: p.seance }); done.push("séance"); }
    if (p.note) { await rpc("bc_add_todo", { p_secret: secret, p_text: p.note }); done.push("pense-bête"); }
    // « coucher=maintenant » ou « lever=maintenant » : l'heure est prise par le serveur
    for (const kind of ["coucher", "lever"]) {
      if (/^(maintenant|now)$/i.test(p[kind] ?? "")) {
        await rpc("bc_sleep_mark", { p_secret: secret, p_kind: kind }); done.push(kind); delete p[kind];
      }
    }
    const ing: Record<string, unknown> = { p_secret: secret };
    if (num(p.pas) != null) ing.p_steps = num(p.pas);
    if (hhmm(p.coucher) && hhmm(p.lever)) { ing.p_bed = hhmm(p.coucher); ing.p_wake = hhmm(p.lever); }
    if (minutes(p.ecran) != null) ing.p_screen_min = minutes(p.ecran);
    if (p.agenda != null) ing.p_events = events(p.agenda);
    if (p.date && /^\d{4}-\d{2}-\d{2}$/.test(p.date)) ing.p_date = p.date;
    if (Object.keys(ing).length > 1) { await rpc("bc_ingest", ing); done.push("données du jour"); }
    if (!done.length) await rpc("bc_today", { p_secret: secret }); // vérifie au moins le code
    return new Response(done.length ? `OK : ${done.join(", ")}` : "OK", { headers: { ...cors, "Content-Type": "text/plain; charset=utf-8" } });
  } catch (e) {
    return new Response(`Erreur : ${(e as Error).message}`, { status: 400, headers: { ...cors, "Content-Type": "text/plain; charset=utf-8" } });
  }
});
