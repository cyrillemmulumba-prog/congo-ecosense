#!/usr/bin/env python3
"""Télécharge, pour chaque mois CHIRPS v3 (Afrique), la seule fenêtre qui couvre Ngandajika.

Usage :
  python3 outils/telecharger_chirps_ngandajika.py --limite ngandajika-adm2.geojson --sortie DOSSIER

Chaque fichier Afrique (≈ 5 Mo) est téléchargé en une seule requête, en mémoire ; seule la
fenêtre englobant la limite, élargie de 2 pixels, est enregistrée en GeoTIFF local. Une requête
par fichier ménage le serveur, qui limite le nombre de requêtes (HTTP 429) : la lecture à
distance par plages d'octets en demandait plusieurs. Le script est reprenable (les mois déjà
présents sont sautés), espace ses requêtes et recule en cas de refus. Un manifeste CSV trace
chaque fenêtre ; sha256-sources.csv garde l'empreinte du fichier Afrique d'origine.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import os
import re
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

try:
    import geopandas as gpd
    import numpy as np
    import rasterio
    from rasterio.io import MemoryFile
    from rasterio.windows import from_bounds
except ImportError as exc:
    sys.exit(f"Dépendance manquante : {exc}. Installez outils/requirements-observatoire.txt")

BASE = "https://data.chc.ucsb.edu/products/CHIRPS/v3.0/monthly/africa/tifs/"
UA = "python-urllib"
NODATA = -9999.0
PAUSE = 10.0


def lister(tentatives: int = 10) -> list[tuple[str, str, str]]:
    for i in range(tentatives):
        try:
            req = urllib.request.Request(BASE, headers={"User-Agent": UA})
            html = urllib.request.urlopen(req, timeout=60).read().decode("utf-8", "replace")
            return re.findall(r'href="(chirps-v3\.0\.\d{4}\.\d{2}\.tif)"[^>]*>[^<]*</a></td><td class="size">([^<]*)</td><td class="date">([^<]*)</td>', html)
        except Exception as exc:
            attente = 60
            print(f"liste : essai {i + 1} échoué ({exc}), nouvel essai dans {attente} s", flush=True)
            time.sleep(attente)
    sys.exit("Liste des fichiers CHIRPS inaccessible.")


def fenetre(nom: str, bounds, sortie: Path, tentatives: int = 6) -> tuple[int, int, float, float]:
    attente = 30
    for i in range(tentatives):
        try:
            req = urllib.request.Request(BASE + nom, headers={"User-Agent": UA})
            octets = urllib.request.urlopen(req, timeout=180).read()
            if octets[:4] not in (b"II*\x00", b"MM\x00*"):
                raise ValueError("réponse qui n'est pas un GeoTIFF")
            with MemoryFile(octets) as mem, mem.open() as src:
                w = from_bounds(*bounds, src.transform).round_offsets().round_lengths()
                a = src.read(1, window=w).astype("float32")
                profil = {"driver": "GTiff", "dtype": "float32", "count": 1, "width": a.shape[1], "height": a.shape[0],
                          "crs": src.crs, "transform": src.window_transform(w), "nodata": NODATA, "compress": "deflate"}
            with (sortie.parent / "sha256-sources.csv").open("a", encoding="utf-8") as h:
                h.write(f"{nom},{len(octets)},{hashlib.sha256(octets).hexdigest()}\n")
            a = np.where(np.isfinite(a) & (a >= 0), a, NODATA).astype("float32")
            tmp = sortie.with_suffix(".tmp")
            with rasterio.open(tmp, "w", **profil) as dst:
                dst.write(a, 1)
                dst.update_tags(source_url=BASE + nom, extrait_le=datetime.now(timezone.utc).isoformat(timespec="seconds"))
            tmp.replace(sortie)
            valides = a[a != NODATA]
            return a.size, int((a == NODATA).sum()), float(valides.min()) if valides.size else float("nan"), float(valides.max()) if valides.size else float("nan")
        except Exception as exc:
            print(f"{nom} : essai {i + 1} échoué ({str(exc)[:120]}), pause {attente} s", flush=True)
            time.sleep(attente)
            attente = min(attente * 2, 600)
    raise RuntimeError(f"{nom} : abandon après {tentatives} essais")


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--limite", type=Path, required=True, help="GeoJSON de Ngandajika (EPSG:4326)")
    p.add_argument("--sortie", type=Path, required=True, help="dossier des fenêtres GeoTIFF")
    args = p.parse_args()
    lim = gpd.read_file(args.limite).to_crs("EPSG:4326")
    x0, y0, x1, y1 = lim.total_bounds
    marge = 2 * 0.05
    bounds = (x0 - marge, y0 - marge, x1 + marge, y1 + marge)
    args.sortie.mkdir(parents=True, exist_ok=True)
    manifeste = args.sortie / "manifeste.csv"
    deja = set()
    if manifeste.exists():
        with manifeste.open(encoding="utf-8") as f:
            deja = {r["fichier_source"] for r in csv.DictReader(f)}
    fichiers = lister()
    print(f"{len(fichiers)} fichiers listés ; {len(deja)} déjà extraits", flush=True)
    nouveau = not manifeste.exists()
    manquants: list[str] = []
    with manifeste.open("a", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        if nouveau:
            w.writerow(["fichier_source", "url", "taille_annoncee", "date_serveur", "fenetre_locale", "sha256_fenetre",
                        "pixels_fenetre", "pixels_invalides", "min_mm", "max_mm", "extrait_le_utc"])
        for k, (nom, taille, date_srv) in enumerate(fichiers, 1):
            if nom in deja:
                continue
            local = args.sortie / nom
            try:
                n, inval, vmin, vmax = fenetre(nom, bounds, local)
            except RuntimeError as exc:
                manquants.append(nom)
                print(f"IGNORÉ {exc} ; relancer le script pour le reprendre", flush=True)
                continue
            sha = hashlib.sha256(local.read_bytes()).hexdigest()
            w.writerow([nom, BASE + nom, taille, date_srv, local.name, sha, n, inval, round(vmin, 3), round(vmax, 3),
                        datetime.now(timezone.utc).isoformat(timespec="seconds")])
            f.flush()
            if k % 25 == 0 or k == len(fichiers):
                print(f"{k}/{len(fichiers)} {nom}", flush=True)
            time.sleep(PAUSE)
    print(f"TERMINÉ ; {len(manquants)} fichier(s) manquant(s) : {', '.join(manquants) or 'aucun'}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
