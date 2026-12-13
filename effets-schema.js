/* Vocabulaire des effets : partagé par l'éditeur (effets.html), le deck builder et, plus tard, le moteur de jeu.
   Paramètre = [clé, type (n|t|s|b|cible|actions|conditions|couts), libellé, valeur par défaut, options]
   Toute condition peut avoir "non": true (= condition inversée). */
const DEC = {
  on_play: "Quand jouée (On Play)", when_attacking: "À l'attaque (When Attacking)", activate_main: "Activation : Tour (Activate: Main)",
  on_ko: "Quand mise K.O. (On K.O.)", trigger: "Déclencheur (Trigger)", counter: "Contre (Counter)", on_block: "Quand bloque (On Block)",
  opp_attack: "Attaque adverse (On Opponent's Attack)", end_turn: "Fin de votre tour (End of Your Turn)", your_turn: "Pendant votre tour (Your Turn)",
  opp_turn: "Pendant le tour adverse (Opponent's Turn)", main_event: "Événement : Tour (Main)", permanent: "Effet permanent",
  debut_partie: "Début de partie", ally_played: "Quand vous jouez un autre Personnage", ally_leaves: "Quand un de vos Personnages quitte le terrain",
  remplace_depart: "Remplacement : si une carte quitterait le terrain (le coût est payé à la place)",
  don_retourne: "Quand une carte DON!! de votre terrain retourne au deck DON!!", perso_repos_effet: "Quand un Personnage est mis en repos par vos effets",
  vie_quittee: "Quand une carte quitte la Vie d'un joueur", debut_tour: "Au début de votre tour", defausse_par_effet: "Quand vous défaussez une carte à cause de vos effets",
  en_main: "Tant que cette carte est dans votre main", don_epuise_effet: "Quand une carte DON!! est mise en repos par vos effets", don_ajoute: "Quand une carte DON!! est ajoutée à votre terrain", adv_event: "Quand l'adversaire active un Événement"
};
const DECL_FILTRE = ["ally_played", "ally_leaves", "remplace_depart"];   /* déclencheurs qui acceptent un filtre sur la carte concernée */
const DECL_CAUSE = ["on_ko", "ally_leaves", "remplace_depart"];          /* déclencheurs qui acceptent une cause */
const CAUSES = { adversaire: "À cause d'un effet de l'adversaire", effet: "Par un effet (quel qu'il soit)", bataille: "En bataille", ko_ou_effet_adverse: "Mise K.O. (peu importe comment) ou à cause d'un effet adverse" };
const PENDANT = { votre_tour: "Seulement pendant votre tour", tour_adverse: "Seulement pendant le tour adverse" };
const MOTS = ["Initiative", "Bloqueur", "Double attaque", "Bannissement", "Initiative : Personnage"];
const COULS = ["rouge", "bleu", "vert", "violet", "noir", "jaune"];
const QUOI = { cette_carte: "Cette carte", personnage: "Personnage", leader: "Leader", leader_ou_personnage: "Leader ou Personnage", main: "Carte en main", defausse: "Carte de la défausse", vie: "Carte Vie", deck: "Carte du deck", don: "Carte DON!!", personnage_ou_don: "Personnage ou DON!!" };
const CAMPS = { allie: "Mon camp", adverse: "Camp adverse", les_deux: "Les deux camps" };
const DUREES = {
  ce_tour: "jusqu'à la fin du tour", cette_bataille: "pendant cette bataille", fin_tour_adverse: "jusqu'à la fin du prochain tour de l'adversaire",
  fin_phase_fin_adverse: "jusqu'à la fin de la prochaine phase de Fin de l'adversaire", prochaine_recharge_adverse: "lors de la prochaine phase de Recharge de l'adversaire",
  permanent: "tant que cette carte est sur le terrain"
};
const PAR = { perso_allie: "Personnage de votre camp", perso_adverse: "Personnage adverse", main: "carte en main", vie: "Vie", don_terrain: "DON!! sur votre terrain", defaussee: "carte payée en coût (défaussée, replacée…)", defausse: "carte dans votre défausse", don_attache: "DON!! donnée à vos cartes" };
const SI = { couleur_declaree: "correspond à la couleur déclarée", famille: "a la famille", couleur: "est de couleur", nom: "s'appelle", type_carte: "est de type", filtre: "correspond au filtre ci-dessous" };
const INTERDIT = { attaquer: "attaquer", etre_ko: "être mis K.O.", etre_ko_effet: "être mis K.O. par un effet", etre_ko_effet_adverse: "être mis K.O. par un effet adverse", etre_bloque: "être bloqué", bloquer: "bloquer", jouer_events: "jouer d'Événements", se_redresser: "être redressé", modif_puissance: "voir sa puissance modifiée par un effet", etre_ko_bataille: "être mis K.O. en bataille" };
const POS = { dessus: "Dessus", dessous: "Dessous", choix: "Dessus ou dessous (au choix)" };
const arr = a => Object.fromEntries(a.map(x => [x, x]));
const dflt = { quoi: "personnage", camp: "adverse", nombre: 1, jusqua: true };
const N = (cle = "n", l = "Nombre", d = 1) => [cle, "n", l, d];
const FAM = ["famille", "t", "Famille (option)"], NOM = ["nom", "t", "Nom (option)"], CMAX = ["cout_max", "n", "Coût max (option)"];
const NOMX = ["nom_exclu", "t", "Autre que (nom, option)"], CEGAL = ["cout_egal", "n", "Coût exactement (option)"], COUL = ["couleur", "s", "Couleur (option)", "", arr(COULS)];
const CIBLE = ["cible", "cible", "Cible", dflt], DUREE = ["duree", "s", "Durée", "ce_tour", DUREES];
const defini2 = v => v !== undefined && v !== null && v !== "";
const ou = s => String(s).split("|").map(x => x.trim()).join(" ou ");     /* « Husk|Angel Dust » = l'un ou l'autre */
const filtres = p => [p.famille && `famille «${ou(p.famille)}»`, p.nom && `nommée «${ou(p.nom)}»`, p.nom_exclu && `autre que «${ou(p.nom_exclu)}»`, p.couleur && `couleur ${p.couleur}`,
  defini2(p.cout_min) && `coût ${p.cout_min} ou plus`, defini2(p.cout_max) && `coût ${p.cout_max} ou moins`, defini2(p.cout_egal) && `coût ${p.cout_egal}`, defini2(p.puissance_max) && `puissance ${p.puissance_max} ou moins`].filter(Boolean);
const filtresCible = c => [c.famille && `famille «${ou(c.famille)}»`, c.couleur && `couleur ${c.couleur}`, c.nom && `nommé «${ou(c.nom)}»`, c.nom_exclu && `autre que «${ou(c.nom_exclu)}»`, c.autre_que_soi && "autre que cette carte",
  defini2(c.cout_min) && `coût ${c.cout_min} ou plus`, defini2(c.cout_max) && `coût ${c.cout_max} ou moins`, defini2(c.cout_base_max) && `coût de base ${c.cout_base_max} ou moins`,
  defini2(c.puissance_min) && `puissance ${c.puissance_min} ou plus`, defini2(c.puissance_max) && `puissance ${c.puissance_max} ou moins`,
  defini2(c.puissance_base_max) && `puissance de base ${c.puissance_base_max} ou moins`, c.etat && (c.etat === "repos" ? "en repos" : "actif")].filter(Boolean);
const filtresDecl = f => [f.soi && "cette carte", f.famille && `famille «${ou(f.famille)}»`, f.nom && `nommé «${ou(f.nom)}»`, defini2(f.cout_base_max) && `coût de base ${f.cout_base_max} ou moins`].filter(Boolean);

function txtCible(c = {}) {
  if (c.quoi === "cette_carte") return "cette carte";
  const camp = c.camp === "adverse" ? "de l'adversaire" : c.camp === "les_deux" ? "de n'importe quel camp" : "de votre camp", f = filtresCible(c);
  return `${c.tous ? "tous les" : (c.jusqua ? "jusqu'à " : "") + (c.nombre || 1)} ${QUOI[c.quoi] || "?"} ${camp}${f.length ? " (" + f.join(", ") + ")" : ""}`;
}
const dur = p => DUREES[p.duree] || DUREES.ce_tour;
const signe = v => (v >= 0 ? "+" : "−") + Math.abs(v || 0);
const txtActs = l => (l || []).map(a => DEFS.actions[a.type]?.t(a)).filter(Boolean).join(" ; ") || "…";
const txtCond = x => { const t = DEFS.conditions[x.type]?.t(x); return t ? (x.non ? `NON(${t})` : t) : ""; };
const txtConds = l => (l || []).map(txtCond).filter(Boolean).join(" et ");
const txtCouts = l => (l || []).map(x => DEFS.couts[x.type]?.t(x)).filter(Boolean).join(" + ");
const RESTE = { dessous: "va sous le deck", melanger: "est mélangé dans le deck", defausse: "va dans la défausse", reorganiser: "est réorganisé comme vous voulez, au-dessus ou au-dessous du deck", dessous_ordre: "va sous le deck dans l'ordre de votre choix", garder: "reste sur le dessus du deck" };

const DEFS = {
  couts: {
    don_repos: { l: "Mettre des DON!! en repos", p: [N()], t: p => `Mettre ${p.n || 1} DON!! en repos` },
    don_retour: { l: "DON!! −N (retourner au deck DON!!)", p: [N()], t: p => `DON!! −${p.n || 1}` },
    defausser_main: { l: "Défausser des cartes de la main", p: [N(), ["autant", "b", "Autant que souhaité"], FAM, ["type_carte", "t", "Type de carte (option)"]], t: p => `Défausser ${p.autant ? "autant de cartes que souhaité" : (p.n || 1) + " carte(s)"}${p.type_carte ? " " + p.type_carte : ""} de la main${p.famille ? ` [${ou(p.famille)}]` : ""}` },
    reveler_main: { l: "Révéler des cartes de la main", p: [N(), ["type_carte", "t", "Type de carte (ex. Événement)"]], t: p => `Révéler ${p.n || 1} ${p.type_carte || "carte(s)"} de votre main` },
    renvoyer_perso_main: { l: "Renvoyer un de vos Personnages en main", p: [N(), FAM, ["cout_min", "n", "Coût min (option)"], CMAX], t: p => `Renvoyer ${p.n || 1} de vos Personnages${p.famille ? ` [${ou(p.famille)}]` : ""}${defini2(p.cout_min) ? ` (coût ${p.cout_min} ou plus)` : ""}${defini2(p.cout_max) ? ` (coût ${p.cout_max} ou moins)` : ""} en main` },
    deck_vers_defausse: { l: "Placer des cartes du dessus du deck dans la défausse", p: [N()], t: p => `Placer ${p.n || 1} carte(s) du dessus de votre deck dans la défausse` },
    vie_vers_main: { l: "Ajouter des cartes Vie à votre main", p: [N(), ["position", "s", "Prises", "dessus", POS]], t: p => `Ajouter ${p.n || 1} carte(s) du ${p.position === "dessous" ? "dessous" : p.position === "choix" ? "dessus ou du dessous" : "dessus"} de vos Vies à votre main` },
    vie_face_visible: { l: "Retourner des Vies face visible", p: [N()], t: p => `Retourner ${p.n || 1} carte(s) du dessus de vos Vies face visible` },
    se_repos: { l: "Mettre cette carte en repos", p: [], t: () => "Mettre cette carte en repos" },
    se_defausser: { l: "Défausser cette carte", p: [], t: () => "Défausser cette carte" },
    se_renvoyer_deck: { l: "Placer cette carte sous le deck", p: [], t: () => "Placer cette carte sous votre deck" },
    vie_vers_defausse: { l: "Placer des cartes du dessus de vos Vies dans la défausse", p: [N()], t: p => `Placer ${p.n || 1} carte(s) du dessus de vos Vies dans la défausse` },
    perdre_puissance: { l: "Perdre de la puissance (Leader et/ou Personnages)", p: [["cible", "cible", "Qui perd de la puissance", { quoi: "leader_ou_personnage", camp: "allie", tous: true }], ["valeur", "n", "Valeur (+/−)", -2000], DUREE], t: p => `${txtCible(p.cible)} : ${signe(p.valeur)} de puissance ${dur(p)}` },
    defausse_vers_deck: { l: "Placer des cartes de la défausse sous le deck", p: [N(), ["autant", "b", "1 ou plus, autant que souhaité"]], t: p => `Placer ${p.autant ? "1 carte ou plus" : (p.n || 1) + " carte(s)"} de votre défausse sous votre deck dans l'ordre de votre choix` },
    ko_perso_allie: { l: "Mettre K.O. un de vos Personnages", p: [N(), FAM], t: p => `Mettre K.O. ${p.n || 1} de vos Personnages${p.famille ? ` [${ou(p.famille)}]` : ""}` },
    autre: { l: "⚠ Autre coût (texte)", p: [["texte", "t", "Décris le coût"]], t: p => p.texte || "" }
  },
  conditions: {
    leader_famille: { l: "Votre Leader a la famille…", p: [["famille", "t", "Famille (A|B = l'une ou l'autre)"]], t: p => `votre Leader a la famille «${ou(p.famille || "?")}»` },
    leader_nom: { l: "Votre Leader s'appelle…", p: [["nom", "t", "Nom (A|B = l'un ou l'autre)"]], t: p => `votre Leader est «${ou(p.nom || "?")}»` },
    leader_couleur: { l: "Votre Leader est de couleur…", p: [["couleur", "s", "Couleur", "rouge", arr(COULS)]], t: p => `votre Leader est ${p.couleur}` },
    vie_max: { l: "Vous avez N Vies ou moins", p: [N()], t: p => `vous avez ${p.n} Vie(s) ou moins` },
    vie_min: { l: "Vous avez N Vies ou plus", p: [N()], t: p => `vous avez ${p.n} Vie(s) ou plus` },
    vie_adv_max: { l: "L'adversaire a N Vies ou moins", p: [N()], t: p => `l'adversaire a ${p.n} Vie(s) ou moins` },
    vie_adv_min: { l: "L'adversaire a N Vies ou plus", p: [N()], t: p => `l'adversaire a ${p.n} Vie(s) ou plus` },
    main_max: { l: "Vous avez N cartes en main ou moins", p: [N()], t: p => `vous avez ${p.n} carte(s) en main ou moins` },
    main_min: { l: "Vous avez N cartes en main ou plus", p: [N()], t: p => `vous avez ${p.n} carte(s) en main ou plus` },
    don_min: { l: "Vous avez N DON!! ou plus sur le terrain", p: [N()], t: p => `vous avez ${p.n} DON!! ou plus sur votre terrain` },
    don_adv_min: { l: "L'adversaire a N DON!! ou plus sur son terrain", p: [N("n", "Nombre", 5)], t: p => `l'adversaire a ${p.n} DON!! ou plus sur son terrain` },
    persos_min: { l: "Vous avez N Personnages ou plus", p: [N(), FAM], t: p => `vous avez ${p.n} Personnage(s)${p.famille ? ` [${ou(p.famille)}]` : ""} ou plus` },
    existe_carte: { l: "Il y a au moins N carte(s) précise(s) en jeu", p: [["cible", "cible", "Carte(s) cherchée(s) (« Nombre » = minimum)", { quoi: "personnage", camp: "allie", nombre: 1 }]],
      t: p => `${p.cible?.camp === "adverse" ? "l'adversaire a" : "vous avez"} au moins ${p.cible?.nombre || 1} ${QUOI[p.cible?.quoi] || "?"}${filtresCible(p.cible || {}).length ? " (" + filtresCible(p.cible).join(", ") + ")" : ""}` },
    cette_carte_cout: { l: "Cette carte a un coût de N", p: [N("n", "Coût", 0)], t: p => `cette carte a un coût de ${p.n}` },
    don_donnes_min: { l: "Au moins N de vos DON!! sont donnés à des cartes", p: [N()], t: p => `vous avez au moins ${p.n || 1} DON!! déjà donné(s)` },
    don_inferieur_adv: { l: "Vous avez autant de DON!! ou moins que l'adversaire", p: [], t: () => "vous avez autant de DON!! ou moins que l'adversaire sur le terrain" },
    leader_multicolore: { l: "Votre Leader est multicolore", p: [], t: () => "votre Leader est multicolore" },
    a_attaque_ce_tour: { l: "Cette carte a attaqué ce tour", p: [], t: () => "cette carte a attaqué durant ce tour" },
    a_joue_ce_tour: { l: "Vous avez joué une carte précise ce tour", p: [["type_carte", "t", "Type de carte (option)", "Personnage"], ["cout_min", "n", "Coût minimum (option)"]], t: p => `vous avez joué ${p.type_carte ? "un " + p.type_carte : "une carte"}${defini2(p.cout_min) ? ` de coût ${p.cout_min} ou plus` : ""} ce tour` },
    don_max: { l: "Vous avez N DON!! ou moins sur le terrain", p: [N()], t: p => `vous avez ${p.n} DON!! ou moins sur votre terrain` },
    puissance_carte_min: { l: "Cette carte a N de puissance ou plus", p: [N("n", "Puissance", 6000)], t: p => `cette carte a ${p.n} de puissance ou plus` },
    puissance_carte_max: { l: "Cette carte a N de puissance ou moins", p: [N("n", "Puissance", 4000)], t: p => `cette carte a ${p.n} de puissance ou moins` },
    leader_puissance_reduite: { l: "La puissance de votre Leader est réduite", p: [], t: () => "la puissance de votre Leader est réduite" },
    ou: { l: "Au moins une de ces conditions (OU)", p: [["sous", "conditions", "Une de ces conditions suffit"]], t: p => `(${(p.sous || []).map(txtCond).filter(Boolean).join(" OU ") || "…"})` },
    autre: { l: "⚠ Autre condition (texte)", p: [["texte", "t", "Décris la condition"]], t: p => p.texte || "" }
  },
  actions: {
    piocher: { l: "Piocher", p: [N()], t: p => `Piochez ${p.n || 1} carte(s)` },
    defausser: { l: "Faire défausser des cartes de la main", p: [["camp", "s", "Qui", "adverse", { allie: "Moi", adverse: "L'adversaire" }], N()], t: p => `${p.camp === "allie" ? "Vous défaussez" : "L'adversaire défausse"} ${p.n || 1} carte(s) de sa main` },
    ko: { l: "Mettre K.O.", p: [CIBLE], t: p => `Mettez K.O. ${txtCible(p.cible)}` },
    mettre_defausse: { l: "Placer dans la défausse (sans K.O.)", p: [CIBLE], t: p => `Placez dans la défausse ${txtCible(p.cible)}` },
    renvoyer_main: { l: "Renvoyer en main", p: [CIBLE], t: p => `Renvoyez en main ${txtCible(p.cible)}` },
    renvoyer_deck: { l: "Placer sous le deck", p: [CIBLE], t: p => `Placez sous le deck ${txtCible(p.cible)}` },
    mettre_repos: { l: "Mettre en repos", p: [CIBLE, ["pas_de_recharge", "b", "Ne se redresse pas à la prochaine Recharge adverse"]], t: p => `Mettez en repos ${txtCible(p.cible)}${p.pas_de_recharge ? " (elle ne se redressera pas lors de la prochaine phase de Recharge de l'adversaire)" : ""}` },
    activer: { l: "Activer (remettre debout)", p: [CIBLE], t: p => `Activez ${txtCible(p.cible)}` },
    puissance: { l: "Modifier la puissance", p: [CIBLE, ["valeur", "n", "Valeur (+/−)", 1000], ["par", "s", "Multiplié par chaque…", "", PAR], ["tranche", "n", "…par tranche de N (option)"], DUREE],
      t: p => `${txtCible(p.cible)} : ${signe(p.valeur)} de puissance${p.par ? ` par ${p.tranche > 1 ? "tranche de " + p.tranche + " " : ""}${PAR[p.par]}` : ""} ${dur(p)}` },
    puissance_base: { l: "Fixer la puissance de base", p: [CIBLE, ["valeur", "n", "Puissance de base", 7000], DUREE], t: p => `${txtCible(p.cible)} : puissance de base fixée à ${p.valeur} ${dur(p)}` },
    cout_modif: { l: "Modifier le coût", p: [CIBLE, ["valeur", "n", "Valeur (+/−)", -1], ["par", "s", "Multiplié par chaque…", "", PAR], DUREE], t: p => `${txtCible(p.cible)} : ${signe(p.valeur)} de coût${p.par ? ` par ${PAR[p.par]}` : ""} ${dur(p)}` },
    don_gagner: { l: "Ajouter des DON!! du deck DON!!", p: [N(), ["jusqua", "b", "Jusqu'à N"], ["etat", "s", "État", "repos", { repos: "En repos", actif: "Actifs" }], ["camp", "s", "Qui", "allie", { allie: "Moi", adverse: "L'adversaire" }], ["optionnel", "b", "Le joueur peut refuser"]], t: p => `${p.camp === "adverse" ? "L'adversaire " + (p.optionnel ? "peut ajouter" : "ajoute") : "Ajoutez"} ${p.jusqua ? "jusqu'à " : ""}${p.n || 1} DON!! du deck DON!! (${p.etat === "actif" ? "actifs" : "en repos"})` },
    don_attacher: { l: "Donner des DON!! en repos à une carte", p: [N(), ["jusqua", "b", "Jusqu'à N"], ["cible", "cible", "Cible", { quoi: "leader_ou_personnage", camp: "allie", nombre: 1, jusqua: true }]], t: p => `Donnez ${p.jusqua ? "jusqu'à " : ""}${p.n || 1} DON!! en repos à ${txtCible(p.cible)}` },
    don_activer: { l: "Activer des DON!!", p: [N(), ["jusqua", "b", "Jusqu'à N"]], t: p => `Activez ${p.jusqua ? "jusqu'à " : ""}${p.n || 1} DON!!` },
    don_egaliser: { l: "Renvoyer des DON!! pour égaler l'adversaire", p: [], t: () => "Renvoyez des DON!! de votre terrain au deck DON!! pour en avoir autant que l'adversaire" },
    chercher: { l: "Chercher dans le dessus du deck", p: [N("regarder", "Cartes regardées", 5), N("prendre", "Cartes à prendre", 1), ["memes_cartes", "b", "Regarder les mêmes cartes que la recherche précédente"], ["un_par_type", "b", "Au plus 1 carte par type"], ["type_carte", "t", "Type de carte (A|B possible)"], FAM, NOM, NOMX, COUL, ["cout_min", "n", "Coût min (option)"], CMAX, CEGAL, ["puissance_max", "n", "Puissance max (option)"], ["reste", "s", "Le reste", "dessous", { dessous: "Dessous du deck", dessous_ordre: "Dessous du deck (ordre au choix)", melanger: "Mélangé", defausse: "Défausse", reorganiser: "Réorganisé (dessus ou dessous)", garder: "Reste sur le dessus du deck" }]],
      t: p => { const f = [p.type_carte && ou(p.type_carte), ...filtres({ ...p, type_carte: undefined })];
        return `${p.memes_cartes ? "Parmi les mêmes cartes regardées" : `Regardez les ${p.regarder || 5} cartes du dessus de votre deck`}, révélez jusqu'à ${p.prendre || 1} carte${f.length ? " (" + f.join(", ") + (p.un_par_type ? ", au plus 1 par type" : "") + ")" : ""} et ajoutez-la à votre main ; le reste ${RESTE[p.reste] || RESTE.dessous}`; } },
    main_vers_deck: { l: "Placer des cartes de la main sous le deck", p: [N()], t: p => `Placez ${p.n || 1} carte(s) de votre main sous votre deck` },
    reorganiser_deck: { l: "Regarder et réorganiser le dessus du deck", p: [N("n", "Cartes regardées", 5), ["position", "s", "Replacées", "choix", POS]], t: p => `Regardez les ${p.n || 5} cartes du dessus de votre deck et replacez-les dans l'ordre de votre choix (${(POS[p.position] || POS.choix).toLowerCase()})` },
    jouer_carte: { l: "Jouer une carte gratuitement", p: [["depuis", "s", "Depuis", "main", { main: "La main", defausse: "La défausse", main_ou_defausse: "La main ou la défausse", deck: "Le deck" }], N("nombre", "Nombre de cartes", 1), ["noms_differents", "b", "Noms différents de ceux déjà joués par cet effet"], ["type_carte", "t", "Type de carte (défaut : Personnage)"], CMAX, CEGAL, FAM, NOM, NOMX, COUL, ["puissance_max", "n", "Puissance max (option)"], ["etat", "s", "Arrive…", "actif", { actif: "Actif", repos: "En repos" }], ["mot", "s", "La carte jouée gagne…", "", arr(MOTS)]],
      t: p => `Jouez gratuitement ${p.nombre || 1} ${p.type_carte || "Personnage"} depuis ${{ main: "votre main", defausse: "votre défausse", main_ou_defausse: "votre main ou votre défausse", deck: "votre deck" }[p.depuis] || "votre main"}${filtres(p).length ? " (" + filtres(p).join(", ") + ")" : ""}${p.noms_differents ? ", de noms différents" : ""}${p.etat === "repos" ? ", en repos" : ""}${p.mot ? `, puis elle gagne [${p.mot}]` : ""}` },
    jouer_cette_carte: { l: "Jouer cette carte (Déclencheur, défausse…)", p: [["etat", "s", "Arrive…", "actif", { actif: "Actif", repos: "En repos" }]], t: p => `Jouez cette carte${p.etat === "repos" ? " en repos" : ""}` },
    declencher_effet: { l: "Activer l'effet d'une carte (ex. Jouée)", p: [["decl", "s", "Effet à activer", "on_play", DEC]], t: p => `Activez l'effet [${DEC[p.decl] || "?"}] de cette carte` },
    reveler_dessus: { l: "Révéler le dessus du deck (puis si…)", p: [N(), ["declarer_couleur", "b", "Déclarer une couleur avant"], ["si", "s", "Si la carte révélée…", "", SI], ["valeur", "t", "…valeur (famille / couleur / nom / type)"], FAM, ["type_carte", "t", "Type (filtre)"], CMAX, ["alors", "actions", "Alors (« cette carte » = la carte révélée)"]],
      t: p => `${p.declarer_couleur ? "Déclarez une couleur, puis révélez" : "Révélez"} ${p.n || 1} carte(s) du dessus de votre deck${p.si ? `. Si elle ${p.si === "filtre" ? `correspond à (${[p.type_carte, ...filtres(p)].filter(Boolean).join(", ")})` : SI[p.si] + (["famille", "couleur", "nom", "type_carte"].includes(p.si) ? ` «${p.valeur || "?"}»` : "")} : ${txtActs(p.alors)}` : ""}` },
    recuperer: { l: "Récupérer de la défausse en main", p: [["type_carte", "t", "Type de carte (option)"], COUL, CMAX, FAM, NOM, NOMX], t: p => `Ajoutez à votre main 1 ${p.type_carte || "carte"} de votre défausse${filtres(p).length ? " (" + filtres(p).join(", ") + ")" : ""}` },
    vie_ajouter: { l: "Ajouter des cartes aux Vies", p: [["depuis", "s", "Depuis", "deck", { deck: "Dessus du deck", main: "La main", defausse: "La défausse", main_ou_defausse: "La main ou la défausse" }], N(), ["jusqua", "b", "Jusqu'à N"], ["face_visible", "b", "Face visible"], ["type_carte", "t", "Type de carte (option)"], FAM, CMAX], t: p => `Ajoutez ${p.jusqua ? "jusqu'à " : ""}${p.n || 1} carte(s)${p.type_carte ? " " + p.type_carte : ""}${filtres(p).length ? " (" + filtres(p).join(", ") + ")" : ""} ${{ deck: "du dessus de votre deck", main: "de votre main", defausse: "de votre défausse", main_ou_defausse: "de votre main ou de votre défausse" }[p.depuis] || "du dessus de votre deck"} au-dessus de vos Vies${p.face_visible ? ", face visible" : ""}` },
    vie_vers_main: { l: "Prendre une Vie en main", p: [N()], t: p => `Ajoutez ${p.n || 1} carte(s) du dessus de vos Vies à votre main` },
    vie_defausser: { l: "Défausser une Vie", p: [["camp", "s", "Qui", "adverse", { allie: "Moi", adverse: "L'adversaire" }], N()], t: p => `Défaussez ${p.n || 1} carte(s) du dessus des Vies ${p.camp === "allie" ? "de votre camp" : "de l'adversaire"}` },
    regarder_vie: { l: "Regarder des Vies (et les replacer)", p: [["camp", "s", "Quelles Vies", "choix", { allie: "Les vôtres", adverse: "Celles de l'adversaire", choix: "Au choix" }], N("n", "Jusqu'à N cartes", 1)], t: p => `Regardez jusqu'à ${p.n || 1} carte(s) du dessus des Vies ${{ allie: "de votre camp", adverse: "de l'adversaire", choix: "de votre camp ou de l'adversaire" }[p.camp] || ""} et replacez-la(les) au-dessus ou au-dessous` },
    infliger_degats: { l: "Infliger des dégâts à l'adversaire", p: [N()], t: p => `Infligez ${p.n || 1} dégât(s) à l'adversaire` },
    mot_cle: { l: "Donner un mot-clé", p: [CIBLE, ["mot", "s", "Mot-clé", "Initiative", arr(MOTS)], DUREE], t: p => `${txtCible(p.cible)} gagne [${p.mot}] ${dur(p)}` },
    interdire: { l: "Interdire une action à des cartes", p: [CIBLE, ["quoi", "s", "Ne peut pas…", "attaquer", INTERDIT], DUREE], t: p => `${txtCible(p.cible)} ne peut pas ${INTERDIT[p.quoi] || "?"} ${dur(p)}` },
    interdire_jouer: { l: "Interdire de jouer certaines cartes", p: [["camp", "s", "Qui", "allie", { allie: "Moi", adverse: "L'adversaire" }], ["type_carte", "t", "Type de carte (option)"], ["cout_base_min", "n", "Coût de base minimum (option)"], DUREE],
      t: p => `${p.camp === "adverse" ? "L'adversaire ne peut" : "Vous ne pouvez"} pas jouer de carte${p.type_carte ? " " + p.type_carte : ""}${defini2(p.cout_base_min) ? ` de coût de base ${p.cout_base_min} ou plus` : ""} ${dur(p)}` },
    interdire_joueur: { l: "Interdire une action à un joueur", p: [["camp", "s", "Qui", "allie", { allie: "Moi", adverse: "L'adversaire" }], ["quoi", "s", "Ne peut pas…", "vie_vers_main", { vie_vers_main: "ajouter de cartes de Vie à sa main grâce à ses effets" }], DUREE], t: p => `${p.camp === "adverse" ? "L'adversaire ne peut" : "Vous ne pouvez"} pas ajouter de carte de ${p.camp === "adverse" ? "sa" : "votre"} Vie à ${p.camp === "adverse" ? "sa" : "votre"} main grâce à ses effets ${dur(p)}` },
    nom_equivalent: { l: "Compte aussi comme nommée… (selon les règles)", p: [["noms", "t", "Noms supplémentaires (A|B)"]], t: p => `Cette carte a aussi le nom ${ou(p.noms || "?")} selon les règles` },
    melanger_deck: { l: "Mélanger le deck", p: [], t: () => "Mélangez votre deck" },
    si: { l: "Si (condition) alors… (sous-effet)", p: [["conditions", "conditions", "Si"], ["alors", "actions", "Alors"]], t: p => `Puis, si ${txtConds(p.conditions) || "…"} : ${txtActs(p.alors)}` },
    option_payante: { l: "Vous pouvez payer un coût pour… (sous-effet)", p: [["couts", "couts", "Vous pouvez payer"], ["alors", "actions", "Alors"]], t: p => `Puis, vous pouvez (${txtCouts(p.couts) || "…"}) : ${txtActs(p.alors)}` },
    plus_tard: { l: "Plus tard (fin du tour…)", p: [["quand", "s", "Quand", "fin_tour", { fin_tour: "À la fin de ce tour" }], ["alors", "actions", "Alors"]], t: p => `À la fin de ce tour : ${txtActs(p.alors)}` },
    choix: { l: "Choisir l'un des effets suivants", p: [["opt1", "actions", "Choix 1"], ["opt2", "actions", "Choix 2"], ["opt3", "actions", "Choix 3 (option)"], N("annul_don", "L'adversaire peut renvoyer N DON!! pour annuler (option)", "")],
      t: p => `Choisissez l'un : (1) ${txtActs(p.opt1)} (2) ${txtActs(p.opt2)}${p.opt3 ? ` (3) ${txtActs(p.opt3)}` : ""}${p.annul_don ? ` ; l'adversaire peut renvoyer ${p.annul_don} DON!! à son deck DON!! pour annuler` : ""}` },
    personnalise: { l: "⚠ Autre effet (texte, à faire coder)", p: [["texte", "t", "Décris l'effet précisément"]], t: p => `⚠ ${p.texte || "?"}` }
  }
};

function texteEffet(e) {
  const fd = e.decl_filtre ? filtresDecl(e.decl_filtre) : [], cs = e.decl_cause ? CAUSES[e.decl_cause] : "";
  const filt = fd.length || cs ? ` (${[...fd, cs].filter(Boolean).join(", ")})` : "";
  const pre = [DEC[e.decl] && `[${DEC[e.decl]}${filt}]`, e.pendant && `[${PENDANT[e.pendant]}]`, e.une_fois && "[Une fois par tour]", e.don_requis && `[DON!! ×${e.don_requis}]`].filter(Boolean).join(" ");
  const cout = txtCouts(e.couts), cond = txtConds(e.conditions), act = (e.actions || []).map(a => DEFS.actions[a.type]?.t(a)).filter(Boolean);
  return [pre, cout && `Coût : ${cout} →`, cond && `Si ${cond} :`, act.length && act.join(" ; ") + "."].filter(Boolean).join(" ");
}
if (typeof module !== "undefined") module.exports = { DEC, DECL_FILTRE, DECL_CAUSE, CAUSES, PENDANT, MOTS, DUREES, DEFS, texteEffet, txtCible };
