#!/usr/bin/env python3
"""Occupation du sol du territoire de Ngandajika d'après ESA WorldCover 10 m 2021 v200.

Usage :
  python3 outils/occupation_sol_ngandajika.py --limite ngandajika-adm2.geojson \
      --sources DOSSIER_HORS_DEPOT --sortie data/

1. Lit à distance, dans les tuiles WorldCover qui couvrent la limite, la seule fenêtre utile
   (les tuiles sont des GeoTIFF optimisés pour le cloud) et l'enregistre hors du dépôt.
2. Garde les pixels dont le centre est dans le polygone.
3. Calcule la surface de chaque classe sur l'ellipsoïde WGS 84 (la surface d'un pixel de
   1/12 000° dépend de la latitude), puis les pourcentages.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
import os
import sys
from datetime import date
from pathlib import Path

try:
    import geopandas as gpd
    import numpy as np
    import rasterio
    from rasterio.features import geometry_mask
    from rasterio.merge import merge
    from rasterio.windows import from_bounds
except ImportError as exc:
    sys.exit(f"Dépendance manquante : {exc}. Installez outils/requirements-observatoire.txt")

BASE = "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/"
DOI = "10.5281/zenodo.7254221"
CLASSES = {
    10: ("Couvert arboré", "Tree cover"), 20: ("Arbustes", "Shrubland"), 30: ("Prairies et savanes herbeuses", "Grassland"),
    40: ("Cultures", "Cropland"), 50: ("Zones bâties", "Built-up"), 60: ("Sol nu ou végétation clairsemée", "Bare / sparse vegetation"),
    70: ("Neige et glace", "Snow and ice"), 80: ("Eaux permanentes", "Permanent water bodies"), 90: ("Zones humides herbacées", "Herbaceous wetland"),
    95: ("Mangroves", "Mangroves"), 100: ("Mousses et lichens", "Moss and lichen"),
}
os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR")
os.environ.setdefault("CPL_VSIL_CURL_ALLOWED_EXTENSIONS", ".tif")


def tuiles(bounds) -> list[str]:
    x0, y0, x1, y1 = bounds
    noms = []
    for lat in range(math.floor(y0 / 3) * 3, math.ceil(y1 / 3) * 3, 3):
        for lon in range(math.floor(x0 / 3) * 3, math.ceil(x1 / 3) * 3, 3):
            ns, ew = ("N" if lat >= 0 else "S"), ("E" if lon >= 0 else "W")
            noms.append(f"ESA_WorldCover_10m_2021_v200_{ns}{abs(lat):02d}{ew}{abs(lon):03d}_Map.tif")
    return noms


def surface_lignes_km2(transform, hauteur: int) -> np.ndarray:
    """Surface d'un pixel de chaque ligne, en km², sur l'ellipsoïde WGS 84 (latitude authalique)."""
    a, e2 = 6378137.0, 6.69437999014e-3
    e = math.sqrt(e2)

    def q(phi):
        s = math.sin(phi)
        return (1 - e2) * (s / (1 - e2 * s * s) - math.log((1 - e * s) / (1 + e * s)) / (2 * e))

    dlon = math.radians(abs(transform.a))
    y_top, dy = transform.f, transform.e
    out = np.empty(hauteur)
    for i in range(hauteur):
        p1, p2 = math.radians(y_top + i * dy), math.radians(y_top + (i + 1) * dy)
        out[i] = a * a * dlon * abs(q(p1) - q(p2)) / 2 / 1e6
    return out


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--limite", type=Path, required=True)
    p.add_argument("--sources", type=Path, required=True, help="dossier hors dépôt pour l'extrait WorldCover")
    p.add_argument("--sortie", type=Path, default=Path("data"))
    a = p.parse_args()

    lim = gpd.read_file(a.limite).to_crs("EPSG:4326")
    geom = lim.geometry.union_all()
    marge = 0.01
    x0, y0, x1, y1 = lim.total_bounds
    bounds = (x0 - marge, y0 - marge, x1 + marge, y1 + marge)
    a.sources.mkdir(parents=True, exist_ok=True)

    morceaux = []
    for nom in tuiles(bounds):
        with rasterio.open(f"/vsicurl/{BASE}{nom}") as src:
            w = from_bounds(*bounds, src.transform).intersection(rasterio.windows.Window(0, 0, src.width, src.height))
            w = w.round_offsets().round_lengths()
            arr = src.read(1, window=w)
            prof = src.profile | {"driver": "GTiff", "width": arr.shape[1], "height": arr.shape[0], "transform": src.window_transform(w),
                                  "compress": "deflate", "tiled": True, "blockxsize": 512, "blockysize": 512}
            local = a.sources / nom.replace("_Map.tif", "_Map_ngandajika.tif")
            with rasterio.open(local, "w", **prof) as dst:
                dst.write(arr, 1)
            morceaux.append(local)
            print(f"{nom} : fenêtre {arr.shape[1]}×{arr.shape[0]} enregistrée", flush=True)

    sources = [rasterio.open(m) for m in morceaux]
    mosaique, transform = merge(sources, bounds=bounds)
    for s in sources:
        s.close()
    carte = mosaique[0]
    dedans = geometry_mask([geom.__geo_interface__], out_shape=carte.shape, transform=transform, invert=True, all_touched=False)
    surf = surface_lignes_km2(transform, carte.shape[0])
    surf_pix = np.broadcast_to(surf[:, None], carte.shape)

    total = float(surf_pix[dedans].sum())
    valeurs = carte[dedans]
    lignes, sans_donnee = [], 0.0
    for code in sorted(np.unique(valeurs)):
        km2 = float(surf_pix[dedans & (carte == code)].sum())
        n = int((valeurs == code).sum())
        if int(code) not in CLASSES:
            sans_donnee += km2
            continue
        fr, en = CLASSES[int(code)]
        lignes.append({"code": int(code), "classe": fr, "classe_worldcover": en, "pixels": n,
                       "surface_km2": round(km2, 2), "pourcentage": round(100 * km2 / total, 2)})
    lignes.sort(key=lambda r: -r["surface_km2"])
    a.sortie.mkdir(parents=True, exist_ok=True)
    with open(a.sortie / "occupation-sol-ngandajika.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(lignes[0]))
        w.writeheader()
        w.writerows(lignes)

    meta = {
        "fichier": "occupation-sol-ngandajika.csv",
        "titre": "Occupation du sol du territoire de Ngandajika (ESA WorldCover 10 m 2021 v200)",
        "source": {"produit": "ESA WorldCover 10 m 2021 v200", "annee_carte": 2021, "resolution": "10 m",
                   "doi": DOI, "licence": "CC BY 4.0", "licence_url": "https://creativecommons.org/licenses/by/4.0/",
                   "citation": "Zanaga, D. et al. (2022). ESA WorldCover 10 m 2021 v200. Zenodo. https://doi.org/10.5281/zenodo.7254221",
                   "attribution": "© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium",
                   "donnees_satellitaires": "Sentinel-1 et Sentinel-2",
                   "tuiles": [m.name.replace("_Map_ngandajika.tif", "_Map.tif") for m in morceaux], "url": BASE,
                   "documentation": ["https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/docs/WorldCover_PUM_V2.0.pdf",
                                     "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/docs/WorldCover_PVR_V2.0.pdf"]},
        "perimetre": "geoBoundaries COD ADM2, Ngandajika (OCHA RDC 2019, CC BY 3.0 IGO)",
        "methode": "Pixels dont le centre est dans le polygone ; surface de chaque pixel calculée sur l'ellipsoïde WGS 84 selon sa latitude.",
        "surface_totale_km2": round(total, 1),
        "surface_sans_classe_km2": round(sans_donnee, 3),
        "colonnes": {"code": "code de classe WorldCover", "classe": "nom français", "classe_worldcover": "nom officiel",
                     "pixels": "nombre de pixels de 10 m", "surface_km2": "surface", "pourcentage": "part du territoire, %"},
        "limites": [
            "Classification automatique d'images de 2021 : une savane arborée peut être classée en couvert arboré, et une galerie forestière étroite en savane ou en arbustes.",
            "La classe « Prairies et savanes herbeuses » (Grassland) regroupe des formations herbacées naturelles ou pâturées ; elle ne distingue pas les jachères.",
            "Les petites parcelles cultivées et les jachères sont souvent classées en prairies ou en arbustes : la part des cultures est probablement sous-estimée.",
            "Précision : voir le rapport de validation WorldCover v200 (PVR) ; elle varie selon les classes et les régions.",
            "Photographie d'une année (2021), pas une tendance.",
        ],
        "extrait_local": {m.name: hashlib.sha256(m.read_bytes()).hexdigest() for m in morceaux},
        "traitement": {"script": "outils/occupation_sol_ngandajika.py", "date": date.today().isoformat(), "auteur": "Congo EcoSense"},
    }
    (a.sortie / "occupation-sol-ngandajika.meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Surface totale : {total:.1f} km² ; sans classe : {sans_donnee:.3f} km²")
    for r in lignes:
        print(f"{r['pourcentage']:6.2f} %  {r['surface_km2']:9.2f} km²  {r['classe']} ({r['code']})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
