import { BlockPermutation, world } from "@minecraft/server";
import { PHASES } from "./lore.js";
import { bloc, essaie } from "./util.js";
import { parle } from "./langue.js";

const DEFAUT = {
  corruption: 0, phase: 0, vitesse: 1, volume: 1, actif: true, flashs: true, sursauts: true, blocs: true, structures: true,
  fin: "", pages: 0, vus: [], recents: [], presentes: [], disque: false,
  musique: true, code: "", bureau: false, maison: false, folie: true, jauge: true, noyaux: [], fins: [], elu: "", vecus: [], langue: "",
};
export const VITESSES = [["Lent (~10 h)", 0.5], ["Normal (~5 h)", 1], ["Rapide (~1 h 40)", 3], ["Cauchemar (~30 min)", 10]];

export let etat = { ...DEFAUT };
let registre = [];
let sale = false;
let registreSale = false;

export function charge() {
  etat = { ...DEFAUT, ...(essaie("lecture état", () => JSON.parse(String(world.getDynamicProperty("m0:etat") ?? "{}"))) ?? {}) };
  registre = essaie("lecture registre", () => JSON.parse(String(world.getDynamicProperty("m0:blocs") ?? "[]"))) ?? [];
  parle(etat.langue || "fr");
}

/** Une seule langue par monde : celle du premier joueur, ou celle choisie dans les options. */
export function fixeLangue(l) {
  change({ langue: l });
  parle(l);
}

export function change(valeurs) {
  Object.assign(etat, valeurs);
  sale = true;
}

export function remiseAZero() {
  const { vitesse, volume, flashs, sursauts, blocs, structures, musique, folie, jauge, code, bureau, fins, langue } = etat;
  etat = { ...DEFAUT, vus: [], recents: [], presentes: [], vecus: [], noyaux: [], vitesse, volume, flashs, sursauts, blocs, structures, musique, folie, jauge, code, bureau, fins, langue };
  sale = true;
}

/** Garde dans l'Archive un phénomène que quelqu'un a vécu. */
export const vecu = (id) => { if (!etat.vecus.includes(id)) change({ vecus: [...etat.vecus, id] }); };

/** Celui qui a pris la place de null : les créatures ne le chassent plus. */
export const estElu = (p) => etat.fin === "remplace" && etat.elu === p.name;

export function sauve() {
  if (sale) world.setDynamicProperty("m0:etat", JSON.stringify(etat));
  if (registreSale) world.setDynamicProperty("m0:blocs", JSON.stringify(registre));
  sale = registreSale = false;
}

export function phasePour(minutes) {
  let n = 0;
  PHASES.forEach((p, i) => { if (minutes >= p.seuil) n = i; });
  return n;
}

// ---- blocs temporaires : tout ce que l'horreur modifie est noté puis rendu, même après un redémarrage
const NATUREL = /^minecraft:(grass_block|dirt|coarse_dirt|podzol|mycelium|stone|deepslate|granite|diorite|andesite|tuff|sand|red_sand|gravel|sandstone|snow|clay|moss_block|mud|netherrack|.*_leaves|leaves2?)$/;
const TORCHE = /(^|_|:)(torch|lantern)$/;
const MAX = 180;

export function blocTemporaire(dim, pos, permutation, secondes) {
  if (!etat.blocs || registre.length >= MAX) return false;
  const b = bloc(dim, pos);
  if (!b || !(NATUREL.test(b.typeId) || TORCHE.test(b.typeId))) return false;
  const { x, y, z } = b.location;
  if (registre.some((r) => r.x === x && r.y === y && r.z === z && r.d === dim.id)) return false;
  const nouveau = typeof permutation === "string" ? BlockPermutation.resolve(permutation) : permutation;
  registre.push({ d: dim.id, x, y, z, t: b.typeId, s: b.permutation.getAllStates(), n: nouveau.type.id, f: Date.now() + secondes * 1000 });
  b.setPermutation(nouveau);
  registreSale = true;
  return true;
}

export const estTorche = (b) => !!b && TORCHE.test(b.typeId) && !b.typeId.includes("redstone");

export function restaure(tout = false) {
  if (!registre.length) return;
  const reste = registre.filter((r) => {
    if (!tout && Date.now() < r.f) return true;
    const b = essaie("lecture bloc", () => bloc(world.getDimension(r.d), r));
    if (!b) return true;
    if (b.typeId === r.n) essaie("restauration", () => b.setPermutation(BlockPermutation.resolve(r.t, r.s)));
    return false;
  });
  if (reste.length !== registre.length) registreSale = true;
  registre = reste;
}
