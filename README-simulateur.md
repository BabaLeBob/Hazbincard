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
- **Clic** sur une de tes cartes : une barre d'actions s'affiche en haut de la colonne de droite (Jouer, Attaquer, +1 DON!!, Activer…). Les actions impossibles sont grisées avec la raison. **Double-clic** = action par défaut (jouer une carte de la main / attaquer).
- **Ciblage sur le plateau** : attaque, K.O., repos, blocage… les cartes ciblables clignotent en rouge, tu cliques directement dessus. **Échap** annule une attaque ou désélectionne. Les choix de cartes hors plateau (main, défausse, deck) s'ouvrent dans une fenêtre ; quand l'ordre compte, les cartes se numérotent dans l'ordre des clics.
- Cartes vertes = jouables, orangées = prêtes à attaquer, pastille jaune = coût. **Espace / Entrée** = fin du tour. Suivi des phases, notifications (début de tour, Vie perdue, K.O.), sons (🔊 pour couper), animations.
- Fin de partie : **Revanche** (solo), revoir le plateau, retour au menu.
- Écran étroit : la main défile, la barre d'actions passe en bandeau fixe en bas.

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
