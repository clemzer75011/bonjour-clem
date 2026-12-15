/* Bonjour Clem – stockage
 * Les données vivent d'abord sur l'appareil (localStorage), pour que l'app
 * s'ouvre instantanément et marche hors ligne. Si un serveur Supabase est
 * configuré dans les réglages, chaque modification y est aussi envoyée et
 * l'app récupère au démarrage ce que les Raccourcis iOS y ont déposé.
 */
(function () {
  const KEY = 'bc:data:v1';
  // Adresse et clé publique du serveur Supabase : elles ne donnent accès à rien
  // sans le code d'accès personnel, qui lui n'est jamais écrit ici.
  const SERVER = {
    url: 'https://dozmehuxxnapxjqhylex.supabase.co',
    key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRvem1laHV4eG5hcHhqcWh5bGV4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMzI2MjMsImV4cCI6MjExMjkwODYyM30.g2w1nZVypfE6zXKDUz6k-gpQqQmSJWQ5tSIV8fUK8LU',
  };
  const CONF = 'bc:server:v1';

  const DEFAULT_ROUTINES = [
    { id: 'reveil', name: 'Réveil', time: '07:30', days: [1,2,3,4,5,6,7], auto: 'wake', detail: 'Validé tout seul si tu te lèves avant 7:45' },
    { id: 'pas', name: '10 000 pas', time: '20:00', days: [1,2,3,4,5,6,7], auto: 'steps', detail: 'Validé tout seul par Apple Santé' },
    { id: 'seance', name: 'Séance', time: '19:30', days: [1,3,5], auto: 'session', detail: 'Salle ou natation, un tap en arrivant' },
    { id: 'ecran', name: "Temps d'écran noté", time: '22:30', days: [1,2,3,4,5,6,7], auto: 'screen', detail: 'Le chiffre de Réglages › Temps d’écran' },
    { id: 'ecrans', name: 'Écrans coupés', time: '23:30', days: [1,2,3,4,5,6,7], auto: null, detail: 'Téléphone hors de la chambre' },
  ];

  function blank() {
    return { days: {}, state: { routines: DEFAULT_ROUTINES, todos: [], trips: [], prefs: { stepsGoal: 10000, dismissed: {} } } };
  }

  let data = blank();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      data = { days: parsed.days || {}, state: Object.assign(blank().state, parsed.state || {}) };
    }
  } catch (e) { console.warn('Lecture locale impossible', e); }

  let server = null;
  try { server = JSON.parse(localStorage.getItem(CONF) || 'null'); } catch (e) {}

  const listeners = new Set();
  const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, del: k => { try { localStorage.removeItem(k); } catch (e) {} } };
  const save = () => { ls.set(KEY, JSON.stringify(data)); listeners.forEach(fn => fn()); };

  async function rpc(fn, body) {
    if (!server) return null;
    const res = await fetch(server.url.replace(/\/$/, '') + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: server.key, Authorization: 'Bearer ' + server.key },
      body: JSON.stringify(Object.assign({ p_secret: server.secret }, body)),
    });
    if (!res.ok) throw new Error(fn + ' : ' + res.status + ' ' + (await res.text()));
    const txt = await res.text();
    return txt ? JSON.parse(txt) : null;
  }

  // File d'envoi : si le réseau tombe, on réessaie au prochain lancement.
  const QUEUE = 'bc:queue:v1';
  let queue = [];
  try { queue = JSON.parse(localStorage.getItem(QUEUE) || '[]'); } catch (e) {}
  const saveQueue = () => ls.set(QUEUE, JSON.stringify(queue));
  let flushing = false;
  async function flush() {
    if (!server || flushing) return;
    flushing = true;
    try {
      while (queue.length) {
        const [fn, body] = queue[0];
        await rpc(fn, body);
        queue.shift(); saveQueue();
      }
    } catch (e) { console.warn('Envoi différé', e); }
    flushing = false;
  }
  function push(fn, body) { if (!server) return; queue.push([fn, body]); saveQueue(); flush(); }

  const Store = {
    get days() { return data.days; },
    get state() { return data.state; },
    get server() { return server; },
    onChange(fn) { listeners.add(fn); },

    day(date) { return data.days[date] || {}; },

    patchDay(date, patch) {
      data.days[date] = Object.assign({}, data.days[date] || {}, patch);
      save();
      push('bc_patch_day', { p_date: date, p_patch: patch });
    },

    setState(key, value) {
      data.state[key] = value;
      save();
      push('bc_put_state', { p_key: key, p_value: value });
    },

    // Relit Google Agenda côté serveur (au plus toutes les 10 min)
    async syncAgenda(force) {
      if (!server) return false;
      const last = +(ls.get('bc:agenda-sync') || 0);
      if (!force && Date.now() - last < 10 * 60 * 1000) return false;
      const res = await fetch(server.url.replace(/\/$/, '') + '/functions/v1/bc', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ k: server.secret, agenda: 'sync' }),
      });
      const txt = await res.text();
      if (!res.ok) throw new Error(txt.replace(/^Erreur : /, ''));
      ls.set('bc:agenda-sync', String(Date.now()));
      return true;
    },

    // Coffre à billets : fichiers privés sur le serveur
    async fn(body, isForm) {
      if (!server) throw new Error('Relie d’abord le serveur (Réglages)');
      const res = await fetch(server.url.replace(/\/$/, '') + '/functions/v1/bc', isForm
        ? { method: 'POST', body }
        : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ k: server.secret }, body)) });
      const txt = await res.text();
      if (!res.ok) throw new Error(txt.replace(/^Erreur : /, ''));
      return JSON.parse(txt);
    },
    uploadTicket(file) { const fd = new FormData(); fd.append('k', server ? server.secret : ''); fd.append('file', file, file.name); return Store.fn(fd, true); },
    ticketUrl(path) { return Store.fn({ billet: path }).then(j => j.url); },
    deleteTicket(path) { return Store.fn({ supprimer: path }); },

    async setAgendaLink(url) {
      await rpc('bc_set_ical', { p_url: url });
      await Store.syncAgenda(true);
      await Store.pull();
    },

    async pull() {
      if (!server) return false;
      await flush();
      try { await Store.syncAgenda(); } catch (e) { console.warn('Agenda', e); }
      const remote = await rpc('bc_pull', {});
      if (!remote) return false;
      data.days = Object.assign({}, data.days, remote.days || {});
      for (const k of Object.keys(remote.state || {})) data.state[k] = remote.state[k];
      save();
      return true;
    },

    defaults: SERVER,

    async connect(conf) {
      const prev = server;
      server = Object.assign({}, SERVER, conf);
      conf = server;
      try {
        await rpc('bc_pull', {});
      } catch (e) { server = prev; throw e; }
      ls.set(CONF, JSON.stringify(conf));
      // Premier branchement : on envoie ce qui existe déjà sur l'appareil.
      for (const [date, d] of Object.entries(data.days)) push('bc_patch_day', { p_date: date, p_patch: d });
      for (const [k, v] of Object.entries(data.state)) push('bc_put_state', { p_key: k, p_value: v });
      await flush();
      await Store.pull();
    },

    disconnect() { server = null; ls.del(CONF); },

    exportJSON() { return JSON.stringify(data, null, 2); },
    importJSON(txt) { const d = JSON.parse(txt); data = { days: d.days || {}, state: Object.assign(blank().state, d.state || {}) }; save(); },
    reset() { data = blank(); save(); },
  };

  window.Store = Store;
})();
