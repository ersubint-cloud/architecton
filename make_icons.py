# Builds the app icons from logo.png (decoded from logo.b64 during the build).
import sys, base64, os
from PIL import Image
out = sys.argv[1] if len(sys.argv) > 1 else "."
with open(os.path.join(out, "logo.png"), "wb") as f:
    f.write(base64.b64decode(open("logo.b64").read()))
disc = Image.open(os.path.join(out, "logo.png")).convert("RGBA")
def icon(size, scale, name):
    bg = Image.new("RGBA", (size, size), (255, 255, 255, 255))
    n = int(size * scale); lg = disc.resize((n, n), Image.LANCZOS)
    bg.alpha_composite(lg, ((size - n) // 2, (size - n) // 2))
    bg.convert("RGB").save(os.path.join(out, name), optimize=True)
icon(192, 0.96, "icon-192.png"); icon(512, 0.96, "icon-512.png"); icon(512, 0.74, "icon-maskable-512.png")
print("icons ok")
