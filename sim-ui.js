/* Hazbincard – INTERFACE du simulateur (plateau, fiches, fenêtres de choix). Le moteur est dans sim-moteur.js. */
barreNav("simulateur.html");
document.querySelector("header.nav .liens").insertAdjacentHTML("beforeend", `<a class="lien actif" href="simulateur.html">Simulateur</a>`);
window.DEFS = DEFS;                                   /* utilisé par le moteur pour décrire les coûts */
const $ = s => document.querySelector(s);
const NOMZ = { leader: "Leader", perso: "Personnage", lieu: "Lieu", main: "Main", defausse: "Défausse", vie: "Vie", deck: "Deck" };
let data, jeu, moi = 0, mode = "ia", rafId = 0, quitterHook = null;
let selUid = null, ciblage = null, muet = localStorage.getItem("hazbin-muet") === "1", zv = new Map(), vieVue = [0, 0];
const COULS_UI = ["rouge", "bleu", "vert", "violet", "noir", "jaune"];

const pret = Promise.all([chargerCartes(), chargerEffets()]).then(([cartes, effets]) => { data = { cartes, effets }; initSetup(); return data; });

/* ===== ÉCRAN DE DÉPART ===== */
const leaders = () => data.cartes.filter(c => norm(c.type_carte || "") === "leader");
function decksSauves() { try { return (JSON.parse(localStorage.getItem("hazbin-decks")) || {}).decks || []; } catch { return []; } }
const totalDeck = d => Object.values(d.cartes || {}).reduce((a, b) => a + b, 0);
function initSetup() {
  const sauves = decksSauves(), L = leaders();
  const opts = (auto) => `${sauves.map(d => `<option value="d:${d.id}">${esc(d.nom)} — ${esc(data.cartes.find(c => c.id == d.leader)?.nom || "sans Leader")} (${totalDeck(d)}/50)</option>`).join("")}
    ${auto ? `<option value="auto:random">🎲 Deck automatique (Leader au hasard)</option>` : ""}<optgroup label="Decks automatiques">${L.map(l => `<option value="auto:${l.id}">🎲 ${esc(l.nom)} (${esc(l.couleurs.join("/"))})</option>`).join("")}</optgroup>`;
  $("#deckMoi").innerHTML = opts(false); $("#deckOnline").innerHTML = opts(false); $("#deckAdv").innerHTML = opts(true);
  const memoO = localStorage.getItem("hazbin-sim-deck-online"); if (memoO && [...$("#deckOnline").options].some(o => o.value === memoO)) $("#deckOnline").value = memoO;
  $("#deckOnline").onchange = () => localStorage.setItem("hazbin-sim-deck-online", $("#deckOnline").value);
  $("#deckAdv").value = "auto:random";
  const memo = localStorage.getItem("hazbin-sim-deck"); if (memo && [...$("#deckMoi").options].some(o => o.value === memo)) $("#deckMoi").value = memo;
  $("#setupInfo").textContent = sauves.length ? "" : "Tu n'as pas encore de deck enregistré : crée-en un dans « Créateur de deck », ou joue avec un deck automatique.";
  $("#go").onclick = demarrer;
}
function resoudre(v) {
  if (v.startsWith("auto:")) { const L = leaders(), id = v.slice(5) === "random" ? L[Math.floor(Math.random() * L.length)].id : +v.slice(5); return SIM.deckAuto(data, id); }
  return decksSauves().find(d => "d:" + d.id === v);
}
function demarrer() {
  const dm = resoudre($("#deckMoi").value), da = resoudre($("#deckAdv").value);
  if (!dm || !data.cartes.find(c => c.id == dm.leader)) return alert("Ton deck n'a pas de Leader.");
  if (!da || !data.cartes.find(c => c.id == da.leader)) return alert("Le deck adverse n'a pas de Leader.");
  for (const d of [dm, da]) { const pb = SIM.validerDeck(data, d); if (pb.length && !confirm(`« ${d.nom} » n'est pas légal :\n- ${pb.join("\n- ")}\nJouer quand même ?`)) return; }
  localStorage.setItem("hazbin-sim-deck", $("#deckMoi").value);
  mode = "ia"; moi = 0;
  const ctrls = [ui(0, "Toi"), SIM.creerIA("IA", 1)];
  const p = $("#premier").value;
  jeu = new SIM.Jeu(data, [dm, da], ctrls, {
    delai: +$("#vitesse").value, premier: p === "hasard" ? "hasard" : +p,
    imageDe: imageDe });
  monterJeu(jeu, 0, mode);
  jeu.lancer().then(finPartie);
}
const imageDe = (def, d) => { const v = d.variantes && d.variantes[def.id]; return v && (d.confiance || lireCollection().has(v)) && (def.variantes || []).some(x => x.image === v) ? v : def.image; };
/* Affiche une partie (moteur local, ou miroir d'une partie en ligne) du point de vue du joueur idx */
function monterJeu(j, idx, m) {
  jeu = j; moi = idx; mode = m;
  j.surMaj = planifier; j.surLog = ajouterLog;
  $("#journal").innerHTML = ""; $("#setup").hidden = true; $("#jeu").hidden = false;
  $("#jeu").classList.toggle("en-ligne", m === "online"); $("#jeu").classList.toggle("spectateur", !!j.spectateur);
  render();
}
function finPartie() {
  render(); const f = jeu.fin; if (!f) return;
  const joueur = mode === "ia" || (mode === "online" && !jeu.spectateur);
  const vers = joueur ? (f.gagnant === moi ? "🏆 Victoire !" : "💀 Défaite…") : `🏆 ${jeu.nomJ(f.gagnant)} gagne !`;
  son("fin");
  dlg(`<div class="rideau"><h2>${vers}</h2><p>${esc(jeu.nomJ(f.perdant))} perd : ${esc(f.raison)}.</p><p class="compteur">Tour ${jeu.tour}</p>
    <div class="dfoot" style="justify-content:center"><button id="a" class="sec">Revoir le plateau</button>${mode !== "online" ? `<button id="r">🔁 Revanche</button>` : ""}<button id="b" class="sec">Retour au menu</button></div></div>`,
    (box, fin) => { box.querySelector("#a").onclick = () => fin(); box.querySelector("#b").onclick = () => { fin(); quitter(); };
      const r = box.querySelector("#r"); if (r) r.onclick = () => { fin(); quitter(); demarrer(); }; });
}

function quitter() {
  if (quitterHook) quitterHook();
  $("#jeu").hidden = true; $("#setup").hidden = false; jeu = null; selUid = null; ciblage = null; zv.clear(); $("#alerteReseau").innerHTML = "";
}

/* ===== FENÊTRES ===== */
function dlg(html, wire) {
  return new Promise(res => {
    const d = $("#dlg"); fermerFiche();
    d.innerHTML = `<div class="dlg-box">${html}</div>`; d.classList.remove("hidden");
    wire(d.firstChild, v => { d.classList.add("hidden"); d.innerHTML = ""; res(v); });
  });
}
const lib = c => `${NOMZ[c.zone] || ""}${c.owner !== moi && ["leader", "perso", "lieu"].includes(c.zone) ? " adverse" : ""}${["leader", "perso"].includes(c.zone) ? " · " + jeu.puissanceDe(c) : ""}`;
const dcard = (c, o = {}) => `<div class="dc ${o.cls || ""}" data-u="${c.uid}"><span class="ord"></span><img src="${esc(c.image)}" alt=""><div class="dn2">${esc(c.nom)}</div><small>${o.label ?? ""}</small></div>`;
/* Choix de cartes : directement sur le plateau si toutes les cartes y sont visibles, sinon fenêtre */
function choisir(o) {
  if (o.cartes.length && !(o.autres || []).length && o.cartes.every(c => jeu.surTerrain(c))) return ciblerPlateau(o);
  return choisirModal(o);
}
function ciblerPlateau({ titre, sous, cartes, min, max, non = "Aucune", annul }) {
  return new Promise(res => {
    selUid = null; fermerFiche();
    ciblage = { ok: new Set(cartes), sel: new Set(), min, max, titre, non, annul, fin: v => { ciblage = null; render(); res(v); } };
    render(); $("#plateau").scrollIntoView({ block: "nearest" });
  });
}
function ciblageClic(c) {
  const g = ciblage; if (!g.ok.has(c)) return;
  if (g.sel.has(c)) g.sel.delete(c);
  else { if (g.max === 1) g.sel.clear(); if (g.sel.size < g.max) g.sel.add(c); }
  if (g.min === 1 && g.max === 1 && g.sel.size === 1) return g.fin([...g.sel]);
  render();
}
function choisirModal({ titre, sous = "", cartes, autres = [], min, max, ok = "Valider" }) {
  return dlg(`<h3>${esc(titre)}</h3>${sous ? `<p class="compteur">${sous}</p>` : ""}${max > 1 && min === max ? `<p class="compteur">Clique les cartes dans l'ordre voulu (les numéros s'affichent).</p>` : ""}
    ${autres.length ? `<div class="compteur">Autres cartes regardées :</div><div class="dgrid">${autres.map(c => dcard(c, { cls: "autre" })).join("")}</div>` : ""}
    <div class="dgrid" id="dsel">${cartes.map(c => dcard(c, { label: lib(c) })).join("")}</div>
    <div class="dfoot"><span class="compteur" id="dcpt"></span><button id="dok"></button></div>`, (box, fin) => {
    const sel = new Set(), b = box.querySelector("#dok");
    const maj = () => {
      box.querySelector("#dcpt").textContent = `${sel.size} / ${min === max ? min : min + "–" + max}`; b.disabled = sel.size < min || sel.size > max; b.textContent = sel.size || min > 0 ? ok : "Aucune";
      box.querySelectorAll(".dc .ord").forEach(x => { x.textContent = ""; }); if (max > 1) [...sel].forEach((c, k) => { const o = box.querySelector(`.dc[data-u="${c.uid}"] .ord`); if (o) o.textContent = k + 1; });
    };
    box.querySelector("#dsel").onclick = e => {
      const d = e.target.closest(".dc"); if (!d) return; const c = jeu.parUid(d.dataset.u);
      if (sel.has(c)) { sel.delete(c); d.classList.remove("sel"); }
      else { if (max === 1) { sel.clear(); box.querySelectorAll(".dc.sel").forEach(x => x.classList.remove("sel")); } if (sel.size < max) { sel.add(c); d.classList.add("sel"); } }
      maj();
    };
    b.onclick = () => fin([...sel]); maj();
  });
}
const oui = (texte, carte, o = ["Oui", "Non"], effet = "") => dlg(`<h3>${esc(texte)}</h3>${carte ? `<div class="dgrid">${dcard(carte)}</div>` : ""}${effet ? `<div class="effet">${esc(effet)}</div>` : ""}<div class="dfoot"><button id="n" class="sec">${o[1]}</button><button id="o">${o[0]}</button></div>`,
  (box, fin) => { box.querySelector("#o").onclick = () => fin(true); box.querySelector("#n").onclick = () => fin(false); });
const agir = fn => jeu.agir(fn);
function ui(i, nom) {
  return {
    nom, humain: true,
    async mulligan({ main }) { return mull(main); },
    async confirmer(req) { return oui(req.texte, req.carte, undefined, req.effet); },
    async montrer(req) { return dlg(`<h3>${esc(req.titre)}</h3><div class="dgrid">${req.cartes.map(c => dcard(c)).join("")}</div><div class="dfoot"><button id="ok">OK</button></div>`, (b, fin) => b.querySelector("#ok").onclick = () => fin()); },
    async choisirOption(req) { return dlg(`<h3>${esc(req.titre)}</h3><div class="dgrid">${req.options.map(o => `<button data-v="${esc(o.v)}" class="${COULS_UI.includes(o.v) ? "couleur " + esc(o.v) : "opt"}">${esc(o.l)}</button>`).join("")}</div>`, (b, fin) => b.onclick = e => { const x = e.target.closest("[data-v]"); if (x) fin(x.dataset.v); }); },
    async choisirCartes(req) { return choisir({ titre: req.titre, cartes: req.cartes, autres: req.autres, min: req.min, max: req.max, annul: req.but === "attaque", non: req.but === "attaque" ? "Annuler" : "Aucune" }); },
    async blocage({ att, cible, bloqueurs }) {
      const r = await choisir({ titre: "Bloquer l'attaque ?", sous: `${esc(att.nom)} (${jeu.puissanceDe(att)}) attaque ${esc(cible.nom)} (${jeu.puissanceDe(cible)}). Choisis un Bloqueur, ou aucun.`, cartes: bloqueurs, min: 0, max: 1, ok: "Bloquer", non: "Ne pas bloquer" });
      return r[0] || null;
    },
    async contre({ att, cible, options, contre, pa, pd }) {
      return dlg(`<h3>Étape de Contre</h3><p>${esc(att.nom)} attaque <b>${esc(cible.nom)}</b> : <b>${pa}</b> contre <b>${pd}</b>${contre ? ` (dont Contre +${contre})` : ""} — ${pa >= pd ? "<span style='color:#ff7a8a'>l'attaque réussirait</span>" : "<span style='color:#4cd37b'>l'attaque échouerait</span>"}.</p>
        <div class="dgrid" id="opts">${options.map((o, k) => dcard(o.carte, { cls: o.raison ? "off" : "", label: o.raison ? esc(o.raison) : o.type === "perso" ? `Contre +${o.valeur}` : `Événement Contre (coût ${o.cout})` }).replace('class="dc', `data-k="${k}" class="dc`)).join("")}</div>
        <div class="dfoot"><button id="non" class="sec">Ne pas (plus) contrer</button></div>`, (b, fin) => {
        b.querySelector("#opts").onclick = e => { const d = e.target.closest("[data-k]"); if (d && !options[+d.dataset.k].raison) fin(options[+d.dataset.k]); };
        b.querySelector("#non").onclick = () => fin(null);
      });
    },
    async jouerMain(j) { moi = i; return new Promise(r => { j.sortieMain = r; render(); }); }
  };
}
async function mull(main) {
  return dlg(`<h3>Ta main de départ</h3><div class="dgrid">${main.map(c => dcard(c)).join("")}</div><div class="dfoot"><button id="m" class="sec">Mulligan (repiocher 5)</button><button id="g">Garder</button></div>`,
    (b, fin) => { b.querySelector("#g").onclick = () => fin(false); b.querySelector("#m").onclick = () => fin(true); });
}

/* ===== FICHE D'UNE CARTE ===== */
function fermerFiche() { $("#fiche").classList.add("hidden"); $("#fiche").innerHTML = ""; }
function texteEffets(c) {
  const efs = jeu.effs(c), note = jeu.noteManuelle(c), mots = c.eff.mots_cles || [];
  return (mots.length ? `<div class="effet">${mots.map(m => `[${esc(m)}]`).join(" ")}</div>` : "") + efs.map(e => `<div class="effet">${esc(texteEffet(e) || "(effet vide)")}</div>`).join("") +
    (note ? `<div class="effet" style="border-left:3px solid #e0a030">⚠ À appliquer à la main : ${esc(note)}</div>` : "") || `<div class="compteur">Aucun effet enregistré.</div>`;
}
function ouvrirFiche(c) {
  const d = $("#fiche"), peut = !jeu.occupe && !jeu.fin && !jeu.spectateur, actions = c.owner === moi && peut ? jeu.actionsDe(c) : [];
  const surT = jeu.surTerrain(c), live = ["leader", "perso"].includes(c.zone) ? `Puissance actuelle ${jeu.puissanceDe(c)} · DON!! attachés ${c.dons} · ${c.etat === "repos" ? "en repos" : "actif"}` : "";
  const om = (op, l) => `<button class="sec" data-m="${op}">${l}</button>`;
  d.innerHTML = `<div class="dlg-box fiche"><button class="close-x" id="fx">✕</button><div class="fimg"><img src="${esc(c.image)}" alt=""></div>
    <div class="finfo"><h2>${esc(c.nom)}</h2>${badges(c.def)}<div class="serie-tag">${esc(c.def.serie)} · n°${c.id} · ${NOMZ[c.zone] || ""} ${c.owner !== moi ? "adverse" : ""}</div>
      ${detailHTML(c.def)}<div class="compteur">Coût actuel : ${jeu.coutDe(c)} ${live ? "· " + live : ""}</div>${texteEffets(c)}
      ${actions.length ? `<div class="factions">${actions.map(a => `<button data-a="${a.id}" ${a.raison ? "disabled" : ""} title="${esc(a.raison || "")}">${a.label}</button>`).join("")}${actions.filter(a => a.raison && !["attaquer", "don"].includes(a.id)).map(a => `<small>${esc(a.label)} : ${esc(a.raison)}</small>`).join("")}</div>` : ""}
      ${peut && !["deck", "vie"].includes(c.zone) ? `<details class="det-ed"><summary>🛠 Outils manuels</summary><div class="factions">${surT ? om("repos", "Mettre en repos") + om("actif", "Redresser") + om("puiss+", "+1000 (ce tour)") + om("puiss-", "−1000 (ce tour)") + (c.zone === "perso" ? om("ko", "K.O.") : "") : ""}${om("main", "→ Main")}${om("dessous", "→ Sous le deck")}${om("defausse", "→ Défausse")}</div></details>` : ""}
    </div></div>`;
  d.classList.remove("hidden");
  d.querySelector("#fx").onclick = fermerFiche;
  d.querySelectorAll("[data-a]").forEach(b => b.onclick = async () => { const id = b.dataset.a; if (id !== "don") fermerFiche(); await agir(() => jeu.faire(c, id)); if (id === "don") ouvrirFiche(c); });
  d.querySelectorAll("[data-m]").forEach(b => b.onclick = async () => { fermerFiche(); await agir(() => jeu.manuel(c, b.dataset.m)); });
}
$("#fiche").addEventListener("click", e => { if (e.target.id === "fiche") fermerFiche(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") fermerFiche(); });

/* ===== SONS & NOTIFICATIONS ===== */
let ac;
function son(t) {
  if (muet) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const [f, d, k] = { tour: [660, .14, "sine"], pose: [440, .07, "triangle"], hit: [150, .2, "sawtooth"], ko: [100, .28, "square"], fin: [880, .4, "sine"] }[t] || [440, .05, "sine"];
    const o = ac.createOscillator(), g = ac.createGain(); o.type = k; o.frequency.value = f; g.gain.value = .05; o.connect(g); g.connect(ac.destination);
    o.start(); g.gain.exponentialRampToValueAtTime(.0001, ac.currentTime + d); o.stop(ac.currentTime + d);
  } catch {}
}
function toast(msg, cls = "") {
  let t = $("#toasts"); if (!t) { t = document.createElement("div"); t.id = "toasts"; document.body.appendChild(t); }
  if (cls === "tour") t.querySelectorAll(".toast.tour").forEach(x => x.remove());
  while (t.children.length >= 3) t.firstChild.remove();
  const d = document.createElement("div"); d.className = "toast " + cls; d.textContent = msg; t.appendChild(d);
  setTimeout(() => d.classList.add("out"), 1800); setTimeout(() => d.remove(), 2400);
}

/* ===== PLATEAU ===== */
function planifier() { if (!rafId) rafId = requestAnimationFrame(() => { rafId = 0; render(); }); }
function carteHTML(c, o = {}) {
  const j = jeu, board = ["leader", "perso"].includes(c.zone);
  let b = "";
  if (board) {
    const p = j.puissanceDe(c), base = c.def.puissance || 0, kw = [j.aMot(c, "Bloqueur") && "🧱", (j.aMot(c, "Initiative") || j.aMot(c, "Initiative : Personnage")) && "⚡", j.aMot(c, "Double attaque") && "⚔⚔", j.aMot(c, "Bannissement") && "☠"].filter(Boolean).join("");
    b = `<span class="pw ${p > base + c.dons * 1000 * (c.owner === j.actif) ? "up" : p < base ? "down" : ""}">${p}</span>${c.dons ? `<span class="dn">+${c.dons}</span>` : ""}${kw ? `<span class="kw">${kw}</span>` : ""}`;
  } else if (c.zone === "main" && c.owner === moi) b = `<span class="cb">${j.coutDe(c)}</span>`;
  const nouv = zv.get(c.uid) !== c.zone; zv.set(c.uid, c.zone);
  const cls = [c.etat === "repos" ? "repos" : "", o.cls || "", c.uid === selUid ? "sel" : "", nouv ? "nouv" : "", ciblage && ciblage.ok.has(c) ? (ciblage.sel.has(c) ? "cible-sel" : "cible-ok") : ""].join(" ");
  return `<div class="${o.main ? "" : "slot"}"><div class="sc ${cls}" data-u="${c.uid}" title="${esc(c.nom)}"><img src="${esc(c.image)}" alt="" onerror="this.parentNode.classList.add('noimg');this.remove()"><span class="nm">${esc(c.nom)}</span>${b}</div></div>`;
}
const pile = (l, n, cls = "") => `<div class="slot"><div class="sc dos ${cls}"><span class="cnt">${n}</span><span class="lbl">${l}</span></div></div>`;
function pileDef(p) {
  const t = p.defausse[0];
  return `<div class="slot"><div class="sc ${t ? "" : "dos"}" data-def="${p.idx}" title="Voir la défausse">${t ? `<img src="${esc(t.image)}" alt="">` : ""}<span class="cnt">${p.defausse.length}</span><span class="lbl">Défausse</span></div></div>`;
}
function coteHTML(i) {
  const p = jeu.J[i], haut = i !== moi, moiTour = jeu.actif === moi && !jeu.occupe && jeu.phase === "main" && !jeu.spectateur && !ciblage;
  const sl = c => c ? carteHTML(c) : `<div class="slot vide-slot"></div>`;
  const persos = `<div class="rang">${[0, 1, 2, 3, 4].map(k => p.persos[k] ? carteHTML(p.persos[k], { cls: !haut && moiTour && !jeu.peutAttaquer(p.persos[k]) ? "pret" : "" }) : sl()).join("")}</div>`;
  const zones = `<div class="rang">${pile("Vie", p.vie.length, vieVue[i] > p.vie.length ? "hit" : "")}${carteHTML(p.leader, { cls: !haut && moiTour && !jeu.peutAttaquer(p.leader) ? "pret" : "" })}${sl(p.lieu)}${pile("Deck", p.deck.length)}${pileDef(p)}</div>`;
  const don = `<div class="don-row"><b>DON!!</b> actifs ${p.donActif} · repos ${p.donRepos} · deck ${p.donDeck} ${"<i class='don'></i>".repeat(p.donActif)}${"<i class='don r'></i>".repeat(p.donRepos)}</div>`;
  const montre = i === moi && !jeu.spectateur;
  const main = `<div class="rang main ${p.main.length > 7 ? "serre" : ""}">${montre ? p.main.map(c => carteHTML(c, { main: true, cls: moiTour && !jeu.peutJouerMain(c) ? "jouable" : "" })).join("") : p.main.map(() => `<div class="sc dos mini"></div>`).join("")}</div>`;
  const nom = `<div class="nomj"><b>${esc(p.nom)}</b> — ${esc(p.leader.nom)} · ❤ ${p.vie.length} · 🃏 ${p.main.length}</div>`;
  return `<div class="cote ${jeu.actif === i ? "tour" : ""}">${nom}${haut ? main + don + zones + persos : persos + zones + don + main}</div>`;
}
const PHASES = [["recharge", "Recharge"], ["pioche", "Pioche"], ["don", "DON!!"], ["main", "Principale"], ["fin", "Fin"]];
const peutFin = () => jeu && !jeu.occupe && jeu.actif === moi && jeu.phase === "main" && jeu.sortieMain && !jeu.fin && !jeu.spectateur && !ciblage;
function infosCarte(c) {
  if (["leader", "perso"].includes(c.zone)) return `Puissance ${jeu.puissanceDe(c)} · DON!! ${c.dons} · ${c.etat === "repos" ? "en repos" : "actif"}`;
  return `Coût ${jeu.coutDe(c)}`;
}
function barreHTML() {
  const c = selUid && jeu.parUid(selUid); if (!c || ciblage) return "";
  const peut = c.owner === moi && !jeu.spectateur && jeu.actif === moi && !jeu.occupe && jeu.phase === "main" && !jeu.fin, acts = peut ? jeu.actionsDe(c) : [];
  const raisons = [...new Set(acts.filter(a => a.raison && a.id !== "don").map(a => a.raison))].slice(0, 2).map(r => `<div class="ba-rais">⚠ ${esc(r)}</div>`).join("");
  return `<div class="barre-action"><img src="${esc(c.image)}" alt=""><div class="ba-txt"><b>${esc(c.nom)}</b><div class="compteur">${esc(infosCarte(c))}</div>${raisons}</div>
    <div class="ba-btns">${acts.map(a => `<button data-a="${a.id}" ${a.raison ? "disabled" : ""} title="${esc(a.raison || "")}">${a.label}</button>`).join("")}<button class="sec" data-ba="fiche">🔍 Détails</button><button class="sec" data-ba="x">✕</button></div></div>`;
}
function render() {
  if (!jeu) return;
  const B = jeu.bataille;
  const bandeau = ciblage ? `<div class="bandeau-cible"><b>🎯 ${esc(ciblage.titre)}</b> <span class="compteur">${ciblage.sel.size}/${ciblage.min === ciblage.max ? ciblage.min : ciblage.min + "–" + ciblage.max}</span>
    ${ciblage.max > 1 || ciblage.min === 0 ? `<button id="cibOk" ${ciblage.sel.size < ciblage.min ? "disabled" : ""}>Valider</button>` : ""}${ciblage.min === 0 || ciblage.annul ? `<button id="cibNon" class="sec">${esc(ciblage.non)}</button>` : ""}</div>` : "";
  $("#plateau").innerHTML = coteHTML(1 - moi) + `<div class="centre"><div class="tour-info">Tour <b>${jeu.tour}</b> · <span class="${jeu.actif === moi ? "moi" : ""}"><b>${esc(jeu.nomJ(jeu.actif))}</b></span>
    <div class="phases">${PHASES.map(([k, l]) => `<span class="${jeu.phase === k ? "on" : ""}">${l}</span>`).join("")}</div></div>
    <div class="bat">${B ? `⚔ ${esc(B.att.nom)} (${jeu.puissanceDe(B.att)}) → ${esc(B.cible.nom)} (${jeu.puissanceDe(B.cible) + B.contre})` : (jeu.occupe && !jeu.fin && jeu.actif !== moi ? "⏳ L'adversaire joue…" : "")}</div>
    <div class="boutons"><button id="son" class="sec" title="Sons">${muet ? "🔇" : "🔊"}</button><button id="fin" ${peutFin() ? "" : "disabled"} title="Espace ou Entrée">Fin du tour ⏎</button><button id="aband" class="sec" ${(jeu.occupe && mode !== "online") || jeu.fin || jeu.spectateur ? "disabled" : ""}>Abandonner</button></div></div>${bandeau}` +
    coteHTML(moi);
  $("#barreSlot").innerHTML = barreHTML();
  vieVue = jeu.J.map(p => p.vie.length);
}
function selectionner(c) {
  selUid = selUid === c.uid ? null : c.uid;
  document.querySelectorAll(".sc.sel").forEach(x => x.classList.remove("sel"));
  const el = selUid && document.querySelector(`.sc[data-u="${selUid}"]`); if (el) el.classList.add("sel");
  $("#barreSlot").innerHTML = barreHTML();
}
$("#plateau").addEventListener("click", async e => {
  if (!jeu) return;
  if (e.target.closest("#cibOk")) { if (ciblage) ciblage.fin([...ciblage.sel]); return; }
  if (e.target.closest("#cibNon")) { if (ciblage) ciblage.fin([]); return; }
  if (e.target.closest("#son")) { muet = !muet; localStorage.setItem("hazbin-muet", muet ? "1" : ""); return render(); }
  if (e.target.closest("#fin")) { if (peutFin()) jeu.sortieMain(); return; }
  if (e.target.closest("#aband")) { if (confirm("Abandonner la partie ?")) { if (mode === "online") SimOnline.abandonner(); else jeu.agir(async () => jeu.perdre(moi, "abandon")); } return; }
  const ba = e.target.closest("[data-ba]");
  if (ba) { const c = selUid && jeu.parUid(selUid); if (ba.dataset.ba === "x") { selUid = null; render(); } else if (c) ouvrirFiche(c); return; }
  const ac = e.target.closest("[data-a]");
  if (ac) { const c = jeu.parUid(selUid), id = ac.dataset.a; if (!c) return; if (id !== "don") selUid = null; await agir(() => jeu.faire(c, id)); render(); return; }
  const dfs = e.target.closest("[data-def]");
  if (dfs) { const p = jeu.J[+dfs.dataset.def]; return voirListe(`Défausse de ${p.nom} (${p.defausse.length})`, p.defausse); }
  const t = e.target.closest("[data-u]");
  if (!t) { if (selUid && !ciblage) { selUid = null; render(); } return; }
  const c = jeu.parUid(t.dataset.u); if (!c) return;
  if (ciblage) return ciblageClic(c);
  if (c.owner === moi && !jeu.spectateur && ["main", "leader", "perso", "lieu"].includes(c.zone)) selectionner(c); else ouvrirFiche(c);
});
$("#plateau").addEventListener("dblclick", async e => {            /* double-clic = action par défaut (jouer / attaquer) */
  if (!jeu || ciblage) return;
  const t = e.target.closest("[data-u]"); if (!t) return;
  const c = jeu.parUid(t.dataset.u);
  if (!c || c.owner !== moi || jeu.occupe || jeu.actif !== moi || jeu.phase !== "main" || jeu.spectateur) return;
  const a = jeu.actionsDe(c).find(x => x.id === (c.zone === "main" ? "jouer" : "attaquer"));
  if (a && !a.raison) { selUid = null; await agir(() => jeu.faire(c, a.id)); render(); }
});
document.addEventListener("keydown", e => {
  if (!jeu || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || !$("#dlg").classList.contains("hidden")) return;
  if (e.key === "Escape") { if (ciblage && (ciblage.min === 0 || ciblage.annul)) ciblage.fin([]); else if (selUid) { selUid = null; render(); } }
  if ((e.key === " " || e.key === "Enter") && peutFin()) { e.preventDefault(); jeu.sortieMain(); }
});
function voirListe(titre, cartes) {
  dlg(`<h3>${esc(titre)}</h3><div class="dgrid">${cartes.length ? cartes.map(c => dcard(c)).join("") : "<div class='vide'>Vide</div>"}</div><div class="dfoot"><button id="ok">Fermer</button></div>`, (b, fin) => b.querySelector("#ok").onclick = () => fin());
}
$("#outils").addEventListener("click", e => { const b = e.target.closest("[data-om]"); if (b && jeu) agir(() => jeu.manuelJoueur(moi, b.dataset.om)); });

/* ===== APERÇU + JOURNAL ===== */
document.addEventListener("mouseover", e => {
  const t = e.target.closest("[data-u]"); if (!t || !jeu) return;
  const c = jeu.parUid(t.dataset.u); if (!c) return;
  $("#apercu").innerHTML = `<img src="${esc(c.image)}" alt=""><b>${esc(c.nom)}</b> ${badges(c.def)}${detailHTML(c.def)}${texteEffets(c)}`;
});
function ajouterLog(t) {
  const j = $("#journal"), d = document.createElement("div");
  d.className = t.startsWith("━━") ? "tour" : t.startsWith("⚠") ? "warn" : t.startsWith("🏁") ? "fin" : t.startsWith("💔") || t.startsWith("💥") ? "hit" : "";
  d.textContent = t; j.appendChild(d); j.scrollTop = j.scrollHeight;
  while (j.children.length > 400) j.firstChild.remove();
  if (t.startsWith("━━")) { son("tour"); toast(t.replace(/━/g, "").trim(), "tour"); }
  else if (t.startsWith("💔")) { son("hit"); toast(t, "alerte"); }
  else if (t.startsWith("💥")) { son("ko"); toast(t, "alerte"); }
  else if (t.startsWith("🎴")) son("pose");
}

/* Points d'entrée pour le multijoueur (sim-online.js) */
window.SimUI = { resoudre, pret, ui, monterJeu, finPartie, quitter, render, planifier, ajouterLog, dlg, imageDe, setQuitter: f => { quitterHook = f; }, get moi() { return moi; }, get ciblage() { return !!ciblage; }, get selUid() { return selUid; }, get jeu() { return jeu; } };
