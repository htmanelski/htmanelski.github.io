"""Build the website's USGS VNIR and MIR bundles from ASCIIdata_splib07a.zip."""
import argparse
import gzip
import json
from pathlib import Path
import re
from zipfile import ZipFile

import numpy as np


GRIDS = {
    "mir": {"start": 500, "step": 2, "count": 2251},  # cm^-1
    "vnir": {"start": 350, "step": 5, "count": 431},  # nm
}
CHAPTERS = {"ChapterM_Minerals", "ChapterC_Coatings", "ChapterS_SoilsAndMixtures"}
DATASET = "https://doi.org/10.5066/F7RR1WDJ"


def read_vector(archive, path):
    with archive.open(path) as stream:
        return np.loadtxt(stream, skiprows=1)


def build(archive, output):
    paths = sorted(archive.namelist())
    wavelengths = {
        Path(path).stem.split("_")[2]: read_vector(archive, path)
        for path in paths if "/splib07a_Wavelengths_" in path
    }
    records = {band: [] for band in GRIDS}
    rows = {band: [] for band in GRIDS}
    skipped = []
    for path in paths:
        member = Path(path)
        if member.suffix != ".txt":
            continue
        if member.parent.name not in CHAPTERS and not (
            member.parent.name == "ChapterL_Liquids" and member.name.startswith("splib07a_H2O-Ice_")
        ):
            continue
        match = re.fullmatch(r"splib07a_(.+)_(BECK|ASD\w{2}|NIC4|AVIRIS)[a-z]*_(AREF|RREF)", member.stem)
        if not match:
            skipped.append(member.name)
            continue
        title, instrument, scale = match.groups()
        wave = wavelengths["ASD" if instrument.startswith("ASD") else instrument]
        y = read_vector(archive, path)
        if y.shape != wave.shape or not np.all(np.diff(wave) > 0):
            raise ValueError(f"Wavelength grid mismatch for {member.name}")
        y[y < -1e30] = np.nan
        valid = np.isfinite(y)
        if not valid.any():
            skipped.append(member.name)
            continue
        sample = re.search(r"(?<!\w)(\d+(?:-\d+)?)um(?: |$)", title.replace("_", " "))
        metadata = {
            "source": "USGS",
            "sampleId": "USGS:" + title,
            "name": title.replace("_", " "),
            "filename": member.name,
            "instrument": instrument,
            "quantity": "reflectance",
            "reflectanceScale": scale,
            "reference": DATASET,
            "minWavelength": float(wave[valid][0]),
            "maxWavelength": float(wave[valid][-1]),
        }
        if sample:
            metadata["grain"] = sample[1]
        for band, grid in GRIDS.items():
            wanted = grid["start"] + grid["step"] * np.arange(grid["count"])
            if band == "mir":
                # Beckman only reaches ~3 µm and has much coarser wavenumber sampling.
                if instrument != "NIC4":
                    continue
                x, values = (1e4 / wave)[::-1], y[::-1]
                band_metadata = {
                    "resolution": 4.0,  # USGS NIC4 bandpass converted from µm to cm^-1.
                    "spacing": float(np.median(np.diff(x))),
                }
            else:
                x, values = (wave * 1000).round(3), y
                band_metadata = {}
            row = np.interp(wanted, x, values, left=np.nan, right=np.nan)
            if np.isfinite(row).sum() < 20:
                continue
            records[band].append({**metadata, **band_metadata, "index": len(rows[band])})
            rows[band].append(row)
    for band, grid in GRIDS.items():
        folder = output / band
        folder.mkdir(parents=True, exist_ok=True)
        binary = np.asarray(rows[band], dtype="<f4").tobytes()
        catalogue = {
            "version": "USGS-splib07a-geologic",
            "grid": grid,
            "format": "little-endian float32, row-major; NaN = no coverage",
            "binaryBytes": len(binary),
            "records": records[band],
        }
        (folder / "catalogue.json").write_text(json.dumps(catalogue, separators=(",", ":")) + "\n")
        (folder / "spectra.f32.gz").write_bytes(gzip.compress(binary, mtime=0))
        print(f"{band}: {len(records[band])} measurements")
    if skipped:
        print("Skipped unrecognized or empty entries:", *skipped, sep="\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--output", type=Path, default=Path("ir-spectral-matcher/usgs"))
    args = parser.parse_args()
    with ZipFile(args.archive) as source:
        build(source, args.output)
