import { BlockPermutation, BlockVolume, ItemStack, system, WeatherType, world } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { change, estElu, etat } from "./etat.js";
import * as fx from "./effets.js";
import { PAGES } from "./lore.js";
import { memoriseRetour, sort } from "./lieux.js";
import { actifs, effaceTous, fait, invoque, repousse } from "./monstres.js";
import { amis, apres, choix, DIM_ZERO, dist, endroit, entier, essaie, fois, hasard, joueurs, NS, plus, directionH, sol, vivant } from "./util.js";
import { T } from "./langue.js";

const Y = 64;
const R = 30;
const ZONE = `${NS}_arene`;
const NOYAUX = [{ x: 20, z: 0 }, { x: -20, z: 0 }, { x: 0, z: 20 }, { x: 0, z: -20 }];

/** @type {null | { restants: number, null?: any, debut: number, musique: number, etape: string, vague: number, renait: number }} */
let combat = null;
let construction = false;

export const enCours = () => !!combat;
const dim = () => world.getDimension(DIM_ZERO);
const presents = () => joueurs().filter((p) => p.dimension.id === DIM_ZERO);

function construit() {
  const d = dim();
  const plein = (a, b, type) => d.fillBlocks(new BlockVolume(a, b), type, { ignoreChunkBoundErrors: true });
  for (let y = Y + 9; y >= Y; y--) plein({ x: -R, y, z: -R }, { x: R, y, z: R }, "minecraft:air");
  plein({ x: -R, y: Y - 4, z: -R }, { x: R, y: Y - 3, z: R }, "minecraft:bedrock");
  plein({ x: -R, y: Y - 2, z: -R }, { x: R, y: Y - 2, z: R }, "minecraft:dirt");
  plein({ x: -R, y: Y - 1, z: -R }, { x: R, y: Y - 1, z: R }, "minecraft:grass_block");
  for (const s of [-R, R]) {
    plein({ x: s, y: Y, z: -R }, { x: s, y: Y + 9, z: R }, "minecraft:barrier");
    plein({ x: -R, y: Y, z: s }, { x: R, y: Y + 9, z: s }, "minecraft:barrier");
  }
  // les restes du premier monde : ruines, arbres morts, trous de données
  for (let i = 0; i < 26; i++) {
    const x = entier(-R + 3, R - 3);
    const z = entier(-R + 3, R - 3);
    if (Math.hypot(x, z) < 6 || NOYAUX.some((n) => Math.hypot(n.x - x, n.z - z) < 4)) continue;
    const h = entier(1, 4);
    plein({ x, y: Y, z }, { x, y: Y + h, z }, choix(["minecraft:cobblestone", "minecraft:mossy_cobblestone", "minecraft:oak_log", `${NS}:bloc_vide`, `${NS}:bloc_corrompu`]));
  }
  for (let i = 0; i < 70; i++) {
    const l = { x: entier(-R + 1, R - 1), y: Y - 1, z: entier(-R + 1, R - 1) };
    d.setBlockType(l, choix([`${NS}:bloc_statique`, `${NS}:bloc_corrompu`, `${NS}:bloc_vide`, "minecraft:cobblestone"]));
  }
  NOYAUX.forEach((n, i) => {
    plein({ x: n.x - 1, y: Y - 1, z: n.z - 1 }, { x: n.x + 1, y: Y - 1, z: n.z + 1 }, "minecraft:obsidian");
    if (!etat.noyaux.includes(i)) d.setBlockPermutation({ x: n.x, y: Y, z: n.z }, BlockPermutation.resolve(`${NS}:noyau`));
  })
}

/** Ouvre le Monde 0 : charge la zone, construit l'arène, puis seulement téléporte. */
export async function ouvre(p) {
  if (construction) return;
  if (combat) return entre(p);
  construction = true;
  try {
    effaceTous();
    fx.son(p, "montee");
    fx.titre(p, T("§4MONDE 0"), { sous: T("§8dernière ouverture : 18/12/2009"), entree: 20, tenir: 60, sortie: 20 });
    const zones = world.tickingAreaManager;
    if (!zones.hasTickingArea(ZONE)) await zones.createTickingArea(ZONE, { dimension: dim(), from: { x: -R, y: Y, z: -R }, to: { x: R, y: Y, z: R } });
    construit();
    // les noyaux brisés lors d'une tentative précédente le restent
    const restants = NOYAUX.length - etat.noyaux.length;
    combat = { restants, debut: system.currentTick, musique: 0, etape: restants ? "noyaux" : "null", vague: system.currentTick + 500, renait: system.currentTick + 170 };
    await system.waitTicks(60);
    entre(p);
  } catch (e) {
    console.warn(`[MONDE 0] ouverture impossible : ${e}`);
    if (p.isValid) p.sendMessage(T("§cLe disque saute. Réessaie dans un instant."));
    combat = null;
    essaie("zone", () => world.tickingAreaManager.removeTickingArea(ZONE));
  } finally {
    construction = false;
  }
}

function entre(p) {
  if (!vivant(p)) return;
  memoriseRetour(p);
  fx.fondu(p, 1, { entree: 0.1, sortie: 1.5 });
  apres(4, "entrée", () => {
    p.teleport({ x: hasard(-3, 3), y: Y + 0.1, z: hasard(-3, 3) }, { dimension: dim() });
    apres(20, "ambiance", () => {
      if (!p.isValid) return;
      fx.brouillard(p, "monde_zero", 0);
      const n = combat?.restants ?? 4;
      p.sendMessage(n === 4 ? T("§7Le sol sonne creux. Quatre §cnoyaux§7 battent dans le noir.\n§8§oBrise-les. Il redeviendra réel.")
        : n ? T`§7Ce que tu as brisé l'est resté. Noyaux restants : §c${n}§7.` : T("§4null §8» §7tu es revenu. §8Il est toujours réel."));
    });
  });
}

export function noyauBrise(p, ou) {
  if (!combat || combat.etape !== "noyaux") return;
  const quel = NOYAUX.findIndex((n) => n.x === ou.x && n.z === ou.z && ou.y === Y);
  if (quel < 0 || etat.noyaux.includes(quel)) return;
  change({ noyaux: [...etat.noyaux, quel] });
  combat.restants--;
  const n = combat.restants;
  for (const j of presents()) {
    fx.son(j, "impact");
    fx.secousse(j, 0.5, 1.2);
    fx.titre(j, n ? `§c${4 - n}/4` : "§4null", { sous: [T("§8il a une position"), T("§8il a une peau"), T("§8il a un nom, presque"), T("§8il est réel")][3 - n], tenir: 40 });
  }
  vague(p, 4 - n);
  if (n === 0) {
    combat.etape = "null";
    effaceTous((c) => c.boss);
    combat.renait = system.currentTick + 60;
  }
}

function faitNull() {
  const p = choix(presents());
  if (!p || !combat) return;
  const l = sol(dim(), hasard(-12, 12), hasard(-12, 12), Y, 6) ?? { x: 0.5, y: Y, z: 0.5 };
  combat.null = invoque("null", p, l, { m: "chasse", boss: true });
  const e = combat.null.e;
  apres(2, "null actif", () => e.isValid && e.setProperty(`${NS}:actif`, true));
  presents().forEach((j) => fx.son(j, "cri_grave", { ou: l }));
}

function vague(p, n) {
  const types = [["rampant"], ["copie", "smile_dog"], ["erreur_404", "rake"], ["rampant", "rake"]][Math.min(3, n - 1)];
  // un monstre de plus par joueur supplémentaire
  for (let i = 1; i < presents().length; i++) types.push(choix(["rampant", "copie", "smile_dog", "rake"]));
  for (const t of types) {
    const l = endroit(p, { min: 9, max: 18, portee: 5 });
    if (l) invoque(t, p, l, { m: "chasse" });
  }
}

/** Toutes les 10 ticks. */
export function tick() {
  const ici = presents();
  if (!combat) {
    // monde relancé en plein combat : on rouvre proprement
    if (ici.length && !construction) ouvre(ici[0]);
    return;
  }
  if (!ici.length) {
    if (!construction && system.currentTick - combat.debut > 400) ferme();
    return;
  }
  for (const p of ici) if (p.location.y < Y - 12) p.teleport({ x: 0.5, y: Y + 0.1, z: 0.5 }, { dimension: dim() });
  if (combat.etape === "choix") return;

  if (system.currentTick >= combat.musique) {
    combat.musique = system.currentTick + 48 * 20;
    ici.forEach((p) => fx.son(p, "finale"));
  }
  const cible = ici.filter(vivant).sort((a, b) => dist(a.location, { x: 0, y: Y, z: 0 }) - dist(b.location, { x: 0, y: Y, z: 0 }))[0];
  if (!cible) return;
  const b = combat.null;
  if (!b?.e.isValid) {
    if (combat.etape === "noyaux" || system.currentTick >= combat.renait) faitNull();
    return;
  }
  // Null se dissout et reparaît dans le dos des joueurs
  b.saut = (b.saut ?? 0) + 10;
  if (b.saut > (combat.etape === "null" ? 130 : 190)) {
    b.saut = 0;
    const l = endroit(cible, { min: 4, max: 9, cote: "derriere", portee: 5 });
    if (l) {
      fx.fumee(b.e.dimension, b.e.location);
      b.e.tryTeleport(l, { facingLocation: cible.location });
      fx.son(cible, "respiration", { ou: l });
    }
  }
  if (combat.etape === "null" && system.currentTick > combat.vague && actifs.size < 3 + presents().length) {
    combat.vague = system.currentTick + 460;
    vague(cible, entier(1, 3));
  }
}

/** Null encaisse davantage quand vous êtes plusieurs, pour que le combat garde la même durée. */
export const reduction = (e) => (combat?.null?.e.id === e.id ? 1 / (1 + 0.7 * (presents().length - 1)) : 1);

export function nullMort(e) {
  if (!combat || !combat.null || combat.null.e.id !== e.id) return;
  if (combat.etape === "noyaux") {
    presents().forEach((p) => p.sendMessage(T`§4null §8» §7on ne supprime pas ce qui n'existe pas.\n§8Noyaux à briser : §c${combat?.restants}§8.`));
    combat.null = undefined;
    return;
  }
  if (combat.etape !== "null") return;
  combat.etape = "choix";
  effaceTous();
  const ici = presents();
  for (const p of ici) {
    fx.son(p, "silence_coupe");
    fx.fondu(p, 2, { entree: 1, sortie: 2 });
    p.addEffect("minecraft:resistance", 1200, { amplifier: 4, showParticles: false });
  }
  apres(70, "choix", () => propose());
}

function propose() {
  const p = presents().filter(vivant)[0];
  if (!p) return;
  const complet = etat.pages >= PAGES.length;
  const f = new ActionFormData().title(T("monde_0 — action requise"))
    .body(T`Un joueur sans nom est à genoux devant toi.\n\nPages retrouvées : ${etat.pages}/${PAGES.length}\n\nQue faire de l'entrée « null » ?`)
    .button(T("§4SUPPRIMER\n§8qu'il n'ait jamais existé")).button(T("§8SAUVEGARDER\n§8qu'il se relève")).button(T("§5PRENDRE SA PLACE\n§8le monde a besoin d'un null"));
  if (complet) f.button("§f_");
  f.show(p).then((r) => {
    if (r.canceled) return apres(40, "choix", () => propose());
    if (r.selection === 3) return nomme(p);
    termine(["supprime", "sauvegarde", "remplace"][r.selection ?? 0], p);
  }, () => apres(40, "choix", () => propose()));
}

/** La fin secrète : il ne suffit pas d'avoir lu, il faut se souvenir de son nom. */
function nomme(p) {
  const rate = () => apres(40, "choix", () => propose());
  new ModalFormData().title("monde_0").textField(T("L'entrée n'a pas de nom. Lequel était le sien ?"), "_").submitButton(T("ÉCRIRE")).show(p).then((r) => {
    const t = String(r.formValues?.[0] ?? "").normalize("NFD").replace(/[^a-zA-Z ]/g, "").trim().toLowerCase();
    if (!r.canceled && /^elias( varen)?$/.test(t)) return termine("libere", p);
    if (!r.canceled) {
      fx.son(p, "erreur");
      p.sendMessage(T("§4null §8» §7ce n'est pas moi."));
    }
    rate();
  }, rate);
}

const FINS = {
  supprime: { titre: "§4SUPPRIMÉ", texte: ["§7Le monde redevient calme.", "§7Les bruits cessent sous le sol.", "§8§oOn a déjà essayé, tu sais. C'est comme ça qu'il est né."], corruption: 0, phase: 0 },
  sauvegarde: { titre: "§8SAUVEGARDÉ", texte: ["§7Il se relève. Il incline la tête.", "§7Il ne te chassera plus. Les autres, si.", "§8§oIl a gardé une copie de toi, au cas où."], corruption: 40, phase: 2 },
  remplace: { titre: "§5NULL", texte: ["§7Tu t'assieds à sa place. Elle est encore tiède.", "§7Le monde se tourne vers toi, et attend.", "§8§oIl fallait bien quelqu'un."], corruption: 300, phase: 7 },
  libere: { titre: "§fELIAS VAREN", texte: ["§f<Elias> …c'était ça. C'était mon nom.", "§f<Elias> Ferme le monde en partant.", "§eElias a quitté la partie"], corruption: 0, phase: 0 },
};

export function termine(id, elu = presents()[0]) {
  const fin = FINS[id];
  const ici = presents();
  const nouvelle = !etat.fins.includes(id);
  change({ elu: id === "remplace" ? elu?.name ?? "" : "", fins: nouvelle ? [...etat.fins, id] : etat.fins, fin: id, corruption: fin.corruption, phase: fin.phase, disque: true, noyaux: [], recents: [], actif: id !== "libere" });
  for (const p of ici) {
    fx.fondu(p, 2.5, { entree: 1, sortie: 2, couleur: id === "libere" ? { red: 1, green: 1, blue: 1 } : { red: 0, green: 0, blue: 0 } });
    fx.titre(p, T(fin.titre), { entree: 20, tenir: 80, sortie: 30 });
    fin.texte.forEach((t, i) => apres(80 + i * 70, "épilogue", () => p.isValid && p.sendMessage(T(t))));
    apres(40, "sortie", () => {
      if (!p.isValid) return;
      sort(p);
      fx.son(p, id === "remplace" ? "drone_3" : "apaisement");
      scene(id, p, elu);
      apres(40, "récompense", () => {
        if (!p.isValid) return;
        for (const [t, n] of [["minecraft:diamond", 12], ["minecraft:golden_apple", 4], [`${NS}:${id === "sauvegarde" || (id === "remplace" && p === elu) ? "disque_zero" : "veilleuse"}`, 1]]) {
          p.dimension.spawnItem(new ItemStack(String(t), Number(n)), plus(p.location, fois(directionH(p), 1)));
        }
      });
    });
  }
  apres(120, "fermeture", () => ferme());
  apres(420, "carte de fin", () => {
    for (const p of joueurs()) fx.titre(p, id === "libere" ? T("§fFIN SECRÈTE") : T`§7FIN ${["supprime", "sauvegarde", "remplace"].indexOf(id) + 1}`, { sous: `${T(fin.titre)} §8· ${etat.fins.length}/4`, entree: 20, tenir: 90, sortie: 40 });
  });
}

/** Ce que chaque fin laisse derrière elle, une fois rentré. */
function scene(id, p, elu) {
  const d = p.dimension;
  if (id === "supprime" || id === "libere") {
    // le premier vrai matin depuis longtemps
    world.setTimeOfDay(23400);
    essaie("temps", () => d.setWeather(WeatherType.Clear));
    effaceTous();
  } else if (id === "sauvegarde") {
    world.setTimeOfDay(18000);
    apres(260, "il salue", () => {
      const l = p.isValid && endroit(p, { min: 10, max: 18, cote: "devant", portee: 8, visible: true });
      if (!l) return;
      // une dernière image : il est debout, au loin, et il ne vient pas
      const c = invoque("null", p, l, { m: "fige" });
      c.adieu = true;
      apres(110, "il part", () => effaceTous((x) => x === c));
    });
  } else if (p !== elu) {
    world.setTimeOfDay(18000);
    p.sendMessage(T`§e${elu?.name ?? "null"} a quitté la partie`);
    apres(120, "le nouveau", () => p.isValid && p.sendMessage(T("§4null §8» §7je te vois.")));
  } else {
    p.addEffect("minecraft:night_vision", 20 * 600, { showParticles: false });
    apres(160, "le nouveau", () => p.isValid && p.sendMessage(amis(p).length
      ? T("§5Les créatures t'obéissent.§7 Utilise le §fDisque Zéro§7 pour en envoyer une à quelqu'un.")
      : T("§5Les créatures s'écartent devant toi.§7 Utilise le §fDisque Zéro§7 pour faire taire la nuit.")));
  }
}

const charge = new Map();
/** Le pouvoir de celui qui a pris la place de null. */
export function pouvoir(p) {
  const reste = (charge.get(p.id) ?? 0) - system.currentTick;
  if (reste > 0) return fx.barre(p, T`§5encore ${Math.ceil(reste / 20)} s`);
  const proies = amis(p).filter((a) => vivant(a) && !estElu(a));
  if (proies.length) {
    const a = choix(proies);
    if (!fait(choix(["copie", "smile_dog", "rake", "rampant", "enfant"]), a)) return fx.barre(p, T`§8${a.name} est hors d'atteinte`);
    fx.barre(p, T`§5Quelque chose est parti chercher ${a.name}.`);
  } else {
    repousse(p, 48);
    for (const e of p.dimension.getEntities({ location: p.location, maxDistance: 32, families: ["monster"] })) if (!e.nameTag && !e.typeId.startsWith(`${NS}:`)) essaie("silence", () => e.remove());
    fx.barre(p, T("§5La nuit se tait."));
  }
  charge.set(p.id, system.currentTick + 20 * 90);
  fx.son(p, "voix_inverse");
}

function ferme() {
  effaceTous((c) => c.boss || c.e.dimension?.id === DIM_ZERO);
  combat = null;
  if (world.tickingAreaManager.hasTickingArea(ZONE)) essaie("zone", () => world.tickingAreaManager.removeTickingArea(ZONE));
}

