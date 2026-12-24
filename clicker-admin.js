/* Hazbincard – ADMIN du Clicker : modifie clicker.json (pièces, personnages, raretés, VIP, bonus de chaque carte…). */
barreNav("admin.html");
const $ = s => document.querySelector(s);
const { BONUS, PERSO_BOOST, texteBonus, fmt, dur, num } = CK;
let dir, D, cartes = [], onglet = "general", nbCartes = 40;
const statut = (m, ok) => { const s = $("#statut"); s.textContent = m; s.className = "statut" + (ok ? " ok" : ""); };
const lire = async (h, nom) => JSON.parse(await (await (await h.getFileHandle(nom)).getFile()).text());
const getp = (o, p) => p.split(".").reduce((a, k) => a == null ? a : a[k], o);
const setp = (o, p, v) => { const k = p.split("."); const l = k.pop(); const t = k.reduce((a, x) => (a[x] ??= {}), o); if (v === undefined) delete t[l]; else t[l] = v; };
const slug = s => CK.nrmCK(s).replace(/ /g, "_") || "element";
const moteur = () => new CK.Moteur(D, cartes);

/* ===== chargement / enregistrement ===== */
function normaliser(d) {
  const def = CK.defaultData(); d = d && d.pieces ? d : def;
  d.config = Object.assign({}, def.config, d.config); d.raretes ||= def.raretes; d.vip ||= def.vip; d.persos ||= []; d.cartes ||= {}; d.combos ||= def.combos; d.groupes ||= def.groupes; return d;
}
function demarrer(d, c) { D = normaliser(d); cartes = c || []; $("#ed").hidden = false; rendre(); }
$("#open").onclick = async () => {
  try { dir = await showDirectoryPicker({ mode: "readwrite" }); } catch { return; }
  let c = [], d = null; try { c = await lire(dir, "cartes.json"); } catch { return statut("cartes.json introuvable dans ce dossier."); }
  try { d = await lire(dir, "clicker.json"); } catch {}
  c = c.map(x => ({ ...x, couleurs: (x.couleurs || []).map(y => y.toLowerCase()), familles: x.familles || [] }));
  demarrer(d, c); statut(`Dossier « ${dir.name} » connecté : tout est enregistré automatiquement.${d ? "" : " (clicker.json sera créé.)"}`, true); sauve();
};
if (!window.showDirectoryPicker) {
  $("#open").disabled = true;
  Promise.all([fetch("cartes.json").then(r => r.json()), fetch("clicker.json").then(r => r.ok ? r.json() : null).catch(() => null)]).then(([c, d]) => demarrer(d, c.map(x => ({ ...x, familles: x.familles || [], couleurs: x.couleurs || [] }))));
  statut("Mode sans dossier : utilise « Télécharger clicker.json » pour enregistrer.");
}
$("#imp").onchange = e => { const r = new FileReader(); r.onload = () => { try { demarrer(JSON.parse(r.result), cartes); sauve(); } catch { alert("Fichier invalide"); } }; r.readAsText(e.target.files[0]); };
const sortie = () => { const o = JSON.parse(JSON.stringify(D)); Object.keys(o.cartes).forEach(k => { const c = o.cartes[k]; Object.keys(c).forEach(x => { if (c[x] === undefined || c[x] === "" || (Array.isArray(c[x]) && !c[x].length)) delete c[x]; }); if (!Object.keys(c).length) delete o.cartes[k]; }); return o; };
let tmr;
function sauve() {
  clearTimeout(tmr);
  tmr = setTimeout(async () => {
    if (!dir) return;
    try { const w = await (await dir.getFileHandle("clicker.json", { create: true })).createWritable(); await w.write(JSON.stringify(sortie(), null, 2)); await w.close(); statut("Enregistré à " + new Date().toLocaleTimeString("fr-FR"), true); }
    catch (x) { statut("Erreur d'enregistrement : " + x.message); }
  }, 400);
}
$("#dl").onclick = () => telecharger(new Blob([JSON.stringify(sortie(), null, 2)], { type: "application/json" }), "clicker.json");
$("#defaut").onclick = () => { if (confirm("Remettre TOUT aux valeurs par défaut ? (les réglages actuels seront perdus)")) { D = CK.defaultData(); D.cartes = CK.genererEffetsCartes(D, cartes); rendre(); sauve(); } };
$("#ongl").onclick = e => { const b = e.target.closest("[data-t]"); if (!b) return; onglet = b.dataset.t; rendre(); };

/* ===== briques de formulaire ===== */
const champ = (path, label, type = "t", extra = "") => {
  const v = getp(D, path);
  if (type === "b") return `<label class="lab"><span><input type="checkbox" data-p="${path}" data-ty="b" ${(path.endsWith(".actif") ? v !== false : v) ? "checked" : ""}> ${label}</span></label>`;
  const val = Array.isArray(v) ? v.join(", ") : v ?? "";
  return `<label class="lab ${extra}">${label}<input class="champ" ${type === "n" ? 'type="number" step="any"' : ""} ${extra.includes("dl-") ? `list="${extra.match(/dl-\w+/)[0]}"` : ""} data-p="${path}" data-ty="${type}" value="${esc(val)}"></label>`;
};
const optsGroupes = v => `<option value=""></option>` + (D.groupes || []).map(g => `<option value="${esc(g.id)}" ${v === g.id ? "selected" : ""}>${esc(g.emoji || "")} ${esc(g.nom)}</option>`).join("");
const optsPieces = v => `<option value=""></option>` + D.pieces.map(p => `<option value="${esc(p.id)}" ${v === p.id ? "selected" : ""}>${esc(p.nom)}</option>`).join("");
const optsPersos = v => `<option value=""></option>` + D.persos.map(p => `<option value="${esc(p.id)}" ${v === p.id ? "selected" : ""}>${esc(p.nom)}</option>`).join("");
function bonusEditeur(path, avecPerso) {
  const l = getp(D, path) || [];
  const types = Object.entries(BONUS).map(([k, d]) => [k, d.nom]).concat(avecPerso ? [["perso_boost", PERSO_BOOST.nom]] : []);
  return l.map((b, i) => {
    const d = CK.defBonus(b.type), p = `${path}.${i}`;
    return `<div class="bonus-l"><select class="champ" data-p="${p}.type" data-ty="s" data-re>${types.map(([k, n]) => `<option value="${k}" ${b.type === k ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>
      <input class="champ" type="number" step="any" data-p="${p}.valeur" data-ty="n" value="${b.valeur ?? ""}" title="${d && d.pct ? "pourcentage" : "valeur"}">${d && d.pct ? "%" : ""}
      ${d && d.cible ? `<select class="champ" data-p="${p}.cible" data-ty="s">${d.cible === "piece" ? optsPieces(b.cible) : `<option value="porteur" ${!b.cible || b.cible === "porteur" ? "selected" : ""}>Le personnage porteur</option>` + D.persos.map(x => `<option value="${esc(x.id)}" ${b.cible === x.id ? "selected" : ""}>${esc(x.nom)}</option>`).join("")}</select>` : ""}
      <button class="sec" data-delb="${path}|${i}">✕</button><span class="btxt" data-btxt="${p}"></span></div>`;
  }).join("") + `<button class="sec" data-addb="${path}|${avecPerso ? 1 : 0}">+ Ajouter un bonus</button>`;
}
function majTextes() { document.querySelectorAll("[data-btxt]").forEach(el => { const b = getp(D, el.dataset.btxt); el.textContent = b ? "→ " + texteBonus(b, D) : ""; }); }
const barreBloc = (listePath, i, titre) => `<div class="bloc-h"><b>${titre}</b><span class="btns"><button class="sec" data-mv="${listePath}|${i}|-1">↑</button><button class="sec" data-mv="${listePath}|${i}|1">↓</button><button class="sec" data-del="${listePath}|${i}">Supprimer</button></span></div>`;

/* ===== onglets ===== */
function rendre() {
  document.querySelectorAll("#ongl button").forEach(b => { b.classList.toggle("sec", b.dataset.t !== onglet); });
  $("#contenu").innerHTML = ({ general, pieces, persos, combos, raretes, cartes: vueCartes, equilibre })[onglet]() + datalists();
  majTextes();
}
function general() {
  const C = "config.";
  return `<div class="bloc"><h3>Jeu</h3><div class="g3">${champ(C + "nomJeu", "Nom du jeu")}${champ(C + "monnaie", "Monnaie (pluriel)")}${champ(C + "monnaieSingulier", "Monnaie (singulier)")}${champ(C + "emojiClic", "Emoji du gros bouton")}${champ(C + "imageClic", "Image du gros bouton (chemin, optionnel)", "t", "large")}</div></div>
  <div class="bloc"><h3>Économie</h3><div class="g3">${champ(C + "clicBase", "Clients par clic (base)", "n")}${champ(C + "croissanceCout", "Hausse du coût des pièces à chaque achat (ex. 1,15 = +15 %)", "n")}${champ(C + "emplacements", "Emplacements d'équipement par personnage (défaut)", "n")}${champ(C + "affiniteBonus", "Affinité : bonus d'une carte équipée sur son personnage (%)", "n")}${champ(C + "horsLigne", "Gains hors-ligne (% de la production)", "n")}${champ(C + "horsLigneMaxHeures", "Hors-ligne : durée max (heures)", "n")}</div></div>
  <div class="bloc"><h3>Boosters</h3><div class="g3">${champ(C + "tailleBooster", "Cartes par booster", "n")}${champ(C + "prixBooster", "Prix du 1er booster", "n")}${champ(C + "croissanceBooster", "Hausse du prix à chaque booster (ex. 1,25)", "n")}
    <label class="lab">Rareté garantie (1 carte au moins)<select class="champ" data-p="${C}garantieRarete" data-ty="s"><option value="">Aucune</option>${D.raretes.map(r => `<option ${D.config.garantieRarete === r.id ? "selected" : ""}>${esc(r.id)}</option>`).join("")}</select></label>
    ${champ(C + "doublonsBonus", "Bonus par doublon (% de l'effet de la carte)", "n")}${champ(C + "doublonsMax", "Nombre max de doublons comptés", "n")}${champ(C + "ratioNonLie", "Cartes sans personnage : fraction du bonus de rareté (0,1 = 10 %)", "n")}
    <label class="lab large">Types de cartes dans les boosters (séparés par des virgules)<input class="champ" data-p="${C}typesBooster" data-ty="l" value="${esc((D.config.typesBooster || []).join(", "))}"></label></div>
    <p class="note">Types possibles : Personnage, Événement, Lieu, Leader. Les cartes sans personnage lié donnent un petit bonus global de production ; modifiable carte par carte dans l'onglet Cartes.</p></div>
  <div class="bloc"><h3>Groupes (thèmes de progression)</h3><p class="note">Les pièces et les personnages sont rangés par groupe, dans cet ordre, dans le jeu. Ne change pas l'« id » d'un groupe déjà utilisé.</p>
    ${(D.groupes || []).map((g, i) => `<div class="bonus-l"><b>${i + 1}.</b> <input class="champ" style="width:60px" data-p="groupes.${i}.emoji" data-ty="t" value="${esc(g.emoji || "")}"><input class="champ" style="width:260px" data-p="groupes.${i}.nom" data-ty="t" value="${esc(g.nom)}"> <small class="compteur">(id : ${esc(g.id)})</small>
      <button class="sec" data-mv="groupes|${i}|-1">↑</button><button class="sec" data-mv="groupes|${i}|1">↓</button><button class="sec" data-del="groupes|${i}">✕</button></div>`).join("")}<button data-addgroupe class="sec">+ Ajouter un groupe</button></div>
  <div class="bloc"><h3>Clients VIP (apparition)</h3><div class="g3">${champ(C + "vipMin", "Délai mini entre deux VIP (s)", "n")}${champ(C + "vipMax", "Délai maxi (s)", "n")}${champ(C + "vipVisible", "Durée visible à l'écran (s)", "n")}</div><p class="note">Les types de VIP sont dans l'onglet « Raretés &amp; VIP ».</p></div>`;
}
function pieces() {
  const M = moteur();
  return `<p class="note">L'ordre ici = l'ordre dans le jeu. Le « retour sur investissement » = coût de base ÷ production : plus il est petit, plus la pièce est rentable.</p>` + D.pieces.map((p, i) => {
    const b = `pieces.${i}.`;
    return `<div class="bloc">${barreBloc("pieces", i, `${i + 1}. ${esc(p.emoji || "")} ${esc(p.nom)} <small class="compteur">(id : ${esc(p.id)})</small>`)}<div class="g3">
      ${champ(b + "nom", "Nom")}${champ(b + "emoji", "Emoji")}<label class="lab">Groupe<select class="champ" data-p="${b}groupe" data-ty="s">${optsGroupes(p.groupe)}</select></label>${champ(b + "image", "Image (chemin, optionnel)")}${champ(b + "coutBase", "Coût de base", "n")}${champ(b + "cps", "Clients / seconde (par pièce)", "n")}${champ(b + "croissance", "Hausse du coût (vide = général)", "n")}
      ${champ(b + "description", "Description", "t", "large")}</div>
      <p class="note">Rentabilité : ${p.cps > 0 ? dur(num(p.coutBase) / num(p.cps)) : "—"} pour rembourser la 1re pièce · coût de la 10e : ${fmt(num(p.coutBase) * Math.pow(M.croiss(p), 9))}</p></div>`;
  }).join("") + `<button data-addpiece>+ Ajouter une pièce</button>`;
}
function persos() {
  const M = moteur();
  return `<p class="note">Chaque personnage donne ses bonus une fois recruté. Les cartes qui lui sont liées (même nom ou alias) renforcent ces bonus. « Alias » = autres noms de cartes qui comptent pour ce personnage.</p>` + D.persos.map((p, i) => {
    const b = `persos.${i}.`, nb = cartes.filter(c => M.lien(c) === p.id).length;
    return `<div class="bloc">${barreBloc("persos", i, `${i + 1}. ${esc(p.emoji || "")} ${esc(p.nom)} <small class="compteur">(id : ${esc(p.id)} · ${nb} carte(s) liée(s))</small>`)}<div class="g3">
      ${champ(b + "nom", "Nom")}${champ(b + "emoji", "Emoji")}<label class="lab">Groupe<select class="champ" data-p="${b}groupe" data-ty="s">${optsGroupes(p.groupe)}</select></label>${champ(b + "alias", "Alias de cartes (virgules)")}${champ(b + "cout", "Coût de recrutement", "n")}${champ(b + "slots", "Emplacements d'équipement (vide = défaut)", "n")}
      <label class="lab">Condition : pièce<select class="champ" data-p="${b}condition.piece" data-ty="s">${optsPieces(p.condition && p.condition.piece)}</select></label>${champ(b + "condition.n", "…en au moins (quantité)", "n")}
      <label class="lab">Image (carte utilisée)<select class="champ" data-p="${b}imageCarte" data-ty="s"><option value="">Auto</option>${cartes.map(c => `<option value="${c.id}" ${String(p.imageCarte) === String(c.id) ? "selected" : ""}>n°${c.id} ${esc(c.nom)}</option>`).join("")}</select></label>
      ${champ(b + "description", "Description", "t", "large")}</div>
      <h4>Bonus</h4>${bonusEditeur(b + "bonus", false)}</div>`;
  }).join("") + `<button data-addperso>+ Ajouter un personnage</button>`;
}
function raretes() {
  const tot = D.raretes.reduce((a, r) => a + num(r.poids), 0);
  return `<div class="bloc"><h3>Raretés des cartes</h3><p class="note">L'ordre = du moins rare au plus rare (sert pour la rareté garantie). « Poids » = chance relative de tirage. « Bonus » = effet par défaut d'une carte de cette rareté (en % ; boost du personnage lié, ou fraction pour une carte sans personnage).</p>
  <table class="tbl"><tr><th>Rareté</th><th>Poids</th><th>Chance</th><th>Bonus par défaut (%)</th><th></th></tr>${D.raretes.map((r, i) => `<tr><td><input class="champ" style="width:80px" data-p="raretes.${i}.id" data-ty="t" value="${esc(r.id)}"></td>
    <td><input class="champ" type="number" step="any" style="width:90px" data-p="raretes.${i}.poids" data-ty="n" value="${r.poids ?? ""}"></td><td>${(num(r.poids) / tot * 100).toFixed(1)} %</td>
    <td><input class="champ" type="number" step="any" style="width:90px" data-p="raretes.${i}.bonus" data-ty="n" value="${r.bonus ?? ""}"></td>
    <td><button class="sec" data-mv="raretes|${i}|-1">↑</button><button class="sec" data-mv="raretes|${i}|1">↓</button><button class="sec" data-del="raretes|${i}">✕</button></td></tr>`).join("")}</table>
  <button data-addrar>+ Ajouter une rareté</button></div>
  <div class="bloc"><h3>Événements Client VIP</h3><p class="note">Types : <b>gain</b> = pourboire (valeur = secondes de production offertes) · <b>frenzy_cps</b> = production ×valeur pendant la durée · <b>frenzy_clic</b> = clics ×valeur pendant la durée.</p>
  ${D.vip.map((v, i) => `<div class="bloc">${barreBloc("vip", i, esc(v.nom || "VIP"))}<div class="g3">${champ(`vip.${i}.nom`, "Nom")}
    <label class="lab">Type<select class="champ" data-p="vip.${i}.type" data-ty="s">${["gain", "frenzy_cps", "frenzy_clic"].map(t => `<option ${v.type === t ? "selected" : ""}>${t}</option>`).join("")}</select></label>
    ${champ(`vip.${i}.valeur`, "Valeur", "n")}${champ(`vip.${i}.duree`, "Durée (s)", "n")}${champ(`vip.${i}.poids`, "Poids (chance relative)", "n")}${champ(`vip.${i}.texte`, "Message affiché", "t", "large")}</div></div>`).join("")}
  <button data-addvip>+ Ajouter un événement VIP</button></div>`;
}
function vueCartes() {
  const M = moteur(), q = norm($("#rechC") ? $("#rechC").value : ""), rar = $("#rarC") ? $("#rarC").value : "", typ = $("#typC") ? $("#typC").value : "", pers = $("#persC") ? $("#persC").checked : false;
  const l = cartes.filter(c => norm(c.nom + " " + c.id).includes(q) && (!rar || c.rarete === rar) && (!typ || c.type_carte === typ) && (!pers || D.cartes[c.id]));
  const rs = [...new Set(cartes.map(c => c.rarete).filter(Boolean))], ts = [...new Set(cartes.map(c => c.type_carte).filter(Boolean))];
  const filtres = `<div class="filtres"><input type="text" id="rechC" placeholder="Rechercher une carte…" value="${esc($("#rechC") ? $("#rechC").value : "")}">
    <select id="rarC" class="champ"><option value="">Toutes raretés</option>${rs.map(r => `<option ${r === rar ? "selected" : ""}>${esc(r)}</option>`).join("")}</select>
    <select id="typC" class="champ"><option value="">Tous types</option>${ts.map(r => `<option ${r === typ ? "selected" : ""}>${esc(r)}</option>`).join("")}</select>
    <label><input type="checkbox" id="persC" ${pers ? "checked" : ""}> Personnalisées seulement</label><span class="compteur">${l.length} carte(s)</span><button id="razC" class="sec">Annuler toutes mes personnalisations</button><button id="genC">🎲 Donner un effet unique à chaque carte</button></div>
    <p class="note">Par défaut, chaque carte donne un bonus selon sa rareté : elle renforce le personnage dont elle porte le nom, sinon un petit bonus global. Tu peux ici changer le personnage lié ou définir n'importe quels bonus.</p>`;
  return filtres + l.slice(0, nbCartes).map(c => {
    const o = D.cartes[c.id] || {}, lien = M.lien(c), custom = !!(o.bonus && o.bonus.length), b = `cartes.${c.id}.`;
    const autoNom = (D.persos.find(p => p.id === M.calcLienAuto(c)) || {}).nom;
    return `<div class="bloc crt ${lien ? "perso" : ""}"><img loading="lazy" src="${esc(c.image)}" alt=""><div>
      <div class="bloc-h"><b>n°${c.id} ${esc(c.nom)}</b> <span class="compteur">${esc(c.type_carte || "")} · ${esc(c.rarete || "?")}</span>${champ(b + "desactive", "Exclure des boosters", "b")}</div>
      <div class="g3"><label class="lab">Personnage lié (affinité)<select class="champ" data-p="${b}perso" data-ty="s"><option value="">Auto (${esc(autoNom || "aucun")})</option><option value="aucun" ${o.perso === "aucun" ? "selected" : ""}>Aucun</option>${D.persos.map(p => `<option value="${esc(p.id)}" ${o.perso === p.id ? "selected" : ""}>${esc(p.nom)}</option>`).join("")}</select></label>
      ${champ(b + "multi", "Équipable sur N personnages à la fois", "n")}${champ(b + "taille", "Emplacements occupés", "n")}${champ(b + "affinite", "Affinité (% , vide = général)", "n")}
      <div class="lab large">Réservée à (vide = tous les personnages)${chipsPersos(b + "porteurs", o.porteurs || [])}</div>
      <label class="lab">Effet<select class="champ" data-modeeffet="${c.id}"><option value="0">Par défaut (selon la rareté)</option><option value="1" ${custom ? "selected" : ""}>Personnalisé</option></select></label></div>
      ${custom ? bonusEditeur(b + "bonus", true) : `<p class="btxt">→ ${esc(M.effetCarte(c).map(x => texteBonus(x, D)).join(" ; "))}</p>`}</div></div>`;
  }).join("") + (l.length > nbCartes ? `<button id="plusC" class="sec">Afficher plus (${l.length - nbCartes})</button>` : "");
}
/* lien « auto » = sans l'éventuel override, pour l'afficher dans la liste */
CK.Moteur.prototype.calcLienAuto = function (c) { const o = this.D.cartes[c.id]; const sv = o && o.perso; if (o) o.perso = undefined; const r = this.calcLien(c); if (o) o.perso = sv; return r; };

/* ===== équilibrage : simulation d'un joueur qui achète au mieux ===== */
function equilibre() {
  return `<div class="bloc"><h3>Simulation de progression</h3><p class="note">Un joueur virtuel clique N fois par seconde et achète à chaque fois la pièce ou le personnage le plus rentable. Ne tient pas compte des boosters/cartes ni des VIP : sert à vérifier le rythme des pièces et des personnages.</p>
    <div class="g3"><label class="lab">Clics par seconde<input class="champ" type="number" id="simClics" value="3"></label><label class="lab">Durée simulée (minutes)<input class="champ" type="number" id="simMin" value="120"></label></div>
    <button id="lancerSim">Lancer la simulation</button><div id="resSim"></div></div>`;
}
function simuler(clicsS, minutes) {
  const M = new CK.Moteur(D, []), E = { pieces: {}, persos: {}, cartes: {}, clients: 0 }, premiers = [], maxT = minutes * 60;
  let t = 0, n = 0;
  const revenu = S => S.cps + S.clic * clicsS;
  while (t < maxT && n++ < 1500) {
    const S = M.calculer(E), inc = revenu(S), cand = [];
    for (const p of D.pieces) {
      const cout = M.coutPieces(p, E.pieces[p.id] || 0, 1, S), E2 = { ...E, pieces: { ...E.pieces, [p.id]: (E.pieces[p.id] || 0) + 1 } }, gain = revenu(M.calculer(E2)) - inc;
      if (gain > 0) cand.push({ p, cout, gain });
    }
    for (const p of D.persos) if (!E.persos[p.id] && M.conditionOk(p, E)) {
      const gain = revenu(M.calculer({ ...E, persos: { ...E.persos, [p.id]: true } })) - inc;
      cand.push({ perso: p, cout: num(p.cout), gain: Math.max(gain, 1e-9) });
    }
    if (!cand.length || inc <= 0) break;
    cand.forEach(c => c.score = Math.max(0, c.cout - E.clients) / inc + c.cout / c.gain);
    const b = cand.sort((a, c) => a.score - c.score)[0], attente = Math.max(0, (b.cout - E.clients) / inc);
    if (t + attente > maxT) break;
    t += attente; E.clients = E.clients + inc * attente - b.cout;
    if (b.perso) { E.persos[b.perso.id] = true; premiers.push({ t, nom: "👤 " + b.perso.nom }); }
    else { const k = E.pieces[b.p.id] || 0; E.pieces[b.p.id] = k + 1; if (!k) premiers.push({ t, nom: "🏨 " + b.p.nom }); }
  }
  const S = M.calculer(E); return { premiers, S, E, t };
}
document.addEventListener("click", e => {
  if (e.target.id !== "lancerSim") return;
  const r = simuler(num($("#simClics").value), num($("#simMin").value)), c = r.S;
  $("#resSim").innerHTML = `<h4>Résultat</h4><p>Après ${dur(r.t)} : production <b>${fmt(c.cps)}</b> / s, clic <b>${fmt(c.clic)}</b>, ${Object.values(r.E.pieces).reduce((a, b) => a + b, 0)} pièces, ${Object.keys(r.E.persos).length} personnage(s).</p>
    <table class="tbl"><tr><th>Première acquisition</th><th>À partir de</th></tr>${r.premiers.map(p => `<tr><td>${esc(p.nom)}</td><td>${dur(p.t)}</td></tr>`).join("")}</table>
    <p class="note">Ce qui n'apparaît pas n'a pas été atteint dans la durée simulée.</p>`;
});

/* ===== événements ===== */
const c0 = $("#contenu");
c0.addEventListener("input", e => ecrire(e.target, false));
c0.addEventListener("change", e => {
  const el = e.target;
  if (el.dataset.modeeffet) {
    const id = el.dataset.modeeffet, M = moteur(), c = cartes.find(x => x.id == id);
    D.cartes[id] ||= {};
    if (el.value === "1") D.cartes[id].bonus = JSON.parse(JSON.stringify(M.effetCarte(c))); else delete D.cartes[id].bonus;
    sauve(); return rendre();
  }
  if (el.id === "rarC" || el.id === "typC" || el.id === "persC") { nbCartes = 40; return rendre(); }
  if (el.dataset.p) { ecrire(el, true); if ("re" in el.dataset || el.dataset.p.endsWith("nom") || el.dataset.p.includes("alias")) rendre(); }
});
c0.addEventListener("input", e => { if (e.target.id === "rechC") { clearTimeout(c0._t); c0._t = setTimeout(() => { nbCartes = 40; const p = e.target.selectionStart; rendre(); const r = $("#rechC"); r.focus(); r.setSelectionRange(p, p); }, 250); } });
function ecrire(el, fin) {
  const p = el.dataset.p; if (!p) return;
  const t = el.dataset.ty; let v;
  if (t === "n") v = el.value === "" ? undefined : Number(el.value); else if (t === "b") v = el.checked ? true : (p.endsWith(".actif") ? false : undefined);
  else if (t === "l") v = el.value.split(",").map(x => x.trim()).filter(Boolean); else v = el.value === "" ? undefined : el.value;
  if (p.endsWith("condition.piece") && v === undefined) { const pe = getp(D, p.replace(".piece", "")); if (pe) delete pe.piece; }
  const requis = /\.(nom|id)$|^config\.(nomJeu|monnaie|monnaieSingulier)$/.test(p) && v === undefined;
  if (!requis) { if (p.startsWith("cartes.") && p.endsWith(".perso") && v === undefined) setp(D, p, undefined); else setp(D, p, v); }
  majTextes(); sauve();
}
c0.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  const d = b.dataset;
  if (d.mv) { const [l, i, s] = d.mv.split("|"), a = getp(D, l), k = +i + +s; if (a[k]) { [a[i], a[k]] = [a[k], a[i]]; sauve(); rendre(); } }
  else if (d.del) { const [l, i] = d.del.split("|"); if (confirm("Supprimer cet élément ?")) { getp(D, l).splice(+i, 1); sauve(); rendre(); } }
  else if (d.addb) { const [l, pp] = d.addb.split("|"); const a = getp(D, l) || (setp(D, l, []), getp(D, l)); a.push({ type: pp === "1" ? "perso_boost" : "cps_mult", valeur: 5 }); sauve(); rendre(); }
  else if (d.delb) { const [l, i] = d.delb.split("|"); getp(D, l).splice(+i, 1); if (l.startsWith("cartes.") && !getp(D, l).length) setp(D, l, undefined); sauve(); rendre(); }
  else if ("addpiece" in d) { const n = prompt("Nom de la nouvelle pièce ?"); if (n) { let id = slug(n); while (D.pieces.some(p => p.id === id)) id += "_"; const l = D.pieces[D.pieces.length - 1]; D.pieces.push({ id, nom: n, emoji: "🚪", description: "", coutBase: Math.round(num(l && l.coutBase) * 12) || 100, cps: Math.round(num(l && l.cps) * 6) || 1 }); sauve(); rendre(); } }
  else if ("addperso" in d) { const n = prompt("Nom du nouveau personnage ?"); if (n) { let id = slug(n); while (D.persos.some(p => p.id === id)) id += "_"; D.persos.push({ id, nom: n, alias: n, emoji: "👤", description: "", cout: 10000, condition: null, bonus: [{ type: "cps_mult", valeur: 5 }] }); sauve(); rendre(); } }
  else if ("addrar" in d) { D.raretes.push({ id: "?", poids: 1, bonus: 10 }); sauve(); rendre(); }
  else if ("addvip" in d) { D.vip.push({ id: "vip" + Date.now(), nom: "Nouvel événement", type: "gain", valeur: 600, duree: 0, poids: 10, texte: "" }); sauve(); rendre(); }
  else if (b.id === "plusC") { nbCartes += 40; rendre(); }
  else if (b.id === "razC") { if (confirm("Supprimer toutes les personnalisations de cartes ?")) { D.cartes = {}; sauve(); rendre(); } }
});

/* ===== listes d'éléments (chips) ===== */
const chipsPersos = (path, ids) => `<div class="chips">${ids.map((id, i) => `<span class="chip">${esc((D.persos.find(p => p.id === id) || {}).nom || id)}<button data-delid="${path}|${i}">✕</button></span>`).join("")}<select class="champ" data-addid="${path}|perso"><option value="">+ ajouter…</option>${D.persos.map(p => `<option value="${esc(p.id)}">${esc(p.nom)}</option>`).join("")}</select></div>`;
const chipsCartes = (path, ids) => `<div class="chips">${ids.map((id, i) => `<span class="chip">${esc((cartes.find(c => String(c.id) === String(id)) || {}).nom || "n°" + id)} <small>n°${id}</small><button data-delid="${path}|${i}">✕</button></span>`).join("")}<select class="champ" data-addid="${path}|carte"><option value="">+ ajouter une carte…</option>${cartes.map(c => `<option value="${c.id}">n°${c.id} ${esc(c.nom)} (${esc(c.rarete || "")})</option>`).join("")}</select></div>`;
const uniques = f => [...new Set(cartes.flatMap(c => f(c)).filter(Boolean))].sort();
const datalists = () => `<datalist id="dl-famille">${uniques(c => c.familles).map(x => `<option value="${esc(x)}">`).join("")}</datalist><datalist id="dl-rarete">${uniques(c => [c.rarete]).map(x => `<option value="${esc(x)}">`).join("")}</datalist><datalist id="dl-serie">${uniques(c => [c.serie]).map(x => `<option value="${esc(x)}">`).join("")}</datalist><datalist id="dl-type">${uniques(c => [c.type_carte]).map(x => `<option value="${esc(x)}">`).join("")}</datalist><datalist id="dl-nom">${uniques(c => [c.nom]).map(x => `<option value="${esc(x)}">`).join("")}</datalist>`;

/* ===== combos ===== */
function condEditeur(path, portee) {
  const l = getp(D, path) || [], types = CK.CONDITIONS[portee === "perso" ? "perso" : "global"];
  return l.map((c, i) => {
    const p = `${path}.${i}`, def = types[c.type];
    return `<div class="bonus-l"><select class="champ" data-condtype="${p}">${Object.entries(types).map(([k, d]) => `<option value="${k}" ${c.type === k ? "selected" : ""}>${esc(d.nom)}</option>`).join("")}${def ? "" : `<option selected>${esc(c.type)} (invalide ici)</option>`}</select>
      ${(def ? def.champs : []).map(([k, kind, lab]) => {
        if (kind === "ids") return `<div class="lab large">${lab}${chipsCartes(`${p}.${k}`, c[k] || [])}</div>`;
        if (kind === "noms") return champ(`${p}.${k}`, lab, "l", "dl-nom-liste");
        if (kind === "n") return champ(`${p}.${k}`, lab, "n");
        if (kind === "piece") return `<label class="lab">${lab}<select class="champ" data-p="${p}.${k}" data-ty="s">${optsPieces(c[k])}</select></label>`;
        if (kind === "perso") return `<label class="lab">${lab}<select class="champ" data-p="${p}.${k}" data-ty="s">${optsPersos(c[k])}</select></label>`;
        return champ(`${p}.${k}`, lab, "t", "dl-" + kind);
      }).join("")}
      <button class="sec" data-delb="${path}|${i}">✕</button><span class="btxt">→ ${esc(CK.texteCond(c, D, cartes))}</span></div>`;
  }).join("") + `<button class="sec" data-addcond="${path}|${portee}">+ Ajouter une condition</button>`;
}
function combos() {
  return `<p class="note">Un <b>combo</b> donne des bonus quand une condition est remplie. <b>Portée « personnage »</b> : les conditions portent sur les cartes équipées sur <i>un même</i> personnage (ex. 2 cartes précises ensemble) et les bonus profitent à ce personnage. <b>Portée « global »</b> : conditions sur toute la partie (collection, personnages recrutés, pièces…). Toutes les conditions doivent être vraies. Un combo « secret » reste caché dans le jeu tant qu'il n'est pas actif.</p>`
    + D.combos.map((c, i) => {
      const b = `combos.${i}.`;
      return `<div class="bloc">${barreBloc("combos", i, `${i + 1}. ✨ ${esc(c.nom)} <small class="compteur">(${c.portee === "perso" ? "sur un personnage" : "global"})</small>`)}<div class="g3">
        ${champ(b + "nom", "Nom")}<label class="lab">Portée<select class="champ" data-p="${b}portee" data-ty="s" data-re><option value="perso" ${c.portee === "perso" ? "selected" : ""}>Sur un personnage (cartes portées)</option><option value="global" ${c.portee !== "perso" ? "selected" : ""}>Global (collection, partie…)</option></select></label>
        ${champ(b + "actif", "Actif", "b")}${champ(b + "secret", "Secret (caché tant qu'inactif)", "b")}${champ(b + "description", "Description", "t", "large")}</div>
        <h4>Conditions (toutes requises)</h4>${condEditeur(b + "si", c.portee)}<h4>Bonus accordés</h4>${bonusEditeur(b + "bonus", true)}</div>`;
    }).join("") + `<button data-addcombo>+ Ajouter un combo</button>`;
}
c0.addEventListener("change", e => {
  const el = e.target;
  if (el.dataset.condtype) { const k = el.dataset.condtype.split("."), l = getp(D, k.slice(0, -1).join(".")); l[+k.at(-1)] = { type: el.value }; sauve(); rendre(); }
  else if (el.dataset.addid) { const [path, kind] = el.dataset.addid.split("|"); if (!el.value) return; const a = getp(D, path) || (setp(D, path, []), getp(D, path)); if (!a.includes(el.value)) a.push(el.value); sauve(); rendre(); }
});
c0.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
  if (d.delid) { const [p, i] = d.delid.split("|"); const a = getp(D, p); a.splice(+i, 1); if (!a.length && p.endsWith("porteurs")) setp(D, p, undefined); sauve(); rendre(); }
  else if (d.addcond) { const [p, portee] = d.addcond.split("|"); const a = getp(D, p) || (setp(D, p, []), getp(D, p)); a.push({ type: portee === "perso" ? "porte_cartes" : "collection" }); sauve(); rendre(); }
  else if ("addcombo" in d) { const n = prompt("Nom du combo ?"); if (n) { let id = slug(n); while (D.combos.some(x => x.id === id)) id += "_"; D.combos.push({ id, nom: n, description: "", portee: "perso", actif: true, secret: false, si: [], bonus: [{ type: "cps_mult", valeur: 10 }] }); sauve(); rendre(); } }
});

c0.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.id === "genC") {
    if (!confirm("Générer un bonus différent pour CHAQUE carte (selon son personnage, sa rareté, son coût…) ?\nLes effets personnalisés actuels des cartes seront remplacés (liens, équipement multiple, etc. conservés).")) return;
    const g = CK.genererEffetsCartes(D, cartes); Object.entries(g).forEach(([id, o]) => { D.cartes[id] = Object.assign({}, D.cartes[id], { bonus: o.bonus }); });
    sauve(); statut(`Effets uniques générés pour ${Object.keys(g).length} cartes.`, true); rendre();
  } else if ("addgroupe" in b.dataset) {
    const n = prompt("Nom du nouveau groupe ?"); if (n) { let id = slug(n); while (D.groupes.some(x => x.id === id)) id += "_"; D.groupes.push({ id, nom: n, emoji: "⭐" }); sauve(); rendre(); }
  }
});
