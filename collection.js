barreNav("collection.html");
let avecVariantes = [], toutes = [];
const $ = id => document.getElementById(id);

chargerCartes().then(cartes => {
  avecVariantes = cartes.filter(c => (c.variantes || []).some(v => v.image));
  initFiltres(avecVariantes, afficher);
  afficher();
});
$("vue").onchange = afficher;

const variantesDe = c => c.variantes.filter(v => v.image);

function progres() {
  const poss = lireCollection();
  const tous = avecVariantes.flatMap(c => variantesDe(c));
  const n = tous.filter(v => poss.has(v.image)).length, p = tous.length ? Math.round(n / tous.length * 100) : 0;
  $("barre").style.width = p + "%";
  $("progTxt").textContent = `${n} / ${tous.length} variantes débloquées (${p}%)`;
}

function afficher() {
  const poss = lireCollection(), vue = $("vue").value;
  const items = appliquerFiltres(avecVariantes).flatMap(c => variantesDe(c).map(v => ({ c, v })))
    .filter(({ v }) => !vue || (vue === "oui") === poss.has(v.image));
  progres();
  if (!items.length) { $("liste").innerHTML = `<div class="vide">Aucune variante à afficher.</div>`; return; }
  listeProgressive($("liste"), items, ({ c, v }) => {
    const div = document.createElement("div");
    const maj = () => {
      const o = lireCollection().has(v.image);
      div.className = "carte " + (o ? "possede" : "verrouille");
      div.querySelector(".etat").textContent = o ? "✔ Débloquée" : "🔒 À débloquer";
    };
    div.innerHTML = `<img loading="lazy" src="${esc(v.image)}" alt=""><div class="nom">${esc(c.nom)}</div><div class="infos">${esc(v.sous_titre || "")}</div><div class="etat"></div>`;
    maj();
    div.onclick = () => { definirVariante(v.image, !lireCollection().has(v.image)); maj(); progres(); };
    return div;
  });
}

$("exp").onclick = () => telecharger(new Blob([JSON.stringify([...lireCollection()])], { type: "application/json" }), "collection.json");
$("imp").onchange = e => {
  const f = e.target.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try { const a = JSON.parse(r.result); if (!Array.isArray(a)) throw 0; localStorage.setItem("hazbin-collection", JSON.stringify(a)); afficher(); }
    catch { alert("Fichier invalide"); }
    e.target.value = "";
  };
  r.readAsText(f);
};
