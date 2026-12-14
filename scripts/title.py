from fontTools import subset
from pathlib import Path
font=subset.load_font("artifacts/HuangYou.ttf",subset.Options())
chars=set("".join(p.read_text(encoding="utf8") for p in Path("src").glob("*.tsx"))+"".join(p.read_text(encoding="utf8") for p in Path("src").glob("*.ts")))
s=subset.Subsetter()
s.populate(text="".join(sorted(c for c in chars if ord(c)>127)))
s.subset(font)
font.flavor="woff"
font.save("public/Titles.woff")
