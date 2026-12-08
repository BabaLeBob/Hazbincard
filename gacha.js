barreNav("gacha.html");
const $ = id => document.getElementById(id);
const RAR = ["C", "L", "R", "SR", "SEC"];
const DEF = {
  chance_rare: 3,
  raretes: { C: 50, L: 10, R: 25, SR: 10, SEC: 5 },
  recompenses: [{ titre: "Leader Alternative", message: "Félicitations ! Tu as obtenu une alternative de ton choix pour ton Leader. Envoie un MP à Flyse sur Discord pour la récupérer.", image: "", poids: 1 }]
};
const DELAI = 3 * 3600 * 1000;                       // 1 coffre toutes les 3 heures
const CLE_T = "hazbin-gacha-dernier", CLE_A = "hazbin-gacha-admin", CLE_L = "hazbin-gacha-tirage";
const hash = s => { let h = 5381; for (const ch of s) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0; return h; };
const CODE_HASH = 207073152;
const VERSION = "gacha v3";
let conf = DEF, pool = {}, parId = {}, vide = true, occupe = false, nbOuvertures = 0, rareCourante = null;

const garder = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const lireBrut = k => { try { return localStorage.getItem(k); } catch { return null; } };
const estAdmin = () => lireBrut(CLE_A) === "1";
const attente = () => estAdmin() ? 0 : Math.max(0, (+lireBrut(CLE_T) || 0) + DELAI - Date.now());
const lire = k => { try { return JSON.parse(lireBrut(k)); } catch { return null; } };
const fmt = ms => { const t = Math.ceil(ms / 1000), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return `${h} h ${String(m).padStart(2, "0")} min ${String(s).padStart(2, "0")} s`; };

function majBouton() {
  const ms = attente();
  $("ouvrir").disabled = $("coffre").disabled = vide || occupe || ms > 0;
  $("cd").textContent = ms > 0 ? "⏳ Prochain coffre dans " + fmt(ms) : (estAdmin() ? "🔓 Mode admin actif : coffres illimités (clique sur le « · » en bas de page pour le désactiver)" : "");
}

async function init() {
  let cartes = [], erreur = "";
  try { cartes = (await chargerCartes()).filter(c => c.image); }
  catch { erreur = "Impossible de charger cartes.json. Ouvre le site via Live Server ou localhost (pas en double-cliquant sur le fichier)."; }
  try { const r = await fetch("gacha.json?t=" + Date.now()); if (r.ok) conf = { ...DEF, ...(await r.json()) }; } catch {}
  conf.raretes = { ...DEF.raretes, ...(conf.raretes || {}) };
  cartes.forEach(c => parId[c.id] = c);
  RAR.forEach(r => pool[r] = cartes.filter(c => String(c.rarete || "").trim().toUpperCase() === r));
  const dispo = RAR.filter(r => pool[r].length && +conf.raretes[r] > 0);
  if (!dispo.length) {
    $("aide").innerHTML = `<span class="g-err">${esc(erreur || "Aucune carte avec une rareté C, L, R, SR ou SEC (et une image) n'a été trouvée.")}</span>`;
    majBouton();
    return;
  }
  vide = false;
  $("aide").textContent = `3 cartes par coffre · 1 coffre toutes les 3 heures · ${+conf.chance_rare || 0} % de chance d'obtenir une récompense spéciale`;
  const total = dispo.reduce((s, r) => s + +conf.raretes[r], 0);
  const pct = x => x.toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + " %";
  $("table").innerHTML = RAR.map(r => {
    const ok = dispo.includes(r), p = ok ? +conf.raretes[r] / total * 100 : 0;
    return `<div class="bh"><span>${r}</span><span class="bb"><i style="width:${p}%"></i></span><b style="text-align:left">${pct(p)} · ${pool[r].length} carte${pool[r].length > 1 ? "s" : ""}</b></div>`;
  }).join("");
  // Pendant l'attente, on réaffiche le dernier coffre (pour ne pas perdre une récompense spéciale)
  const dernier = lire(CLE_L);
  if (attente() > 0 && dernier?.cartes) {
    const items = dernier.cartes.map(x => ({ r: x.r, c: parId[x.id] })).filter(x => x.c);
    if (items.length) { dessiner(items, true); rareCourante = dernier.rare || null; $("revoir").hidden = !rareCourante; }
  }
  majBouton();
}

function tirerPondere(items, poids) {
  const total = items.reduce((s, x) => s + poids(x), 0);
  let n = Math.random() * total;
  for (const x of items) { n -= poids(x); if (n < 0) return x; }
  return items[items.length - 1];
}
const tirerCarte = () => {
  const dispo = RAR.filter(r => pool[r].length && +conf.raretes[r] > 0);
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
$("revoir").onclick = () => rareCourante && afficherRare(rareCourante);

function dessiner(items, revele) {
  $("cartes").innerHTML = items.map(({ r, c }) => `
    <div class="g-carte r-${r}${revele ? " vue" : ""}"><div class="g-in">
      <div class="g-face g-dos">❓</div>
      <div class="g-face g-av"><img src="${esc(c.image)}" alt="${esc(c.nom)}"><span class="g-r">${r}</span><div class="g-etiq">${esc(c.nom)}</div></div>
    </div></div>`).join("");
}

async function ouvrir() {
  if (occupe || vide || attente() > 0) return;
  occupe = true;
  $("revoir").hidden = true; $("tout").hidden = true; rareCourante = null;
  $("cartes").innerHTML = "";
  const tirage = [tirerCarte(), tirerCarte(), tirerCarte()];
  const rare = tirerRare();
  // le délai démarre dès l'ouverture, et le tirage est mémorisé (rechargement de page sans perte)
  garder(CLE_T, String(Date.now()));
  garder(CLE_L, JSON.stringify({ cartes: tirage.map(x => ({ r: x.r, id: x.c.id })), rare }));
  majBouton();
  const coffre = $("coffre");
  coffre.classList.remove("shake"); void coffre.offsetWidth; coffre.classList.add("shake");
  await new Promise(r => setTimeout(r, 650));
  dessiner(tirage, false);
  const els = [...document.querySelectorAll(".g-carte")];
  const revele = () => {
    els.forEach(e => e.classList.add("vue"));
    $("tout").hidden = true;
    if (rare) { rareCourante = rare; $("revoir").hidden = false; setTimeout(() => afficherRare(rare), 900); }
    occupe = false; majBouton();
  };
  els.forEach(el => el.onclick = revele);
  $("tout").hidden = false;
  $("tout").onclick = revele;
  nbOuvertures++;
  $("nb").textContent = `${VERSION} · ${nbOuvertures} coffre${nbOuvertures > 1 ? "s" : ""} ouvert${nbOuvertures > 1 ? "s" : ""} cette session`;
}

/* ===== Code admin caché (en bas de page) ===== */
$("secret").onclick = e => {
  e.preventDefault();
  if (estAdmin()) {
    if (confirm("Désactiver le mode admin ?")) { garder(CLE_A, "0"); majBouton(); }
    return;
  }
  $("zoneCode").hidden = !$("zoneCode").hidden;
  if (!$("zoneCode").hidden) $("code").focus();
};
const valider = () => {
  const v = $("code").value.trim();
  $("code").value = "";
  if (hash(v) === CODE_HASH) { garder(CLE_A, "1"); $("zoneCode").hidden = true; majBouton(); }
  else { $("code").placeholder = "Code incorrect"; }
};
$("okCode").onclick = valider;
$("code").addEventListener("keydown", e => { if (e.key === "Enter") valider(); });

$("ouvrir").onclick = $("coffre").onclick = ouvrir;
$("nb").textContent = VERSION;
setInterval(majBouton, 1000);
init();
