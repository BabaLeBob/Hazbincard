# Clicker – Hazbin Hotel

Fichiers à ajouter à côté de tes fichiers existants (aucun fichier existant n'est modifié) :

| Fichier | Rôle |
|---|---|
| `clicker.html`, `clicker.css`, `clicker.js` | Le jeu |
| `clicker-schema.js` | Types de bonus, valeurs par défaut et calculs (partagé jeu/admin) |
| `clicker.json` | **Toutes les données du jeu** (pièces, personnages, raretés, VIP, bonus des cartes…) |
| `clicker-admin.html`, `clicker-admin.css`, `clicker-admin.js` | Menu admin |

La page du jeu ajoute elle-même « Clicker » dans le menu. L'admin s'ouvre via `clicker-admin.html` (ajoute un lien dans ton menu ou dans `admin.html` si tu veux).

## Le jeu
- Clique sur l'hôtel pour accueillir des **clients** (la monnaie). Achète des **pièces** (×1, ×10, ×100, Max) qui produisent des clients par seconde ; le coût augmente à chaque achat.
- **Personnages** : recrutés contre des clients (parfois après avoir acheté certaines pièces). Chacun donne ses bonus (clic, production d'une pièce, réduction des coûts, VIP…) et dispose d'**emplacements d'équipement**.
- **Mini boosters** : ouvrent des cartes du site (celles de `cartes.json`). Une carte **équipée** sur un personnage active son bonus. Par défaut elle renforce les bonus du personnage qui la porte ; si c'est le personnage dont elle porte le nom, **affinité** (bonus doublé par défaut). Une carte sans personnage donne un petit bonus global. Les doublons renforcent la carte. Bouton « Équiper automatiquement » pour aller vite.
- **Équipement** : chaque carte peut prendre plusieurs emplacements, être équipée sur plusieurs personnages à la fois, ou être réservée à certains personnages (tout se règle par carte dans l'admin).
- **Combos** : onglet ✨. Exemples fournis : *Duo infernal* (Husk + Angel Dust sur le même personnage), *La triplette des Vees* (3 cartes de la famille Les Vees), *Équipé de pied en cap* (emplacements pleins), des combos de collection, des combos secrets…
- **Clients VIP** (🎩) : apparaissent au hasard, un clic donne un pourboire ou une ruée.
- Gains hors-ligne, sauvegarde automatique dans le navigateur, export/import de sauvegarde.

## L'admin
Ouvre le dossier du site (Chrome/Edge) : `clicker.json` s'enregistre automatiquement. Sans dossier : import/téléchargement.
- **Général** : emplacements par défaut, affinité, nom, monnaie, clic de base, croissance des coûts, boosters (taille, prix, garantie de rareté, doublons), hors-ligne, VIP.
- **Pièces** : nom, emoji/image, coût, production, croissance ; ajout, ordre, suppression.
- **Personnages** : coût, condition (pièce requise), alias pour lier les cartes, liste de bonus.
- **Raretés & VIP** : chance de tirage et bonus par défaut de chaque rareté ; événements VIP.
- **Combos** : crée tes propres combos : portée (sur un personnage / global), conditions (cartes précises portées ensemble, N cartes d'une famille/rareté/série/type, collection, personnages recrutés, pièces…), bonus accordés, secret ou non.
- **Cartes** : pour chacune des cartes : personnage lié (affinité), effet par défaut ou personnalisé, équipable sur N personnages, emplacements occupés, affinité, réservée à certains personnages, exclusion des boosters.
- **Équilibrage** : simule un joueur qui achète au mieux et donne le temps d'obtention de chaque pièce/personnage.

## À savoir
- Les chiffres par défaut sont un point de départ (rythme proche de Cookie Clicker) à ajuster avec l'onglet Équilibrage.
- Ne change pas l'« id » d'une pièce ou d'un personnage déjà utilisé : les sauvegardes des joueurs s'y réfèrent (le nom, lui, se change librement).
- La progression de chaque joueur est dans son navigateur ; changer `clicker.json` ne la remet pas à zéro.
- Nouveaux types de bonus (utilisables partout) : production fixe par exemplaire d'une pièce, clic par exemplaire, +% par personnage recruté, +% par carte possédée, production ×N, cartes en plus par booster, chance de raretés élevées, recrutement moins cher.
- Les anciennes sauvegardes sont converties : les cartes déjà possédées sont équipées automatiquement.
