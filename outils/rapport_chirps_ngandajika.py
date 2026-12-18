#!/usr/bin/env python3
"""Rapport de qualité et métadonnées de la série CHIRPS v3 mensuelle de Ngandajika.

Usage :
  python3 outils/rapport_chirps_ngandajika.py --csv data/chirps-ngandajika-mensuel.csv \
      --manifeste DOSSIER/manifeste.csv --limite-meta DOSSIER_GEOB/geoboundaries-api-metadata.json \
      --sortie data/

Entrées : le CSV produit par extraire_chirps_ngandajika.py et le manifeste de
telecharger_chirps_ngandajika.py. Sorties : chirps-ngandajika-rapport-qualite.json et
chirps-ngandajika-mensuel.meta.json. Le script ne modifie aucune valeur : il signale.
"""
from __future__ import annotations

import argparse
import csv
import json
import statistics
from collections import defaultdict
from datetime import date
from pathlib import Path


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--csv", type=Path, required=True)
    p.add_argument("--manifeste", type=Path, required=True)
    p.add_argument("--limite-meta", type=Path, required=True)
    p.add_argument("--sortie", type=Path, default=Path("data"))
    a = p.parse_args()

    rows = list(csv.DictReader(a.csv.open(encoding="utf-8")))
    for r in rows:
        r["year"], r["month"] = int(r["year"]), int(r["month"])
        r["mean_precip_mm"] = float(r["mean_precip_mm"])
        r["valid_pixels"], r["invalid_pixels"] = int(r["valid_pixels"]), int(r["invalid_pixels"])
    man = {m["fichier_source"]: m for m in csv.DictReader(a.manifeste.open(encoding="utf-8"))}
    geo = json.loads(a.limite_meta.read_text(encoding="utf-8"))

    present = {(r["year"], r["month"]) for r in rows}
    first, last = min(present), max(present)
    attendus = [(y, m) for y in range(first[0], last[0] + 1) for m in range(1, 13) if first <= (y, m) <= last]
    manquants = [f"{y}-{m:02d}" for y, m in attendus if (y, m) not in present]

    pix = [r["valid_pixels"] for r in rows]
    mode_pix = statistics.mode(pix)
    pix_anormaux = [f"{r['year']}-{r['month']:02d} ({r['valid_pixels']})" for r in rows if r["valid_pixels"] != mode_pix]
    invalides = [f"{r['year']}-{r['month']:02d} ({r['invalid_pixels']})" for r in rows if r["invalid_pixels"]]

    par_mois = defaultdict(list)
    for r in rows:
        par_mois[r["month"]].append(r["mean_precip_mm"])
    clim = {m: (statistics.fmean(v), statistics.pstdev(v), min(v), max(v)) for m, v in sorted(par_mois.items())}
    atypiques = []
    for r in rows:
        moy, et, _, _ = clim[r["month"]]
        if et > 0 and abs(r["mean_precip_mm"] - moy) > 3 * et:
            atypiques.append({"mois": f"{r['year']}-{r['month']:02d}", "mm": r["mean_precip_mm"],
                              "moyenne_mois_mm": round(moy, 1), "ecart_types": round((r["mean_precip_mm"] - moy) / et, 2)})
    annees_completes = sorted({y for y, _ in present if all((y, m) in present for m in range(1, 13))})
    cumuls = {y: round(sum(r["mean_precip_mm"] for r in rows if r["year"] == y), 1) for y in annees_completes}

    recents = sorted(rows, key=lambda r: (r["year"], r["month"]))[-3:]
    rapport = {
        "serie": a.csv.name,
        "periode": f"{first[0]}-{first[1]:02d} à {last[0]}-{last[1]:02d}",
        "mois_presents": len(present), "mois_attendus": len(attendus), "mois_manquants": manquants,
        "pixels_valides_par_mois": {"valeur_habituelle": mode_pix, "mois_differents": pix_anormaux},
        "pixels_invalides": invalides or "aucun",
        "climatologie_mensuelle_mm": {f"{m:02d}": {"moyenne": round(v[0], 1), "ecart_type": round(v[1], 1), "min": round(v[2], 1), "max": round(v[3], 1)} for m, v in clim.items()},
        "mois_atypiques_plus_de_3_ecarts_types": atypiques,
        "note_mois_atypiques": "Signalés, non supprimés : un mois exceptionnellement sec ou humide peut être réel.",
        "cumuls_annuels_mm_annees_completes": cumuls,
        "cumul_annuel_moyen_mm": round(statistics.fmean(cumuls.values()), 1) if cumuls else None,
        "mois_recents": [{"mois": f"{r['year']}-{r['month']:02d}", "date_fichier_serveur": man.get(r["source_file"], {}).get("date_serveur")} for r in recents],
        "note_mois_recents": "Le produit final CHIRPS v3 est publié une fois par mois, généralement la troisième semaine du mois suivant ; le produit préliminaire est dans un dossier distinct (prelim/), non utilisé ici.",
    }
    a.sortie.mkdir(parents=True, exist_ok=True)
    (a.sortie / "chirps-ngandajika-rapport-qualite.json").write_text(json.dumps(rapport, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    meta = {
        "fichier": a.csv.name,
        "titre": "Précipitations mensuelles CHIRPS v3 moyennées sur le territoire de Ngandajika (Lomami, RDC)",
        "nature": "Estimation spatiale maillée (satellite + stations), pas une mesure de pluviomètre local.",
        "source": {"produit": "CHIRPS v3.0, mensuel, Afrique, GeoTIFF (produit final)",
                   "url": "https://data.chc.ucsb.edu/products/CHIRPS/v3.0/monthly/africa/tifs/",
                   "doi_donnees": "10.15780/G2JQ0P",
                   "article": "Funk et al. (2026), The Climate Hazards Center Infrared Precipitation with Stations, Version 3, Scientific Data 13, 718, doi:10.1038/s41597-026-07096-4",
                   "licence": "CC BY 4.0", "resolution": "0,05°", "derniere_date_disponible": f"{last[0]}-{last[1]:02d}"},
        "unite": "mm par mois (non précisée dans le README CHIRPS v3 ; valeurs cohérentes avec des cumuls mensuels : environ 5 mm en juin–juillet, plus de 200 mm en novembre–décembre)",
        "perimetre": {"nom": "Ngandajika", "niveau": "ADM2 (territoire)", "source": "geoBoundaries gbOpen COD ADM2",
                      "identifiant": geo.get("boundaryID"), "build": geo.get("buildDate"),
                      "source_originale": geo.get("boundarySource"), "annee_representee": geo.get("boundaryYearRepresented"),
                      "licence": geo.get("boundaryLicense"), "superficie_km2": 5660},
        "methode": "Moyenne arithmétique des pixels valides dont le centre est dans le polygone (non pondérée par la surface ; écart de surface entre pixels négligeable à 6–7° S). Pixel invalide : non fini ou négatif.",
        "colonnes": {"year": "année", "month": "mois", "mean_precip_mm": "moyenne spatiale, mm/mois", "median_precip_mm": "médiane spatiale",
                     "valid_pixels": "pixels utilisés", "invalid_pixels": "pixels écartés", "min_pixel_mm": "pixel le plus sec", "max_pixel_mm": "pixel le plus humide"},
        "traitement": {"scripts": ["outils/telecharger_chirps_ngandajika.py", "outils/extraire_chirps_ngandajika.py", "outils/rapport_chirps_ngandajika.py"],
                       "date": date.today().isoformat(), "auteur": "Congo EcoSense",
                       "fichiers_sources": "fenêtres GeoTIFF par mois conservées hors dépôt, avec manifeste (URL, date serveur, SHA-256 de la fenêtre) ; SHA-256 du fichier Afrique d'origine pour les mois téléchargés en entier (les premiers, lus par plages d'octets, n'en ont pas)"},
        "limites": ["Dans CHIRPS v3, les données satellitaires manquantes sont comblées par ERA5 à 0,25° (README CHIRPS v3.0).","Ne pas comparer directement à une série de station : CHIRPS est une moyenne sur environ 5 660 km².",
                    "Ne pas fusionner avec les observations INERA ; les comparer séparément sur leur période commune (1981–1990)."],
    }
    (a.sortie / "chirps-ngandajika-mensuel.meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(present)}/{len(attendus)} mois, manquants : {len(manquants)}, atypiques : {len(atypiques)}, "
          f"pixels habituels : {mode_pix}, cumul annuel moyen : {rapport['cumul_annuel_moyen_mm']} mm")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
