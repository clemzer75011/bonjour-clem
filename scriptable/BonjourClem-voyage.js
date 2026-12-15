// Bonjour Clem – widget « Prochain voyage » pour l'app Scriptable (gratuite).
// Installation : Scriptable › + › colle ce script › remplace TON-CODE-D-ACCES par ton code.
// Sur l'écran d'accueil : widget Scriptable (petit ou moyen), « Script » = ce script.
// Toucher le widget ouvre l'onglet Voyages de Bonjour Clem.

const CONFIG = {
  url: 'https://dozmehuxxnapxjqhylex.supabase.co',
  key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRvem1laHV4eG5hcHhqcWh5bGV4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMzI2MjMsImV4cCI6MjExMjkwODYyM30.g2w1nZVypfE6zXKDUz6k-gpQqQmSJWQ5tSIV8fUK8LU',
  secret: 'TON-CODE-D-ACCES',
  app: 'https://clemzer75011.github.io/bonjour-clem/#voyages',
};
const ICO = { train: '🚆', avion: '✈️', hotel: '🏨', autre: '🎫' };
const LAB = { train: 'Train', avion: 'Avion', hotel: 'Hôtel', autre: 'Voyage' };

async function load() {
  const req = new Request(CONFIG.url + '/rest/v1/rpc/bc_today');
  req.method = 'POST';
  req.headers = { 'Content-Type': 'application/json', apikey: CONFIG.key, Authorization: 'Bearer ' + CONFIG.key };
  req.body = JSON.stringify({ p_secret: CONFIG.secret });
  return await req.loadJSON();
}
const parse = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const when = (k, today) => {
  const n = Math.round((parse(k) - parse(today)) / 864e5);
  return n <= 0 ? "Aujourd'hui" : n === 1 ? 'Demain' : 'Dans ' + n + ' jours';
};
const dateFr = k => parse(k).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });

function txt(stack, s, size, color, bold) {
  const t = stack.addText(s);
  t.font = bold ? Font.boldRoundedSystemFont(size) : Font.mediumRoundedSystemFont(size);
  t.textColor = color; t.lineLimit = 1; t.minimumScaleFactor = 0.6;
  return t;
}

async function build() {
  const w = new ListWidget();
  const g = new LinearGradient();
  g.colors = [new Color('#FF3D5A'), new Color('#FF6A1F'), new Color('#FFB224')];
  g.locations = [0, 0.5, 1];
  g.startPoint = new Point(0, 0); g.endPoint = new Point(1, 1);
  w.backgroundGradient = g;
  w.url = CONFIG.app;
  w.setPadding(14, 16, 14, 16);
  w.refreshAfterDate = new Date(Date.now() + 60 * 60 * 1000);
  const white = Color.white(), soft = new Color('#FFFFFF', 0.8);
  let t;
  try { t = await load(); } catch (e) { txt(w, 'Voyages', 13, soft); txt(w, 'Pas de connexion', 15, white, true); return w; }
  const today = t.date;
  const trips = (t.trips || []).filter(x => (x.end || x.date) >= today)
    .sort((a, b) => (a.date + (a.time || '99')).localeCompare(b.date + (b.time || '99')));
  const next = trips[0];
  txt(w, 'Prochain voyage', 12, soft);
  w.addSpacer(4);
  if (!next) { txt(w, 'Rien de prévu', 18, white, true); return w; }
  txt(w, (ICO[next.type] || '🎫') + ' ' + (next.title || LAB[next.type] || 'Voyage'), 18, white, true);
  w.addSpacer(2);
  txt(w, when(next.date, today), 26, white, true);
  txt(w, dateFr(next.date) + (next.time ? ' · ' + next.time : ''), 13, soft);
  if (next.ref && config.widgetFamily !== 'small') txt(w, 'Réf. ' + next.ref, 12, soft);
  if (trips.length > 1 && config.widgetFamily !== 'small') { w.addSpacer(); txt(w, '+ ' + (trips.length - 1) + ' autre' + (trips.length > 2 ? 's' : ''), 11, soft); }
  return w;
}

const widget = await build();
if (config.runsInWidget) Script.setWidget(widget); else await widget.presentMedium();
Script.complete();
