barreNav("admin.html");
const $ = s => document.querySelector(s);
let dir, cartes = [], data = { version: 1, cartes: {} }, sel = null;
const STATUTS = { "": "Pas encore traitée", fait: "Effets saisis", vanille: "Aucun effet (carte vanille)", a_revoir: "À revoir" };
const ICONES = { fait: "✔", vanille: "○", a_revoir: "⚠", "": "·" };
const get = (o, k) => k.reduce((a, x) => a[x], o);
const E = () => (data.cartes[sel] ||= { statut: "", mots_cles: [], effets: [], note: "" });
const carte = id => cartes.find(c => c.id == id);
const statut = (m, ok) => { const s = $("#statut"); s.textContent = m; s.className = "statut" + (ok ? " ok" : ""); };

/* ===== chargement / enregistrement ===== */
async function demarrer(c, d) {
  cartes = c.map(x => ({ ...x, familles: x.familles || [], couleurs: x.couleurs || [] }));
  data = d && d.cartes ? d : { version: 1, cartes: {} };
  $("#dl-famille").innerHTML = [...new Set(cartes.flatMap(x => x.familles))].map(f => `<option value="${esc(f)}">`).join("");
  $("#dl-nom").innerHTML = [...new Set(cartes.map(x => x.nom))].map(f => `<option value="${esc(f)}">`).join("");
  $("#ed").hidden = false; liste();
}
const lire = async (h, nom) => JSON.parse(await (await (await h.getFileHandle(nom)).getFile()).text());
$("#open").onclick = async () => {
  try { dir = await showDirectoryPicker({ mode: "readwrite" }); } catch { return; }
  let c, d; try { c = await lire(dir, "cartes.json"); } catch { return statut("cartes.json introuvable dans ce dossier."); }
  try { d = await lire(dir, "effets.json"); } catch {}
  await demarrer(c, d); statut(`Dossier « ${dir.name} » connecté : tout est enregistré automatiquement.`, true);
};
if (!window.showDirectoryPicker) {
  $("#open").disabled = true;
  fetch("cartes.json").then(r => r.json()).then(c => fetch("effets.json").then(r => r.ok ? r.json() : null).catch(() => null).then(d => demarrer(c, d)));
  statut("Mode sans dossier : utilise « Télécharger effets.json » pour enregistrer.");
}
$("#imp").onchange = e => { const r = new FileReader(); r.onload = () => { try { demarrer(cartes, JSON.parse(r.result)); } catch { alert("Fichier invalide"); } }; r.readAsText(e.target.files[0]); };

function sortie() {
  const out = { version: 2, cartes: {} };
  Object.entries(data.cartes).forEach(([id, e]) => {
    if (e.statut || e.mots_cles?.length || e.effets?.length || e.note || e.note_archive || e.regle_deck || (e.texte || "").trim()) out.cartes[id] = Object.assign({ nom: carte(id)?.nom }, e, { nom: carte(id)?.nom });
  });
  return out;
}
let tmr;
function sauve() {
  clearTimeout(tmr);
  tmr = setTimeout(async () => {
    progres();
    if (!dir) return;
    try { const w = await (await dir.getFileHandle("effets.json", { create: true })).createWritable(); await w.write(JSON.stringify(sortie(), null, 2)); await w.close(); statut("Enregistré à " + new Date().toLocaleTimeString("fr-FR"), true); }
    catch (x) { statut("Erreur d'enregistrement : " + x.message); }
  }, 400);
}
$("#dl").onclick = () => telecharger(new Blob([JSON.stringify(sortie(), null, 2)], { type: "application/json" }), "effets.json");

/* ===== liste de gauche ===== */
const st = id => data.cartes[id]?.statut || "";
const tx = id => !!(data.cartes[id]?.texte || "").trim();
const aplat = l => (l || []).flatMap(b => [b, ...Object.values(b).filter(Array.isArray).flatMap(aplat)]);
const aSouci = id => { const e = data.cartes[id]; return !!e && (!!(e.note || "").trim() || (e.effets || []).some(x => aplat([...(x.couts || []), ...(x.conditions || []), ...(x.actions || [])]).some(b => b.type === "personnalise" || b.type === "autre"))); };
function progres() {
  const n = cartes.filter(c => st(c.id) === "fait" || st(c.id) === "vanille" || tx(c.id)).length, p = cartes.length ? Math.round(n / cartes.length * 100) : 0;
  $("#barre").style.width = p + "%"; $("#progTxt").textContent = `${n}/${cartes.length} cartes traitées (${p}%) · ${cartes.filter(c => tx(c.id)).length} textes saisis · ${cartes.filter(c => aSouci(c.id)).length} avec ⚠ ou note`;
}
function liste() {
  const q = norm($("#rech").value), f = $("#flt").value, l = $("#liste"), top = l.scrollTop;
  l.innerHTML = cartes.filter(c => norm(c.nom + " " + c.id).includes(q) && (!f || (f === "todo" ? !st(c.id) && !tx(c.id) : f === "souci" ? aSouci(c.id) : f === "notexte" ? !tx(c.id) : f === "texte" ? tx(c.id) : st(c.id) === f)))
    .map(c => `<button class="ef-item ${c.id == sel ? "actif" : ""}" data-id="${c.id}"><img loading="lazy" src="${esc(c.image)}" alt=""><span>${ICONES[st(c.id)]}${tx(c.id) ? "📝" : ""}${aSouci(c.id) ? "⚠" : ""} n°${c.id} ${esc(c.nom)}<small>${esc(c.sous_titre || "")}</small></span></button>`).join("");
  l.scrollTop = top; progres();
}
$("#rech").oninput = liste; $("#flt").onchange = liste;
$("#liste").onclick = e => { const b = e.target.closest("[data-id]"); if (b) { sel = +b.dataset.id; E(); rendre(); liste(); } };

/* ===== formulaires générés depuis le schéma ===== */
const opts = (o, v) => `<option value=""></option>` + Object.entries(o).map(([k, l]) => `<option value="${k}" ${v === k ? "selected" : ""}>${esc(l)}</option>`).join("");
function champ(path, [cle, type, label, , o], val) {
  const p = `${path}.${cle}`;
  if (type === "cible") return cibleHTML(p, val || {});
  if (["actions", "conditions", "couts"].includes(type)) return `<div class="sous-actions"><h5>${label}</h5>${blocs(p, type, val)}</div>`;
  if (type === "n") return `<label class="lab">${label}<input class="champ" type="number" data-t="n" data-p="${p}" value="${val ?? ""}"></label>`;
  if (type === "b") return `<label class="lab"><span><input type="checkbox" data-t="b" data-p="${p}" ${val ? "checked" : ""}> ${label}</span></label>`;
  if (type === "s") return `<label class="lab">${label}<select class="champ" data-p="${p}">${opts(o, val)}</select></label>`;
  return `<label class="lab">${label}<input class="champ" data-p="${p}" value="${esc(val ?? "")}" ${["famille", "nom"].includes(cle) ? `list="dl-${cle}"` : ""}></label>`;
}
function cibleHTML(p, c) {
  const f = (k, t, l, o) => champ(p, [k, t, l, "", o], c[k]);
  return `<div class="cible">${f("quoi", "s", "Cible", QUOI)}${f("camp", "s", "Camp", CAMPS)}${f("nombre", "n", "Nombre")}${f("jusqua", "b", "Jusqu'à")}${f("tous", "b", "Tous")}${f("autre_que_soi", "b", "Autre que cette carte")}${f("cout_min", "n", "Coût min")}${f("cout_max", "n", "Coût max")}${f("cout_base_max", "n", "Coût de base max")}${f("puissance_min", "n", "Puissance min")}${f("puissance_max", "n", "Puissance max")}${f("puissance_base_max", "n", "Puiss. de base max")}${f("famille", "t", "Famille")}${f("couleur", "s", "Couleur", arr(COULS))}${f("nom", "t", "Nom (A|B = l'un ou l'autre)")}${f("nom_exclu", "t", "Autre que (nom)")}${f("etat", "s", "État", { actif: "Actif", repos: "En repos" })}</div>`;
}
const LIB = { couts: "un coût", conditions: "une condition", actions: "une action" };
function blocs(path, cat, items = []) {
  return items.map((it, i) => `<div class="sbloc ${["personnalise", "autre"].includes(it.type) ? "warn" : ""}"><div class="sbloc-h">
      ${cat === "conditions" ? `<label class="non"><input type="checkbox" data-t="b" data-p="${path}.${i}.non" ${it.non ? "checked" : ""}> NON</label>` : ""}<select class="champ" data-struct data-cat="${cat}" data-p="${path}.${i}.type">${Object.entries(DEFS[cat]).map(([k, d]) => `<option value="${k}" ${it.type === k ? "selected" : ""}>${esc(d.l)}</option>`).join("")}</select>
      <button class="sec" data-del="${path}.${i}">✕</button></div>
      <div class="grille2">${(DEFS[cat][it.type]?.p || []).map(pp => champ(`${path}.${i}`, pp, it[pp[0]])).join("")}</div></div>`).join("")
    + `<button class="sec" data-add="${path}|${cat}">+ Ajouter ${LIB[cat]}</button>`;
}
function effetHTML(e, i) {
  const b = `effets.${i}`;
  const fdl = DECL_FILTRE.includes(e.decl) ? champ(b + ".decl_filtre", ["famille", "t", "Famille (A|B = l'une ou l'autre)"], e.decl_filtre?.famille) + champ(b + ".decl_filtre", ["nom", "t", "Nom"], e.decl_filtre?.nom) + champ(b + ".decl_filtre", ["cout_base_max", "n", "Coût de base max"], e.decl_filtre?.cout_base_max) + champ(b + ".decl_filtre", ["soi", "b", "Cette carte uniquement"], e.decl_filtre?.soi) : "";
  const cau = DECL_CAUSE.includes(e.decl) ? champ(b, ["decl_cause", "s", "Cause", "", CAUSES], e.decl_cause) : "";
  const filt = fdl || cau ? `<div class="cible">${fdl}${cau}</div>` : "";
  return `<div class="edit effet-bloc"><div class="sbloc-h"><b>Effet ${i + 1}</b><span class="btns"><button class="sec" data-move="${i},-1">↑</button><button class="sec" data-move="${i},1">↓</button><button class="sec" data-dup="${i}">Dupliquer</button><button class="sec" data-del="${b}">Supprimer</button></span></div>
    <div class="grille2"><label class="lab">Quand<select class="champ" data-p="${b}.decl">${opts(DEC, e.decl)}</select></label>
    <label class="lab">DON!! requis (×N)<input class="champ" type="number" data-t="n" data-p="${b}.don_requis" value="${e.don_requis ?? ""}"></label>
    <label class="lab">Restriction<select class="champ" data-p="${b}.pendant">${opts(PENDANT, e.pendant)}</select></label></div>${filt}
    <label><input type="checkbox" data-t="b" data-p="${b}.une_fois" ${e.une_fois ? "checked" : ""}> Une fois par tour</label>
    <h4>Coûts</h4>${blocs(b + ".couts", "couts", e.couts)}
    <h4>Conditions</h4>${blocs(b + ".conditions", "conditions", e.conditions)}
    <h4>Actions</h4>${blocs(b + ".actions", "actions", e.actions)}
    <div class="apercu" data-apercu="${i}"></div></div>`;
}
function rendre() {
  const c = carte(sel), e = E();
  $("#panel").innerHTML = `
    <div class="ef-tete"><img src="${esc(c.image)}" alt=""><div><h2>${esc(c.nom)} <small>n°${c.id}</small></h2>${badges({ couleurs: c.couleurs })}
      <div class="infos">${esc(infos(c))}${c.familles.length ? " · " + esc(c.familles.join(" / ")) : ""}</div>
      <div class="grille2"><label class="lab">Statut<select class="champ" data-p="statut" data-list>${Object.entries(STATUTS).map(([k, l]) => `<option value="${k}" ${e.statut === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="lab">Copier les effets de…<select class="champ" id="copie"><option value="">— choisir —</option>${cartes.filter(x => x.id != sel && st(x.id) === "fait").map(x => `<option value="${x.id}">n°${x.id} ${esc(x.nom)}</option>`).join("")}</select></label></div>
      <button class="sec" data-next>Carte suivante non traitée ⏭</button></div></div>
    <h3>📝 Texte de la carte</h3>
    <p class="compteur">Recopie ici l'effet de la carte <b>tel qu'il est écrit</b> (tous les effets, avec les [Jouée], [À l'attaque]…). C'est ce texte que Claude utilisera pour coder et corriger les effets : tu n'as pas besoin de remplir les blocs ci-dessous.</p>
    <textarea class="champ" rows="6" data-p="texte" placeholder="Exemple : [Jouée] Piochez 1 carte. [Une fois par tour] [DON!! x1] Si votre Leader est de couleur rouge, ce Personnage gagne +1000 de puissance.">${esc(e.texte || "")}</textarea>
    <h3>Restriction de deck (Leader)</h3><label class="lab">Familles autorisées dans le deck, séparées par des virgules (vide = aucune restriction)<input class="champ" data-t="l" data-p="regle_deck.familles" list="dl-famille" value="${esc((e.regle_deck?.familles || []).join(", "))}"></label>
    <label class="lab">Familles interdites dans le deck, séparées par des virgules<input class="champ" data-t="l" data-p="regle_deck.familles_interdites" list="dl-famille" value="${esc((e.regle_deck?.familles_interdites || []).join(", "))}"></label>
    <h3>Mots-clés</h3><div class="chk-mots">${MOTS.map(m => `<label><input type="checkbox" data-mot="${m}" ${e.mots_cles.includes(m) ? "checked" : ""}> ${m}</label>`).join("")}</div>
    <h3>Effets</h3>${e.effets.map(effetHTML).join("")}<button data-addeffet>+ Ajouter un effet</button>
    <h3>Note pour Claude (cas particulier, doute…)</h3><textarea class="champ" rows="3" data-p="note">${esc(e.note || "")}</textarea>
    ${e.note_archive ? `<details><summary>Ancienne note (déjà convertie en effets)</summary><p class="apercu">${esc(e.note_archive)}</p></details>` : ""}`;
  majApercus();
}
const majApercus = () => document.querySelectorAll("[data-apercu]").forEach(el => el.textContent = texteEffet(E().effets[+el.dataset.apercu]) || "(effet vide)");

const base = (cat, type) => { const o = { type }; DEFS[cat][type].p.forEach(([k, , , d]) => { if (d !== undefined && d !== "") o[k] = typeof d === "object" ? structuredClone(d) : d; }); return o; };
const getc = (o, k) => k.reduce((a, x) => (a[x] ??= {}), o);
function ecrire(el) {
  const k = el.dataset.p.split("."), t = el.dataset.t;
  const liste = el.value.split(",").map(x => x.trim()).filter(Boolean);
  const v = t === "n" ? (el.value === "" ? undefined : Number(el.value)) : t === "b" ? (el.checked || undefined) : t === "l" ? (liste.length ? liste : undefined) : el.value;
  if (v === undefined || v === "") {
    let o = null; try { o = get(E(), k.slice(0, -1)); } catch {}
    if (o) delete o[k.at(-1)];
    for (let n = k.length - 1; n > 0; n--) {                  /* supprime les objets devenus vides */
      let p; try { p = get(E(), k.slice(0, n)); } catch { break; }
      if (Array.isArray(p) || Object.keys(p).length) break;
      delete get(E(), k.slice(0, n - 1))[k[n - 1]];
    }
  } else getc(E(), k.slice(0, -1))[k.at(-1)] = v;
  majApercus(); sauve();
}
const panel = $("#panel");
panel.addEventListener("input", e => { const el = e.target; if (el.dataset.p && el.tagName !== "SELECT" && el.type !== "checkbox") ecrire(el); });
panel.addEventListener("change", e => {
  const el = e.target;
  if (el.dataset.mot) { const a = E().mots_cles; el.checked ? a.push(el.dataset.mot) : a.splice(a.indexOf(el.dataset.mot), 1); if (!E().statut) E().statut = "fait"; liste(); return sauve(); }
  if (el.id === "copie") {
    const s = data.cartes[el.value];
    if (s && (!E().effets.length || confirm("Remplacer les effets actuels ?"))) { Object.assign(E(), structuredClone({ statut: s.statut, mots_cles: s.mots_cles || [], effets: s.effets || [] })); rendre(); liste(); sauve(); }
    return;
  }
  if (!el.dataset.p) return;
  if ("struct" in el.dataset) { const k = el.dataset.p.split(".").slice(0, -1); get(E(), k.slice(0, -1))[k.at(-1)] = base(el.dataset.cat, el.value); rendre(); return sauve(); }
  ecrire(el);
  if (el.dataset.p.endsWith(".decl")) rendre();
  if ("list" in el.dataset) liste();
});
panel.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if ("addeffet" in b.dataset) { const x = E(); x.effets.push({ decl: "on_play", couts: [], conditions: [], actions: [] }); if (!x.statut) x.statut = "fait"; rendre(); liste(); sauve(); }
  else if ("dup" in b.dataset) { const i = +b.dataset.dup; E().effets.splice(i + 1, 0, structuredClone(E().effets[i])); rendre(); sauve(); }
  else if ("move" in b.dataset) { const [i, d] = b.dataset.move.split(",").map(Number), a = E().effets; if (a[i + d]) { [a[i], a[i + d]] = [a[i + d], a[i]]; rendre(); sauve(); } }
  else if (b.dataset.add) { const [p, cat] = b.dataset.add.split("|"); { const k = p.split("."), par = get(E(), k.slice(0, -1)); (par[k.at(-1)] ||= []).push(base(cat, Object.keys(DEFS[cat])[0])); } rendre(); sauve(); }
  else if (b.dataset.del) { const k = b.dataset.del.split("."); get(E(), k.slice(0, -1)).splice(+k.at(-1), 1); rendre(); sauve(); }
  else if ("next" in b.dataset) { const n = cartes.find(c => !st(c.id) && c.id > sel) || cartes.find(c => !st(c.id)); if (n) { sel = n.id; E(); rendre(); liste(); window.scrollTo(0, 0); } }
});
