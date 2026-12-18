# Congo EcoSense – site web

Site du projet Congo EcoSense (zone pilote : Ngandajika, Lomami, RDC).

## Contenu du dossier

- `index.html` : accueil (présentation et accès aux rubriques)
- `zone-pilote.html`, `cultures.html`, `volets.html`, `phase-1.html`,
  `carbone.html`, `carte.html`, `contact.html` : une page par rubrique
- `style.css` : styles partagés par toutes les pages
- `carte.js` : carte interactive, graphique et lecture des données (utilisé par `carte.html`)
- `donnees.json` (facultatif) : données de perte de couvert forestier pour le graphique.
  Sans ce fichier, la page Carte affiche « En attente des premières données ».

## Mise en ligne sur GitHub Pages

Le dépôt local est dans `~/Documents/MAAT/congo-ecosense`. Après avoir copié les fichiers :

```bash
cd ~/Documents/MAAT/congo-ecosense
git add .
git commit -m "Site en plusieurs pages"
git push -u origin main
```

Au mot de passe, coller un jeton GitHub (Personal Access Token, droit `repo`).
Puis sur GitHub : Settings > Pages > branche `main`, dossier `/ (root)`.
Adresse : https://cyrillemmulumba-prog.github.io/congo-ecosense/

## Format de donnees.json

```json
{
  "ans": [2001, 2002, 2003],
  "ha": [120.5, 98.2, 143.0],
  "src": "Global Forest Watch",
  "maj": "18 décembre 2026"
}
```

`carte.js` sait aussi lire un export CSV de Global Forest Watch (format long avec une colonne
année, ou format large `tc_loss_ha_2001`, `tc_loss_ha_2002`…), en gardant le seuil de 30 %.
