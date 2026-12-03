# Hazbincard

- `index.html` : toutes les cartes (filtres : nom, série, couleurs)
- `deck.html` : créateur de deck (51 cartes max, 4 exemplaires max, sauvegarde auto, export/import .txt)
- `admin.html` : édition locale de `cartes.json` (Chrome ou Edge)

## Ajouter des cartes
1. Ouvre `admin.html` (via Live Server ou `localhost`), clique « Ouvrir le dossier du site » et choisis le dossier du projet.
2. Indique la série, puis glisse les images : elles sont copiées dans `images/` et le chemin est enregistré dans `cartes.json`.
3. Complète le nom et les couleurs sur chaque carte. Tout est enregistré automatiquement.

Nouvelle série : tape simplement un nouveau nom (ex. « Série 2 ») dans le champ « Série des nouvelles cartes ».
