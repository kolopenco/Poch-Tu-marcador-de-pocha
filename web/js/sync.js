/*
 * Poch! web · grupos de juego sincronizados con Firebase (por REST, sin librerías).
 *
 * Cada grupo vive en el Firebase de quien lo creó. La app pública no lleva ninguna dirección:
 * la invitación trae el proyecto (apiKey + projectId), el id del grupo y su clave secreta.
 *
 * Firestore:
 *   groups/{g}                 { name, owner, key, created }
 *   groups/{g}/members/{uid}   { key, player, name, joined }   (player vacío = aún sin confirmar quién es)
 *   groups/{g}/players/{id}    { json, updatedAt }
 *   groups/{g}/games/{id}      { json, updatedAt, by, deleted }
 *
 * Cada móvil guarda, por grupo, un mapa ids { idEnElGrupo: idLocal } para que «Mich» del grupo y
 * «Mich» del móvil sean la misma persona aunque se crearan en móviles distintos.
 */
(function () {
  'use strict';
  const P = window.P, E = window.Engine, st = P.st;

  // Direcciones de Google (se pueden cambiar para las pruebas con un servidor simulado)
  let EP = { auth: 'https://identitytoolkit.googleapis.com/v1', token: 'https://securetoken.googleapis.com/v1', fs: 'https://firestore.googleapis.com/v1' };
  try { const o = JSON.parse(localStorage.getItem('poch.endpoints') || 'null'); if (o) EP = o; } catch (e) { /* normal */ }

  const tokens = {};   // groupId → { idToken, exp }

  // ------------------------------------------------------------------ utilidades

  const rnd = (n) => {
    const a = new Uint8Array(n);
    crypto.getRandomValues(a);
    return Array.from(a, (b) => 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 57]).join('');
  };
  const b64u = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64u = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));

  async function http(method, url, body, idToken) {
    const headers = { 'Content-Type': 'application/json' };
    if (idToken) headers.Authorization = 'Bearer ' + idToken;
    let r;
    try {
      r = await fetch(url, { method, headers, body: body == null ? undefined : JSON.stringify(body) });
    } catch (e) {
      const err = new Error('Sin conexión'); err.offline = true; throw err;
    }
    const txt = await r.text();
    let data = null;
    try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
    if (!r.ok) {
      const msg = (data && data.error && (data.error.message || data.error.status)) || ('HTTP ' + r.status);
      const err = new Error(msg); err.status = r.status; throw err;
    }
    return data;
  }

  /** Lee apiKey y projectId de lo que pega el usuario (el bloque firebaseConfig o un JSON). */
  P.parseFirebaseConfig = (text) => {
    const t = String(text || '');
    const api = (t.match(/apiKey["']?\s*[:=]\s*["']([^"']+)["']/) || [])[1];
    const pid = (t.match(/projectId["']?\s*[:=]\s*["']([^"']+)["']/) || [])[1];
    return api && pid ? { apiKey: api.trim(), projectId: pid.trim() } : null;
  };

  P.WEB_URL = 'https://kolopenco.github.io/Poch-Tu-marcador-de-pocha/';
  P.inviteCode = (g) => b64u(JSON.stringify({ v: 1, p: g.projectId, k: g.apiKey, g: g.id, s: g.key, n: g.name }));
  P.inviteLink = (g) => P.WEB_URL + '#unirse=' + P.inviteCode(g);
  P.inviteText = (g) => 'Únete a mi grupo de Poch! «' + g.name + '»:\n' + P.inviteLink(g)
    + '\n\nCopia este mensaje y en Poch! ve a Ajustes › Grupos de juego › Unirse (se pega solo).'
    + '\niPhone: hazlo desde el icono de Poch! de tu pantalla de inicio. Si aún no la tienes, abre el enlace en Safari y añádela a la pantalla de inicio antes de unirte.';
  /** Acepta el enlace, el mensaje entero o solo el código. */
  P.parseInvite = (text) => {
    const t = String(text || '').trim();
    const m = t.match(/unirse=([A-Za-z0-9_-]+)/) || t.match(/^([A-Za-z0-9_-]{40,})$/);
    if (!m) return null;
    try {
      const o = JSON.parse(unb64u(m[1]));
      if (o.v !== 1 || !o.p || !o.k || !o.g || !o.s) return null;
      return { projectId: o.p, apiKey: o.k, id: o.g, key: o.s, name: o.n || 'Grupo' };
    } catch (e) { return null; }
  };

  // ------------------------------------------------------------------ Firestore

  const docPath = (g, rest) => 'projects/' + g.projectId + '/databases/(default)/documents/groups/' + g.id + (rest ? '/' + rest : '');
  const strF = (v) => ({ stringValue: String(v) });
  const fromF = (f) => {
    if (!f) return null;
    if ('stringValue' in f) return f.stringValue;
    if ('booleanValue' in f) return f.booleanValue;
    if ('integerValue' in f) return Number(f.integerValue);
    if ('timestampValue' in f) return f.timestampValue;
    if ('nullValue' in f) return null;
    return null;
  };
  // Marca de tiempo con 9 decimales siempre, para poder compararlas como texto
  const normTs = (t) => String(t || '').replace(/(\.\d+)?Z$/, (m, f) => '.' + (((f || '.').slice(1)) + '000000000').slice(0, 9) + 'Z');
  const fields = (doc) => { const o = {}; for (const k of Object.keys(doc.fields || {})) o[k] = fromF(doc.fields[k]); if (o.updatedAt) o.updatedAt = normTs(o.updatedAt); return o; };
  const docId = (doc) => doc.name.split('/').pop();

  async function signUp(g) {
    const r = await http('POST', EP.auth + '/accounts:signUp?key=' + encodeURIComponent(g.apiKey), { returnSecureToken: true });
    g.uid = r.localId; g.refresh = r.refreshToken;
    tokens[g.id] = { idToken: r.idToken, exp: Date.now() + (Number(r.expiresIn || 3600) - 120) * 1000 };
  }

  // Identidad «a medio unirse»: si se vuelve a abrir la invitación se reutiliza en vez de crear otra
  const JKEY = 'poch.joining';
  const joining = () => { try { return JSON.parse(localStorage.getItem(JKEY) || '{}') || {}; } catch (e) { return {}; } };
  const setJoining = (id, v) => { try { const o = joining(); if (v) o[id] = v; else delete o[id]; localStorage.setItem(JKEY, JSON.stringify(o)); } catch (e) { /* da igual */ } };

  const badIdentity = (e) => !e.offline && e.status >= 400 && e.status < 500 && e.status !== 429;

  async function token(g) {
    const t = tokens[g.id];
    if (t && t.exp > Date.now()) return t.idToken;
    if (g.refresh) {
      try {
        const r = await http('POST', EP.token + '/token?key=' + encodeURIComponent(g.apiKey), { grant_type: 'refresh_token', refresh_token: g.refresh });
        g.refresh = r.refresh_token; g.uid = r.user_id;
        tokens[g.id] = { idToken: r.id_token, exp: Date.now() + (Number(r.expires_in || 3600) - 120) * 1000 };
        return r.id_token;
      } catch (e) {
        // Solo si Google dice que la identidad ya no vale se crea otra; un fallo pasajero (500, 503, 429…)
        // no puede hacer perder la identidad ni el papel de creador.
        if (!badIdentity(e)) throw e;
      }
    }
    await signUp(g);
    await writeMember(g);
    P.save();
    return tokens[g.id].idToken;
  }

  async function commit(g, writes) {
    const tk = await token(g);
    for (let i = 0; i < writes.length; i += 400) {
      await http('POST', EP.fs + '/projects/' + g.projectId + '/databases/(default)/documents:commit', { writes: writes.slice(i, i + 400) }, tk);
    }
  }

  async function query(g, collection, since) {
    const tk = await token(g);
    const q = { from: [{ collectionId: collection }], orderBy: [{ field: { fieldPath: 'updatedAt' } }] };
    if (since) q.where = { fieldFilter: { field: { fieldPath: 'updatedAt' }, op: 'GREATER_THAN', value: { timestampValue: since } } };
    const r = await http('POST', EP.fs + '/' + docPath(g) + ':runQuery', { structuredQuery: q }, tk);
    return (r || []).filter((x) => x.document).map((x) => x.document);
  }

  function writeMember(g) {
    const me = g.me ? P.player(g.me) : null;
    const name = me ? me.name : (g.me && g.meName) || '';
    return http('POST', EP.fs + '/projects/' + g.projectId + '/databases/(default)/documents:commit', {
      writes: [{
        update: {
          name: docPath(g, 'members/' + g.uid),
          fields: { key: strF(g.key), player: strF(remoteId(g, g.me) || ''), name: strF(name), joined: strF(Date.now()) },
        },
      }],
    }, tokens[g.id].idToken);
  }

  const upd = (name, f) => ({ update: { name, fields: f }, updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }] });

  // ------------------------------------------------------------------ ids grupo ↔ móvil

  const localId = (g, rid) => (g.ids && g.ids[rid]) || rid;
  function remoteId(g, lid) {
    if (!lid) return null;
    for (const r of Object.keys(g.ids || {})) if (g.ids[r] === lid) return r;
    return lid;
  }
  function inverse(g) { const m = {}; for (const r of Object.keys(g.ids || {})) m[g.ids[r]] = r; return m; }

  // ------------------------------------------------------------------ crear, unirse, salir

  P.groupById = (id) => (st.groups || []).find((g) => g.id === id);
  /** Grupos a los que pertenece un jugador de este móvil. */
  P.groupsOf = (pid) => (st.groups || []).filter((g) => g.me === pid || (g.roster && g.roster[remoteId(g, pid)]));
  P.groupNames = (pid) => {
    const n = P.groupsOf(pid).map((g) => g.name);
    return n.length ? (n.length > 1 ? n.slice(0, -1).join(', ') + ' y ' + n[n.length - 1] : n[0]) : null;
  };

  /** Crea un grupo nuevo en el Firebase indicado. me = id local de «quién eres tú». */
  P.createGroup = async (cfg, name, me) => {
    const g = { id: rnd(20), key: rnd(24), name, apiKey: cfg.apiKey, projectId: cfg.projectId, owner: true, me, ids: {}, roster: {}, pending: [], lastPlayers: null, lastGames: null, lastSync: 0 };
    await signUp(g);
    const tk = tokens[g.id].idToken;
    await http('POST', EP.fs + '/projects/' + g.projectId + '/databases/(default)/documents:commit', {
      writes: [{ update: { name: docPath(g), fields: { name: strF(name), owner: strF(g.uid), key: strF(g.key), created: strF(Date.now()) } }, currentDocument: { exists: false } }],
    }, tk);
    await writeMember(g);
    st.groups = (st.groups || []).concat([g]);
    // Sube a «quién eres tú» para que los demás puedan elegirlo
    if (me) g.dirtyPlayers = [me];
    P.save();
    await P.syncGroup(g);
    return g;
  };

  /** Primer paso de unirse: entra con la clave y descarga jugadores y partidas del grupo (sin aplicarlos aún). */
  P.joinFetch = async (inv) => {
    const g = { id: inv.id, key: inv.key, name: inv.name, apiKey: inv.apiKey, projectId: inv.projectId, owner: false, me: null, ids: {}, roster: {}, pending: [], lastPlayers: null, lastGames: null, lastSync: 0 };
    // Si ya estuve y me quitaron, se reutiliza la misma identidad (así no salgo repetido)
    const prev = joining()[g.id] || P.groupById(g.id);
    if (prev && prev.refresh && prev.apiKey === g.apiKey) { g.refresh = prev.refresh; delete tokens[g.id]; }
    if (g.refresh) {
      try { await token(g); } catch (e) { if (!badIdentity(e) && e.status !== 403) throw e; g.refresh = null; }
    }
    if (!g.refresh || !tokens[g.id]) await signUp(g);
    setJoining(g.id, { refresh: g.refresh, apiKey: g.apiKey });
    // Entra sin nombre (necesario para ver los jugadores); no cuenta como miembro hasta confirmar
    await writeMember(g);
    const tk = tokens[g.id].idToken;
    try { const gd = fields(await http('GET', EP.fs + '/' + docPath(g), null, tk)); if (gd.name) g.name = gd.name; } catch (e) { /* el nombre de la invitación vale */ }
    const players = (await query(g, 'players')).map((d) => JSON.parse(fields(d).json || '{}')).filter((p) => p.id);
    const games = (await query(g, 'games')).map((d) => fields(d)).filter((f) => !f.deleted && f.json).map((f) => E.normGame(JSON.parse(f.json)));
    const claimed = {};
    try {
      const r = await http('GET', EP.fs + '/' + docPath(g, 'members') + '?pageSize=300', null, tk);
      for (const d of (r && r.documents) || []) {
        const f = fields(d);
        if (docId(d) !== g.uid && f.player) claimed[f.player] = (claimed[f.player] || 0) + 1;
      }
    } catch (e) { /* no es imprescindible */ }
    return { g, players, games, claimed };
  };

  /** Se ha salido de «¿Quién eres tú?» sin confirmar: se borra la entrada provisional. */
  P.joinCancel = async (g) => {
    try { if (tokens[g.id]) await http('DELETE', EP.fs + '/' + docPath(g, 'members/' + g.uid), null, tokens[g.id].idToken); } catch (e) { /* la limpia el creador */ }
  };
  const unconfirmed = (m) => !m.player;

  /** Segundo paso: aplica el emparejamiento elegido (map: idGrupo → idLocal|null) y queda unido. */
  P.joinApply = async (g, map, meRemote, meNewName, meName) => {
    // Nombre de quien se une, aunque aún no esté entre los jugadores de este móvil (se baja al sincronizar)
    g.meName = meNewName || meName || '';
    g.ids = {};
    for (const r of Object.keys(map)) if (map[r]) g.ids[r] = map[r];
    if (meNewName) {
      const p = { id: P.newId('j'), name: meNewName, color: P.nextColor(), created: Date.now(), updated: Date.now() };
      st.players.push(p);
      g.me = p.id;
      g.dirtyPlayers = [p.id];
    } else g.me = localId(g, meRemote);
    if (!meNewName && meRemote && !Object.prototype.hasOwnProperty.call(map, meRemote)) g.dirtyPlayers = [g.me];
    const old = P.groupById(g.id);
    if (old) { g.pending = (old.pending || []).slice(); g.deleted = (old.deleted || []).slice(); }   // volvía a entrar: no se pierde lo que faltaba por subir
    st.groups = (st.groups || []).filter((x) => x.id !== g.id).concat([g]);
    P.save();
    // Primero quién eres (ya cuentas como miembro), luego «tú» en la lista de jugadores, luego lo demás
    try {
      await writeMember(g);
      setJoining(g.id, null);
      const p = g.me && (g.dirtyPlayers || []).indexOf(g.me) >= 0 ? P.player(g.me) : null;
      if (p) {
        const rid = remoteId(g, p.id);
        await commit(g, [upd(docPath(g, 'players/' + rid), { json: strF(JSON.stringify({ id: rid, name: p.name, color: p.color, created: p.created || 0, updated: p.updated || 0 })) })]);
        g.roster[rid] = true;
        g.dirtyPlayers = g.dirtyPlayers.filter((x) => x !== p.id);
        P.save();
      }
    } catch (e) { return { newGames: 0, updatedGames: 0, players: 0, uploaded: 0, error: e }; }
    try { return await P.syncGroup(g); } catch (e) { return { newGames: 0, updatedGames: 0, players: 0, uploaded: 0, error: e }; }
  };

  /** Sube jugadores de este móvil al grupo (para que aparezcan en todos los móviles, tengan app o no). */
  P.addPlayersToGroup = async (g, ids) => {
    g.dirtyPlayers = g.dirtyPlayers || [];
    for (const id of ids) if (g.dirtyPlayers.indexOf(id) < 0) g.dirtyPlayers.push(id);
    P.save();
    return P.syncGroup(g);
  };

  P.leaveGroup = async (g) => {
    try {
      const tk = await token(g);
      await http('DELETE', EP.fs + '/' + docPath(g, 'members/' + g.uid), null, tk);
    } catch (e) { /* aunque falle, se sale en este móvil */ }
    st.groups = st.groups.filter((x) => x.id !== g.id);
    for (const game of st.games) if (game.group === g.id) delete game.group;
    P.save();
  };

  /** Móviles del grupo que ya han dicho quién son. Al creador se le borran los intentos a medias de hace más de una hora. */
  P.groupMembers = async (g) => {
    const tk = await token(g);
    const r = await http('GET', EP.fs + '/' + docPath(g, 'members') + '?pageSize=300', null, tk);
    const all = ((r && r.documents) || []).map((d) => Object.assign({ uid: docId(d) }, fields(d)));
    if (g.owner) {
      for (const m of all) {
        if (m.uid !== g.uid && unconfirmed(m) && Date.now() - Number(m.joined || 0) > 3600e3) {
          http('DELETE', EP.fs + '/' + docPath(g, 'members/' + m.uid), null, tk).catch(() => {});
        }
      }
    }
    return all.filter((m) => m.uid === g.uid || !unconfirmed(m));
  };

  P.removeMember = async (g, uid) => {
    const tk = await token(g);
    await http('DELETE', EP.fs + '/' + docPath(g, 'members/' + uid), null, tk);
  };

  /** Cambia la clave: las invitaciones antiguas dejan de servir (quien ya está, sigue). */
  P.rotateKey = async (g) => {
    const key = rnd(24);
    const tk = await token(g);
    await http('POST', EP.fs + '/projects/' + g.projectId + '/databases/(default)/documents:commit', { writes: [{ update: { name: docPath(g), fields: { key: strF(key) } }, updateMask: { fieldPaths: ['key'] } }] }, tk);
    g.key = key;
    await writeMember(g);
    P.save();
  };

  P.renameGroup = async (g, name) => {
    const tk = await token(g);
    await http('POST', EP.fs + '/projects/' + g.projectId + '/databases/(default)/documents:commit', { writes: [{ update: { name: docPath(g), fields: { name: strF(name) } }, updateMask: { fieldPaths: ['name'] } }] }, tk);
    g.name = name;
    P.save();
  };

  // ------------------------------------------------------------------ marcar cambios

  /** Una partida del grupo ha cambiado (cerrada, corregida o borrada): se sube en la próxima sincronización. */
  P.markGame = (game) => {
    if (!game || !game.group) return;
    const g = P.groupById(game.group);
    if (!g) return;
    game.updated = Math.max(Date.now(), (game.updated || 0) + 1);
    if (g.pending.indexOf(game.id) < 0) g.pending.push(game.id);
    P.save();
  };
  /** Partidas jugadas sin grupo (de antes de unirse o con «Sin grupo») que se pueden subir. */
  P.looseGames = () => st.games.filter((x) => !x.group && x.status !== E.ACTIVE);
  /** Pasa partidas sin grupo al grupo y las sube. */
  P.shareGames = async (g, games) => {
    for (const x of games) { x.group = g.id; P.markGame(x); }
    P.save();
    return P.syncGroup(g);
  };
  P.markDeleted = (game) => {
    const g = game && game.group && P.groupById(game.group);
    if (!g) return;
    (g.deleted = g.deleted || []).push(game.id);
    g.pending = g.pending.filter((x) => x !== game.id);
    P.save();
  };
  P.markPlayer = (p) => {
    p.updated = Math.max(Date.now(), (p.updated || 0) + 1);
    for (const g of st.groups || []) {
      const rid = remoteId(g, p.id);
      if (g.roster[rid] || g.me === p.id) { g.dirtyPlayers = g.dirtyPlayers || []; if (g.dirtyPlayers.indexOf(p.id) < 0) g.dirtyPlayers.push(p.id); }
    }
    P.save();
  };

  // ------------------------------------------------------------------ sincronizar

  let running = null, again = false;
  P.syncing = () => !!running;

  /** Sincroniza todos los grupos. Devuelve { newGames, updatedGames, players, errors[] }. */
  P.syncAll = async () => {
    if (running) { again = true; return running; }      // lo que se marque mientras tanto se sube en otra vuelta
    running = (async () => {
      const tot = { newGames: 0, updatedGames: 0, players: 0, uploaded: 0, errors: [] };
      do {
        again = false;
        tot.errors = [];
        for (const g of (st.groups || []).slice()) {
          try {
            const r = await P.syncGroup(g);
            tot.newGames += r.newGames; tot.updatedGames += r.updatedGames; tot.players += r.players; tot.uploaded += r.uploaded;
          } catch (e) { tot.errors.push({ group: g, error: e }); if (e.kicked) tot.kicked = g; }
        }
      } while (again);
      return tot;
    })();
    try { return await running; } finally { running = null; }
  };

  const locks = {};
  /** Sincroniza un grupo. Si ya se está sincronizando, espera a que acabe y vuelve a empezar. */
  P.syncGroup = (g) => {
    const prev = locks[g.id] || Promise.resolve();
    const run = prev.catch(() => {}).then(() => syncOne(g)).catch((e) => {
      // Denegado en un grupo que ya funcionaba: este móvil ya no está dentro (se avisa una sola vez)
      if (e.status === 403 && g.lastSync && !g.removed && P.groupById(g.id) === g) { g.removed = true; e.kicked = true; P.save(); }
      if (e.status === 403 && g.removed) e.gone = true;
      throw e;
    });
    locks[g.id] = run;
    run.finally(() => { if (locks[g.id] === run) delete locks[g.id]; }).catch(() => {});
    return run;
  };

  async function syncOne(g) {
    const res = { newGames: 0, updatedGames: 0, players: 0, uploaded: 0 };
    const gone = () => P.groupById(g.id) !== g;       // ha salido del grupo o se ha restaurado una copia a mitad
    if (gone()) return res;
    // 0) Nombre e invitación del grupo, por si el creador los ha cambiado
    const tk = await token(g);
    let gdoc = null;
    try { gdoc = fields(await http('GET', EP.fs + '/' + docPath(g), null, tk)); } catch (e) { if (e.status !== 404) throw e; }
    if (gdoc && gdoc.name) g.name = gdoc.name;
    if (gdoc && gdoc.key) g.key = gdoc.key;
    // 1) Bajar jugadores y partidas nuevos o cambiados
    const pd = await query(g, 'players', g.lastPlayers);
    const gd = await query(g, 'games', g.lastGames);
    if (gone()) return res;
    for (const d of pd) {
      const f = fields(d);
      let rp;
      try { rp = JSON.parse(f.json || '{}'); } catch (e) { continue; }
      if (!rp.id) continue;
      g.roster[rp.id] = true;
      if (!g.lastPlayers || f.updatedAt > g.lastPlayers) g.lastPlayers = f.updatedAt;
      const lid = localId(g, rp.id);
      const lp = P.player(lid);
      if (!lp) { st.players.push({ id: lid, name: uniqueName(rp.name), color: rp.color, created: rp.created || Date.now() }); res.players++; }
      else if (lid === rp.id && (rp.updated || 0) > (lp.updated || 0)) {
        lp.name = rp.name; lp.color = rp.color; lp.updated = rp.updated;
        for (const x of st.games) if (x.order.indexOf(lp.id) >= 0) { x.names[lp.id] = lp.name; x.colors[lp.id] = lp.color; }
      }
    }
    // 2) Partidas: si las dos partes han cambiado, gana la corrección más reciente
    const people = {};
    for (const p of st.players) people[p.id] = p;
    for (const d of gd) {
      const f = fields(d);
      if (!g.lastGames || f.updatedAt > g.lastGames) g.lastGames = f.updatedAt;
      const id = docId(d);
      if ((g.deleted || []).indexOf(id) >= 0) continue;       // la he borrado yo: falta subir el borrado
      const cur = P.game(id), pending = g.pending.indexOf(id) >= 0;
      if (cur && cur.status === E.ACTIVE) continue;
      if (f.deleted) {
        if (!cur || (pending && Date.parse(f.updatedAt.slice(0, 23) + 'Z') < (cur.updated || 0))) continue;
        st.games = st.games.filter((x) => x !== cur);
        g.pending = g.pending.filter((x) => x !== id);
        res.updatedGames++;
        continue;
      }
      let game;
      try { game = E.remapGame(E.normGame(JSON.parse(f.json)), g.ids || {}, people); } catch (e) { continue; }
      game.group = g.id;
      if (!cur) { st.games.push(game); addMissing(game, people); res.newGames++; continue; }
      const theirs = game.updated || 0, mine = cur.updated || 0;
      cur.group = g.id;
      if (theirs > mine || (!theirs && !mine && !pending && f.by !== g.uid)) {
        P.setObj(cur, game);                                   // el mismo objeto: lo que esté abierto en pantalla no se queda viejo
        addMissing(cur, people);
        g.pending = g.pending.filter((x) => x !== id);
        res.updatedGames++;
      } else if (theirs === mine && !pending && f.by !== g.uid) P.setObj(cur, game);   // misma hora exacta: todos se quedan con la del grupo
      else if (theirs < mine && !pending) g.pending.push(id);  // en el grupo hay una más vieja que la mía: se vuelve a subir
    }
    // 3) Subir jugadores, partidas pendientes y borrados
    const inv = inverse(g);
    const writes = [];
    const playersToPush = new Set(g.dirtyPlayers || []);
    const sentGames = {}, sentDeleted = (g.deleted || []).slice(), sentPlayers = {};
    for (const id of g.pending) {
      const game = st.games.find((x) => x.id === id);
      if (game) for (const pid of game.order) if (!g.roster[inv[pid] || pid]) playersToPush.add(pid);
    }
    for (const pid of playersToPush) {
      const p = P.player(pid);
      if (!p) { sentPlayers[pid] = 0; continue; }
      const rid = inv[pid] || pid;
      writes.push(upd(docPath(g, 'players/' + rid), { json: strF(JSON.stringify({ id: rid, name: p.name, color: p.color, created: p.created || 0, updated: p.updated || 0 })) }));
      g.roster[rid] = true;
      sentPlayers[pid] = p.updated || 0;
    }
    for (const id of g.pending) {
      const game = st.games.find((x) => x.id === id);
      if (!game) { sentGames[id] = 0; continue; }
      if (game.status === E.ACTIVE) continue;            // se subirá al cerrarla
      sentGames[id] = game.updated || 0;
      const out = E.clean(E.remapGame(game, inv, {}));
      delete out.group;
      // El nombre que ven los demás es el del jugador en el grupo
      writes.push(upd(docPath(g, 'games/' + id), { json: strF(JSON.stringify(out)), by: strF(g.uid || ''), deleted: { booleanValue: false } }));
      res.uploaded++;
    }
    for (const id of g.deleted || []) writes.push(upd(docPath(g, 'games/' + id), { json: strF(''), by: strF(g.uid || ''), deleted: { booleanValue: true } }));
    if (writes.length) await commit(g, writes);
    if (gone()) return res;
    // Solo se quita lo que se ha subido tal como está ahora: lo que haya cambiado durante la subida sigue pendiente
    const stamp = (x) => (x && x.updated) || 0;
    g.pending = g.pending.filter((x) => !(x in sentGames) || stamp(P.game(x)) !== sentGames[x]);
    g.deleted = (g.deleted || []).filter((x) => sentDeleted.indexOf(x) < 0);
    g.dirtyPlayers = (g.dirtyPlayers || []).filter((x) => !(x in sentPlayers) || stamp(P.player(x)) !== sentPlayers[x]);
    g.lastSync = Date.now();
    delete g.removed;
    // Una vez: vuelve a apuntar el nombre de este móvil en el grupo (antes podía quedar vacío)
    if (g.memberV !== 2 && g.me && P.player(g.me)) { try { await writeMember(g); g.memberV = 2; } catch (e) { /* otra vez será */ } }
    P.save();
    return res;
  }

  /** Jugadores de una partida que ya no están en la lista (se borraron en este móvil): vuelven a aparecer. */
  function addMissing(game, people) {
    for (const id of game.order) {
      if (P.player(id)) continue;
      const p = { id, name: uniqueName(game.names[id] || 'Jugador'), color: game.colors[id], created: Date.now() };
      st.players.push(p); people[id] = p;
      game.names[id] = p.name;
    }
  }

  function uniqueName(name) {
    let n = name, k = 2;
    while (P.nameTaken(n)) n = name + ' ' + k++;
    return n;
  }

  /** Sincroniza en segundo plano y avisa solo si hay novedades o un error que merece la pena. */
  P.syncQuiet = async (announce) => {
    if (!(st.groups || []).length) return;
    const r = await P.syncAll();
    const news = r.newGames + r.updatedGames;
    if (news || r.players) {
      P.refreshIfIdle();
      const parts = [];
      if (r.newGames) parts.push(P.plural(r.newGames, 'partida nueva', 'partidas nuevas'));
      if (r.updatedGames) parts.push(P.plural(r.updatedGames, 'partida actualizada', 'partidas actualizadas'));
      P.toast(parts.length ? 'Grupo: ' + parts.join(' · ') : 'Grupo actualizado');
    }
    else if (announce && r.uploaded) P.toast('Partida subida al grupo');
    const err = r.errors.find((x) => !x.error.offline);
    if (r.kicked) {
      const msg = 'Este móvil ya no tiene acceso a «' + r.kicked.name + '». Puede que el creador lo haya quitado.\n\nTus partidas siguen aquí. Para volver, pide una invitación nueva y pulsa «Unirse con una invitación».';
      if (P.hasOverlay()) P.toast('Ya no tienes acceso a «' + r.kicked.name + '»'); else P.info('Ya no estás en el grupo', msg);
    } else if (err && announce) P.toast('No se pudo sincronizar «' + err.group.name + '»');
    else if (announce && r.errors.some((x) => x.error.offline && x.group.pending.length)) P.toast('Sin conexión: se subirá al grupo más tarde');
  };
})();
