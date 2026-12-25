import { BlockPermutation, BlockVolume, ItemStack, system, world } from "@minecraft/server";
import { ModalFormData } from "@minecraft/server-ui";
import { change, etat } from "./etat.js";
import * as fx from "./effets.js";
import { invoque, nombre } from "./monstres.js";
import {
  amis, apres, bloc, chance, choix, DIM_BUREAU, DIM_COULOIRS, DIM_MAISON, dist, endroit, entier, essaie, hasard, joueurs, NS, plus, range, sol, special, vivant,
} from "./util.js";
import { T } from "./langue.js";

const AMBIANCES = { [DIM_COULOIRS]: "couloirs", [DIM_BUREAU]: "bureau", [DIM_MAISON]: "maison" };
export const ambiance = (p) => AMBIANCES[p.dimension.id] && fx.brouillard(p, AMBIANCES[p.dimension.id], 0);

// ------------------------------------------------------------ aller et retour
export function memoriseRetour(p) {
  if (special(p)) return;
  p.setDynamicProperty("m0:retour", { x: p.location.x, y: p.location.y, z: p.location.z });
  p.setDynamicProperty("m0:retourDim", p.dimension.id);
}

export function sort(p) {
  const l = p.getDynamicProperty("m0:retour");
  const d = String(p.getDynamicProperty("m0:retourDim") ?? "minecraft:overworld");
  const base = world.getDefaultSpawnLocation();
  const cible = l && typeof l === "object" ? l : { x: base.x, y: Math.min(base.y, 200), z: base.z };
  fx.sansBrouillard(p);
  p.addEffect("minecraft:slow_falling", 200, { showParticles: false });
  p.addEffect("minecraft:resistance", 200, { amplifier: 4, showParticles: false });
  p.teleport(cible, { dimension: world.getDimension(d) });
}

/** Mourir ailleurs ferait perdre l'équipement : on est recraché dans son monde, presque mort. */
export function recrache(p) {
  if (!p.isValid || !special(p)) return;
  fx.sursaut(p, "null");
  fx.fondu(p, 1.5, { entree: 0, sortie: 2 });
  sort(p);
  p.addEffect("minecraft:weakness", 1200, { showParticles: false });
  p.addEffect("minecraft:slowness", 300, { amplifier: 1, showParticles: false });
  apres(50, "recraché", () => p.isValid && p.sendMessage(T("§8§oTu n'es pas mort. Quelque chose n'a pas voulu de toi.")));
}

let numero = 0;
/** Charge une zone, la construit, puis téléporte : jamais de chute dans le vide. */
export async function voyage(p, dimension, centre, construit, message) {
  const id = `${NS}_v${numero++}`;
  const zones = world.tickingAreaManager;
  try {
    await zones.createTickingArea(id, { dimension, from: plus(centre, { x: -26, y: 0, z: -26 }), to: plus(centre, { x: 26, y: 0, z: 26 }) });
    const arrivee = (await construit()) ?? centre;
    if (!vivant(p)) return;
    memoriseRetour(p);
    fx.fondu(p, 0.8, { entree: 0, sortie: 1.2 });
    p.teleport(arrivee, { dimension });
    apres(20, "arrivée", () => {
      if (!p.isValid) return;
      ambiance(p);
      p.sendMessage(message);
    });
  } catch (e) {
    console.warn(`[MONDE 0] voyage impossible : ${e}`);
  } finally {
    apres(60, "zone", () => zones.hasTickingArea(id) && zones.removeTickingArea(id));
  }
}

const plein = (d, a, b, type) => d.fillBlocks(new BlockVolume(a, b), type);

// ------------------------------------------------------------ les couloirs (Backrooms) : labyrinthe infini
const C = 10;
const Y = 60;
const visites = new Map();
const faites = new Set();
/** @type {Map<string, {x:number,y:number,z:number}>} */
const sorties = new Map();
let sortieForcee = false;

/** Hasard stable : la même cellule a toujours le même plan. */
function h(x, z, k) {
  let n = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(k, 1274126177)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function cellule(d, cx, cz, loin) {
  const cle = `${cx},${cz}`;
  if (faites.has(cle)) return false;
  const x = cx * C;
  const z = cz * C;
  if (![[0, 0], [C - 1, 0], [0, C - 1], [C - 1, C - 1]].every(([a, b]) => d.isChunkLoaded({ x: x + a, y: Y, z: z + b }))) return false;
  faites.add(cle);
  const objet = { x: x + 8, y: Y + 1, z: z + 2 };
  if (d.getBlock({ x, y: Y, z })?.typeId === `${NS}:moquette`) {
    if (d.getBlock(objet)?.typeId === `${NS}:sortie`) sorties.set(cle, objet);
    return false;
  }
  const mur = `${NS}:papier_jaune`;
  plein(d, { x, y: Y, z }, { x: x + C - 1, y: Y, z: z + C - 1 }, `${NS}:moquette`);
  plein(d, { x, y: Y + 5, z }, { x: x + C - 1, y: Y + 5, z: z + C - 1 }, `${NS}:dalle_plafond`);

  // chaque cellule garde au moins un passage au nord ou à l'ouest : le labyrinthe est toujours connecté
  const passageOuest = h(cx, cz, 3) < 0.5;
  for (const ouest of [true, false]) {
    if (h(cx, cz, ouest ? 1 : 2) < 0.42) continue;
    plein(d, { x, y: Y + 1, z }, ouest ? { x, y: Y + 4, z: z + C - 1 } : { x: x + C - 1, y: Y + 4, z }, mur);
    if (ouest === passageOuest || h(cx, cz, ouest ? 7 : 8) < 0.35) {
      plein(d, ouest ? { x, y: Y + 1, z: z + 4 } : { x: x + 4, y: Y + 1, z }, ouest ? { x, y: Y + 3, z: z + 6 } : { x: x + 6, y: Y + 3, z }, "minecraft:air");
    }
  }
  const forme = h(cx, cz, 4);
  if (forme < 0.22) plein(d, { x: x + 3, y: Y + 1, z: z + 6 }, { x: x + 4, y: Y + 4, z: z + 7 }, mur);
  else if (forme < 0.42) plein(d, { x: x + 3, y: Y + 1, z: z + 3 }, { x: x + 3, y: Y + 4, z: z + 7 }, mur);
  if (h(cx, cz, 5) > 0.17) for (const [a, b] of [[3, 3], [7, 7]]) d.setBlockType({ x: x + a, y: Y + 5, z: z + b }, `${NS}:neon`);

  const tirage = h(cx, cz, 6);
  let type = loin && (tirage < 0.035 || sortieForcee) ? "sortie" : loin && tirage < 0.08 ? "porte_bureau" : tirage > 0.93 ? "coffre" : tirage > 0.8 ? "armoire" : "";
  if (type === "porte_bureau" && etat.phase < 4) type = "";
  if (type === "coffre") {
    d.setBlockType(objet, "minecraft:chest");
    apres(2, "coffre", () => butin(d, objet, [[`${NS}:fragment`, 1], ["minecraft:bread", entier(1, 3)], ["minecraft:torch", entier(2, 6)], ["minecraft:golden_apple", 1]]));
  } else if (type === "armoire") d.setBlockType(objet, `${NS}:armoire`);
  else if (type) {
    plein(d, { x: x + 7, y: Y + 1, z: z + 2 }, { x: x + 9, y: Y + 4, z: z + 2 }, mur);
    plein(d, objet, plus(objet, { x: 0, y: 1, z: 0 }), `${NS}:${type}`);
    if (type === "sortie") {
      sorties.set(cle, objet);
      sortieForcee = false;
    }
  }
  return true;
}

function butin(d, l, objets) {
  const c = bloc(d, l)?.getComponent("minecraft:inventory")?.container;
  if (c) range(c, objets.map(([t, n]) => new ItemStack(String(t), Number(n))));
}

const dimC = () => world.getDimension(DIM_COULOIRS);
const enChemin = new Set();

/** Traverse le sol. À plusieurs, un ami collé à toi tombe aussi ; les autres te voient « quitter la partie ». */
export function tombe(p) {
  if (special(p) || enChemin.has(p.id)) return false;
  const proches = amis(p).filter((a) => a.dimension.id === p.dimension.id && dist(a.location, p.location) < 4 && !special(a));
  const groupe = [p, ...proches];
  for (const a of amis(p)) if (!groupe.includes(a)) a.sendMessage(T`§e${p.name} a quitté la partie`);
  const o = { x: entier(-2500, 2500), z: entier(-2500, 2500) };
  const centre = { x: o.x * C + 5.5, y: Y + 1.05, z: o.z * C + 1.5 };
  for (const j of groupe) {
    enChemin.add(j.id);
    fx.son(j, "glitch");
    fx.son(j, "silence_coupe");
    if (fx.flashs(j)) fx.image(j, "statique", 5);
    visites.set(j.id, { x: o.x, z: o.z, t: system.currentTick, suite: system.currentTick + 500, neon: 0 });
    voyage(j, dimC(), centre, () => { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) cellule(dimC(), o.x + a, o.z + b, false); },
      T("§eLa moquette est humide. §7Trouve une porte §aSORTIE§7.\n§8§oÇa bourdonne. Quand ça s'arrête, ne bouge plus.")).finally(() => enChemin.delete(j.id));
  }
  return true;
}

function coupeNeons(p) {
  const d = p.dimension;
  const o = { x: Math.floor(p.location.x), z: Math.floor(p.location.z) };
  const eteints = [];
  for (let x = -14; x <= 14; x++) for (let z = -14; z <= 14; z++) {
    const b = bloc(d, { x: o.x + x, y: Y + 5, z: o.z + z });
    if (b?.typeId !== `${NS}:neon`) continue;
    b.setType(`${NS}:dalle_plafond`);
    eteints.push(b.location);
  }
  fx.son(p, "neon_mort");
  apres(entier(200, 380), "néons", () => eteints.forEach((l) => bloc(d, l)?.setType(`${NS}:neon`)));
}

const monstre = (p, types) => {
  const l = endroit(p, { min: 7, max: 20, portee: 2, cache: true });
  if (!l || nombre() >= 3) return;
  const type = choix(types);
  invoque(type, p, l, { m: type === "rampant" ? "chasse" : "fige" });
};

function tickCouloirs(p) {
  const v = visites.get(p.id) ?? { x: Math.floor(p.location.x / C), z: Math.floor(p.location.z / C), t: system.currentTick, suite: system.currentTick + 300, neon: 0 };
  visites.set(p.id, v);
  const cx = Math.floor(p.location.x / C);
  const cz = Math.floor(p.location.z / C);
  let budget = 5;
  for (let r = 0; r <= 3 && budget > 0; r++) for (let a = -r; a <= r && budget > 0; a++) for (let b = -r; b <= r && budget > 0; b++) {
    if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
    if (cellule(p.dimension, cx + a, cz + b, Math.abs(cx + a - v.x) + Math.abs(cz + b - v.z) >= 5)) budget--;
  }
  if (p.location.y < Y - 4 || p.location.y > Y + 7) p.teleport({ x: cx * C + 5.5, y: Y + 1.05, z: cz * C + 1.5 });
  const duree = system.currentTick - v.t;
  if (duree > 6000 && !v.force) v.force = sortieForcee = true;

  if (system.currentTick >= v.neon) {
    v.neon = system.currentTick + 380;
    fx.son(p, "neon", { volume: 0.6 });
  }
  if (duree % 100 < 10) {
    const proche = [...sorties.values()].find((l) => dist(l, p.location) < 34);
    if (proche) fx.son(p, "note.bell", { ou: proche, volume: 0.6, pitch: 0.5 });
  }
  if (system.currentTick < v.suite) return;
  v.suite = system.currentTick + 20 * hasard(28, 60);
  const seul = !amis(p).some((a) => a.dimension.id === p.dimension.id && dist(a.location, p.location) < 30);
  choix([
    () => { coupeNeons(p); if (chance(0.7)) apres(50, "sourire", () => vivant(p) && monstre(p, ["sourire"])); },
    () => monstre(p, etat.phase >= 5 ? ["smile_dog", "rake", "copie", "rampant", "enfant"] : ["smile_dog", "copie", "enfant"]),
    () => fx.pas(p, 8, 18, 7),
    () => { fx.son(p, "cri_loin", { ou: plus(p.location, { x: hasard(-30, 30), y: 0, z: hasard(-30, 30) }) }); },
    () => { fx.son(p, "telephone", { ou: plus(p.location, { x: hasard(-16, 16), y: 0, z: hasard(-16, 16) }) }); },
    () => p.sendMessage(seul ? T("§8<> tu as fait le tour") : T("§8<> comptez-vous.")),
    () => { fx.son(p, "oreille", { ou: fx.derriere(p, 1) }); },
  ])();
}

// ------------------------------------------------------------ le bureau d'Elias
const dimB = () => world.getDimension(DIM_BUREAU);
const TESTEURS = ["MARA — 2", "JONAS — 3", "INÈS — 4", "PAUL — 5", "LÉNA — 6"];
const PORTE = [{ x: 9, y: Y + 1, z: 0 }, { x: 9, y: Y + 2, z: 0 }];

function construitBureau() {
  const d = dimB();
  if (d.getBlock({ x: -20, y: Y + 4, z: -10 })?.typeId === `${NS}:mur_bureau`) return;
  if (!etat.code) change({ code: String(entier(1000, 9999)) });
  const mur = `${NS}:mur_bureau`;
  plein(d, { x: -20, y: Y, z: -10 }, { x: 20, y: Y, z: 10 }, mur);
  plein(d, { x: -20, y: Y + 5, z: -10 }, { x: 20, y: Y + 5, z: 10 }, `${NS}:dalle_plafond`);
  for (const x of [-20, 9, 20]) plein(d, { x, y: Y + 1, z: -10 }, { x, y: Y + 4, z: 10 }, mur);
  for (const z of [-10, 10]) plein(d, { x: -20, y: Y + 1, z }, { x: 20, y: Y + 4, z }, mur);
  for (let x = -17; x <= 18; x += 5) for (const z of [-6, 0, 6]) d.setBlockType({ x, y: Y + 5, z }, `${NS}:neon`);
  plein(d, { x: -20, y: Y + 1, z: 0 }, { x: -20, y: Y + 2, z: 0 }, `${NS}:sortie`);
  for (const l of PORTE) d.setBlockType(l, `${NS}:porte_bureau`);
  d.setBlockType({ x: 9, y: Y + 2, z: 2 }, `${NS}:terminal`);

  const notes = [...etat.code].map((c, i) => `NOTE ${i + 1}/4\n${"_ ".repeat(i)}${c}${" _".repeat(3 - i)}`);
  const textes = [notes[2], TESTEURS[0], notes[0], TESTEURS[1], T("ELIAS — 7\nSIÈGE ENCORE\nCHAUD"), notes[3], TESTEURS[2], notes[1], TESTEURS[3]];
  let n = 0;
  for (const x of [-15, -8, -1]) for (const z of [-6, 0, 6]) {
    plein(d, { x, y: Y + 1, z }, { x: x + 1, y: Y + 1, z }, "minecraft:dark_oak_planks");
    d.setBlockType({ x, y: Y + 2, z }, `${NS}:ecran`);
    const l = { x: x + 1, y: Y + 2, z };
    const texte = textes[n++];
    d.setBlockPermutation(l, BlockPermutation.resolve("minecraft:standing_sign", { ground_sign_direction: 0 }));
    apres(3, "note", () => /** @type {any} */ (bloc(d, l)?.getComponent("minecraft:sign"))?.setText(texte));
  }
  for (const x of [12, 15]) for (const z of [-7, -4, 4, 7]) plein(d, { x, y: Y + 1, z }, { x, y: Y + 3, z: z + 1 }, `${NS}:serveur`);
  for (const [z, face] of [[-9, "south"], [9, "north"]]) for (const x of [-12, 4]) d.setBlockPermutation({ x, y: Y + 1, z: Number(z) }, BlockPermutation.resolve(`${NS}:armoire`, { "minecraft:cardinal_direction": String(face) }));
  d.setBlockType({ x: 18, y: Y + 1, z: 0 }, "minecraft:chest");
}

export function entreBureau(p) {
  if (enChemin.has(p.id)) return;
  enChemin.add(p.id);
  fx.son(p, "grincement");
  voyage(p, dimB(), { x: -17.5, y: Y + 1.05, z: 0.5 }, construitBureau,
    etat.bureau ? T("§8Le bureau. Les chaises ont été remises en place.") : T("§7Neuf bureaux. Neuf écrans allumés. §8Le café est encore chaud.\n§8§oLes notes parlent d'un code.")).finally(() => enChemin.delete(p.id));
}

function terminal(p) {
  if (etat.bureau) return p.sendMessage(T("§a> déjà ouvert. il n'y a plus rien à protéger."));
  new ModalFormData().title(T("TERMINAL — salle des serveurs")).textField(T("Code à 4 chiffres"), "____").submitButton(T("ENTRER")).show(p).then((r) => {
    if (r.canceled) return;
    if (String(r.formValues?.[0] ?? "").trim() !== etat.code) {
      fx.son(p, "erreur");
      p.sendMessage(T("§c> CODE REFUSÉ. ELLE A ENTENDU."));
      return;
    }
    ouvreServeurs();
  }, () => {});
}

function ouvreServeurs() {
  if (etat.bureau) return;
  change({ bureau: true });
  const d = dimB();
  for (const l of PORTE) d.setBlockType(l, "minecraft:air");
  const ici = joueurs().filter((p) => p.dimension.id === DIM_BUREAU);
  butin(d, { x: 18, y: Y + 1, z: 0 }, [[`${NS}:fragment`, 3], ["minecraft:diamond", 5], ...ici.map(() => [`${NS}:badge_303`, 1])]);
  for (let x = -17; x <= 18; x += 5) for (const z of [-6, 0, 6]) d.setBlockType({ x, y: Y + 5, z }, x === 18 ? `${NS}:neon` : `${NS}:dalle_plafond`);
  for (const p of ici) {
    fx.son(p, "alarme");
    fx.son(p, "neon_mort");
    p.sendMessage(T("§c> OUVERTURE.\n§8§oDerrière toi, quelqu'un se lève."));
  }
  apres(100, "Mara", () => {
    const p = ici.find((j) => vivant(j) && j.dimension.id === DIM_BUREAU);
    if (!p) return;
    const c = invoque("dormeur", p, { x: -12.5, y: Y + 1, z: 3.5 }, { m: "chasse" });
    c.coups = 1;
  });
}

// ------------------------------------------------------------ blocs que l'on touche
const dernier = new Map();
export function touche(p, b) {
  if (system.currentTick - (dernier.get(p.id) ?? -99) < 15) return;
  dernier.set(p.id, system.currentTick);
  switch (b.typeId) {
    case `${NS}:sortie`:
      fx.son(p, "grincement");
      fx.fondu(p, 0.5, { entree: 0.1, sortie: 1.2 });
      if (special(p)) sort(p);
      break;
    case `${NS}:porte_bureau`:
      if (p.dimension.id === DIM_COULOIRS) entreBureau(p);
      else p.sendMessage(T("§7Verrouillé. Il y a un terminal à côté."));
      break;
    case `${NS}:terminal`:
      terminal(p);
      break;
    case `${NS}:bloc_vide`:
      if (!special(p) && etat.actif) tombe(p);
      break;
  }
}

/** Toutes les 10 ticks. */
export function tick() {
  for (const p of joueurs()) {
    if (p.dimension.id === DIM_COULOIRS) {
      if (vivant(p) && !enChemin.has(p.id)) essaie("couloirs", () => tickCouloirs(p));
      continue;
    }
    visites.delete(p.id);
    if (p.dimension.id !== DIM_BUREAU) continue;
    if (p.location.y < Y - 4) p.teleport({ x: -17.5, y: Y + 1.05, z: 0.5 });
    if (chance(0.012)) fx.son(p, choix(["telephone", "pas", "oreille", "griffes"]), { ou: sol(p.dimension, hasard(-18, 6), hasard(-8, 8), Y + 1, 2) ?? p.location });
  }
}
