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

Le fichier fourni est volontairement vide : aucune série de perte de couvert arboré n'a encore été téléchargée. Le graphique reste donc en préparation jusqu'à l'ajout de données vérifiées.

Pour mettre à jour, remplacer ce fichier à partir du CSV téléchargé sur Global Forest Watch, puis publier le changement.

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

- Limites administratives : geoBoundaries (licence ouverte)
- Perte de couvert arboré : Global Forest Watch
