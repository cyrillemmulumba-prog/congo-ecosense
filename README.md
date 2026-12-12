# Congo EcoSense

Site de présentation du projet Congo EcoSense : observation, mesure et restauration des terres dans la zone pilote de Ngandajika (province de Lomami, RDC).

## Mettre à jour les données

Le graphique de perte de couvert arboré lit le fichier `donnees.json` :

```json
{"ans": [2001, 2002], "ha": [120.5, 98.2], "src": "Global Forest Watch", "maj": "12 décembre 2026"}
```

- `ans` : les années
- `ha` : la perte de couvert arboré en hectares pour chaque année (seuil de densité de 30 %)
- `src` : la source
- `maj` : la date de mise à jour

La série intégrée couvre 2001 à 2025 et figure aussi dans `donnees-ngandajika-gfw.csv`. Elle a été interrogée le 12 décembre 2026 dans l'API Global Forest Watch : UMD Tree Cover Loss v1.13, seuil de couvert arboré de 30 % en 2000. Le calcul utilise la géométrie ADM2 de Ngandajika (référentiel géographique commun OCHA RDC, millésime 2019) publiée par geoBoundaries.

La requête spatiale a utilisé la géométrie `Ngandajika` (`shapeID` `63176286B5322857834849`) et cette agrégation :

```sql
SELECT umd_tree_cover_loss__year AS year, SUM(area__ha) AS ha
FROM data
WHERE umd_tree_cover_density_2000__threshold = 30
GROUP BY umd_tree_cover_loss__year
ORDER BY umd_tree_cover_loss__year
```

La perte de couvert arboré détectée par satellite ne signifie pas automatiquement une déforestation permanente. Les mesures sont des estimations surfaciques et dépendent du jeu de données, du seuil et de la limite administrative retenue.

Pour mettre à jour, remplacer `donnees.json` avec la nouvelle série annuelle, puis publier le changement. Garder `ans` et `ha` alignés : chaque valeur de `ha` correspond à l'année au même rang dans `ans`.

## Publier avec GitHub Pages

1. Créer un dépôt public nommé `congo-ecosense` sur GitHub.
2. Depuis ce dossier, connecter le dépôt et publier la branche `main` :

   ```sh
   git remote add origin https://github.com/VOTRE-IDENTIFIANT/congo-ecosense.git
   git push -u origin main
   ```

   Remplacer `VOTRE-IDENTIFIANT` par le nom du compte GitHub.
3. Dans le dépôt GitHub, ouvrir **Settings → Pages**, choisir **Deploy from a branch**, puis `main` et `/ (root)`, et enregistrer.
4. Après la publication, le site sera disponible à `https://VOTRE-IDENTIFIANT.github.io/congo-ecosense/`.

## Sources

- Perte de couvert arboré : [Global Forest Watch Data API, jeu UMD Tree Cover Loss](https://data-api.globalforestwatch.org/dataset/umd_tree_cover_loss/v1.13/metadata)
- Limite ADM2 de Ngandajika : [geoBoundaries, RDC ADM2](https://www.geoboundaries.org/api/current/gbOpen/COD/ADM2/), référentiel OCHA RDC, millésime 2019
- Carte des pertes : tuiles UMD Tree Cover Loss v1.13 de Global Forest Watch; fond cartographique OpenStreetMap; affichage interactif avec Leaflet 1.9.4
- Export tabulaire livré : `donnees-ngandajika-gfw.csv`
