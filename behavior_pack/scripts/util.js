import { system, world } from "@minecraft/server";

export const NS = "monde0";
export const DIM_ZERO = `${NS}:monde_zero`;
export const DIM_COULOIRS = `${NS}:couloirs`;
export const DIM_BUREAU = `${NS}:bureau`;
export const DIM_MAISON = `${NS}:maison`;
export const special = (p) => p.dimension.id.startsWith(`${NS}:`);
export const erreurs = [];

/** Un événement raté ne doit jamais casser la partie : on journalise et on continue. */
export function essaie(etiquette, fn) {
  try {
    return fn();
  } catch (e) {
    erreurs.push(`${etiquette}: ${e}`);
    if (erreurs.length > 50) erreurs.shift();
    console.warn(`[MONDE 0] ${etiquette}: ${e}`);
    return undefined;
  }
}

export const apres = (ticks, etiquette, fn) => system.runTimeout(() => essaie(etiquette, fn), Math.max(1, Math.round(ticks)));

export const hasard = (a, b) => a + Math.random() * (b - a);
export const entier = (a, b) => Math.floor(hasard(a, b + 1));
export const choix = (liste) => liste[Math.floor(Math.random() * liste.length)];
export const chance = (p) => Math.random() < p;

export function melange(liste) {
  const l = [...liste];
  for (let i = l.length - 1; i > 0; i--) {
    const j = entier(0, i);
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}

/** Range chaque objet dans sa propre case : deux tirages sur la même case en effaceraient un. */
export function range(conteneur, piles) {
  const cases = melange([...Array(conteneur.size).keys()]);
  piles.forEach((pile, i) => conteneur.setItem(cases[i], pile));
}

export const plus = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const moins = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const fois = (a, k) => ({ x: a.x * k, y: a.y * k, z: a.z * k });
export const long = (a) => Math.hypot(a.x, a.y, a.z);
export const dist = (a, b) => long(moins(a, b));
export const norme = (a) => fois(a, 1 / (long(a) || 1));
export const plancher = (a) => ({ x: Math.floor(a.x), y: Math.floor(a.y), z: Math.floor(a.z) });
export const centre = (a) => ({ x: Math.floor(a.x) + 0.5, y: a.y, z: Math.floor(a.z) + 0.5 });

export const joueurs = () => world.getAllPlayers().filter((p) => p.isValid);
/** Les autres joueurs. Vide en solo : tout le mod s'adapte à partir de là. */
export const amis = (p) => joueurs().filter((j) => j.id !== p.id);
export const solo = () => joueurs().length === 1;
export const isole = (p) => !amis(p).some((a) => a.dimension.id === p.dimension.id && dist(a.location, p.location) < 36);

export const vivant = (p) => p.isValid && (p.getComponent("minecraft:health")?.currentValue ?? 0) > 0;

/** Blocs de lumière de la lampe : ils ne cachent rien et n'arrêtent personne. */
export const LUEURS = Array.from({ length: 16 }, (_, i) => `minecraft:light_block_${i}`);
const TRAVERSABLE = /(^minecraft:(air|short_grass|tall_grass|fern|large_fern|snow_layer|vine|web|deadbush|leaf_litter|wildflowers|pink_petals)$)|torch|flower|sapling|carpet|tulip|rail$|_sign$|button$|mushroom$|poppy|dandelion|bush$|light_block/;
export const libre = (b) => !!b && (b.isAir || TRAVERSABLE.test(b.typeId));
export const solide = (b) => !!b && !b.isAir && !b.isLiquid && !TRAVERSABLE.test(b.typeId);

export function bloc(dim, pos) {
  const { min, max } = dim.heightRange;
  if (pos.y < min || pos.y >= max || !dim.isChunkLoaded(pos)) return undefined;
  return dim.getBlock(pos);
}

/** Cherche un sol praticable dans la colonne (x, z), au plus près de `y`. */
export function sol(dim, x, z, y, portee = 10, hauteur = 2) {
  x = Math.floor(x);
  z = Math.floor(z);
  y = Math.floor(y);
  if (!dim.isChunkLoaded({ x, y, z })) return undefined;
  for (let d = 0; d <= portee; d++) {
    for (const yy of d ? [y - d, y + d] : [y]) {
      if (!solide(bloc(dim, { x, y: yy - 1, z }))) continue;
      let ok = true;
      for (let h = 0; h < hauteur && ok; h++) ok = libre(bloc(dim, { x, y: yy + h, z }));
      if (ok) return { x: x + 0.5, y: yy, z: z + 0.5 };
    }
  }
  return undefined;
}

export function directionH(p) {
  const v = p.getViewDirection();
  return norme({ x: v.x || 0.001, y: 0, z: v.z });
}

export const tourne = (v, a) => ({ x: v.x * Math.cos(a) - v.z * Math.sin(a), y: v.y, z: v.x * Math.sin(a) + v.z * Math.cos(a) });

/** Trouve un emplacement au sol autour du joueur. cote : "devant" | "derriere" | "partout". */
export function endroit(p, { min, max, cote = "partout", hauteur = 2, portee = 10, cache = false, sombre = false, visible = false }) {
  const base = directionH(p);
  for (let i = 0; i < 28; i++) {
    const a = cote === "devant" ? hasard(-0.5, 0.5) : cote === "derriere" ? Math.PI + hasard(-0.8, 0.8) : hasard(0, Math.PI * 2);
    const d = fois(tourne(base, a), hasard(min, max));
    const l = sol(p.dimension, p.location.x + d.x, p.location.z + d.z, p.location.y, portee, hauteur);
    if (!l || dist(l, p.location) < min * 0.8) continue;
    if (sombre && p.dimension.getLightLevel(l) > 7) continue;
    if (cache && joueurs().some((j) => j.dimension.id === p.dimension.id && voit(j, plus(l, { x: 0, y: 1.2, z: 0 })))) continue;
    if (visible && !voit(p, plus(l, { x: 0, y: 1.5, z: 0 }), 0.75, 48, true)) continue;
    return l;
  }
  return undefined;
}

/** Vrai si `cible` est dans le champ de vision du joueur, sans mur opaque entre les deux. `net` : même un feuillage gêne. */
export function voit(p, cible, cos = 0.55, portee = 96, net = false) {
  const tete = p.getHeadLocation();
  const v = moins(cible, tete);
  const d = long(v);
  if (d > portee) return false;
  if (d < 1) return true;
  const n = fois(v, 1 / d);
  const r = p.getViewDirection();
  if (n.x * r.x + n.y * r.y + n.z * r.z < cos) return false;
  const obstacle = p.dimension.getBlockFromRay(tete, n, { maxDistance: Math.max(1, d - 0.6), includePassableBlocks: false, includeLiquidBlocks: false, excludeTypes: LUEURS });
  return !obstacle || (!net && /glass|leaves|bars|fence/.test(obstacle.block.typeId));
}

export const lumiere = (p) => p.dimension.getLightLevel(plancher(p.getHeadLocation()));
export const nuit = () => {
  const t = world.getTimeOfDay();
  return t > 12800 && t < 23200;
};
/** Sous terre : aucune lumière du ciel. */
export const sousTerre = (p) => p.dimension.id === "minecraft:overworld" && p.location.y < 58 && p.dimension.getSkyLightLevel(plancher(p.getHeadLocation())) === 0;
export const dehors = (p) => p.dimension.id === "minecraft:overworld" && p.dimension.getSkyLightLevel(plancher(p.getHeadLocation())) >= 10;
