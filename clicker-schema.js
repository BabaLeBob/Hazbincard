/* Hazbincard – CLICKER : vocabulaire des bonus, données par défaut et moteur d'économie.
   Partagé par le jeu (clicker.html) et l'admin (clicker-admin.html). Aucune dépendance au DOM. */
(function (root) {
"use strict";
const nrmCK = s => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const num = v => (v === "" || v === null || v === undefined || isNaN(+v)) ? 0 : +v;

/* Types de bonus. pct = la valeur est un pourcentage. cible = le bonus a besoin d'une pièce ("piece") ou d'un personnage ("perso"). */
const BONUS = {
  clic_flat:    { nom: "Clients par clic (+N)", t: v => `+${f(v)} client(s) par clic` },
  clic_mult:    { nom: "Valeur du clic (+N %)", pct: 1, t: v => `Clics +${f(v)} %` },
  clic_cps_pct: { nom: "Clic = N % de la production/s", pct: 1, t: v => `Chaque clic rapporte aussi ${f(v)} % de la production par seconde` },
  cps_flat:     { nom: "Production fixe (+N clients/s)", t: v => `+${f(v)} client(s)/s` },
  cps_mult:     { nom: "Production totale (+N %)", pct: 1, t: v => `Production totale +${f(v)} %` },
  piece_mult:   { nom: "Production d'une pièce (+N %)", pct: 1, cible: "piece", t: (v, c, D) => `${nomPiece(D, c)} : production +${f(v)} %` },
  reduc_cout:   { nom: "Coût des pièces (−N %)", pct: 1, t: v => `Pièces ${f(v)} % moins chères` },
  reduc_booster:{ nom: "Prix des boosters (−N %)", pct: 1, t: v => `Boosters ${f(v)} % moins chers` },
  vip_freq:     { nom: "Clients VIP plus fréquents (+N %)", pct: 1, t: v => `Clients VIP ${f(v)} % plus fréquents` },
  vip_gain:     { nom: "Gains des VIP (+N %)", pct: 1, t: v => `Gains des clients VIP +${f(v)} %` },
  hors_ligne:   { nom: "Gains hors-ligne (+N points de %)", pct: 1, t: v => `Gains hors-ligne +${f(v)} points de %` }
};
const PERSO_BOOST = { nom: "Booste un personnage (+N % de ses bonus)", pct: 1, cible: "perso", t: (v, c, D) => `Bonus de ${nomPerso(D, c)} +${f(v)} %` };
const f = v => { v = +v; return Math.abs(v) >= 1000 ? fmt(v) : String(+v.toFixed(2)); };
const nomPiece = (D, id) => (D.pieces.find(p => p.id === id) || {}).nom || "?";
const nomPerso = (D, id) => (D.persos.find(p => p.id === id) || {}).nom || "?";
const defBonus = t => BONUS[t] || (t === "perso_boost" ? PERSO_BOOST : null);
function texteBonus(b, D) { const d = defBonus(b.type); return d ? d.t(num(b.valeur), b.cible, D) : "Bonus inconnu"; }

const SUF = ["", "K", "M", "Md", "B", "Bd", "T", "Td", "Qa", "Qi", "Sx"];   /* K, million, milliard, billion… */
function fmt(n) {
  if (!isFinite(n)) return "∞";
  if (n < 0) return "−" + fmt(-n);
  if (n < 1000) return n < 10 ? (Math.round(n * 10) / 10).toString().replace(".", ",") : Math.floor(n).toString();
  const k = Math.min(SUF.length - 1, Math.floor(Math.log10(n) / 3));
  if (k >= SUF.length - 1 && n >= 1e33) return n.toExponential(2).replace(".", ",");
  const v = n / Math.pow(1000, k);
  return (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.floor(v).toString()).replace(".", ",") + " " + SUF[k];
}
const dur = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h} h ${m} min` : m ? `${m} min ${s % 60} s` : `${s} s`; };

/* ===== Données par défaut (clicker.json). Tout est modifiable dans clicker-admin.html ===== */
function defaultData() {
  const P = (id, nom, emoji, description, coutBase, cps) => ({ id, nom, emoji, description, coutBase, cps });
  const C = (id, nom, alias, emoji, description, cout, condition, bonus) => ({ id, nom, alias, emoji, description, cout, condition, bonus });
  return {
    version: 1,
    config: {
      nomJeu: "Hazbin Hotel Clicker", monnaie: "clients", monnaieSingulier: "client", emojiClic: "🏨", imageClic: "",
      clicBase: 1, croissanceCout: 1.15,
      tailleBooster: 3, prixBooster: 500, croissanceBooster: 1.25, garantieRarete: "R", typesBooster: ["Personnage", "Événement", "Lieu", "Leader"],
      doublonsBonus: 25, doublonsMax: 5, ratioNonLie: 0.1,
      horsLigne: 50, horsLigneMaxHeures: 8,
      vipMin: 60, vipMax: 180, vipVisible: 13
    },
    raretes: [
      { id: "C", poids: 60, bonus: 5 }, { id: "UC", poids: 25, bonus: 8 }, { id: "R", poids: 20, bonus: 10 },
      { id: "SR", poids: 8, bonus: 20 }, { id: "SEC", poids: 1.5, bonus: 50 }, { id: "L", poids: 2, bonus: 30 }, { id: "SP", poids: 0.5, bonus: 60 }
    ],
    vip: [
      { id: "pourboire", nom: "Gros pourboire", type: "gain", valeur: 900, duree: 0, poids: 60, texte: "Un client VIP laisse un énorme pourboire !" },
      { id: "ruee", nom: "Ruée de clients", type: "frenzy_cps", valeur: 7, duree: 77, poids: 30, texte: "Ruée de clients : production ×7" },
      { id: "fans", nom: "Fan-club en délire", type: "frenzy_clic", valeur: 777, duree: 13, poids: 10, texte: "Fan-club en délire : clics ×777" }
    ],
    pieces: [
      P("reception", "Réception", "🛎️", "Un démon souriant (ou pas) accueille les âmes perdues.", 15, 0.1),
      P("salon", "Salon", "🛋️", "Des canapés élimés où les pécheurs discutent rédemption.", 100, 1),
      P("chambre", "Chambre d'hôte", "🛏️", "Une chambre pour un pécheur en quête de pardon.", 1100, 8),
      P("bar", "Bar", "🍸", "Le comptoir où on noie ses regrets.", 12000, 47),
      P("cuisine", "Cuisine", "🍳", "Ça sent le soufre et la bonne volonté.", 130000, 260),
      P("bal", "Salle de bal", "💃", "Des soirées qui réchauffent l'Enfer.", 1.4e6, 1400),
      P("therapie", "Salle de thérapie", "🛋️", "On y parle de ses problèmes… à l'ancienne.", 2e7, 7800),
      P("studio", "Studio de télévision", "📺", "La publicité de l'hôtel passe en direct.", 3.3e8, 44000),
      P("cabaret", "Cabaret", "🎭", "Spectacles, plumes et paillettes.", 5.1e9, 260000),
      P("radio", "Tour de radio", "📻", "Une voix grésillante qui hypnotise les foules.", 7.5e10, 1.6e6),
      P("tour", "Toit de l'hôtel", "🌆", "Une vue imprenable sur l'Enfer.", 1e12, 1e7),
      P("portail", "Portail vers le Paradis", "🌈", "Le rêve de Charlie : la rédemption pour tous.", 1.4e13, 6.5e7)
    ],
    persos: [
      C("charlie", "Charlie", "Charlie,Charlie Morningstar", "🌈", "La princesse de l'Enfer croit en la rédemption.", 1500, null, [{ type: "cps_mult", valeur: 5 }, { type: "cps_flat", valeur: 1 }]),
      C("vaggie", "Vaggie", "Vaggie,Vaggi", "🛡️", "Garde du corps de l'hôtel : rien ne passe.", 4000, { piece: "reception", n: 10 }, [{ type: "clic_flat", valeur: 2 }, { type: "clic_mult", valeur: 25 }]),
      C("niffty", "Niffty", "Niffty,Nifty", "🧹", "Elle nettoie tout. Vraiment tout.", 20000, { piece: "chambre", n: 5 }, [{ type: "piece_mult", cible: "chambre", valeur: 50 }, { type: "piece_mult", cible: "salon", valeur: 25 }]),
      C("angel", "Angel Dust", "Angel Dust,Angel", "🕷️", "Star du X : les fans accourent.", 60000, { piece: "chambre", n: 10 }, [{ type: "clic_mult", valeur: 50 }, { type: "piece_mult", cible: "cabaret", valeur: 15 }]),
      C("husk", "Husk", "Husk", "🃏", "Barman blasé mais indispensable.", 150000, { piece: "bar", n: 1 }, [{ type: "piece_mult", cible: "bar", valeur: 100 }, { type: "reduc_cout", valeur: 2 }]),
      C("sirpentious", "Sir Pentious", "Sir Pentious,Pentious", "🐍", "Inventeur excentrique aux machines douteuses.", 1.2e6, { piece: "cuisine", n: 5 }, [{ type: "piece_mult", cible: "cuisine", valeur: 80 }, { type: "cps_flat", valeur: 50 }]),
      C("alastor", "Alastor", "Alastor", "📻", "Le Démon de la Radio : toujours souriant.", 6e6, { piece: "bal", n: 1 }, [{ type: "vip_freq", valeur: 50 }, { type: "vip_gain", valeur: 100 }, { type: "cps_mult", valeur: 5 }]),
      C("rosie", "Rosie", "Rosie", "🎩", "Matriarche des Seigneurs Suprêmes, adore recevoir.", 4e7, { piece: "bal", n: 10 }, [{ type: "piece_mult", cible: "bal", valeur: 60 }, { type: "piece_mult", cible: "cabaret", valeur: 30 }]),
      C("lucifer", "Lucifer", "Lucifer,Lucifer Morningstar", "🦆", "Le Roi de l'Enfer et son amour des canards.", 2.5e8, { piece: "therapie", n: 3 }, [{ type: "cps_mult", valeur: 10 }, { type: "hors_ligne", valeur: 25 }]),
      C("vox", "Vox", "Vox,Vox Dei", "📺", "Le roi des écrans et de la propagande.", 1.2e9, { piece: "studio", n: 1 }, [{ type: "piece_mult", cible: "studio", valeur: 80 }, { type: "clic_cps_pct", valeur: 2 }]),
      C("velvette", "Velvette", "Velvette", "📱", "Reine de la mode et des réseaux.", 4e9, { piece: "studio", n: 5 }, [{ type: "reduc_booster", valeur: 20 }, { type: "piece_mult", cible: "studio", valeur: 40 }]),
      C("valentino", "Valentino", "Valentino", "🕶️", "Le plus influent des Vees. Et le plus toxique.", 3e10, { piece: "cabaret", n: 1 }, [{ type: "piece_mult", cible: "cabaret", valeur: 100 }, { type: "reduc_cout", valeur: 3 }]),
      C("adam", "Adam", "Adam", "👼", "Le premier homme, exorciste en chef. Très sûr de lui.", 2e11, { piece: "cabaret", n: 5 }, [{ type: "clic_mult", valeur: 200 }, { type: "clic_flat", valeur: 50 }]),
      C("lute", "Lute", "Lute", "⚔️", "Générale des exorcistes. Impitoyable.", 1.5e12, { piece: "radio", n: 1 }, [{ type: "clic_cps_pct", valeur: 3 }, { type: "cps_mult", valeur: 5 }]),
      C("lilith", "Lilith", "Lilith,Lilith et Lucifer Morningstar", "🌑", "La première femme, mère des démons.", 2e13, { piece: "tour", n: 1 }, [{ type: "cps_mult", valeur: 25 }]),
      C("sera", "Sera", "Sera,Séraphin", "🪽", "Archange aux ailes immaculées.", 3e14, { piece: "portail", n: 1 }, [{ type: "cps_mult", valeur: 40 }, { type: "piece_mult", cible: "portail", valeur: 100 }])
    ],
    cartes: {}   /* personnalisations par carte : { "12": { perso: "husk"|"aucun", bonus: [...], desactive: true } } */
  };
}

/* ===== Moteur d'économie (pur) ===== */
class Moteur {
  constructor(D, cartes) {
    this.D = D; this.cartes = cartes || [];
    this.par = new Map(this.cartes.map(c => [String(c.id), c]));
    this.liens = new Map(); this.cartes.forEach(c => this.liens.set(String(c.id), this.calcLien(c)));
  }
  calcLien(c) {
    const o = (this.D.cartes || {})[c.id];
    if (o && o.perso) return o.perso === "aucun" ? null : o.perso;
    const nom = nrmCK(c.nom), al = p => [p.nom, ...String(p.alias || "").split(",")].map(nrmCK).filter(Boolean);
    for (const p of this.D.persos) if (al(p).includes(nom)) return p.id;
    if (nrmCK(c.type_carte) === "personnage") for (const p of this.D.persos) if (al(p).some(a => (" " + nom + " ").includes(" " + a + " "))) return p.id;
    return null;
  }
  lien(c) { return this.liens.get(String(c.id)) || null; }
  actif(c) { const o = (this.D.cartes || {})[c.id]; return !(o && o.desactive); }
  rarete(c) { return this.D.raretes.find(r => r.id === c.rarete) || this.D.raretes[0] || { id: "?", poids: 1, bonus: 5 }; }
  effetCarte(c) {
    const o = (this.D.cartes || {})[c.id];
    if (o && o.bonus && o.bonus.length) return o.bonus;
    const v = this.rarete(c).bonus, p = this.lien(c);
    return p ? [{ type: "perso_boost", cible: p, valeur: v }] : [{ type: "cps_mult", valeur: +(v * (this.D.config.ratioNonLie ?? .1)).toFixed(2) }];
  }
  facteurDoublons(n) { const C = this.D.config; return 1 + (C.doublonsBonus / 100) * Math.max(0, Math.min(n - 1, C.doublonsMax)); }
  /* Calcule tous les bonus actifs pour un état E { pieces:{id:n}, persos:{id:true}, cartes:{id:n} } */
  calculer(E) {
    const D = this.D, S = { clicFlat: 0, clicMult: 0, clicCps: 0, cpsFlat: 0, cpsMult: 0, reducCout: 0, reducBooster: 0, vipFreq: 0, vipGain: 0, horsLigne: 0, pieceMult: {}, boost: {} };
    const ap = (b, k) => {
      const v = num(b.valeur) * k;
      switch (b.type) {
        case "clic_flat": S.clicFlat += v; break; case "clic_mult": S.clicMult += v; break; case "clic_cps_pct": S.clicCps += v; break;
        case "cps_flat": S.cpsFlat += v; break; case "cps_mult": S.cpsMult += v; break;
        case "piece_mult": S.pieceMult[b.cible] = (S.pieceMult[b.cible] || 0) + v; break;
        case "reduc_cout": S.reducCout += v; break; case "reduc_booster": S.reducBooster += v; break;
        case "vip_freq": S.vipFreq += v; break; case "vip_gain": S.vipGain += v; break; case "hors_ligne": S.horsLigne += v; break;
      }
    };
    for (const [id, n] of Object.entries(E.cartes || {})) {
      const c = this.par.get(id); if (!c || n < 1 || !this.actif(c)) continue;
      const k = this.facteurDoublons(n);
      for (const b of this.effetCarte(c)) b.type === "perso_boost" ? (S.boost[b.cible] = (S.boost[b.cible] || 0) + num(b.valeur) * k) : ap(b, k);
    }
    for (const p of D.persos) if ((E.persos || {})[p.id]) { const m = 1 + (S.boost[p.id] || 0) / 100; (p.bonus || []).forEach(b => ap(b, m)); }
    S.cpsPiece = {}; let base = 0;
    for (const p of D.pieces) { const n = (E.pieces || {})[p.id] || 0, v = n * num(p.cps) * (1 + (S.pieceMult[p.id] || 0) / 100); S.cpsPiece[p.id] = v; base += v; }
    S.cps = base * (1 + S.cpsMult / 100) + S.cpsFlat;
    S.clic = (num(D.config.clicBase) + S.clicFlat + S.cps * S.clicCps / 100) * (1 + S.clicMult / 100);
    return S;
  }
  croiss(p) { return num(p.croissance) > 1 ? +p.croissance : num(this.D.config.croissanceCout) || 1.15; }
  /* coût d'achat de n pièces supplémentaires */
  coutPieces(p, possedes, n, S) {
    const g = this.croiss(p), red = Math.max(0.1, 1 - Math.min(90, S.reducCout) / 100);
    return num(p.coutBase) * Math.pow(g, possedes) * (Math.pow(g, n) - 1) / (g - 1) * red;
  }
  maxAchat(p, possedes, banque, S) {
    const g = this.croiss(p), red = Math.max(0.1, 1 - Math.min(90, S.reducCout) / 100), u = num(p.coutBase) * Math.pow(g, possedes) * red;
    if (banque < u) return 0;
    return Math.max(0, Math.floor(Math.log(1 + banque * (g - 1) / u) / Math.log(g) + 1e-9));
  }
  prixBooster(E, S) { const C = this.D.config; return num(C.prixBooster) * Math.pow(num(C.croissanceBooster) || 1, E.boosters || 0) * Math.max(0.1, 1 - Math.min(90, S.reducBooster) / 100); }
  tirage() {
    const C = this.D.config, rar = this.D.raretes, ordre = id => Math.max(0, rar.findIndex(r => r.id === id));
    const ok = c => this.actif(c) && (!C.typesBooster || C.typesBooster.includes(c.type_carte));
    const pool = this.cartes.filter(ok); if (!pool.length) return [];
    const parR = {}; pool.forEach(c => { const r = this.rarete(c).id; (parR[r] ||= []).push(c); });
    const pick = (min) => {
      const ids = Object.keys(parR).filter(r => ordre(r) >= min), tot = ids.reduce((a, r) => a + (rar.find(x => x.id === r)?.poids || 1), 0);
      let t = Math.random() * tot; for (const r of ids) { t -= (rar.find(x => x.id === r)?.poids || 1); if (t <= 0) return parR[r][Math.floor(Math.random() * parR[r].length)]; }
      const l = parR[ids[0]] || pool; return l[Math.floor(Math.random() * l.length)];
    };
    const n = Math.max(1, C.tailleBooster | 0), out = [];
    for (let i = 0; i < n; i++) out.push(pick(i === n - 1 && C.garantieRarete && Object.keys(parR).some(r => ordre(r) >= ordre(C.garantieRarete)) ? ordre(C.garantieRarete) : 0));
    return out;
  }
  conditionOk(p, E) { return !p.condition || !p.condition.piece || ((E.pieces || {})[p.condition.piece] || 0) >= num(p.condition.n); }
  texteCondition(p) { const c = p.condition; return c && c.piece ? `${num(c.n)} × ${nomPiece(this.D, c.piece)}` : ""; }
}

root.CK = { BONUS, PERSO_BOOST, defBonus, texteBonus, defaultData, Moteur, fmt, dur, nrmCK, num };
if (typeof module !== "undefined") module.exports = root.CK;
})(typeof globalThis !== "undefined" ? globalThis : window);
