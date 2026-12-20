/* Hazbincard – CLICKER (jeu). Les données viennent de clicker.json (éditable dans clicker-admin.html). */
barreNav("clicker.html");
document.querySelector("header.nav .liens").insertAdjacentHTML("beforeend", `<a class="lien actif" href="clicker.html">Clicker</a>`);
const $ = s => document.querySelector(s);
const { fmt, dur, texteBonus, num } = CK;
const CLE = "hazbin-clicker";
let D, M, E, S, cartes, mode = "1", dirty = true, uiDirty = true, collDirty = true, ongletCourant = "pieces", vip = null;

const neuf = () => ({ clients: 0, total: 0, clics: 0, pieces: {}, persos: {}, cartes: {}, boosters: 0, buffs: [], tSave: Date.now(), debut: Date.now(), vipDans: null, nouveaux: 0 });
function charger() {
  try { const s = JSON.parse(localStorage.getItem(CLE)); if (s && typeof s.clients === "number") return Object.assign(neuf(), s); } catch {}
  return neuf();
}
const sauver = () => { E.tSave = Date.now(); try { localStorage.setItem(CLE, JSON.stringify(E)); } catch {} };

Promise.all([chargerCartes(), fetch("clicker.json?t=" + Date.now()).then(r => r.ok ? r.json() : null).catch(() => null)]).then(([c, d]) => {
  cartes = c; const def = CK.defaultData();
  D = d && d.pieces ? d : def;
  D.config = Object.assign({}, def.config, D.config); D.raretes = D.raretes || def.raretes; D.vip = D.vip || def.vip; D.persos = D.persos || []; D.cartes = D.cartes || {};
  M = new CK.Moteur(D, cartes); E = charger(); demarrer();
});

/* ===== valeurs ===== */
const recalc = () => { S = M.calculer(E); dirty = false; };
const buffMult = t => E.buffs.filter(b => b.type === t).reduce((a, b) => a * b.mult, 1);
const cpsEff = () => S.cps * buffMult("cps");
const clicVal = () => (num(D.config.clicBase) + S.clicFlat + cpsEff() * S.clicCps / 100) * (1 + S.clicMult / 100) * buffMult("clic");
function gagner(n) { E.clients += n; E.total += n; }
const nomMonnaie = n => n < 2 ? D.config.monnaieSingulier || "client" : D.config.monnaie || "clients";

function toast(m) { const t = document.createElement("div"); t.className = "toast"; t.textContent = m; $("#toasts").appendChild(t); setTimeout(() => t.remove(), 3000); }
function flotte(x, y, txt) { const s = document.createElement("span"); s.className = "flotte"; s.textContent = txt; s.style.left = x - 10 + "px"; s.style.top = y - 20 + "px"; document.body.appendChild(s); setTimeout(() => s.remove(), 1000); }

/* ===== démarrage ===== */
function demarrer() {
  $("#titreJeu").textContent = D.config.nomJeu; document.title = "Hazbincard – " + D.config.nomJeu; $("#monnaie").textContent = D.config.monnaie;
  const g = $("#gros"); g.innerHTML = D.config.imageClic ? `<img src="${esc(D.config.imageClic)}" alt="">` : esc(D.config.emojiClic || "🏨");
  recalc();
  const hors = Math.min((Date.now() - E.tSave) / 1000, num(D.config.horsLigneMaxHeures) * 3600), pct = Math.min(100, num(D.config.horsLigne) + S.horsLigne);
  if (E.total > 0 && hors > 60 && S.cps > 0) { const gain = S.cps * hors * pct / 100; gagner(gain); toast(`Pendant ton absence (${dur(hors)}), l'hôtel a accueilli ${fmt(gain)} ${nomMonnaie(gain)} !`); }
  E.buffs = E.buffs.filter(b => b.fin > Date.now());
  construirePieces(); initEvents(); boucle();
}

/* ===== boucle ===== */
let dernier = Date.now(), acc = 0, accSave = 0;
function boucle() {
  setInterval(() => {
    const now = Date.now(), dt = Math.min((now - dernier) / 1000, 600); dernier = now;
    if (dirty) recalc();
    E.buffs = E.buffs.filter(b => b.fin > now);
    gagner(cpsEff() * dt);
    tickVip(dt);
    acc += dt; accSave += dt;
    majBandeau();
    if (acc >= 0.25) { acc = 0; majOnglet(); }
    if (accSave >= 10) { accSave = 0; sauver(); }
  }, 100);
  document.addEventListener("visibilitychange", () => { if (document.hidden) sauver(); });
  window.addEventListener("beforeunload", sauver);
}
function majBandeau() {
  $("#banque").textContent = fmt(E.clients); $("#cps").textContent = fmt(cpsEff()); $("#clicVal").textContent = fmt(clicVal());
  document.title = `${fmt(E.clients)} ${nomMonnaie(E.clients)} – ${D.config.nomJeu}`;
  $("#buffs").innerHTML = E.buffs.map(b => `<span class="buff">${esc(b.nom)} · ${Math.ceil((b.fin - Date.now()) / 1000)} s</span>`).join("");
}

/* ===== clic ===== */
function initEvents() {
  $("#gros").addEventListener("click", e => {
    const v = clicVal(); gagner(v); E.clics++;
    flotte(e.clientX || 200, e.clientY || 200, "+" + fmt(v));
    const g = $("#gros"); g.classList.add("clic"); setTimeout(() => g.classList.remove("clic"), 70);
  });
  $("#ongl").addEventListener("click", e => { const b = e.target.closest("[data-t]"); if (b) onglet(b.dataset.t); });
  $("#modes").addEventListener("click", e => { const b = e.target.closest("[data-m]"); if (!b) return; mode = b.dataset.m; document.querySelectorAll("#modes button").forEach(x => x.classList.toggle("sec", x !== b)); majPieces(); });
  $("#listePieces").addEventListener("click", e => { const b = e.target.closest("[data-buy]"); if (b) acheter(b.dataset.buy); });
  $("#listePersos").addEventListener("click", e => { const b = e.target.closest("[data-rec]"); if (b) recruter(b.dataset.rec); });
  $("#btnBooster").onclick = ouvrirBooster;
  $("#rechColl").oninput = $("#fltColl").onchange = () => { collDirty = true; majOnglet(true); };
  $("#grilleColl").addEventListener("click", e => { const c = e.target.closest("[data-c]"); if (c) ficheCarte(M.par.get(c.dataset.c)); });
  $("#overlay").addEventListener("click", e => { if (e.target.id === "overlay" || e.target.closest("[data-fermer]")) $("#overlay").classList.add("hidden"); });
  $("#exp").onclick = () => { sauver(); telecharger(new Blob([JSON.stringify(E)], { type: "application/json" }), "clicker-sauvegarde.json"); };
  $("#imp").onchange = e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { try { const s = JSON.parse(r.result); if (typeof s.clients !== "number") throw 0; E = Object.assign(neuf(), s); sauver(); location.reload(); } catch { alert("Fichier invalide"); } }; r.readAsText(f); };
  $("#reset").onclick = () => { if (confirm("Tout effacer et recommencer à zéro ?")) { localStorage.removeItem(CLE); location.reload(); } };
}
function onglet(t) {
  ongletCourant = t;
  document.querySelectorAll("#ongl button").forEach(b => b.classList.toggle("sec", b.dataset.t !== t));
  document.querySelectorAll(".ck-panel .onglet").forEach(d => d.hidden = d.id !== "t-" + t);
  uiDirty = true; collDirty = true; majOnglet(true);
}

/* ===== PIÈCES ===== */
const rowsP = {};
function construirePieces() {
  $("#listePieces").innerHTML = D.pieces.map(p => `<div class="ligne-ck" data-p="${esc(p.id)}"><div class="ico">${p.image ? `<img src="${esc(p.image)}" alt="">` : esc(p.emoji || "🏠")}</div>
    <div class="info"><b>${esc(p.nom)}</b><small>${esc(p.description || "")}</small><small class="prod"></small></div><div class="nb">0</div><button data-buy="${esc(p.id)}"></button></div>`).join("");
  D.pieces.forEach(p => { const r = $(`[data-p="${CSS.escape(p.id)}"]`); rowsP[p.id] = { r, nb: r.querySelector(".nb"), btn: r.querySelector("button"), prod: r.querySelector(".prod"), nom: r.querySelector("b"), ico: r.querySelector(".ico"), info: r.querySelector("small") }; });
}
const nAchat = (p, poss) => mode === "max" ? Math.max(1, M.maxAchat(p, poss, E.clients, S)) : +mode;
function majPieces() {
  let vuInconnu = false;
  D.pieces.forEach((p, i) => {
    const R = rowsP[p.id], poss = E.pieces[p.id] || 0, prev = i ? E.pieces[D.pieces[i - 1].id] || 0 : 1;
    const visible = poss > 0 || prev > 0 || E.total >= num(p.coutBase) * 0.5;
    if (!visible) { R.r.hidden = vuInconnu; vuInconnu = true; R.r.classList.add("cache"); R.nom.textContent = "???"; R.info.textContent = ""; R.prod.textContent = ""; R.ico.textContent = "❓"; R.btn.hidden = true; R.nb.textContent = ""; return; }
    R.r.hidden = false; R.r.classList.remove("cache"); R.nom.textContent = p.nom; R.info.textContent = p.description || ""; R.btn.hidden = false;
    R.ico.innerHTML = p.image ? `<img src="${esc(p.image)}" alt="">` : esc(p.emoji || "🏠");
    const n = nAchat(p, poss), cout = M.coutPieces(p, poss, n, S), unite = num(p.cps) * (1 + (S.pieceMult[p.id] || 0) / 100) * (1 + S.cpsMult / 100);
    R.nb.textContent = poss; R.btn.disabled = E.clients < cout;
    R.btn.innerHTML = `${n > 1 ? "×" + n + " · " : ""}${fmt(cout)}`;
    const tot = unite * poss * buffMult("cps");
    R.prod.textContent = `${fmt(unite)} / s chacune` + (poss ? ` · total ${fmt(tot)} / s (${cpsEff() ? Math.round(tot / cpsEff() * 100) : 0} %)` : "");
  });
}
function acheter(id) {
  const p = D.pieces.find(x => x.id === id), poss = E.pieces[id] || 0, n = nAchat(p, poss), cout = M.coutPieces(p, poss, n, S);
  if (E.clients < cout) return;
  E.clients -= cout; E.pieces[id] = poss + n; dirty = true; uiDirty = true; majEtages(); majPieces(); majBandeau();
}
function majEtages() {
  $("#etages").innerHTML = [...D.pieces].reverse().filter(p => E.pieces[p.id]).map(p => { const n = E.pieces[p.id]; return `<div class="etage"><span class="fen">${esc(p.emoji || "🏠").repeat(Math.min(n, 12))}${n > 12 ? "…" : ""}</span><span>${esc(p.nom)} <b>×${n}</b></span></div>`; }).join("");
}

/* ===== PERSONNAGES ===== */
function carteAvatar(p) {
  if (p.imageCarte && M.par.get(String(p.imageCarte))) return M.par.get(String(p.imageCarte)).image;
  const l = cartes.filter(c => M.lien(c) === p.id); const c = l.find(x => x.type_carte === "Personnage") || l[0]; return c ? c.image : "";
}
function majPersos(force) {
  const box = $("#listePersos");
  if (force || uiDirty) {
    uiDirty = false;
    box.innerHTML = D.persos.map(p => {
      const poss = !!E.persos[p.id], img = carteAvatar(p), boost = S.boost[p.id] || 0, m = 1 + boost / 100;
      const lignes = (p.bonus || []).map(b => { const bb = Object.assign({}, b, { valeur: num(b.valeur) * (poss ? m : 1) }); return `<div class="bl">${esc(texteBonus(bb, D))}</div>`; }).join("");
      return `<div class="ligne-ck ${poss ? "possede" : "verrou"}" data-pp="${esc(p.id)}"><div class="ico">${img ? `<img src="${esc(img)}" alt="">` : esc(p.emoji || "👤")}</div>
        <div class="info"><b>${esc(p.emoji || "")} ${esc(p.nom)}</b><small>${esc(p.description || "")}</small>${lignes}
        ${boost ? `<div class="bl boost">Cartes : bonus ×${m.toFixed(2).replace(".", ",")} (+${fmt(boost)} %)</div>` : ""}
        ${!poss && p.condition && p.condition.piece ? `<small class="cond">Nécessite : ${esc(M.texteCondition(p))}</small>` : ""}</div>
        ${poss ? `<span class="compteur">✔ Recruté</span>` : `<button data-rec="${esc(p.id)}">Recruter<br>${fmt(num(p.cout))}</button>`}</div>`;
    }).join("") || `<div class="vide">Aucun personnage.</div>`;
  }
  box.querySelectorAll("[data-rec]").forEach(b => { const p = D.persos.find(x => x.id === b.dataset.rec); b.disabled = E.clients < num(p.cout) || !M.conditionOk(p, E); });
}
function recruter(id) {
  const p = D.persos.find(x => x.id === id);
  if (E.persos[id] || E.clients < num(p.cout) || !M.conditionOk(p, E)) return;
  E.clients -= num(p.cout); E.persos[id] = true; dirty = true; uiDirty = true; toast(`${p.nom} rejoint l'hôtel !`);
}

/* ===== BOOSTERS & COLLECTION ===== */
function majBoosters() {
  const prix = M.prixBooster(E, S), C = D.config;
  $("#infoBooster").textContent = `${C.tailleBooster} cartes du site${C.garantieRarete ? ` dont au moins 1 ${C.garantieRarete} ou mieux` : ""}. Chaque carte différente donne un bonus ; les doublons renforcent la carte (+${C.doublonsBonus} % par exemplaire, jusqu'à ${C.doublonsMax}). Ouverts : ${E.boosters}.`;
  const b = $("#btnBooster"); b.textContent = `Ouvrir un booster — ${fmt(prix)} ${nomMonnaie(prix)}`; b.disabled = E.clients < prix;
  const tot = D.raretes.reduce((a, r) => a + num(r.poids), 0);
  $("#chancesBooster").textContent = "Chances par carte : " + D.raretes.map(r => `${r.id} ${(num(r.poids) / tot * 100).toFixed(1).replace(".", ",")} %`).join(" · ");
}
const effetTexte = c => M.effetCarte(c).map(b => texteBonus(b, D)).join(" ; ");
const lienTexte = c => { const p = M.lien(c); const P = p && D.persos.find(x => x.id === p); return P ? `Lié à ${P.nom}${E.persos[p] ? "" : " (non recruté)"}` : "Bonus global"; };
function ouvrirBooster() {
  const prix = M.prixBooster(E, S); if (E.clients < prix) return;
  const tirage = M.tirage(); if (!tirage.length) return toast("Aucune carte disponible dans les boosters.");
  E.clients -= prix; E.boosters++;
  const nouvelles = tirage.map(c => { const n = E.cartes[c.id] || 0; E.cartes[c.id] = n + 1; return n === 0; });
  dirty = true; uiDirty = true; collDirty = true; sauver();
  $("#overlay").innerHTML = `<div class="dlg-box"><h3>Ton booster !</h3><div class="booster-ouv">${tirage.map((c, i) => `<div class="bcard"><div class="dos"></div><div class="face"><img src="${esc(c.image)}" alt=""><b>${esc(c.nom)}</b><span class="rar">${esc(c.rarete || "")}</span>
    ${nouvelles[i] ? `<span class="nouveau">NOUVELLE !</span>` : `<span>Doublon ×${E.cartes[c.id]}</span>`}<span>${esc(effetTexte(c))}</span><span class="compteur">${esc(lienTexte(c))}</span></div></div>`).join("")}</div>
    <div class="deck-actions" style="justify-content:center"><button data-fermer>Super !</button></div></div>`;
  $("#overlay").classList.remove("hidden");
  [...document.querySelectorAll(".bcard")].forEach((el, i) => setTimeout(() => el.classList.add("ret"), 400 + i * 450));
}
function majCollection() {
  if (!collDirty) return; collDirty = false;
  const q = norm($("#rechColl").value), f = $("#fltColl").value;
  const tout = cartes.filter(c => M.actif(c)), poss = tout.filter(c => E.cartes[c.id] > 0).length;
  $("#cptColl").textContent = `${poss} / ${tout.length} cartes obtenues`;
  $("#grilleColl").className = "cartes-grid coll";
  $("#grilleColl").innerHTML = tout.filter(c => norm(c.nom).includes(q) && (!f || (f === "oui") === (E.cartes[c.id] > 0)))
    .map(c => { const n = E.cartes[c.id] || 0; return `<div class="cc ${n ? "" : "non"}" data-c="${c.id}"><img loading="lazy" src="${esc(c.image)}" alt="${esc(c.nom)}">${n > 1 ? `<span class="x">×${n}</span>` : ""}</div>`; }).join("");
}
function ficheCarte(c) {
  const n = E.cartes[c.id] || 0;
  $("#overlay").innerHTML = `<div class="dlg-box"><div class="fiche-c"><img src="${esc(c.image)}" alt="" ${n ? "" : 'style="filter:grayscale(1) brightness(.4)"'}><div><h3>${esc(c.nom)}</h3><span class="rar">${esc(c.rarete || "")}</span> ${badges(c)}
    <p>${n ? `Possédée ×${n}${n > 1 ? ` (renforcée ×${M.facteurDoublons(n).toFixed(2).replace(".", ",")})` : ""}` : "Pas encore obtenue."}</p><p><b>Effet :</b> ${esc(effetTexte(c))}</p><p class="compteur">${esc(lienTexte(c))}</p>
    <button data-fermer class="sec">Fermer</button></div></div></div>`;
  $("#overlay").classList.remove("hidden");
}

/* ===== VIP ===== */
function tickVip(dt) {
  if (E.vipDans === null) E.vipDans = tirerDelai();
  if (vip) { vip.reste -= dt; if (vip.reste <= 0) { vip.el.remove(); vip = null; } return; }
  E.vipDans -= dt; if (E.vipDans <= 0) { E.vipDans = tirerDelai(); if (!document.hidden) apparaitreVip(); }
}
const tirerDelai = () => (num(D.config.vipMin) + Math.random() * Math.max(0, num(D.config.vipMax) - num(D.config.vipMin))) / (1 + S.vipFreq / 100);
function apparaitreVip() {
  const z = $("#zoneHotel"), el = document.createElement("div"); el.className = "vip"; el.textContent = "🎩"; el.title = "Client VIP !";
  el.style.left = 10 + Math.random() * 80 + "%"; el.style.top = 12 + Math.random() * 70 + "%";
  el.onclick = e => { e.stopPropagation(); vip = null; el.remove(); declencherVip(e); };
  z.appendChild(el); vip = { el, reste: num(D.config.vipVisible) || 13 };
}
function declencherVip(e) {
  const l = D.vip || []; if (!l.length) return;
  let t = Math.random() * l.reduce((a, v) => a + num(v.poids), 0), ev = l[0]; for (const v of l) { t -= num(v.poids); if (t <= 0) { ev = v; break; } }
  const k = 1 + S.vipGain / 100;
  if (ev.type === "gain") { const g = (cpsEff() * num(ev.valeur) + 13) * k; gagner(g); flotte(e.clientX, e.clientY, "+" + fmt(g)); }
  else E.buffs.push({ type: ev.type === "frenzy_clic" ? "clic" : "cps", mult: num(ev.valeur) * (ev.type === "frenzy_cps" ? 1 : 1), nom: ev.nom, fin: Date.now() + num(ev.duree) * k * 1000 });
  toast(ev.texte || ev.nom);
}

/* ===== STATS ===== */
function majStats() {
  const l = [["Total accueillis", fmt(E.total)], ["Clics", fmt(E.clics)], ["Production", fmt(cpsEff()) + " / s"], ["Valeur du clic", fmt(clicVal())], ["Pièces possédées", Object.values(E.pieces).reduce((a, b) => a + b, 0)],
    ["Personnages recrutés", `${Object.keys(E.persos).length} / ${D.persos.length}`], ["Boosters ouverts", E.boosters], ["Cartes différentes", `${Object.values(E.cartes).filter(n => n > 0).length} / ${cartes.filter(c => M.actif(c)).length}`],
    ["Temps de jeu", dur((Date.now() - E.debut) / 1000)]];
  $("#stats").innerHTML = l.map(([a, b]) => `<div class="stat-l"><span>${a}</span><span>${b}</span></div>`).join("");
}
function majOnglet(force) {
  const k = JSON.stringify(E.pieces); if (k !== majOnglet.k) { majOnglet.k = k; majEtages(); }
  if (ongletCourant === "pieces") majPieces();
  else if (ongletCourant === "persos") majPersos(force);
  else if (ongletCourant === "boosters") majBoosters();
  else if (ongletCourant === "collection") majCollection();
  else majStats();
}
