#!/usr/bin/env python3
"""Inspecte les classeurs INERA sans modifier les données originales.

Usage:
  python3 inspecter_inera.py /chemin/INERA_Stations_Data.xlsx
  python3 inspecter_inera.py /chemin/metadata_INERA_stations.xlsx

Le rapport liste les feuilles, dimensions, en-têtes probables et cellules contenant
Gandajika. Il ne prétend pas normaliser ou valider les observations.
"""
from __future__ import annotations
import argparse
import json
from pathlib import Path
import sys

try:
    from openpyxl import load_workbook
except ImportError:
    print("Dépendance manquante : installez openpyxl (python3 -m pip install openpyxl).", file=sys.stderr)
    raise SystemExit(2)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("workbook", type=Path)
    parser.add_argument("--output", type=Path, default=None)
    args = parser.parse_args()
    if not args.workbook.is_file():
        parser.error(f"Fichier introuvable : {args.workbook}")

    wb = load_workbook(args.workbook, read_only=True, data_only=True)
    report = {"file": args.workbook.name, "sheets": []}
    for ws in wb.worksheets:
        first_rows = []
        gandajika_hits = []
        max_col = min(ws.max_column or 1, 40)
        max_row = min(ws.max_row or 1, 20)
        for row_idx, row in enumerate(ws.iter_rows(min_row=1, max_row=max_row, max_col=max_col, values_only=True), 1):
            vals = [None if v is None else str(v)[:180] for v in row]
            if any(v is not None for v in vals):
                first_rows.append({"row": row_idx, "values": vals})
        scan_rows = min(ws.max_row or 1, 30000)
        for row_idx, row in enumerate(ws.iter_rows(min_row=1, max_row=scan_rows, max_col=max_col, values_only=True), 1):
            for col_idx, value in enumerate(row, 1):
                if isinstance(value, str) and "gandajika" in value.casefold():
                    gandajika_hits.append({"row": row_idx, "column": col_idx, "value": value[:180]})
                    if len(gandajika_hits) >= 100:
                        break
            if len(gandajika_hits) >= 100:
                break
        report["sheets"].append({
            "name": ws.title,
            "max_row": ws.max_row,
            "max_column": ws.max_column,
            "sample_first_rows": first_rows,
            "gandajika_matches_first_30000_rows": gandajika_hits,
        })
    wb.close()
    rendered = json.dumps(report, ensure_ascii=False, indent=2)
    if args.output:
        args.output.write_text(rendered + "\n", encoding="utf-8")
        print(f"Rapport écrit : {args.output}")
    else:
        print(rendered)
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
