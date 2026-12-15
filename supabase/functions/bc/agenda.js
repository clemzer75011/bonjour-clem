// Lit un agenda au format iCal (adresse secrète Google Agenda) et renvoie,
// pour chaque jour de la période, la liste des événements { t, title, sub }.
// ICAL est passé en paramètre (bibliothèque ical.js) pour pouvoir tester hors Supabase.

const TZ = "Europe/Paris";
const fmtDay = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const fmtTime = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });
const dayKey = (d) => fmtDay.format(d);
const hm = (d) => fmtTime.format(d).replace(/\s/g, "");

// Jour local (YYYY-MM-DD) décalé de n jours
function addDays(key, n) {
  const d = new Date(key + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function expandAgenda(ICAL, text, startKey, nDays) {
  const keys = [...Array(nDays)].map((_, i) => addDays(startKey, i));
  const out = Object.fromEntries(keys.map((k) => [k, []]));
  const from = new Date(addDays(startKey, -1) + "T00:00:00Z").getTime();
  const to = new Date(addDays(startKey, nDays + 1) + "T00:00:00Z").getTime();

  const comp = new ICAL.Component(ICAL.parse(text));
  for (const tz of comp.getAllSubcomponents("vtimezone")) {
    try { ICAL.TimezoneService.register(tz); } catch { /* déjà connu */ }
  }

  const vevents = comp.getAllSubcomponents("vevent");
  const masters = new Map();
  const exceptions = [];
  for (const v of vevents) {
    const ev = new ICAL.Event(v);
    if (ev.isRecurrenceException()) exceptions.push(ev);
    else masters.set(ev.uid, ev);
  }
  for (const ex of exceptions) {
    const m = masters.get(ex.uid);
    if (m) m.relateException(ex);
    else masters.set(ex.uid + "#" + ex.recurrenceId, ex);
  }

  const add = (title, location, start, end, allDay) => {
    if (allDay) {
      // Événement « toute la journée » : chaque jour couvert (fin exclusive)
      let k = start.toString().slice(0, 10);
      const last = end ? end.toString().slice(0, 10) : addDays(k, 1);
      for (let i = 0; i < 60 && k < last; i++, k = addDays(k, 1)) {
        if (out[k]) out[k].push({ t: "Jour", title, sub: location || undefined });
      }
      return;
    }
    const s = start.toJSDate();
    const k = dayKey(s);
    if (!out[k]) return;
    const e = end ? end.toJSDate() : null;
    const sub = [e ? "jusqu'à " + hm(e) : "", location || ""].filter(Boolean).join(" · ");
    out[k].push({ t: hm(s), title, sub: sub || undefined });
  };

  for (const ev of masters.values()) {
    const v = ev.component;
    const status = String(v.getFirstPropertyValue("status") || "").toUpperCase();
    if (status === "CANCELLED") continue;
    const title = ev.summary || "Événement";
    const allDay = ev.startDate && ev.startDate.isDate;
    if (ev.isRecurring()) {
      const it = ev.iterator();
      let next, guard = 0;
      while ((next = it.next()) && guard++ < 5000) {
        const t = next.toJSDate().getTime();
        if (t > to) break;
        const det = ev.getOccurrenceDetails(next);
        const st = det.startDate.toJSDate().getTime();
        if (st < from || st > to) continue;
        const dv = det.item.component;
        if (String(dv.getFirstPropertyValue("status") || "").toUpperCase() === "CANCELLED") continue;
        add(det.item.summary || title, det.item.location, det.startDate, det.endDate, det.startDate.isDate);
      }
    } else {
      const st = ev.startDate.toJSDate().getTime();
      const en = ev.endDate ? ev.endDate.toJSDate().getTime() : st;
      if (en < from || st > to) continue;
      add(title, ev.location, ev.startDate, ev.endDate, allDay);
    }
  }
  for (const k of keys) out[k].sort((a, b) => (a.t === "Jour" ? "00" : a.t).localeCompare(b.t === "Jour" ? "00" : b.t));
  return out;
}
