barreNav("index.html");
let toutes = [];

chargerCartes().then(cartes => {
  toutes = cartes;
  initFiltres(cartes, afficher);
  afficher();
});

function afficher() {
  const container = document.getElementById("cartes-container");
  const cartes = appliquerFiltres(toutes);
  container.innerHTML = cartes.length ? "" : `<div class="vide">Aucune carte ne correspond à ta recherche.</div>`;
  cartes.forEach(c => {
    const div = document.createElement("div");
    div.className = "carte";
    div.innerHTML = `<img loading="lazy" src="${esc(c.image)}" alt="${esc(c.nom)}">
      <div class="nom">${esc(c.nom)}</div>
      <div>${badges(c)}</div>
      <div class="serie-tag">${esc(c.serie)} · n°${c.id}${nbVar(c)}</div>`;
    div.addEventListener("click", () => ouvrirModal(c));
    container.appendChild(div);
  });
}

const nbVar = c => (c.variantes || []).length ? ` · ${c.variantes.length + 1} versions` : "";
const modal = document.getElementById("modal");
function ouvrirModal(c) {
  const versions = [{ image: c.image, sous_titre: c.sous_titre || "" }, ...(c.variantes || []).filter(v => v.image)];
  document.getElementById("modalNom").textContent = c.nom;
  document.getElementById("modalCouleurs").innerHTML = badges(c);
  document.getElementById("modalSerie").textContent = `${c.serie} · n°${c.id}`;
  const vign = document.getElementById("modalVariantes");
  const montrer = i => {
    document.getElementById("modalImage").src = versions[i].image;
    document.getElementById("modalSous").textContent = versions[i].sous_titre;
    vign.querySelectorAll("img").forEach((im, k) => im.classList.toggle("actif", k === i));
  };
  vign.innerHTML = versions.length > 1 ? versions.map((v, i) => `<img src="${esc(v.image)}" alt="${esc(v.sous_titre)}" title="${esc(v.sous_titre)}">`).join("") : "";
  vign.querySelectorAll("img").forEach((im, i) => im.addEventListener("click", () => montrer(i)));
  montrer(0);
  modal.classList.remove("hidden");
}
const fermer = () => modal.classList.add("hidden");
document.getElementById("closeModal").addEventListener("click", fermer);
modal.addEventListener("click", e => { if (e.target === modal) fermer(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") fermer(); });
