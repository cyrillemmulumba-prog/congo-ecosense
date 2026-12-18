#!/usr/bin/env python3
"""Contrôle de qualité des températures journalières INERA de Gandajika et agrégation mensuelle.

Usage :
  python3 outils/qc_temperatures_gandajika.py /chemin/INERA_Stations_Data.xlsx --sortie data/

Source : feuille « Gandajika (405) » du jeu Zenodo 10.5281/zenodo.18770063 (Muheki et al., 2026).
Les précipitations ne sont pas traitées : elles ne sont pas publiables en l'état.

Règles, appliquées à chaque variable (Tmax, Tmin, Tmoy) :
  1. valeur hors de l'intervalle 10–45 °C : écartée ;
  2. Tmin > Tmax le même jour : Tmax et Tmin écartées ;
  3. valeur à plus de 4 écarts-types de la moyenne du mois calendaire (tous les ans confondus,
     calculée après les règles 1 et 2) : écartée ;
  4. un mois n'est retenu que si au moins 80 % de ses jours ont une valeur valide.
"""
from __future__ import annotations

import argparse
import calendar
import csv
import json
import statistics
import sys
from collections import defaultdict
from datetime import date
from pathlib import Path

try:
    from openpyxl import load_workbook
except ImportError:
    sys.exit("Dépendance manquante : installez openpyxl (python3 -m pip install openpyxl).")

FEUILLE = "Gandajika (405)"
VARIABLES = {"tmax": "Max_Temperature", "tmin": "Min_Temperature", "tmoy": "Avg_Temperature"}
BORNES = (10.0, 45.0)
SEUIL_ECART_TYPE = 4.0
TAUX_MOIS = 0.80


def lire(chemin: Path) -> list[dict]:
    feuille = load_workbook(chemin, read_only=True, data_only=True)[FEUILLE]
    lignes = feuille.iter_rows(values_only=True)
    entete = list(next(lignes))
    idx = {nom: entete.index(col) for nom, col in VARIABLES.items()}
    jours = []
    for r in lignes:
        a, m, j = r[entete.index("Year")], r[entete.index("Month")], r[entete.index("Day")]
        if not all(isinstance(v, int) for v in (a, m, j)):
            continue
        jour = {"annee": a, "mois": m, "jour": j}
        for nom, i in idx.items():
            v = r[i]
            jour[nom] = float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else None
        jours.append(jour)
    return jours


def controler(jours: list[dict]) -> dict:
    stats = {nom: {"brutes": 0, "hors_bornes": 0, "tmin_sup_tmax": 0, "aberrantes_4sd": 0, "valides": 0} for nom in VARIABLES}
    for j in jours:
        for nom in VARIABLES:
            if j[nom] is not None:
                stats[nom]["brutes"] += 1
                if not BORNES[0] <= j[nom] <= BORNES[1]:
                    j[nom] = None
                    stats[nom]["hors_bornes"] += 1
        if j["tmax"] is not None and j["tmin"] is not None and j["tmin"] > j["tmax"]:
            j["tmax"] = j["tmin"] = None
            stats["tmax"]["tmin_sup_tmax"] += 1
            stats["tmin"]["tmin_sup_tmax"] += 1
    for nom in VARIABLES:
        par_mois = defaultdict(list)
        for j in jours:
            if j[nom] is not None:
                par_mois[j["mois"]].append(j[nom])
        ref = {m: (statistics.fmean(v), statistics.pstdev(v)) for m, v in par_mois.items() if len(v) > 1}
        for j in jours:
            v = j[nom]
            if v is None or j["mois"] not in ref:
                continue
            moy, et = ref[j["mois"]]
            if et > 0 and abs(v - moy) > SEUIL_ECART_TYPE * et:
                j[nom] = None
                stats[nom]["aberrantes_4sd"] += 1
        stats[nom]["valides"] = sum(j[nom] is not None for j in jours)
    return stats


def agreger(jours: list[dict]) -> tuple[list[dict], dict]:
    groupes = defaultdict(lambda: defaultdict(list))
    for j in jours:
        for nom in VARIABLES:
            if j[nom] is not None:
                groupes[(j["annee"], j["mois"])][nom].append(j[nom])
    lignes, retenus = [], {nom: 0 for nom in VARIABLES}
    for (a, m) in sorted(groupes):
        n_jours = calendar.monthrange(a, m)[1]
        ligne = {"annee": a, "mois": m}
        garde = False
        for nom in VARIABLES:
            vals = groupes[(a, m)][nom]
            ok = len(vals) >= TAUX_MOIS * n_jours
            ligne[nom] = f"{statistics.fmean(vals):.2f}" if ok else ""
            ligne[f"jours_valides_{nom}"] = len(vals)
            if ok:
                retenus[nom] += 1
                garde = True
        if garde:
            lignes.append(ligne)
    return lignes, retenus


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("classeur", type=Path, help="INERA_Stations_Data.xlsx")
    p.add_argument("--sortie", type=Path, default=Path("data"))
    args = p.parse_args()

    jours = lire(args.classeur)
    stats = controler(jours)
    lignes, retenus = agreger(jours)
    args.sortie.mkdir(parents=True, exist_ok=True)

    colonnes = ["annee", "mois", "tmax", "tmin", "tmoy", "jours_valides_tmax", "jours_valides_tmin", "jours_valides_tmoy"]
    with open(args.sortie / "gandajika-temperatures-mensuelles.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=colonnes)
        w.writeheader()
        w.writerows(lignes)

    annees = {nom: sorted({l["annee"] for l in lignes if l[nom]}) for nom in VARIABLES}
    meta = {
        "fichier": "gandajika-temperatures-mensuelles.csv",
        "titre": "Températures mensuelles de la station INERA de Gandajika (n° 405), après contrôle de qualité",
        "station": {"nom": "Gandajika", "identifiant_inera": "405", "latitude": "6°45′ S", "longitude": "23°57′ E",
                    "altitude_m": 780, "source_coordonnees": "metadata_INERA_stations.xlsx (Zenodo 10.5281/zenodo.18770063)"},
        "source": {"jeu_de_donnees": "Daily and Sub-daily Temperature and Daily Precipitation Records from 37 INERA stations across the Democratic Republic of the Congo",
                   "version": "1.0", "doi": "10.5281/zenodo.18770063", "feuille": FEUILLE,
                   "licence": "CC BY 4.0", "licence_url": "https://creativecommons.org/licenses/by/4.0/",
                   "article": "Muheki et al. (2026), Earth Syst. Dynam., 17, 1455–1511, doi:10.5194/esd-17-1455-2026"},
        "unite": "°C (unité indiquée dans Muheki et al. 2026, section 2.3.4 ; non précisée dans le classeur)",
        "colonnes": {"annee": "année", "mois": "mois (1–12)",
                     "tmax": "moyenne mensuelle des maximums journaliers valides, °C",
                     "tmin": "moyenne mensuelle des minimums journaliers valides, °C",
                     "tmoy": "moyenne mensuelle des températures moyennes journalières valides, °C",
                     "jours_valides_*": "nombre de jours valides de la variable dans le mois ; valeur vide si < 80 % des jours"},
        "regles_controle": [
            f"valeur hors de {BORNES[0]:g}–{BORNES[1]:g} °C écartée",
            "Tmin > Tmax le même jour : Tmax et Tmin écartées",
            f"valeur à plus de {SEUIL_ECART_TYPE:g} écarts-types de la moyenne du mois calendaire (tous les ans) écartée",
            f"mois retenu si au moins {TAUX_MOIS:.0%} des jours sont valides".replace(" ", " "),
        ],
        "resultats_controle_journalier": stats,
        "mois_retenus": retenus,
        "annees_couvertes": {nom: f"{a[0]}–{a[-1]} ({len(a)} années avec au moins un mois)" if a else "aucune" for nom, a in annees.items()},
        "limites": [
            "Données historiques non homogénéisées (Muheki et al. 2026, section 4.2) : ne pas en déduire de tendance sans analyse d'homogénéité.",
            "Tmoy est la valeur transcrite, égale à (Tmax + Tmin) / 2 à 0,1 °C près pour environ 93 % des jours.",
            "Les précipitations INERA ne sont pas publiées : jours manquants nombreux et zéros ambigus.",
        ],
        "traitement": {"script": "outils/qc_temperatures_gandajika.py", "date": date.today().isoformat(), "auteur": "Congo EcoSense"},
    }
    (args.sortie / "gandajika-temperatures-mensuelles.meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    for nom in VARIABLES:
        s = stats[nom]
        print(f"{nom}: {s['brutes']} valeurs brutes, {s['hors_bornes']} hors bornes, {s['tmin_sup_tmax']} Tmin>Tmax, "
              f"{s['aberrantes_4sd']} aberrantes, {s['valides']} valides → {retenus[nom]} mois retenus, {meta['annees_couvertes'][nom]}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
