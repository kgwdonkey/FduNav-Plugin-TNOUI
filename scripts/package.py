"""Package only the production assets, with plugin.json at the archive root."""
from argparse import ArgumentParser
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

parser = ArgumentParser()
parser.add_argument("--desktop", action="store_true")
desktop = parser.parse_args().desktop
root = Path(__file__).resolve().parents[1]
dist = root / ("dist-desktop" if desktop else "dist")
target = root / ("package-api2.zip" if desktop else "package.zip")
assert (dist / "plugin.json").is_file() and (dist / "index.html").is_file()
with ZipFile(target, "w", ZIP_DEFLATED, compresslevel=9) as archive:
    for path in sorted(dist.rglob("*")):
        if not path.is_file():
            continue
        name = path.relative_to(dist).as_posix()
        if desktop:
            entry = ZipInfo(name)
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, path.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
        else:
            archive.write(path, name)
