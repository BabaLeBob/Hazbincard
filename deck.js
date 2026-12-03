barreNav("deck.html");
const MAX_DECK = 51, MAX_COPIES = 4;
let toutes = [], parId = {}, deck = {};
try { deck = JSON.parse(localStorage.getItem("hazbin-deck") || "{}"); } catch { deck = {}; }

chargerCartes().then(cartes => {
  toutes = cartes;
  cartes.forEach(c => parId[c.id] = c);
  Object.keys(deck).forEach(id => { if (!parId[id]) delete deck[id]; });
  initFiltres(cartes, afficherDispo);
  afficherDispo();
  afficherDeck();
});

const total = () => Object.values(deck).reduce((a, b) => a + b, 0);

function afficherDispo() {
  const container = document.getElementById("cartes-dispo");
  const cartes = appliquerFiltres(toutes);
  container.innerHTML = cartes.length ? "" : `<div class="vide">Aucune carte trouvée.</div>`;
  cartes.forEach(c => {
    const div = document.createElement("div");
    div.className = "carte";
    div.innerHTML = `<img loading="lazy" src="${esc(c.image)}" alt="${esc(c.nom)}"><div class="nom">${esc(c.nom)}</div><div class="serie-tag">${esc(c.serie)}</div>`;
    div.addEventListener("click", () => ajouter(c.id));
    container.appendChild(div);
  });
}

function ajouter(id) {
  if (total() >= MAX_DECK) return alert(`${MAX_DECK} cartes maximum`);
  if ((deck[id] || 0) >= MAX_COPIES) return alert(`${MAX_COPIES} exemplaires maximum`);
  deck[id] = (deck[id] || 0) + 1;
  afficherDeck();
}

function retirer(id) {
  if (--deck[id] <= 0) delete deck[id];
  afficherDeck();
}

function afficherDeck() {
  const container = document.getElementById("deck-cartes");
  container.innerHTML = Object.keys(deck).length ? "" : `<div class="vide">Ton deck est vide.</div>`;
  Object.entries(deck).forEach(([id, qty]) => {
    const c = parId[id];
    const div = document.createElement("div");
    div.className = "carte";
    div.innerHTML = `<img loading="lazy" src="${esc(c.image)}" alt="${esc(c.nom)}"><div class="nom">${esc(c.nom)}</div><div class="count">x${qty}</div>`;
    div.addEventListener("click", () => retirer(id));
    container.appendChild(div);
  });
  document.getElementById("deck-count").textContent = total();
  localStorage.setItem("hazbin-deck", JSON.stringify(deck));
}

document.getElementById("viderDeck").addEventListener("click", () => {
  if (total() && confirm("Vider tout le deck ?")) { deck = {}; afficherDeck(); }
});

document.getElementById("exportDeck").addEventListener("click", () => {
  const txt = Object.entries(deck).map(([id, q]) => `${q} ${id}`).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([txt], { type: "text/plain" }));
  a.download = "deck.txt";
  a.click();
});

document.getElementById("importDeck").addEventListener("change", e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    deck = {};
    let somme = 0;
    reader.result.split("\n").forEach(ligne => {
      const [q, id] = ligne.trim().split(/\s+/);
      const qty = Math.min(parseInt(q), MAX_COPIES);
      if (!parId[id] || !qty || qty < 1) return;
      const ok = Math.min(qty, MAX_DECK - somme);
      if (ok > 0) { deck[id] = ok; somme += ok; }
    });
    afficherDeck();
    e.target.value = "";
  };
  reader.readAsText(file);
});
