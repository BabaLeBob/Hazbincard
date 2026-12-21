barreNav("admin.html");
const $ = s => document.querySelector(s);
let rapport = [];

function distance(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
const proches = (v, liste) => [...new Set(liste)].filter(x => distance(norm(x), norm(v)) <= 3 || norm(x).includes(norm(v)) || norm(v).includes(norm(x))).slice(0, 3);

async function diagnostiquer() {
  $("#etat").textContent = "Analyse en cours…"; rapport = [];
  const [cartes, effets] = await Promise.all([chargerCartes(), chargerEffets()]);
  const SIM = window.SIM, add = (carte, niv, msg) => rapport.push({ id: carte.id, nom: carte.nom, niv, msg });
  const cartesParId = Object.fromEntries(cartes.map(c => [c.id, c]));
  const fam = [...new Set(cartes.flatMap(c => c.familles || []))], noms = [...new Set(cartes.map(c => c.nom))];
  const leaders = cartes.filter(c => norm(c.type_carte || "") === "leader"), nomsLeaders = leaders.map(c => c.nom);
  const types = ["leader", "personnage", "evenement", "lieu"];

  /* ---- 1. version du moteur : quels types de blocs connaît-il ? ---- */
  const corps = f => (SIM.Jeu.prototype[f] || SIM.Jeu.prototype[f.replace(/0$/, "")] || (() => "")).toString(), cases = f => new Set([...corps(f).matchAll(/case "([a-z_]+)"/g)].map(m => m[1]));
  const sup = { actions: cases("action"), couts: new Set([...cases("payer"), ...cases("peutPayer")]), conditions: cases("cond0") };
  const src = SIM.Jeu.toString(), declOk = d => ["permanent", "your_turn", "opp_turn", "en_main", "counter", "main_event"].includes(d) || src.includes(`"${d}"`);
  const parcourir = (cat, b, cb) => { cb(cat, b); (DEFS[cat][b.type]?.p || []).forEach(([k, t]) => { if (["actions", "conditions", "couts"].includes(t)) (b[k] || []).forEach(x => parcourir(t, x, cb)); }); };

  for (const [id, e] of Object.entries(effets)) {
    const c = cartesParId[id];
    if (!c) { add({ id, nom: e.nom || "?" }, "warn", "Cette carte est dans effets.json mais pas dans cartes.json (effets ignorés)."); continue; }
    (e.effets || []).forEach((ef, i) => {
      const lib = `Effet ${i + 1} [${DEC[ef.decl] || ef.decl}]`;
      if (!DEC[ef.decl]) add(c, "err", `${lib} : déclencheur inconnu dans effets-schema.js (remplace ce fichier par la dernière version).`);
      else if (!declOk(ef.decl)) add(c, "err", `${lib} : ce moteur (sim-moteur.js, version ${SIM.VERSION || "ancienne"}) ne sait pas déclencher « ${DEC[ef.decl]} ». Remplace sim-moteur.js par la dernière version.`);
      ["couts", "conditions", "actions"].forEach(cat => (ef[cat] || []).forEach(b => parcourir(cat, b, (ct, bl) => {
        if (!DEFS[ct][bl.type]) return add(c, "err", `${lib} : bloc « ${bl.type} » inconnu dans effets-schema.js (remplace ce fichier par la dernière version).`);
        if (["autre", "personnalise"].includes(bl.type)) return add(c, "warn", `${lib} : bloc « ${DEFS[ct][bl.type].l} » = texte libre, jamais exécuté automatiquement.`);
        if (!sup[ct].has(bl.type)) add(c, "err", `${lib} : le moteur chargé (version ${SIM.VERSION || "ancienne"}) ne gère pas « ${DEFS[ct][bl.type].l} ». Remplace sim-moteur.js par la dernière version.`);
        /* ---- 3. références à des familles / noms / couleurs qui n'existent pas ---- */
        const objs = [bl, bl.cible, ct === "conditions" ? null : null].filter(Boolean);
        objs.forEach(o => {
          if (o.famille) String(o.famille).split("|").forEach(f => { if (!fam.some(x => norm(x) === norm(f))) add(c, "warn", `${lib} : la famille «${f}» n'existe sur aucune carte${proches(f, fam).length ? " (familles proches : " + proches(f, fam).join(", ") + ")" : ""} → l'effet ne trouvera jamais de cible.`); });
          ["nom", "nom_exclu"].forEach(k => { if (o[k]) String(o[k]).split("|").forEach(n => { if (!noms.some(x => norm(x) === norm(n)) && !(bl.type === "leader_nom" && nomsLeaders.some(x => norm(x) === norm(n)))) add(c, "warn", `${lib} : aucune carte ne s'appelle «${n}»${proches(n, noms).length ? " (noms proches : " + proches(n, noms).join(", ") + ")" : ""}.`); }); });
          if (bl.type === "leader_nom" && o.nom && !String(o.nom).split("|").some(n => nomsLeaders.some(x => norm(x) === norm(n)))) add(c, "warn", `${lib} : condition « Leader = ${o.nom} » mais aucune carte de type Leader ne s'appelle ainsi.`);
          if (o.type_carte && String(o.type_carte).split("|").some(t => !types.includes(norm(t.trim())))) add(c, "warn", `${lib} : type de carte « ${o.type_carte} » inconnu (attendu : Leader, Personnage, Événement, Lieu).`);
        });
      })));
      if (ef.decl_filtre?.famille && String(ef.decl_filtre.famille).split("|").some(f => !fam.some(x => norm(x) === norm(f)))) add(c, "warn", `${lib} : la famille «${ef.decl_filtre.famille}» du filtre n'existe sur aucune carte.`);
    });
    for (const f of [...(e.regle_deck?.familles || []), ...(e.regle_deck?.familles_interdites || [])]) if (!fam.some(x => norm(x) === norm(f))) add(c, "warn", `Règle de deck : la famille «${f}» n'existe sur aucune carte.`);
    /* ---- 4. texte saisi mais pas codé / mot-clé oublié ---- */
    const t = norm(e.texte || "");
    if (t && !(e.effets || []).length && !(e.mots_cles || []).length) add(c, "warn", "Un texte est saisi mais aucun effet ni mot-clé n'est codé.");
    [["bloqueur", "Bloqueur"], ["double attaque", "Double attaque"], ["bannissement", "Bannissement"], ["initiative", "Initiative"]].forEach(([k, m]) => {
      if (new RegExp("(^|\\n|\\.\\s)" + k).test(t) && !(e.mots_cles || []).some(x => norm(x).startsWith(k))) add(c, "warn", `Le texte parle de « ${m} » en début de ligne mais ce mot-clé n'est pas coché (mots-clés : ${(e.mots_cles || []).join(", ") || "aucun"}).`);
    });
  }

  /* ---- 2. fiches de cartes incomplètes ---- */
  for (const c of cartes) {
    const ty = norm(c.type_carte || ""), e = effets[c.id];
    if (!ty) add(c, "err", "Type de carte manquant dans cartes.json (Leader / Personnage / Événement / Lieu) : le simulateur ne peut pas la jouer correctement.");
    else if (!types.includes(ty)) add(c, "err", `Type de carte « ${c.type_carte} » inconnu : écris Leader, Personnage, Événement ou Lieu.`);
    if (ty && ty !== "leader" && !defini(c.cout)) add(c, "warn", "Coût manquant dans cartes.json : la carte coûte 0 DON!!.");
    if ((ty === "personnage" || ty === "leader") && !defini(c.puissance)) add(c, "warn", "Puissance manquante dans cartes.json (les combats la lisent).");
    if (ty === "leader" && !defini(c.vie)) add(c, "err", "Leader sans « vie » dans cartes.json : la partie démarrerait sans Vies.");
    if (!(c.couleurs || []).length) add(c, "warn", "Aucune couleur : la carte ne passera pas la vérification de deck.");
    if (!(c.familles || []).length && e && (e.effets || []).length) add(c, "info", "Aucune famille renseignée (les effets qui ciblent par famille l'ignoreront).");
    if (!e) add(c, "info", "Aucune entrée dans effets.json (carte sans effet).");
  }

  /* ---- 5. essai à blanc : chaque effet est exécuté dans une vraie partie de test ---- */
  const data = { cartes, effets }, estLeader = c => norm(c.type_carte || "") === "leader";
  if (leaders.length >= 2) for (const c of cartes) {
    const e = effets[c.id]; if (!e || !(e.effets || []).length || !norm(c.type_carte || "")) continue;
    const j = new SIM.Jeu(data, [SIM.deckAuto(data, estLeader(c) ? c.id : leaders[0].id), SIM.deckAuto(data, leaders[leaders[0].id === c.id ? 1 : 0].id)], [SIM.creerIA("A", 0), SIM.creerIA("B", 1)], { delai: 0, premier: 0 });
    j.surLog = t => { if (t.startsWith("⚠")) add(c, "err", "À l'exécution : " + t.slice(2)); };
    try {
      await j.preparer(); j.tour = 3; j.actif = 0; j.phase = "main"; j.J.forEach(p => { p.tourJoue = 2; });
      const p = j.J[0]; p.donActif = 8; p.donRepos = 2; p.donDeck = 0;
      for (let k = 0; k < 3 && p.deck.length > 8; k++) { const x = p.deck.find(y => SIM.typeDe(y) === "personnage"); if (x) j.deplacer(x, "perso"); }
      for (let k = 0; k < 4; k++) j.deplacer(p.deck[0], "defausse");
      let src2 = estLeader(c) ? p.leader : (() => { const x = j.inst(c, 0, "main"); p.main.push(x); if (SIM.typeDe(x) === "personnage") j.deplacer(x, "perso"); return x; })();
      for (const ef of e.effets) {
        try { for (const cd of ef.conditions || []) j.cond(src2, cd); if (j.peutPayer(src2, ef.couts || [])) await j.payer(src2, ef.couts || []); for (const a of ef.actions || []) await j.action(src2, a, { revelee: p.deck[0], par: 1 }); }
        catch (x) { if (!(x instanceof SIM.Fin)) add(c, "err", "L'effet [" + (DEC[ef.decl] || ef.decl) + "] fait planter le moteur : " + String(x.message || x).slice(0, 120)); }
      }
    } catch (x) { if (!(x instanceof SIM.Fin)) add(c, "err", "Impossible de préparer l'essai : " + String(x.message || x).slice(0, 120)); }
    await new Promise(r => setTimeout(r, 0));
  }
  $("#etat").textContent = `Moteur ${SIM.VERSION || "(version inconnue)"} · ${cartes.length} cartes · ${Object.keys(effets).length} entrées d'effets`;
  afficher();
}

function afficher() {
  const niveaux = { err: $("#fErr").checked, warn: $("#fWarn").checked, info: $("#fInfo").checked }, q = norm($("#fTexte").value);
  const uniques = [...new Map(rapport.map(r => [r.id + r.niv + r.msg, r])).values()];
  const n = k => uniques.filter(r => r.niv === k).length, cartesAvecPb = new Set(uniques.filter(r => r.niv !== "info").map(r => r.id)).size;
  $("#bilan").innerHTML = `<div class="pastille"><b class="err">${n("err")}</b><br>erreur(s)</div><div class="pastille"><b class="warn">${n("warn")}</b><br>avertissement(s)</div><div class="pastille"><b>${cartesAvecPb}</b><br>carte(s) concernée(s)</div><div class="pastille"><b class="info">${n("info")}</b><br>info(s)</div>`;
  const parCarte = {}; uniques.filter(r => niveaux[r.niv] && norm(r.nom + " " + r.id).includes(q)).forEach(r => (parCarte[r.id] ||= { nom: r.nom, l: [] }).l.push(r));
  const ids = Object.keys(parCarte).sort((a, b) => a - b);
  $("#liste").innerHTML = ids.length ? ids.map(id => `<div class="carte-diag"><h3>n°${id} · ${esc(parCarte[id].nom)}</h3><ul>${parCarte[id].l.map(r => `<li class="${r.niv}"><span class="tag ${r.niv}">${{ err: "ERREUR", warn: "ATTENTION", info: "INFO" }[r.niv]}</span>${esc(r.msg)}</li>`).join("")}</ul></div>`).join("") : `<div class="vide">✔ Rien à signaler avec ces filtres.</div>`;
}
["fErr", "fWarn", "fInfo"].forEach(i => $("#" + i).onchange = afficher); $("#fTexte").oninput = afficher; $("#relancer").onclick = diagnostiquer;
$("#copier").onclick = () => { const t = `Diagnostic Hazbincard — moteur ${window.SIM.VERSION}\n` + rapport.filter(r => r.niv !== "info").map(r => `[${r.niv}] n°${r.id} ${r.nom} : ${r.msg}`).join("\n"); navigator.clipboard.writeText(t).then(() => { $("#etat").textContent = "Rapport copié !"; }); };
diagnostiquer();
