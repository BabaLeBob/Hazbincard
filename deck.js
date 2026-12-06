barreNav("deck.html");
const MAX_MAIN = 50, MAX_COPIES = 4;           // 50 cartes + 1 Leader
const $ = id => document.getElementById(id);
let toutes = [], parId = {}, store = { decks: [], actif: null }, undo = [], redo = [], tirage = null;

const D = () => store.decks.find(d => d.id === store.actif);
const estLeader = c => norm(c.type_carte || "") === "leader";
const total = d => Object.values(d.cartes).reduce((a, b) => a + b, 0);
const nouveauDeck = nom => ({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), nom, leader: null, cartes: {}, variantes: {} });
const imageDe = (c, d) => { const v = d.variantes[c.id]; return v && lireCollection().has(v) && (c.variantes || []).some(x => x.image === v) ? v : c.image; };

let effets = {};
Promise.all([chargerCartes(), chargerEffets()]).then(([cartes, ef]) => {
  effets = ef;
  toutes = cartes;
  cartes.forEach(c => parId[c.id] = c);
  try { store = JSON.parse(localStorage.getItem("hazbin-decks")) || store; } catch {}
  if (!store.decks.length) {                      // reprise de l'ancien deck unique
    const d = nouveauDeck("Deck 1");
    try { d.cartes = JSON.parse(localStorage.getItem("hazbin-deck") || "{}"); } catch {}
    store.decks.push(d);
  }
  if (!D()) store.actif = store.decks[0].id;
  store.decks.forEach(d => {
    Object.keys(d.cartes).forEach(id => { if (!parId[id]) delete d.cartes[id]; });
    if (d.leader && !parId[d.leader]) d.leader = null;
  });
  initFiltres(cartes, afficherDispo);
  afficherDispo();
  maj();
});

/* ===== MODIFICATIONS (avec annuler / rétablir) ===== */
function modif(fn) {
  undo.push(JSON.stringify(D())); if (undo.length > 100) undo.shift();
  redo = [];
  fn(D());
  maj();
}
function restaurer(pile, autre) {
  if (!pile.length) return;
  autre.push(JSON.stringify(D()));
  const d = JSON.parse(pile.pop());
  store.decks[store.decks.findIndex(x => x.id === d.id)] = d;
  maj();
}
$("undo").onclick = () => restaurer(undo, redo);
$("redo").onclick = () => restaurer(redo, undo);
document.addEventListener("keydown", e => {
  if (!(e.ctrlKey || e.metaKey) || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
  if (e.key === "z") { e.preventDefault(); restaurer(undo, redo); }
  if (e.key === "y") { e.preventDefault(); restaurer(redo, undo); }
});

function ajouter(id) {
  const c = parId[id], d = D();
  if (estLeader(c)) return modif(x => { x.leader = id; });
  if (total(d) >= MAX_MAIN) return alert(`${MAX_MAIN} cartes maximum (hors Leader)`);
  if ((d.cartes[id] || 0) >= MAX_COPIES) return alert(`${MAX_COPIES} exemplaires maximum`);
  modif(x => { x.cartes[id] = (x.cartes[id] || 0) + 1; });
}
function retirer(id) {
  modif(x => { if (--x.cartes[id] <= 0) { delete x.cartes[id]; delete x.variantes[id]; } });
}

/* ===== AFFICHAGE ===== */
function tuile(c, extra, liste, i, onClick, img) {
  const div = document.createElement("div");
  div.className = "carte";
  div.innerHTML = `<button class="zoom" title="Voir en grand">⛶</button><img loading="lazy" src="${esc(img || c.image)}" alt="${esc(c.nom)}">
    <div class="nom">${esc(c.nom)}</div><div class="infos">${esc(infos(c))}</div>${extra}`;
  div.addEventListener("click", onClick);
  div.querySelector(".zoom").addEventListener("click", e => { e.stopPropagation(); ouvrirViewer(liste, i); });
  return div;
}

function afficherDispo() {
  const cartes = appliquerFiltres(toutes), d = D();
  if (!cartes.length) { $("cartes-dispo").innerHTML = `<div class="vide">Aucune carte trouvée.</div>`; return; }
  listeProgressive($("cartes-dispo"), cartes, (c, i) => tuile(c, `<div class="serie-tag">${esc(c.serie)}</div>`, cartes, i, () => ajouter(c.id), imageDe(c, d)), 30);
}

function maj() {
  localStorage.setItem("hazbin-decks", JSON.stringify(store));
  const d = D();
  $("deckSelect").innerHTML = store.decks.map(x => `<option value="${x.id}" ${x.id === d.id ? "selected" : ""}>${esc(x.nom)}</option>`).join("");
  $("undo").disabled = !undo.length; $("redo").disabled = !redo.length;
  $("deck-count").textContent = total(d);
  const L = parId[d.leader];
  $("leader-zone").innerHTML = "";
  if (L) $("leader-zone").appendChild(tuile(L, `<div class="count">★ Leader (clic = retirer)</div>`, [L], 0, () => modif(x => { x.leader = null; }), imageDe(L, d)));
  else $("leader-zone").innerHTML = `<div class="vide">Aucun leader : clique sur une carte de type « Leader ».</div>`;
  const ids = Object.keys(d.cartes).map(Number).sort((a, b) => (parId[a].cout ?? 99) - (parId[b].cout ?? 99) || a - b);
  const liste = ids.map(id => parId[id]);
  $("deck-cartes").innerHTML = ids.length ? "" : `<div class="vide">Ton deck est vide.</div>`;
  ids.forEach((id, i) => $("deck-cartes").appendChild(tuile(parId[id], `<div class="count">x${d.cartes[id]}</div>`, liste, i, () => retirer(id), imageDe(parId[id], d))));
  rendreVerif(d); rendreStats(d); rendreProba(d);
  if (!$("viewer").classList.contains("hidden")) majViewer();
}

/* ===== VÉRIFICATEUR ===== */
function rendreVerif(d) {
  const L = parId[d.leader], n = total(d), r = [];
  r.push([!!L, L ? `Leader : ${L.nom}` : "Aucun leader choisi"]);
  r.push([n === MAX_MAIN, `${n}/${MAX_MAIN} cartes${n < MAX_MAIN ? ` (il en manque ${MAX_MAIN - n})` : n > MAX_MAIN ? ` (${n - MAX_MAIN} en trop)` : ""}`]);
  const trop = Object.entries(d.cartes).filter(([, q]) => q > MAX_COPIES).map(([id]) => parId[id].nom);
  r.push([!trop.length, trop.length ? `Plus de ${MAX_COPIES} exemplaires : ${trop.join(", ")}` : `Maximum ${MAX_COPIES} exemplaires par carte`]);
  const lc = L ? L.couleurs : [];
  const bad = lc.length ? [...new Set(Object.keys(d.cartes).map(id => parId[id]).filter(c => c.couleurs.length && !c.couleurs.some(x => lc.includes(x))).map(c => c.nom))] : [];
  r.push([!bad.length, bad.length ? `Couleurs incompatibles avec le leader : ${bad.join(", ")}` : "Couleurs compatibles avec le leader"]);
  const fam = effets[d.leader]?.regle_deck?.familles || [];
  if (fam.length) {
    const hors = [...new Set(Object.keys(d.cartes).map(id => parId[id]).filter(c => !c.familles.some(f => fam.some(x => norm(x) === norm(f)))).map(c => c.nom))];
    r.push([!hors.length, hors.length ? `Restriction du leader (familles : ${fam.join(" / ")}) non respectée : ${hors.join(", ")}` : `Restriction du leader respectée (${fam.join(" / ")})`]);
  }
  const interdites = effets[d.leader]?.regle_deck?.familles_interdites || [];
  if (interdites.length) {
    const mal = [...new Set(Object.keys(d.cartes).map(id => parId[id]).filter(c => c.familles.some(f => interdites.some(x => norm(x) === norm(f)))).map(c => c.nom))];
    r.push([!mal.length, mal.length ? `Familles interdites par le leader (${interdites.join(" / ")}) : ${mal.join(", ")}` : `Aucune famille interdite (${interdites.join(" / ")})`]);
  }
  const ok = r.every(x => x[0]);
  $("verif").innerHTML = `<div class="verdict ${ok ? "ok" : "ko"}">${ok ? "✔ Deck valide" : "✘ Deck incomplet ou invalide"}</div>
    <ul class="verif">${r.map(([v, t]) => `<li class="${v ? "ok" : "ko"}">${v ? "✔" : "✘"} ${esc(t)}</li>`).join("")}</ul>`;
}

/* ===== ANALYSE ===== */
function rendreStats(d) {
  const cartes = Object.entries(d.cartes).map(([id, q]) => ({ c: parId[id], q }));
  const cout = {}, M = { Type: {}, Couleur: {}, Famille: {}, Attribut: {}, Rareté: {} };
  const add = (m, k, q) => { if (defini(k)) m[k] = (m[k] || 0) + q; };
  cartes.forEach(({ c, q }) => {
    add(cout, defini(c.cout) ? Math.min(c.cout, 10) : "?", q);
    add(M.Type, c.type_carte, q); add(M.Attribut, c.attribut, q); add(M.Rareté, c.rarete, q);
    c.couleurs.forEach(x => add(M.Couleur, x, q)); c.familles.forEach(x => add(M.Famille, x, q));
  });
  const cles = [...Array(11).keys(), "?"], max = Math.max(1, ...Object.values(cout));
  let h = `<h3>Courbe de coût</h3><div class="courbe">${cles.map(k => `<div class="col"><b>${cout[k] || ""}</b><i style="height:${(cout[k] || 0) / max * 100}%"></i><span>${k === 10 ? "10+" : k}</span></div>`).join("")}</div>
    <h3>Répartition</h3>`;
  Object.entries(M).forEach(([t, m]) => {
    const e = Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 8);
    if (e.length) h += `<h4>${t}</h4>` + e.map(([k, v]) => `<div class="bh"><span>${esc(k)}</span><div class="bb"><i style="width:${v / e[0][1] * 100}%"></i></div><b>${v}</b></div>`).join("");
  });
  $("stats").innerHTML = total(d) ? h : `<div class="vide">Ajoute des cartes pour voir les statistiques.</div>`;
}

/* ===== TIRAGE ===== */
const melanger = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function nouvelleMain() {
  const p = [];
  Object.entries(D().cartes).forEach(([id, q]) => { for (let i = 0; i < q; i++) p.push(+id); });
  melanger(p);
  tirage = { paquet: p, main: p.splice(0, 5), mull: false };
  rendreMain();
}
function rendreMain() {
  $("main").innerHTML = ""; $("resteTirage").textContent = tirage ? `${tirage.paquet.length} cartes dans la pioche${tirage.mull ? " · mulligan utilisé" : ""}` : "";
  if (!tirage) return;
  const liste = tirage.main.map(id => parId[id]);
  liste.forEach((c, i) => $("main").appendChild(tuile(c, "", liste, i, () => ouvrirViewer(liste, i), imageDe(c, D()))));
}
$("piocher").onclick = () => total(D()) ? nouvelleMain() : alert("Le deck est vide");
$("mulligan").onclick = () => {
  if (!tirage || tirage.mull) return;
  tirage.paquet.push(...tirage.main); melanger(tirage.paquet);
  tirage.main = tirage.paquet.splice(0, 5); tirage.mull = true; rendreMain();
};
$("pioche1").onclick = () => { if (tirage && tirage.paquet.length) { tirage.main.push(tirage.paquet.shift()); rendreMain(); } };

/* ===== PROBABILITÉS (loi hypergéométrique) ===== */
const comb = (n, k) => { if (k < 0 || k > n) return 0; let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; };
const pAuMoins = (N, K, n, k) => { let s = 0; for (let i = 0; i < k; i++) s += comb(K, i) * comb(N - K, n - i) / comb(N, n); return Math.max(0, 1 - s); };
function rendreProba(d) {
  const sel = $("probaCarte"), cur = sel.value;
  const ids = Object.keys(d.cartes);
  sel.innerHTML = ids.map(id => `<option value="${id}">${esc(parId[id].nom)} (x${d.cartes[id]})</option>`).join("");
  if (ids.includes(cur)) sel.value = cur;
  const N = total(d), K = d.cartes[sel.value], k = Math.max(1, +$("probaK").value || 1);
  if (!N || !K) { $("probaRes").innerHTML = `<div class="vide">Ajoute des cartes au deck.</div>`; return; }
  let h = `<p class="compteur">Chance d'avoir au moins ${k} exemplaire${k > 1 ? "s" : ""} (${K} dans un deck de ${N}) :</p>`;
  for (let p = 0; p <= 10; p++) {
    const n = Math.min(5 + p, N), pr = pAuMoins(N, K, n, k) * 100;
    h += `<div class="bh"><span>${p ? `+${p} pioche${p > 1 ? "s" : ""} (${n})` : "Main de départ (5)"}</span><div class="bb"><i style="width:${pr}%"></i></div><b>${pr.toFixed(0)}%</b></div>`;
  }
  $("probaRes").innerHTML = h;
}
$("probaCarte").onchange = $("probaK").oninput = () => rendreProba(D());

/* ===== GESTION DES DECKS ===== */
$("deckSelect").onchange = e => { store.actif = e.target.value; undo = []; redo = []; tirage = null; rendreMain(); maj(); afficherDispo(); };
$("nouveau").onclick = () => {
  const nom = prompt("Nom du nouveau deck :", `Deck ${store.decks.length + 1}`);
  if (!nom) return;
  const d = nouveauDeck(nom); store.decks.push(d); store.actif = d.id; undo = []; redo = []; maj();
};
$("renommer").onclick = () => { const nom = prompt("Nouveau nom :", D().nom); if (nom) { D().nom = nom; maj(); } };
$("dupliquer").onclick = () => {
  const d = JSON.parse(JSON.stringify(D())); d.id = nouveauDeck("").id; d.nom += " (copie)";
  store.decks.push(d); store.actif = d.id; undo = []; redo = []; maj();
};
$("supprimer").onclick = () => {
  if (!confirm(`Supprimer « ${D().nom} » ?`)) return;
  store.decks = store.decks.filter(d => d.id !== store.actif);
  if (!store.decks.length) store.decks.push(nouveauDeck("Deck 1"));
  store.actif = store.decks[0].id; undo = []; redo = []; maj();
};
$("viderDeck").onclick = () => { if (total(D()) && confirm("Vider ce deck ?")) modif(d => { d.cartes = {}; d.variantes = {}; d.leader = null; }); };

$("exportDeck").onclick = () => telecharger(new Blob([JSON.stringify(D(), null, 2)], { type: "application/json" }), `${D().nom}.json`);
$("importDeck").onchange = e => {
  const f = e.target.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    const d = nouveauDeck(f.name.replace(/\.\w+$/, ""));
    try {
      if (r.result.trim().startsWith("{")) {
        const j = JSON.parse(r.result);
        d.nom = j.nom || d.nom; d.leader = parId[j.leader] ? j.leader : null; d.variantes = j.variantes || {};
        Object.entries(j.cartes || {}).forEach(([id, q]) => { if (parId[id] && q > 0) d.cartes[id] = Math.min(+q, MAX_COPIES); });
      } else r.result.split("\n").forEach(l => {   // ancien format « quantité id »
        const [q, id] = l.trim().split(/\s+/);
        if (parId[id] && +q > 0) d.cartes[id] = Math.min(+q, MAX_COPIES);
      });
    } catch { return alert("Fichier invalide"); }
    store.decks.push(d); store.actif = d.id; undo = []; redo = []; maj();
    e.target.value = "";
  };
  r.readAsText(f);
};

/* ===== EXPORT EN IMAGE ===== */
$("exportImg").onclick = async () => {
  const d = D(), W = 150, H = 210, G = 10, COLS = 10, HEAD = 64;
  const ids = Object.keys(d.cartes).map(Number).sort((a, b) => (parId[a].cout ?? 99) - (parId[b].cout ?? 99) || a - b);
  const items = [...(parId[d.leader] ? [{ c: parId[d.leader], leader: true }] : []), ...ids.map(id => ({ c: parId[id], q: d.cartes[id] }))];
  if (!items.length) return alert("Le deck est vide");
  const cv = document.createElement("canvas");
  cv.width = COLS * (W + G) + G; cv.height = HEAD + Math.ceil(items.length / COLS) * (H + G) + G;
  const x = cv.getContext("2d");
  x.fillStyle = "#15101d"; x.fillRect(0, 0, cv.width, cv.height);
  x.fillStyle = "#fff"; x.font = "bold 28px Georgia"; x.fillText(d.nom, G, 40);
  x.fillStyle = "#a79bbd"; x.font = "16px sans-serif"; x.fillText(`${total(d)} cartes + Leader`, G + x.measureText(d.nom).width * 1.2 + 30, 40);
  const imgs = await Promise.all(items.map(it => new Promise(res => {
    const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => res(im); im.onerror = () => res(null); im.src = imageDe(it.c, d);
  })));
  items.forEach((it, i) => {
    const px = G + (i % COLS) * (W + G), py = HEAD + Math.floor(i / COLS) * (H + G);
    if (imgs[i]) x.drawImage(imgs[i], px, py, W, H); else { x.fillStyle = "#2b2340"; x.fillRect(px, py, W, H); }
    const t = it.leader ? "LEADER" : "x" + it.q, w = x.measureText(t).width + 16;
    x.fillStyle = it.leader ? "#e0314b" : "rgba(0,0,0,.8)"; x.fillRect(px + W - w - 4, py + H - 30, w, 26);
    x.fillStyle = "#fff"; x.font = "bold 16px sans-serif"; x.fillText(t, px + W - w + 4, py + H - 11);
  });
  try { cv.toBlob(b => telecharger(b, `${d.nom}.png`)); }
  catch { alert("Export impossible : ouvre le site via un serveur (Live Server / localhost)."); }
};

/* ===== ONGLETS ===== */
$("onglets").onclick = e => {
  const t = e.target.dataset.t;
  if (!t) return;
  document.querySelectorAll("#onglets button").forEach(b => b.classList.toggle("sec", b.dataset.t !== t));
  document.querySelectorAll(".onglet").forEach(o => o.hidden = o.id !== "t-" + t);
  if (t === "tirage" && !tirage && total(D())) nouvelleMain();
};

/* ===== PLEIN ÉCRAN + CHOIX DE LA VARIANTE ===== */
let vue = { liste: [], i: 0, v: 0 };
function ouvrirViewer(liste, i) { vue = { liste, i, v: 0 }; $("viewer").classList.remove("hidden"); majViewer(); }
function majViewer() {
  const c = vue.liste[vue.i], d = D(), poss = lireCollection(), estL = estLeader(c);
  const versions = [{ image: c.image, sous_titre: c.sous_titre || "" }, ...(c.variantes || []).filter(x => x.image)];
  const ver = versions[vue.v] || versions[0], utilise = imageDe(c, d), libre = vue.v === 0 || poss.has(ver.image);
  $("vImg").src = ver.image;
  $("vSous").textContent = ver.sous_titre;
  $("vVign").innerHTML = versions.length > 1 ? versions.map((x, k) => `<img class="${k === vue.v ? "actif" : ""} ${k && !poss.has(x.image) ? "lock" : ""}" src="${esc(x.image)}" title="${esc(x.sous_titre)}">`).join("") : "";
  $("vVign").querySelectorAll("img").forEach((im, k) => im.onclick = () => { vue.v = k; majViewer(); });
  $("vVersion").hidden = versions.length < 2;
  $("vVersion").disabled = !libre || ver.image === utilise;
  $("vVersion").textContent = ver.image === utilise ? "✔ Version utilisée dans le deck" : libre ? "Utiliser cette version dans le deck" : "🔒 Variante non débloquée (voir Collection)";
  $("vNom").textContent = c.nom; $("vCoul").innerHTML = badges(c);
  $("vSerie").textContent = `${c.serie} · n°${c.id}`; $("vDet").innerHTML = detailHTML(c);
  $("vPlus").textContent = estL ? "★ Leader" : "+ Ajouter";
  $("vMoins").textContent = estL ? "Retirer le leader" : "− Retirer";
  $("vCount").textContent = estL ? (d.leader === c.id ? "Leader du deck" : "") : `Dans le deck : ${d.cartes[c.id] || 0}/${MAX_COPIES}`;
  $("vPos").textContent = `${vue.i + 1} / ${vue.liste.length}`;
  $("vPrev").hidden = $("vNext").hidden = vue.liste.length < 2;
}
function naviguer(n) { vue.i = (vue.i + n + vue.liste.length) % vue.liste.length; vue.v = 0; majViewer(); }
function fermerViewer() { if (document.fullscreenElement) document.exitFullscreen(); $("viewer").classList.add("hidden"); }
$("vClose").onclick = fermerViewer;
$("vPrev").onclick = () => naviguer(-1);
$("vNext").onclick = () => naviguer(1);
$("vPlus").onclick = () => ajouter(vue.liste[vue.i].id);
$("vMoins").onclick = () => {
  const c = vue.liste[vue.i];
  if (estLeader(c)) modif(d => { if (d.leader === c.id) d.leader = null; });
  else if (D().cartes[c.id]) retirer(c.id);
};
$("vVersion").onclick = () => {
  const c = vue.liste[vue.i], v = [c.image, ...(c.variantes || []).filter(x => x.image).map(x => x.image)][vue.v];
  modif(d => { if (vue.v === 0) delete d.variantes[c.id]; else d.variantes[c.id] = v; });
  afficherDispo();
};
$("vFull").onclick = () => document.fullscreenElement ? document.exitFullscreen() : $("viewer").requestFullscreen?.();
$("viewer").addEventListener("click", e => { if (e.target.id === "viewer") fermerViewer(); });
document.addEventListener("keydown", e => {
  if ($("viewer").classList.contains("hidden")) return;
  if (e.key === "Escape") fermerViewer();
  if (e.key === "ArrowLeft") naviguer(-1);
  if (e.key === "ArrowRight") naviguer(1);
});
