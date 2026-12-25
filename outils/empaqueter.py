"""Verifie les references entre fichiers puis cree MONDE_0.mcaddon. Usage : python empaqueter.py"""
import json, re, sys, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BP, RP = ROOT / "behavior_pack", ROOT / "resource_pack"
bad = []
J = {}
CP = ROOT / "chat_pack"
for f in [*BP.rglob("*.json"), *RP.rglob("*.json"), *CP.rglob("*.json")]:
    try:
        J[f.relative_to(ROOT).as_posix()] = json.loads(f.read_text("utf-8"))
    except ValueError as e:
        bad.append(f"JSON {f}: {e}")


def need(ok, msg):
    if not ok:
        bad.append(msg)


def under(prefix): return [v for k, v in J.items() if k.startswith(prefix)]


geo = {g["description"]["identifier"]: g for v in under("resource_pack/models/") for g in v["minecraft:geometry"]}
anims = {k: a for v in under("resource_pack/animations/") for k, a in v["animations"].items()}
rcs = {k for v in under("resource_pack/render_controllers/") for k in v["render_controllers"]}
sounds = J["resource_pack/sounds/sound_definitions.json"]["sound_definitions"]
terrain = J["resource_pack/textures/terrain_texture.json"]["texture_data"]
icons = J["resource_pack/textures/item_texture.json"]["texture_data"]
lang = {l.split("=")[0] for l in (RP / "texts/fr_FR.lang").read_text("utf-8").splitlines()}

server = {v["minecraft:entity"]["description"]["identifier"]: v["minecraft:entity"] for v in under("behavior_pack/entities/")}
client = {v["minecraft:client_entity"]["description"]["identifier"]: v["minecraft:client_entity"]["description"] for v in under("resource_pack/entity/")}
need(server.keys() == client.keys(), "entites serveur/client differentes")
for i, d in client.items():
    g = geo.get(d["geometry"]["default"])
    need(g, f"{i}: geometrie")
    need((RP / (d["textures"]["default"] + ".png")).exists(), f"{i}: texture")
    need({k for r in d["render_controllers"] for k in ([r] if isinstance(r, str) else r)} <= rcs, f"{i}: render controller")
    bones = {b["name"] for b in g["bones"]}
    for a in d["animations"].values():
        need(a in anims, f"{i}: animation {a}")
        need(set(anims[a]["bones"]) <= bones, f"{i}: {a} vise des os absents {set(anims[a]['bones']) - bones}")
    for a in d["scripts"]["animate"]:
        need((a if isinstance(a, str) else next(iter(a))) in d["animations"], f"{i}: animate {a}")
    need(f"entity.{i}.name" in lang, f"{i}: nom")
for i, e in server.items():
    for n, ev in e["events"].items():
        for op in ("add", "remove"):
            for g in ev.get(op, {}).get("component_groups", []):
                need(g in e["component_groups"], f"{i}: groupe {g}")
for k, s in sounds.items():
    for f in s["sounds"]:
        # sounds/mob/… : fichiers du jeu lui-meme, jamais copies dans le pack
        need(f["name"].startswith("sounds/mob/") or (RP / (f["name"] + ".ogg")).exists(), f"son {k}")
for i, e in J["resource_pack/sounds.json"]["entity_sounds"]["entities"].items():
    need(i in server and set(e["events"].values()) <= sounds.keys(), f"sounds.json {i}")
for t in [*terrain.values(), *icons.values()]:
    need((RP / (t["textures"] + ".png")).exists(), f"texture {t}")
for v in under("behavior_pack/blocks/"):
    b = v["minecraft:block"]
    need(b["components"]["minecraft:material_instances"]["*"]["texture"] in terrain, b["description"]["identifier"])
    need(f"tile.{b['description']['identifier']}.name" in lang, "nom bloc")
    g = b["components"]["minecraft:geometry"]
    need(g.startswith("minecraft:") or g in geo, f"geometrie {g}")
for v in under("behavior_pack/items/"):
    c = v["minecraft:item"]["components"]
    need(c["minecraft:icon"] in icons and c["minecraft:display_name"]["value"] in lang, str(v["minecraft:item"]["description"]))
m = [J[f"{p}/manifest.json"] for p in ("behavior_pack", "resource_pack", "chat_pack")]
need(len({tuple(x["header"]["version"]) for x in m}) == 1, "versions differentes")
need(any(d.get("uuid") == m[1]["header"]["uuid"] for d in m[0]["dependencies"]), "dependance BP -> RP")
ids = [x["uuid"] for p in m for x in (p["header"], *p["modules"])]
need(len(ids) == len(set(ids)), "uuid en double")
code = {f.name: f.read_text("utf-8") for f in (BP / "scripts").glob("*.js")}
for n, s in code.items():
    for imp in re.findall(r'from "\./([\w.]+)"', s):
        need(imp in code, f"{n} importe {imp}")

joined = "\n".join(code.values())
for name in set(re.findall(r'(?:son|sonMonde)\([\w.]+(?:\.dimension)?, "([a-z_0-9]+)"', joined)) | set(re.findall(r'(?:cri|bruitage): "([a-z_0-9]+)"', joined)):
    need(f"monde0.{name}" in sounds, f"son inconnu dans les scripts : {name}")
blocks = {v["minecraft:block"]["description"]["identifier"].split(":")[1] for v in under("behavior_pack/blocks/")}
items = {v["minecraft:item"]["description"]["identifier"].split(":")[1] for v in under("behavior_pack/items/")}
for name in set(re.findall(r"\$\{NS\}:(\w+)`", joined)):
    need(name in blocks | items | {i.split(":")[1] for i in server} | {"chasse", "fige", "erre", "fuite", "actif", "touche", "fantome", "accroupi", "imite", "occupe", "null", "pont", "pont_la", "chat", "muet", "monde_zero", "couloirs", "bureau", "maison"} or name.startswith("type_"), f"identifiant inconnu : {name}")

if bad:
    sys.exit("\n".join(bad))
out = ROOT / "MONDE_0.mcaddon"
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for p in (BP, RP, CP):
        for f in sorted(p.rglob("*")):
            if f.is_file():
                z.write(f, f.relative_to(ROOT).as_posix())
print(f"OK : {len(J)} JSON, {len(server)} entites, {len(sounds)} sons, {len(code)} scripts -> {out.name} ({out.stat().st_size / 1e6:.1f} Mo)")
