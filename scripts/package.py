"""Package only the production assets, with plugin.json at the archive root."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parents[1]
dist = root / "dist"
assert (dist / "plugin.json").is_file() and (dist / "index.html").is_file()
with ZipFile(root / "package.zip", "w", ZIP_DEFLATED, compresslevel=9) as archive:
    for path in sorted(dist.rglob("*")):
        if path.is_file():
            archive.write(path, path.relative_to(dist).as_posix())
