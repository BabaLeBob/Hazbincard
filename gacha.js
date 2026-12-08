barreNav("gacha.html");
const $ = id => document.getElementById(id);
const RAR = ["C", "L", "R", "SR", "SEC"];
const DEF = {
  chance_rare: 3,
  raretes: { C: 50, L: 10, R: 25, SR: 10, SEC: 5 },
  recompenses: [{ titre: "Leader Alternative", message: "Félicitations ! Tu as obtenu une alternative de ton choix pour ton Leader. Envoie un MP à Flyse sur Discord pour la récupérer.", image: "", poids: 1 }]
};
let conf = DEF, pool = {}, occupe = false, nbOuvertures = 0;

async function init() {
  let cartes = [], erreur = "";
  try { cartes = (await chargerCartes()).filter(c => c.image); }
  catch { erreur = "Impossible de charger cartes.json. Ouvre le site via Live Server ou localhost (pas en double-cliquant sur le fichier)."; }
  try { const r = await fetch("gacha.json?t=" + Date.now()); if (r.ok) conf = { ...DEF, ...(await r.json()) }; } catch {}
  conf.raretes = { ...DEF.raretes, ...(conf.raretes || {}) };
  RAR.forEach(r => pool[r] = cartes.filter(c => String(c.rarete || "").trim().toUpperCase() === r));
  const dispo = RAR.filter(r => pool[r].length && +conf.raretes[r] > 0);
  if (!dispo.length) {
    $("aide").innerHTML = `<span class="g-err">${esc(erreur || "Aucune carte avec une rareté C, L, R, SR ou SEC (et une image) n'a été trouvée.")}</span>`;
    $("ouvrir").disabled = $("coffre").disabled = true;
    return;
  }
  $("aide").textContent = `3 cartes par coffre · ${+conf.chance_rare || 0} % de chance d'obtenir une récompense spéciale`;
  const total = dispo.reduce((s, r) => s + +conf.raretes[r], 0);
  const pct = x => x.toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + " %";
  $("table").innerHTML = RAR.map(r => {
    const ok = dispo.includes(r), p = ok ? +conf.raretes[r] / total * 100 : 0;
    return `<div class="bh"><span>${r}</span><span class="bb"><i style="width:${p}%"></i></span><b style="text-align:left">${pct(p)} · ${pool[r].length} carte${pool[r].length > 1 ? "s" : ""}</b></div>`;
  }).join("");
}

function tirerPondere(items, poids) {
  const total = items.reduce((s, x) => s + poids(x), 0);
  let n = Math.random() * total;
  for (const x of items) { n -= poids(x); if (n < 0) return x; }
  return items[items.length - 1];
}
const tirerCarte = () => {
  const dispo = RAR.filter(r => pool[r].length && +(conf.raretes?.[r]) > 0);
  const r = tirerPondere(dispo, r => +conf.raretes[r]);
  return { r, c: pool[r][Math.floor(Math.random() * pool[r].length)] };
};
const tirerRare = () => {
  const l = (conf.recompenses || []).filter(x => x.titre || x.message || x.image);
  if (!l.length || Math.random() * 100 >= (+conf.chance_rare || 0)) return null;
  return tirerPondere(l, x => Math.max(+x.poids || 1, 0.0001));
};

function afficherRare(x) {
  $("rTitre").textContent = x.titre || "Récompense spéciale !";
  $("rMsg").textContent = x.message || "";
  const img = $("rImg");
  img.hidden = !x.image;
  if (x.image) img.src = x.image;
  $("modal").classList.remove("hidden");
}
const fermer = () => $("modal").classList.add("hidden");
$("close").onclick = fermer;
$("modal").onclick = e => { if (e.target === $("modal")) fermer(); };
document.addEventListener("keydown", e => { if (e.key === "Escape") fermer(); });

async function ouvrir() {
  if (occupe) return;
  occupe = true;
  $("ouvrir").disabled = true;
  $("tout").hidden = true;
  $("cartes").innerHTML = "";
  const coffre = $("coffre");
  coffre.classList.remove("shake"); void coffre.offsetWidth; coffre.classList.add("shake");
  const tirage = [tirerCarte(), tirerCarte(), tirerCarte()];
  const rare = tirerRare();
  await new Promise(r => setTimeout(r, 650));
  $("cartes").innerHTML = tirage.map(({ r, c }) => `
    <div class="g-carte r-${r}"><div class="g-in">
      <div class="g-face g-dos">❓</div>
      <div class="g-face g-av"><img src="${esc(c.image)}" alt="${esc(c.nom)}"><span class="g-r">${r}</span><div class="g-etiq">${esc(c.nom)}</div></div>
    </div></div>`).join("");
  const els = [...document.querySelectorAll(".g-carte")];
  els.forEach(el => el.onclick = () => revele());
  const revele = () => {
    els.forEach(e => e.classList.add("vue"));
    $("tout").hidden = true;
    if (rare) setTimeout(() => afficherRare(rare), 900);
    occupe = false; $("ouvrir").disabled = false;
  };
  $("tout").hidden = false;
  $("tout").onclick = revele;
  nbOuvertures++;
  $("nb").textContent = `${nbOuvertures} coffre${nbOuvertures > 1 ? "s" : ""} ouvert${nbOuvertures > 1 ? "s" : ""} cette session`;
  occupe = true; $("ouvrir").disabled = true;
}

$("ouvrir").onclick = $("coffre").onclick = ouvrir;
init();
