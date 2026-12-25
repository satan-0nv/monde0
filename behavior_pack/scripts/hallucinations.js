import { system } from "@minecraft/server";
import { etat } from "./etat.js";
import * as fx from "./effets.js";
import { habille } from "./double.js";
import * as lampe from "./lampe.js";
import { actifs } from "./monstres.js";
import { amis, apres, chance, choix, DIM_ZERO, directionH, dist, endroit, entier, essaie, fois, hasard, joueurs, moins, norme, NS, plus, sol, solo, vivant, voit } from "./util.js";
import { T } from "./langue.js";

/** Créatures imaginaires : une vraie entité, invisible pour tous sauf pour celui qui l'imagine. Elle ne touche jamais personne.
 * @type {Map<string, any>} */
const fantomes = new Map();
export const estFantome = (e) => fantomes.has(e.id);

export function imagine(type, p, ou, m, extra = {}) {
  if ([...fantomes.values()].filter((f) => f.p === p.id).length >= 5) return undefined;
  const e = p.dimension.spawnEntity(`${NS}:${type}`, ou);
  fantomes.set(e.id, { e, type, p: p.id, m, ne: system.currentTick, vu: 0, ...extra });
  e.setProperty(`${NS}:fantome`, true);
  p.setPropertyOverrideForEntity(e, `${NS}:fantome`, false);
  // le nom, lui, se verrait chez tout le monde : seulement quand il n'y a personne d'autre
  if (extra.nom && solo()) e.nameTag = extra.nom;
  if (type === "copie") habille(e, p, solo());
  if (m === "charge") e.setProperty(`${NS}:actif`, true);
  e.tryTeleport(ou, { facingLocation: p.location });
  return e;
}

export function dissipe(e, bruitage = undefined) {
  const f = fantomes.get(e.id);
  if (!f) return;
  fantomes.delete(e.id);
  if (!e.isValid) return;
  const p = joueurs().find((j) => j.id === f.p);
  if (p && p.dimension.id === e.dimension.id) {
    const l = { ...e.location };
    for (let i = 0; i < 8; i++) essaie("fumée", () => p.spawnParticle("minecraft:basic_smoke_particle", plus(l, { x: hasard(-0.4, 0.4), y: hasard(0, 2), z: hasard(-0.4, 0.4) })));
    if (bruitage) fx.son(p, bruitage, { ou: l });
  }
  e.remove();
}

export function dissipeTous(filtre = (_f) => true) {
  for (const f of [...fantomes.values()]) if (filtre(f)) essaie("dissipe", () => dissipe(f.e));
}
export const dePersonne = (id) => dissipeTous((f) => f.p === id);

/** Toutes les 2 ticks. */
export function tick() {
  for (const f of [...fantomes.values()]) {
    if (!f.e.isValid) {
      fantomes.delete(f.e.id);
      continue;
    }
    const p = joueurs().find((j) => j.id === f.p);
    const age = (system.currentTick - f.ne) / 20;
    if (!p || !vivant(p) || p.dimension.id !== f.e.dimension.id || age > (f.vie ?? (f.m === "charge" ? 9 : 26))) {
      dissipe(f.e);
      continue;
    }
    essaie(`fantôme ${f.m}`, () => MODES[f.m](f, p, dist(p.location, f.e.location)));
  }
}

const regarde = (f, p) => voit(p, plus(f.e.location, { x: 0, y: 1.2, z: 0 }), 0.82);

const MODES = {
  /** Immobile : c'est l'appelant qui décide de la suite. */
  fixe() {},
  /** Collé au dos. Se retourner suffit. */
  colle(f, p, d) {
    if (regarde(f, p)) {
      f.vu += 2;
      if (f.vu < 5) return;
      dissipe(f.e);
      f.saisit();
      return;
    }
    if (d < 2.2) return;
    const l = plus(p.location, fois(directionH(p), -1.7));
    const s = sol(p.dimension, l.x, l.z, l.y, 2);
    if (s) f.e.tryTeleport(s, { facingLocation: p.location });
  },
  /** Tombe du plafond, juste devant. */
  chute(f, p) {
    const y = Math.max(f.bas, f.e.location.y - 0.9);
    f.e.tryTeleport({ x: f.e.location.x, y, z: f.e.location.z }, { facingLocation: p.location });
    if (y > f.bas) return;
    f.vu += 2;
    if (f.vu < 7) return;
    dissipe(f.e);
    f.saisit();
  },
  /** Passe en courant sous le nez du joueur. */
  traverse(f, p) {
    const l = plus(f.e.location, f.pas);
    const s = sol(p.dimension, l.x, l.z, f.e.location.y, 1);
    if (!s) return dissipe(f.e);
    f.e.tryTeleport({ x: l.x, y: s.y, z: l.z }, { facingLocation: plus(l, f.pas) });
  },
  /** Il attend au loin. Le fixer trop longtemps, ou s'approcher, et il n'a jamais été là. */
  guet(f, p, d) {
    f.vu += regarde(f, p) ? 2 : 0;
    if (d < 6 || f.vu > 34) dissipe(f.e, chance(0.5) ? "coup_sourd" : undefined);
  },
  /** Collé dans le dos, il suit tant qu'on ne se retourne pas. */
  dos(f, p, d) {
    if (regarde(f, p)) {
      f.vu += 2;
      if (f.vu === 2) fx.son(p, "silence_coupe");
      if (f.vu > 8) dissipe(f.e);
      return;
    }
    if (d < 3.4) return;
    const l = plus(p.location, fois(directionH(p), -2.4));
    const s = sol(p.dimension, l.x, l.z, l.y, 2);
    if (s) f.e.tryTeleport(s, { facingLocation: p.location });
  },
  /** Il court droit sur toi. Rien ne te touche, mais le cœur ne le sait pas. */
  charge(f, p, d) {
    if (d < 2) {
      dissipe(f.e);
      fx.sursaut(p, f.type);
      f.coute(-4);
      return;
    }
    const v = norme(moins(p.location, f.e.location));
    const l = plus(f.e.location, fois({ x: v.x, y: 0, z: v.z }, Math.min(f.allure ?? 0.95, d - 1)));
    const s = sol(p.dimension, l.x, l.z, f.e.location.y, 2);
    if (!s) return dissipe(f.e, "respiration");
    f.e.tryTeleport({ x: l.x, y: s.y, z: l.z }, { facingLocation: p.location });
  },
};

const loin = (p, a, b) => {
  const t = hasard(0, Math.PI * 2);
  const d = hasard(a, b);
  return plus(p.location, { x: Math.cos(t) * d, y: 0, z: Math.sin(t) * d });
};
const nomAmi = (p) => choix(amis(p))?.name;

/** Une créature « de la phase » : on n'hallucine pas ce qu'on n'a jamais pu voir. */
export const figure = () => choix(["herobrine", "copie", ...(etat.phase >= 3 ? ["enfant", "smile_dog"] : []), ...(etat.phase >= 4 ? ["rake", "ecouteur"] : []), ...(etat.phase >= 5 ? ["homme_blanc"] : []), ...(etat.phase >= 6 ? ["null"] : [])]);

// [nom, palier minimum, poids, action] ; renvoyer false = pas possible ici
/** @type {any[][]} */
const VISIONS = [
  ["voix", 1, 3, (p) => { fx.son(p, "voix_tete", { ou: fx.derriere(p, 0.6) }); }],
  ["acouphene", 1, 2, (p) => { fx.son(p, "acouphene"); }],
  ["pas", 1, 3, (p) => { fx.pas(p, entier(5, 9), 8, 7); }],
  ["bruit_maison", 1, 3, (p) => { fx.son(p, choix(["random.door_open", "random.chestopen", "random.click"]), { ou: loin(p, 4, 9) }); }],
  ["pioche", 1, 2, (p) => {
    const l = plus(loin(p, 5, 9), { x: 0, y: -2, z: 0 });
    for (let i = 0; i < 9; i++) apres(1 + i * 6, "pioche", () => p.isValid && fx.son(p, i < 8 ? "step.stone" : "dig.stone", { ou: l, pitch: 0.7 }));
  }],
  ["meche", 1, 3, (p) => { fx.son(p, "random.fuse", { ou: fx.derriere(p, 2) }); }],

  ["guetteur", 2, 4, (p) => {
    const l = endroit(p, { min: 14, max: 26, cote: "devant", portee: 10 });
    return !!l && !!imagine(figure(), p, l, "guet");
  }],
  ["dans_le_dos", 2, 4, (p) => {
    const l = endroit(p, { min: 2.2, max: 3.4, cote: "derriere", portee: 2 });
    if (!l || !imagine(figure(), p, l, "dos")) return false;
    apres(24, "souffle", () => p.isValid && fx.son(p, "respiration", { ou: fx.derriere(p, 1.6) }));
  }],
  ["yeux", 2, 3, (p) => {
    const l = endroit(p, { min: 9, max: 18, portee: 8, sombre: true });
    return !!l && !!imagine("sourire", p, plus(l, { x: 0, y: 1, z: 0 }), "guet");
  }],
  ["faux_coup", 2, 3, (p) => {
    fx.son(p, "game.player.hurt");
    fx.secousse(p, 0.3, 0.3);
    if (fx.flashs(p)) fx.fondu(p, 0.05, { entree: 0, sortie: 0.4, couleur: { red: 0.45, green: 0, blue: 0 } });
  }],
  ["fausse_panne", 2, 4, (p) => lampe.panne(p, entier(50, 110))],
  ["faux_message", 2, 3, (p) => {
    const a = nomAmi(p);
    p.sendMessage(`<${a ?? p.name}> ${choix(a ? [T("derrière toi"), T("pourquoi tu me suis"), T("éteins ta lampe"), T("c'est pas moi à côté de toi"), T("viens, j'ai trouvé la sortie")] : [T("éteins la lampe"), T("ils voient la lumière"), T("arrête de lire ça"), T("je suis derrière la porte")])}`);
  }],

  ["charge", 3, 5, (p, coute) => {
    const l = endroit(p, { min: 13, max: 20, portee: 5 });
    if (!l || !imagine(figure(), p, l, "charge", { coute })) return false;
    fx.son(p, "cri_grave", { ou: l, volume: 0.8 });
  }],
  ["double", 3, 4, (p) => {
    const l = endroit(p, { min: 7, max: 13, cote: "devant", portee: 5 });
    return !!l && !!imagine("copie", p, l, "guet", { nom: p.name });
  }],
  ["foule", 3, 4, (p) => {
    let n = 0;
    for (let i = 0; i < 4; i++) {
      const l = endroit(p, { min: 8, max: 15, portee: 6 });
      if (l && imagine(figure(), p, l, "guet")) n++;
    }
    fx.son(p, "voix_tete");
    return n > 0;
  }],
  ["fausse_mort", 3, 2, (p) => {
    fx.son(p, "game.player.hurt");
    fx.fondu(p, 1.6, { entree: 0.05, sortie: 0.8 });
    fx.titre(p, T("§cVous êtes mort !"), { sous: T`§7${p.name} a été oublié`, tenir: 34 });
    apres(44, "fausse mort", () => p.isValid && fx.son(p, "battement"));
  }],
  ["coeur", 3, 3, (p) => { fx.son(p, "battement_long"); fx.brouillard(p, "noir", 9); }],
];
export const NOMS_VISIONS = VISIONS.map((v) => String(v[0]));

/** Fait halluciner un joueur. `coute` retire de la santé mentale quand la vision va au bout. */
export function hallucine(p, palier, coute, force = undefined) {
  if (p.dimension.id === DIM_ZERO) return undefined;
  // un vrai monstre est déjà sur lui : inutile d'en rajouter
  const occupe = [...actifs.values()].some((c) => c.cible === p.id && c.mode === "chasse");
  const l = VISIONS.filter((v) => (force ? v[0] === force : v[1] <= Math.max(1, palier) && !(occupe && /charge|foule|double|guetteur|dos/.test(v[0]))));
  for (let essai = 0; essai < 6 && l.length; essai++) {
    // les visions du palier actuel passent avant les plus légères
    const poids = l.map((v) => v[2] * (v[1] === palier ? 2 : 1));
    let t = Math.random() * poids.reduce((a, b) => a + b, 0);
    const i = Math.max(0, poids.findIndex((x) => (t -= x) < 0));
    const [v] = l.splice(i, 1);
    if (v[3](p, coute) !== false) return String(v[0]);
  }
  return undefined;
}
