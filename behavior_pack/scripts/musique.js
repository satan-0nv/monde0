import { system } from "@minecraft/server";
import { etat } from "./etat.js";
import * as fx from "./effets.js";
import { actifs, dansPoursuite } from "./monstres.js";
import { palier } from "./sante.js";
import { DIM_BUREAU, DIM_COULOIRS, DIM_MAISON, DIM_ZERO, dist, essaie, isole, joueurs, lumiere } from "./util.js";

const DUREE = 24 * 20 - 24;
const COUCHES = [["couche_1", 0.14, 0.5], ["couche_2", 0.36, 0.45], ["couche_3", 0.56, 0.4]];
const pistes = new Map();

/** 0 = calme, 1 = terreur. Dépend des monstres proches, du noir, de la phase et de la solitude. */
function tension(p) {
  let danger = 0;
  for (const c of actifs.values()) {
    if (c.e.isValid && c.e.dimension.id === p.dimension.id) danger = Math.max(danger, 1 - dist(c.e.location, p.location) / 44);
  }
  const vague = Math.max(0, Math.sin(system.currentTick / 1900 + p.name.length));
  let t = (etat.phase / 7) * 0.34 * vague + danger * 0.85;
  if (etat.phase > 0 && lumiere(p) <= 5) t += 0.08;
  if (etat.phase >= 3 && isole(p)) t += 0.05;
  t += [0, 0.03, 0.09, 0.17][palier(p)];
  if (p.dimension.id === DIM_COULOIRS) t += 0.16;
  if (p.dimension.id === DIM_BUREAU || p.dimension.id === DIM_MAISON) t += 0.3;
  return Math.min(1, t);
}

/** Chaque seconde : les couches entrent et sortent selon la tension, sans coupure. */
export function tick() {
  for (const p of joueurs()) {
    const s = pistes.get(p.id) ?? { t: 0, c: COUCHES.map(() => ({ fin: 0, v: 0, i: undefined })) };
    pistes.set(p.id, s);
    const muet = !etat.actif || !etat.musique || etat.volume <= 0 || p.dimension.id === DIM_ZERO;
    const but = muet ? 0 : tension(p);
    s.t += (but - s.t) * (but > s.t ? 0.22 : 0.06);
    const chasse = dansPoursuite(p);
    COUCHES.forEach(([nom, seuil, plage], k) => {
      const c = s.c[k];
      let v = Math.min(1, Math.max(0, (s.t - Number(seuil)) / Number(plage)));
      if (chasse && k > 0) v *= 0.25;
      if (system.currentTick >= c.fin) {
        c.i = undefined;
        if (v > 0.04) {
          c.i = fx.son(p, String(nom), { volume: v });
          c.fin = system.currentTick + DUREE;
        }
      } else if (Math.abs(v - c.v) > 0.02) essaie("musique", () => c.i?.setVolume(v * etat.volume));
      c.v = v;
    });
  }
}

export const oublie = (id) => pistes.delete(id);
export const mesure = (p) => pistes.get(p.id)?.t ?? 0;
