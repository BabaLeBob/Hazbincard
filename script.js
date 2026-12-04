barreNav("index.html");
let toutes = [];
const cont = document.getElementById("cartes-container");

chargerCartes().then(cartes => { toutes = cartes; initFiltres(cartes, afficher); afficher(); });

function afficher() {
  const cartes = appliquerFiltres(toutes);
  if (!cartes.length) { cont.innerHTML = `<div class="vide">Aucune carte ne correspond à ta recherche.</div>`; return; }
  listeProgressive(cont, cartes, c => {
    const div = document.createElement("div");
    div.className = "carte";
    div.innerHTML = `<img loading="lazy" src="${esc(c.image)}" alt="${esc(c.nom)}">
      <div class="nom">${esc(c.nom)}</div><div class="infos">${esc(infos(c))}</div><div>${badges(c)}</div>
      <div class="serie-tag">${esc(c.serie)} · n°${c.id}${(c.variantes || []).length ? ` · ${c.variantes.length + 1} versions` : ""}</div>`;
    div.addEventListener("click", () => ouvrirModal(c));
    return div;
  });
}

/* ===== Mode galerie ===== */
const btnG = document.getElementById("btnGalerie");
function galerie(on) {
  cont.classList.toggle("galerie", on);
  btnG.textContent = on ? "▦ Mode grille" : "🖼 Mode galerie";
  localStorage.setItem("hazbin-galerie", on ? "1" : "");
}
btnG.onclick = () => galerie(!cont.classList.contains("galerie"));
galerie(!!localStorage.getItem("hazbin-galerie"));
cont.addEventListener("mousemove", e => {
  const t = e.target.closest(".carte");
  if (!t || !cont.classList.contains("galerie")) return;
  const r = t.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
  t.style.transform = `perspective(700px) rotateY(${x * 16}deg) rotateX(${-y * 16}deg) scale(1.04)`;
});
cont.addEventListener("mouseout", e => { const t = e.target.closest(".carte"); if (t && !t.contains(e.relatedTarget)) t.style.transform = ""; });

/* ===== Fenêtre d'agrandissement ===== */
const modal = document.getElementById("modal");
function ouvrirModal(c) {
  const versions = [{ image: c.image, sous_titre: c.sous_titre || "" }, ...(c.variantes || []).filter(v => v.image)];
  const vign = document.getElementById("modalVariantes"), poss = document.getElementById("modalPoss"), caseP = document.getElementById("modalPossCase");
  let cur = 0;
  document.getElementById("modalNom").textContent = c.nom;
  document.getElementById("modalCouleurs").innerHTML = badges(c);
  document.getElementById("modalSerie").textContent = `${c.serie} · n°${c.id}`;
  document.getElementById("modalDetails").innerHTML = detailHTML(c);
  const montrer = i => {
    cur = i;
    document.getElementById("modalImage").src = versions[i].image;
    document.getElementById("modalSous").textContent = versions[i].sous_titre;
    vign.querySelectorAll("img").forEach((im, k) => im.classList.toggle("actif", k === i));
    poss.hidden = i === 0;
    caseP.checked = lireCollection().has(versions[i].image);
  };
  caseP.onchange = () => definirVariante(versions[cur].image, caseP.checked);
  vign.innerHTML = versions.length > 1 ? versions.map(v => `<img src="${esc(v.image)}" alt="" title="${esc(v.sous_titre)}">`).join("") : "";
  vign.querySelectorAll("img").forEach((im, i) => im.addEventListener("click", () => montrer(i)));
  montrer(0);
  modal.classList.remove("hidden");
}
const fermer = () => modal.classList.add("hidden");
document.getElementById("closeModal").addEventListener("click", fermer);
modal.addEventListener("click", e => { if (e.target === modal) fermer(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") fermer(); });
