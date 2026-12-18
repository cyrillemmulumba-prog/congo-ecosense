#!/usr/bin/env python3
"""Régime des feux du territoire de Ngandajika d'après MODIS MCD64A1 v061 (surface brûlée, 500 m).

Usage :
  python3 outils/feux_ngandajika.py --limite ngandajika-adm2.geojson \
      --worldcover DOSSIER_EXTRAITS_WORLDCOVER --sources DOSSIER_HORS_DEPOT --sortie data/

Source des fichiers : copie COG de Microsoft Planetary Computer (collection modis-64A1-061),
tuile MODIS h20v09. Couche Burn_Date : 1–366 = jour de brûlage, 0 = non brûlé, -1 = non
cartographié, -2 = eau (métadonnées des fichiers). Grille sinusoïdale à surface égale :
un pixel de 463,3127 m couvre 0,21466 km².

Sorties :
  feux-ngandajika-mensuel.csv : surface brûlée par mois ;
  feux-ngandajika-annuel.csv  : surface brûlée au moins une fois dans l'année, part du
                                territoire, part du couvert arboré WorldCover touchée ;
  feux-ngandajika.meta.json   : source, méthode, mois manquants, limites.
"""
from __future__ import annotations

import argparse
import csv
import json
import statistics
import sys
import time
import urllib.request
from collections import defaultdict
from datetime import date
from pathlib import Path

try:
    import geopandas as gpd
    import numpy as np
    import rasterio
    from rasterio.features import geometry_mask
    from rasterio.merge import merge
    from rasterio.warp import Resampling, reproject
    from rasterio.windows import from_bounds
except ImportError as exc:
    sys.exit(f"Dépendance manquante : {exc}. Installez outils/requirements-observatoire.txt")

STAC = "https://planetarycomputer.microsoft.com/api/stac/v1/search"
# Le jeton de la collection est refusé par Azure (« Signature did not match », 18/12/2026) ;
# celui du compte de stockage fonctionne.
TOKEN = "https://planetarycomputer.microsoft.com/api/sas/v1/token/modiseuwest/modis-061-cogs"
UA = {"User-Agent": "python-urllib"}
PIX_KM2 = 463.3127165279165 ** 2 / 1e6
# Début officiel de la série (NASA CMR) ; la copie Planetary Computer contient aussi 2000-02 à 2000-10.
DEBUT = "2000-11"


def items(lon: float, lat: float) -> list[dict]:
    out, url = [], STAC
    data = json.dumps({"collections": ["modis-64A1-061"], "intersects": {"type": "Point", "coordinates": [lon, lat]}, "limit": 250}).encode()
    while url:
        r = json.load(urllib.request.urlopen(urllib.request.Request(url, data=data, headers=UA | {"Content-Type": "application/json"}), timeout=120))
        out += r["features"]
        nxt = next((l for l in r.get("links", []) if l.get("rel") == "next"), None)
        url, data = (nxt["href"], json.dumps(nxt.get("body", {})).encode()) if nxt else (None, None)
    out = [i for i in out if i["properties"]["start_datetime"][:7] >= DEBUT]
    return sorted(out, key=lambda i: i["properties"]["start_datetime"])


class Jeton:
    def __init__(self):
        self.valeur, self.t = None, 0.0

    def __call__(self) -> str:
        if time.time() - self.t > 1200:
            self.valeur = json.load(urllib.request.urlopen(urllib.request.Request(TOKEN, headers=UA), timeout=60))["token"]
            self.t = time.time()
        return self.valeur


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--limite", type=Path, required=True)
    p.add_argument("--worldcover", type=Path, required=True, help="extraits WorldCover de occupation_sol_ngandajika.py")
    p.add_argument("--sources", type=Path, required=True)
    p.add_argument("--sortie", type=Path, default=Path("data"))
    a = p.parse_args()

    lim = gpd.read_file(a.limite).to_crs("EPSG:4326")
    centre = lim.geometry.union_all().representative_point()
    liste = items(centre.x, centre.y)
    tuiles = {(i["properties"]["modis:horizontal-tile"], i["properties"]["modis:vertical-tile"]) for i in liste}
    if len(tuiles) != 1:
        sys.exit(f"Le territoire devrait tenir dans une seule tuile MODIS : {tuiles}")
    jeton = Jeton()
    a.sources.mkdir(parents=True, exist_ok=True)

    with rasterio.open("/vsicurl/" + liste[0]["assets"]["Burn_Date"]["href"] + "?" + jeton()) as src:
        crs = src.crs
        lim_sin = lim.to_crs(crs)
        x0, y0, x1, y1 = lim_sin.total_bounds
        w = from_bounds(x0 - 1000, y0 - 1000, x1 + 1000, y1 + 1000, src.transform).round_offsets().round_lengths()
        transform = src.window_transform(w)
        forme = (int(w.height), int(w.width))
    dedans = geometry_mask([lim_sin.geometry.union_all().__geo_interface__], out_shape=forme, transform=transform, invert=True)
    surface_territoire = dedans.sum() * PIX_KM2

    # Fraction de couvert arboré WorldCover (classe 10) dans chaque pixel MODIS.
    morceaux = [rasterio.open(f) for f in sorted(a.worldcover.glob("*_Map_ngandajika.tif"))]
    wc, wc_tr = merge(morceaux)
    wc_crs = morceaux[0].crs
    for m in morceaux:
        m.close()
    arbre = np.zeros(forme, dtype="float32")
    reproject((wc[0] == 10).astype("uint8"), arbre, src_transform=wc_tr, src_crs=wc_crs,
              dst_transform=transform, dst_crs=crs, resampling=Resampling.average)
    del wc
    arbre_km2_total = float((arbre * dedans).sum() * PIX_KM2)

    mensuel, brule_annee, nc_annee = [], defaultdict(lambda: np.zeros(forme, bool)), defaultdict(int)
    mois_par_annee = defaultdict(set)
    for k, it in enumerate(liste, 1):
        mois = it["properties"]["start_datetime"][:7]
        an, mm = int(mois[:4]), int(mois[5:7])
        local = a.sources / f"{it['id']}_Burn_Date_ngandajika.tif"
        if local.exists():
            with rasterio.open(local) as s:
                bd = s.read(1)
        else:
            with rasterio.open("/vsicurl/" + it["assets"]["Burn_Date"]["href"] + "?" + jeton()) as s:
                bd = s.read(1, window=w)
                prof = s.profile | {"driver": "GTiff", "width": forme[1], "height": forme[0], "transform": transform, "compress": "deflate", "tiled": False}
                prof.pop("blockxsize", None); prof.pop("blockysize", None)
            with rasterio.open(local, "w", **prof) as d:
                d.write(bd, 1)
        brule = (bd > 0) & dedans
        nc = int(((bd == -1) & dedans).sum())
        mensuel.append({"annee": an, "mois": mm, "surface_brulee_km2": round(brule.sum() * PIX_KM2, 2),
                        "part_territoire_pct": round(100 * brule.sum() * PIX_KM2 / surface_territoire, 3),
                        "couvert_arbore_brule_km2": round(float((arbre * brule).sum() * PIX_KM2), 2),
                        "pixels_non_cartographies": nc})
        brule_annee[an] |= brule
        nc_annee[an] += nc
        mois_par_annee[an].add(mm)
        if k % 50 == 0:
            print(f"{k}/{len(liste)} {mois}", flush=True)

    a.sortie.mkdir(parents=True, exist_ok=True)
    with open(a.sortie / "feux-ngandajika-mensuel.csv", "w", newline="", encoding="utf-8") as f:
        wr = csv.DictWriter(f, fieldnames=list(mensuel[0])); wr.writeheader(); wr.writerows(mensuel)

    annuel = []
    for an in sorted(brule_annee):
        b = brule_annee[an]
        manquants = [m for m in range(1, 13) if m not in mois_par_annee[an]]
        km2 = float(b.sum() * PIX_KM2)
        arb = float((arbre * b).sum() * PIX_KM2)
        annuel.append({"annee": an, "annee_complete": "oui" if not manquants else "non",
                       "mois_manquants": " ".join(f"{m:02d}" for m in manquants),
                       "surface_brulee_km2": round(km2, 1), "part_territoire_pct": round(100 * km2 / surface_territoire, 2),
                       "couvert_arbore_brule_km2": round(arb, 1), "part_couvert_arbore_pct": round(100 * arb / arbre_km2_total, 2),
                       "pixels_non_cartographies": nc_annee[an]})
    with open(a.sortie / "feux-ngandajika-annuel.csv", "w", newline="", encoding="utf-8") as f:
        wr = csv.DictWriter(f, fieldnames=list(annuel[0])); wr.writeheader(); wr.writerows(annuel)

    completes = [r for r in annuel if r["annee_complete"] == "oui"]
    an_comp = {r["annee"] for r in completes}
    regime = {}
    for mm in range(1, 13):
        v = [r["surface_brulee_km2"] for r in mensuel if r["mois"] == mm and r["annee"] in an_comp]
        regime[f"{mm:02d}"] = round(statistics.fmean(v), 1)
    tot_reg = sum(regime.values())
    meta = {
        "fichiers": ["feux-ngandajika-mensuel.csv", "feux-ngandajika-annuel.csv"],
        "titre": "Surfaces brûlées du territoire de Ngandajika d'après MODIS MCD64A1 v061",
        "source": {"produit": "MODIS/Terra+Aqua Burned Area Monthly L3 Global 500m SIN Grid V061 (MCD64A1)", "version": "061",
                   "doi": "10.5067/MODIS/MCD64A1.061",
                   "citation": "Giglio, L., Justice, C., Boschetti, L., Roy, D. (2021). MODIS/Terra+Aqua Burned Area Monthly L3 Global 500m SIN Grid V061. NASA LP DAAC. https://doi.org/10.5067/MODIS/MCD64A1.061",
                   "verification": "Titre, version, DOI, auteurs et début de série (2000-11) vérifiés dans le catalogue NASA CMR le 2026-12-19.",
                   "conditions_utilisation": "Politique LP DAAC : aucune restriction de réutilisation, de vente ou de redistribution ; citation demandée (Giglio et al., MCD64A1 v061, DOI 10.5067/MODIS/MCD64A1.061, NASA EOSDIS LP DAAC).",
                   "acces": "Copie COG de Microsoft Planetary Computer, collection modis-64A1-061, tuile h20v09",
                   "codes_burn_date": "1–366 jour de brûlage ; 0 non brûlé ; -1 non cartographié ; -2 eau (métadonnées des fichiers)"},
        "perimetre": "geoBoundaries COD ADM2, Ngandajika (OCHA RDC 2019, CC BY 3.0 IGO)",
        "surface_territoire_km2_grille_modis": round(surface_territoire, 1),
        "couvert_arbore_worldcover_km2": round(arbre_km2_total, 1),
        "methode": [
            "Pixels MODIS dont le centre est dans le polygone ; un pixel de 463,3 m couvre 0,2147 km² (grille sinusoïdale à surface égale).",
            "Surface annuelle : pixels brûlés au moins une fois dans l'année (un pixel brûlé deux fois n'est compté qu'une fois).",
            "Couvert arboré touché : fraction de couvert arboré WorldCover 2021 (10 m) dans chaque pixel MODIS brûlé, sommée.",
            "Régime mensuel : moyenne, pour chaque mois de l'année, sur les années complètes uniquement.",
        ],
        "periode_fichiers": f"{mensuel[0]['annee']}-{mensuel[0]['mois']:02d} à {mensuel[-1]['annee']}-{mensuel[-1]['mois']:02d}",
        "annees_completes": f"{min(an_comp)}–{max(an_comp)}" if an_comp else None,
        "mois_manquants_dans_la_periode": [f"{r['annee']}-{m}" for r in annuel for m in r["mois_manquants"].split() if f"{r['annee']}-{m}" >= DEBUT and (r['annee'], int(m)) < (mensuel[-1]['annee'], mensuel[-1]['mois'])],
        "annees_incompletes": {str(r["annee"]): r["mois_manquants"] for r in annuel if r["annee_complete"] == "non"},
        "regime_mensuel_moyen_km2": regime,
        "regime_mensuel_part_pct": {k: round(100 * v / tot_reg, 1) for k, v in regime.items()},
        "moyenne_annuelle_annees_completes": {
            "surface_km2": round(statistics.fmean(r["surface_brulee_km2"] for r in completes), 1),
            "part_territoire_pct": round(statistics.fmean(r["part_territoire_pct"] for r in completes), 1),
            "part_couvert_arbore_pct": round(statistics.fmean(r["part_couvert_arbore_pct"] for r in completes), 1)},
        "limites": [
            "Pixels de 500 m : les petits feux, les feux de faible intensité et les feux sous couvert arboré sont souvent manqués ; les surfaces sont des minimums.",
            "Un pixel compté brûlé n'est pas brûlé sur toute sa surface.",
            "Le couvert arboré de référence est celui de 2021 : avant cette date, une partie a pu changer.",
            "Mois absents de la copie Planetary Computer : les années correspondantes sont signalées incomplètes et exclues des moyennes.",
            "La série officielle commence en novembre 2000 : l'année 2000 est incomplète.",
        ],
        "traitement": {"script": "outils/feux_ngandajika.py", "date": date.today().isoformat(), "auteur": "Congo EcoSense",
                       "extraits": "fenêtres Burn_Date conservées hors dépôt"},
    }
    (a.sortie / "feux-ngandajika.meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"territoire (grille MODIS) : {surface_territoire:.0f} km² ; couvert arboré : {arbre_km2_total:.0f} km²")
    print(f"années complètes : {meta['annees_completes']} ; incomplètes : {meta['annees_incompletes']}")
    print("moyenne annuelle :", meta["moyenne_annuelle_annees_completes"])
    print("régime mensuel (%):", meta["regime_mensuel_part_pct"])
    for r in annuel:
        print(r["annee"], r["annee_complete"], f"{r['surface_brulee_km2']:7.1f} km² {r['part_territoire_pct']:5.1f} %  arbres {r['part_couvert_arbore_pct']:5.1f} %", r["mois_manquants"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
