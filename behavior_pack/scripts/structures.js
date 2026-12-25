import { BlockPermutation, ItemStack } from "@minecraft/server";
import { etat } from "./etat.js";
import { apres, bloc, choix, endroit, entier, NS, plancher, range, solide } from "./util.js";
import { remplit } from "./effets.js";
import { PANNEAUX } from "./lore.js";
import { T } from "./langue.js";

const pose = (dim, x, y, z, type, etats) => {
  const b = bloc(dim, { x, y, z });
  if (!b || b.getComponent("minecraft:inventory")) return;
  b.setPermutation(BlockPermutation.resolve(type, etats));
};

const phrase = (p) => {
  const n = Math.min(PANNEAUX.length - 1, Math.max(0, Math.floor((etat.phase - 1) / 2)));
  return remplit(T(choix(PANNEAUX[n])), p);
};

export function panneau(p, l, texte = phrase(p)) {
  const { x, y, z } = plancher(l);
  const dim = p.dimension;
  pose(dim, x, y, z, "minecraft:standing_sign", { ground_sign_direction: entier(0, 15) });
  apres(2, "texte panneau", () => {
    /** @type {any} */ (bloc(dim, { x, y, z })?.getComponent("minecraft:sign"))?.setText(texte);
  });
}

/** Terrain assez plat et naturel pour construire sans écraser une base. */
function terrain(dim, o, r) {
  for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, 0]]) {
    const b = bloc(dim, { x: o.x + dx, y: o.y - 1, z: o.z + dz });
    if (!b || !/grass_block|dirt|sand|stone|gravel|snow|podzol|moss/.test(b.typeId)) return false;
  }
  for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) for (let y = 0; y < 4; y++) {
    const b = bloc(dim, { x: o.x + x, y: o.y + y, z: o.z + z });
    if (!b || solide(b)) return false;
  }
  return true;
}

function site(p, r, min = 30, max = 52) {
  if (!etat.structures || p.dimension.id !== "minecraft:overworld") return undefined;
  for (let i = 0; i < 6; i++) {
    const l = endroit(p, { min, max, portee: 14, cache: true });
    if (l && terrain(p.dimension, plancher(l), r)) return plancher(l);
  }
  return undefined;
}

const PLANS = {
  /** La cabane d'Elias : le lieu où l'on trouve ses pages. */
  cabane(p) {
    const o = site(p, 3);
    if (!o) return false;
    const d = p.dimension;
    for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) {
      pose(d, o.x + x, o.y - 1, o.z + z, "minecraft:cobblestone");
      pose(d, o.x + x, o.y + 3, o.z + z, "minecraft:dark_oak_planks");
      for (let y = 0; y < 3; y++) {
        const mur = Math.abs(x) === 2 || Math.abs(z) === 2;
        const porte = z === -2 && x === 0 && y < 2;
        const vitre = y === 1 && ((Math.abs(x) === 2 && z === 0) || (z === 2 && x === 0));
        if (mur && !porte && Math.random() > 0.08) pose(d, o.x + x, o.y + y, o.z + z, vitre ? "minecraft:glass" : Math.abs(x) === 2 && Math.abs(z) === 2 ? "minecraft:dark_oak_log" : "minecraft:dark_oak_planks");
      }
    }
    pose(d, o.x + 1, o.y, o.z + 1, "minecraft:chest");
    pose(d, o.x - 1, o.y, o.z + 1, "minecraft:crafting_table");
    pose(d, o.x + 1, o.y, o.z - 1, `${NS}:armoire`, { "minecraft:cardinal_direction": "west" });
    pose(d, o.x - 1, o.y + 2, o.z, "minecraft:web");
    pose(d, o.x - 1, o.y, o.z - 1, "minecraft:redstone_torch");
    panneau(p, { x: o.x, y: o.y, z: o.z - 4 }, choix([T("E. VAREN\nTESTEUR N°7"), T("NE RESTE PAS\nAPRÈS LA NUIT")]));
    apres(2, "coffre", () => {
      const c = bloc(d, { x: o.x + 1, y: o.y, z: o.z + 1 })?.getComponent("minecraft:inventory")?.container;
      if (!c) return;
      range(c, [[`${NS}:fragment`, etat.phase >= 4 ? 2 : 1], ["minecraft:bread", entier(1, 4)], ["minecraft:torch", entier(3, 9)], ["minecraft:iron_ingot", entier(1, 4)], ["minecraft:paper", entier(1, 3)], ["minecraft:bone", 2]].map(([t, n]) => new ItemStack(String(t), Number(n))));
    });
    return true;
  },

  croix(p) {
    const o = site(p, 1, 22, 44);
    if (!o) return false;
    for (let y = 0; y < 5; y++) pose(p.dimension, o.x, o.y + y, o.z, "minecraft:netherrack");
    for (const x of [-1, 1]) pose(p.dimension, o.x + x, o.y + 3, o.z, "minecraft:netherrack");
    pose(p.dimension, o.x, o.y + 5, o.z, "minecraft:redstone_torch");
    return true;
  },

  tunnel(p) {
    const o = site(p, 2, 24, 46);
    if (!o) return false;
    for (let i = 0; i < 22; i++) for (let a = 0; a < 2; a++) for (let h = 0; h < 2; h++) {
      const pos = { x: o.x + a, y: o.y - 1 - Math.floor(i / 2) + h, z: o.z + i };
      const b = bloc(p.dimension, pos);
      if (b && !b.isLiquid && !b.getComponent("minecraft:inventory") && /stone|dirt|grass|sand|gravel|deepslate|andesite|diorite|granite|tuff/.test(b.typeId)) b.setType("minecraft:air");
    }
    pose(p.dimension, o.x, o.y - 11, o.z + 20, "minecraft:redstone_torch");
    return true;
  },

  porte(p) {
    const o = site(p, 1, 18, 34);
    if (!o) return false;
    const d = p.dimension;
    for (const x of [-1, 1]) for (let y = 0; y < 3; y++) pose(d, o.x + x, o.y + y, o.z, "minecraft:obsidian");
    pose(d, o.x, o.y + 2, o.z, "minecraft:obsidian");
    for (let y = 0; y < 2; y++) pose(d, o.x, o.y + y, o.z, `${NS}:bloc_vide`);
    panneau(p, { x: o.x, y: o.y, z: o.z - 2 }, T("FERME LA\nDERRIÈRE TOI"));
    return true;
  },

  tombe(p) {
    const o = site(p, 1, 14, 30);
    if (!o) return false;
    for (const z of [0, 1]) pose(p.dimension, o.x, o.y - 1, o.z + z, "minecraft:soul_sand");
    pose(p.dimension, o.x, o.y, o.z + 1, "minecraft:cobblestone_wall");
    panneau(p, o, T`CI-GÎT\n${p.name}\n${etat.phase >= 5 ? T("404") : T("BIENTÔT")}`);
    return true;
  },

  monolithe(p) {
    const o = site(p, 2, 32, 52);
    if (!o) return false;
    for (let y = 0; y < 14; y++) for (let x = 0; x < 2; x++) pose(p.dimension, o.x + x, o.y + y, o.z, y === 9 ? `${NS}:bloc_statique` : `${NS}:bloc_vide`);
    return true;
  },
};

export const batit = (nom, p) => PLANS[nom](p);
export const NOMS = Object.keys(PLANS);
