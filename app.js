/* Bonjour Clem – interface */
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- Dates ---------- */
  const pad = n => String(n).padStart(2, '0');
  const key = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => key(new Date());
  const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return key(d); };
  const isoDow = k => ((parseKey(k).getDay() + 6) % 7) + 1; // 1 = lundi
  const toMin = t => { if (!t) return null; const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const fmtDur = m => m == null ? '–' : Math.floor(m / 60) + ' h ' + pad(Math.round(m % 60));
  const fmtNum = n => n == null ? '–' : Math.round(n).toLocaleString('fr-FR');
  const weekNum = k => { const d = parseKey(k); d.setDate(d.getDate() + 4 - isoDow(k)); const y = new Date(d.getFullYear(), 0, 1); return Math.ceil(((d - y) / 864e5 + 1) / 7); };
  const longDate = k => { const s = parseKey(k).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); return s[0].toUpperCase() + s.slice(1); };
  const DOW = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  const DOW_LONG = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];

  /* ---------- Icônes ---------- */
  const I = {
    bag: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="3"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/></svg>',
    file: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>',
    mic: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    spark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="2"/><circle cx="16" cy="17" r="2"/><path d="M4 7h6M14 7h6M4 17h10M18 17h2"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"/></svg>',
  };

  /* ---------- Logique métier ---------- */
  const S = () => Store.state;
  const goal = () => (S().prefs && S().prefs.stepsGoal) || 10000;

  function routinesFor(k) { return S().routines.filter(r => r.days.includes(isoDow(k))).sort((a, b) => toMin(a.time) - toMin(b.time)); }

  // Une routine est faite si on l'a cochée, ou si une donnée le prouve.
  function isDone(r, k) {
    const d = Store.day(k);
    if (d.done && d.done[r.id] != null) return !!d.done[r.id];
    switch (r.auto) {
      case 'wake': return !!(d.sleep && d.sleep.wake && toMin(d.sleep.wake) <= toMin(r.time) + 15);
      case 'steps': return (d.steps || 0) >= goal();
      case 'session': return !!(d.sessions && d.sessions.length);
      case 'screen': return d.screenMin != null;
      default: return false;
    }
  }
  function score(k) { const rs = routinesFor(k); return { done: rs.filter(r => isDone(r, k)).length, total: rs.length }; }
  // Journée réussie : au moins 75 % des routines faites.
  const good = k => { const s = score(k); return s.total > 0 && s.done / s.total >= 0.75; };
  function streak() {
    let k = today(), n = 0;
    if (!good(k)) k = addDays(k, -1); // la journée en cours ne casse pas la série
    while (good(k) && n < 3650) { n++; k = addDays(k, -1); }
    return n;
  }
  function nextStep(k) {
    const rs = routinesFor(k).filter(r => !isDone(r, k));
    if (!rs.length) return null;
    const now = nowMin();
    // la plus proche à venir, sinon la plus ancienne en retard
    return rs.find(r => toMin(r.time) >= now - 30) || rs[rs.length - 1];
  }
  function setDone(r, k, val) {
    const d = Store.day(k);
    Store.patchDay(k, { done: Object.assign({}, d.done || {}, { [r.id]: val }) });
  }
  function addSession(type, k = today()) {
    const d = Store.day(k), t = new Date();
    Store.patchDay(k, { sessions: [...(d.sessions || []), { type, t: pad(t.getHours()) + ':' + pad(t.getMinutes()) }] });
    toast((type === 'natation' ? 'Natation' : 'Salle') + ' comptée');
  }

  function weekKeys(k = today()) { const mon = addDays(k, 1 - isoDow(k)); return [...Array(7)].map((_, i) => addDays(mon, i)); }
  function avg(a) { const v = a.filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; }
  function weekStats(keys) {
    const days = keys.map(Store.day);
    const sessions = days.flatMap(d => d.sessions || []);
    return {
      salle: sessions.filter(s => s.type !== 'natation').length,
      natation: sessions.filter(s => s.type === 'natation').length,
      steps: days.reduce((s, d) => s + (d.steps || 0), 0),
      stepsAvg: avg(days.map(d => d.steps)),
      sleepAvg: avg(days.map(d => d.sleep && d.sleep.min)),
      screenAvg: avg(days.map(d => d.screenMin)),
      goodDays: keys.filter(k => k <= today() && good(k)).length,
    };
  }

  function suggestion() {
    const k = today(), dis = S().prefs.dismissed || {};
    const out = [];
    // Couchers tardifs sur 7 jours
    const last7 = [...Array(7)].map((_, i) => Store.day(addDays(k, -i)));
    const late = last7.filter(d => d.sleep && d.sleep.bed && toMin(d.sleep.bed) < 6 * 60).length;
    const ecr = S().routines.find(r => r.id === 'ecrans');
    if (late >= 4 && ecr && toMin(ecr.time) > 22 * 60) {
      const t = toMin(ecr.time) - 15, nt = pad(Math.floor(t / 60)) + ':' + pad(t % 60);
      out.push({ id: 'ecrans-' + k, text: `<strong>Couché après minuit ${late} soirs sur 7.</strong> Avancer « ${esc(ecr.name)} » de ${ecr.time} à ${nt} ?`, yes: 'Avancer', act: () => { ecr.time = nt; Store.setState('routines', S().routines); toast('Routine avancée à ' + nt); } });
    }
    // Pas en retard le soir
    const d = Store.day(k);
    if (d.steps != null && d.steps < goal() && nowMin() >= 18 * 60 && nowMin() < 22 * 60) {
      const miss = goal() - d.steps, min = Math.ceil(miss / 100);
      out.push({ id: 'pas-' + k, text: `<strong>Il te manque ${fmtNum(miss)} pas.</strong> Une marche d'environ ${min} min suffit.`, yes: null });
    }
    return out.find(s => !dis[s.id]);
  }

  /* ---------- Rendu ---------- */
  const view = $('#view');
  let route = 'today';

  function animateNumbers(root) {
    root.querySelectorAll('[data-count]').forEach(el => {
      const target = +el.dataset.count, fmt = el.dataset.fmt;
      if (!isFinite(target)) return;
      const t0 = performance.now(), dur = 700;
      const step = t => { const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3), v = target * e; el.textContent = fmt === 'dur' ? fmtDur(v) : fmtNum(v); if (p < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }

  // Dictée : reconnaissance vocale du navigateur si dispo, sinon le micro du clavier iPhone
  function dictate(input, btn, done) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { input.focus(); toast('Touche le micro du clavier pour dicter'); return; }
    const rec = new SR();
    rec.lang = 'fr-FR'; rec.interimResults = true; rec.maxAlternatives = 1;
    let final = '';
    btn.classList.add('rec');
    rec.onresult = e => { const r = e.results[e.results.length - 1]; input.value = r[0].transcript; if (r.isFinal) final = r[0].transcript.trim(); };
    rec.onerror = () => { btn.classList.remove('rec'); input.focus(); toast('Touche le micro du clavier pour dicter'); };
    rec.onend = () => { btn.classList.remove('rec'); if (final) done(final); };
    try { rec.start(); toast('Je t’écoute…'); } catch (e) { btn.classList.remove('rec'); input.focus(); }
  }

  function renderToday() {
    const k = today(), d = Store.day(k), sc = score(k), st = streak(), nx = nextStep(k);
    const rs = routinesFor(k);
    const stepPct = Math.min(100, Math.round(((d.steps || 0) / goal()) * 100));
    const sleeps = [...Array(7)].map((_, i) => Store.day(addDays(k, i - 6)).sleep).map(s => s && s.min);
    const maxS = Math.max(480, ...sleeps.filter(Boolean));
    const wk = weekStats(weekKeys(k));
    const events = (d.events || []).slice().sort((a, b) => (a.t || '').localeCompare(b.t || ''));
    const sortEv = l => (l || []).slice().sort((a, b) => (a.t === 'Jour' ? '00' : a.t || '').localeCompare(b.t === 'Jour' ? '00' : b.t || ''));
    const upcoming = [1, 2, 3, 4, 5, 6, 7].map(i => { const x = addDays(k, i); return { x, i, ev: sortEv(Store.day(x).events) }; }).filter(o => o.ev.length);
    const dayLabel = o => o.i === 1 ? 'Demain' : DOW_LONG[isoDow(o.x) - 1].replace('.', '') + ' ' + parseKey(o.x).getDate();
    const evRow = e => `<div class="list-row"><p class="ev-time">${esc(e.t || 'Jour')}</p><div class="ev-bar ${/salle|natation|piscine|séance/i.test(e.title) ? 'acc' : ''}"></div><div class="ev-text"><p style="font-size:15px">${esc(e.title)}</p>${e.sub ? `<p class="small">${esc(e.sub)}</p>` : ''}</div></div>`;
    const todos = S().todos || [];
    const open = todos.filter(t => !t.done).length;
    // Ce qui manque encore aujourd'hui (petit bandeau en haut)
    const now = nowMin(), miss = [];
    if (d.steps == null && now >= 13 * 60 + 15) miss.push({ t: 'Pas', act: 'edit-steps' });
    if (!(d.sleep && (d.sleep.wake || d.sleep.min)) && now >= 10 * 60) miss.push({ t: 'Sommeil', act: 'edit-sleep' });
    if (rs.some(r => r.auto === 'session') && !(d.sessions || []).length && now >= 21 * 60) miss.push({ t: 'Séance', act: 'pick-session' });
    if (d.screenMin == null && now >= 21 * 60) miss.push({ t: "Temps d'écran", act: 'screen' });
    const statusHtml = `<section class="status" aria-label="À remplir">
        ${miss.length ? `<p class="lead">Pas encore rempli aujourd'hui :</p>${miss.map(m => `<button class="chip" data-act="${m.act}">${I.plus}${m.t}</button>`).join('')}`
          : `<span class="chip ok">${I.check}Tout est à jour</span>`}
        ${st ? `<span class="chip streak">🔥 ${st} j</span>` : ''}
      </section>`;

    view.innerHTML = `
      <header class="head">
        <div><p class="date">${longDate(k)} · Semaine ${weekNum(k)}</p><h1>Bonjour <em>Clem</em></h1></div>
        <button class="icon-btn" data-act="settings" aria-label="Réglages">${I.gear}</button>
      </header>

      <form class="cmd" id="cmd">
        ${I.spark}
        <label for="cmd-in" class="sr">Commande</label>
        <input id="cmd-in" type="text" placeholder="« Ajoute dentiste jeudi 10h »" autocomplete="off" enterkeyhint="send">
        <button type="button" class="round ghost" data-act="todo-quick" aria-label="Ajouter au pense-bête">${I.plus}</button>
        <button type="submit" class="round white" aria-label="Envoyer à Claude">${I.arrow}</button>
      </form>

      <div class="cols"><div class="col">
      ${statusHtml}
      ${(() => { const nt = upcomingTrips()[0]; return nt && nt.date <= addDays(k, 14) ? tripCard(nt, true) : ''; })()}

      <div class="grid2">
        <section class="card hot" data-act="edit-steps" role="button" tabindex="0" aria-label="Modifier les pas">
          <p class="label">Pas</p>
          <p class="big" data-count="${d.steps ?? ''}">${d.steps != null ? fmtNum(d.steps) : '–'}</p>
          <div class="bar ${stepPct >= 100 ? 'goal' : ''}" aria-hidden="true"><div style="width:${stepPct}%"></div></div>
          <p class="small">sur ${fmtNum(goal())}</p>
        </section>
        <section class="card" data-act="edit-sleep" role="button" tabindex="0" aria-label="Modifier le sommeil">
          <p class="label">Sommeil</p>
          <p class="big" ${d.sleep && d.sleep.min ? `data-count="${d.sleep.min}" data-fmt="dur"` : ''}>${d.sleep && d.sleep.min ? fmtDur(d.sleep.min) : '–'}</p>
          <div class="mini-bars" aria-hidden="true">${sleeps.map((m, i) => `<i class="${i === 6 ? 'today' : ''}" style="height:${m ? Math.max(3, Math.round(m / maxS * 22)) : 2}px"></i>`).join('')}</div>
          <p class="small">${d.sleep && (d.sleep.bed || d.sleep.wake) ? (d.sleep.bed || '?') + ' → ' + (d.sleep.wake || '…') : 'en attente'}</p>
        </section>
      </div>

      <section class="card">
        <div class="card-head"><h2>Cette semaine</h2><p class="small">lun. → dim.</p></div>
        <div class="grid3">
          <div class="stat"><p class="mid">${wk.salle}</p><p class="small">Salle</p></div>
          <div class="stat"><p class="mid">${wk.natation}</p><p class="small">Natation</p></div>
          <div class="stat"><p class="mid">${wk.screenAvg != null ? fmtDur(wk.screenAvg) : '–'}</p><p class="small">Écran / jour</p></div>
        </div>
      </section>
      </div><div class="col">

      <section class="card" style="gap:4px">
        <div class="card-head" style="padding-bottom:6px"><h2>Agenda</h2><p class="small">7 prochains jours</p></div>
        ${events.length ? events.map(evRow).join('')
          : `<p class="empty" style="border-top:1px solid var(--line);padding-top:12px">Rien de prévu aujourd'hui.</p>`}
        ${upcoming.map(o => `<p class="label" style="margin-top:12px;text-transform:capitalize">${dayLabel(o)}</p>${o.ev.map(evRow).join('')}`).join('')}
      </section>

      <section class="card" style="gap:4px">
        <div class="card-head" style="padding-bottom:6px"><h2>Pense-bête</h2><p class="small">${todos.length ? (todos.length - open) + ' sur ' + todos.length : ''}</p></div>
        ${todos.map(t => `<label class="todo ${t.done ? 'done' : ''}"><input type="checkbox" data-todo="${t.id}" ${t.done ? 'checked' : ''}><span>${esc(t.text)}</span><button class="del" data-act="todo-del" data-id="${t.id}" aria-label="Supprimer">${I.x}</button></label>`).join('')}
        <form class="add-row" id="todo-form"><label for="todo-in" class="sr">Nouvelle chose à faire</label><input id="todo-in" placeholder="Ajouter…" autocomplete="off" enterkeyhint="done"><button type="button" class="round ghost" id="todo-mic" aria-label="Dicter">${I.mic}</button><button class="round white" aria-label="Ajouter">${I.plus}</button></form>
      </section>

      </div></div>
    `;
    animateNumbers(view);

    $('#cmd').onsubmit = e => { e.preventDefault(); askClaude($('#cmd-in').value.trim()); };
    $('#todo-form').onsubmit = e => { e.preventDefault(); const v = $('#todo-in').value.trim(); if (v) addTodo(v); };
    $('#todo-mic').onclick = () => dictate($('#todo-in'), $('#todo-mic'), v => addTodo(v));
  }

  function renderWeek() {
    const k = today(), keys = weekKeys(k), wk = weekStats(keys), prev = weekStats(weekKeys(addDays(k, -7)));
    const steps = keys.map(x => Store.day(x).steps || 0), max = Math.max(goal(), ...steps);
    const isSunday = isoDow(k) === 7;
    const diff = (a, b, unit) => (a == null || b == null) ? '' : `<p class="small">${a >= b ? '+' : '−'}${unit(Math.abs(a - b))} vs sem. passée</p>`;

    view.innerHTML = `
      <header class="head"><div><p class="date">Semaine ${weekNum(k)} · ${parseKey(keys[0]).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} → ${parseKey(keys[6]).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</p><h1>Semaine</h1></div></header>
      ${isSunday ? bilanHtml(wk, prev) : ''}
      <section class="card">
        <div class="card-head"><h2>Pas</h2><p class="small">${fmtNum(wk.steps)} au total</p></div>
        <div class="week-bars">${keys.map((x, i) => `<div class="col ${x === k ? 'today' : ''}"><i class="${steps[i] >= goal() ? 'goal' : ''}" style="height:${Math.round(steps[i] / max * 100)}%"></i><span>${DOW[i]}</span></div>`).join('')}</div>
        <p class="small">En orange : jours à ${fmtNum(goal())} pas ou plus.</p>
      </section>
      <div class="grid2">
        <section class="card"><p class="label">Salle</p><p class="big">${wk.salle}</p>${diff(wk.salle, prev.salle, n => n)}</section>
        <section class="card"><p class="label">Natation</p><p class="big">${wk.natation}</p>${diff(wk.natation, prev.natation, n => n)}</section>
        <section class="card"><p class="label">Sommeil moyen</p><p class="big">${fmtDur(wk.sleepAvg)}</p>${diff(wk.sleepAvg, prev.sleepAvg, fmtDur)}</section>
        <section class="card"><p class="label">Écran / jour</p><p class="big">${fmtDur(wk.screenAvg)}</p>${diff(wk.screenAvg, prev.screenAvg, fmtDur)}</section>
      </div>
      <section class="card" style="gap:4px">
        <div class="card-head" style="padding-bottom:6px"><h2>Jour par jour</h2><p class="small">${wk.goodDays} jour${wk.goodDays > 1 ? 's' : ''} réussi${wk.goodDays > 1 ? 's' : ''}</p></div>
        ${keys.map((x, i) => { const s = score(x), dd = Store.day(x), fut = x > k; return `<div class="list-row" style="${fut ? 'opacity:.4' : ''}"><p class="ev-time">${DOW_LONG[i]}</p><div class="ev-bar ${good(x) ? 'acc' : ''}"></div><div class="ev-text" style="flex:1"><p style="font-size:15px">${fut ? '–' : s.done + '/' + s.total + ' routines'}</p><p class="small">${dd.steps != null ? fmtNum(dd.steps) + ' pas' : ''}${dd.sleep && dd.sleep.min ? ' · ' + fmtDur(dd.sleep.min) + ' de sommeil' : ''}${(dd.sessions || []).length ? ' · ' + dd.sessions.map(z => z.type).join(', ') : ''}</p></div></div>`; }).join('')}
      </section>
      ${!isSunday ? `<p class="small" style="text-align:center">Le bilan de la semaine s'affiche ici le dimanche.</p>` : ''}
    `;
  }

  function bilanHtml(wk, prev) {
    const pts = [];
    pts.push(`${wk.salle + wk.natation} séance${wk.salle + wk.natation > 1 ? 's' : ''} (${wk.salle} salle, ${wk.natation} natation).`);
    if (wk.stepsAvg != null) pts.push(`${fmtNum(wk.stepsAvg)} pas par jour en moyenne${wk.stepsAvg >= goal() ? ', objectif tenu' : ''}.`);
    if (wk.sleepAvg != null) pts.push(`${fmtDur(wk.sleepAvg)} de sommeil par nuit.`);
    if (wk.screenAvg != null && prev.screenAvg != null) pts.push(`Écran ${wk.screenAvg <= prev.screenAvg ? 'en baisse' : 'en hausse'} de ${fmtDur(Math.abs(wk.screenAvg - prev.screenAvg))} par jour.`);
    let next = 'Garder le même rythme la semaine prochaine.';
    if (wk.stepsAvg != null && wk.stepsAvg < goal()) next = `Viser ${fmtNum(goal())} pas au moins ${Math.min(7, Math.round(wk.stepsAvg / goal() * 7) + 1)} jours sur 7.`;
    else if (wk.salle + wk.natation < 3) next = `Ajouter une séance : ${wk.salle + wk.natation + 1} la semaine prochaine.`;
    return `<section class="hero"><div><p class="label" style="color:#A8A8AD">Bilan du dimanche</p><p style="font-size:28px;font-weight:600;letter-spacing:-.5px;margin-top:4px">${wk.goodDays}/7 jours réussis</p></div><div style="display:flex;flex-direction:column;gap:6px;font-size:15px;color:#D8D8DC;line-height:1.4">${pts.map(p => `<p>${p}</p>`).join('')}</div><div class="next"><p class="when">Proposition pour la semaine prochaine</p><p class="what" style="font-size:17px">${next}</p></div></section>`;
  }

  function renderYear() {
    const Y = new Date().getFullYear() >= 2027 ? new Date().getFullYear() : 2027;
    const k = today();
    const months = [...Array(12)].map((_, m) => {
      const n = new Date(Y, m + 1, 0).getDate();
      const cells = [...Array(n)].map((_, i) => {
        const x = Y + '-' + pad(m + 1) + '-' + pad(i + 1);
        if (x > k) return `<i class="future" style="animation-delay:${(m * 31 + i) * 3}ms"></i>`;
        const s = score(x), r = s.total ? s.done / s.total : 0;
        const lvl = r >= 1 ? 'l3' : r >= .75 ? 'l2' : r > 0 ? 'l1' : '';
        return `<i class="${lvl} ${x === k ? 'today' : ''}" title="${x} : ${s.done}/${s.total}" style="animation-delay:${(m * 31 + i) * 3}ms"></i>`;
      }).join('');
      const name = new Date(Y, m, 1).toLocaleDateString('fr-FR', { month: 'long' });
      return `<div class="month"><h3>${name[0].toUpperCase() + name.slice(1)}</h3><div class="year">${cells}</div></div>`;
    }).join('');

    // Records sur l'année
    const keys = Object.keys(Store.days).filter(x => x.startsWith(Y + '-') && x <= k);
    let bestSteps = null, bestDay = null, sessions = 0, gdays = 0, longest = 0, run = 0, screenRun = 0, screenBest = 0;
    for (let x = Y + '-01-01'; x <= k && x.startsWith(String(Y)); x = addDays(x, 1)) {
      const d = Store.day(x);
      if (d.steps != null && (bestSteps == null || d.steps > bestSteps)) { bestSteps = d.steps; bestDay = x; }
      sessions += (d.sessions || []).length;
      if (good(x)) { gdays++; run++; longest = Math.max(longest, run); } else run = 0;
      if (d.screenMin != null && d.screenMin < 120) { screenRun++; screenBest = Math.max(screenBest, screenRun); } else screenRun = 0;
    }

    view.innerHTML = `
      <header class="head"><div><p class="date">${keys.length ? gdays + ' jours réussis' : 'La grille se remplit jour après jour'}</p><h1>${Y}</h1></div></header>
      <div class="grid2">
        <section class="card"><p class="label">Série actuelle</p><p class="big accent">${streak()} j</p><p class="small">record : ${longest} j</p></section>
        <section class="card"><p class="label">Séances</p><p class="big">${sessions}</p><p class="small">depuis le 1er janvier</p></section>
        <section class="card"><p class="label">Record de pas</p><p class="big">${fmtNum(bestSteps)}</p><p class="small">${bestDay ? parseKey(bestDay).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : '–'}</p></section>
        <section class="card"><p class="label">Écran sous 2 h</p><p class="big">${screenBest} j</p><p class="small">plus longue série</p></section>
      </div>
      <section class="card">
        <div class="card-head"><h2>Grille</h2><div class="legend"><i style="background:rgba(255,255,255,.06)"></i><i style="background:rgba(255,106,31,.28)"></i><i style="background:rgba(255,106,31,.6)"></i><i style="background:var(--accent)"></i></div></div>
        <div class="months">${months}</div>
      </section>`;
  }

  function renderRoutines() {
    const k = today();
    const autoLabel = { wake: 'Auto · lever', steps: 'Auto · Santé', session: '1 tap · séance', screen: 'Saisie du soir' };
    const rs = S().routines.slice().sort((a, b) => toMin(a.time) - toMin(b.time));
    view.innerHTML = `
      <header class="head"><div><p class="date">Coche, ou laisse l'iPhone le faire</p><h1>Routines</h1></div><button class="icon-btn" data-act="routine-new" aria-label="Nouvelle routine">${I.plus}</button></header>
      <section class="card" style="gap:0">
        <div class="card-head" style="padding-bottom:10px"><h2>Aujourd'hui</h2><p class="small">${score(k).done}/${score(k).total}</p></div>
        ${routinesFor(k).map(r => { const on = isDone(r, k); return `<div class="routine"><button class="chk ${on ? 'on' : ''}" data-act="toggle" data-id="${r.id}" aria-pressed="${on}" aria-label="${esc(r.name)}">${on ? I.check : ''}</button><div class="r-main"><p style="font-size:15px">${esc(r.name)}</p><p class="small">${esc(r.detail || '')}</p></div><p class="r-time">${r.time}</p></div>`; }).join('') || '<p class="empty">Aucune routine aujourd\'hui.</p>'}
      </section>
      <section class="card" style="gap:0">
        <div class="card-head" style="padding-bottom:10px"><h2>Toutes les routines</h2><p class="small">touche pour modifier</p></div>
        ${rs.map(r => `<div class="routine" data-act="routine-edit" data-id="${r.id}" role="button" tabindex="0"><div class="r-main"><p style="font-size:15px">${esc(r.name)}</p><p class="small">${r.days.length === 7 ? 'Tous les jours' : r.days.map(x => DOW_LONG[x - 1]).join(' ')}</p></div>${r.auto ? `<span class="tag">${autoLabel[r.auto]}</span>` : ''}<p class="r-time">${r.time}</p></div>`).join('')}
      </section>`;
  }

  /* ---------- Voyages ---------- */
  const TRIP_TYPES = { train: ['🚆', 'Train'], avion: ['✈️', 'Avion'], hotel: ['🏨', 'Hôtel'], autre: ['🎫', 'Autre'] };
  const trips = () => (S().trips || []).slice().sort((a, b) => (a.date + (a.time || '99')).localeCompare(b.date + (b.time || '99')));
  const tripEnd = t => t.end || t.date;
  const upcomingTrips = () => trips().filter(t => tripEnd(t) >= today());
  const shortDate = k => { const s = parseKey(k).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }); return s[0].toUpperCase() + s.slice(1); };
  const inDays = k => { const n = Math.round((parseKey(k) - parseKey(today())) / 864e5); return n <= 0 ? (n === 0 ? "aujourd'hui" : 'en cours') : n === 1 ? 'demain' : 'dans ' + n + ' j'; };
  function tripCard(t, big) {
    const [ico, lab] = TRIP_TYPES[t.type] || TRIP_TYPES.autre;
    return `<section class="card trip ${big ? 'hot' : ''}">
      <div class="trip-top"><span class="trip-ico">${ico}</span><div style="flex:1;min-width:0"><p class="label">${lab} · ${inDays(t.date)}</p><p class="trip-title">${esc(t.title || lab)}</p></div><button class="icon-btn" data-act="trip-edit" data-id="${t.id}" aria-label="Modifier">${I.edit}</button></div>
      <p class="trip-when">${shortDate(t.date)}${t.time ? ' · ' + t.time : ''}${t.end && t.end !== t.date ? ' → ' + shortDate(t.end) : ''}</p>
      ${t.ref ? `<p class="small">Réf. ${esc(t.ref)}</p>` : ''}
      ${(t.files || []).length ? `<div class="row-btns">${t.files.map((f, i) => `<button class="pill ${big ? 'white' : 'primary'}" data-act="ticket-open" data-path="${esc(f.path)}">${I.file} ${t.files.length > 1 ? 'Billet ' + (i + 1) : 'Voir le billet'}</button>`).join('')}</div>` : ''}
    </section>`;
  }
  function renderTrips() {
    const up = upcomingTrips(), past = trips().filter(t => tripEnd(t) < today()).reverse();
    view.innerHTML = `
      <header class="head"><div><p class="date">Train, avion, hôtel</p><h1>Voyages</h1></div><button class="icon-btn" data-act="trip-new" aria-label="Ajouter un voyage">${I.plus}</button></header>
      ${up.length ? up.map((t, i) => tripCard(t, i === 0)).join('') : `<section class="card"><p class="empty">Aucun voyage prévu. Touche + pour ajouter un billet (PDF ou capture d'écran).</p><button class="pill primary" data-act="trip-new">Ajouter un billet</button></section>`}
      ${past.length ? `<details class="card"><summary class="small" style="cursor:pointer">Voyages passés (${past.length})</summary>${past.map(t => `<div class="list-row" data-act="trip-edit" data-id="${t.id}" role="button" tabindex="0"><p class="ev-time" style="width:auto">${(TRIP_TYPES[t.type] || TRIP_TYPES.autre)[0]}</p><div class="ev-text"><p style="font-size:15px">${esc(t.title)}</p><p class="small">${shortDate(t.date)}</p></div></div>`).join('')}</details>` : ''}`;
  }
  async function openTicket(path) {
    const w = window.open('', '_blank'); // ouvert tout de suite, sinon l'iPhone bloque la fenêtre
    try { const url = await Store.ticketUrl(path); if (w) w.location.href = url; else location.href = url; }
    catch (e) { if (w) w.close(); toast(e.message || 'Billet introuvable'); }
  }
  function sheetTrip(t) {
    const isNew = !t;
    t = t ? JSON.parse(JSON.stringify(t)) : { id: Date.now().toString(36), type: 'train', title: '', date: today(), time: '', end: '', ref: '', files: [] };
    const removed = [];
    const filesHtml = () => (t.files || []).map((f, i) => `<div class="list-row"><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${I.file} ${esc(f.name)}</span><button class="pill" data-rm="${i}">Retirer</button></div>`).join('');
    openSheet(`<h2>${isNew ? 'Nouveau voyage' : 'Modifier le voyage'}</h2>
      <div class="days" id="tt">${Object.entries(TRIP_TYPES).map(([k, [ico, lab]]) => `<button type="button" data-type="${k}" class="${t.type === k ? 'on' : ''}" style="width:auto;padding:0 12px">${ico} ${lab}</button>`).join('')}</div>
      <label>Trajet ou nom<input class="field" id="ti" placeholder="Paris → Lyon, Hôtel Le Bristol…" value="${esc(t.title)}"></label>
      <div class="two"><label>Date<input class="field" id="td" type="date" value="${t.date}"></label><label>Heure<input class="field" id="th" type="time" value="${t.time || ''}"></label></div>
      <label>Jusqu'au (hôtel, aller-retour)<input class="field" id="te" type="date" value="${t.end || ''}"></label>
      <label>Référence (facultatif)<input class="field" id="tr" placeholder="Ex. ABC123" value="${esc(t.ref || '')}" autocapitalize="characters"></label>
      <div id="tf">${filesHtml()}</div>
      <label class="pill" style="display:flex;flex-direction:row;align-items:center;justify-content:center;gap:8px;color:var(--text)">${I.plus} Ajouter le billet (PDF ou photo)<input id="tfile" type="file" accept="application/pdf,image/*" multiple class="sr"></label>
      <div class="row-btns"><button class="pill primary" id="ok">Enregistrer</button>${isNew ? '' : '<button class="pill" id="del">Supprimer</button>'}</div>`, () => {
      const pending = [];
      $('#tt').onclick = e => { const b = e.target.closest('[data-type]'); if (!b) return; t.type = b.dataset.type; $('#tt').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
      const bindRm = () => $('#tf').querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { const f = t.files.splice(+b.dataset.rm, 1)[0]; if (f && f.path) removed.push(f.path); else pending.splice(pending.indexOf(f.file), 1); $('#tf').innerHTML = filesHtml(); bindRm(); });
      bindRm();
      $('#tfile').onchange = e => { for (const f of e.target.files) { pending.push(f); t.files.push({ name: f.name, file: f }); } $('#tf').innerHTML = filesHtml(); bindRm(); e.target.value = ''; };
      $('#ok').onclick = async () => {
        t.title = $('#ti').value.trim(); t.date = $('#td').value || today(); t.time = $('#th').value; t.end = $('#te').value; t.ref = $('#tr').value.trim();
        const ok = $('#ok'); ok.disabled = true; ok.textContent = 'Envoi…';
        try {
          for (const f of t.files) if (f.file) { const r = await Store.uploadTicket(f.file); delete f.file; Object.assign(f, r); }
          for (const pth of removed) Store.deleteTicket(pth).catch(() => {});
          Store.setState('trips', [...(S().trips || []).filter(x => x.id !== t.id), t]);
          toast('Voyage enregistré'); sheet.close();
        } catch (e) { console.error(e); toast(e.message || 'Envoi impossible'); ok.disabled = false; ok.textContent = 'Enregistrer'; }
      };
      const del = $('#del'); if (del) del.onclick = () => {
        if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = 'Confirmer la suppression'; return; }
        (t.files || []).forEach(f => f.path && Store.deleteTicket(f.path).catch(() => {}));
        Store.setState('trips', (S().trips || []).filter(x => x.id !== t.id)); sheet.close();
      };
    });
  }

  function render() {
    document.querySelectorAll('.tabbar a').forEach(a => a.classList.toggle('on', a.dataset.tab === route));
    ({ today: renderToday, week: renderWeek, year: renderYear, routines: renderRoutines, trips: renderTrips })[route]();
  }

  /* ---------- Actions ---------- */
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2200); }

  function addTodo(text) { Store.setState('todos', [...(S().todos || []), { id: Date.now().toString(36), text, done: false }]); toast('Ajouté au pense-bête'); }

  function askClaude(text) {
    if (!text) { $('#cmd-in').focus(); return; }
    // Pas d'IA payante dans l'app : la demande part dans l'app Claude,
    // qui a accès au Google Agenda.
    const prompt = text + "\n\n(Demande envoyée depuis Bonjour Clem : ajoute-la à mon Google Agenda si c'est un rendez-vous, sinon dis-moi quoi faire.)";
    location.href = 'https://claude.ai/new?q=' + encodeURIComponent(prompt);
  }

  const sheet = $('#sheet');
  function openSheet(html, onReady) {
    sheet.innerHTML = `<div class="sheet-in">${html}</div>`;
    sheet.showModal();
    sheet.onclick = e => { if (e.target === sheet) sheet.close(); };
    onReady && onReady(sheet);
  }

  function minutesInput(id, val) { const h = val != null ? Math.floor(val / 60) : '', m = val != null ? val % 60 : ''; return `<div class="two"><label>Heures<input class="field" id="${id}-h" type="number" inputmode="numeric" min="0" max="23" value="${h}"></label><label>Minutes<input class="field" id="${id}-m" type="number" inputmode="numeric" min="0" max="59" value="${m}"></label></div>`; }
  const readMinutes = id => { const h = $('#' + id + '-h').value, m = $('#' + id + '-m').value; if (h === '' && m === '') return null; return (+h || 0) * 60 + (+m || 0); };

  function sheetScreen() {
    const k = today(), d = Store.day(k);
    openSheet(`<h2>Temps d'écran aujourd'hui</h2><p class="help">Réglages › Temps d'écran › Tout afficher : recopie le total du jour.</p>${minutesInput('scr', d.screenMin)}<button class="pill primary" id="ok">Enregistrer</button>`, () => {
      $('#scr-h').focus();
      $('#ok').onclick = () => { const v = readMinutes('scr'); if (v != null) { Store.patchDay(k, { screenMin: v }); toast('Temps d’écran noté'); } sheet.close(); };
    });
  }
  function sheetSteps() {
    const k = today(), d = Store.day(k);
    openSheet(`<h2>Pas d'aujourd'hui</h2><p class="help">Normalement rempli tout seul par le raccourci. Tu peux corriger ici.</p><label>Pas<input class="field" id="st" type="number" inputmode="numeric" value="${d.steps ?? ''}"></label><button class="pill primary" id="ok">Enregistrer</button>`, () => {
      $('#ok').onclick = () => { const v = $('#st').value; Store.patchDay(k, { steps: v === '' ? null : +v }); sheet.close(); };
    });
  }
  function sheetSleep() {
    const k = today(), s = Store.day(k).sleep || {};
    openSheet(`<h2>Sommeil de la nuit</h2><p class="help">Normalement rempli tout seul par le raccourci du matin.</p><div class="two"><label>Coucher<input class="field" id="bed" type="time" value="${s.bed || ''}"></label><label>Lever<input class="field" id="wake" type="time" value="${s.wake || ''}"></label></div><button class="pill primary" id="ok">Enregistrer</button>`, () => {
      $('#ok').onclick = () => {
        const bed = $('#bed').value, wake = $('#wake').value;
        if (bed && wake) { let min = toMin(wake) - toMin(bed); if (min < 0) min += 1440; Store.patchDay(k, { sleep: { bed, wake, min } }); }
        sheet.close();
      };
    });
  }

  function sheetRoutine(r) {
    const isNew = !r;
    r = r || { id: 'r' + Date.now().toString(36), name: '', time: '08:00', days: [1, 2, 3, 4, 5, 6, 7], auto: null, detail: '' };
    let days = r.days.slice();
    const autos = [['', 'Un tap'], ['wake', 'Heure de lever'], ['steps', 'Objectif de pas'], ['session', 'Séance'], ['screen', "Temps d'écran noté"]];
    openSheet(`<h2>${isNew ? 'Nouvelle routine' : 'Modifier la routine'}</h2>
      <label>Nom<input class="field" id="rn" value="${esc(r.name)}"></label>
      <div class="two"><label>Heure<input class="field" id="rt" type="time" value="${r.time}"></label><label>Validation<select class="field" id="ra">${autos.map(([v, l]) => `<option value="${v}" ${String(r.auto || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <label>Précision<input class="field" id="rd" value="${esc(r.detail || '')}"></label>
      <div><p class="small" style="margin-bottom:6px">Jours</p><div class="days">${DOW.map((x, i) => `<button type="button" data-d="${i + 1}" class="${days.includes(i + 1) ? 'on' : ''}" aria-pressed="${days.includes(i + 1)}" aria-label="${DOW_LONG[i]}">${x}</button>`).join('')}</div></div>
      <div class="row-btns"><button class="pill primary" id="ok">Enregistrer</button>${isNew ? '' : '<button class="pill" id="del">Supprimer</button>'}</div>`, () => {
      sheet.querySelectorAll('.days button').forEach(b => b.onclick = () => { const n = +b.dataset.d; days = days.includes(n) ? days.filter(x => x !== n) : [...days, n].sort(); b.classList.toggle('on'); b.setAttribute('aria-pressed', days.includes(n)); });
      $('#ok').onclick = () => {
        const name = $('#rn').value.trim(); if (!name) { $('#rn').focus(); return; }
        const upd = Object.assign({}, r, { name, time: $('#rt').value || r.time, auto: $('#ra').value || null, detail: $('#rd').value.trim(), days: days.length ? days : [1, 2, 3, 4, 5, 6, 7] });
        const list = S().routines.filter(x => x.id !== r.id); list.push(upd);
        Store.setState('routines', list); sheet.close();
      };
      const del = $('#del'); if (del) del.onclick = () => { if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = 'Confirmer la suppression'; return; } Store.setState('routines', S().routines.filter(x => x.id !== r.id)); sheet.close(); };
    });
  }

  function sheetSettings() {
    const sv = Store.server;
    openSheet(`<h2>Réglages</h2>
      <p class="help">${sv ? 'Synchronisation active : les Raccourcis et le PC voient les mêmes données.' : "Pour l'instant, tes données restent sur cet appareil. Relie le serveur pour que les Raccourcis iOS remplissent l'app tout seuls."}</p>
      <label>Code d'accès personnel<input class="field" id="ss" type="password" value="${esc(sv ? sv.secret : '')}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      <details><summary class="small" style="cursor:pointer;padding:6px 0">Serveur (avancé)</summary>
        <label style="margin-top:8px">Adresse du serveur<input class="field" id="su" value="${esc(sv ? sv.url : Store.defaults.url)}" autocomplete="off"></label>
        <label style="margin-top:8px">Clé publique (anon)<input class="field" id="sk" value="${esc(sv ? sv.key : Store.defaults.key)}" autocomplete="off"></label>
      </details>
      <div class="row-btns"><button class="pill primary" id="sc">${sv ? 'Mettre à jour' : 'Relier'}</button>${sv ? '<button class="pill" id="sd">Délier</button><button class="pill" id="sp">Synchroniser</button>' : ''}</div>
      ${sv ? `<label>Google Agenda (adresse secrète au format iCal)<input class="field" id="si" placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      <p class="help">Google Agenda sur ordinateur › Paramètres › ton agenda › « Adresse secrète au format iCal ». Laisse vide pour ne rien changer.</p>
      <div class="row-btns"><button class="pill" id="sa">Enregistrer l'agenda</button></div>` : ''}
      <label>Objectif de pas<input class="field" id="sg" type="number" inputmode="numeric" value="${goal()}"></label>
      <div class="row-btns"><button class="pill" id="ex">Exporter mes données</button></div>
      <p class="small">Bonjour Clem · version 1</p>`, () => {
      $('#sg').onchange = e => { Store.setState('prefs', Object.assign({}, S().prefs, { stepsGoal: +e.target.value || 10000 })); };
      $('#sc').onclick = async () => {
        const conf = { url: $('#su').value.trim(), key: $('#sk').value.trim(), secret: $('#ss').value };
        if (!conf.secret) { toast('Entre ton code d’accès'); return; }
        try { await Store.connect(conf); toast('Serveur relié'); sheet.close(); }
        catch (e) { console.error(e); toast(/incorrect|28000/.test(e.message) ? 'Code d’accès incorrect' : 'Connexion impossible'); }
      };
      const sd = $('#sd'); if (sd) sd.onclick = () => { Store.disconnect(); toast('Serveur délié'); sheet.close(); };
      const sp = $('#sp'); if (sp) sp.onclick = async () => { try { await Store.syncAgenda(true).catch(() => {}); await Store.pull(); toast('À jour'); } catch (e) { toast('Pas de réseau'); } };
      const sa = $('#sa'); if (sa) sa.onclick = async () => {
        const url = $('#si').value.trim();
        if (!/^https:\/\/\S+\.ics/.test(url)) { toast('Colle l’adresse qui finit par .ics'); return; }
        try { await Store.setAgendaLink(url); toast('Agenda relié'); sheet.close(); }
        catch (e) { console.error(e); toast('Agenda illisible : vérifie l’adresse'); }
      };
      $('#ex').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([Store.exportJSON()], { type: 'application/json' })); a.download = 'bonjour-clem-' + today() + '.json'; a.click(); };
    });
  }

  view.addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const act = el.dataset.act, k = today();
    const r = el.dataset.id && S().routines.find(x => x.id === el.dataset.id);
    switch (act) {
      case 'done': setDone(r, k, true); toast('Bien joué'); break;
      case 'toggle': setDone(r, k, !isDone(r, k)); break;
      case 'session': addSession(el.dataset.type); break;
      case 'trip-new': sheetTrip(null); break;
      case 'trip-edit': sheetTrip((S().trips || []).find(x => x.id === el.dataset.id)); break;
      case 'ticket-open': openTicket(el.dataset.path); break;
      case 'pick-session': openSheet(`<h2>Séance du jour</h2><div class="grid2"><button class="pill primary" data-type="salle">Salle</button><button class="pill primary" data-type="natation">Natation</button></div>`, () => { document.querySelectorAll('#sheet [data-type]').forEach(b => b.onclick = () => { addSession(b.dataset.type); sheet.close(); }); }); break;
      case 'screen': sheetScreen(); break;
      case 'edit-steps': sheetSteps(); break;
      case 'edit-sleep': sheetSleep(); break;
      case 'settings': sheetSettings(); break;
      case 'routine-edit': sheetRoutine(r); break;
      case 'routine-new': sheetRoutine(null); break;
      case 'todo-quick': { const v = $('#cmd-in').value.trim(); if (v) { addTodo(v); } else $('#cmd-in').focus(); break; }
      case 'todo-del': e.preventDefault(); Store.setState('todos', S().todos.filter(t => t.id !== el.dataset.id)); break;
      case 'sug-yes': view.onSug && view.onSug.act && view.onSug.act(); // puis on masque
      // fallthrough
      case 'sug-no': if (view.onSug) Store.setState('prefs', Object.assign({}, S().prefs, { dismissed: Object.assign({}, S().prefs.dismissed, { [view.onSug.id]: true }) })); break;
    }
  });
  view.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role=button]')) { e.preventDefault(); e.target.click(); } });
  view.addEventListener('change', e => {
    const id = e.target.dataset.todo; if (!id) return;
    Store.setState('todos', S().todos.map(t => t.id === id ? Object.assign({}, t, { done: e.target.checked }) : t));
  });

  /* ---------- Navigation ---------- */
  const ROUTES = { '': 'today', aujourdhui: 'today', semaine: 'week', annee: 'year', '2027': 'year', routines: 'routines', voyages: 'trips' };
  function onHash() {
    const h = location.hash.replace(/^#\/?/, '');
    // Liens d'action pour Raccourcis / widgets : #/seance/salle, #/fait/ecrans, #/ecran
    const [a, b] = h.split('/');
    if (a === 'seance') { addSession(b === 'natation' ? 'natation' : 'salle'); history.replaceState(null, '', '#aujourdhui'); }
    else if (a === 'fait') { const r = S().routines.find(x => x.id === b); if (r) { setDone(r, today(), true); toast('Bien joué'); } history.replaceState(null, '', '#aujourdhui'); }
    else if (a === 'ecran') { history.replaceState(null, '', '#aujourdhui'); route = 'today'; render(); sheetScreen(); return; }
    route = ROUTES[a] || 'today';
    render();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', onHash);

  Store.onChange(() => { if (!sheet.open) render(); });
  sheet.addEventListener('close', render);

  // Rafraîchit à la reprise (l'app reste souvent ouverte en arrière-plan)
  let lastDay = today();
  async function refresh() {
    try { await Store.pull(); } catch (e) { console.warn(e); }
    if (today() !== lastDay) { lastDay = today(); render(); }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  setInterval(() => { if (!document.hidden && !sheet.open) render(); }, 60000);

  onHash();
  refresh();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
})();
