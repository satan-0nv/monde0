import { BlockPermutation, BlockVolume, ItemStack, system, world } from "@minecraft/server";
import { change } from "./etat.js";
import * as fx from "./effets.js";
import { invoque, nombre } from "./monstres.js";
import { sort, voyage } from "./lieux.js";
import { amis, apres, bloc, chance, choix, DIM_MAISON, dist, entier, hasard, joueurs, libre, melange, NS, plancher, plus, solide, special, vivant } from "./util.js";
import { T } from "./langue.js";

const R = 16;
const BAS = -5;
const HAUT = 14;
const SOL = 64;
const dim = () => world.getDimension(DIM_MAISON);
/** @type {Map<string, any>} joueur -> visite en cours */
const visites = new Map();
let travaux = false;

// ------------------------------------------------------------ où habite le joueur
const FOYER = /(^|_|:)(bed|chest|furnace|crafting_table)$/;
export function retientFoyer(p, b) {
  if (p.dimension.id !== "minecraft:overworld" || !FOYER.test(b.typeId)) return;
  if (b.typeId.endsWith("bed") || !p.getDynamicProperty("m0:maison")) p.setDynamicProperty("m0:maison", b.location);
}

export function foyer(p) {
  const s = p.getSpawnPoint();
  if (s && s.dimension.id === "minecraft:overworld" && s.y > -60 && s.y < 300) return plancher(s);
  const l = p.getDynamicProperty("m0:maison");
  return l && typeof l === "object" ? plancher(l) : undefined;
}

// ------------------------------------------------------------ copie en miroir
const EST_OUEST = { east: "west", west: "east" };
const inverse = (a, b) => (v) => (v === a ? b : v === b ? a : v);
/** Le miroir retourne l'axe est-ouest : chaque état orienté doit suivre, sinon escaliers et portes se cassent. */
const MIROIR = {
  "minecraft:cardinal_direction": (v) => EST_OUEST[v] ?? v,
  "minecraft:facing_direction": (v) => EST_OUEST[v] ?? v,
  "minecraft:block_face": (v) => EST_OUEST[v] ?? v,
  torch_facing_direction: (v) => EST_OUEST[v] ?? v,
  facing_direction: inverse(4, 5),
  weirdo_direction: inverse(0, 1),
  ground_sign_direction: (v) => (16 - v) % 16,
  door_hinge_bit: (v) => !v,
  lever_direction: (v) => EST_OUEST[v] ?? v,
  "minecraft:corner": (v) => String(v).replace(/left|right/, (c) => (c === "left" ? "right" : "left")),
  rail_direction: (v) => [0, 1, 3, 2, 4, 5, 7, 6, 9, 8][v] ?? v,
  vine_direction_bits: (v) => (v & 5) | ((v & 2) << 2) | ((v & 8) >> 2),
};

function etatsMiroir(type, etats) {
  const r = {};
  for (const [k, v] of Object.entries(etats)) {
    if (k === "direction") r[k] = /trapdoor/.test(type) ? inverse(0, 1)(v) : inverse(1, 3)(v);
    else if (k === "wall_connection_type_east") r.wall_connection_type_west = v;
    else if (k === "wall_connection_type_west") r.wall_connection_type_east = v;
    else r[k] = MIROIR[k] ? MIROIR[k](v) : v;
  }
  return r;
}

const RIEN = "minecraft:air";
const NOIR = `${NS}:bloc_vide`;
const BOIS = /^minecraft:(oak|spruce|birch|jungle|acacia|mangrove|cherry|pale_oak)_(planks|stairs|slab|double_slab|fence|fence_gate|log|wood|trapdoor|door|button|pressure_plate)$/;

/** Ce que devient chaque bloc de la vraie maison. */
function pourrit(t) {
  if (/command_block|structure|portal|spawner|vault|moving_block|piston|tnt|barrier|bedrock|lava|_leaves$|dispenser|dropper|observer|hopper|jigsaw|light_block/.test(t)) return RIEN;
  if (/short_grass|tall_grass|fern|flower|tulip|poppy|dandelion|sapling|wheat|carrots|potatoes|beetroot|petals|bush$/.test(t)) return chance(0.12) ? "minecraft:deadbush" : RIEN;
  if (/water|glass/.test(t)) return NOIR;
  if (/(diamond|emerald|gold|iron|netherite|lapis|coal|redstone|copper)_block$|_ore$|beacon|ancient_debris|shulker|conduit|lodestone|sponge|enchanting|anvil|_head$|skull|dragon/.test(t)) return `${NS}:bloc_corrompu`;
  if (t === "minecraft:torch") return "minecraft:redstone_torch";
  if (t === "minecraft:lantern") return "minecraft:soul_lantern";
  if (/grass_block|farmland|grass_path|podzol|mycelium/.test(t)) return "minecraft:soul_soil";
  if (t === "minecraft:cobblestone") return "minecraft:mossy_cobblestone";
  if (t === "minecraft:wooden_door") return "minecraft:dark_oak_door";
  if (t === "minecraft:trapdoor") return "minecraft:dark_oak_trapdoor";
  const bois = BOIS.exec(t);
  return bois ? `minecraft:dark_oak_${bois[2]}` : t;
}

function deforme(b) {
  const t = pourrit(b.typeId);
  const etats = t === RIEN || t.startsWith(NS) || t === "minecraft:deadbush" ? {} : etatsMiroir(b.typeId, b.permutation.getAllStates());
  for (const essai of [() => BlockPermutation.resolve(t, etats), () => BlockPermutation.resolve(b.typeId, etats), () => BlockPermutation.resolve(t)]) {
    try {
      return essai();
    } catch {
      // cette version du bloc n'accepte pas ces états : on tente la forme suivante
    }
  }
  return BlockPermutation.resolve(RIEN);
}

const LUMIERE = /torch$|lantern$|campfire|glowstone|shroomlight|sea_lantern|froglight|candle|end_rod|jack_o_lantern|lit_pumpkin/;
const FRAGILE = /door$|:bed$|ladder|lever|button|pressure_plate|rail$|redstone|repeater|comparator|carpet|frame|pot$|lantern$|chain$|bell$|candle|sign$|banner|torch$|deadbush|cactus|vine|cake|tripwire/;

/** Lit la vraie base puis écrit la copie, étalé sur plusieurs ticks. `o` = centre de la copie. */
function* recopie(foyerDe, o, fini) {
  const monde = world.getDimension("minecraft:overworld");
  const d = dim();
  const plan = new Map();
  const solides = [];
  const fragiles = [];
  for (let x = -R; x <= R; x++) {
    for (let z = -R; z <= R; z++) for (let y = BAS; y <= HAUT; y++) {
      const b = bloc(monde, plus(foyerDe, { x, y, z }));
      if (!b || b.isAir) continue;
      const perm = deforme(b);
      if (perm.type.id === RIEN) continue;
      const l = { x: o.x - x, y: SOL + y, z: o.z + z };
      (FRAGILE.test(perm.type.id) ? fragiles : solides).push([l, perm]);
    }
    yield;
  }
  d.fillBlocks(new BlockVolume({ x: o.x - R, y: SOL + BAS, z: o.z - R }, { x: o.x + R, y: SOL + HAUT, z: o.z + R }), RIEN);
  d.fillBlocks(new BlockVolume({ x: o.x - R - 1, y: SOL + BAS - 1, z: o.z - R - 1 }, { x: o.x + R + 1, y: SOL + BAS - 1, z: o.z + R + 1 }), NOIR);
  for (const s of [-R - 1, R + 1]) {
    d.fillBlocks(new BlockVolume({ x: o.x + s, y: SOL + BAS, z: o.z - R - 1 }, { x: o.x + s, y: SOL + HAUT + 4, z: o.z + R + 1 }), "minecraft:barrier");
    d.fillBlocks(new BlockVolume({ x: o.x - R - 1, y: SOL + BAS, z: o.z + s }, { x: o.x + R + 1, y: SOL + HAUT + 4, z: o.z + s }), "minecraft:barrier");
  }
  yield;
  let n = 0;
  for (const [l, perm] of solides) {
    d.setBlockPermutation(l, perm);
    plan.set(`${l.x},${l.y},${l.z}`, perm.type.id);
    if (++n % 250 === 0) yield;
  }
  // portes et lits tiennent sur deux blocs : posés d'une traite, sinon une moitié se détache
  for (const [l, perm] of fragiles) {
    d.setBlockPermutation(l, perm);
    plan.set(`${l.x},${l.y},${l.z}`, perm.type.id);
  }
  fini(plan);
}

const lancerJob = (gen) => new Promise((ok, non) => {
  system.runJob((function* () {
    try {
      yield* gen(ok);
    } catch (e) {
      non(e);
    }
  })());
});

/** Parcourt la copie à pied depuis l'arrivée : un souvenir n'est jamais posé dans un endroit inaccessible. */
function accessibles(depart) {
  const d = dim();
  const passe = (l) => {
    const b = bloc(d, l);
    return libre(b) || (!!b && /door$|fence_gate$/.test(b.typeId) && !/iron/.test(b.typeId));
  };
  const debout = (l) => passe(l) && passe(plus(l, { x: 0, y: 1, z: 0 })) && solide(bloc(d, plus(l, { x: 0, y: -1, z: 0 })));
  const cle = (l) => `${l.x},${l.y},${l.z}`;
  const vus = new Map([[cle(depart), { l: depart, pas: 0 }]]);
  const file = [{ l: depart, pas: 0 }];
  for (let i = 0; i < file.length && i < 2500; i++) {
    const { l, pas } = file[i];
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const y of [0, 1, -1]) {
      const n = plus(l, { x, y, z });
      if (vus.has(cle(n)) || !debout(n)) continue;
      const e = { l: n, pas: pas + 1 };
      vus.set(cle(n), e);
      file.push(e);
      break;
    }
  }
  return file.map(({ l, pas }) => ({ l, pas, abrite: [2, 3, 4, 5, 6].some((h) => solide(bloc(d, plus(l, { x: 0, y: h, z: 0 })))) }));
}

function arriveePres(o) {
  const d = dim();
  for (let r = 0; r <= 8; r++) for (let y = 0; y <= 4; y++) for (const s of y ? [y, -y] : [0]) for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) {
    if (Math.max(Math.abs(x), Math.abs(z)) !== r) continue;
    const l = { x: o.x + x, y: SOL + s, z: o.z + z };
    if (libre(bloc(d, l)) && libre(bloc(d, plus(l, { x: 0, y: 1, z: 0 }))) && solide(bloc(d, plus(l, { x: 0, y: -1, z: 0 })))) return l;
  }
  // base introuvable à pied (lit enfermé…) : on creuse une petite place
  d.setBlockType({ x: o.x, y: SOL - 1, z: o.z }, NOIR);
  for (const y of [0, 1]) d.setBlockType({ x: o.x, y: SOL + y, z: o.z }, RIEN);
  return { x: o.x, y: SOL, z: o.z };
}

function dispose(v, plan) {
  const d = dim();
  v.lampes = melange([...plan].filter(([, t]) => LUMIERE.test(t)).map(([k]) => k.split(",").map(Number)));
  // uniquement des cases vides : un souvenir posé dans une porte la remplacerait
  const lieux = accessibles(v.arrivee).filter((a) => a.pas > 2 && bloc(d, a.l)?.isAir);
  const dedans = lieux.filter((a) => a.abrite);
  // d'abord dans la maison, et loin les uns des autres
  const choisis = [];
  for (const ecart of [6, 3, 1]) for (const a of melange([...(dedans.length >= 3 ? dedans : lieux)])) {
    if (choisis.length < 3 && choisis.every((c) => dist(c, a.l) >= ecart)) choisis.push(a.l);
  }
  for (const l of choisis) d.setBlockType(l, `${NS}:souvenir`);
  v.total = choisis.length;
  if (!v.total) v.t -= 5900; // base trop fermée pour cacher quoi que ce soit : la sortie vient tout de suite
  v.marche = lieux.map((a) => a.l);
  for (const l of melange([...dedans]).slice(0, 5)) {
    const coin = plus(l.l, { x: 0, y: 2, z: 0 });
    if (bloc(d, coin)?.isAir) d.setBlockType(coin, "minecraft:web");
  }
}

/** Emmène le joueur (et les amis collés à lui) dans la copie de SA maison. */
export function entre(p, reveil = false) {
  const base = foyer(p);
  if (!base || special(p) || travaux) return false;
  travaux = true;
  const groupe = [p, ...amis(p).filter((a) => !special(a) && a.dimension.id === p.dimension.id && dist(a.location, p.location) < 5)];
  const o = { x: entier(1, 400) * 256, y: SOL, z: entier(-400, 400) * 256 };
  const v = { o, arrivee: o, trouves: 0, total: 0, t: system.currentTick, suite: system.currentTick + 400, lampes: [], marche: [], sortie: undefined };
  if (reveil) groupe.forEach((j) => fx.fondu(j, 5, { entree: 0.1, sortie: 1.5 }));
  ouvre(p, groupe, base, v, reveil).catch((e) => console.warn(`[MONDE 0] maison : ${e}`)).finally(() => { travaux = false; });
  return true;
}

async function ouvre(p, groupe, base, v, reveil) {
  const zones = world.tickingAreaManager;
  const id = `${NS}_foyer`;
  if (zones.hasTickingArea(id)) zones.removeTickingArea(id);
  await zones.createTickingArea(id, { dimension: world.getDimension("minecraft:overworld"), from: plus(base, { x: -R, y: 0, z: -R }), to: plus(base, { x: R, y: 0, z: R }) });
  const chantier = async () => {
    const plan = await lancerJob((fini) => recopie(base, v.o, fini));
    v.arrivee = arriveePres(v.o);
    dispose(v, plan);
    for (const e of dim().getEntities({ type: "minecraft:item", location: v.o, maxDistance: 60 })) e.remove();
    return plus(v.arrivee, { x: 0.5, y: 0.05, z: 0.5 });
  };
  try {
    let pret;
    for (const j of groupe) {
      await voyage(j, dim(), plus(v.o, { x: 0.5, y: 0, z: 0.5 }), async () => (pret ??= await chantier()),
        reveil ? T("§7Tu te réveilles. §8La porte n'était pas de ce côté.\n§8§oTrois choses ici ne sont pas à toi. Touche-les.") : T("§7C'est chez toi. §8Mais à l'envers.\n§8§oTrois choses ici ne sont pas à toi. Touche-les."));
      if (j.isValid && j.dimension.id === DIM_MAISON) visites.set(j.id, v);
    }
    change({ maison: true });
  } finally {
    if (zones.hasTickingArea(id)) zones.removeTickingArea(id);
  }
}

// ------------------------------------------------------------ dans la maison
const SOUVENIRS = [
  () => T(`§7Une photo de toi, le premier jour. §8Elle est prise depuis l'intérieur du mur.`),
  () => T`§7Toi en train de dormir. Il y en a ${Math.max(2, world.getDay())}. §8Une par nuit.`,
  () => T(`§7La même maison, à l'endroit. §8Quelqu'un est à la fenêtre. Il porte ton visage.`),
];

const presents = (v) => joueurs().filter((j) => j.dimension.id === DIM_MAISON && visites.get(j.id) === v);
const loinDe = (v, p, min, max) => choix(v.marche.filter((l) => dist(l, p.location) >= min && dist(l, p.location) <= max && libre(bloc(dim(), l))));

export function touche(p, b) {
  const v = visites.get(p.id);
  if (!v || b.typeId !== `${NS}:souvenir`) return;
  b.setType(RIEN);
  v.trouves++;
  const ici = presents(v);
  for (const j of ici) {
    j.sendMessage(SOUVENIRS[Math.min(2, v.trouves - 1)]());
    fx.barre(j, `§8${v.trouves}/${v.total}`);
    fx.son(j, ["toc_mur", "griffes", "impact"][Math.min(2, v.trouves - 1)]);
  }
  // un tiers des lumières s'éteint à chaque souvenir
  const d = dim();
  for (const [x, y, z] of v.lampes.splice(0, Math.ceil(v.lampes.length / Math.max(1, v.total - v.trouves + 1)))) bloc(d, { x, y, z })?.setType(RIEN);
  if (v.trouves >= v.total) return apres(40, "fin maison", () => libereSortie(v, true));
  if (v.trouves === 2) apres(60, "copie chez toi", () => {
    const l = vivant(p) && loinDe(v, p, 7, 20);
    if (l) invoque("copie", p, plus(l, { x: 0.5, y: 0, z: 0.5 }));
  });
}

function libereSortie(v, chasse) {
  if (v.sortie) return;
  const ici = presents(v).filter(vivant);
  if (!ici.length) return;
  v.sortie = v.arrivee;
  dim().fillBlocks(new BlockVolume(v.arrivee, plus(v.arrivee, { x: 0, y: 1, z: 0 })), `${NS}:sortie`);
  for (const j of ici) {
    if (dist(j.location, v.arrivee) < 1.6) {
      const l = loinDe(v, j, 2, 6);
      if (l) j.teleport(plus(l, { x: 0.5, y: 0.05, z: 0.5 }));
    }
    fx.son(j, chasse ? "cri_loin" : "cloche");
    j.sendMessage(chasse ? T("§4Elle veut garder la maison. §7La §aSORTIE§7 est là où tu t'es réveillé.") : T("§8Quelqu'un a laissé une porte là où tu t'es réveillé."));
  }
  if (!chasse) return;
  const p = ici[0];
  ici[0].dimension.spawnItem(new ItemStack(`${NS}:fragment`, 1), p.location);
  const l = loinDe(v, p, 9, 26);
  if (l) invoque("copie", p, plus(l, { x: 0.5, y: 0, z: 0.5 }), { m: "chasse" }).coups = 1;
}

function claquePorte(p) {
  const o = plancher(p.location);
  for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) for (let y = -1; y <= 1; y++) {
    const b = bloc(p.dimension, { x: o.x + x, y: o.y + y, z: o.z + z });
    if (!b || !/_door$/.test(b.typeId) || b.permutation.getState("upper_block_bit") === true) continue;
    const ouvert = b.permutation.getState("open_bit");
    b.setPermutation(b.permutation.withState("open_bit", !ouvert));
    fx.sonMonde(p.dimension, "grincement", b.location);
    return;
  }
  fx.son(p, "toc_mur", { ou: fx.derriere(p, 5) });
}

/** Toutes les 10 ticks. */
export function tick() {
  for (const p of joueurs()) {
    if (p.dimension.id !== DIM_MAISON) {
      visites.delete(p.id);
      continue;
    }
    if (travaux || !vivant(p)) continue;
    const v = visites.get(p.id);
    if (!v) {
      // monde rechargé pendant le cauchemar : la visite est perdue, on se réveille simplement
      sort(p);
      continue;
    }
    if (p.location.y < SOL + BAS - 4) p.teleport(plus(v.arrivee, { x: 0.5, y: 0.05, z: 0.5 }));
    if (!v.sortie && system.currentTick - v.t > 6000) libereSortie(v, false);
    if (v.sortie && (system.currentTick - v.t) % 100 < 10) fx.son(p, "note.bell", { ou: v.sortie, volume: 0.6, pitch: 0.5 });
    if (system.currentTick < v.suite) continue;
    v.suite = system.currentTick + 20 * hasard(14, 32);
    const la = loinDe(v, p, 4, 16) ?? p.location;
    choix([
      () => claquePorte(p),
      () => fx.son(p, "coup_sourd", { ou: plus(p.location, { x: 2, y: 4, z: 1 }) }),
      () => fx.son(p, "griffes", { ou: la, pitch: 0.8 }),
      () => fx.son(p, "berceuse", { ou: la }),
      () => fx.son(p, "oreille", { ou: fx.derriere(p, 1) }),
      () => fx.pas(p, 7, 12, 8),
      () => { fx.fondu(p, 0.6, { entree: 0, sortie: 0.2 }); fx.son(p, "neon_mort"); },
      () => { if (!nombre()) { const c = invoque("herobrine", p, plus(la, { x: 0.5, y: 0, z: 0.5 })); apres(24, "ombre", () => c.e.isValid && c.e.remove()); fx.son(p, "coup_sourd", { volume: 0.6 }); } },
    ])();
  }
}

export const visite = (p) => visites.get(p.id);
