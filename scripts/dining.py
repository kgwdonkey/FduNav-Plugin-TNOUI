"""Keep the historical download name as a byte-for-byte alias of the standard release."""
from pathlib import Path
from shutil import copyfile
from zipfile import ZipFile
import json

root = Path(__file__).resolve().parents[1]
with ZipFile(root / "package.zip") as archive:
    manifest = json.loads(archive.read("plugin.json"))
    assert manifest["hostPermissions"] == ["https://my.fudan.edu.cn", "https://www.xyfw.fudan.edu.cn"]
    assert manifest["accessPermissions"] == ["net", "fudan-uis"]
copyfile(root / "package.zip", root / "package-dining-opt-in.zip")
