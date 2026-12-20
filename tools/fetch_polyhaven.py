"""Download CC0 Poly Haven glTF models (1k textures) into .art/ph. Usage: fetch_polyhaven.py OUT slug..."""
import json, pathlib, sys, urllib.request

UA = {"User-Agent": "asset-pipeline/1.0"}
out = pathlib.Path(sys.argv[1])

def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90).read()

for slug in sys.argv[2:]:
    folder = out / slug
    if (folder / "done").exists():
        continue
    info = json.loads(get(f"https://api.polyhaven.com/info/{slug}"))
    node = json.loads(get(f"https://api.polyhaven.com/files/{slug}"))["gltf"]["1k"]["gltf"]
    files = {f"{slug}.gltf": node["url"], **{k: v["url"] for k, v in node["include"].items()}}
    for rel, url in files.items():
        dest = (folder / rel).resolve()
        assert folder.resolve() in dest.parents and url.startswith("https://dl.polyhaven.org/")
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(get(url))
    (folder / "info.json").write_text(json.dumps({"name": info["name"], "authors": list(info["authors"]), "url": f"https://polyhaven.com/a/{slug}"}))
    (folder / "done").touch()
    print(slug, info["name"], list(info["authors"]), sum(f.stat().st_size for f in folder.rglob("*") if f.is_file()) // 1024, "KB", flush=True)
