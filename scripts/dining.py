"""Build a separately reviewable, opt-in manifest for campus dining.
Does not install, enable permissions or access the university website.
"""
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parents[1]
with ZipFile(root / "package.zip") as source:
    manifest = json.loads(source.read("plugin.json"))
    assert not manifest.get("accessPermissions") and not manifest.get("hostPermissions")
    manifest["hostPermissions"] = ["https://my.fudan.edu.cn"]
    manifest["accessPermissions"] = ["net", "fudan-uis"]
    with ZipFile(root / "package-dining-opt-in.zip", "w", ZIP_DEFLATED, compresslevel=9) as out:
        for name in source.namelist():
            if name == "plugin.json":
                out.writestr(name, json.dumps(manifest, ensure_ascii=False, indent=2).encode())
            else:
                out.writestr(name, source.read(name))
