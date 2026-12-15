// Bonjour Clem – widget d'écran d'accueil pour l'app Scriptable (gratuite).
// Installation : Scriptable › + › colle ce script › remplace TON-CODE-D-ACCES par ton code.
// Puis sur l'écran d'accueil : widget Scriptable (taille moyenne ou petite),
// « Script » = ce script. Toucher le widget ouvre Bonjour Clem.

const CONFIG = {
  url: 'https://dozmehuxxnapxjqhylex.supabase.co',
  key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRvem1laHV4eG5hcHhqcWh5bGV4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMzI2MjMsImV4cCI6MjExMjkwODYyM30.g2w1nZVypfE6zXKDUz6k-gpQqQmSJWQ5tSIV8fUK8LU',
  secret: 'TON-CODE-D-ACCES',            // ton code d'accès personnel
  app: 'https://clemzer75011.github.io/bonjour-clem/',
};

const ACCENT = new Color('#4DA3FF');
const GREY = new Color('#8A8A8E');
const WHITE = Color.white();

async function load() {
  const req = new Request(CONFIG.url + '/rest/v1/rpc/bc_today');
  req.method = 'POST';
  req.headers = { 'Content-Type': 'application/json', apikey: CONFIG.key, Authorization: 'Bearer ' + CONFIG.key };
  req.body = JSON.stringify({ p_secret: CONFIG.secret });
  return await req.loadJSON();
}

const toMin = t => { const [h, m] = (t || '0:0').split(':').map(Number); return h * 60 + m; };
const fmtDur = m => Math.floor(m / 60) + ' h ' + String(Math.round(m % 60)).padStart(2, '0');

function compute(t) {
  const d = t.day || {}, goal = (t.prefs && t.prefs.stepsGoal) || 10000;
  const dow = ((new Date(t.date).getDay() + 6) % 7) + 1;
  const rs = (t.routines || []).filter(r => r.days.includes(dow)).sort((a, b) => toMin(a.time) - toMin(b.time));
  const done = r => {
    if (d.done && d.done[r.id] != null) return !!d.done[r.id];
    if (r.auto === 'wake') return !!(d.sleep && toMin(d.sleep.wake) <= toMin(r.time) + 15);
    if (r.auto === 'steps') return (d.steps || 0) >= goal;
    if (r.auto === 'session') return !!(d.sessions && d.sessions.length);
    if (r.auto === 'screen') return d.screenMin != null;
    return false;
  };
  const left = rs.filter(r => !done(r));
  const now = toMin(t.now);
  const next = left.find(r => toMin(r.time) >= now - 30) || left[left.length - 1];
  const todos = (t.todos || []).filter(x => !x.done);
  return { d, goal, total: rs.length, ok: rs.length - left.length, next, todos };
}

function bg(w) {
  const g = new LinearGradient();
  g.colors = [new Color('#0B1B2E'), new Color('#000000')];
  g.locations = [0, 0.7];
  g.startPoint = new Point(1, 0); g.endPoint = new Point(0, 1);
  w.backgroundGradient = g;
}
function txt(stack, s, size, color = WHITE, weight = 'regular') {
  const t = stack.addText(s);
  t.font = weight === 'light' ? Font.lightSystemFont(size) : weight === 'bold' ? Font.semiboldSystemFont(size) : Font.systemFont(size);
  t.textColor = color; t.lineLimit = 1; t.minimumScaleFactor = 0.7;
  return t;
}

async function build() {
  const w = new ListWidget();
  bg(w);
  w.url = CONFIG.app;
  w.setPadding(14, 16, 14, 16);
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  let c;
  try { c = compute(await load()); }
  catch (e) { txt(w, 'Bonjour Clem', 13, GREY); txt(w, 'Pas de connexion', 15); return w; }
  const size = config.widgetFamily || 'medium';

  const top = w.addStack(); top.centerAlignContent();
  const sc = top.addStack(); sc.layoutVertically();
  txt(sc, 'Routines', 11, GREY);
  const n = sc.addStack(); n.bottomAlignContent();
  txt(n, String(c.ok), 34, WHITE, 'light'); txt(n, '/' + c.total, 20, new Color('#5A5A5F'), 'light');
  top.addSpacer();
  if (size !== 'small') {
    const s2 = top.addStack(); s2.layoutVertically();
    txt(s2, 'Pas', 11, GREY);
    txt(s2, c.d.steps != null ? Math.round(c.d.steps).toLocaleString('fr-FR') : '–', 20, (c.d.steps || 0) >= c.goal ? ACCENT : WHITE, 'light');
    top.addSpacer(14);
    const s3 = top.addStack(); s3.layoutVertically();
    txt(s3, 'Sommeil', 11, GREY);
    txt(s3, c.d.sleep ? fmtDur(c.d.sleep.min) : '–', 20, WHITE, 'light');
  }
  w.addSpacer();
  if (c.next) {
    txt(w, 'Prochaine étape · ' + c.next.time, 11, ACCENT, 'bold');
    txt(w, c.next.name, size === 'small' ? 15 : 17, WHITE, 'bold');
  } else {
    txt(w, 'Journée bouclée', 11, ACCENT, 'bold');
    txt(w, 'Tout est fait', 17, WHITE, 'bold');
  }
  if (size === 'large' && c.todos.length) {
    w.addSpacer(10);
    txt(w, 'Pense-bête', 11, GREY);
    c.todos.slice(0, 5).forEach(x => txt(w, '○  ' + x.text, 14));
  }
  return w;
}

const widget = await build();
if (config.runsInWidget) Script.setWidget(widget); else await widget.presentMedium();
Script.complete();
