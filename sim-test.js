/* Test sans navigateur :
     node sim-test.js [dossier-du-site] [nb-parties]          → l'IA joue contre elle-même, signale erreurs / effets non gérés
     node sim-test.js [dossier-du-site] 0 effets               → exécute TOUS les effets de TOUTES les cartes (test de non-régression) */
const fs = require("fs"), path = require("path");
const dir = path.resolve(process.argv[2] || "."), N = +process.argv[3] || 50, MODE = process.argv[4] || "parties";
const schema = require(path.join(dir, "effets-schema.js"));
globalThis.DEFS = schema.DEFS; globalThis.texteEffet = schema.texteEffet;
const SIM = require("./sim-moteur.js"); require("./sim-ia.js");
const cartes = JSON.parse(fs.readFileSync(path.join(dir, "cartes.json"), "utf8")).map(c => ({ ...c, couleurs: (c.couleurs || []).map(x => x.toLowerCase()), familles: c.familles || [] }));
const effets = JSON.parse(fs.readFileSync(path.join(dir, "effets.json"), "utf8")).cartes;
const data = { cartes, effets };
const leaders = cartes.filter(c => SIM.nrm(c.type_carte) === "leader");
const pick = () => leaders[Math.floor(Math.random() * leaders.length)];
const noter = (o, t) => { const k = t.slice(0, 110); o[k] = (o[k] || 0) + 1; };

async function parties() {
  const fins = {}, manuels = {}; let tours = 0, ok = 0;
  for (let g = 0; g < N; g++) {
    const l1 = pick(), l2 = pick();
    const ctrls = [SIM.creerIA("IA 1", 0), SIM.creerIA("IA 2", 1)];
    const jeu = new SIM.Jeu(data, [SIM.deckAuto(data, l1.id), SIM.deckAuto(data, l2.id)], ctrls, { delai: 0 });
    jeu.surLog = t => { if (t.startsWith("⚠")) noter(manuels, t); };
    const garde = setTimeout(() => { console.log("BLOQUÉ :", l1.nom, "vs", l2.nom, "tour", jeu.tour, jeu.logs.slice(-8)); process.exit(1); }, 20000);
    try {
      const f = await jeu.lancer();
      if (!f) throw new Error("fin sans résultat");
      fins[f.raison] = (fins[f.raison] || 0) + 1; tours += jeu.tour; ok++;
    } catch (e) { console.log("ERREUR :", l1.nom, "vs", l2.nom, "tour", jeu.tour, e.stack, jeu.logs.slice(-10)); process.exit(1); }
    clearTimeout(garde);
  }
  console.log(`${ok}/${N} parties terminées, ${(tours / ok).toFixed(1)} tours en moyenne`, fins);
  console.log("Effets non gérés rencontrés :", manuels);
}

async function effetsTous() {
  const manuels = {}, erreurs = []; let nb = 0;
  for (const def of cartes) {
    const e = effets[def.id]; if (!e || !(e.effets || []).length) continue;
    const estLeader = SIM.nrm(def.type_carte) === "leader";
    const jeu = new SIM.Jeu(data, [SIM.deckAuto(data, estLeader ? def.id : pick().id), SIM.deckAuto(data, pick().id)], [SIM.creerIA("A", 0), SIM.creerIA("B", 1)], { delai: 0, premier: 0 });
    jeu.surLog = t => { if (t.startsWith("⚠")) noter(manuels, `${def.nom} (n°${def.id}) ${t}`); };
    try {
      await jeu.preparer(); jeu.tour = 3; jeu.actif = 0; jeu.phase = "main"; jeu.J.forEach(p => { p.tourJoue = 2; });
      const p = jeu.J[0], q = jeu.J[1];
      p.donActif = 8; p.donRepos = 2; p.donDeck = 0; q.donActif = 5; q.donDeck = 3;
      for (const J of [p, q]) {                                   /* terrain, défausse et Vies garnis pour que les effets aient des cibles */
        for (let k = 0; k < 3 && J.deck.length > 8; k++) { const c = J.deck.find(x => SIM.typeDe(x) === "personnage"); if (c) jeu.deplacer(c, "perso"); }
        for (let k = 0; k < 4; k++) jeu.deplacer(J.deck[0], "defausse");
        if (J.persos[0]) J.persos[0].etat = "repos";
      }
      let c;
      if (estLeader) c = p.leader;
      else { c = jeu.inst(def, 0, "main"); p.main.push(c); if (SIM.typeDe(c) === "personnage") { jeu.deplacer(c, "perso"); } else if (SIM.typeDe(c) === "lieu") { jeu.deplacer(c, "lieu"); } }
      for (let k = 0; k < e.effets.length; k++) {
        const ef = e.effets[k]; nb++;
        try {
          for (const cd of ef.conditions || []) jeu.cond(c, cd);
          jeu.texteCouts(ef.couts || []);
          if (jeu.peutPayer(c, ef.couts || [])) await jeu.payer(c, ef.couts || []);
          for (const a of ef.actions || []) await jeu.action(c, a, { revelee: p.deck[0], par: 1 });
          await jeu.lancerEffets(c, ef.decl, { par: 1 });
          await jeu.evenement(ef.decl, p.persos[0] || c, 1);
        } catch (x) { if (x instanceof SIM.Fin) { break; } erreurs.push(`${def.nom} (n°${def.id}) effet ${k + 1} [${ef.decl}] : ${x.stack.split("\n").slice(0, 3).join(" | ")}`); }
      }
    } catch (x) { if (!(x instanceof SIM.Fin)) erreurs.push(`${def.nom} (n°${def.id}) : ${x.stack.split("\n").slice(0, 3).join(" | ")}`); }
  }
  console.log(`${nb} effets exécutés. Erreurs : ${erreurs.length}`); erreurs.forEach(x => console.log("  ✘", x));
  console.log("Avertissements ⚠ :", Object.keys(manuels).length ? manuels : "aucun");
}
(MODE === "effets" ? effetsTous() : parties())
