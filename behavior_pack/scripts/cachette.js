import { system } from "@minecraft/server";
import * as fx from "./effets.js";
import { bloc, dist, essaie, joueurs, libre, norme, NS, moins, plus, fois, vivant } from "./util.js";
import { T } from "./langue.js";

/** @typedef {{ dim: string, l: import("@minecraft/server").Vector3, avant: import("@minecraft/server").Vector3, souffle: number, vide: number, menace: number, depuis: number }} Cache */
/** @type {Map<string, Cache>} */
const caches = new Map();
/** Joueurs couverts par un leurre : id -> { fin, l }. */
const leurres = new Map();
/** @type {{ dim: string, l: import("@minecraft/server").Vector3, fin: number }[]} */
let cercles = [];
const RAYON_SEL = 4.2;
const LACETS = { north: 180, south: 0, west: 90, east: -90 };

export const dedans = (p) => caches.has(p.id);
export const couvert = (p) => caches.has(p.id) || system.currentTick < (leurres.get(p.id)?.fin ?? 0);
/** L'étiquette que lit l'IA du jeu : un joueur couvert n'est plus une cible. */
const etiquette = (p) => { const v = couvert(p); if (v !== p.hasTag("m0_cache")) v ? p.addTag("m0_cache") : p.removeTag("m0_cache"); };
/** Vrai s'il retient sa respiration : accroupi, tant qu'il lui reste du souffle. */
const retient = (p, c) => p.isSneaking && system.currentTick >= c.vide;

const centre = (l) => ({ x: l.x + 0.5, y: l.y, z: l.z + 0.5 });
const occupe = (b, v) => essaie("armoire", () => b.setPermutation(b.permutation.withState(/** @type {any} */ (`${NS}:occupe`), v)));

export function entre(p, b) {
  if (caches.has(p.id)) return sort(p);
  if ([...caches.values()].some((c) => c.dim === b.dimension.id && dist(c.l, b.location) < 0.5)) return fx.barre(p, T("§7Il y a déjà quelqu'un. §8Tu l'entends respirer."));
  if (!libre(bloc(b.dimension, plus(b.location, { x: 0, y: 1, z: 0 })))) return fx.barre(p, T("§7Trop bas pour s'y glisser."));
  const l = { ...b.location };
  const avant = { ...p.location };
  const face = String(b.permutation.getState("minecraft:cardinal_direction") ?? "north");
  occupe(b, true);
  fx.son(p, "grincement");
  fx.fondu(p, 0.2, { entree: 0.1, sortie: 0.3 });
  p.teleport(centre(l), { rotation: { x: 0, y: LACETS[face] ?? 0 } });
  caches.set(p.id, { dim: p.dimension.id, l, avant, souffle: 100, vide: 0, menace: -999, depuis: system.currentTick });
  etiquette(p);
  fx.barre(p, T("§7Caché. §fAccroupis-toi§7 pour retenir ta respiration."));
}

export function sort(p) {
  const c = caches.get(p.id);
  if (!c) return;
  caches.delete(p.id);
  if (p.isValid) etiquette(p);
  const b = p.isValid && p.dimension.id === c.dim ? bloc(p.dimension, c.l) : undefined;
  if (b?.typeId !== `${NS}:armoire`) return;
  const face = String(b.permutation.getState("minecraft:cardinal_direction") ?? "north");
  const a = (LACETS[face] * Math.PI) / 180;
  // on ressort toujours devant : jamais coincé dans le bois quand la porte se referme
  if (dist(p.location, centre(c.l)) < 0.8) p.teleport(plus(centre(c.l), { x: -Math.sin(a) * 1.05, y: 0, z: Math.cos(a) * 1.05 }));
  fx.sonMonde(p.dimension, "grincement", c.l, { volume: 0.7 });
  apresSortie(b);
}
const apresSortie = (b) => system.runTimeout(() => essaie("armoire", () => {
  const l = b.location;
  if (![...caches.values()].some((c) => dist(c.l, l) < 0.5) && b.typeId === `${NS}:armoire`) occupe(b, false);
}), 3);

/** Quelqu'un rôde devant : appelée par le monstre qui fouille. Vrai s'il le trouve. */
export function fouille(p, d) {
  const c = caches.get(p.id);
  if (!c) return false;
  if (d < 4.5) c.menace = system.currentTick;
  return d < 2.6 && !retient(p, c) && Math.random() < 0.08;
}

export function leurre(p, secondes, l) {
  leurres.set(p.id, { fin: system.currentTick + secondes * 20, l });
  etiquette(p);
}
/** Ce qu'une créature peut savoir de sa proie : l'endroit où elle l'a perdue, jamais où elle est. */
export function piste(p) {
  const c = caches.get(p.id);
  if (!c) return leurres.has(p.id) ? { avant: leurres.get(p.id).l, porte: leurres.get(p.id).l, depuis: 999 } : undefined;
  const b = bloc(p.dimension, c.l);
  const a = ((LACETS[String(b?.permutation.getState("minecraft:cardinal_direction") ?? "north")] ?? 0) * Math.PI) / 180;
  return { avant: c.avant, porte: plus(centre(c.l), { x: -Math.sin(a) * 1.9, y: 0, z: Math.cos(a) * 1.9 }), depuis: system.currentTick - c.depuis };
}
export function cercle(p, secondes) {
  cercles.push({ dim: p.dimension.id, l: { ...p.location }, fin: system.currentTick + secondes * 20 });
}
/** Direction pour repousser une créature entrée dans un cercle de sel. */
export function sel(e) {
  const c = cercles.find((x) => x.dim === e.dimension.id && dist(x.l, e.location) < RAYON_SEL);
  if (!c) return undefined;
  const v = moins(e.location, c.l);
  return fois(norme({ x: v.x || 0.01, y: 0, z: v.z }), 0.9);
}

/** Toutes les 4 ticks. */
export function tick() {
  for (const p of joueurs()) {
    etiquette(p);
    const c = caches.get(p.id);
    if (!c) continue;
    const b = p.dimension.id === c.dim ? bloc(p.dimension, c.l) : undefined;
    const ecart = Math.hypot(p.location.x - c.l.x - 0.5, p.location.z - c.l.z - 0.5);
    // bousculé sans avoir marché : on reste dedans
    const m = p.inputInfo?.getMovementVector();
    if (b && m && !m.x && !m.y && ecart > 0.15 && ecart < 1.5 && vivant(p)) {
      p.teleport(centre(c.l));
      continue;
    }
    if (!vivant(p) || b?.typeId !== `${NS}:armoire` || (system.currentTick - c.depuis > 10 && ecart > 0.55)) {
      sort(p);
      continue;
    }
    const tient = retient(p, c);
    c.souffle = Math.min(100, Math.max(0, c.souffle + (tient ? -1.6 : 3)));
    if (tient && c.souffle <= 0) {
      // à bout de souffle : on respire fort, et on ne peut plus se retenir un moment
      c.vide = system.currentTick + 70;
      fx.sonMonde(p.dimension, "respiration", p.location, { pitch: 1.4 });
    }
    const pres = system.currentTick - c.menace < 30;
    if (pres && system.currentTick % 20 < 4) fx.son(p, "battement", { volume: tient ? 0.9 : 0.5, pitch: 1.2 });
    if (pres || c.souffle < 100) {
      const n = Math.round(c.souffle / 10);
      fx.barre(p, `${pres ? T("§cIl est là. ") : "§7"}${tient ? T("§fNe respire pas ") : system.currentTick < c.vide ? T("§4Tu suffoques ") : T("§7Accroupis-toi ")}§b${"|".repeat(n)}§8${"|".repeat(10 - n)}`);
    }
  }
  if (cercles.length && system.currentTick % 12 < 4) {
    cercles = cercles.filter((c) => system.currentTick < c.fin);
    for (const c of cercles) {
      const d = joueurs().find((j) => j.dimension.id === c.dim)?.dimension;
      if (!d?.isChunkLoaded(c.l)) continue;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        essaie("sel", () => d.spawnParticle("minecraft:endrod", { x: c.l.x + Math.cos(a) * 3.8, y: c.l.y + 0.1, z: c.l.z + Math.sin(a) * 3.8 }));
      }
    }
  }
}

export function oublie(id) {
  const c = caches.get(id);
  caches.delete(id);
  leurres.delete(id);
  const j = c && joueurs().find((x) => x.dimension.id === c.dim);
  const b = j && c && bloc(j.dimension, c.l);
  if (b?.typeId === `${NS}:armoire`) occupe(b, false);
}
