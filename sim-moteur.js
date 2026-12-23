/* Hazbincard – MOTEUR DE JEU (sans interface, utilisable dans le navigateur et dans Node).
   Il lit cartes.json + effets.json (même vocabulaire que effets-schema.js) et applique les règles
   (adaptées de One Piece TCG) : 50 cartes + Leader, 10 DON!!, Vies = vie du Leader, 5 Personnages max,
   phases Recharge / Pioche / DON!! / Principale / Fin, combat avec Bloqueur → Contre → Dégâts, Trigger, etc.
   Tout ce que le moteur ne sait pas encore faire (actions « personnalise », conditions/coûts « autre »,
   notes texte) est signalé dans le journal pour être appliqué à la main avec les outils manuels. */
(function (root) {
"use strict";
const nrm = s => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const defini = v => v !== undefined && v !== null && v !== "";
const alts = p => String(p).split("|").map(x => nrm(x.trim()));
const nomEgal = (p, n) => alts(p).includes(nrm(n));
const famEgal = (p, fs) => alts(p).some(a => (fs || []).some(f => nrm(f) === a));
const melanger = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const COULS = ["rouge", "bleu", "vert", "violet", "noir", "jaune"];
const STAT_DECL = new Set(["permanent", "your_turn", "opp_turn", "en_main"]);
const STAT_ACT = new Set(["puissance", "puissance_base", "cout_modif", "mot_cle", "interdire"]);
const ZONES_TAB = ["main", "deck", "vie", "defausse"];
const typeDe = c => nrm(c.def.type_carte || "");
class Fin extends Error { constructor() { super("Fin de partie"); } }
let UID = 0;

class Jeu {
  constructor(data, decks, ctrls, opts = {}) {
    this.data = data; this.ctrls = ctrls; this.opts = Object.assign({ delai: 0, premier: "hasard", imageDe: null }, opts);
    this.par = {}; data.cartes.forEach(c => this.par[c.id] = c);
    this.index = new Map(); this.logs = []; this.tour = 0; this.actif = 0; this.phase = ""; this.fin = null; this.occupe = false; this.bataille = null; this.differes = []; this.surMaj = null; this.surLog = null;
    this.J = decks.map((d, i) => this.creerJoueur(d, i));
  }
  /* ---------- création ---------- */
  inst(def, owner, zone, img) {
    const c = { uid: ++UID, id: def.id, def, nom: def.nom, owner, zone, etat: "actif", dons: 0, mods: [], tour: -9, une: {}, image: img || def.image, eff: this.data.effets[def.id] || {} };
    this.index.set(c.uid, c); return c;
  }
  creerJoueur(d, i) {
    const img = def => (this.opts.imageDe ? this.opts.imageDe(def, d) : def.image);
    const L = this.par[d.leader];
    if (!L) throw new Error("Deck sans Leader valide");
    const p = { idx: i, nom: this.ctrls[i].nom || `Joueur ${i + 1}`, leader: this.inst(L, i, "leader", img(L)), deck: [], main: [], vie: [], defausse: [], persos: [], lieu: null, donDeck: 10, donActif: 0, donRepos: 0, interdits: [], tourJoue: 0, joues: [] };
    Object.entries(d.cartes).forEach(([id, q]) => { const def = this.par[id]; if (def) for (let k = 0; k < q; k++) p.deck.push(this.inst(def, i, "deck", img(def))); });
    return p;
  }
  parUid(u) { return this.index.get(+u); }
  nomJ(i) { return this.J[i].nom; }
  log(t) { this.logs.push(t); this.surLog && this.surLog(t); }
  maj() { this.surMaj && this.surMaj(); }
  async pause(f = 1) { if (this.opts.delai) await sleep(this.opts.delai * f); }
  demander(i, m, req) { const c = this.ctrls[i]; this.maj(); return c[m](req, this); }
  perdre(i, raison) { this.fin = { gagnant: 1 - i, perdant: i, raison }; this.log(`🏁 ${this.nomJ(i)} perd : ${raison}. ${this.nomJ(1 - i)} gagne !`); this.maj(); throw new Fin(); }
  /* ---------- zones ---------- */
  terrain(i, lieu) { const p = this.J[i]; return [p.leader, ...p.persos, ...(lieu && p.lieu ? [p.lieu] : [])]; }
  surTerrain(c) { return ["leader", "perso", "lieu"].includes(c.zone); }
  retirer(c) {
    const p = this.J[c.owner]; c.visible = false;
    if (c.zone === "perso") p.persos = p.persos.filter(x => x !== c); else if (c.zone === "lieu") p.lieu = null;
    else if (ZONES_TAB.includes(c.zone)) p[c.zone] = p[c.zone].filter(x => x !== c);
  }
  deplacer(c, zone, pos) {
    const p = this.J[c.owner];
    if (c.dons) { p.donRepos += c.dons; c.dons = 0; }
    this.retirer(c); c.mods = []; c.etat = "actif"; c.zone = zone;
    if (zone === "perso") p.persos.push(c); else if (zone === "lieu") p.lieu = c;
    else if (ZONES_TAB.includes(zone)) { if ((pos || (zone === "defausse" ? "debut" : "fin")) === "debut") p[zone].unshift(c); else p[zone].push(c); }
  }
  donTerrain(i) { const p = this.J[i]; return p.donActif + p.donRepos + this.terrain(i).reduce((a, c) => a + c.dons, 0); }
  effs(c) { return c.eff.effets || []; }
  noteManuelle(c) {
    const e = c.eff; if (!e.note || !String(e.note).trim()) return null;
    if ((e.effets || []).some(x => (x.actions || []).length || (x.couts || []).length)) return null;   /* effets codés : la note n'est qu'un mémo */
    return e.note;
  }
  /* ---------- valeurs calculées (puissance, coût, mots-clés…) ---------- */
  statiques() {
    if (this._st) return [];
    this._st = true;
    try {
      const out = [];
      for (const p of this.J) for (const s of [...this.terrain(p.idx, true), ...p.main.filter(h => this.effs(h).some(e => e.decl === "en_main"))]) for (const ef of this.effs(s)) {
        if (!STAT_DECL.has(ef.decl)) continue;
        if (ef.decl === "your_turn" && this.actif !== p.idx) continue;
        if (ef.decl === "opp_turn" && this.actif === p.idx) continue;
        if (ef.pendant === "votre_tour" && this.actif !== p.idx) continue;
        if (ef.pendant === "tour_adverse" && this.actif === p.idx) continue;
        if (ef.don_requis && s.dons < ef.don_requis) continue;
        if (!(ef.conditions || []).every(c => this.cond(s, c))) continue;
        for (const a of ef.actions || []) if (STAT_ACT.has(a.type)) out.push({ s, a, o: p.idx });
      }
      return out;
    } finally { this._st = false; }
  }
  appliqueA(st, c) {
    const cb = st.a.cible || { quoi: "cette_carte" };
    if (cb.quoi === "cette_carte") return c === st.s;
    if (st.a.type === "cout_modif" && cb.quoi === "personnage" && c.zone === "main") return typeDe(c) === "personnage" && this.correspond(c, { ...cb, quoi: "main" }, st.s, st.o);   /* une réduction permanente vise aussi les Personnages en main */
    return this.correspond(c, cb, st.s, st.o);
  }
  mult(src, par, tranche) {
    if (!par) return 1; const o = src.owner, p = this.J[o], q = this.J[1 - o];
    const v = { perso_allie: p.persos.length, perso_adverse: q.persos.length, main: p.main.length, vie: p.vie.length, don_terrain: this.donTerrain(o), defaussee: src.paye || 0, defausse: p.defausse.length, don_attache: this.terrain(o).reduce((a, x) => a + x.dons, 0) }[par] ?? 1;
    return tranche > 1 ? Math.floor(v / tranche) : v;
  }
  baseDe(c) {
    const m = c.mods.filter(x => x.t === "base").pop(); if (m) return m.v;
    const s = this.statiques().filter(x => x.a.type === "puissance_base" && this.appliqueA(x, c)).pop();
    return s ? s.a.valeur : (c.def.puissance || 0);
  }
  puissanceDe(c) {
    let v = this.baseDe(c); const fige = this.interdit(c, "modif_puissance");
    if (!fige) {
      c.mods.forEach(m => { if (m.t === "puissance") v += m.v; });
      this.statiques().forEach(x => { if (x.a.type === "puissance" && this.appliqueA(x, c)) v += (x.a.valeur || 0) * this.mult(x.s, x.a.par, x.a.tranche); });
    }
    if (c.owner === this.actif && (c.zone === "leader" || c.zone === "perso")) v += c.dons * 1000;
    return Math.max(0, v);
  }
  puissanceReduite(c) { return c.mods.some(m => m.t === "puissance" && m.v < 0) || this.statiques().some(x => x.a.type === "puissance" && this.appliqueA(x, c) && (x.a.valeur || 0) * this.mult(x.s, x.a.par, x.a.tranche) < 0); }
  coutDe(c) {
    let v = c.def.cout || 0;
    c.mods.forEach(m => { if (m.t === "cout") v += m.v; });
    this.statiques().forEach(x => { if (x.a.type === "cout_modif" && this.appliqueA(x, c)) v += (x.a.valeur || 0) * this.mult(x.s, x.a.par, x.a.tranche); });
    return Math.max(0, v);
  }
  aMot(c, mot) {
    return (c.eff.mots_cles || []).includes(mot) || c.mods.some(m => m.t === "mot" && m.mot === mot) ||
      this.statiques().some(x => x.a.type === "mot_cle" && x.a.mot === mot && this.appliqueA(x, c));
  }
  interdit(c, quoi) {
    return c.mods.some(m => m.t === "interdit" && m.q === quoi) || this.statiques().some(x => x.a.type === "interdire" && x.a.quoi === quoi && this.appliqueA(x, c));
  }
  exp(duree, o) {
    switch (duree) {
      case "cette_bataille": return { k: "bataille" };
      case "fin_tour_adverse": case "fin_phase_fin_adverse": return { k: "fin_tour", n: this.actif === o ? this.tour + 1 : this.tour };
      case "prochaine_recharge_adverse": return { k: "recharge", p: 1 - o };
      case "permanent": return { k: "perm" };
      default: return { k: "fin_tour", n: this.tour };
    }
  }
  expirer(kind, param) {
    const f = m => !(m.exp && ((kind === "fin_tour" && m.exp.k === "fin_tour" && m.exp.n <= this.tour) || (kind === "bataille" && m.exp.k === "bataille") || (kind === "recharge" && m.exp.k === "recharge" && m.exp.p === param)));
    this.index.forEach(c => { if (c.mods.length) c.mods = c.mods.filter(f); });
    this.J.forEach(p => { p.interdits = p.interdits.filter(f); });
  }
  /* ---------- cibles / conditions ---------- */
  nomsDe(c) { return [c.nom, ...(c.eff.effets || []).flatMap(e => (e.actions || []).filter(a => a.type === "nom_equivalent").flatMap(a => String(a.noms || "").split("|")))]; }
  nomOk(p, c) { const a = alts(p); return this.nomsDe(c).some(n => a.includes(nrm(n))); }
  filtreCarte(c, f, src) {
    if (f.famille && !famEgal(f.famille, c.def.familles)) return false;
    if (f.couleur && !(c.def.couleurs || []).includes(nrm(f.couleur))) return false;
    if (f.nom && !this.nomOk(f.nom, c)) return false;
    if (f.nom_exclu && this.nomOk(f.nom_exclu, c)) return false;
    if (f.autre_que_soi && c === src) return false;
    if (defini(f.cout_min) && this.coutDe(c) < f.cout_min) return false;
    if (defini(f.cout_max) && this.coutDe(c) > f.cout_max) return false;
    if (defini(f.cout_base_max) && (c.def.cout || 0) > f.cout_base_max) return false;
    if (defini(f.puissance_min) && this.puissanceDe(c) < f.puissance_min) return false;
    if (defini(f.puissance_max) && this.puissanceDe(c) > f.puissance_max) return false;
    if (defini(f.puissance_base_max) && this.baseDe(c) > f.puissance_base_max) return false;
    if (f.etat && c.etat !== f.etat) return false;
    return true;
  }
  filtreDecl(f, c, s) { return (!f.soi || c === s) && (!f.famille || famEgal(f.famille, c.def.familles)) && (!f.nom || this.nomOk(f.nom, c)) && (!defini(f.cout_base_max) || (c.def.cout || 0) <= f.cout_base_max); }
  causeOk(cause, par, c, ko) {
    const adv = par !== null && par !== undefined && par !== c.owner;
    switch (cause) { case "adversaire": return adv; case "effet": return par !== null && par !== undefined; case "bataille": return par === null || par === undefined; case "ko_ou_effet_adverse": return !!ko || adv; default: return true; }
  }
  correspond(c, cb, src, ctrl) {
    if (cb.quoi === "cette_carte") return c === src;
    const camp = cb.camp || "allie";
    if (camp === "allie" && c.owner !== ctrl) return false;
    if (camp === "adverse" && c.owner === ctrl) return false;
    const zq = { personnage: ["perso"], leader: ["leader"], leader_ou_personnage: ["leader", "perso"], main: ["main"], defausse: ["defausse"], vie: ["vie"], deck: ["deck"] }[cb.quoi] || ["perso"];
    return zq.includes(c.zone) && this.filtreCarte(c, cb, src);
  }
  candidats(src, cb, avecMain) {
    const o = src.owner, camps = cb.camp === "les_deux" ? [0, 1] : cb.camp === "adverse" ? [1 - o] : [o];
    let l = [];
    for (const i of camps) {
      const p = this.J[i];
      if (cb.quoi === "leader") l.push(p.leader);
      else if (cb.quoi === "leader_ou_personnage") l.push(p.leader, ...p.persos);
      else if (cb.quoi === "main") l.push(...p.main); else if (cb.quoi === "defausse") l.push(...p.defausse);
      else if (cb.quoi === "vie") l.push(...p.vie); else if (cb.quoi === "deck") l.push(...p.deck);
      else { l.push(...p.persos); if (avecMain && i === o) l.push(...p.main.filter(c => typeDe(c) === "personnage")); }
    }
    return l.filter(c => this.filtreCarte(c, cb, src));
  }
  async cibles(src, cb = {}, a = {}) {
    if (cb.quoi === "cette_carte") return [src];
    const cands = this.candidats(src, cb, a.type === "cout_modif");
    if (!cands.length) { this.log(`   (aucune cible pour ${src.nom})`); return []; }
    if (cb.tous) return cands;
    const n = Math.min(cb.nombre || 1, cands.length), min = cb.jusqua ? 0 : n;
    if (!cb.jusqua && cands.length <= n) return cands;
    const hostile = ["ko", "renvoyer_main", "renvoyer_deck", "mettre_repos", "interdire"].includes(a.type) ? cb.camp !== "allie" : a.type === "puissance" ? a.valeur < 0 : a.type === "cout_modif" ? (cb.camp || "allie") !== "allie" : false;
    return await this.demander(src.owner, "choisirCartes", { titre: `${src.nom} : choisis ${cb.jusqua ? "jusqu'à " : ""}${n} cible(s)`, cartes: cands, min, max: n, but: hostile ? "hostile" : "bonus", src });
  }
  cond(src, c) { const r = this.cond0(src, c); return c.non ? !r : r; }
  cond0(src, c) {
    const o = src.owner, p = this.J[o], q = this.J[1 - o];
    switch (c.type) {
      case "leader_famille": return famEgal(c.famille, p.leader.def.familles);
      case "leader_nom": return this.nomOk(c.nom, p.leader);
      case "leader_couleur": return (p.leader.def.couleurs || []).includes(nrm(c.couleur));
      case "vie_max": return p.vie.length <= c.n; case "vie_min": return p.vie.length >= c.n;
      case "vie_adv_max": return q.vie.length <= c.n; case "vie_adv_min": return q.vie.length >= c.n;
      case "main_max": return p.main.length <= c.n; case "main_min": return p.main.length >= c.n;
      case "don_min": return this.donTerrain(o) >= c.n; case "don_adv_min": return this.donTerrain(1 - o) >= c.n;
      case "persos_min": return p.persos.filter(x => !c.famille || famEgal(c.famille, x.def.familles)).length >= c.n;
      case "existe_carte": return this.candidats(src, Object.assign({}, c.cible, { camp: c.cible?.camp || "allie" })).length >= (c.cible?.nombre || 1);
      case "cette_carte_cout": return this.coutDe(src) === c.n;
      case "don_max": return this.donTerrain(o) <= c.n;
      case "don_donnes_min": return this.terrain(o).reduce((s, x) => s + x.dons, 0) >= (c.n || 1);
      case "don_inferieur_adv": return this.donTerrain(o) <= this.donTerrain(1 - o);
      case "leader_multicolore": return (p.leader.def.couleurs || []).length >= 2;
      case "puissance_carte_min": return this.puissanceDe(src) >= c.n; case "puissance_carte_max": return this.puissanceDe(src) <= c.n;
      case "leader_puissance_reduite": return this.puissanceReduite(p.leader);
      case "a_attaque_ce_tour": return src.attaqueTour === this.tour;
      case "a_joue_ce_tour": return p.joues.some(j => j.tour === this.tour && (!c.type_carte || nrm(c.type_carte) === j.type) && (!defini(c.cout_min) || j.cout >= c.cout_min));
      case "ou": return (c.sous || []).some(x => this.cond(src, x));
      default: return false;               /* « autre » : non géré automatiquement */
    }
  }
  texteCouts(couts) { return couts.map(x => (root.DEFS && root.DEFS.couts[x.type]?.t(x)) || x.type).join(" + "); }
  /* ---------- coûts ---------- */
  persosPour(p, c) { return p.persos.filter(x => (!c.famille || famEgal(c.famille, x.def.familles)) && (!defini(c.cout_max) || this.coutDe(x) <= c.cout_max) && (!defini(c.cout_min) || this.coutDe(x) >= c.cout_min)); }
  vieBloquee(i) { return this.J[i].interdits.some(x => x.q === "vie_vers_main"); }
  peutPayer(src, couts) {
    const p = this.J[src.owner];
    return couts.every(c => {
      const n = c.n || 1;
      switch (c.type) {
        case "don_repos": return p.donActif >= n;
        case "don_retour": return this.donTerrain(src.owner) >= n;
        case "defausser_main": return p.main.filter(x => x !== src && (!c.famille || famEgal(c.famille, x.def.familles)) && (!c.type_carte || typeDe(x) === nrm(c.type_carte))).length >= (c.autant ? 1 : n);
        case "reveler_main": return p.main.filter(x => x !== src && typeDe(x) === nrm(c.type_carte || "")).length >= n;
        case "renvoyer_perso_main": return this.persosPour(p, c).length >= n;
        case "ko_perso_allie": return p.persos.filter(x => !c.famille || famEgal(c.famille, x.def.familles)).length >= n;
        case "vie_vers_main": return p.vie.length >= n && !this.vieBloquee(src.owner);
        case "vie_vers_defausse": case "vie_face_visible": return p.vie.length >= n;
        case "deck_vers_defausse": return p.deck.length > n;
        case "defausse_vers_deck": return p.defausse.length >= (c.autant ? 1 : n);
        case "se_repos": return src.etat === "actif" && this.surTerrain(src);
        case "se_defausser": case "se_renvoyer_deck": return this.surTerrain(src);
        default: return true;
      }
    });
  }
  async retournerDon(o, n) {
    const p = this.J[o]; let r = n;
    const t = Math.min(r, p.donRepos); p.donRepos -= t; r -= t;
    const u = Math.min(r, p.donActif); p.donActif -= u; r -= u;
    for (const x of this.terrain(o)) { const k = Math.min(r, x.dons); x.dons -= k; r -= k; }
    p.donDeck += n - r; this.log(`   ${p.nom} remet ${n - r} DON!! dans le deck DON!!`);
    await this.evenementJoueur("don_retourne", o);
  }
  async payer(src, couts) {
    const o = src.owner, p = this.J[o]; src.paye = 0;
    for (const c of couts) {
      const n = c.n || 1;
      switch (c.type) {
        case "don_repos": p.donActif -= n; p.donRepos += n; await this.evenementJoueur("don_epuise_effet", o); break;
        case "don_retour": await this.retournerDon(o, n); break;
        case "defausser_main": src.paye += (await this.defausserMain(o, c.autant ? 99 : n, c.famille, src, true, c.autant, c.type_carte)).length; break;
        case "reveler_main": {
          const cands = p.main.filter(x => x !== src && typeDe(x) === nrm(c.type_carte || ""));
          const sel = cands.length <= n ? cands : await this.demander(o, "choisirCartes", { titre: `Coût : révèle ${n} carte(s) ${c.type_carte || ""} de ta main`, cartes: cands, min: n, max: n, but: "reveler" });
          this.log(`   ${p.nom} révèle : ${sel.map(x => x.nom).join(", ")}`); await this.demander(1 - o, "montrer", { titre: `${p.nom} révèle de sa main`, cartes: sel }); break;
        }
        case "renvoyer_perso_main": {
          const cands = this.persosPour(p, c);
          const sel = cands.length <= n ? cands : await this.demander(o, "choisirCartes", { titre: `Coût : renvoie ${n} Personnage(s) en main`, cartes: cands, min: n, max: n, but: "sacrifice" });
          for (const x of sel) await this.retirerDuTerrain(x, "main", o); break;
        }
        case "ko_perso_allie": {
          const cands = p.persos.filter(x => !c.famille || famEgal(c.famille, x.def.familles));
          const sel = cands.length <= n ? cands : await this.demander(o, "choisirCartes", { titre: `Coût : choisis ${n} de tes Personnages à mettre K.O.`, cartes: cands, min: n, max: n, but: "sacrifice" });
          for (const x of sel) await this.ko(x, o); break;
        }
        case "vie_vers_main": await this.vieVersMain(o, n, c.position); break;
        case "vie_vers_defausse": for (let k = 0; k < n && p.vie.length; k++) await this.retirerVie(o, p.vie[0], "defausse"); this.log(`   ${p.nom} défausse ${n} Vie(s)`); break;
        case "vie_face_visible": p.vie.slice(0, n).forEach(v => { v.visible = true; }); this.log(`   ${p.nom} retourne ${n} Vie(s) face visible`); break;
        case "deck_vers_defausse": for (let k = 0; k < n && p.deck.length > 1; k++) this.deplacer(p.deck[0], "defausse"); this.log(`   ${p.nom} place ${n} carte(s) du dessus de son deck dans sa défausse`); break;
        case "defausse_vers_deck": {
          const mx = c.autant ? p.defausse.length : Math.min(n, p.defausse.length);
          const sel = await this.demander(o, "choisirCartes", { titre: `Coût : place ${c.autant ? "1 carte ou plus" : n + " carte(s)"} de ta défausse sous ton deck (clique dans l'ordre voulu)`, cartes: [...p.defausse], min: c.autant ? 1 : mx, max: mx, but: "cout_variable" });
          sel.forEach(x => this.deplacer(x, "deck")); src.paye += sel.length; this.log(`   ${p.nom} replace ${sel.length} carte(s) de sa défausse sous son deck`); break;
        }
        case "perdre_puissance": for (const x of await this.cibles(src, c.cible, { type: "puissance", valeur: c.valeur })) x.mods.push({ t: "puissance", v: c.valeur || 0, exp: this.exp(c.duree, o) }); break;
        case "se_repos": src.etat = "repos"; break;
        case "se_defausser": await this.retirerDuTerrain(src, "defausse", o); break;
        case "se_renvoyer_deck": await this.retirerDuTerrain(src, "deck", o); break;
        default: this.log(`⚠ Coût à payer à la main : ${c.texte || c.type}`);
      }
    }
  }
  async defausserMain(i, n, fam, sauf, parMoi = false, autant = false, typeC) {
    const p = this.J[i], cands = p.main.filter(x => x !== sauf && (!fam || famEgal(fam, x.def.familles)) && (!typeC || typeDe(x) === nrm(typeC))), k = Math.min(n, cands.length);
    if (!k) return [];
    const sel = autant ? await this.demander(i, "choisirCartes", { titre: `${p.nom} : défausse autant de cartes que tu veux (au moins 1)`, cartes: cands, min: 1, max: cands.length, but: "cout_variable" })
      : k === cands.length ? cands : await this.demander(i, "choisirCartes", { titre: `${p.nom} : défausse ${k} carte(s) de la main`, cartes: cands, min: k, max: k, but: "defausser" });
    sel.forEach(c => this.deplacer(c, "defausse"));
    this.log(`   ${p.nom} défausse : ${sel.map(c => c.nom).join(", ")}`);
    if (parMoi && sel.length) await this.evenementJoueur("defausse_par_effet", i);
    return sel;
  }
  /* ---------- effets ---------- */
  peutDeclencher(s, ef, k) {
    if (ef.pendant === "votre_tour" && this.actif !== s.owner) return false;
    if (ef.pendant === "tour_adverse" && this.actif === s.owner) return false;
    if (ef.don_requis && s.dons < ef.don_requis) return false;
    if (ef.une_fois && s.une[k] === this.tour) return false;
    return true;
  }
  async lancerEffets(src, decl, ctx = {}) {
    const effs = this.effs(src);
    for (let k = 0; k < effs.length; k++) {
      const ef = effs[k];
      if (ef.decl !== decl || !this.peutDeclencher(src, ef, k) || (!(ef.actions || []).length && !(ef.couts || []).length)) continue;
      if (ef.decl_cause && "par" in ctx && !this.causeOk(ef.decl_cause, ctx.par, src, decl === "on_ko")) continue;
      if (await this.executer(src, ef, ctx, "auto") && ef.une_fois) src.une[k] = this.tour;
    }
  }
  async executer(src, ef, ctx = {}, mode = "auto") {
    const o = src.owner;
    if (!(ef.conditions || []).every(c => this.cond(src, c))) return false;
    const couts = ef.couts || [];
    if (couts.length) {
      if (!this.peutPayer(src, couts)) return false;
      if (mode === "auto" && !(await this.demander(o, "confirmer", { texte: `Payer le coût (${this.texteCouts(couts)}) pour activer l'effet de « ${src.nom} » ?`, carte: src, couts, effet: root.texteEffet ? root.texteEffet(ef) : "" }))) return false;
      await this.payer(src, couts);
    }
    this.log(`✨ Effet de ${src.nom}${ef.decl === "trigger" ? " (Déclencheur)" : ""}`);
    for (const a of ef.actions || []) { await this.action(src, a, ctx); this.maj(); }
    return true;
  }
  async evenement(decl, c, par) {
    for (const s of this.terrain(c.owner, true)) {
      if (s === c) continue;
      const effs = this.effs(s);
      for (let k = 0; k < effs.length; k++) {
        const ef = effs[k];
        if (ef.decl !== decl || !this.peutDeclencher(s, ef, k)) continue;
        if (ef.decl_filtre && !this.filtreDecl(ef.decl_filtre, c, s)) continue;
        if (ef.decl_cause && !this.causeOk(ef.decl_cause, par, c, false)) continue;
        if (await this.executer(s, ef, { carte: c }, "auto") && ef.une_fois) s.une[k] = this.tour;
      }
    }
  }
  async evenementJoueur(decl, i, ctx = {}) {
    for (const s of this.terrain(i, true)) {
      const effs = this.effs(s);
      for (let k = 0; k < effs.length; k++) {
        const ef = effs[k];
        if (ef.decl !== decl || !this.peutDeclencher(s, ef, k)) continue;
        if (await this.executer(s, ef, ctx, "auto") && ef.une_fois) s.une[k] = this.tour;
      }
    }
  }
  async evenementGlobal(decl) { await this.evenementJoueur(decl, this.actif); await this.evenementJoueur(decl, 1 - this.actif); }
  async remplacement(c, par, ko) {
    const i = c.owner;
    for (const s of this.terrain(i, true)) {
      const effs = this.effs(s);
      for (let k = 0; k < effs.length; k++) {
        const ef = effs[k];
        if (ef.decl !== "remplace_depart" || !this.peutDeclencher(s, ef, k)) continue;
        if (ef.decl_filtre && !this.filtreDecl(ef.decl_filtre, c, s)) continue;
        if (ef.decl_cause && !this.causeOk(ef.decl_cause, par, c, ko)) continue;
        if (!(ef.conditions || []).every(x => this.cond(s, x)) || !this.peutPayer(s, ef.couts || [])) continue;
        if (!(await this.demander(i, "confirmer", { texte: `« ${c.nom} » va quitter le terrain. Payer le coût de « ${s.nom} » (${this.texteCouts(ef.couts || []) || "aucun"}) pour l'en empêcher ?`, carte: s, couts: ef.couts || [] }))) continue;
        await this.payer(s, ef.couts || []);
        if (ef.une_fois) s.une[k] = this.tour;
        this.log(`🛡 « ${s.nom} » protège ${c.nom} (remplacement)`); return true;
      }
    }
    return false;
  }
  async piocher(i, n = 1) {
    const p = this.J[i];
    for (let k = 0; k < n; k++) {
      if (!p.deck.length) this.perdre(i, "deck vide");
      const c = p.deck.shift(); c.zone = "main"; p.main.push(c);
    }
    this.log(`   ${p.nom} pioche ${n} carte(s)`);
    if (!p.deck.length) this.perdre(i, "deck vide");
  }
  filtreRecherche(c, a) {
    return (!a.type_carte || String(a.type_carte).split("|").some(t => typeDe(c) === nrm(t.trim()))) && (!a.couleur || (c.def.couleurs || []).includes(nrm(a.couleur))) &&
      (!a.famille || famEgal(a.famille, c.def.familles)) && (!a.nom || this.nomOk(a.nom, c)) && !(a.nom_exclu && this.nomOk(a.nom_exclu, c)) &&
      (!defini(a.cout_max) || (c.def.cout || 0) <= a.cout_max) && (!defini(a.cout_egal) || (c.def.cout || 0) === a.cout_egal) && (!defini(a.cout_min) || (c.def.cout || 0) >= a.cout_min) && (!defini(a.puissance_max) || (c.def.puissance || 0) <= a.puissance_max);
  }
  async ordonner(o, cartes, titre) { return cartes.length < 2 ? [...cartes] : await this.demander(o, "choisirCartes", { titre, cartes: [...cartes], min: cartes.length, max: cartes.length, but: "ordre" }); }
  async reorganiser(o, cartes, position) {
    const p = this.J[o]; if (!cartes.length) return;
    const pos = position === "choix" ? await this.demander(o, "choisirOption", { titre: "Replacer les cartes au-dessus ou au-dessous du deck ?", options: [{ v: "dessus", l: "Au-dessus du deck" }, { v: "dessous", l: "Au-dessous du deck" }] }) : position;
    const ord = await this.ordonner(o, cartes, `Clique les cartes dans l'ordre : la 1ère sera ${pos === "dessus" ? "la carte du dessus du deck" : "la plus haute des cartes placées sous le deck"}`);
    p.deck = p.deck.filter(c => !cartes.includes(c));
    if (pos === "dessus") p.deck.unshift(...ord); else p.deck.push(...ord);
    this.log(`   ${p.nom} réorganise ${cartes.length} carte(s) ${pos === "dessus" ? "au-dessus" : "au-dessous"} de son deck`);
  }
  async placerReste(o, rest, mode) {
    const p = this.J[o];
    if (mode === "garder") return;
    if (mode === "defausse") { rest.forEach(c => this.deplacer(c, "defausse")); return; }
    p.deck = p.deck.filter(c => !rest.includes(c));
    if (mode === "melanger") { p.deck.push(...rest); melanger(p.deck); }
    else if (mode === "reorganiser") { p.deck.push(...rest); await this.reorganiser(o, rest, "choix"); }
    else if (mode === "dessous_ordre" && rest.length > 1) p.deck.push(...await this.ordonner(o, rest, "Place les cartes restantes sous le deck : clique-les dans l'ordre (la 1ère sera la plus haute)"));
    else p.deck.push(...rest);
  }
  async vieVersMain(o, n, position) {
    const p = this.J[o];
    for (let k = 0; k < n && p.vie.length; k++) {
      let pos = position || "dessus";
      if (pos === "choix") pos = await this.demander(o, "choisirOption", { titre: "Prendre la carte du dessus ou du dessous de tes Vies ?", options: [{ v: "dessus", l: "Dessus" }, { v: "dessous", l: "Dessous" }] });
      await this.retirerVie(o, pos === "dessous" ? p.vie[p.vie.length - 1] : p.vie[0], "main");
    }
    this.log(`   ${p.nom} prend ${n} Vie(s) en main`);
  }
  async retirerVie(o, c, dest) { this.deplacer(c, dest); await this.evenementGlobal("vie_quittee"); }
  async mettreRepos(src, a) {
    const o = src.owner, cb = a.cible || {}, adv = cb.camp === "adverse" ? this.J[1 - o] : this.J[o], n = cb.tous ? 99 : (cb.nombre || 1);
    if (cb.quoi === "don" || cb.quoi === "personnage_ou_don") {
      let reste = n;
      if (cb.quoi === "personnage_ou_don") {
        const cands = this.candidats(src, Object.assign({}, cb, { quoi: "personnage", etat: "actif" }), false);
        const sel = cands.length ? await this.demander(o, "choisirCartes", { titre: `${src.nom} : mets en repos jusqu'à ${n} Personnage(s) (le reste ira sur des DON!! adverses)`, cartes: cands, min: 0, max: Math.min(n, cands.length), but: "hostile", src }) : [];
        sel.forEach(c => { c.etat = "repos"; }); reste -= sel.length;
        if (sel.length) await this.evenementJoueur("perso_repos_effet", o);
      }
      const k = Math.min(reste, adv.donActif); adv.donActif -= k; adv.donRepos += k; if (k) this.log(`   ${k} DON!! de ${adv.nom} mis en repos`);
      return;
    }
    const cs = await this.cibles(src, a.cible, a);
    for (const c of cs) { c.etat = "repos"; if (a.pas_de_recharge && c.zone === "perso") c.mods.push({ t: "interdit", q: "se_redresser", exp: { k: "recharge", p: c.owner } }); }
    if (cs.some(c => c.zone === "perso")) await this.evenementJoueur("perso_repos_effet", o);
  }
  async retirerDuTerrain(c, dest, par, verif = true) {
    if (!this.surTerrain(c)) return;
    if (verif && c.zone === "perso" && par != null && par !== c.owner && await this.remplacement(c, par, false)) return;
    const wasP = c.zone === "perso";
    this.deplacer(c, dest, dest === "defausse" ? "debut" : "fin");
    if (wasP) await this.evenement("ally_leaves", c, par);
  }
  async ko(c, par = null) {
    if (c.zone !== "perso") return;
    if (par == null && this.interdit(c, "etre_ko_bataille")) return this.log(`   ${c.nom} ne peut pas être mis K.O. en bataille`);
    if (this.interdit(c, "etre_ko") || (par != null && (this.interdit(c, "etre_ko_effet") || (par !== c.owner && this.interdit(c, "etre_ko_effet_adverse"))))) return this.log(`   ${c.nom} ne peut pas être mis K.O.`);
    if (await this.remplacement(c, par, true)) return;
    this.log(`💥 ${c.nom} est mis K.O.`);
    await this.retirerDuTerrain(c, "defausse", par, false);
    await this.lancerEffets(c, "on_ko", { par });
  }
  async action(src, a, ctx) {
    const o = src.owner, p = this.J[o], n = a.n || 1;
    const poser = async (t, mod) => { for (const c of await this.cibles(src, a.cible, a)) c.mods.push(Object.assign({ t, exp: this.exp(a.duree, o) }, mod)); };
    const texteA = x => (root.DEFS && root.DEFS.actions[x.type]?.t(x)) || x.type;
    switch (a.type) {
      case "piocher": await this.piocher(o, n); break;
      case "defausser": await this.defausserMain(a.camp === "allie" ? o : 1 - o, n, null, null, a.camp === "allie"); break;
      case "ko": for (const c of await this.cibles(src, a.cible, a)) await this.ko(c, o); break;
      case "mettre_defausse": for (const c of await this.cibles(src, a.cible, a)) { this.log(`   ${c.nom} est placé dans la défausse`); await this.retirerDuTerrain(c, "defausse", o); } break;
      case "renvoyer_main": for (const c of await this.cibles(src, a.cible, a)) { this.log(`   ${c.nom} retourne en main`); await this.retirerDuTerrain(c, "main", o); } break;
      case "renvoyer_deck": for (const c of await this.cibles(src, a.cible, a)) { this.log(`   ${c.nom} va sous le deck`); await this.retirerDuTerrain(c, "deck", o); } break;
      case "mettre_repos": await this.mettreRepos(src, a); break;
      case "activer": for (const c of await this.cibles(src, a.cible, a)) c.etat = "actif"; break;
      case "puissance": await poser("puissance", { v: (a.valeur || 0) * this.mult(src, a.par, a.tranche) }); break;
      case "puissance_base": await poser("base", { v: a.valeur }); break;
      case "cout_modif": await poser("cout", { v: (a.valeur || 0) * this.mult(src, a.par, a.tranche) }); break;
      case "mot_cle": await poser("mot", { mot: a.mot }); break;
      case "interdire": await poser("interdit", { q: a.quoi }); break;
      case "interdire_jouer": this.J[a.camp === "adverse" ? 1 - o : o].interdits.push({ type_carte: a.type_carte, cout_base_min: a.cout_base_min, exp: this.exp(a.duree, o) }); break;
      case "interdire_joueur": this.J[a.camp === "adverse" ? 1 - o : o].interdits.push({ q: a.quoi, exp: this.exp(a.duree, o) }); break;
      case "don_gagner": {
        const t = a.camp === "adverse" ? 1 - o : o, P = this.J[t];
        if (t !== o && a.optionnel && !(await this.demander(t, "confirmer", { texte: `${this.nomJ(o)} te propose d'ajouter ${n} DON!! ${a.etat === "actif" ? "actifs" : "en repos"} de ton deck DON!!. Accepter ?`, carte: src }))) break;
        const k = Math.min(n, P.donDeck); P.donDeck -= k; if (a.etat === "actif") P.donActif += k; else P.donRepos += k; this.log(`   ${P.nom} gagne ${k} DON!!`); if (k) await this.evenementJoueur("don_ajoute", t); break;
      }
      case "don_activer": { const k = Math.min(n, p.donRepos); p.donRepos -= k; p.donActif += k; this.log(`   ${p.nom} active ${k} DON!!`); break; }
      case "don_attacher": for (const c of await this.cibles(src, a.cible, a)) { const k = Math.min(n, p.donRepos); if (k > 0) { p.donRepos -= k; c.dons += k; this.log(`   ${k} DON!! donné(s) à ${c.nom}`); } } break;
      case "don_egaliser": { const d = this.donTerrain(o) - this.donTerrain(1 - o); if (d > 0) await this.retournerDon(o, d); else this.log("   (déjà autant de DON!! ou moins que l'adversaire)"); break; }
      case "chercher": {
        const top = a.memes_cartes && ctx.vues ? ctx.vues.filter(c => c.zone === "deck" && c.owner === o) : p.deck.slice(0, a.regarder || 5), ok = top.filter(c => this.filtreRecherche(c, a)); let pris = [];
        ctx.vues = top;
        if (a.un_par_type) {
          for (const t of [...new Set(ok.map(typeDe))]) pris.push(...await this.demander(o, "choisirCartes", { titre: `${src.nom} : regarde les ${top.length} premières cartes (prends jusqu'à 1 carte ${t})`, cartes: ok.filter(c => typeDe(c) === t), autres: top.filter(c => !ok.includes(c)), min: 0, max: 1, but: "chercher", src }));
        } else if (ok.length) {
          const mx = Math.min(a.prendre || 1, ok.length);
          pris = await this.demander(o, "choisirCartes", { titre: `${src.nom} : regarde les ${top.length} premières cartes du deck (prends jusqu'à ${mx})`, cartes: ok, autres: top.filter(c => !ok.includes(c)), min: 0, max: mx, but: "chercher", src });
        }
        pris.forEach(c => this.deplacer(c, "main"));
        await this.placerReste(o, top.filter(c => !pris.includes(c)), a.reste);
        this.log(`   ${p.nom} cherche dans son deck : ${pris.length ? pris.map(c => c.nom).join(", ") : "rien"}`); break;
      }
      case "main_vers_deck": {
        const cands = p.main.filter(x => x !== src), k = Math.min(n, cands.length);
        if (k) { const sel = k === cands.length ? cands : await this.demander(o, "choisirCartes", { titre: `${src.nom} : place ${k} carte(s) de ta main sous ton deck`, cartes: cands, min: k, max: k, but: "defausser" }); sel.forEach(x => this.deplacer(x, "deck")); this.log(`   ${p.nom} place ${sel.length} carte(s) sous son deck`); }
        break;
      }
      case "reorganiser_deck": await this.reorganiser(o, p.deck.slice(0, a.n || 5), a.position || "choix"); break;
      case "jouer_carte": {
        const dep = a.depuis || "main", tc = a.type_carte || "Personnage", nb = a.nombre || 1; ctx.noms = ctx.noms || [];
        const cands = (dep === "main_ou_defausse" ? [...p.main, ...p.defausse] : p[dep]).filter(c => c !== src && typeDe(c) === nrm(tc) && (!defini(a.cout_max) || this.coutDe(c) <= a.cout_max) && (!defini(a.cout_egal) || this.coutDe(c) === a.cout_egal) &&
          (!defini(a.puissance_max) || (c.def.puissance || 0) <= a.puissance_max) && (!a.couleur || (c.def.couleurs || []).includes(nrm(a.couleur))) && (!a.famille || famEgal(a.famille, c.def.familles)) &&
          (!a.nom || this.nomOk(a.nom, c)) && !(a.nom_exclu && this.nomOk(a.nom_exclu, c)) && !(a.noms_differents && ctx.noms.includes(nrm(c.nom))));
        if (!cands.length) { this.log(`   (aucune carte à jouer pour ${src.nom})`); break; }
        let sel = await this.demander(o, "choisirCartes", { titre: `${src.nom} : joue gratuitement jusqu'à ${nb} carte(s) (${dep})`, cartes: cands, min: 0, max: Math.min(nb, cands.length), but: "jouer", src });
        if (a.noms_differents) { const vus = new Set(ctx.noms); sel = sel.filter(c => !vus.has(nrm(c.nom)) && vus.add(nrm(c.nom))); }
        if (dep === "deck") melanger(p.deck);
        for (const c of sel) { if (a.noms_differents) ctx.noms.push(nrm(c.nom)); this.log(`   ${p.nom} joue ${c.nom} gratuitement`); await this.jouer(c, { etat: a.etat || "actif", mot: a.mot }); }
        break;
      }
      case "jouer_cette_carte": {
        const cible = ["res", "vie"].includes(src.zone) || ["main", "defausse"].includes(src.zone) ? src : ctx.revelee;
        if (cible && !this.surTerrain(cible) && (typeDe(cible) !== "evenement")) await this.jouer(cible, { etat: a.etat || "actif" });
        break;
      }
      case "declencher_effet": await this.lancerEffets(src, a.decl, ctx); break;
      case "reveler_dessus": {
        for (let k = 0; k < n; k++) {
          const top = p.deck[0]; if (!top) break; let coul = ctx.couleur;
          if (a.declarer_couleur) coul = await this.demander(o, "choisirOption", { titre: "Déclare une couleur", options: COULS.map(x => ({ v: x, l: x })) });
          this.log(`   ${p.nom} révèle ${top.nom}${coul ? ` (couleur déclarée : ${coul})` : ""}`);
          await this.demander(o, "montrer", { titre: `Carte révélée${coul ? ` — couleur déclarée : ${coul}` : ""}`, cartes: [top] });
          const v = a.valeur;
          const ok = !a.si || (a.si === "couleur_declaree" ? (top.def.couleurs || []).includes(nrm(coul)) : a.si === "famille" ? famEgal(v, top.def.familles) :
            a.si === "couleur" ? (top.def.couleurs || []).includes(nrm(v)) : a.si === "nom" ? nomEgal(v, top.nom) : a.si === "type_carte" ? typeDe(top) === nrm(v) :
            a.si === "filtre" ? ((!a.type_carte || typeDe(top) === nrm(a.type_carte)) && (!a.famille || famEgal(a.famille, top.def.familles)) && (!defini(a.cout_max) || (top.def.cout || 0) <= a.cout_max)) : false);
          if (ok) for (const s of a.alors || []) await this.action(src, s, Object.assign({}, ctx, { revelee: top, couleur: coul }));
        }
        break;
      }
      case "recuperer": {
        const cands = p.defausse.filter(c => this.filtreRecherche(c, a));
        if (!cands.length) break;
        const sel = await this.demander(o, "choisirCartes", { titre: `${src.nom} : récupère une carte de la défausse`, cartes: cands, min: 0, max: 1, but: "chercher", src });
        sel.forEach(c => this.deplacer(c, "main")); break;
      }
      case "vie_ajouter": {
        let k = 0;
        for (; k < n; k++) {
          let c;
          if (["main", "defausse", "main_ou_defausse"].includes(a.depuis)) {
            const cands = (a.depuis === "main" ? p.main : a.depuis === "defausse" ? p.defausse : [...p.main, ...p.defausse]).filter(x => this.filtreRecherche(x, a));
            if (!cands.length) break;
            const r = await this.demander(o, "choisirCartes", { titre: `${src.nom} : choisis ${a.jusqua ? "jusqu'à " : ""}1 carte à ajouter ${a.face_visible ? "face visible " : ""}au-dessus de tes Vies`, cartes: cands, min: a.jusqua ? 0 : 1, max: 1, but: "vie", src });
            if (!r.length) break; c = r[0];
          } else c = p.deck[0];
          if (!c) break; this.deplacer(c, "vie", "debut"); if (a.face_visible) c.visible = true;
        }
        this.log(`   ${p.nom} ajoute ${k} carte(s) à ses Vies`);
        if (!p.deck.length) this.perdre(o, "deck vide"); break;
      }
      case "vie_vers_main": if (this.vieBloquee(o)) this.log(`   ${p.nom} ne peut pas ajouter de Vie à sa main ce tour`); else await this.vieVersMain(o, n); break;
      case "vie_defausser": { const t = this.J[a.camp === "allie" ? o : 1 - o]; for (let k = 0; k < n && t.vie.length; k++) await this.retirerVie(t.idx, t.vie[0], "defausse"); this.log(`   ${n} Vie(s) de ${t.nom} défaussée(s)`); break; }
      case "regarder_vie": {
        let cote = a.camp;
        if (cote === "choix") cote = await this.demander(o, "choisirOption", { titre: "Regarder les Vies de qui ?", options: [{ v: "allie", l: "Mes Vies" }, { v: "adverse", l: "Vies de l'adversaire" }] });
        const t = this.J[cote === "adverse" ? 1 - o : o], top = t.vie.slice(0, n);
        if (!top.length) break;
        await this.demander(o, "montrer", { titre: `Vie de ${t.nom} (carte du dessus)`, cartes: top });
        const pos = await this.demander(o, "choisirOption", { titre: "Replacer au-dessus ou au-dessous de la pile de Vies ?", options: [{ v: "dessus", l: "Au-dessus" }, { v: "dessous", l: "Au-dessous" }] });
        if (pos === "dessous") t.vie = t.vie.filter(c => !top.includes(c)).concat(top);
        this.log(`   ${this.nomJ(o)} regarde ${top.length} Vie(s) de ${t.nom}`); break;
      }
      case "infliger_degats": this.log(`   ${src.nom} inflige ${n} dégât(s)`); await this.degatsVie(1 - o, n, false); break;
      case "nom_equivalent": break;                                 /* règle permanente, lue par nomsDe() */
      case "melanger_deck": melanger(p.deck); break;
      case "si": if ((a.conditions || []).every(x => this.cond(src, x))) for (const s of a.alors || []) await this.action(src, s, ctx); break;
      case "option_payante": {
        const cs = a.couts || [];
        if (!this.peutPayer(src, cs)) { this.log(`   (coût impossible : ${this.texteCouts(cs)})`); break; }
        if (await this.demander(o, "confirmer", { texte: `Payer (${this.texteCouts(cs)}) pour : ${(a.alors || []).map(texteA).join(" ; ")} ?`, carte: src, couts: cs })) { await this.payer(src, cs); for (const s of a.alors || []) await this.action(src, s, ctx); }
        break;
      }
      case "plus_tard": this.differes.push({ src, tour: this.tour, alors: a.alors || [] }); this.log(`   (effet de ${src.nom} différé à la fin du tour)`); break;
      case "choix": {
        const ops = [a.opt1, a.opt2, a.opt3].map((l, i) => ({ l, i })).filter(x => x.l && x.l.length);
        if (!ops.length) break;
        const v = ops.length === 1 ? ops[0].i : +(await this.demander(o, "choisirOption", { titre: `${src.nom} : choisis un effet`, options: ops.map(x => ({ v: String(x.i), l: `${x.i + 1}. ${x.l.map(texteA).join(" ; ")}` })) }));
        if (a.annul_don && this.donTerrain(1 - o) >= a.annul_don && await this.demander(1 - o, "confirmer", { texte: `« ${src.nom} » : ${this.nomJ(o)} choisit « ${(a["opt" + (v + 1)] || []).map(texteA).join(" ; ")} ». Renvoyer ${a.annul_don} DON!! dans ton deck DON!! pour annuler cet effet ?`, carte: src, annul: true })) {
          await this.retournerDon(1 - o, a.annul_don); this.log("   Effet annulé par l'adversaire"); break;
        }
        for (const s of a["opt" + (v + 1)] || []) await this.action(src, s, ctx); break;
      }
      default: this.log(`⚠ À appliquer à la main (« ${src.nom} ») : ${a.texte || a.type}`);
    }
  }
  /* ---------- jouer une carte ---------- */
  async jouer(c, { etat = "actif", mot } = {}) {
    const o = c.owner, p = this.J[o], type = typeDe(c);
    this.retirer(c); p.joues.push({ tour: this.tour, type, cout: c.def.cout || 0 });
    if (type === "evenement") {
      c.zone = "res"; this.log(`🎴 ${p.nom} joue l'événement ${c.nom}`); await this.evenementJoueur("adv_event", 1 - o);
      await this.lancerEffets(c, "on_play"); await this.lancerEffets(c, "main_event");
      this.avertirNote(c); this.deplacer(c, "defausse"); return;
    }
    if (type === "lieu") {
      if (p.lieu) { this.log(`   ${p.lieu.nom} est défaussé (remplacé)`); this.deplacer(p.lieu, "defausse"); }
      c.zone = "lieu"; c.etat = etat; c.tour = this.tour; p.lieu = c;
    } else {
      if (p.persos.length >= 5) {
        const sel = await this.demander(o, "choisirCartes", { titre: "Terrain plein : choisis un Personnage à défausser", cartes: [...p.persos], min: 1, max: 1, but: "sacrifice" });
        await this.retirerDuTerrain(sel[0], "defausse", null);
      }
      c.zone = "perso"; c.etat = etat; c.tour = this.tour; p.persos.push(c);
    }
    if (mot) c.mods.push({ t: "mot", mot, exp: { k: "perm" } });
    this.log(`🎴 ${p.nom} pose ${c.nom}`); this.maj();
    if (type === "personnage") await this.evenement("ally_played", c);
    await this.lancerEffets(c, "on_play"); this.avertirNote(c);
    await this.pause(.5);
  }
  avertirNote(c) { const n = this.noteManuelle(c); if (n) this.log(`⚠ « ${c.nom} » : effet à appliquer à la main → ${n}`); }
  /* ---------- déroulement ---------- */
  async lancer() {
    try { await this.preparer(); for (;;) await this.tourComplet(); }
    catch (e) { if (!(e instanceof Fin)) throw e; }
    this.maj(); return this.fin;
  }
  async preparer() {
    const first = this.opts.premier === "hasard" ? (Math.random() < .5 ? 0 : 1) : +this.opts.premier;
    this.premier = first; this.actif = first; this.phase = "preparation";
    this.log(`🎲 ${this.nomJ(first)} commence.`);
    for (const p of this.J) { melanger(p.deck); p.deck.forEach(c => c.zone = "deck"); }
    for (const p of this.J) { p.main = p.deck.splice(0, 5); p.main.forEach(c => c.zone = "main"); }
    for (const i of [first, 1 - first]) {
      const p = this.J[i];
      if (await this.demander(i, "mulligan", { main: p.main })) {
        p.deck.push(...p.main); p.main = []; melanger(p.deck); p.main = p.deck.splice(0, 5); p.main.forEach(c => c.zone = "main"); this.log(`🔄 ${p.nom} fait un mulligan`);
      }
    }
    for (const p of this.J) { p.vie = p.deck.splice(0, p.leader.def.vie || 5); p.vie.forEach(c => c.zone = "vie"); }
    for (const i of [first, 1 - first]) await this.lancerEffets(this.J[i].leader, "debut_partie");
    this.maj();
  }
  async tourComplet() {
    await this.debutTour();
    const ctrl = this.ctrls[this.actif];
    this.phase = "main"; this.occupe = !ctrl.humain; this.maj();
    await ctrl.jouerMain(this);
    if (this.fin) throw new Fin();
    this.occupe = true;
    await this.finTour();
    this.actif = 1 - this.actif;
  }
  async debutTour() {
    this.tour++; const i = this.actif, p = this.J[i]; p.tourJoue++; this.phase = "recharge"; this.occupe = true;
    this.log(`━━ Tour ${this.tour} : ${p.nom} ━━`);
    this.terrain(i).forEach(c => { p.donRepos += c.dons; c.dons = 0; });
    this.terrain(i, true).forEach(c => { if (c.etat === "repos" && !this.interdit(c, "se_redresser")) c.etat = "actif"; });
    this.expirer("recharge", i);
    p.donActif += p.donRepos; p.donRepos = 0;
    await this.evenementJoueur("debut_tour", i);
    this.phase = "pioche";
    if (!(this.tour === 1)) await this.piocher(i, 1);
    this.phase = "don";
    const k = Math.min(this.tour === 1 ? 1 : 2, p.donDeck); p.donDeck -= k; p.donActif += k;
    this.log(`   DON!! +${k}`); this.maj(); if (k) await this.evenementJoueur("don_ajoute", i); await this.pause();
  }
  async finTour() {
    this.phase = "fin";
    for (const c of this.terrain(this.actif, true)) await this.lancerEffets(c, "end_turn");
    const dif = this.differes.filter(d => d.tour === this.tour); this.differes = this.differes.filter(d => d.tour !== this.tour);
    for (const d of dif) { this.log(`⏱ Effet différé de ${d.src.nom}`); for (const a of d.alors) await this.action(d.src, a, {}); }
    this.expirer("fin_tour"); this.maj();
  }
  /* ---------- actions de la phase principale (utilisées par l'interface ET par l'IA) ---------- */
  peutJouerMain(c) {
    const p = this.J[c.owner];
    if (this.actif !== c.owner || this.phase !== "main") return "Ce n'est pas ta phase principale";
    if (c.zone !== "main") return "Carte pas en main";
    const t = typeDe(c); if (t === "leader") return "Un Leader ne se joue pas";
    const cout = this.coutDe(c); if (p.donActif < cout) return `Coût ${cout} : pas assez de DON!! actifs (${p.donActif})`;
    if (p.interdits.some(i => !i.q && (!i.type_carte || nrm(i.type_carte) === t) && (!defini(i.cout_base_min) || (c.def.cout || 0) >= i.cout_base_min))) return "Une restriction t'empêche de jouer cette carte ce tour";
    if (t === "evenement") { const e = this.effs(c); if (e.length && !e.some(x => ["on_play", "main_event"].includes(x.decl))) return "Cet événement ne se joue qu'en Contre"; }
    return null;
  }
  async actionJouer(c) {
    const r = this.peutJouerMain(c); if (r) return this.log("⛔ " + r);
    const p = this.J[c.owner], cout = this.coutDe(c); p.donActif -= cout; p.donRepos += cout;
    await this.jouer(c);
  }
  peutAttacher(c) { if (this.actif !== c.owner || this.phase !== "main") return "Pas ta phase principale"; if (!["leader", "perso"].includes(c.zone)) return "Seulement Leader/Personnage"; return this.J[c.owner].donActif < 1 ? "Aucun DON!! actif" : null; }
  actionAttacher(c, n = 1) { if (this.peutAttacher(c)) return; const p = this.J[c.owner], k = Math.min(n, p.donActif); p.donActif -= k; c.dons += k; this.log(`   +${k} DON!! sur ${c.nom}`); }
  ciblesAttaque(c) {
    const D = this.J[1 - c.owner], neuf = c.zone === "perso" && c.tour === this.tour;
    const persoSeul = neuf && !this.aMot(c, "Initiative") && this.aMot(c, "Initiative : Personnage");
    return [...(persoSeul ? [] : [D.leader]), ...D.persos.filter(x => x.etat === "repos")];
  }
  peutAttaquer(c) {
    if (this.actif !== c.owner || this.phase !== "main") return "Pas ta phase principale";
    if (!["leader", "perso"].includes(c.zone)) return "Seulement Leader/Personnage";
    if (this.J[c.owner].tourJoue <= 1) return "Aucune attaque pendant le premier tour de chaque joueur";
    if (c.etat !== "actif") return "Cette carte est en repos";
    if (this.interdit(c, "attaquer")) return "Cette carte ne peut pas attaquer";
    if (c.zone === "perso" && c.tour === this.tour && !this.aMot(c, "Initiative") && !this.aMot(c, "Initiative : Personnage")) return "Posée ce tour (pas d'Initiative)";
    return this.ciblesAttaque(c).length ? null : "Aucune cible possible";
  }
  async actionAttaquer(c) {
    const r = this.peutAttaquer(c); if (r) return this.log("⛔ " + r);
    const t = this.ciblesAttaque(c);
    const cible = t.length === 1 ? t[0] : (await this.demander(c.owner, "choisirCartes", { titre: `${c.nom} attaque : choisis la cible`, cartes: t, min: 1, max: 1, but: "attaque", src: c }))[0];
    if (cible) await this.attaquer(c, cible);
  }
  peutActiver(src, k) {
    const ef = this.effs(src)[k];
    if (!ef || ef.decl !== "activate_main") return "Pas un effet à activer";
    if (this.actif !== src.owner || this.phase !== "main") return "Pas ta phase principale";
    if (!this.surTerrain(src)) return "La carte doit être sur le terrain";
    if (!this.peutDeclencher(src, ef, k)) return ef.une_fois && src.une[k] === this.tour ? "Déjà utilisé ce tour" : "Conditions de DON!! non remplies";
    if (!(ef.conditions || []).every(c => this.cond(src, c))) return "Condition non remplie";
    if (!this.peutPayer(src, ef.couts || [])) return "Coût impossible à payer";
    if (!(ef.actions || []).length) return "Effet non codé (voir la note de la carte)";
    return null;
  }
  async actionActiver(src, k) {
    const r = this.peutActiver(src, k); if (r) return this.log("⛔ " + r);
    const ef = this.effs(src)[k];
    if (await this.executer(src, ef, {}, "actif") && ef.une_fois) src.une[k] = this.tour;
    this.avertirNote(src);
  }
  actionsDe(c) {
    const out = [];
    if (this.fin || c.owner !== this.actif || this.phase !== "main") return out;
    if (c.zone === "main") out.push({ id: "jouer", label: `Jouer (coût ${this.coutDe(c)})`, raison: this.peutJouerMain(c) });
    if (["leader", "perso"].includes(c.zone)) {
      out.push({ id: "attaquer", label: "⚔ Attaquer", raison: this.peutAttaquer(c) });
      out.push({ id: "don", label: "Donner 1 DON!!", raison: this.peutAttacher(c) });
    }
    if (this.surTerrain(c)) this.effs(c).forEach((e, k) => { if (e.decl === "activate_main") out.push({ id: "act:" + k, label: `Activer l'effet ${k + 1}`, raison: this.peutActiver(c, k) }); });
    return out;
  }
  async faire(c, id) {
    if (id === "jouer") return this.actionJouer(c);
    if (id === "attaquer") return this.actionAttaquer(c);
    if (id === "don") return this.actionAttacher(c);
    if (id.startsWith("act:")) return this.actionActiver(c, +id.slice(4));
  }
  /* ---------- combat ---------- */
  optionsContre(i) {
    const p = this.J[i], out = [];
    p.main.forEach(c => {
      if (c.def.contre > 0 && typeDe(c) !== "evenement") out.push({ carte: c, type: "perso", valeur: c.def.contre, raison: null });
      const efs = this.effs(c).filter(e => e.decl === "counter");
      if (efs.length) {
        const cout = this.coutDe(c); let raison = null;
        if (p.donActif < cout) raison = `Coût ${cout} DON!!`;
        else if (!efs.some(e => (e.conditions || []).every(x => this.cond(c, x)) && this.peutPayer(c, e.couts || []))) raison = "Condition/coût non remplis";
        const valeur = efs.flatMap(e => e.actions || []).filter(a => a.type === "puissance" && a.valeur > 0).reduce((s, a) => s + a.valeur, 0);
        out.push({ carte: c, type: "event", valeur, cout, raison });
      }
    });
    return out;
  }
  async appliquerContre(i, o) {
    const p = this.J[i], c = o.carte;
    if (o.type === "perso") { this.deplacer(c, "defausse"); this.bataille.contre += o.valeur; this.log(`🛡 ${p.nom} défausse ${c.nom} : Contre +${o.valeur}`); return; }
    p.donActif -= o.cout; p.donRepos += o.cout; this.retirer(c); c.zone = "res"; this.log(`🛡 ${p.nom} joue l'événement Contre ${c.nom}`); await this.evenementJoueur("adv_event", 1 - i);
    for (const ef of this.effs(c)) if (ef.decl === "counter") await this.executer(c, ef, { bataille: true }, "actif");
    this.avertirNote(c); this.deplacer(c, "defausse");
  }
  async attaquer(att, cible) {
    const D = this.J[1 - att.owner], A = this.J[att.owner];
    att.etat = "repos"; att.attaqueTour = this.tour; const B = this.bataille = { att, cible, contre: 0 };
    this.log(`⚔ ${att.nom} (${this.puissanceDe(att)}) attaque ${cible.zone === "leader" ? "le Leader " : ""}${cible.nom} (${this.puissanceDe(cible)})`);
    this.maj(); await this.pause();
    try {
      await this.lancerEffets(att, "when_attacking");
      for (const s of this.terrain(D.idx, true)) await this.lancerEffets(s, "opp_attack");
      if (!this.surTerrain(att) || !this.surTerrain(B.cible)) return this.log("   L'attaque est annulée.");
      if (!this.interdit(att, "etre_bloque")) {
        const bl = D.persos.filter(c => c.etat === "actif" && this.aMot(c, "Bloqueur") && !this.interdit(c, "bloquer") && c !== B.cible);
        if (bl.length) {
          const b = await this.demander(D.idx, "blocage", { att, cible: B.cible, bloqueurs: bl });
          if (b) { b.etat = "repos"; B.cible = b; this.log(`🧱 ${D.nom} bloque avec ${b.nom}`); await this.lancerEffets(b, "on_block"); }
        }
      }
      for (let g = 0; g < 30; g++) {
        const opts = this.optionsContre(D.idx);
        if (!opts.some(o => !o.raison)) break;
        const o = await this.demander(D.idx, "contre", { att, cible: B.cible, options: opts, contre: B.contre, pa: this.puissanceDe(att), pd: this.puissanceDe(B.cible) + B.contre });
        if (!o) break;
        await this.appliquerContre(D.idx, o); this.maj(); await this.pause(.6);
      }
      if (!this.surTerrain(att) || !this.surTerrain(B.cible)) return this.log("   L'attaque est annulée.");
      const pa = this.puissanceDe(att), pd = this.puissanceDe(B.cible) + B.contre;
      this.log(`   Puissance ${pa} contre ${pd}`);
      if (pa >= pd) {
        if (B.cible.zone === "leader") await this.degatsVie(D.idx, this.aMot(att, "Double attaque") ? 2 : 1, this.aMot(att, "Bannissement"));
        else if (B.cible.zone === "perso") await this.ko(B.cible, null);
      } else this.log("   L'attaque échoue.");
    } finally { this.bataille = null; this.expirer("bataille"); this.maj(); }
    await this.pause(.6);
  }
  async degatsVie(i, n, bannir) {
    const D = this.J[i];
    for (let k = 0; k < n; k++) {
      if (!D.vie.length) this.perdre(i, "Leader touché sans aucune Vie");
      const v = D.vie.shift(); v.zone = "res"; v.visible = false; this.log(`💔 ${D.nom} perd une Vie (${D.vie.length} restante(s))`); this.maj(); await this.evenementGlobal("vie_quittee");
      if (bannir) { this.deplacer(v, "defausse"); continue; }
      const trig = this.effs(v).filter(e => e.decl === "trigger" && ((e.actions || []).length || (e.couts || []).length));
      if (trig.length && await this.demander(i, "confirmer", { texte: `Activer le Trigger de « ${v.nom} » ?`, carte: v, trigger: true })) {
        this.log(`🎯 Trigger de ${v.nom} !`);
        for (const ef of trig) await this.executer(v, ef, {}, "auto");
        if (v.zone === "res") this.deplacer(v, "defausse");
      } else this.deplacer(v, "main");
    }
  }
  /* ---------- outils manuels (effets non codés) ---------- */
  async manuel(c, op) {
    const p = this.J[c.owner];
    switch (op) {
      case "repos": c.etat = "repos"; break; case "actif": c.etat = "actif"; break;
      case "ko": if (c.zone === "perso") await this.ko(c, null); else this.deplacer(c, "defausse"); break;
      case "main": this.surTerrain(c) ? await this.retirerDuTerrain(c, "main", null) : this.deplacer(c, "main"); break;
      case "dessous": this.surTerrain(c) ? await this.retirerDuTerrain(c, "deck", null) : this.deplacer(c, "deck"); break;
      case "defausse": this.surTerrain(c) ? await this.retirerDuTerrain(c, "defausse", null) : this.deplacer(c, "defausse"); break;
      case "puiss+": c.mods.push({ t: "puissance", v: 1000, exp: { k: "fin_tour", n: this.tour } }); break;
      case "puiss-": c.mods.push({ t: "puissance", v: -1000, exp: { k: "fin_tour", n: this.tour } }); break;
    }
    this.log(`🛠 Manuel : ${c.nom} → ${op}`);
  }
  async manuelJoueur(i, op) {
    const p = this.J[i];
    if (op === "pioche") await this.piocher(i, 1);
    if (op === "don") { if (p.donDeck) { p.donDeck--; p.donActif++; } }
    if (op === "vie_main" && p.vie.length) this.deplacer(p.vie[0], "main");
    if (op === "vie_defausse" && p.vie.length) this.deplacer(p.vie[0], "defausse");
    if (op === "deck_defausse" && p.deck.length) this.deplacer(p.deck[0], "defausse");
    this.log(`🛠 Manuel (${p.nom}) : ${op}`);
  }
  /* Enveloppe pour les actions déclenchées par un humain : verrou + gestion de la fin de partie */
  async agir(fn) {
    if (this.occupe || this.fin) return;
    this.occupe = true;
    try { await fn(); } catch (e) { if (!(e instanceof Fin)) { console.error(e); this.log("⚠ Erreur : " + e.message); } }
    finally { this.occupe = false; this.maj(); if (this.fin && this.sortieMain) this.sortieMain(); }
  }
}

/* Deck automatique (adversaire aléatoire / deck de démonstration) */
function deckAuto(data, leaderId) {
  const L = data.cartes.find(c => c.id === leaderId), regle = data.effets[leaderId]?.regle_deck?.familles || [], interd = data.effets[leaderId]?.regle_deck?.familles_interdites || [];
  const lc = L.couleurs || [];
  let pool = data.cartes.filter(c => nrm(c.type_carte) !== "leader" && defini(c.cout) && (!(c.couleurs || []).length || !lc.length || c.couleurs.some(x => lc.includes(x))) &&
    (!regle.length || (c.familles || []).some(f => regle.some(r => nrm(r) === nrm(f)))) && !(c.familles || []).some(f => interd.some(r => nrm(r) === nrm(f))));
  pool = pool.map(c => [c, Math.abs(c.cout - 3) + Math.random() * 4]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  const cartes = {}; let n = 0;
  for (const c of pool) { const q = Math.min(4 - (cartes[c.id] || 0), 50 - n); if (q > 0) { cartes[c.id] = (cartes[c.id] || 0) + q; n += q; } }
  return { nom: "Deck auto — " + L.nom, leader: leaderId, cartes, variantes: {} };
}

/* Legalité d'un deck (règles officielles : 1 Leader, 50 cartes, 4 exemplaires max, couleurs du Leader, restriction de famille du Leader) */
function validerDeck(data, d) {
  const par = {}; data.cartes.forEach(c => par[c.id] = c);
  const L = par[d.leader];
  if (!L || nrm(L.type_carte) !== "leader") return ["Aucun Leader valide"];
  const pb = [], ids = Object.keys(d.cartes || {}), total = ids.reduce((a, i) => a + d.cartes[i], 0);
  if (total !== 50) pb.push(`${total}/50 cartes dans le deck`);
  const lc = (L.couleurs || []).map(nrm), regle = data.effets[d.leader]?.regle_deck?.familles || [];
  const coul = [], fam = [], interd = [], regleI = data.effets[d.leader]?.regle_deck?.familles_interdites || [];
  ids.forEach(i => {
    const c = par[i];
    if (!c) return pb.push(`Carte inconnue n°${i}`);
    if (d.cartes[i] > 4) pb.push(`Plus de 4 exemplaires de ${c.nom}`);
    if (nrm(c.type_carte) === "leader") pb.push(`${c.nom} est un Leader : il ne va pas dans les 50 cartes`);
    if ((c.couleurs || []).length && lc.length && !c.couleurs.some(x => lc.includes(nrm(x)))) coul.push(c.nom);
    if (regle.length && !(c.familles || []).some(f => regle.some(r => nrm(r) === nrm(f)))) fam.push(c.nom);
    if (regleI.length && (c.familles || []).some(f => regleI.some(r => nrm(r) === nrm(f)))) interd.push(c.nom);
  });
  if (coul.length) pb.push("Couleurs incompatibles avec le Leader : " + [...new Set(coul)].join(", "));
  if (interd.length) pb.push("Familles interdites par le Leader : " + [...new Set(interd)].join(", "));
  if (fam.length) pb.push(`Restriction de famille du Leader non respectée : ` + [...new Set(fam)].join(", "));
  return pb;
}

root.SIM = { VERSION: "2026-12-19.3", Jeu, Fin, deckAuto, validerDeck, nrm, melanger, COULS, typeDe };
if (typeof module !== "undefined") module.exports = root.SIM;
})(typeof globalThis !== "undefined" ? globalThis : window);
