"""Tick checklist boxes: tick.py "unique text in the item" ["evidence note"]. Only run with evidence in hand."""
import pathlib, sys

path = pathlib.Path(__file__).resolve().parent.parent / "checklist.md"
lines = path.read_text(encoding="utf-8").split("\n")
hits = [i for i, l in enumerate(lines) if sys.argv[1] in l and "[ ]" in l]
if len(hits) != 1:
    sys.exit(f"{len(hits)} open items match {sys.argv[1]!r}")
i = hits[0]
lines[i] = lines[i].replace("[ ]", "[x]", 1)
if len(sys.argv) > 2 and lines[i].startswith("- "):
    lines.insert(i + 1, f"  - _Evidence: {sys.argv[2]}_")
path.write_text("\n".join(lines), encoding="utf-8", newline="\n")
print("ticked:", lines[i][:100])
