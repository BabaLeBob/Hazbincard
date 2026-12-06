/* Hazbincard – IA adverse (simple mais correcte) : joue ses cartes, active ses effets, attaque, bloque et contre. */
(function (root) {
"use strict";
const S = root.SIM;
function creerIA(nom, idx) {
  const val = c => (c.def.cout || 0) * 1000 + (c.def.puissance || 0) + (c.def.contre || 0) / 2;
  const ia = { nom, idx, humain: false };
  ia.mulligan = async ({ main }) => !main.some(c => (c.def.cout || 0) <= 3 && S.typeDe(c) === "personnage");
  ia.confirmer = async (req, jeu) => {
    const me = jeu ? jeu.J[idx] : ia.J, cs = req.couts || [];
    if (req.annul) return !!jeu && jeu.donTerrain(idx) >= 8;
    if (cs.some(c => ["ko_perso_allie", "vie_vers_defausse"].includes(c.type))) return false;
    if (me && cs.some(c => c.type === "defausser_main") && me.main.length <= 2) return false;
    if (me && cs.some(c => c.type === "deck_vers_defausse") && me.deck.length < 12) return false;
    return true;
  };
  ia.montrer = async () => {};
  ia.choisirOption = async req => req.options[Math.floor(Math.random() * req.options.length)].v;
  ia.choisirCartes = async (req, jeu) => {
    let l = [...req.cartes];
    const but = req.but, me = idx, bas = but === "defausser" || but === "sacrifice" || but === "cout_variable";
    if (bas) l.sort((a, b) => val(a) - val(b));
    else if (but === "hostile") { if (req.min === 0) l = l.filter(c => c.owner !== me); l.sort((a, b) => ((b.owner !== me) - (a.owner !== me)) || val(b) - val(a)); }
    else if (but === "bonus") {
      if (req.min === 0) l = l.filter(c => c.owner === me);
      const cb = jeu.bataille && jeu.bataille.cible; l.sort((a, b) => ((b === cb) - (a === cb)) || val(b) - val(a));
    } else l.sort((a, b) => val(b) - val(a));
    if (but === "cout_variable") return l.slice(0, Math.max(req.min, Math.min(req.max, 3, l.length)));
    return l.slice(0, Math.max(req.min, Math.min(req.max, l.length)));
  };
  ia.blocage = async ({ cible, bloqueurs }, jeu) => {
    if (cible.zone !== "leader") return null;
    if (jeu.J[idx].vie.length > 2 && Math.random() < .5) return null;
    return [...bloqueurs].sort((a, b) => val(a) - val(b))[0];
  };
  ia.contre = async ({ cible, options, pa, pd }, jeu) => {
    if (pa < pd) return null;
    const me = jeu.J[idx], enjeu = cible.zone === "leader" ? me.vie.length <= 3 : (cible.def.cout || 0) >= 6;
    if (!enjeu) return null;
    const need = pa - pd + 1, ok = options.filter(o => !o.raison && o.valeur > 0);
    if (ok.reduce((s, o) => s + o.valeur, 0) < need) return null;
    return ok.filter(o => o.valeur >= need).sort((a, b) => a.valeur - b.valeur)[0] || ok.sort((a, b) => b.valeur - a.valeur)[0];
  };
  const utile = (J, me, c) => {
    const t = S.typeDe(c), efs = J.effs(c);
    if (t === "personnage") return me.persos.length < 5 || Math.min(...me.persos.map(x => x.def.cout || 0)) < (c.def.cout || 0) - 1;
    if (t === "lieu") return !me.lieu;
    return efs.some(e => ["on_play", "main_event"].includes(e.decl) && (e.actions || []).length && (e.conditions || []).every(x => J.cond(c, x))) || !efs.length;
  };
  ia.jouerMain = async J => {
    const me = ia.J = J.J[idx];
    for (let g = 0; g < 40 && !J.fin; g++) {
      const l = me.main.filter(c => !J.peutJouerMain(c) && utile(J, me, c)).sort((a, b) => J.coutDe(b) - J.coutDe(a));
      if (!l.length) break;
      await J.actionJouer(l[0]); await J.pause(.5);
    }
    for (const src of J.terrain(idx, true)) {
      const efs = J.effs(src);
      for (let k = 0; k < efs.length; k++) {
        if (efs[k].decl !== "activate_main" || J.peutActiver(src, k)) continue;
        if ((efs[k].couts || []).some(c => ["se_defausser", "renvoyer_perso_main", "ko_perso_allie", "se_renvoyer_deck", "vie_vers_defausse"].includes(c.type))) continue;
        await J.actionActiver(src, k); await J.pause(.5);
      }
    }
    for (let r = 0; r < 12 && !J.fin; r++) {
      const att = [me.leader, ...me.persos].filter(c => !J.peutAttaquer(c)).sort((a, b) => J.puissanceDe(b) - J.puissanceDe(a));
      let fait = false;
      for (const a of att) {
        const cibles = J.ciblesAttaque(a), pa = J.puissanceDe(a), L = cibles.find(c => c.zone === "leader");
        const chars = cibles.filter(c => c.zone === "perso" && J.puissanceDe(c) <= pa).sort((x, y) => val(y) - val(x));
        let cible = null;
        const dons = L ? Math.max(0, Math.ceil((J.puissanceDe(L) - pa) / 1000)) : 99;
        const leaderOk = L && dons <= me.donActif;
        if (chars.length && (!leaderOk || ((chars[0].def.cout || 0) >= 4 && J.J[1 - idx].vie.length > 3))) cible = chars[0];
        else if (leaderOk) { cible = L; if (dons > 0) J.actionAttacher(a, dons); }
        else if (chars.length) cible = chars[0];
        if (!cible) continue;
        await J.attaquer(a, cible); fait = true; break;
      }
      if (!fait) break;
    }
  };
  return ia;
}
root.SIM.creerIA = creerIA;
})(typeof globalThis !== "undefined" ? globalThis : window);
