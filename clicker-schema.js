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
const f = v => { v = +v; return Math.abs(v) >= 1000 ? fmt(v) : String(+v.toPrecision(3)).replace(".", ","); };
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
  return (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.floor(v).toString()).replace(/\.?0+$/, m => m.includes(".") ? "" : m).replace(".", ",") + " " + SUF[k];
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
const nice = x => { const e = Math.max(0, Math.floor(Math.log10(x)) - 1), p = Math.pow(10, e); return Math.round(x / p) * p; };
function defaultData() {
  const G = [
    { id: "hotel", nom: "Hazbin Hotel", emoji: "🏨" }, { id: "seigneurs", nom: "Seigneurs Suprêmes", emoji: "👑" }, { id: "vees", nom: "Les Vees", emoji: "📺" },
    { id: "paradis", nom: "Le Paradis — l'armée angélique", emoji: "😇" }, { id: "helluva", nom: "Helluva Boss", emoji: "😈" }
  ];
  /* [id, nom, emoji, description, coutBase, cps, groupe] */
  const PI = [
    ["reception", "Réception", "🛎️", "Un démon souriant (ou pas) accueille les âmes perdues.", 15, 0.1, "hotel"],
    ["salon", "Salon", "🛋️", "Des canapés élimés où les pécheurs discutent rédemption.", 100, 1, "hotel"],
    ["chambre", "Chambre d'hôte", "🛏️", "Une chambre pour un pécheur en quête de pardon.", 1100, 8, "hotel"],
    ["bar", "Bar", "🍸", "Le comptoir où on noie ses regrets.", 12000, 47, "hotel"],
    ["cuisine", "Cuisine", "🍳", "Ça sent le soufre et la bonne volonté.", 130000, 260, "hotel"],
    ["bal", "Salle de bal", "💃", "Des soirées qui réchauffent l'Enfer.", 1.4e6, 1400, "hotel"],
    ["therapie", "Salle de thérapie", "🧠", "On y parle de ses problèmes… à l'ancienne.", 2e7, 7800, "hotel"],
    ["cabaret", "Cabaret de Rosie", "🎭", "Spectacles, plumes et paillettes chez la matriarche.", 3.3e8, 44000, "seigneurs"],
    ["radio", "Tour de radio d'Alastor", "📻", "Une voix grésillante qui hypnotise les foules.", 5.1e9, 260000, "seigneurs"],
    ["manoir", "Manoir de Carmilla", "🏰", "Réceptions mondaines et cannibalisme discret.", 7.5e10, 1.6e6, "seigneurs"],
    ["antre", "Domaine de Zestial", "🎷", "Le plus ancien des Seigneurs reçoit en grande pompe.", 1e12, 1e7, "seigneurs"],
    ["studio", "Studio de télévision", "📺", "La publicité de l'hôtel passe en direct sur VoxTek.", 1.4e13, 6.5e7, "vees"],
    ["mode", "Atelier de mode de Velvette", "👗", "Tout l'Enfer s'habille chez elle.", 1.7e14, 4.3e8, "vees"],
    ["tourvees", "Tour des Vees", "🏙️", "Le siège de l'empire médiatique des Vees.", 2.1e15, 2.9e9, "vees"],
    ["voxtek", "Laboratoire VoxTek", "🖥️", "Des écrans partout. Des âmes derrière.", 2.6e16, 2.1e10, "vees"],
    ["jardins", "Jardins du Paradis", "🌿", "Un havre de paix immaculé.", 3.1e17, 1.5e11, "paradis"],
    ["exorcistes", "Quartier des exorcistes", "⚔️", "Les armes sont prêtes pour l'Extermination.", 7.1e18, 1.1e12, "paradis"],
    ["seraphins", "Cité des Séraphins", "🌈", "Les plus hauts anges veillent sur la rédemption.", 1.2e20, 8.3e12, "paradis"],
    ["bureau", "Bureau d'I.M.P.", "📞", "Les Infâmes Meurtriers Professionnels ouvrent boutique.", 1.9e21, 6.4e13, "helluva"],
    ["cirque", "Cirque de Fizzarolli", "🎪", "Un cirque où personne ne rit… sauf lui.", 5.4e22, 5.1e14, "helluva"],
    ["palais", "Palais de Stolas", "🦉", "Le manoir du Prince des Goetia, plein de curiosités.", 1.5e24, 4e15, "helluva"]
  ].map(([id, nom, emoji, description, coutBase, cps, groupe]) => ({ id, nom, emoji, description, coutBase, cps, groupe }));
  /* au-delà des pièces de l'hôtel, la progression est plus resserrée : coût ×10, production ×7,5 d'une pièce à l'autre */
  for (let i = 7; i < PI.length; i++) { PI[i].coutBase = nice(PI[i - 1].coutBase * 10); PI[i].cps = nice(PI[i - 1].cps * 7.5); }
  const cb = id => PI.find(p => p.id === id).coutBase;
  /* [groupe, id, nom, alias, emoji, description, [pièce requise, n] | null, bonus[]] ; le coût se déduit de la pièce requise */
  const B = (type, valeur, cible) => cible ? { type, cible, valeur } : { type, valeur };
  const PE = [
    ["hotel", "charlie", "Charlie", "Charlie,Charlie Morningstar", "🌈", "La princesse de l'Enfer croit en la rédemption.", null, [B("cps_mult", 5), B("cps_par_perso", 0.3)], 1500],
    ["hotel", "vaggie", "Vaggie", "Vaggie,Vaggi", "🛡️", "Garde du corps de l'hôtel : rien ne passe.", ["reception", 10], [B("clic_flat", 2), B("clic_mult", 25)]],
    ["hotel", "niffty", "Niffty", "Niffty,Nifty", "🧹", "Elle nettoie tout. Vraiment tout.", ["chambre", 5], [B("piece_mult", 50, "chambre"), B("piece_mult", 25, "salon"), B("reduc_cout", 1)]],
    ["hotel", "angel", "Angel Dust", "Angel Dust,Angel", "🕷️", "Star du X : les fans accourent.", ["chambre", 10], [B("clic_mult", 50), B("clic_par_piece", 0.5, "chambre"), B("piece_mult", 15, "cabaret")]],
    ["hotel", "husk", "Husk", "Husk", "🃏", "Barman blasé mais indispensable.", ["bar", 1], [B("piece_mult", 100, "bar"), B("reduc_cout", 2)]],
    ["hotel", "sirpentious", "Sir Pentious", "Sir Pentious,Pentious", "🐍", "Inventeur excentrique aux machines douteuses.", ["cuisine", 5], [B("piece_mult", 80, "cuisine"), B("cps_flat", 50)]],
    ["hotel", "cherrybomb", "Cherry Bomb", "Cherry Bomb", "💣", "Explosive, fidèle et très bien armée.", ["bal", 3], [B("clic_cps_pct", 1), B("piece_mult", 40, "bal")]],
    ["hotel", "baxter", "Baxter", "Baxter", "🔬", "Le scientifique de l'hôtel. Ses expériences paient parfois.", ["therapie", 1], [B("chance_rare", 15), B("reduc_booster", 10)]],
    ["hotel", "lucifer", "Lucifer", "Lucifer,Lucifer Morningstar", "🦆", "Le Roi de l'Enfer et son amour des canards.", ["therapie", 5], [B("cps_mult", 10), B("hors_ligne", 25)]],
    ["seigneurs", "alastor", "Alastor", "Alastor", "📻", "Le Démon de la Radio : toujours souriant.", ["cabaret", 1], [B("vip_freq", 50), B("vip_gain", 100), B("cps_mult", 5)]],
    ["seigneurs", "rosie", "Rosie", "Rosie", "🎩", "Matriarche des Seigneurs Suprêmes, adore recevoir.", ["cabaret", 5], [B("piece_mult", 80, "cabaret"), B("piece_mult", 30, "bal")]],
    ["seigneurs", "carmilla", "Carmilla", "Carmilla,Carmilla Carmine", "🍖", "Maîtresse du manoir et des dîners très spéciaux.", ["radio", 1], [B("piece_mult", 80, "manoir"), B("reduc_perso", 5)]],
    ["seigneurs", "zestial", "Zestial", "Zestial", "🎷", "Le plus vieux des Seigneurs Suprêmes, féru de jazz.", ["manoir", 1], [B("piece_mult", 80, "antre"), B("cps_mult", 6)]],
    ["seigneurs", "zeezi", "Zeezi", "Zeezi", "🎲", "Un Seigneur Suprême qui préfère frapper d'abord.", ["radio", 3], [B("clic_mult", 80), B("clic_cps_pct", 1.5)]],
    ["seigneurs", "mimzy", "Mimzy", "Mimzy", "🍽️", "La gérante du Cannibal Town. Enfin, de la cuisine.", ["manoir", 3], [B("piece_mult", 60, "cuisine"), B("cps_par_carte", 0.05)]],
    ["vees", "vox", "Vox", "Vox,Vox Dei,Vox et Shok.Wav,Les Vees", "📺", "Le roi des écrans et de la propagande.", ["studio", 1], [B("piece_mult", 100, "studio"), B("clic_cps_pct", 2)]],
    ["vees", "velvette", "Velvette", "Velvette", "📱", "Reine de la mode et des réseaux.", ["mode", 1], [B("reduc_booster", 20), B("piece_mult", 80, "mode")]],
    ["vees", "valentino", "Valentino", "Valentino", "🕶️", "Le plus influent des Vees. Et le plus toxique.", ["tourvees", 1], [B("piece_mult", 80, "tourvees"), B("reduc_cout", 3)]],
    ["vees", "katie", "Katie Killjoy", "Katie Killjoy,Katie", "🎙️", "Présentatrice vedette du 666 News.", ["studio", 3], [B("vip_gain", 50), B("hors_ligne", 20)]],
    ["vees", "tom", "Tom Trench", "Tom Trench,Tom", "🧥", "Co-présentateur, fidèle jusqu'au bout.", ["studio", 3], [B("vip_freq", 30), B("cps_mult", 3)]],
    ["vees", "maestro", "Maestro", "Maestro", "🎻", "Le garde du corps qui joue la musique des Vees.", ["mode", 3], [B("clic_mult", 100)]],
    ["vees", "hatchet", "Hatchet", "Hatchet", "🪓", "Le bras armé de Valentino.", ["mode", 3], [B("clic_cps_pct", 2)]],
    ["vees", "prick", "Prick", "Prick", "📋", "Le cadre sup' des Vees. Très sup'.", ["tourvees", 3], [B("cps_par_perso", 0.3), B("reduc_perso", 5)]],
    ["paradis", "adam", "Adam", "Adam", "👼", "Le premier homme, exorciste en chef. Très sûr de lui.", ["jardins", 1], [B("clic_mult", 200), B("clic_flat", 50)]],
    ["paradis", "lute", "Lute", "Lute", "⚔️", "Générale des exorcistes. Impitoyable.", ["exorcistes", 1], [B("clic_cps_pct", 3), B("cps_mult", 5)]],
    ["paradis", "abel", "Abel", "Abel", "🕊️", "Le doux frère, voix de la raison.", ["jardins", 3], [B("cps_mult", 8), B("hors_ligne", 15)]],
    ["paradis", "emily", "Emily", "Emily", "🌸", "Séraphine et amie de Charlie, pleine d'espoir.", ["jardins", 5], [B("piece_mult", 80, "jardins"), B("hors_ligne", 30)]],
    ["paradis", "saintpierre", "Saint Pierre", "Saint Pierre", "🔑", "Gardien des portes, et du carnet de comptes.", ["exorcistes", 3], [B("reduc_booster", 25), B("chance_rare", 30)]],
    ["paradis", "oratrice", "L'Oratrice", "Oratrice,L'Oratrice", "📜", "Porte-parole céleste de la volonté divine.", ["seraphins", 1], [B("vip_gain", 100), B("vip_freq", 40)]],
    ["paradis", "lilith", "Lilith", "Lilith,Lilith et Lucifer Morningstar", "🌑", "La première femme, mère des démons.", ["seraphins", 3], [B("cps_mult", 25), B("cps_par_perso", 0.5)]],
    ["paradis", "sera", "Sera", "Sera,Séraphin", "🪽", "Archange aux ailes immaculées.", ["seraphins", 5], [B("cps_mult", 40), B("piece_mult", 100, "seraphins")]],
    ["helluva", "blitzo", "Blitzø", "Blitzø,Blitzo", "🔥", "Patron de l'I.M.P. : chaotique, bruyant, endetté.", ["bureau", 1], [B("clic_mult", 100), B("piece_mult", 100, "bureau")]],
    ["helluva", "moxxie", "Moxxie", "Moxxie", "🗡️", "Tueur à gages impeccable, poli et très stressé.", ["bureau", 3], [B("cps_mult", 8), B("reduc_cout", 2)]],
    ["helluva", "millie", "Millie", "Millie", "🔪", "Redoutable, adorable et amoureuse. Dans cet ordre.", ["bureau", 3], [B("clic_cps_pct", 4), B("cps_mult", 8)]],
    ["helluva", "loona", "Loona", "Loona,Luna", "🐺", "Chienne de l'enfer au caractère de chien.", ["bureau", 5], [B("vip_freq", 40), B("chance_rare", 20)]],
    ["helluva", "stolas", "Stolas", "Stolas", "🦉", "Prince des Goetia, collectionneur de curiosités.", ["palais", 1], [B("piece_mult", 100, "palais"), B("booster_taille", 1)]],
    ["helluva", "fizzarolli", "Fizzarolli", "Fizzarolli,Fizz", "🤡", "Le bouffon qui rit toujours, même quand c'est jaune.", ["cirque", 1], [B("piece_mult", 100, "cirque"), B("vip_gain", 60)]],
    ["helluva", "verosika", "Verosika Mayday", "Verosika Mayday,Verosika", "🎤", "Star de la pop infernale, ennemie jurée de Blitzø.", ["cirque", 3], [B("reduc_perso", 15), B("cps_mult", 10)]],
    ["helluva", "mammon", "Mammon", "Mammon", "💰", "Péché d'avarice, son argent coule à flots.", ["cirque", 5], [B("reduc_cout", 5), B("cps_mult", 12)]],
    ["helluva", "asmodeus", "Asmodéus", "Asmodéus,Asmodeus", "💋", "Péché de luxure, maître du Lust Ring.", ["palais", 3], [B("cps_mult", 15), B("reduc_perso", 10)]],
    ["helluva", "belzebuth", "Belzébuth", "Belzébuth,Belzebuth", "🪰", "Péché de gourmandise, il dévore tout.", ["palais", 3], [B("cps_par_carte", 0.2), B("cps_mult", 10)]],
    ["helluva", "andrealphus", "Andrealphus", "Andrealphus", "🐦", "Prince des Goetia, un hôte plein de surprises.", ["palais", 5], [B("chance_rare", 40), B("cps_mult", 10)]],
    ["helluva", "satan", "Satan", "Satan", "😈", "Péché de colère, le plus ancien des Sept Péchés.", ["palais", 10], [B("cps_x", 1.25)]]
  ].map(([groupe, id, nom, alias, emoji, description, cond, bonus, cout]) => ({
    id, nom, alias, emoji, description, groupe, condition: cond ? { piece: cond[0], n: cond[1] } : null, bonus,
    cout: cout || nice(cb(cond[0]) * Math.pow(1.15, cond[1]) * 12)
  }));
  const CO = (id, nom, description, portee, si, bonus, secret) => ({ id, nom, description, portee, actif: true, secret: !!secret, si, bonus });
  const PC = (cartes, n) => (n ? { type: "porte_cartes", cartes, n } : { type: "porte_cartes", cartes });
  return {
    version: 2,
    config: {
      nomJeu: "Hazbin Hotel Clicker", monnaie: "clients", monnaieSingulier: "client", emojiClic: "🏨", imageClic: "",
      clicBase: 1, croissanceCout: 1.15,
      tailleBooster: 3, prixBooster: 500, croissanceBooster: 1.25, garantieRarete: "R", typesBooster: ["Personnage", "Événement", "Lieu", "Leader"],
      doublonsBonus: 25, doublonsMax: 5, ratioNonLie: 0.1, emplacements: 3, affiniteBonus: 100,
      horsLigne: 50, horsLigneMaxHeures: 8,
      vipMin: 60, vipMax: 180, vipVisible: 13
    },
    groupes: G,
    raretes: [
      { id: "C", poids: 60, bonus: 5 }, { id: "UC", poids: 25, bonus: 8 }, { id: "R", poids: 20, bonus: 10 },
      { id: "SR", poids: 8, bonus: 20 }, { id: "SEC", poids: 1.5, bonus: 50 }, { id: "L", poids: 2, bonus: 30 }, { id: "SP", poids: 0.5, bonus: 60 }
    ],
    vip: [
      { id: "pourboire", nom: "Gros pourboire", type: "gain", valeur: 900, duree: 0, poids: 60, texte: "Un client VIP laisse un énorme pourboire !" },
      { id: "ruee", nom: "Ruée de clients", type: "frenzy_cps", valeur: 7, duree: 77, poids: 30, texte: "Ruée de clients : production ×7" },
      { id: "fans", nom: "Fan-club en délire", type: "frenzy_clic", valeur: 777, duree: 13, poids: 10, texte: "Fan-club en délire : clics ×777" }
    ],
    pieces: PI, persos: PE,
    combos: [
      /* --- sur un même personnage : cartes précises (ids de cartes.json) --- */
      CO("barman_star", "Le barman et la star", "Husk (SR) et Angel Dust (SR) sur le même personnage.", "perso", [PC([25, 15])], [B("piece_mult", 40, "bar"), B("clic_mult", 30)]),
      CO("duo_infernal", "Duo infernal", "Husk et Angel Dust (cartes de ces noms) ensemble.", "perso", [{ type: "porte_noms", noms: ["Husk", "Angel Dust"] }], [B("cps_mult", 10), B("piece_mult", 25, "bar")]),
      CO("duo_double", "Doublé de la bande", "Les deux cartes « Angel Dust & Husk ».", "perso", [PC([96, 130])], [B("cps_mult", 12)]),
      CO("trois_vees", "Le triumvirat des Vees", "Vox, Valentino et Velvette (versions SR) ensemble.", "perso", [PC([8, 6, 7])], [B("cps_mult", 15), B("piece_mult", 50, "studio")]),
      CO("triplette_vees", "La triplette des Vees", "Trois cartes de la famille Les Vees sur le même personnage.", "perso", [{ type: "porte_famille", famille: "Les Vees", n: 3 }], [B("clic_mult", 100)]),
      CO("hommes_de_main", "Les hommes de main", "Hatchet, Maestro et Prick réunis.", "perso", [PC([99, 100, 102])], [B("clic_mult", 120), B("cps_par_perso", 0.2)]),
      CO("amour_redemption", "Amour et rédemption", "Charlie (SR), Vaggie (SR) et « Vaggi et Charlie Morningstar ».", "perso", [PC([53, 35, 79])], [B("perso_boost", 40, "porteur"), B("cps_mult", 5)]),
      CO("show_radio", "Le show de la radio", "Alastor (SR) et Rosie (SR) sur le même personnage.", "perso", [PC([11, 71])], [B("vip_freq", 50), B("vip_gain", 100)]),
      CO("sourire_x3", "Un sourire de trop", "Trois cartes Alastor sur un même personnage.", "perso", [{ type: "porte_noms", noms: ["Alastor"], n: 1 }, { type: "porte_cartes", cartes: [48, 129, 128] }], [B("vip_gain", 200)], true),
      CO("famille_royale", "La famille royale", "Lucifer, Lilith et le canard sacré.", "perso", [PC([61, 60, 139])], [B("cps_x", 1.15)]),
      CO("canard_roi", "Le canard est roi", "Le Canard de Lucifer avec Lucifer lui-même.", "perso", [PC([139, 61])], [B("reduc_cout", 5), B("hors_ligne", 50)]),
      CO("armee_dieu", "L'armée de Dieu", "Adam, Lute et Abel côte à côte.", "perso", [PC([45, 62, 44])], [B("clic_cps_pct", 5), B("clic_mult", 150)]),
      CO("choeur_seraphins", "Le chœur des Séraphins", "Emily et Sera ensemble.", "perso", [PC([54, 73])], [B("cps_mult", 20), B("vip_gain", 50)]),
      CO("sept_peches", "Les Sept Péchés", "Trois cartes de la famille des Sept Péchés Capitaux.", "perso", [{ type: "porte_famille", famille: "Sept Péchés Capitaux", n: 3 }], [B("cps_mult", 25), B("reduc_perso", 10)]),
      CO("imp_complet", "L'I.M.P. au complet", "Moxxie, Millie et Luna ensemble.", "perso", [PC([114, 117, 113])], [B("clic_mult", 200), B("piece_mult", 100, "bureau")]),
      CO("cuisine_fusion", "Cuisine fusion", "Razzle et Dazzle avec un Cannibale.", "perso", [PC([146, 97])], [B("piece_mult", 100, "cuisine")]),
      CO("serpent_repenti", "Le serpent repenti", "Les deux cartes Sir Pentious.", "perso", [PC([31, 74])], [B("reduc_booster", 15), B("chance_rare", 25)]),
      CO("fashion_week", "Fashion Week", "Velvette (SEC) et son Département de la mode.", "perso", [PC([80, 82])], [B("piece_mult", 150, "mode")]),
      CO("plein_equipement", "Équipé de pied en cap", "Tous les emplacements d'un personnage sont remplis.", "perso", [{ type: "slots_pleins" }], [B("perso_boost", 25, "porteur")]),
      CO("fan_husk", "Fan numéro un", "Husk porte 3 cartes à son nom.", "perso", [{ type: "perso_est", perso: "husk" }, { type: "porte_lie", n: 3 }], [B("piece_mult", 100, "bar"), B("reduc_cout", 3)], true),
      /* --- globaux : collection, cartes équipées n'importe où, partie --- */
      CO("voix_peuple", "La voix du peuple", "Vox Dei, Vox Populi et Trust Us équipées (n'importe où).", "global", [{ type: "equipees", cartes: [9, 10, 34] }], [B("cps_x", 1.1)]),
      CO("hotel_ouvert", "L'hôtel est ouvert !", "Hazbin Hotel, Garantie Hazbin et Super Journée en Enfer équipées.", "global", [{ type: "equipees", cartes: [56, 23, 32] }], [B("reduc_cout", 5), B("cps_mult", 8)]),
      CO("architecte", "Architecte infernal", "Les 4 Lieux dans ta collection.", "global", [{ type: "collection", type_carte: "Lieu", n: 4 }], [B("reduc_cout", 3), B("cps_par_carte", 0.05)]),
      CO("arbre_genealogique", "Arbre généalogique", "5 cartes de la Famille Morningstar.", "global", [{ type: "collection", famille: "Famille Morningstar", n: 5 }], [B("cps_mult", 10)]),
      CO("armee_complete", "L'Extermination est prête", "8 cartes d'Exorcistes.", "global", [{ type: "collection", famille: "Exorciste", n: 8 }], [B("clic_mult", 100)]),
      CO("vees_poche", "Les Vees dans ta poche", "12 cartes de la famille Les Vees.", "global", [{ type: "collection", famille: "Les Vees", n: 12 }], [B("reduc_booster", 15)]),
      CO("seigneurs_supremes", "Le Conseil des Seigneurs", "25 cartes de Seigneurs Suprêmes.", "global", [{ type: "collection", famille: "Seigneurs Suprême", n: 25 }], [B("cps_mult", 15)]),
      CO("leaders", "Tous les chefs", "8 Leaders dans ta collection.", "global", [{ type: "collection", type_carte: "Leader", n: 8 }], [B("cps_par_perso", 0.3)]),
      CO("collectionneur", "Collectionneur", "30 cartes différentes possédées.", "global", [{ type: "collection", n: 30 }], [B("reduc_booster", 10), B("cps_par_carte", 0.1)]),
      CO("chasseur_sec", "Chasseur de SEC", "8 cartes SEC.", "global", [{ type: "collection", rarete: "SEC", n: 8 }], [B("cps_x", 1.15)], true),
      CO("legende", "Collection légendaire", "100 cartes différentes.", "global", [{ type: "collection", n: 100 }], [B("cps_x", 1.25)], true),
      CO("equipe_complete", "Équipe au complet", "25 personnages recrutés.", "global", [{ type: "persos_n", n: 25 }], [B("cps_x", 1.2)], true)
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


/* ===== Générateur d'effets uniques : donne à CHAQUE carte son propre bonus, selon son personnage, sa rareté, son coût, son type… (déterministe) ===== */
function genererEffetsCartes(D, cartes) {
  const M = new Moteur(D, cartes), sig = new Set(), out = {}, r2 = x => +x.toPrecision(2);
  const groupeDe = c => {
    const f = (c.familles || []).map(nrmCK), has = x => f.includes(nrmCK(x));
    if (["I.M.P", "Goetia", "Sept Péchés Capitaux", "Démone Succube"].some(has)) return "helluva";
    if (has("Les Vees")) return "vees"; if (["Ange", "Exorciste", "Séraphin"].some(has)) return "paradis"; if (has("Seigneurs Suprême")) return "seigneurs"; return "hotel";
  };
  const chambres = g => { const l = D.pieces.filter(p => p.groupe === g); return l.length ? l : D.pieces; };
  const GEN = ["cps_mult", "clic_mult", "piece_mult:2", "clic_cps_pct", "reduc_cout", "vip_gain", "piece_flat:2", "vip_freq", "hors_ligne", "clic_par_piece:3", "reduc_booster", "chance_rare", "piece_mult:3", "cps_par_carte", "piece_flat:3", "cps_par_perso", "reduc_perso", "piece_mult:1"];
  const rot = (a, k) => a.map((_, i) => a[(i + k) % a.length]);
  const decale = { hotel: 0, seigneurs: 4, vees: 8, paradis: 12, helluva: 16 };
  const flat = { cps_flat: "cps_mult", clic_flat: "clic_mult" };
  const themeP = p => {
    const l = [], add = e => { if (!l.some(x => x.type === e.type && x.cible === e.cible)) l.push(e); };
    (p.bonus || []).forEach(b => { if (b.type === "perso_boost") return; const t = flat[b.type] || b.type; add(b.cible ? { type: t, cible: b.cible } : { type: t }); });
    (p.bonus || []).filter(b => b.type === "piece_mult").forEach(b => { add({ type: "piece_flat", cible: b.cible }); add({ type: "clic_par_piece", cible: b.cible }); });
    add({ type: "perso_boost", cible: "porteur" }); return l;
  };
  const parse = (e, g) => { if (typeof e === "object") return e; const [t, i] = e.split(":"); return i === undefined ? { type: t } : { type: t, cible: chambres(g)[+i % chambres(g).length].id }; };
  const rar = c => M.rarete(c).bonus || 5, ordre = c => D.raretes.findIndex(r => r.id === c.rarete);
  const valeur = (b, c) => {
    const m = Math.max(1, rar(c) / 5) * (1 + (num(c.cout) || 2) / 10), room = b.cible && D.pieces.find(p => p.id === b.cible);
    const v = { perso_boost: 3 * m, piece_mult: 4 * m, cps_mult: 0.5 * m, clic_mult: 5 * m, clic_cps_pct: 0.1 * m, reduc_cout: 0.3 * m, reduc_booster: 0.6 * m, reduc_perso: 0.6 * m, vip_freq: 2.5 * m, vip_gain: 4 * m, hors_ligne: 1.5 * m,
      chance_rare: 2 * m, cps_par_carte: 0.008 * m, cps_par_perso: 0.04 * m, cps_x: 1 + 0.004 * m, booster_taille: 1, piece_flat: 0.1 * m * (room ? num(room.cps) : 1), clic_par_piece: 0.05 * m * (room ? num(room.cps) : 1) }[b.type];
    return b.type === "cps_x" ? +v.toFixed(3) : r2(v);
  };
  const cmp = (a, b) => String(M.lien(a) || "~").localeCompare(String(M.lien(b) || "~")) || ordre(a) - ordre(b) || (num(a.cout) - num(b.cout)) || a.id - b.id;
  const cpt = {};
  for (const c of [...cartes].sort(cmp)) {
    const p = M.lien(c), pers = p && D.persos.find(x => x.id === p), g = pers && pers.groupe || groupeDe(c), t = nrmCK(c.type_carte);
    const cle = pers ? "p" + p : t === "evenement" ? "e" : t === "lieu" ? "l" + g : "g" + g + t;
    const pool = (pers ? themeP(pers) : []).concat(rot(t === "lieu" ? ["piece_mult:2", "clic_par_piece:2", "piece_flat:3", "piece_mult:3", "clic_par_piece:3", "piece_flat:2"] : GEN, t === "evenement" ? 0 : decale[g] || 0).map(e => parse(e, g)));
    const k = cpt[cle] = (cpt[cle] ?? -1) + 1, nb = (ordre(c) >= 3 || t === "leader") ? 2 : 1, bonus = [];
    for (let j = 0; j < nb; j++) {
      let e = Object.assign({}, pool[(k + j * 5) % pool.length]);
      if (e.type === "cps_x" && ordre(c) < 4 && t !== "leader") e = { type: "cps_mult" };
      if (e.type === "booster_taille") e = { type: "cps_mult" };
      if (!pers && j === 1 && (t === "leader" || ordre(c) >= 4)) e = { type: "cps_x" };
      if (bonus.some(x => x.type === e.type && x.cible === e.cible)) e = { type: "cps_mult" };
      if (bonus.some(x => x.type === e.type && x.cible === e.cible)) continue;
      e.valeur = valeur(e, c);
      for (let z = 0; z < 40 && sig.has(e.type + "|" + (e.cible || "") + "|" + e.valeur); z++) e.valeur = e.type === "cps_x" ? +(e.valeur + 0.001).toFixed(3) : r2(e.valeur * 1.07 + 0.01);
      sig.add(e.type + "|" + (e.cible || "") + "|" + e.valeur);
      bonus.push(e);
    }
    out[c.id] = { bonus };
  }
  return out;
}

root.CK = { genererEffetsCartes, BONUS, PERSO_BOOST, CONDITIONS, texteCond, defBonus, texteBonus, defaultData, Moteur, fmt, dur, nrmCK, num };
if (typeof module !== "undefined") module.exports = root.CK;
})(typeof globalThis !== "undefined" ? globalThis : window);
