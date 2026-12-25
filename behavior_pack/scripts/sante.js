import { system } from "@minecraft/server";
import { estElu, etat } from "./etat.js";
import * as fx from "./effets.js";
import * as lampe from "./lampe.js";
import { hallucine } from "./hallucinations.js";
import { actifs, fait } from "./monstres.js";
import { amis, apres, chance, choix, dehors, DIM_ZERO, dist, essaie, hasard, isole, joueurs, lumiere, nuit, plus, special, vivant, voit } from "./util.js";
import { T } from "./langue.js";

/** @type {Map<string, any>} */
const esprits = new Map();
const NOMS = [[75, "§acalme"], [50, "§efragile"], [25, "§6trouble"], [1, "§cbrisé"], [0, "§4…"]];

function esprit(p) {
  let s = esprits.get(p.id);
  if (!s) {
    const v = p.getDynamicProperty("m0:sante");
    s = { v: typeof v === "number" ? v : 100, ecrit: 100, suite: system.currentTick + 900, repit: 0, montre: 0, vu: 100, crise: false, force: false };
    esprits.set(p.id, s);
  }
  return s;
}

/** La santé mentale s'éveille avec la phase 1, ou plus tôt si on la règle à la commande. */
const compte = (p) => etat.actif && etat.folie && !estElu(p) && (etat.phase >= 1 || esprit(p).force);
export const sante = (p) => (compte(p) ? esprit(p).v : 100);
/** 0 = va bien, 1 = fragile, 2 = trouble, 3 = brisé. */
export const palier = (p) => {
  const v = sante(p);
  return v >= 75 ? 0 : v >= 50 ? 1 : v >= 25 ? 2 : 3;
};
export const nomme = (p) => T(String(NOMS.find(([n]) => sante(p) >= Number(n))?.[1]));

export function change(p, n) {
  if (!compte(p)) return;
  const s = esprit(p);
  const bas = system.currentTick < s.repit ? 12 : 0;
  s.v = Math.min(100, Math.max(Math.min(bas, s.v), s.v + n));
  if (Math.abs(s.v - s.vu) >= 5) {
    s.vu = s.v;
    s.montre = system.currentTick + 100;
  }
}

export function fixe(p, v, force = true) {
  const s = esprit(p);
  s.force = force;
  s.v = s.vu = v;
  s.crise = false;
  s.repit = 0;
  s.montre = system.currentTick + 100;
  s.suite = system.currentTick + 60;
}

/** Ce que l'endroit fait à la tête du joueur, par seconde. */
function variation(p) {
  let n = 0;
  const l = lumiere(p);
  const eclaire = lampe.allumee(p);
  let menace = false;
  for (const c of actifs.values()) {
    if (!c.e.isValid || c.e.dimension.id !== p.dimension.id) continue;
    const d = dist(c.e.location, p.location);
    if (d < 40) menace = true;
    if (d < 48 && voit(p, plus(c.e.location, { x: 0, y: 1.2, z: 0 }))) n -= d < 12 ? 1.6 : 0.7;
  }
  if (l <= 4 && !eclaire) n -= 0.45;
  if (special(p)) n -= 0.3;
  // la peur pèse davantage à mesure que le monde se dégrade
  n *= 0.45 + etat.phase * 0.11;
  if (!menace && !special(p)) {
    if (l >= 10 && !eclaire) n += !nuit() && dehors(p) ? 0.6 : 0.35;
  }
  // on tient mieux à deux ; seul au milieu d'un groupe, c'est l'inverse
  if (amis(p).length) n += isole(p) ? -0.12 : 0.22;
  return n;
}

/** À zéro : trou noir. Le joueur se réveille au même endroit, mais plus tout à fait seul. */
function crise(p, s) {
  s.crise = true;
  fx.son(p, "crise");
  fx.secousse(p, 0.35, 4);
  p.addEffect("minecraft:slowness", 120, { amplifier: 3, showParticles: false });
  p.addEffect("minecraft:resistance", 200, { amplifier: 4, showParticles: false });
  fx.cacheInterface(p, 7);
  apres(30, "trou noir", () => p.isValid && fx.fondu(p, 4.5, { entree: 1.2, sortie: 2 }));
  for (const a of amis(p)) if (a.dimension.id === p.dimension.id) a.sendMessage(T`§8<> ${p.name} ne répond plus.`);
  apres(130, "retour à soi", () => {
    s.crise = false;
    s.v = s.vu = 38;
    s.repit = system.currentTick + 20 * 180;
    s.suite = system.currentTick + 500;
    if (!vivant(p)) return;
    p.sendMessage(choix([T("§8Tu es resté debout, immobile. §7Longtemps."), T("§8Tes mains sont pleines de terre. §7Tu n'as rien creusé."), T("§8Quelqu'un a parlé avec ta voix. §7Il vient juste de s'arrêter.")]));
    fx.son(p, "respiration", { ou: fx.derriere(p, 1.5) });
    if (!special(p)) essaie("après crise", () => fait("copie", p));
  });
}

const OEIL = (v) => fx.ICONES.oeil[v >= 75 ? 0 : v >= 50 ? 1 : v >= 25 ? 2 : v >= 8 ? 3 : 4];
const PILE = (v) => fx.ICONES.pile[v > 75 ? 0 : v > 45 ? 1 : v > 18 ? 2 : v > 0 ? 3 : 4];

function jauge(p, s) {
  if (!etat.jauge || s.crise || !fx.barreLibre(p)) return;
  const tient = lampe.tenue(p);
  if (!tient && s.v >= 75 && system.currentTick > s.montre) return;
  // au plus bas, même la jauge ment
  const v = s.v < 14 && chance(0.4) ? 100 : s.v;
  p.onScreenDisplay.setActionBar(compte(p) ? OEIL(v) + (tient ? ` ${PILE(lampe.pile(p))}` : "") : tient ? PILE(lampe.pile(p)) : "");
}

/** Chaque seconde. */
export function tick() {
  for (const p of joueurs()) {
    if (!vivant(p)) continue;
    const s = esprit(p);
    if (compte(p) && !p.hasTag("m0_oeil")) {
      p.addTag("m0_oeil");
      s.montre = system.currentTick + 240;
      p.sendMessage(T("§8§oUn œil s'est ouvert en bas de ta vue. Il montre l'état de ton esprit. §7Évite le noir."));
    }
    if (compte(p) && p.dimension.id !== DIM_ZERO && !s.crise) {
      change(p, variation(p));
      if (s.v <= 0) crise(p, s);
      else if (s.v >= 75) s.suite = Math.max(s.suite, system.currentTick + 200);
      else if (system.currentTick >= s.suite) {
        const n = palier(p);
        const [a, b] = [[60, 120], [60, 120], [28, 62], [13, 30]][n];
        s.suite = system.currentTick + 20 * hasard(a, b);
        essaie("hallucination", () => hallucine(p, n, (x) => change(p, x)));
        if (n === 3 && chance(0.3)) {
          for (const j of amis(p)) if (j.dimension.id === p.dimension.id && dist(j.location, p.location) < 24) j.sendMessage(T`§8<> ${p.name} regarde quelque chose. Toi, tu ne vois rien.`);
        }
      }
    }
    if (Math.abs(s.v - s.ecrit) >= 2) {
      p.setDynamicProperty("m0:sante", s.v);
      s.ecrit = s.v;
    }
    essaie("jauge", () => jauge(p, s));
  }
}

const REPAS = { "minecraft:golden_apple": 25, "minecraft:enchanted_golden_apple": 60, "minecraft:mushroom_stew": 12, "minecraft:rabbit_stew": 14, "minecraft:beetroot_soup": 12, "minecraft:honey_bottle": 8, "minecraft:cookie": 3 };
export function mange(p, type) {
  if (REPAS[type]) change(p, REPAS[type]);
}

export function oublie(id) {
  esprits.delete(id);
}
