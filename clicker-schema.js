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
  hors_ligne:   { nom: "Gains hors-ligne (+N points de %)", pct: 1, t: v => `Gains hors-ligne +${f(v)} points de %` },
  piece_flat:   { nom: "Production fixe par exemplaire d'une pièce (+N/s)", cible: "piece", t: (v, c, D) => `${nomPiece(D, c)} : +${f(v)} client(s)/s par exemplaire` },
  clic_par_piece:{ nom: "Clic +N par exemplaire d'une pièce", cible: "piece", t: (v, c, D) => `Clic +${f(v)} par exemplaire de ${nomPiece(D, c)}` },
  cps_par_perso:{ nom: "Production +N % par personnage recruté", pct: 1, t: v => `Production +${f(v)} % par personnage recruté` },
  cps_par_carte:{ nom: "Production +N % par carte différente possédée", pct: 1, t: v => `Production +${f(v)} % par carte différente possédée` },
  cps_x:        { nom: "Production ×N (multiplicatif, ex. 1,1 = +10 %)", t: v => `Production ×${f(v)}` },
  booster_taille:{ nom: "Cartes en plus par booster (+N)", t: v => `+${f(v)} carte(s) par booster` },
  chance_rare:  { nom: "Chance de raretés élevées (+N %)", pct: 1, t: v => `Raretés élevées ${f(v)} % plus fréquentes dans les boosters` },
  reduc_perso:  { nom: "Coût de recrutement (−N %)", pct: 1, t: v => `Recrutement ${f(v)} % moins cher` }
};
const PERSO_BOOST = { nom: "Booste un personnage (+N % de ses bonus)", pct: 1, cible: "perso", t: (v, c, D) => (!c || c === "porteur") ? `Bonus du personnage porteur +${f(v)} %` : `Bonus de ${nomPerso(D, c)} +${f(v)} %` };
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


/* ===== Conditions des combos ===== */
const CONDITIONS = {
  perso: {
    porte_cartes: { nom: "Le personnage porte ces cartes précises", champs: [["cartes", "ids", "Cartes"], ["n", "n", "Au moins N d'entre elles (vide = toutes)"]] },
    porte_noms: { nom: "Il porte des cartes de ces noms", champs: [["noms", "noms", "Noms (séparés par des virgules)"], ["n", "n", "Au moins N noms (vide = tous)"]] },
    porte_famille: { nom: "Il porte N cartes d'une famille", champs: [["famille", "famille", "Famille"], ["n", "n", "N (au moins)"]] },
    porte_rarete: { nom: "Il porte N cartes d'une rareté", champs: [["rarete", "rarete", "Rareté"], ["n", "n", "N (au moins)"]] },
    porte_serie: { nom: "Il porte N cartes d'une série", champs: [["serie", "serie", "Série"], ["n", "n", "N (au moins)"]] },
    porte_type: { nom: "Il porte N cartes d'un type", champs: [["type_carte", "type", "Type"], ["n", "n", "N (au moins)"]] },
    porte_lie: { nom: "Il porte N cartes à son nom (affinité)", champs: [["n", "n", "N (au moins)"]] },
    perso_est: { nom: "Le personnage est…", champs: [["perso", "perso", "Personnage"]] },
    slots_pleins: { nom: "Tous ses emplacements sont remplis", champs: [] }
  },
  global: {
    equipees: { nom: "Ces cartes sont équipées (sur n'importe qui)", champs: [["cartes", "ids", "Cartes"], ["n", "n", "Au moins N d'entre elles (vide = toutes)"]] },
    collection: { nom: "Collection : N cartes différentes possédées", champs: [["n", "n", "N (au moins)"], ["famille", "famille", "Famille (option)"], ["serie", "serie", "Série (option)"], ["rarete", "rarete", "Rareté (option)"], ["type_carte", "type", "Type (option)"]] },
    perso_recrute: { nom: "Ce personnage est recruté", champs: [["perso", "perso", "Personnage"]] },
    persos_n: { nom: "Au moins N personnages recrutés", champs: [["n", "n", "N"]] },
    piece_min: { nom: "Au moins N exemplaires d'une pièce", champs: [["piece", "piece", "Pièce"], ["n", "n", "N"]] }
  }
};
function texteCond(c, D, cartes) {
  const nc = id => { const x = (cartes || []).find(k => String(k.id) === String(id)); return x ? x.nom : "n°" + id; };
  const L = (c.cartes || []).map(nc).join(" + "), n = num(c.n);
  switch (c.type) {
    case "porte_cartes": return `porte ${n ? `au moins ${n} parmi ` : ""}${L || "?"}`;
    case "porte_noms": return `porte ${(c.noms || []).length ? (c.n ? `au moins ${n} parmi ` : "") + c.noms.join(" + ") : "?"}`;
    case "porte_famille": return `porte ${n || 1} carte(s) de la famille « ${c.famille || "?"} »`;
    case "porte_rarete": return `porte ${n || 1} carte(s) de rareté ${c.rarete || "?"}`;
    case "porte_serie": return `porte ${n || 1} carte(s) de la série ${c.serie || "?"}`;
    case "porte_type": return `porte ${n || 1} carte(s) de type ${c.type_carte || "?"}`;
    case "porte_lie": return `porte ${n || 1} carte(s) à son nom`;
    case "perso_est": return `personnage : ${nomPerso(D, c.perso)}`;
    case "slots_pleins": return "tous ses emplacements sont remplis";
    case "equipees": return `${L || "?"} ${n ? `(au moins ${n})` : "toutes"} équipée(s)`;
    case "collection": return `${n || 1} carte(s) différente(s) possédée(s)${[c.famille && `famille « ${c.famille} »`, c.serie && `série ${c.serie}`, c.rarete && `rareté ${c.rarete}`, c.type_carte && c.type_carte].filter(Boolean).map(x => " · " + x).join("")}`;
    case "perso_recrute": return `${nomPerso(D, c.perso)} est recruté`;
    case "persos_n": return `${n || 1} personnage(s) recruté(s)`;
    case "piece_min": return `${n || 1} × ${nomPiece(D, c.piece)}`;
    default: return "condition inconnue";
  }
}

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
      doublonsBonus: 25, doublonsMax: 5, ratioNonLie: 0.1, emplacements: 3, affiniteBonus: 100,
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
    combos: [
      { id: "duo_infernal", nom: "Duo infernal", description: "Husk et Angel Dust ensemble sur un même personnage.", portee: "perso", actif: true, secret: false,
        si: [{ type: "porte_noms", noms: ["Husk", "Angel Dust"] }], bonus: [{ type: "cps_mult", valeur: 10 }, { type: "piece_mult", cible: "bar", valeur: 25 }] },
      { id: "triplette_vees", nom: "La triplette des Vees", description: "Trois cartes de la famille Les Vees sur le même personnage.", portee: "perso", actif: true, secret: false,
        si: [{ type: "porte_famille", famille: "Les Vees", n: 3 }], bonus: [{ type: "clic_mult", valeur: 100 }] },
      { id: "plein_equipement", nom: "Équipé de pied en cap", description: "Tous les emplacements d'un personnage sont remplis.", portee: "perso", actif: true, secret: false,
        si: [{ type: "slots_pleins" }], bonus: [{ type: "perso_boost", cible: "porteur", valeur: 25 }] },
      { id: "fan_husk", nom: "Fan numéro un", description: "Husk porte 3 cartes à son nom.", portee: "perso", actif: true, secret: true,
        si: [{ type: "perso_est", perso: "husk" }, { type: "porte_lie", n: 3 }], bonus: [{ type: "piece_mult", cible: "bar", valeur: 100 }, { type: "reduc_cout", valeur: 3 }] },
      { id: "famille_morningstar", nom: "Arbre généalogique", description: "5 cartes différentes de la Famille Morningstar dans ta collection.", portee: "global", actif: true, secret: false,
        si: [{ type: "collection", famille: "Famille Morningstar", n: 5 }], bonus: [{ type: "cps_mult", valeur: 10 }] },
      { id: "collectionneur", nom: "Collectionneur", description: "30 cartes différentes possédées.", portee: "global", actif: true, secret: false,
        si: [{ type: "collection", n: 30 }], bonus: [{ type: "reduc_booster", valeur: 10 }, { type: "cps_par_carte", valeur: 0.1 }] },
      { id: "hotel_complet", nom: "Équipe au complet", description: "10 personnages recrutés.", portee: "global", actif: true, secret: true,
        si: [{ type: "persos_n", n: 10 }], bonus: [{ type: "cps_x", valeur: 1.1 }] }
    ],
    cartes: {}   /* personnalisations par carte : { "12": { perso, bonus, desactive, multi, taille, affinite, porteurs } } */
  };
}

/* ===== Moteur d'économie (pur) ===== */
class Moteur {
  constructor(D, cartes) {
    this.D = D; this.cartes = cartes || [];
    this.par = new Map(this.cartes.map(c => [String(c.id), c]));
    this.liens = new Map(); this.cartes.forEach(c => this.liens.set(String(c.id), this.calcLien(c)));
  }
  ov(c) { return (this.D.cartes || {})[c.id] || {}; }
  calcLien(c) {
    const o = this.ov(c);
    if (o.perso) return o.perso === "aucun" ? null : o.perso;
    const nom = nrmCK(c.nom), al = p => [p.nom, ...String(p.alias || "").split(",")].map(nrmCK).filter(Boolean);
    for (const p of this.D.persos) if (al(p).includes(nom)) return p.id;
    if (nrmCK(c.type_carte) === "personnage") for (const p of this.D.persos) if (al(p).some(a => (" " + nom + " ").includes(" " + a + " "))) return p.id;
    return null;
  }
  lien(c) { return this.liens.get(String(c.id)) || null; }
  actif(c) { return !this.ov(c).desactive; }
  rarete(c) { return this.D.raretes.find(r => r.id === c.rarete) || this.D.raretes[0] || { id: "?", poids: 1, bonus: 5 }; }
  effetCarte(c) {
    const o = this.ov(c);
    if (o.bonus && o.bonus.length) return o.bonus;
    const v = this.rarete(c).bonus, p = this.lien(c);
    return p ? [{ type: "perso_boost", cible: "porteur", valeur: v }] : [{ type: "cps_mult", valeur: +(v * (this.D.config.ratioNonLie ?? .1)).toFixed(2) }];
  }
  facteurDoublons(n) { const C = this.D.config; return 1 + (C.doublonsBonus / 100) * Math.max(0, Math.min(n - 1, C.doublonsMax)); }
  /* ----- équipement ----- */
  slotsDe(p) { return Math.max(0, Math.floor(p.slots ?? this.D.config.emplacements ?? 3)); }
  tailleCarte(c) { return Math.max(1, Math.floor(this.ov(c).taille || 1)); }
  multiCarte(c) { return Math.max(1, Math.floor(this.ov(c).multi || 1)); }
  affiniteCarte(c) { const a = this.ov(c).affinite; return a === undefined || a === "" || a === null ? num(this.D.config.affiniteBonus) : num(a); }
  /* Équipement réellement valable : { persoId: [cartes] } (ignore ce qui n'est plus possible) */
  equipValide(E) {
    const out = {}, compte = {};
    for (const p of this.D.persos) {
      if (!(E.persos || {})[p.id]) continue;
      let used = 0; out[p.id] = [];
      for (const id of ((E.equip || {})[p.id] || [])) {
        const c = this.par.get(String(id));
        if (!c || !this.actif(c) || !((E.cartes || {})[c.id] > 0) || out[p.id].includes(c)) continue;
        const o = this.ov(c); if (o.porteurs && o.porteurs.length && !o.porteurs.includes(p.id)) continue;
        if (used + this.tailleCarte(c) > this.slotsDe(p) || (compte[c.id] || 0) >= this.multiCarte(c)) continue;
        used += this.tailleCarte(c); compte[c.id] = (compte[c.id] || 0) + 1; out[p.id].push(c);
      }
    }
    return out;
  }
  nettoyerEquip(E) { const v = this.equipValide(E); E.equip = {}; for (const [k, l] of Object.entries(v)) if (l.length) E.equip[k] = l.map(c => String(c.id)); }
  placesUtilisees(E, pid) { return (this.equipValide(E)[pid] || []).reduce((a, c) => a + this.tailleCarte(c), 0); }
  nbEquipee(E, c) { return Object.values(this.equipValide(E)).filter(l => l.includes(c)).length; }
  peutEquiper(E, pid, c) {
    const p = this.D.persos.find(x => x.id === pid); if (!p || !(E.persos || {})[pid]) return "Personnage non recruté";
    if (!((E.cartes || {})[c.id] > 0)) return "Carte non possédée";
    const v = this.equipValide(E), deja = v[pid] || [];
    if (deja.includes(c)) return "Déjà équipée sur ce personnage";
    const o = this.ov(c); if (o.porteurs && o.porteurs.length && !o.porteurs.includes(pid)) return "Réservée à : " + o.porteurs.map(id => (this.D.persos.find(x => x.id === id) || {}).nom || id).join(", ");
    if (this.placesUtilisees(E, pid) + this.tailleCarte(c) > this.slotsDe(p)) return "Pas assez d'emplacements libres";
    if (this.nbEquipee(E, c) >= this.multiCarte(c)) return this.multiCarte(c) > 1 ? `Déjà équipée sur ${this.multiCarte(c)} personnages` : "Déjà équipée sur un autre personnage";
    return null;
  }
  equiper(E, pid, c) { if (this.peutEquiper(E, pid, c)) return false; this.nettoyerEquip(E); (E.equip[pid] ||= []).push(String(c.id)); return true; }
  desequiper(E, pid, c) { this.nettoyerEquip(E); const l = E.equip[pid] || []; E.equip[pid] = l.filter(x => x !== String(c.id)); if (!E.equip[pid].length) delete E.equip[pid]; }
  /* remplit les emplacements libres : cartes à leur nom d'abord, puis les plus fortes */
  autoEquiper(E) {
    this.nettoyerEquip(E); let n = 0;
    const force = c => this.rarete(c).bonus || 0;
    for (const p of this.D.persos) {
      if (!E.persos[p.id]) continue;
      const cands = this.cartes.filter(c => (E.cartes[c.id] || 0) > 0 && this.actif(c)).sort((a, b) => ((this.lien(b) === p.id) - (this.lien(a) === p.id)) || force(b) - force(a));
      for (const c of cands) if (this.lien(c) === p.id || !this.cartes.some(x => this.lien(x) === p.id && (E.cartes[x.id] || 0) > 0 && !this.peutEquiper(E, p.id, x))) { if (this.equiper(E, p.id, c)) n++; }
    }
    return n;
  }
  /* ----- conditions ----- */
  matchCarte(c, f) {
    if (f.famille && !(c.familles || []).some(x => nrmCK(x) === nrmCK(f.famille))) return false;
    if (f.serie && nrmCK(c.serie) !== nrmCK(f.serie)) return false;
    if (f.rarete && String(c.rarete) !== String(f.rarete)) return false;
    if (f.type_carte && nrmCK(c.type_carte) !== nrmCK(f.type_carte)) return false;
    return true;
  }
  condOk(c, x) {
    const E = x.E, P = x.portees || [], n = num(c.n), ids = (c.cartes || []).map(String);
    const cnt = l => l.length;
    switch (c.type) {
      case "porte_cartes": return ids.length > 0 && cnt(ids.filter(id => P.some(k => String(k.id) === id))) >= (n || ids.length);
      case "porte_noms": { const nm = (c.noms || []).map(nrmCK).filter(Boolean); return nm.length > 0 && cnt(nm.filter(a => P.some(k => nrmCK(k.nom) === a))) >= (n || nm.length); }
      case "porte_famille": case "porte_rarete": case "porte_serie": case "porte_type": return cnt(P.filter(k => this.matchCarte(k, c))) >= (n || 1);
      case "porte_lie": return cnt(P.filter(k => this.lien(k) === x.perso.id)) >= (n || 1);
      case "perso_est": return x.perso && x.perso.id === c.perso;
      case "slots_pleins": return x.perso && this.slotsDe(x.perso) > 0 && this.placesUtilisees(E, x.perso.id) >= this.slotsDe(x.perso);
      case "equipees": { const all = new Set(Object.values(x.equip).flat().map(k => String(k.id))); return ids.length > 0 && cnt(ids.filter(id => all.has(id))) >= (n || ids.length); }
      case "collection": return cnt(this.cartes.filter(k => (E.cartes[k.id] || 0) > 0 && this.actif(k) && this.matchCarte(k, c))) >= (n || 1);
      case "perso_recrute": return !!E.persos[c.perso];
      case "persos_n": return Object.keys(E.persos || {}).filter(k => E.persos[k]).length >= (n || 1);
      case "piece_min": return ((E.pieces || {})[c.piece] || 0) >= (n || 1);
      default: return false;
    }
  }
  appliquer(S, b, k) {
    const v = num(b.valeur) * k;
    switch (b.type) {
      case "clic_flat": S.clicFlat += v; break; case "clic_mult": S.clicMult += v; break; case "clic_cps_pct": S.clicCps += v; break;
      case "cps_flat": S.cpsFlat += v; break; case "cps_mult": S.cpsMult += v; break;
      case "piece_mult": S.pieceMult[b.cible] = (S.pieceMult[b.cible] || 0) + v; break;
      case "piece_flat": S.pieceFlat[b.cible] = (S.pieceFlat[b.cible] || 0) + v; break;
      case "clic_par_piece": S.clicPiece[b.cible] = (S.clicPiece[b.cible] || 0) + v; break;
      case "reduc_cout": S.reducCout += v; break; case "reduc_booster": S.reducBooster += v; break; case "reduc_perso": S.reducPerso += v; break;
      case "vip_freq": S.vipFreq += v; break; case "vip_gain": S.vipGain += v; break; case "hors_ligne": S.horsLigne += v; break;
      case "cps_par_perso": S.parPerso += v; break; case "cps_par_carte": S.parCarte += v; break;
      case "cps_x": S.cpsX *= 1 + (num(b.valeur) - 1) * k; break;
      case "booster_taille": S.boosterTaille += v; break; case "chance_rare": S.chance += v; break;
    }
  }
  /* Calcule tous les bonus actifs pour un état E { pieces, persos, cartes, equip } */
  calculer(E) {
    const D = this.D, S = { clicFlat: 0, clicMult: 0, clicCps: 0, cpsFlat: 0, cpsMult: 0, reducCout: 0, reducBooster: 0, reducPerso: 0, vipFreq: 0, vipGain: 0, horsLigne: 0, parPerso: 0, parCarte: 0, cpsX: 1, boosterTaille: 0, chance: 0,
      pieceMult: {}, pieceFlat: {}, clicPiece: {}, boost: {}, combosActifs: [] };
    const equip = this.equipValide(E), recrutes = D.persos.filter(p => (E.persos || {})[p.id]), diff = this.cartes.filter(c => (E.cartes[c.id] || 0) > 0 && this.actif(c)).length, differes = [];
    const ajoute = (b, k, pid) => {
      if (b.type === "perso_boost") { const t = (!b.cible || b.cible === "porteur") ? pid : b.cible; if (t) S.boost[t] = (S.boost[t] || 0) + num(b.valeur) * k; }
      else this.appliquer(S, b, k);
    };
    for (const p of recrutes) for (const c of equip[p.id] || []) {
      const k = this.facteurDoublons(E.cartes[c.id] || 1) * (this.lien(c) === p.id ? 1 + this.affiniteCarte(c) / 100 : 1);
      for (const b of this.effetCarte(c)) ajoute(b, k, p.id);
    }
    for (const co of D.combos || []) {
      if (co.actif === false) continue;
      if (co.portee === "perso") {
        for (const p of recrutes) {
          const x = { E, perso: p, portees: equip[p.id] || [], equip };
          if ((co.si || []).length && co.si.every(c => this.condOk(c, x))) {
            S.combosActifs.push({ combo: co, perso: p.id });
            for (const b of co.bonus || []) b.type === "perso_boost" ? ajoute(b, 1, p.id) : differes.push([b, p.id]);
          }
        }
      } else if ((co.si || []).length && co.si.every(c => this.condOk(c, { E, equip, portees: [] }))) {
        S.combosActifs.push({ combo: co, perso: null });
        for (const b of co.bonus || []) ajoute(b, 1, null);
      }
    }
    for (const p of recrutes) { const m = 1 + (S.boost[p.id] || 0) / 100; (p.bonus || []).forEach(b => this.appliquer(S, b, m)); }
    differes.forEach(([b, pid]) => this.appliquer(S, b, 1 + (S.boost[pid] || 0) / 100));
    S.cpsMult += S.parPerso * recrutes.length + S.parCarte * diff;
    S.cpsPiece = {}; S.unite = {}; let base = 0, clicP = 0;
    for (const p of D.pieces) {
      const n = (E.pieces || {})[p.id] || 0, u = (num(p.cps) + (S.pieceFlat[p.id] || 0)) * (1 + (S.pieceMult[p.id] || 0) / 100);
      S.cpsPiece[p.id] = n * u; S.unite[p.id] = u; base += n * u; clicP += n * (S.clicPiece[p.id] || 0);
    }
    S.cps = (base * (1 + S.cpsMult / 100) + S.cpsFlat) * S.cpsX;
    for (const id of Object.keys(S.unite)) S.unite[id] *= (1 + S.cpsMult / 100) * S.cpsX;
    S.clicFixe = num(D.config.clicBase) + S.clicFlat + clicP;
    S.clic = (S.clicFixe + S.cps * S.clicCps / 100) * (1 + S.clicMult / 100);
    S.equip = equip;
    return S;
  }
  croiss(p) { return num(p.croissance) > 1 ? +p.croissance : num(this.D.config.croissanceCout) || 1.15; }
  coutPieces(p, possedes, n, S) {
    const g = this.croiss(p), red = Math.max(0.1, 1 - Math.min(90, S.reducCout) / 100);
    return num(p.coutBase) * Math.pow(g, possedes) * (Math.pow(g, n) - 1) / (g - 1) * red;
  }
  maxAchat(p, possedes, banque, S) {
    const g = this.croiss(p), red = Math.max(0.1, 1 - Math.min(90, S.reducCout) / 100), u = num(p.coutBase) * Math.pow(g, possedes) * red;
    if (banque < u) return 0;
    return Math.max(0, Math.floor(Math.log(1 + banque * (g - 1) / u) / Math.log(g) + 1e-9));
  }
  coutPerso(p, S) { return num(p.cout) * Math.max(0.1, 1 - Math.min(90, S.reducPerso) / 100); }
  prixBooster(E, S) { const C = this.D.config; return num(C.prixBooster) * Math.pow(num(C.croissanceBooster) || 1, E.boosters || 0) * Math.max(0.1, 1 - Math.min(90, S.reducBooster) / 100); }
  tirage(S) {
    const C = this.D.config, rar = this.D.raretes, ordre = id => Math.max(0, rar.findIndex(r => r.id === id)), chance = 1 + ((S && S.chance) || 0) / 100;
    const ok = c => this.actif(c) && (!C.typesBooster || C.typesBooster.includes(c.type_carte));
    const pool = this.cartes.filter(ok); if (!pool.length) return [];
    const parR = {}; pool.forEach(c => { const r = this.rarete(c).id; (parR[r] ||= []).push(c); });
    const poids = r => (rar.find(x => x.id === r)?.poids || 1) * (ordre(r) > 0 ? chance : 1);
    const pick = (min) => {
      const ids = Object.keys(parR).filter(r => ordre(r) >= min), tot = ids.reduce((a, r) => a + poids(r), 0);
      let t = Math.random() * tot; for (const r of ids) { t -= poids(r); if (t <= 0) return parR[r][Math.floor(Math.random() * parR[r].length)]; }
      const l = parR[ids[0]] || pool; return l[Math.floor(Math.random() * l.length)];
    };
    const n = Math.max(1, (C.tailleBooster | 0) + Math.floor((S && S.boosterTaille) || 0)), out = [];
    for (let i = 0; i < n; i++) out.push(pick(i === n - 1 && C.garantieRarete && Object.keys(parR).some(r => ordre(r) >= ordre(C.garantieRarete)) ? ordre(C.garantieRarete) : 0));
    return out;
  }
  conditionOk(p, E) { return !p.condition || !p.condition.piece || ((E.pieces || {})[p.condition.piece] || 0) >= num(p.condition.n); }
  texteCondition(p) { const c = p.condition; return c && c.piece ? `${num(c.n)} × ${nomPiece(this.D, c.piece)}` : ""; }
}

root.CK = { BONUS, PERSO_BOOST, CONDITIONS, texteCond, defBonus, texteBonus, defaultData, Moteur, fmt, dur, nrmCK, num };
if (typeof module !== "undefined") module.exports = root.CK;
})(typeof globalThis !== "undefined" ? globalThis : window);
