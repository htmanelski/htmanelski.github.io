"""Build matcher bundles from a JPL ECOSTRESS ASCII order ZIP."""
import argparse
import gzip
import json
from pathlib import Path
from zipfile import ZipFile

import numpy as np
from prepare_usgs import GRIDS


def build(archive, output):
    records = {band: [] for band in GRIDS}
    rows = {band: [] for band in GRIDS}
    for path in sorted(archive.namelist()):
        if not path.startswith(("mineral.", "rock.")) or not path.endswith(".spectrum.txt"):
            continue
        header, points = {}, []
        for line in archive.read(path).decode("latin1").splitlines():
            if ":" in line:
                key, value = line.split(":", 1)
                header[key.lower().strip()] = value.strip()
            elif len(line.split()) == 2:
                try:
                    points.append(tuple(map(float, line.split())))
                except ValueError:
                    pass
        if "reflectance" not in header["measurement"].lower():
            continue
        if header["y units"].lower() != "reflectance (percent)" or header["x units"].lower() != "wavelength (micrometers)":
            raise ValueError(f"Unexpected units in {path}")
        wave, values = np.asarray(points).T
        order = np.argsort(wave, kind="stable")
        wave, unique = np.unique(wave[order], return_index=True)
        values = values[order][unique] / 100
        values[values < 0] = np.nan
        for band, grid in GRIDS.items():
            axis = grid["start"] + grid["step"] * np.arange(grid["count"])
            target = 10000 / axis if band == "mir" else axis / 1000
            row = np.interp(target, wave, values, left=np.nan, right=np.nan)
            if np.isfinite(row).sum() < 20:
                continue
            record = dict(source="ECOSTRESS", name=header["name"], filename=path,
                          sampleId=header["sample no."], grain=header["particle size"],
                          instrument=path.split(".")[-3], owner=header["owner"],
                          materialType=header["type"], materialClass=header["class"],
                          quantity="reflectance", measurement=header["measurement"],
                          minWavelength=wave[0], maxWavelength=wave[-1], index=len(rows[band]))
            if band == "mir":
                inside = wave[(wave >= target.min()) & (wave <= target.max())]
                if len(inside) < 2:
                    continue
                spacing = float(np.median(-np.diff(10000 / inside)))
                record.update(spacing=spacing, resolution=max(4, 2 * spacing))
            records[band].append(record)
            rows[band].append(row)
    for band, grid in GRIDS.items():
        folder = output / band
        folder.mkdir(parents=True, exist_ok=True)
        binary = np.asarray(rows[band], dtype="<f4").tobytes()
        catalogue = dict(version="ECOSTRESS-1.0", grid=grid, binaryBytes=len(binary), records=records[band])
        (folder / "catalogue.json").write_text(json.dumps(catalogue, separators=(",", ":")))
        (folder / "spectra.f32.gz").write_bytes(gzip.compress(binary, mtime=0))
        print(band, len(rows[band]))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive")
    parser.add_argument("--output", type=Path, default=Path("ir-spectral-matcher/ecostress"))
    args = parser.parse_args()
    with ZipFile(args.archive) as source:
        build(source, args.output)
