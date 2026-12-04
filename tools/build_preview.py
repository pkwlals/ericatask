"""Bundle the game into ONE html file (images, font, code inline) so it can be
opened by double-clicking, without a web server. Preview only — Vercel deploys
the normal multi-file version.

Run: python3 tools/build_preview.py  -> dist/mochi-maze-preview.html
"""
import base64, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
b64 = lambda p: base64.b64encode(p.read_bytes()).decode()

assets = {p.stem: f"data:image/png;base64,{b64(p)}" for p in (ROOT / "assets").glob("*.png") if p.stem != "preview"}

html = (ROOT / "index.html").read_text(encoding="utf-8")
css = (ROOT / "style.css").read_text(encoding="utf-8")
for f in ["Galmuri11.woff2", "Galmuri11-Bold.woff2"]:
    css = css.replace(f"fonts/{f}", f"data:font/woff2;base64,{b64(ROOT / 'fonts' / f)}")

js = ""
for name in ["config.js", "ranking.js", "main.js"]:
    code = (ROOT / "src" / name).read_text(encoding="utf-8")
    code = re.sub(r'^import .*? from "\./.*?";\n', "", code, flags=re.M)
    code = re.sub(r"^export (const|async function|function)", r"\1", code, flags=re.M)
    js += f"\n// ---- {name} ----\n" + code

js = "const __ASSETS = " + repr(assets).replace("'", '"') + ";\n" + js
js = js.replace("im.src = `assets/${n}.png`;", "im.src = __ASSETS[n];")
js = js.replace('`<img src="assets/${n}.png" alt="" />`', '`<img src="${__ASSETS[n]}" alt="" />`')
js = re.sub(r'"assets/(\w+)\.png"', lambda m: f'__ASSETS["{m.group(1)}"]', js)

for stem, uri in assets.items():
    html = html.replace(f'"assets/{stem}.png"', f'"{uri}"')
html = html.replace('<link rel="stylesheet" href="style.css" />', f"<style>\n{css}\n</style>")
html = html.replace('<script type="module" src="src/main.js"></script>', f'<script type="module">\n{js}\n</script>')
assert "assets/" not in html and 'src="src/' not in html

out = ROOT / "dist"
out.mkdir(exist_ok=True)
(out / "mochi-maze-preview.html").write_text(html, encoding="utf-8")
print("ok", round(len(html) / 1024), "KB")
