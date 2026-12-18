# Données climatiques — Congo EcoSense

Ce dossier documente les sources et le schéma de travail. Il ne contient pas encore de série météorologique extraite pour Ngandajika.

## Source 1 — Archives météorologiques INERA

- Dépôt : https://doi.org/10.5281/zenodo.18770063
- Fichiers annoncés dans le dépôt : `INERA_Stations_Data.xlsx` et `metadata_INERA_stations.xlsx`.
- Licence annoncée : CC BY 4.0.
- Le réseau comprend 37 stations. La station de Gandajika (n° 405 ; 6°45′ S, 23°57′ E ; 780 m) est l'une des cinq stations de validation de la transcription (Muheki et al. 2026, section 2.4.1, figure 6). Dans le jeu Zenodo, ses températures journalières couvrent 1960–1990 ; aucune valeur après 1990.
- Les relevés post-1960 de l'INERA couvrent surtout 1960 aux années 1990, quelques stations jusqu'au début des années 2000 ; les archives antérieures (INEAC, à partir de 1908 pour certaines stations) sont conservées en Belgique ; les dates, variables et lacunes doivent être vérifiées station par station.
- Étude associée : https://esd.copernicus.org/articles/17/1455/2026/

**Ne pas** présenter la période du réseau comme celle de Gandajika. Examiner d'abord le classeur de métadonnées et le classeur de données. Les indicateurs de validation publiés pour plusieurs stations ne sont pas des métriques spécifiques à Gandajika.

## Source 2 — CHIRPS v3 mensuel Afrique

- Documentation : https://www.chc.ucsb.edu/data/chirps3
- Fichiers GeoTIFF mensuels Afrique : https://data.chc.ucsb.edu/products/CHIRPS/v3.0/monthly/africa/tifs/
- DOI : 10.15780/G2JQ0P
- Licence : CC BY 4.0.
- Période : 1981 à proche présent ; préférer le produit final lorsque disponible.
- Résolution : 0,05°.

Les valeurs de CHIRPS sont des estimations en grille. Pour créer une moyenne territoriale de Ngandajika, utiliser une limite GeoJSON versionnée, documenter le référentiel, le millésime, le nombre de pixels valides et la méthode d'agrégation. Le script `../outils/extraire_chirps_ngandajika.py` réalise cette extraction si les dépendances et le GeoJSON sont fournis.

## Schéma CSV canonique

Le fichier `modele-observations-climat.csv` donne les colonnes recommandées pour une série INERA normalisée. Garder les valeurs brutes et les indicateurs QA/QC ; ne pas supprimer silencieusement les observations signalées.

Pour CHIRPS, le fichier d'agrégation doit avoir au minimum `year`, `month`, `mean_precip_mm`, `median_precip_mm`, `valid_pixels`, `boundary_version` et `source_file`.

## CHIRPS v3 — précipitations mensuelles de Ngandajika

- `chirps-ngandajika-mensuel.csv` : 551 mois (1981-01 à 2026-11), moyenne des 185 pixels CHIRPS v3 (0,05°) dont le centre est dans le territoire de Ngandajika (geoBoundaries COD ADM2).
- `chirps-ngandajika-mensuel.meta.json` : source, licence (CC BY 4.0), périmètre, méthode, limites.
- `chirps-ngandajika-rapport-qualite.json` : mois manquants, pixels, climatologie, mois atypiques (signalés, non supprimés), cumuls annuels.
- Chaîne reproductible : `outils/telecharger_chirps_ngandajika.py` → `outils/extraire_chirps_ngandajika.py` → `outils/rapport_chirps_ngandajika.py`.

Ce sont des estimations spatiales, pas des relevés de station : ne pas les fusionner avec les observations INERA.

## ESA WorldCover 2021 — occupation du sol de Ngandajika

- `occupation-sol-ngandajika.csv` : surface (km², sur l'ellipsoïde) et part de chaque classe WorldCover dans le territoire (pixels de 10 m dont le centre est dans le polygone geoBoundaries).
- `occupation-sol-ngandajika.meta.json` : source (DOI 10.5281/zenodo.7254221, CC BY 4.0), attribution, méthode, limites, empreintes des extraits.
- Script : `outils/occupation_sol_ngandajika.py` (extraits des tuiles S09E021 et S09E024 conservés hors dépôt).

## MODIS MCD64A1 v061 — feux de végétation de Ngandajika

- `feux-ngandajika-mensuel.csv` : surface brûlée (km²) et part du territoire pour chaque mois de 2000-11 à 2026-10 ; surface de couvert arboré WorldCover 2021 située dans les pixels brûlés ; pixels non cartographiés.
- `feux-ngandajika-annuel.csv` : surface brûlée au moins une fois dans l'année, part du territoire, part du couvert arboré touchée, mois manquants (`annee_complete = non` : années exclues des moyennes).
- `feux-ngandajika.meta.json` : source (DOI 10.5067/MODIS/MCD64A1.061), accès, méthode, régime mensuel moyen, mois manquants, limites.
- Script : `outils/feux_ngandajika.py` (fenêtres Burn_Date de la tuile h20v09 conservées hors dépôt, avec empreintes SHA-256).

Pixels de 500 m : les petits feux et les feux peu intenses sont souvent manqués, les surfaces sont des minimums. Politique LP DAAC : aucune restriction de réutilisation, de vente ou de redistribution ; citation demandée (Giglio et al., MCD64A1 v061, DOI 10.5067/MODIS/MCD64A1.061, NASA EOSDIS LP DAAC).
