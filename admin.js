barreNav("admin.html");
const chipsFam = c => (c.familles || []).map((f, i) => `<span class="chip">${esc(f)}<button data-fam-del="${i}" title="Retirer">✕</button></span>`).join("") || `<span class="aucune">aucune</span>`;
const majFam = () => $("#dl-fam").innerHTML = trier(new Set(cartes.flatMap(c => c.familles || []))).map(f => `<option value="${esc(f)}">`).join("");
const $ = s => document.querySelector(s);
let dir, imgDir, cartes = [];
const urls = {};

function statut(msg, ok) { const s = $("#statut"); s.textContent = msg; s.className = "statut" + (ok ? " ok" : ""); }

if (!window.showDirectoryPicker) {
  $("#open").disabled = true;
  statut("Ton navigateur ne gère pas l'accès aux dossiers. Utilise Chrome ou Edge.");
}

$("#open").onclick = async () => {
  try { dir = await showDirectoryPicker({ mode: "readwrite" }); } catch { return; }
  try { cartes = JSON.parse(await (await (await dir.getFileHandle("cartes.json")).getFile()).text()); }
  catch { cartes = []; }
  cartes.forEach(c => { c.serie = c.serie || "Série 1"; c.couleurs = (c.couleurs || []).map(x => x.toLowerCase()); });
  imgDir = await dir.getDirectoryHandle("images", { create: true });
  $("#editeur").hidden = false;
  statut(`Dossier « ${dir.name} » connecté. Chaque modification est enregistrée automatiquement.`, true);
  render();
};

const complete = c => c.type_carte && (defini(c.cout) || norm(c.type_carte) === "leader") && (c.familles || []).length;
function majProgres() {
  const n = cartes.filter(complete).length, p = cartes.length ? Math.round(n / cartes.length * 100) : 0;
  $("#barre").style.width = p + "%";
  $("#progTxt").textContent = `${n}/${cartes.length} cartes complètes (${p}%) — type, coût et famille renseignés`;
}
async function sauver() {
  majProgres();
  if (!dir) return;
  try {
    const w = await (await dir.getFileHandle("cartes.json", { create: true })).createWritable();
    await w.write(JSON.stringify(cartes, null, 2));
    await w.close();
    statut("Enregistré à " + new Date().toLocaleTimeString("fr-FR"), true);
  } catch (e) { statut("Erreur d'enregistrement : " + e.message); }
}

/* Copie l'image dans images/ et renvoie le chemin à stocker */
async function copierImage(file) {
  let nom = file.name;
  try {
    const ex = await (await imgDir.getFileHandle(nom)).getFile();
    if (ex.size !== file.size) nom = Date.now() + "-" + nom; // nom déjà pris par une autre image
    else return "images/" + nom;
  } catch {}
  const w = await (await imgDir.getFileHandle(nom, { create: true })).createWritable();
  await w.write(file);
  await w.close();
  delete urls["images/" + nom];
  return "images/" + nom;
}

async function apercu(chemin) {
  if (urls[chemin]) return urls[chemin];
  try {
    const f = await (await imgDir.getFileHandle(chemin.split("/").pop())).getFile();
    return (urls[chemin] = URL.createObjectURL(f));
  } catch { return null; }
}

function nomDepuisFichier(n) {
  return n.replace(/\.[^.]+$/, "").replace(/\d+$/, "").replace(/([a-zà-ÿ])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim();
}

async function nouvellesCartes(files) {
  const imgs = [...files].filter(f => f.type.startsWith("image/"));
  let id = Math.max(0, ...cartes.map(c => c.id)) + 1;
  for (const f of imgs) {
    cartes.push({ id: id++, nom: nomDepuisFichier(f.name), serie: $("#serieDefaut").value.trim() || "Série 1", couleurs: [], image: await copierImage(f) });
  }
  await sauver();
  render();
}

function render() {
  const q = $("#recherche").value.toLowerCase();
  const liste = [...cartes].sort((a, b) => b.id - a.id).filter(c => c.nom.toLowerCase().includes(q) && (!$("#incompletes").checked || !complete(c)));
  $("#compteur").textContent = `${liste.length} / ${cartes.length} cartes`;
  const dl = (id, base, champ) => $(id).innerHTML = [...new Set([...base, ...cartes.map(c => c[champ]).filter(Boolean)])].map(x => `<option value="${esc(x)}">`).join("");
  majProgres(); majFam();
  dl("#dl-type", SUGG.type_carte, "type_carte"); dl("#dl-attr", SUGG.attribut, "attribut"); dl("#dl-rar", SUGG.rarete, "rarete");
  $("#series").innerHTML = listeSeries(cartes).map(s => `<option value="${esc(s)}">`).join("");
  $("#grille").innerHTML = liste.map(c => `
    <div class="edit" data-id="${c.id}">
      <div class="thumb" data-img="${esc(c.image || "")}">Glisse une image ici</div>
      <input class="champ" data-f="nom" value="${esc(c.nom)}" placeholder="Nom de la carte">
      <input class="champ" data-f="serie" list="series" value="${esc(c.serie)}" placeholder="Série">
      <div class="chk">${COULEURS.map(x => `<label><input type="checkbox" data-c="${x}" ${c.couleurs.includes(x) ? "checked" : ""}><span class="couleur ${x}">${x}</span></label>`).join("")}</div>
      <details class="det-ed" open><summary>Caractéristiques${c.type_carte ? " · " + esc(c.type_carte) : " ⚠ à compléter"}</summary>
        <div class="grille2"><label class="lab">Type de carte<input class="champ" data-f="type_carte" list="dl-type" value="${esc(c.type_carte || "")}"></label><label class="lab">Coût<input class="champ" type="number" min="0" data-n data-f="cout" value="${c.cout ?? ""}"></label><label class="lab">Puissance<input class="champ" type="number" min="0" data-n data-f="puissance" value="${c.puissance ?? ""}"></label><label class="lab">Contre<input class="champ" type="number" min="0" data-n data-f="contre" value="${c.contre ?? ""}"></label><label class="lab">Vie (leader)<input class="champ" type="number" min="0" data-n data-f="vie" value="${c.vie ?? ""}"></label><label class="lab">Attribut<input class="champ" data-f="attribut" list="dl-attr" value="${esc(c.attribut || "")}"></label><label class="lab">Rareté<input class="champ" data-f="rarete" list="dl-rar" value="${esc(c.rarete || "")}"></label></div>
        <div class="lab">Familles<div class="fam-chips">${chipsFam(c)}</div>
          <input class="champ" data-fam-add list="dl-fam" placeholder="Choisir dans la liste ou taper, puis Entrée"></div>
      </details>
      <input class="champ" data-f="image" value="${esc(c.image || "")}" placeholder="Chemin de l'image (ex. images/Vox1.png)">
      <input class="champ" data-f="sous_titre" value="${esc(c.sous_titre || "")}" placeholder="Sous-titre de l'image principale (optionnel)">
      <div class="variantes">${(c.variantes || []).map((v, i) => `
        <div class="var" data-v="${i}">
          <div class="thumb" data-img="${esc(v.image || "")}">Glisse une image ici</div>
          <input class="champ" data-vf="image" value="${esc(v.image || "")}" placeholder="Chemin de l'image">
          <input class="champ" data-vf="sous_titre" value="${esc(v.sous_titre || "")}" placeholder="Sous-titre de la variante">
          <button class="sec" data-delv>Retirer cette variante</button>
        </div>`).join("")}
        <div class="thumb addv">+ Ajouter une variante<br>(clique ou glisse une ou plusieurs images)</div>
      </div>
      <div class="bas"><span>n°${c.id}</span><button class="sec" data-del>Supprimer</button></div>
    </div>`).join("");
  document.querySelectorAll(".thumb").forEach(async t => {
    if (!t.dataset.img) return;
    const u = await apercu(t.dataset.img);
    t.innerHTML = u ? `<img src="${u}">` : "Image introuvable";
  });
}

const carteDe = el => cartes.find(c => c.id == el.closest(".edit").dataset.id);

$("#grille").addEventListener("input", e => {
  const c = carteDe(e.target);
  if (e.target.dataset.f) {
    const f = e.target.dataset.f, v = e.target.value;
    if (e.target.dataset.n !== undefined) { if (v === "") delete c[f]; else c[f] = Number(v); }
    else if (f === "familles") { const l = v.split(",").map(x => x.trim()).filter(Boolean); if (l.length) c.familles = l; else delete c.familles; }
    else if (v === "" && !["nom", "serie", "image", "sous_titre"].includes(f)) delete c[f];
    else c[f] = v;
  }
  if (e.target.dataset.vf) c.variantes[e.target.closest(".var").dataset.v][e.target.dataset.vf] = e.target.value;
  if (e.target.dataset.c) c.couleurs = [...e.target.closest(".chk").querySelectorAll("input:checked")].map(i => i.dataset.c);
  clearTimeout(sauver.t); sauver.t = setTimeout(sauver, 400);
});

$("#grille").addEventListener("change", async e => {
  if (e.target.hasAttribute("data-fam-add")) {
    const c = carteDe(e.target), v = e.target.value.trim();
    e.target.value = "";
    if (!v) return;
    const nom = cartes.flatMap(x => x.familles || []).find(f => norm(f) === norm(v)) || v;
    c.familles = c.familles || [];
    if (!c.familles.some(f => norm(f) === norm(nom))) c.familles.push(nom);
    e.target.closest(".lab").querySelector(".fam-chips").innerHTML = chipsFam(c);
    majFam(); sauver();
    return;
  }
  const estVar = e.target.dataset.vf === "image";
  if (e.target.dataset.f !== "image" && !estVar) return;
  const c = carteDe(e.target);
  const chemin = e.target.value.trim();
  let t;
  if (estVar) { c.variantes[e.target.closest(".var").dataset.v].image = chemin; t = e.target.closest(".var").querySelector(".thumb"); }
  else { c.image = chemin; t = e.target.closest(".edit").querySelector(".thumb"); }
  const u = chemin && await apercu(chemin);
  t.dataset.img = chemin;
  t.innerHTML = u ? `<img src="${u}">` : "Image introuvable";
  sauver();
});

$("#grille").addEventListener("click", async e => {
  const c0 = e.target.closest(".edit") && carteDe(e.target);
  if (e.target.hasAttribute("data-fam-del")) {
    c0.familles.splice(+e.target.dataset.famDel, 1);
    if (!c0.familles.length) delete c0.familles;
    e.target.closest(".lab").querySelector(".fam-chips").innerHTML = chipsFam(c0);
    majFam(); sauver();
    return;
  }
  if (e.target.closest(".addv")) { (c0.variantes ||= []).push({ image: "", sous_titre: "" }); await sauver(); return render(); }
  if (e.target.hasAttribute("data-delv")) { c0.variantes.splice(e.target.closest(".var").dataset.v, 1); await sauver(); return render(); }
  if (!e.target.hasAttribute("data-del")) return;
  const c = carteDe(e.target);
  if (!confirm(`Supprimer « ${c.nom} » ? (l'image reste dans le dossier)`)) return;
  cartes = cartes.filter(x => x !== c);
  await sauver(); render();
});

/* Dépôt d'une image sur une carte existante = remplace son image */
const grille = $("#grille");
grille.addEventListener("dragover", e => { const t = e.target.closest(".thumb"); if (t) { e.preventDefault(); t.classList.add("over"); } });
grille.addEventListener("dragleave", e => e.target.closest(".thumb")?.classList.remove("over"));
grille.addEventListener("drop", async e => {
  const t = e.target.closest(".thumb");
  if (!t) return;
  e.preventDefault();
  const fs = [...e.dataTransfer.files].filter(f => f.type.startsWith("image/"));
  if (!fs.length) return;
  const c = carteDe(t);
  if (t.classList.contains("addv")) {
    for (const f of fs) (c.variantes ||= []).push({ image: await copierImage(f), sous_titre: "" });
  } else if (t.closest(".var")) {
    c.variantes[t.closest(".var").dataset.v].image = await copierImage(fs[0]);
  } else c.image = await copierImage(fs[0]);
  await sauver(); render();
});

/* Zone de dépôt pour créer de nouvelles cartes */
const drop = $("#drop");
drop.onclick = () => $("#fichiers").click();
$("#fichiers").onchange = e => { nouvellesCartes(e.target.files); e.target.value = ""; };
drop.addEventListener("dragover", e => { e.preventDefault(); drop.classList.add("over"); });
drop.addEventListener("dragleave", () => drop.classList.remove("over"));
drop.addEventListener("drop", e => { e.preventDefault(); drop.classList.remove("over"); nouvellesCartes(e.dataTransfer.files); });
document.addEventListener("dragover", e => e.preventDefault());
document.addEventListener("drop", e => e.preventDefault());

$("#recherche").addEventListener("input", render);
$("#incompletes").addEventListener("change", render);

$("#dl").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(cartes, null, 2)], { type: "application/json" }));
  a.download = "cartes.json";
  a.click();
};
