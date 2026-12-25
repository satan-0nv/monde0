import { system } from "@minecraft/server";
import { estElu, etat } from "./etat.js";
import * as fx from "./effets.js";
import * as lampe from "./lampe.js";
import * as sante from "./sante.js";
import { dissipe, figure, imagine } from "./hallucinations.js";
import { dansPoursuite } from "./monstres.js";
import { amis, apres, bloc, chance, choix, DIM_ZERO, directionH, dist, endroit, entier, fois, hasard, joueurs, libre, lumiere, moins, norme, plus, sol, vivant, voit } from "./util.js";
import { T } from "./langue.js";

/** @type {Map<string, any>} joueur -> prochain sursaut */
const suivis = new Map();
/** Secondes entre deux alertes, par phase. Une alerte sur trois est fausse. */
const ECARTS = [[0, 0], [260, 520], [190, 400], [130, 300], [110, 260], [90, 230], [80, 210], [70, 200]];
const delai = () => 20 * Math.max(60, hasard(ECARTS[etat.phase][0], ECARTS[etat.phase][1]) / Math.max(1, etat.vitesse) ** 0.3);

const possible = (p) => etat.actif && fx.sursauts(p) && !estElu(p) && etat.phase >= 1 && vivant(p) && p.dimension.id !== DIM_ZERO;

function suivi(p) {
  let s = suivis.get(p.id);
  if (!s) suivis.set(p.id, (s = { suite: system.currentTick + delai() * 0.6, arme: false, fin: 0, recents: [] }));
  return s;
}

/** Le sursaut lui-même. À plusieurs, une seule personne le voit : les autres entendent crier. */
function saisit(p, visage) {
  if (!vivant(p)) return;
  // le noir dure plus ou moins longtemps : impossible de compter
  // et une fois sur trois, le jeu revient : on souffle, et c'est là qu'elle saute
  const delai = fx.sursaut(p, visage, { noir: entier(16, 38), repit: chance(0.33) ? entier(28, 74) : 0 });
  sante.change(p, -3);
  for (const a of amis(p)) {
    if (a.dimension.id === p.dimension.id && dist(a.location, p.location) < 60 && chance(0.6)) apres(delai + 1, "cri_loin", () => a.isValid && p.isValid && fx.son(a, "cri_loin", { ou: p.location }));
  }
}

/** Place libre droit devant, la plus proche possible de `d`, sans mur entre les deux. */
function devant(p, d) {
  for (const k of [d, d - 0.7, d - 1.4]) {
    if (k < 1.4) break;
    const l = plus(p.location, fois(directionH(p), k));
    const s = sol(p.dimension, l.x, l.z, l.y, 1);
    if (s && voit(p, plus(s, { x: 0, y: 1.2, z: 0 }), 0.3)) return s;
  }
  return undefined;
}

/** Montre une créature un instant, puis le sursaut. */
function surgit(p, type, ou, ticks) {
  const e = imagine(type, p, ou, "fixe", { vie: ticks / 20 + 1 });
  if (!e) return false;
  apres(ticks, "surgit", () => {
    if (e.isValid) dissipe(e);
    saisit(p, type);
  });
  return true;
}

function dansLeDos(p) {
  const l = plus(p.location, fois(directionH(p), -1.8));
  const s = sol(p.dimension, l.x, l.z, l.y, 1);
  const type = figure();
  return !!s && !!imagine(type, p, s, "colle", { vie: 22, saisit: () => saisit(p, type) });
}

// [nom, phase minimum, poids, action] ; renvoyer false = pas possible ici
/** @type {any[][]} */
const SEULS = [
  ["traverse", 1, 3, (p) => {
    const l = devant(p, 5);
    if (!l) return false;
    const v = directionH(p);
    const cote = fois({ x: -v.z, y: 0, z: v.x }, chance(0.5) ? 1 : -1);
    if (!imagine(figure(), p, plus(l, fois(cote, 6)), "traverse", { vie: 0.7, pas: fois(cote, -1.7) })) return false;
    fx.son(p, "passage", { ou: l });
    fx.secousse(p, 0.2, 0.4);
  }],
  ["oreille", 1, 2, (p) => {
    fx.son(p, choix(["cri_aigu", "cri_grave", "hurlement"]), { ou: fx.derriere(p, 0.7) });
    fx.secousse(p, 0.4, 0.5);
  }],
  ["fonce", 3, 3, (p) => {
    const l = endroit(p, { min: 12, max: 19, cote: "devant", portee: 4 });
    if (!l || !voit(p, plus(l, { x: 0, y: 1.2, z: 0 }))) return false;
    return !!imagine(figure(), p, l, "charge", { allure: 2.3, coute: (n) => sante.change(p, n) });
  }],
  ["dos", 2, 4, (p) => {
    if (!dansLeDos(p)) return false;
    apres(50, "appel", () => p.isValid && fx.son(p, "oreille", { ou: fx.derriere(p, 0.8) }));
  }],
  ["message", 3, 2, (p) => {
    if (!dansLeDos(p)) return false;
    const a = choix(amis(p));
    p.sendMessage(a ? T`<${a.name}> ${p.name} retourne toi` : T("§8<> retourne-toi."));
  }],
  ["lampe", 2, 5, (p) => {
    if (!lampe.panne(p, 34)) return false;
    apres(27, "lampe", () => {
      const l = vivant(p) && devant(p, 2.4);
      if (!l || !surgit(p, figure(), l, 15)) saisit(p, figure());
    });
  }],
  ["chute", 4, 3, (p) => {
    const l = devant(p, 2.6);
    if (!l) return false;
    let h = 2;
    while (h < 6 && libre(bloc(p.dimension, plus(l, { x: 0, y: h + 1, z: 0 })))) h++;
    const type = choix(["rampant", "enfant", "copie"]);
    fx.son(p, "os", { ou: plus(l, { x: 0, y: h, z: 0 }) });
    return !!imagine(type, p, plus(l, { x: 0, y: h - 1, z: 0 }), "chute", { vie: 4, bas: l.y, saisit: () => saisit(p, type) });
  }],
  ["approche", 4, 4, (p) => {
    const l = devant(p, 11) ?? devant(p, 8);
    const type = figure();
    const e = l && imagine(type, p, l, "fixe", { vie: 6 });
    if (!e) return false;
    // à chaque clignement, il est plus près
    [[34, 6], [60, 3]].forEach(([t, d]) => apres(t, "approche", () => {
      if (!e.isValid || !vivant(p)) return;
      if (fx.flashs(p)) fx.fondu(p, 0.22, { entree: 0.03, sortie: 0.08 });
      fx.son(p, "coup_sourd");
      const s = devant(p, d);
      if (s) e.tryTeleport(s, { facingLocation: p.location });
    }));
    apres(82, "approche", () => {
      if (!e.isValid) return;
      dissipe(e);
      saisit(p, type);
    });
  }],
];

/** Tout y est, sauf le sursaut. */
const FAUSSES = [
  (p) => { fx.son(p, "montee"); apres(130, "fausse alerte", () => p.isValid && fx.son(p, "silence_coupe")); },
  (p) => { fx.pas(p, 11, 14, 4); },
  (p) => { fx.son(p, "battement"); apres(40, "fausse alerte", () => p.isValid && fx.son(p, "battement", { pitch: 1.25 })); apres(72, "fausse alerte", () => p.isValid && fx.son(p, "battement", { pitch: 1.5 })); },
  (p) => { fx.son(p, "grincement", { ou: fx.derriere(p, 3) }); apres(34, "fausse alerte", () => p.isValid && fx.son(p, "respiration", { ou: fx.derriere(p, 1.4) })); },
  (p) => { if (!lampe.panne(p, 60)) fx.son(p, "toc_mur", { ou: fx.derriere(p, 4) }); },
];

function range(p, s, nom) {
  s.recents = [nom, ...s.recents].slice(0, 3);
  s.arme = false;
  s.suite = system.currentTick + delai();
  // parfois, le deuxième arrive juste quand on souffle
  if (chance(0.14)) {
    s.arme = true;
    s.suite = system.currentTick + 60;
    s.fin = system.currentTick + 20 * hasard(4, 8);
  }
}

function joue(p, s) {
  const ouverts = SEULS.filter((x) => x[1] <= etat.phase);
  // au début il y en a peu : on n'écarte que la moitié au plus, sinon plus rien ne viendrait
  const evite = s.recents.filter((n) => ouverts.some((x) => x[0] === n)).slice(0, Math.floor(ouverts.length / 2));
  const l = ouverts.filter((x) => !evite.includes(x[0]));
  while (l.length) {
    let t = Math.random() * l.reduce((n, x) => n + x[2], 0);
    const [x] = l.splice(Math.max(0, l.findIndex((y) => (t -= y[2]) < 0)), 1);
    if (x[3](p) !== false) return range(p, s, x[0]);
  }
  s.fin = system.currentTick + 160;
}

/** Toutes les 10 ticks. */
export function tick() {
  for (const p of joueurs()) {
    if (!possible(p)) continue;
    const s = suivi(p);
    if (system.currentTick < s.suite) continue;
    if (dansPoursuite(p)) {
      s.suite = system.currentTick + 300;
      continue;
    }
    if (s.arme) {
      if (system.currentTick >= s.fin) joue(p, s);
    } else if (chance(0.36)) {
      choix(FAUSSES)(p);
      s.arme = chance(0.5);
      s.suite = system.currentTick + (s.arme ? 150 : delai() * 0.6);
      s.fin = s.suite + 20 * hasard(1, 6);
    } else {
      // armé : le premier coffre, la première porte ou le premier bloc peut le déclencher
      s.arme = true;
      s.fin = system.currentTick + 20 * hasard(5, 75);
    }
  }
}

const pret = (p, nom) => {
  if (!possible(p) || etat.phase < 2 || dansPoursuite(p)) return false;
  const s = suivi(p);
  return s.arme && system.currentTick >= s.suite && !s.recents.includes(nom);
};

/** Coffre : renvoie true si l'ouverture doit être retenue, juste cette fois. Appelé en lecture seule. */
export function coffre(p, b) {
  if (!/chest$|barrel$/.test(b.typeId) || !pret(p, "coffre") || chance(0.25)) return false;
  system.run(() => {
    if (p.isValid) declenche(p, "coffre", b.location);
  });
  return true;
}

export function porte(p, b) {
  if (/_door$/.test(b.typeId) && !/trapdoor/.test(b.typeId) && pret(p, "porte") && chance(0.6)) declenche(p, "porte", b.location);
}

export function minage(p, ou) {
  if (pret(p, "minage") && (lumiere(p) <= 7 || p.location.y < 58) && chance(0.16)) declenche(p, "minage", ou);
}

const SUR_PLACE = {
  coffre(p, ou) {
    fx.son(p, "grincement", { ou });
    apres(7, "coffre", () => saisit(p, figure()));
  },
  porte(p, ou) {
    const c = plus(ou, { x: 0.5, y: 0, z: 0.5 });
    const v = moins(c, p.location);
    const l = plus(c, fois(norme({ x: v.x || 0.001, y: 0, z: v.z }), 1.3));
    const s = sol(p.dimension, l.x, l.z, p.location.y, 1);
    if (!s || !surgit(p, figure(), s, 9)) saisit(p, figure());
  },
  minage(p, ou) {
    if (!surgit(p, "sourire", plus(ou, { x: 0.5, y: 0, z: 0.5 }), 13)) saisit(p, "sourire");
  },
};

function declenche(p, nom, ou) {
  range(p, suivi(p), nom);
  SUR_PLACE[nom](p, ou);
}

export const NOMS_SURSAUTS = [...SEULS.map((x) => String(x[0])), ...Object.keys(SUR_PLACE), "fausse_alerte"];
/** Pour la commande de test. */
export function force(p, nom) {
  if (nom === "fausse_alerte") return choix(FAUSSES)(p) !== false;
  if (nom in SUR_PLACE) {
    SUR_PLACE[nom](p, plus(p.location, fois(directionH(p), 2)));
    return true;
  }
  return SEULS.find((x) => x[0] === nom)?.[3](p) !== false;
}

export const oublie = (id) => suivis.delete(id);
