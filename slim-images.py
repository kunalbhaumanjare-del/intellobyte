# One-off: shrink images to what the page actually shows (sizes measured in image-sizes.json).
# Shown images keep 3x their largest on-screen size (sharp on 3x phone screens); images that only sit in
# display:none template blocks are capped at 480 px. Each file keeps its current encoding (WebP bytes stay WebP,
# JPEG stays JPEG, PNG stays PNG) and is only rewritten when the result is smaller. SVGs are not touched.
import io, json, math, os, sys
from PIL import Image

SCALE, HIDDEN_CAP = 3, 480
data = json.load(open("image-sizes.json"))

def encode(im, kind):
    b = io.BytesIO()
    if kind == "webp": im.save(b, "WEBP", quality=82, method=6)
    elif kind == "jpeg": im.convert("RGB").save(b, "JPEG", quality=82, optimize=True, progressive=True)
    else: im.save(b, "PNG", optimize=True)
    return b.getvalue()

def kind_of(raw):
    if raw[:4] == b"RIFF": return "webp"
    if raw[:3] == b"\xff\xd8\xff": return "jpeg"
    if raw[:8] == b"\x89PNG\r\n\x1a\n": return "png"
    return None

jobs = [(p, wh) for p, wh in data["shown"].items()] + [(p, None) for p in data["hidden"]]
before = after = 0
for path, wh in jobs:
    # /_fc/ib/* is copied from demos/* by inject-demos.mjs on every build: slim the source, not the copy
    f = os.path.join("demos", path[len("/_fc/ib/"):]) if path.startswith("/_fc/ib/") else os.path.join("site", path.lstrip("/"))
    if not os.path.isfile(f): print("missing", path); continue
    raw = open(f, "rb").read(); kind = kind_of(raw)
    if not kind: continue
    im = Image.open(io.BytesIO(raw)); W, H = im.size
    if wh: tw, th = min(W, math.ceil(wh[0] * SCALE)), min(H, math.ceil(wh[1] * SCALE))
    else: tw = th = HIDDEN_CAP
    r = max(tw / W, th / H) if wh else min(1, HIDDEN_CAP / max(W, H))  # keep aspect; cover the needed box
    if r >= 0.85: continue  # already close to what's needed
    if im.mode == "P": im = im.convert("RGBA")
    elif im.mode not in ("RGB", "RGBA"): im = im.convert("RGBA" if "A" in im.mode else "RGB")
    im = im.resize((max(1, round(W * r)), max(1, round(H * r))), Image.LANCZOS)
    new = encode(im, kind)
    if len(new) >= len(raw): continue
    open(f, "wb").write(new)
    before += len(raw); after += len(new)
    print(f"{path.split('/')[-1][:32]:34} {W}x{H} -> {im.size[0]}x{im.size[1]}  {len(raw)//1024} -> {len(new)//1024} KB")
print(f"total {before//1024} -> {after//1024} KB")
