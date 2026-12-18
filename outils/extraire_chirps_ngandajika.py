#!/usr/bin/env python3
"""Extrait une moyenne spatiale mensuelle de rasters CHIRPS sur un GeoJSON.

Prérequis : geopandas, rasterio, numpy.
Le GeoJSON fourni doit représenter le périmètre exact de Ngandajika et être
accompagné de sa source, version, millésime et licence dans la documentation.

Exemple :
  python3 extraire_chirps_ngandajika.py \
    --rasters-dir ./chirps-v3-monthly-africa \
    --boundary ./limites/ngandajika.geojson \
    --output ./data/chirps-ngandajika-monthly.csv

La sortie donne la moyenne arithmétique des pixels valides dont le centre est dans le
polygone, pas une mesure de pluviomètre. Un pixel est invalide s'il est non fini,
négatif ou égal à la valeur « nodata » du raster (les fichiers CHIRPS v3 Afrique n'en
déclarent pas). Aucun raster ni périmètre n'est inclus.
"""
from __future__ import annotations
import argparse
import csv
import re
from pathlib import Path
import sys

try:
    import geopandas as gpd
    import numpy as np
    import rasterio
    from rasterio.mask import mask
except ImportError as exc:
    print(f"Dépendance manquante : {exc}. Installez geopandas, rasterio et numpy.", file=sys.stderr)
    raise SystemExit(2)

DATE_RE = re.compile(r"(19\d{2}|20\d{2})[._-](0[1-9]|1[0-2])")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rasters-dir", type=Path, required=True)
    parser.add_argument("--boundary", type=Path, required=True, help="GeoJSON du territoire")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()

    if not args.rasters_dir.is_dir(): parser.error("Dossier de rasters introuvable")
    if not args.boundary.is_file(): parser.error("GeoJSON de limite introuvable")

    boundary = gpd.read_file(args.boundary)
    if boundary.empty or boundary.geometry.is_empty.all():
        parser.error("Le GeoJSON ne contient aucune géométrie exploitable")
    if boundary.crs is None:
        parser.error("Le GeoJSON doit définir son système de coordonnées (CRS)")
    geom = boundary.geometry.union_all()
    records = []
    rasters = sorted(args.rasters_dir.glob("*.tif"))
    if not rasters: parser.error("Aucun fichier .tif trouvé dans le dossier")

    for raster_path in rasters:
        match = DATE_RE.search(raster_path.name)
        if not match: continue
        year, month = int(match.group(1)), int(match.group(2))
        try:
            with rasterio.open(raster_path) as src:
                geom_proj = gpd.GeoSeries([geom], crs=boundary.crs).to_crs(src.crs).iloc[0]
                clipped, _ = mask(src, [geom_proj.__geo_interface__], crop=True, filled=False, all_touched=False)
                band = clipped[0]
                inside = band.compressed().astype("float64")
                ok = np.isfinite(inside) & (inside >= 0)
                if src.nodata is not None:
                    ok &= inside != src.nodata
                values = inside[ok]
                invalid = int(inside.size - values.size)
                if values.size == 0:
                    print(f"AVERTISSEMENT : aucun pixel valide pour {raster_path.name}", file=sys.stderr)
                    continue
                records.append({
                    "year": year,
                    "month": month,
                    "mean_precip_mm": round(float(np.mean(values)), 4),
                    "median_precip_mm": round(float(np.median(values)), 4),
                    "valid_pixels": int(values.size),
                    "invalid_pixels": invalid,
                    "min_pixel_mm": round(float(values.min()), 4),
                    "max_pixel_mm": round(float(values.max()), 4),
                    "boundary_file": args.boundary.name,
                    "source_file": raster_path.name,
                    "method": "arithmetic_mean_of_valid_pixels_with_centre_inside_boundary",
                })
        except Exception as exc:
            print(f"AVERTISSEMENT : {raster_path.name} ignoré : {exc}", file=sys.stderr)

    records.sort(key=lambda r: (r["year"], r["month"]))
    if not records:
        print("Aucun raster n'a produit de valeur. Vérifiez le CRS, la géométrie et les fichiers.", file=sys.stderr)
        return 1
    args.output.parent.mkdir(parents=True, exist_ok=True)
    fields = list(records[0].keys())
    with args.output.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        writer.writerows(records)
    print(f"{len(records)} mois extraits : {args.output}")
    print("À documenter avant publication : licence du GeoJSON, version du périmètre, version CHIRPS, date de téléchargement et contrôle des pixels/nodata.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
