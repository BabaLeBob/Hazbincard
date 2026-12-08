# Simulateur Hazbincard

Fichiers à ajouter à côté de tes fichiers existants :

| Fichier | Rôle |
|---|---|
| `simulateur.html` | La page (onglets « Solo (contre l'IA) » et « 🌐 En ligne ») |
| `sim.css` | Styles |
| `sim-moteur.js` | Règles du One Piece TCG + effets de `effets.json` (sans interface, utilisable dans Node) |
| `sim-ia.js` | Adversaire IA (mode solo) |
| `sim-ui.js` | Plateau, barre d'actions, ciblage, fiches de cartes, fenêtres de choix |
| `sim-reseau.js` / `sim-online.js` | Multijoueur en ligne (salles publiques, spectateurs, chat) |
| `sim-test.js` | Tests sans navigateur (voir plus bas) |
| `sw.js`, `style.css` | Mis à jour : le simulateur fonctionne hors ligne ; menu mobile corrigé |

Pour un lien dans le menu : ajoute `["simulateur.html", "Simulateur"]` à `pages` dans `barreNav` (`common.js`) — sinon le lien est ajouté automatiquement par `sim-ui.js`.

## Jouer
- **Tapis de jeu** : ton camp en bas, l'adversaire en haut, chacun avec ses zones (5 Personnages, Leader, Lieu, deck, défausse, pile de Vies, zone DON!!, pile de DON!!). **La couleur de chaque tapis suit les couleurs du Leader** (dégradé si le Leader a deux couleurs). Ta main est en éventail sous le tapis (cartes jouables en bleu, prêtes à attaquer en jaune) ; la main adverse est face cachée en haut à droite.
- **Glisser-déposer** (souris et tactile) : tire une carte de ta main **sur ton tapis** pour la jouer ; tire un de tes Personnages ou ton Leader **sur une carte adverse** pour l'attaquer ; tire un **jeton DON!! actif sur une de tes cartes** pour le lui donner. Les cibles possibles s'allument pendant que tu glisses, et une action impossible affiche sa raison.
- **Clic** sur une de tes cartes : ses actions apparaissent dans le panneau de droite (Jouer, Attaquer, +1 DON!!, Activer…). **Double-clic** = action par défaut.
- **Ciblage sur le plateau** (K.O., repos, blocage…) : les cartes ciblables clignotent en rouge ; **flèche d'attaque** pendant le combat ; **Échap** annule.
- **Survol** : grand aperçu à gauche (si la place le permet) et fiche détaillée dans le panneau de droite, avec le **texte de la carte** saisi dans l'éditeur d'effets.
- **Panneau de droite** : consigne en cours, « En focus » pendant un combat, phases, bouton **Fin du tour** (ou Espace / Entrée), journal avec noms de cartes en pastilles. 🔊 sons, ⛶ plein écran, 🏳 abandonner.
- Fin de partie : **Revanche**, revoir le plateau, retour au menu.
- **Dos des cartes** : le simulateur utilise `images/dos.png` (dessin intégré à `sim.css` si le fichier est absent).

## Texte des cartes et correction des effets
Dans l'éditeur d'effets (`effets.html`), chaque carte a un champ **« Texte de la carte »** : recopie-y l'effet tel qu'il est écrit. Il est enregistré dans `effets.json` (clé `texte`), affiché dans le simulateur, et sert ensuite à coder / corriger les effets. Les filtres « Sans texte saisi » / « Avec texte saisi » aident à suivre l'avancement ; les blocs structurés restent facultatifs.

## Multijoueur en ligne (GitHub Pages)
GitHub Pages ne peut pas faire tourner de serveur. L'**hôte exécute la partie** dans son navigateur (le moteur fait foi) ; l'adversaire et les spectateurs ne reçoivent que leur *vue* (jamais la main de l'autre). Les salles publiques passent par un broker MQTT public (`broker.emqx.io`, puis `broker.hivemq.com`). Decks légaux obligatoires. Les deux joueurs doivent avoir les mêmes `cartes.json` / `effets.json`.
Limites : si l'hôte ferme son onglet la partie s'arrête ; un broker public est sans comptes (suffisant entre amis). Ton propre broker : `localStorage.setItem("hazbin-broker", "wss://ton-broker:8884/mqtt")` ou `?broker=wss://…`.

## Règles et effets gérés
- **Règles** : mise en place et mulligan, phases, DON!!, combat (Bloqueur, Contre, Déclencheur), Initiative, Double attaque, Bannissement, limites de terrain, victoire. Restrictions de deck du Leader (familles autorisées **et interdites**).
- **Effets** : **tout le vocabulaire de `effets-schema.js`** : conditions (dont NON / OU), coûts, sous-effets (« Puis… », « Si… alors », « Vous pouvez payer… »), choix entre plusieurs effets (avec annulation adverse), effets différés (fin de tour), remplacements (Charlie, Vox), recherche / réorganisation du deck, Vies (face visible, regarder, dégâts), puissance « par chaque… », durées (fin du tour adverse, prochaine Recharge…), déclencheurs (début de tour, DON!! retourné, Vie quittée, défausse par effet, Personnage mis en repos…), cartes en main (coût réduit).
- Ce qui reste manuel : les blocs « ⚠ Autre effet / coût / condition » (texte libre) — signalés dans le journal ; utilise alors les **outils manuels** (panneau de droite ou fiche de la carte).
- Choix de conception : « Jouer cette carte » dans un « révéler le dessus du deck » joue la carte révélée ; « Modifier le coût » d'un Personnage allié peut viser la main ; une condition « autre » est considérée comme non remplie ; une note « Auto : … » dans effets.json n'est qu'un mémo (aucun avertissement en jeu).

## Tests
```
node sim-test.js . 300          # 300 parties IA contre IA (erreurs, blocages, effets non gérés)
node sim-test.js . 0 effets     # exécute TOUS les effets de TOUTES les cartes (conditions, coûts, actions, déclencheurs)
```
À relancer après chaque modification de `effets.json` ou du moteur.
