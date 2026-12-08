const COULEURS = ["rouge", "bleu", "vert", "violet", "noir", "jaune"];
/* Suggestions proposées dans l'admin (tu peux écrire d'autres valeurs librement) */
const SUGG = {
  type_carte: ["Leader", "Personnage", "Événement", "Lieu"],
  attribut: ["Frappe", "Tranchant", "Distance", "Spécial", "Sagesse"],
  rarete: ["C", "UC", "R", "SR", "SEC", "L", "SP"]
};
const esc = s => String(s).replace(/[&<>"']/g, m => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));
const norm = s => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const defini = v => v !== undefined && v !== null && v !== "";

(function () {
  const t = localStorage.getItem("hazbin-theme") || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
  document.documentElement.dataset.theme = t;
})();

function barreNav(actif) {
  const pages = [["index.html", "Cartes"], ["deck.html", "Créateur de deck"], ["collection.html", "Collection"], ["gacha.html", "Gacha"], ["admin.html", "Admin"]];
  document.body.insertAdjacentHTML("afterbegin",
    `<header class="nav"><a class="logo" href="index.html">Hazbincard</a>
     <nav class="liens">${pages.map(([h, t]) => `<a class="lien ${h === actif ? "actif" : ""}" href="${h}">${t}</a>`).join("")}</nav>
     <button id="themeBtn" class="sec" title="Mode clair / sombre"></button><button id="menuBtn" class="sec menu-btn">☰</button></header>`);
  const maj = () => document.getElementById("themeBtn").textContent = document.documentElement.dataset.theme === "light" ? "🌙" : "☀️";
  document.getElementById("themeBtn").onclick = () => {
    const t = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = t; localStorage.setItem("hazbin-theme", t); maj();
  };
  document.getElementById("menuBtn").onclick = () => document.querySelector("header.nav").classList.toggle("ouvert");
  maj();
}

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});

/* ===== Collection de variantes (stockée dans le navigateur) ===== */
const lireCollection = () => { try { return new Set(JSON.parse(localStorage.getItem("hazbin-collection") || "[]")); } catch { return new Set(); } };
function definirVariante(chemin, possede) {
  const s = lireCollection();
  possede ? s.add(chemin) : s.delete(chemin);
  localStorage.setItem("hazbin-collection", JSON.stringify([...s]));
}
function telecharger(blob, nom) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = nom; a.click();
}

/* ===== Liste à chargement progressif ===== */
function listeProgressive(cont, items, creer, lot = 40) {
  cont._obs?.disconnect();
  cont.innerHTML = "";
  let n = 0;
  const btn = document.createElement("button");
  btn.className = "sec plus";
  const suite = () => {
    btn.remove();
    items.slice(n, n + lot).forEach((x, k) => cont.appendChild(creer(x, n + k)));
    n += lot;
    if (n < items.length) { btn.textContent = `Afficher plus (${items.length - n} restantes)`; cont.appendChild(btn); cont._obs.observe(btn); }
  };
  cont._obs = new IntersectionObserver(es => { if (es[0].isIntersecting) suite(); }, { rootMargin: "300px" });
  btn.onclick = suite;
  suite();
}

async function chargerCartes() {
  const cartes = await (await fetch("cartes.json?t=" + Date.now())).json();
  return cartes.map(c => ({ ...c, serie: c.serie || "Série 1", couleurs: (c.couleurs || []).map(x => x.toLowerCase()), familles: c.familles || [] }));
}

const trier = a => [...a].sort((x, y) => String(x).localeCompare(String(y), "fr", { numeric: true }));
const listeSeries = cartes => trier(new Set(cartes.map(c => c.serie)));
const valeurs = (cartes, champ) => trier(new Set(cartes.flatMap(c => champ === "familles" ? c.familles : defini(c[champ]) ? [c[champ]] : [])));

/* ===== FILTRES (recherche, série, type, famille, attribut, rareté, coût, puissance, couleurs, tri) ===== */
function initFiltres(cartes, onChange) {
  const sel = (id, label, vals) => vals.length ? `<label class="f">${label}<select id="${id}" class="champ"><option value="">Tous</option>${vals.map(v => `<option>${esc(v)}</option>`).join("")}</select></label>` : "";
  const plage = (id, label, champ) => cartes.some(c => defini(c[champ])) ? `<label class="f">${label}<span class="mm"><input type="number" min="0" class="champ" id="${id}Min" placeholder="min"><input type="number" min="0" class="champ" id="${id}Max" placeholder="max"></span></label>` : "";
  const zone = document.getElementById("filtres");
  zone.innerHTML = `
    <div class="ligne">
      <input type="text" id="searchInput" placeholder="Rechercher (nom, famille, type, n°...)">
      <select id="serieSelect" class="champ"><option value="">Toutes les séries</option>${listeSeries(cartes).map(s => `<option>${esc(s)}</option>`).join("")}</select>
      <label class="f">Tri<select id="triSelect" class="champ"><option value="id">Numéro</option><option value="nom">Nom</option><option value="cout">Coût ↑</option><option value="puissance">Puissance ↓</option><option value="serie">Série</option></select></label>
      <button id="resetFiltres" class="sec">Réinitialiser</button>
      <span class="compteur" id="compteur"></span>
    </div>
    <div class="ligne">
      ${sel("typeSelect", "Type", valeurs(cartes, "type_carte"))}${sel("familleSelect", "Famille", valeurs(cartes, "familles"))}
      ${sel("attributSelect", "Attribut", valeurs(cartes, "attribut"))}${sel("rareteSelect", "Rareté", valeurs(cartes, "rarete"))}
      ${plage("cout", "Coût", "cout")}${plage("puissance", "Puissance", "puissance")}
    </div>
    <div class="ligne checkboxes">${COULEURS.map(c => `<label><input type="checkbox" value="${c}"><span class="couleur ${c}">${c}</span></label>`).join("")}
      <select id="modeCouleurs" class="champ"><option value="any">au moins une de ces couleurs</option><option value="all">toutes ces couleurs</option></select></div>`;
  zone.addEventListener("input", onChange);
  zone.addEventListener("change", onChange);
  document.getElementById("resetFiltres").addEventListener("click", () => {
    zone.querySelectorAll("input[type=text],input[type=number]").forEach(i => i.value = "");
    zone.querySelectorAll("input[type=checkbox]").forEach(i => i.checked = false);
    zone.querySelectorAll("select").forEach(s => s.selectedIndex = 0);
    onChange();
  });
}

const cacheTexte = new WeakMap();
function texteCarte(c) {
  if (!cacheTexte.has(c)) cacheTexte.set(c, norm([c.nom, c.sous_titre, c.serie, c.type_carte, c.attribut, c.rarete, ...c.familles,
    ...(c.variantes || []).map(v => v.sous_titre), "n" + c.id, c.id, ...c.couleurs].filter(defini).join(" ")));
  return cacheTexte.get(c);
}

function appliquerFiltres(cartes) {
  const v = id => document.getElementById(id)?.value ?? "";
  const mots = norm(v("searchInput")).split(/\s+/).filter(Boolean);
  const couleurs = [...document.querySelectorAll("#filtres .checkboxes input:checked")].map(i => i.value);
  const tous = v("modeCouleurs") === "all";
  const dansPlage = (val, min, max) => (min === "" && max === "") || (defini(val) && (min === "" || val >= +min) && (max === "" || val <= +max));
  const res = cartes.filter(c =>
    mots.every(m => texteCarte(c).includes(m)) &&
    (!v("serieSelect") || c.serie === v("serieSelect")) &&
    (!v("typeSelect") || c.type_carte === v("typeSelect")) &&
    (!v("familleSelect") || c.familles.includes(v("familleSelect"))) &&
    (!v("attributSelect") || c.attribut === v("attributSelect")) &&
    (!v("rareteSelect") || c.rarete === v("rareteSelect")) &&
    dansPlage(c.cout, v("coutMin"), v("coutMax")) &&
    dansPlage(c.puissance, v("puissanceMin"), v("puissanceMax")) &&
    (!couleurs.length || (tous ? couleurs.every(x => c.couleurs.includes(x)) : couleurs.some(x => c.couleurs.includes(x)))));
  const tri = v("triSelect"), fin = 1e9;
  const cmp = {
    id: (a, b) => a.id - b.id,
    nom: (a, b) => a.nom.localeCompare(b.nom, "fr"),
    cout: (a, b) => (a.cout ?? fin) - (b.cout ?? fin),
    puissance: (a, b) => (b.puissance ?? -1) - (a.puissance ?? -1),
    serie: (a, b) => a.serie.localeCompare(b.serie, "fr", { numeric: true })
  }[tri] || ((a, b) => a.id - b.id);
  res.sort((a, b) => cmp(a, b) || a.id - b.id);
  document.getElementById("compteur").textContent = `${res.length} carte${res.length > 1 ? "s" : ""}`;
  return res;
}

const badges = c => c.couleurs.map(x => `<span class="couleur ${x}">${x}</span>`).join("");
const infos = c => [c.type_carte, defini(c.cout) ? `Coût ${c.cout}` : "", defini(c.puissance) ? `Puiss. ${c.puissance}` : ""].filter(Boolean).join(" · ");

function detailHTML(c) {
  const l = [["Type", c.type_carte], ["Coût", c.cout], ["Puissance", c.puissance], ["Contre", c.contre], ["Vie", c.vie],
    ["Attribut", c.attribut], ["Rareté", c.rarete], ["Famille", c.familles.join(" / ")]].filter(([, x]) => defini(x));
  return (l.length ? `<dl class="det">${l.map(([k, x]) => `<dt>${k}</dt><dd>${esc(x)}</dd>`).join("")}</dl>` : "");
}

/* effets.json (facultatif) : renvoie { idCarte: {effets, mots_cles, regle_deck…} } */
async function chargerEffets() {
  try { const r = await fetch("effets.json?t=" + Date.now()); return r.ok ? (await r.json()).cartes || {} : {}; } catch { return {}; }
}
