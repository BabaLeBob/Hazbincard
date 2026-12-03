const COULEURS = ["rouge", "bleu", "vert", "violet", "noir", "jaune"];
const esc = s => String(s).replace(/[&<>"']/g, m => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));

function barreNav(actif) {
  const pages = [["index.html", "Cartes"], ["deck.html", "Créateur de deck"], ["admin.html", "Admin"]];
  document.body.insertAdjacentHTML("afterbegin",
    `<header class="nav"><a class="logo" href="index.html">Hazbincard</a>` +
    pages.map(([h, t]) => `<a class="lien ${h === actif ? "actif" : ""}" href="${h}">${t}</a>`).join("") +
    `</header>`);
}

async function chargerCartes() {
  const res = await fetch("cartes.json?t=" + Date.now());
  const cartes = await res.json();
  return cartes.map(c => ({ ...c, serie: c.serie || "Série 1", couleurs: (c.couleurs || []).map(x => x.toLowerCase()) }));
}

function listeSeries(cartes) {
  return [...new Set(cartes.map(c => c.serie))].sort((a, b) => a.localeCompare(b, "fr", { numeric: true }));
}

/* Remplit la zone de filtres (recherche + série + couleurs). onChange est appelé à chaque modification. */
function initFiltres(cartes, onChange) {
  const zone = document.getElementById("filtres");
  zone.innerHTML = `
    <input type="text" id="searchInput" placeholder="Rechercher une carte...">
    <select id="serieSelect"><option value="">Toutes les séries</option>${listeSeries(cartes).map(s => `<option>${esc(s)}</option>`).join("")}</select>
    <div class="checkboxes">${COULEURS.map(c => `<label><input type="checkbox" value="${c}"><span class="couleur ${c}">${c}</span></label>`).join("")}</div>
    <span class="compteur" id="compteur"></span>`;
  zone.addEventListener("input", onChange);
  zone.addEventListener("change", onChange);
}

function appliquerFiltres(cartes) {
  const texte = document.getElementById("searchInput").value.toLowerCase();
  const serie = document.getElementById("serieSelect").value;
  const couleurs = [...document.querySelectorAll("#filtres .checkboxes input:checked")].map(i => i.value);
  const res = cartes.filter(c =>
    c.nom.toLowerCase().includes(texte) &&
    (!serie || c.serie === serie) &&
    (!couleurs.length || couleurs.some(x => c.couleurs.includes(x))));
  document.getElementById("compteur").textContent = `${res.length} carte${res.length > 1 ? "s" : ""}`;
  return res;
}

const badges = c => c.couleurs.map(x => `<span class="couleur ${x}">${x}</span>`).join("");
