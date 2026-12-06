/* Hazbincard – MULTIJOUEUR EN LIGNE (salles publiques, adversaire, spectateurs).
   Architecture : l'HÔTE exécute le moteur (sim-moteur.js) et fait foi. L'adversaire et les spectateurs reçoivent
   uniquement leur « vue » de la partie (main cachée de l'autre joueur) et renvoient leurs choix.
   Transport : sim-reseau.js (MQTT). */
(function () {
"use strict";
const { Lien, T, rid } = Reseau;
const $ = s => document.querySelector(s);
const MOTS = ["Bloqueur", "Initiative", "Initiative : Personnage", "Double attaque", "Bannissement"];
let data, L = null, session = null; const salles = new Map();
const ver = () => data.cartes.length + ":" + JSON.stringify(data.effets).length;
const DEF = d => ({ id: d.id, nom: d.nom, serie: d.serie, type_carte: d.type_carte, cout: d.cout, puissance: d.puissance, contre: d.contre, vie: d.vie, attribut: d.attribut, rarete: d.rarete, couleurs: d.couleurs, familles: d.familles });
const alerte = html => { $("#alerteReseau").innerHTML = html || ""; };
const nettoyer = (s, n = 24) => String(s || "").replace(/[<>]/g, "").trim().slice(0, n);

/* ===================== HÔTE ===================== */
class Hote {
  constructor({ salle, pseudo, deck, premier }) { Object.assign(this, { salle, pseudo, deck, premier }); this.id = rid(6); this.cid = rid(12); this.guest = null; this.specs = new Map(); this.jeu = null; this.pend = null; this.pid = 0; this.tamponLog = []; this.fini = false; this.hbN = 0; }
  async ouvrir() {
    this.lien = new Lien();
    await this.lien.ouvrir({ topic: T.lobby(this.id), payload: "", retain: true });
    this.lien.sub(T.in(this.id), m => m && this.recevoir(m));
    this.publierSalle();
    this.timer = setInterval(() => this.battement(), 5000);
  }
  info() {
    const L = data.cartes.find(c => c.id == this.deck.leader);
    return { id: this.id, salle: this.salle, hote: this.pseudo, leader: L ? L.nom : "?", etat: this.fini ? "terminée" : this.jeu ? "en cours" : "attente", joueurs: 1 + (this.guest ? 1 : 0), specs: this.specs.size, ver: ver() };
  }
  publierSalle() { if (!this.fini) this.lien.pub(T.lobby(this.id), this.info(), true); }
  envoyer(cid, m) { this.lien.pub(T.c(this.id, cid), m); }
  /* ----- messages entrants ----- */
  recevoir(m) {
    const g = this.guest;
    if (m.t === "hello") return this.hello(m);
    if (m.t === "chat") { const nom = g && m.cid === g.cid ? g.nom : this.specs.get(m.cid)?.nom; if (nom && m.txt) this.chat(nom, m.txt); return; }
    if (this.specs.has(m.cid)) { const s = this.specs.get(m.cid); s.seen = Date.now(); if (m.t === "bye") { this.specs.delete(m.cid); this.publierSalle(); } return; }
    if (!g || m.cid !== g.cid) return;
    g.seen = Date.now();
    const j = this.jeu;
    switch (m.t) {
      case "ping": if (this.pend && m.seen < this.pend.id && Date.now() - this.pend.t > 6000) this.envoyerPrompt(); break;
      case "rep": { const p = this.pend; if (!p || m.id !== p.id) break; if (p.valide(m.v)) { this.pend = null; p.res(m.v); } else this.envoyerPrompt(); break; }
      case "act": { const c = j && j.parUid(m.uid); if (c && c.owner === 1 && typeof m.id === "string") j.agir(() => j.faire(c, m.id)); break; }
      case "man": { const c = j && j.parUid(m.uid); if (c && c.owner === 1 && /^[a-z+-]{2,8}$/.test(m.op)) j.agir(() => j.manuel(c, m.op)); break; }
      case "manj": if (j && /^[a-z_]{3,14}$/.test(m.op)) j.agir(() => j.manuelJoueur(1, m.op)); break;
      case "fin": if (j && j.actif === 1 && !j.occupe && j.phase === "main" && j.sortieMain) j.sortieMain(); break;
      case "aband": this.abandon(1); break;
    }
  }
  hello(m) {
    const refus = r => this.envoyer(m.cid, { t: "refus", raison: r });
    if (m.ver !== ver()) return refus("Versions des données différentes (cartes/effets). Rafraîchis la page (Ctrl+F5) des deux côtés.");
    const nom = nettoyer(m.nom) || "Invité", logs = this.jeu ? this.jeu.logs.slice(-60) : [];
    if (m.role === "spec") {
      this.specs.set(m.cid, { nom, seen: Date.now() }); this.envoyer(m.cid, { t: "ok", role: "spec", salle: this.salle, logs, hote: this.pseudo });
      this.log(`👁 ${nom} regarde la partie`); this.publierSalle(); this.diffuserMaintenant(); return;
    }
    if (this.guest && this.guest.cid === m.cid) {     /* reconnexion */
      this.guest.seen = Date.now(); this.envoyer(m.cid, { t: "ok", role: "joueur", seat: 1, salle: this.salle, logs, hote: this.pseudo }); this.diffuserMaintenant(); if (this.pend) this.envoyerPrompt(); return;
    }
    if (this.guest || this.jeu) return refus("Cette partie est déjà complète : tu peux la regarder en spectateur.");
    const d = m.deck && { leader: m.deck.leader, cartes: m.deck.cartes, variantes: m.deck.variantes || {}, nom: "Deck de " + nom, confiance: true };
    const pb = d ? SIM.validerDeck(data, d) : ["Deck manquant"];
    if (pb.length) return refus("Deck illégal : " + pb.join(" ; "));
    this.guest = { cid: m.cid, nom, deck: d, seen: Date.now() };
    this.envoyer(m.cid, { t: "ok", role: "joueur", seat: 1, salle: this.salle, logs: [], hote: this.pseudo });
    this.demarrer();
  }
  /* ----- partie ----- */
  demarrer() {
    $("#attente").hidden = true;
    const hote = this, remote = this.ctrlDistant();
    this.jeu = new SIM.Jeu(data, [this.deck, this.guest.deck], [SimUI.ui(0, this.pseudo), remote], { delai: 0, premier: this.premier, imageDe: SimUI.imageDe });
    const j = this.jeu;
    SimUI.monterJeu(j, 0, "online");
    const maj = j.surMaj, lg = j.surLog;
    j.surMaj = () => { maj(); hote.diffuser(); };
    j.surLog = t => { lg(t); hote.tamponLog.push(t); hote.diffuser(); };
    this.publierSalle();
    j.lancer().then(() => this.terminer());
  }
  log(t) { SimUI.ajouterLog(t); this.tamponLog.push(t); this.diffuser(); }
  chat(nom, txt) { txt = nettoyer(txt, 200); SimUI.ajouterLog(`💬 ${nom} : ${txt}`); this.lien.pub(T.pub(this.id), { t: "chat", nom, txt }); }
  terminer() {
    if (this.fini) return; this.fini = true; this.diffuserMaintenant();
    this.lien.pub(T.lobby(this.id), null, true); this.lien.pub(T.pub(this.id), { t: "fin" }); SimUI.finPartie();
  }
  abandon(seat) { try { this.jeu.perdre(seat, "abandon"); } catch (e) { if (!(e instanceof SIM.Fin)) throw e; } this.terminer(); }
  /* ----- vues ----- */
  cv(c, v, mini) {
    const j = this.jeu, o = { uid: c.uid, id: c.id, nom: c.nom, zone: c.zone, owner: c.owner, etat: c.etat, dons: c.dons, image: c.image, def: DEF(c.def) };
    if (mini) return o;
    o.cout = j.coutDe(c);
    if (c.zone === "leader" || c.zone === "perso") { o.p = j.puissanceDe(c); o.mots = MOTS.filter(m => j.aMot(c, m)); }
    if (v === c.owner && !j.fin && ["main", "leader", "perso", "lieu"].includes(c.zone)) o.acts = j.actionsDe(c);
    return o;
  }
  vue(v) {
    const j = this.jeu, w = c => this.cv(c, v);
    return {
      J: j.J.map((p, i) => ({ idx: i, nom: p.nom, leader: w(p.leader), persos: p.persos.map(w), lieu: p.lieu ? w(p.lieu) : null, vieN: p.vie.length, deckN: p.deck.length, defausse: p.defausse.map(c => this.cv(c, v, true)), mainN: p.main.length, main: i === v ? p.main.map(w) : null, donDeck: p.donDeck, donActif: p.donActif, donRepos: p.donRepos })),
      actif: j.actif, tour: j.tour, phase: j.phase, occupe: j.occupe, fin: j.fin, bataille: j.bataille ? { att: w(j.bataille.att), cible: w(j.bataille.cible), contre: j.bataille.contre } : null
    };
  }
  diffuser() { if (this.dt) return; this.dt = setTimeout(() => { this.dt = 0; this.diffuserMaintenant(); }, 80); }
  diffuserMaintenant() {
    if (!this.jeu) return;
    if (this.tamponLog.length) { this.lien.pub(T.pub(this.id), { t: "log", l: this.tamponLog.splice(0) }); }
    if (this.guest) this.envoyer(this.guest.cid, { t: "vue", v: this.vue(1) });
    if (this.specs.size) this.lien.pub(T.pub(this.id), { t: "vuespec", v: this.vue(-1) });
  }
  battement() {
    this.hbN++; this.lien.pub(T.pub(this.id), { t: "hb", n: this.hbN });
    const now = Date.now();
    for (const [c, s] of this.specs) if (now - s.seen > 40000) this.specs.delete(c);
    if (this.jeu && !this.fini) {
      this.diffuserMaintenant();
      if (this.pend && now - this.pend.t > 8000) this.envoyerPrompt();
      const off = this.guest && now - this.guest.seen > 25000;
      alerte(off ? `⚠ ${esc(this.guest.nom)} semble déconnecté. La partie reprend s'il revient. <button id="forfait">Déclarer son forfait</button>` : "");
      if (off) $("#forfait").onclick = () => this.abandon(1);
    }
    this.publierSalle();
  }
  /* ----- prompts vers l'adversaire distant ----- */
  demanderDistant(m, payload, valide) {
    return new Promise(res => { this.pend = { id: ++this.pid, m, payload, valide, res, t: 0 }; this.envoyerPrompt(); });
  }
  envoyerPrompt() {
    const p = this.pend; if (!p || !this.guest) return;
    this.diffuserMaintenant(); p.t = Date.now(); this.envoyer(this.guest.cid, { t: "prompt", id: p.id, m: p.m, req: p.payload });
  }
  ctrlDistant() {
    const h = this, w = c => h.cv(c, 1), bool = v => typeof v === "boolean";
    return {
      nom: this.guest.nom, humain: true,
      mulligan: async ({ main }) => h.demanderDistant("mulligan", { main: main.map(w) }, bool),
      confirmer: async req => h.demanderDistant("confirmer", { texte: req.texte, carte: req.carte ? w(req.carte) : null }, bool),
      montrer: async req => { await h.demanderDistant("montrer", { titre: req.titre, cartes: req.cartes.map(w) }, () => true); },
      choisirOption: async req => h.demanderDistant("choisirOption", req, v => req.options.some(o => o.v === v)),
      choisirCartes: async req => {
        const uids = new Set(req.cartes.map(c => c.uid));
        const r = await h.demanderDistant("choisirCartes", { titre: req.titre, cartes: req.cartes.map(w), autres: (req.autres || []).map(w), min: req.min, max: req.max, but: req.but },
          v => Array.isArray(v) && new Set(v).size === v.length && v.every(u => uids.has(u)) && v.length >= req.min && v.length <= req.max);
        return r.map(u => h.jeu.parUid(u));
      },
      blocage: async ({ att, cible, bloqueurs }) => {
        const r = await h.demanderDistant("blocage", { att: w(att), cible: w(cible), bloqueurs: bloqueurs.map(w) }, v => v === null || bloqueurs.some(b => b.uid === v));
        return r === null ? null : h.jeu.parUid(r);
      },
      contre: async req => {
        const r = await h.demanderDistant("contre", { att: w(req.att), cible: w(req.cible), options: req.options.map(o => ({ carte: w(o.carte), type: o.type, valeur: o.valeur, raison: o.raison, cout: o.cout })), contre: req.contre, pa: req.pa, pd: req.pd },
          v => v === null || (Number.isInteger(v) && req.options[v] && !req.options[v].raison));
        return r === null ? null : req.options[r];
      },
      jouerMain: j => new Promise(r => { j.sortieMain = r; })
    };
  }
  quitter() {
    clearInterval(this.timer); clearTimeout(this.dt);
    try { this.lien.pub(T.lobby(this.id), null, true); this.lien.pub(T.pub(this.id), { t: "hote_parti" }); } catch {}
    setTimeout(() => this.lien.fermer(), 150);
  }
  abandonner() { if (this.jeu && !this.fini) this.abandon(0); }
  envoiChat(txt) { this.chat(this.pseudo, txt); }
}

/* ===================== MIROIR (état d'une partie vue par un client) ===================== */
class Miroir {
  constructor(spectateur) { this.index = new Map(); this.J = [{ leader: {}, persos: [], vie: [], deck: [], main: [], defausse: [] }, { leader: {}, persos: [], vie: [], deck: [], main: [], defausse: [] }]; this.spectateur = spectateur; this.fin = null; this.occupe = true; this.phase = ""; this.tour = 0; this.actif = 0; this.bataille = null; this.logs = []; this.surMaj = null; this.surLog = null; this.envoi = () => {}; }
  reg(v) { if (v) { v.eff = data.effets[v.id] || {}; this.index.set(v.uid, v); } return v; }
  appliquer(v) {
    const R = c => this.reg(c);
    this.J = v.J.map(p => ({ idx: p.idx, nom: p.nom, leader: R(p.leader), persos: p.persos.map(R), lieu: R(p.lieu), vie: new Array(p.vieN), deck: new Array(p.deckN), defausse: p.defausse.map(R), main: p.main ? p.main.map(R) : new Array(p.mainN).fill(null), donDeck: p.donDeck, donActif: p.donActif, donRepos: p.donRepos }));
    Object.assign(this, { actif: v.actif, tour: v.tour, phase: v.phase, occupe: v.occupe, fin: v.fin, bataille: v.bataille ? { att: R(v.bataille.att), cible: R(v.bataille.cible), contre: v.bataille.contre } : null });
    this.surMaj && this.surMaj();
  }
  parUid(u) { return this.index.get(+u); }
  nomJ(i) { return this.J[i] ? this.J[i].nom : "?"; }
  puissanceDe(c) { return c.p ?? c.def.puissance ?? 0; }
  coutDe(c) { return c.cout ?? c.def.cout ?? 0; }
  aMot(c, m) { return (c.mots || []).includes(m); }
  effs(c) { return (data.effets[c.id] && data.effets[c.id].effets) || []; }
  noteManuelle(c) {
    const e = data.effets[c.id]; if (!e || !e.note || !String(e.note).trim()) return null;
    if ((e.effets || []).some(x => (x.actions || []).length || (x.couts || []).length)) return null;
    return e.note;
  }
  surTerrain(c) { return ["leader", "perso", "lieu"].includes(c.zone); }
  actionsDe(c) { return c.acts || []; }
  raisonDe(c, id) { const a = (c.acts || []).find(x => x.id === id); return a ? a.raison : "Indisponible"; }
  peutAttaquer(c) { return this.raisonDe(c, "attaquer"); }
  peutJouerMain(c) { return this.raisonDe(c, "jouer"); }
  async faire(c, id) { this.envoi({ t: "act", uid: c.uid, id }); }
  async manuel(c, op) { this.envoi({ t: "man", uid: c.uid, op }); }
  async manuelJoueur(i, op) { this.envoi({ t: "manj", op }); }
  async agir(fn) { await fn(); }
  perdre() { this.envoi({ t: "aband" }); }
  get sortieMain() { return () => this.envoi({ t: "fin" }); }
}

/* ===================== INVITÉ / SPECTATEUR ===================== */
class Invite {
  constructor(lien, info, role, pseudo, deck) { Object.assign(this, { lien, info, id: info.id, role, pseudo, deck }); this.cid = sessionStorage.getItem("hz-cid-" + info.id) || rid(12); sessionStorage.setItem("hz-cid-" + info.id, this.cid); this.dernier = 0; this.hbVu = Date.now(); this.finMontre = false; }
  envoyer(m) { this.lien.pub(T.in(this.id), Object.assign({ cid: this.cid }, m)); }
  rejoindre() {
    return new Promise((ok, ko) => {
      const t = setTimeout(() => ko(new Error("L'hôte ne répond pas (il a peut-être fermé la salle).")), 9000);
      this.lien.sub(T.c(this.id, this.cid), m => { if (!m) return; this.hbVu = Date.now(); if (m.t === "ok") { clearTimeout(t); this.accepte(m); ok(); } else if (m.t === "refus") { clearTimeout(t); this.fermerCanaux(); ko(new Error(m.raison)); } else this.recu(m); });
      this.lien.sub(T.pub(this.id), m => { if (m) { this.hbVu = Date.now(); this.recu(m); } });
      this.envoyer({ t: "hello", role: this.role, nom: this.pseudo, deck: this.deck, ver: ver() });
    });
  }
  fermerCanaux() { this.lien.unsub(T.c(this.id, this.cid)); this.lien.unsub(T.pub(this.id)); }
  accepte(m) {
    this.seat = m.seat ?? 0; this.mir = new Miroir(this.role === "spec"); this.mir.envoi = x => this.envoyer(x);
    SimUI.monterJeu(this.mir, this.seat, "online"); (m.logs || []).forEach(SimUI.ajouterLog);
    SimUI.ajouterLog(this.role === "spec" ? `👁 Tu regardes la partie de ${m.hote}.` : `✔ Tu as rejoint la partie de ${m.hote}.`);
    this.timer = setInterval(() => {
      this.envoyer({ t: "ping", seen: this.dernier });
      alerte(Date.now() - this.hbVu > 20000 ? `⚠ L'hôte ne répond plus. <button id="quitHote">Quitter</button>` : "");
      const b = $("#quitHote"); if (b) b.onclick = () => SimUI.quitter();
    }, 5000);
  }
  recu(m) {
    switch (m.t) {
      case "vue": this.mir.appliquer(m.v); this.verifFin(); break;
      case "vuespec": if (this.role === "spec") { this.mir.appliquer(m.v); this.verifFin(); } break;
      case "log": (m.l || []).forEach(SimUI.ajouterLog); break;
      case "chat": SimUI.ajouterLog(`💬 ${m.nom} : ${m.txt}`); break;
      case "prompt": if (this.role !== "spec") this.traiter(m); break;
      case "hote_parti": alerte(`⚠ L'hôte a quitté la salle. <button id="quitHote">Quitter</button>`); { const b = $("#quitHote"); if (b) b.onclick = () => SimUI.quitter(); } break;
    }
  }
  verifFin() { if (this.mir.fin && !this.finMontre) { this.finMontre = true; SimUI.finPartie(); } }
  async traiter(msg) {
    if (msg.id === this.dernier) { if (this.derniere && this.derniere.id === msg.id) this.envoyer(this.derniere); return; }
    this.dernier = msg.id;
    const ctrl = SimUI.ui(this.seat, this.pseudo), R = c => this.mir.reg(c), q = msg.req; let v = null;
    switch (msg.m) {
      case "mulligan": v = await ctrl.mulligan({ main: q.main.map(R) }); break;
      case "confirmer": v = await ctrl.confirmer({ texte: q.texte, carte: q.carte && R(q.carte) }); break;
      case "montrer": await ctrl.montrer({ titre: q.titre, cartes: q.cartes.map(R) }); v = true; break;
      case "choisirOption": v = await ctrl.choisirOption(q); break;
      case "choisirCartes": v = (await ctrl.choisirCartes({ titre: q.titre, cartes: q.cartes.map(R), autres: (q.autres || []).map(R), min: q.min, max: q.max, but: q.but })).map(c => c.uid); break;
      case "blocage": { const r = await ctrl.blocage({ att: R(q.att), cible: R(q.cible), bloqueurs: q.bloqueurs.map(R) }); v = r ? r.uid : null; break; }
      case "contre": { const opts = q.options.map(o => Object.assign({}, o, { carte: R(o.carte) })); const r = await ctrl.contre({ att: R(q.att), cible: R(q.cible), options: opts, contre: q.contre, pa: q.pa, pd: q.pd }); v = r ? opts.indexOf(r) : null; break; }
    }
    this.derniere = { t: "rep", id: msg.id, v }; this.envoyer(this.derniere);
  }
  quitter() { clearInterval(this.timer); try { this.envoyer({ t: "bye" }); } catch {} this.fermerCanaux(); setTimeout(() => this.lien.fermer(), 150); }
  abandonner() { this.envoyer({ t: "aband" }); }
  envoiChat(txt) { this.envoyer({ t: "chat", txt: nettoyer(txt, 200) }); }
}

/* ===================== LOBBY (interface) ===================== */
const pseudo = () => { const p = nettoyer($("#pseudo").value) || "Joueur" + Math.floor(Math.random() * 900 + 100); localStorage.setItem("hazbin-pseudo", p); return p; };
const deckEnLigne = () => { const d = SimUI.resoudre($("#deckOnline").value); return d; };
function verifierDeck(d) {
  if (!d) { alert("Choisis un deck."); return false; }
  const pb = SIM.validerDeck(data, d);
  if (pb.length) { alert("Ton deck n'est pas légal pour jouer en ligne :\n- " + pb.join("\n- ")); return false; }
  return true;
}
async function ouvrirLobby() {
  if (L || session) return;
  $("#netEtat").textContent = "Connexion au serveur de salles…";
  const l = new Lien();
  try { await l.ouvrir(); } catch (e) { $("#netEtat").textContent = "⛔ " + e.message + " — vérifie ta connexion ou le serveur choisi."; return; }
  L = l; salles.clear();
  L.surEtat = ok => { if (L === l) $("#netEtat").textContent = ok ? "✔ Connecté" : "⚠ Connexion perdue, nouvelle tentative…"; };
  L.sub(T.lobbyTous, (m, topic) => { const id = topic.split("/").pop(); if (!m) salles.delete(id); else salles.set(id, Object.assign(m, { recu: Date.now() })); dessiner(); });
  $("#netEtat").textContent = "✔ Connecté (" + L.url.replace(/^wss?:\/\//, "") + ")";
  clearInterval(ouvrirLobby.t); ouvrirLobby.t = setInterval(dessiner, 5000);
}
function dessiner() {
  const l = [...salles.values()].filter(s => Date.now() - s.recu < 75000).sort((a, b) => (a.etat === "attente" ? 0 : 1) - (b.etat === "attente" ? 0 : 1));
  $("#salles").innerHTML = l.length ? l.map(s => `<tr><td><b>${esc(s.salle)}</b></td><td>${esc(s.hote)}</td><td>${esc(s.leader)}</td><td>${esc(s.etat)}</td><td>${s.joueurs}/2 · 👁 ${s.specs}</td>
    <td><button data-j="${esc(s.id)}" ${s.etat === "attente" ? "" : "disabled"}>Rejoindre</button> <button class="sec" data-s="${esc(s.id)}" ${s.etat === "terminée" ? "disabled" : ""}>Regarder</button></td></tr>`).join("")
    : `<tr><td colspan="6" class="compteur">Aucune partie publique pour le moment. Crée la première !</td></tr>`;
}
async function entrer(id, role) {
  if (session) return;
  const info = salles.get(id); if (!info) return;
  let deck = null;
  if (role === "joueur") { deck = deckEnLigne(); if (!verifierDeck(deck)) return; deck = { leader: deck.leader, cartes: deck.cartes, variantes: Object.fromEntries(Object.entries(deck.variantes || {}).filter(([, v]) => lireCollection().has(v))) }; }
  const inv = new Invite(L, info, role, pseudo(), deck);
  $("#netEtat").textContent = "Connexion à la salle…";
  try { await inv.rejoindre(); session = inv; clearInterval(ouvrirLobby.t); }
  catch (e) { alert(e.message); $("#netEtat").textContent = "✔ Connecté"; }
}
async function creer() {
  if (session) return;
  const deck = deckEnLigne(); if (!verifierDeck(deck)) return;
  if (L) { L.fermer(); L = null; salles.clear(); clearInterval(ouvrirLobby.t); }
  const h = new Hote({ salle: nettoyer($("#nomSalle").value, 30) || "Partie de " + pseudo(), pseudo: pseudo(), deck, premier: $("#premierOnline").value === "hasard" ? "hasard" : +$("#premierOnline").value });
  try { await h.ouvrir(); } catch (e) { $("#netEtat").textContent = "⛔ " + e.message; return; }
  session = h; $("#attente").hidden = false; $("#attenteTxt").textContent = `Salle « ${h.salle} » ouverte. Elle apparaît dans la liste publique : attends qu'un joueur la rejoigne (les spectateurs peuvent déjà entrer).`;
}
function fermerSession() {
  if (session) { session.quitter(); session = null; }
  L = null; salles.clear(); $("#attente").hidden = true; alerte("");
  if ($("#tabOnline").classList.contains("actif")) ouvrirLobby();
}
function onglet(nom) {
  $("#solo").hidden = nom !== "solo"; $("#online").hidden = nom !== "online";
  $("#tabSolo").classList.toggle("actif", nom === "solo"); $("#tabOnline").classList.toggle("actif", nom === "online");
  if (nom === "online") ouvrirLobby();
}
window.SimOnline = { abandonner: () => session && session.abandonner(), chat: t => session && session.envoiChat(t) };

SimUI.pret.then(d => {
  data = d;
  $("#pseudo").value = localStorage.getItem("hazbin-pseudo") || "";
  $("#tabSolo").onclick = () => onglet("solo"); $("#tabOnline").onclick = () => onglet("online");
  $("#creer").onclick = creer;
  $("#annulerSalle").onclick = fermerSession;
  $("#salles").onclick = e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.j) entrer(b.dataset.j, "joueur"); if (b.dataset.s) entrer(b.dataset.s, "spec"); };
  $("#chatForm").onsubmit = e => { e.preventDefault(); const i = $("#chatIn"), t = i.value.trim(); if (t) window.SimOnline.chat(t); i.value = ""; };
  SimUI.setQuitter(fermerSession);
  if (new URLSearchParams(location.search).has("online")) onglet("online");
});
})();
