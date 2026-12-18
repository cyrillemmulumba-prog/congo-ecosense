# Congo EcoSense — site V2

En ligne : https://cyrillemmulumba-prog.github.io/congo-ecosense/

Cette version est une refonte de l’interface du site à partir de l’archive fournie. Elle conserve la carte administrative intégrée et distingue explicitement les objectifs, les hypothèses et les éléments non encore réalisés.

## Prévisualiser le site en local

1. Ouvrez un terminal dans le dossier du site.
2. Lancez :

   ```bash
   python3 -m http.server 8000 --bind 127.0.0.1
   ```

4. Dans Google Chrome, ouvrez : http://127.0.0.1:8000
5. Pour arrêter le serveur, revenez au terminal et faites `Ctrl+C`.

Il est préférable d’utiliser le petit serveur local plutôt que d’ouvrir directement `index.html` en `file://`, car certains navigateurs bloquent le chargement des fichiers JSON locaux.

## Contenu

- `index.html` : accueil refondu
- `zone-pilote.html` : territoire de Ngandajika
- `approche.html` : méthodologie et données
- `cultures.html` : cultures et espèces candidates
- `volets.html` : les quatre composantes
- `phase-1.html` : feuille de route indicative 2027
- `carte.html` + `carte.js` : carte interactive et aperçu CSV local
- `avancement.html` : état documentaire et preuves à produire
- `impact.html` : indicateurs sociaux et économiques
- `carbone.html` : cadre conceptuel de mesure du carbone
- `partenaires.html` : besoins de collaboration et budget par lots
- `contact.html` : coordonnées de contact
- `assets/logo.svg` : identité visuelle locale

## Fonctionnement des données

Le graphique de la page Carte lit `donnees.json` (série Global Forest Watch 2001–2025 pour Ngandajika, déjà présente dans le dépôt).

Le CSV sélectionné sur la page Carte est lu uniquement dans le navigateur et sert à une prévisualisation locale. Il n’est ni téléversé ni enregistré. Le mécanisme dépendant de `window.claude` présent dans le prototype précédent a été supprimé.

Format minimal de `donnees.json` :

```json
{
  "ans": [2001, 2002, 2003],
  "ha": [120.5, 98.2, 143.0],
  "src": "Nom et version de la source",
  "maj": "AAAA-MM-JJ",
  "zone": "Périmètre exact",
  "seuil": "Seuil de couvert arboré utilisé",
  "licence": "Licence ou conditions d’utilisation"
}
```

Ne remplacez pas les exemples ci-dessus par des estimations. Le seuil, le périmètre et les unités doivent correspondre à l’export source réellement utilisé.

## Avant la mise en ligne

- Vérifier les textes scientifiques et les références officielles.
- Confirmer les coordonnées et la superficie à partir de sources traçables.
- Vérifier la source, version, licence et attribution de la géométrie intégrée à la carte.
- Ajouter `donnees.json` seulement après validation des données.
- Vérifier les paramètres GitHub Pages et les URL canoniques.
- Ne pas annoncer de partenariat, de résultats de terrain ou de crédits carbone non confirmés.

Le site reste un site statique : le contact ouvre le logiciel de messagerie de l’utilisateur. Aucun backend de formulaire n’est installé.
