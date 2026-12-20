"""Contact sheet of renders. sheet.py OUT COLS img..."""
import sys, pathlib
from PIL import Image, ImageDraw
cols = int(sys.argv[2])
paths = [pathlib.Path(p) for p in sys.argv[3:]]
ims = [Image.open(p).convert("RGB") for p in paths]
w, h = ims[0].size
s = Image.new("RGB", (cols * w, -(-len(ims) // cols) * h))
d = ImageDraw.Draw(s)
for i, im in enumerate(ims):
    x, y = (i % cols) * w, (i // cols) * h
    s.paste(im.resize((w, h)), (x, y))
    d.text((x + 6, y + 4), paths[i].stem, fill=(255, 255, 0))
s.save(sys.argv[1], quality=90)
