barreNav("admin.html");
const $ = s => document.querySelector(s);
const RAR = ["C", "L", "R", "SR", "SEC"];
const DEF = {
  chance_rare: 3,
  raretes: { C: 50, L: 10, R: 25, SR: 10, SEC: 5 },
  recompenses: [{ titre: "Leader Alternative", message: "Félicitations ! Tu as obtenu une alternative de ton choix pour ton Leader. Envoie un MP à Flyse sur Discord pour la récupérer.", image: "", poids: 1 }]
};
let dir, imgDir, conf = JSON.parse(JSON.stringify(DEF)), cible = null;
const urls = {};

function statut(msg, ok) { const s = $("#statut"); s.textContent = msg; s.className = "statut" + (ok ? " ok" : ""); }

if (!window.showDirectoryPicker) {
  $("#open").disabled = true;
  statut("Ton navigateur ne gère pas l'accès aux dossiers. Utilise Chrome ou Edge.");
}

$("#open").onclick = async () => {
  try { dir = await showDirectoryPicker({ mode: "readwrite" }); } catch { return; }
  try {
    const j = JSON.parse(await (await (await dir.getFileHandle("gacha.json")).getFile()).text());
    conf = { ...JSON.parse(JSON.stringify(DEF)), ...j };
  } catch { conf = JSON.parse(JSON.stringify(DEF)); }
  conf.raretes = { ...DEF.raretes, ...(conf.raretes || {}) };
  conf.recompenses = conf.recompenses || [];
  imgDir = await dir.getDirectoryHandle("images", { create: true });
  $("#editeur").hidden = false;
  statut(`Dossier « ${dir.name} » connecté. Chaque modification est enregistrée automatiquement.`, true);
  render();
};

async function sauver() {
  if (!dir) { statut("Dossier non connecté : clique sur « Télécharger gacha.json » puis remplace le fichier dans ton site."); return; }
  try {
    const w = await (await dir.getFileHandle("gacha.json", { create: true })).createWritable();
    await w.write(JSON.stringify(conf, null, 2));
    await w.close();
    statut("Enregistré à " + new Date().toLocaleTimeString("fr-FR"), true);
  } catch (e) { statut("Erreur d'enregistrement : " + e.message); }
}
const sauverPlusTard = () => { clearTimeout(sauverPlusTard.t); sauverPlusTard.t = setTimeout(sauver, 400); };

async function copierImage(file) {
  if (!imgDir) { alert("Ouvre d'abord le dossier du site pour ajouter une image."); return ""; }
  let nom = file.name;
  try {
    const ex = await (await imgDir.getFileHandle(nom)).getFile();
    if (ex.size !== file.size) nom = Date.now() + "-" + nom;
    else return "images/" + nom;
  } catch {}
  const w = await (await imgDir.getFileHandle(nom, { create: true })).createWritable();
  await w.write(file);
  await w.close();
  delete urls["images/" + nom];
  return "images/" + nom;
}

async function apercu(chemin) {
  if (!imgDir) return chemin;
  if (urls[chemin]) return urls[chemin];
  try {
    const f = await (await imgDir.getFileHandle(chemin.split("/").pop())).getFile();
    return (urls[chemin] = URL.createObjectURL(f));
  } catch { return null; }
}

const pct = x => x.toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " %";
function majPct() {
  const tot = RAR.reduce((a, r) => a + Math.max(+conf.raretes[r] || 0, 0), 0);
  $("#pctRar").textContent = tot ? "Chances par carte tirée : " + RAR.map(r => `${r} ${pct((+conf.raretes[r] || 0) / tot * 100)}`).join(" · ") : "Tous les poids sont à 0 : aucune carte ne peut tomber.";
  const tp = conf.recompenses.reduce((a, x) => a + Math.max(+x.poids || 0, 0), 0);
  document.querySelectorAll(".edit").forEach((el, i) => {
    const x = conf.recompenses[i], b = el.querySelector("[data-pr]");
    if (b && x) b.textContent = tp ? pct((+conf.chance_rare || 0) * (+x.poids || 0) / tp) + " par coffre" : "";
  });
}
function render() {
  $("#chance").value = conf.chance_rare ?? 0;
  $("#raretes").innerHTML = RAR.map(r => `<label class="f">Poids ${r}<input type="number" class="champ" min="0" step="1" data-r="${r}" value="${conf.raretes[r] ?? 0}" style="width:80px"></label>`).join("");
  $("#grille").innerHTML = conf.recompenses.map((x, i) => `
    <div class="edit" data-i="${i}">
      <div class="thumb" data-img="${esc(x.image || "")}">Clique ou glisse une image ici (facultatif)</div>
      <input class="champ" data-f="titre" value="${esc(x.titre || "")}" placeholder="Titre (ex. Leader Alternative)">
      <textarea class="champ" data-f="message" rows="4" placeholder="Message affiché au joueur">${esc(x.message || "")}</textarea>
      <input class="champ" data-f="image" value="${esc(x.image || "")}" placeholder="Chemin de l'image (ex. images/alt.png)">
      <label class="lab">Poids de cette récompense<input class="champ" type="number" min="0" step="1" data-f="poids" value="${x.poids ?? 1}"></label>
      <div class="bas"><span>n°${i + 1} · <b data-pr></b></span><span><button class="sec" data-rm-img>Retirer l'image</button> <button class="sec" data-del>Supprimer</button></span></div>
    </div>`).join("") || `<div class="vide">Aucune récompense spéciale. Ajoutes-en une ci-dessous.</div>`;
  majPct();
  document.querySelectorAll(".thumb").forEach(async t => {
    if (!t.dataset.img) return;
    const u = await apercu(t.dataset.img);
    t.innerHTML = u ? `<img src="${u}">` : "Image introuvable";
  });
}

$("#chance").addEventListener("input", e => { conf.chance_rare = Number(e.target.value) || 0; majPct(); sauverPlusTard(); });
$("#raretes").addEventListener("input", e => {
  if (!e.target.dataset.r) return;
  conf.raretes[e.target.dataset.r] = Number(e.target.value) || 0; majPct(); sauverPlusTard();
});

const recDe = el => conf.recompenses[+el.closest(".edit").dataset.i];

$("#grille").addEventListener("input", e => {
  const f = e.target.dataset.f;
  if (!f) return;
  recDe(e.target)[f] = f === "poids" ? (Number(e.target.value) || 0) : e.target.value;
  majPct(); sauverPlusTard();
});

$("#grille").addEventListener("change", async e => {
  if (e.target.dataset.f !== "image") return;
  const chemin = e.target.value.trim();
  const t = e.target.closest(".edit").querySelector(".thumb");
  const u = chemin && await apercu(chemin);
  t.dataset.img = chemin;
  t.innerHTML = u ? `<img src="${u}">` : (chemin ? "Image introuvable" : "Clique ou glisse une image ici (facultatif)");
  sauver();
});

$("#grille").addEventListener("click", async e => {
  const bloc = e.target.closest(".edit");
  if (e.target.closest(".thumb") && bloc) { cible = recDe(e.target); $("#fichier").click(); return; }
  if (!bloc) return;
  if (e.target.hasAttribute("data-rm-img")) { recDe(e.target).image = ""; await sauver(); return render(); }
  if (e.target.hasAttribute("data-del")) {
    const x = recDe(e.target);
    if (!confirm(`Supprimer « ${x.titre || "cette récompense"} » ?`)) return;
    conf.recompenses = conf.recompenses.filter(r => r !== x);
    await sauver(); render();
  }
});

$("#fichier").onchange = async e => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f || !cible) return;
  const ch = await copierImage(f);
  if (ch) cible.image = ch;
  cible = null;
  await sauver(); render();
};

$("#add").onclick = async () => {
  conf.recompenses.push({ titre: "", message: "", image: "", poids: 1 });
  await sauver(); render();
};

/* Glisser-déposer d'une image sur une récompense */
const grille = $("#grille");
grille.addEventListener("dragover", e => { const t = e.target.closest(".thumb"); if (t) { e.preventDefault(); t.classList.add("over"); } });
grille.addEventListener("dragleave", e => e.target.closest(".thumb")?.classList.remove("over"));
grille.addEventListener("drop", async e => {
  const t = e.target.closest(".thumb");
  if (!t) return;
  e.preventDefault();
  const f = [...e.dataTransfer.files].find(x => x.type.startsWith("image/"));
  if (!f) return;
  const ch = await copierImage(f);
  if (ch) recDe(t).image = ch;
  await sauver(); render();
});
document.addEventListener("dragover", e => e.preventDefault());
document.addEventListener("drop", e => e.preventDefault());

(async () => {
  try { const r = await fetch("gacha.json?t=" + Date.now()); if (r.ok) conf = { ...conf, ...(await r.json()) }; } catch {}
  conf.raretes = { ...DEF.raretes, ...(conf.raretes || {}) };
  conf.recompenses = conf.recompenses || [];
  render();
})();

$("#dl").onclick = () => telecharger(new Blob([JSON.stringify(conf, null, 2)], { type: "application/json" }), "gacha.json");
