import { EquipmentSlot, system } from "@minecraft/server";
import { choix, dist, essaie, joueurs, plancher, vivant } from "./util.js";
import { T } from "./langue.js";

/**
 * Ce que la Copie apprend en regardant les joueurs :
 * leurs gestes de la dernière minute, et leurs habitudes depuis le début du monde.
 * @typedef {{ x: number, y: number, z: number, h: number, lacet: number, tangage: number, accroupi: boolean, coup: boolean, dim: string }} Geste
 */
const MEMOIRE = 600;
/** @type {Map<string, Geste[]>} */
const gestes = new Map();
const coups = new Set();
/** @type {Map<string, any>} */
const profils = new Map();
const sales = new Set();

export const frappe = (p) => coups.add(p.id);
export const oublie = (id) => {
  gestes.delete(id);
  coups.delete(id);
  profils.delete(id);
  sales.delete(id);
};
export const passe = (p) => gestes.get(p.id) ?? [];
export const enMain = (p) => p.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand)?.typeId ?? "air";

function profil(p) {
  let f = profils.get(p.id);
  if (!f) {
    f = { blocs: {}, coffres: {}, lit: "", retourne: 0, accroupi: 0, ...(essaie("profil", () => JSON.parse(String(p.getDynamicProperty("m0:profil") ?? "{}"))) ?? {}) };
    profils.set(p.id, f);
  }
  return f;
}
function compte(p, quoi, cle, max) {
  const t = profil(p)[quoi];
  t[cle] = (t[cle] ?? 0) + 1;
  const l = Object.keys(t);
  // on n'oublie que la chose la moins faite
  if (l.length > max) delete t[l.filter((k) => k !== cle).sort((a, b) => t[a] - t[b])[0]];
  sales.add(p.id);
}

/** @type {[RegExp, string][]} */
const FAMILLES = [[/ore$|ancient_debris/, "minerais"], [/deepslate/, "blocs d'ardoise"], [/log$|_stem$|wood$/, "bûches"], [/stone|andesite|diorite|granite|tuff/, "blocs de pierre"], [/dirt|grass_block|gravel|sand|clay|mud/, "blocs de terre"]];
export const casse = (p, id) => compte(p, "blocs", String(FAMILLES.find((f) => f[0].test(id))?.[1] ?? "blocs"), 8);
const lieu = (l) => `${l.x} ${l.y} ${l.z}`;
export const ouvre = (p, b) => { if (/chest$|barrel$/.test(b.typeId)) compte(p, "coffres", lieu(b.location), 10); };

/** Toutes les 2 ticks : retient le geste exact. */
export function tick() {
  for (const p of joueurs()) {
    if (!vivant(p)) continue;
    let g = gestes.get(p.id);
    if (!g) gestes.set(p.id, (g = []));
    const { x, y, z } = p.location;
    const r = p.getRotation();
    const avant = g[g.length - 1];
    // hauteur au-dessus du sol : c'est elle qui permet de refaire un saut ailleurs
    const h = p.isOnGround ? 0 : Math.min(1.3, Math.max(0, y - (avant ? avant.y - avant.h : y)));
    if (avant && (avant.dim !== p.dimension.id || dist(avant, p.location) > 6)) g.length = 0;
    g.push({ x, y, z, h, lacet: r.y, tangage: r.x, accroupi: p.isSneaking, coup: coups.delete(p.id), dim: p.dimension.id });
    if (g.length > MEMOIRE) g.shift();
  }
}

/** Toutes les secondes : les habitudes. */
export function seconde() {
  for (const p of joueurs()) {
    if (!vivant(p)) continue;
    const f = profil(p);
    const g = passe(p);
    const a = g[g.length - 1];
    const b = g[g.length - 1 - 10];
    if (a && b && Math.abs(((a.lacet - b.lacet + 540) % 360) - 180) > 120) f.retourne++;
    if (p.isSneaking) f.accroupi++;
    if (p.isSleeping) f.lit = lieu(plancher(p.location));
    if (system.currentTick % 600 < 20) sales.add(p.id);
    if (sales.delete(p.id)) essaie("profil", () => p.setDynamicProperty("m0:profil", JSON.stringify(f)));
  }
}

const premier = (t) => Object.entries(t).sort((a, b) => b[1] - a[1])[0];
/** Une habitude vraie de ce joueur, dite par quelqu'un qui le regarde. */
export function habitude(p) {
  const f = profil(p);
  const bl = premier(f.blocs);
  const c = premier(f.coffres);
  const l = [];
  if (bl && bl[1] >= 20) l.push(T`tu as cassé ${bl[1]} ${T(bl[0])}. j'ai compté`);
  if (c && c[1] >= 4) l.push(T`tu ouvres toujours le coffre en ${c[0]}`, T`j'ai rangé le coffre en ${c[0]}`);
  if (f.lit) l.push(T`je sais où tu dors. ${f.lit}`);
  if (f.retourne >= 25) l.push(T`tu t'es retourné ${f.retourne} fois. jamais au bon moment`);
  if (f.accroupi >= 60) l.push(T("je t'entends quand même quand tu t'accroupis"));
  return l.length ? choix(l) : undefined;
}

const RAD = Math.PI / 180;
/** Reflet d'un angle de vue dans un miroir perpendiculaire à l'axe `u`. */
function reflet(lacet, u) {
  const v = { x: -Math.sin(lacet * RAD), z: Math.cos(lacet * RAD) };
  const k = 2 * (v.x * u.x + v.z * u.z);
  return Math.atan2(-(v.x - k * u.x), v.z - k * u.z) / RAD;
}

/**
 * Choisit comment elle va imiter `m` devant `p` :
 * - « trace » : elle refait ton propre chemin, au moins dix secondes derrière toi ;
 * - « miroir » : elle fait tes gestes en face de toi, comme un reflet en retard ;
 * - « direct » : elle bouge comme ton ami, au moment où il bouge.
 */
export function prepare(e, p, m, trace) {
  const g = passe(m);
  if (m.id !== p.id) return { m, genre: "direct", base: { ...e.location }, zero: g[g.length - 1], objet: "" };
  if (trace) {
    let i = g.length - 1;
    while (i >= 0 && !(dist(g[i], p.location) > 13 && g.length - i > 100)) i--;
    if (i >= 0) return { m, genre: "trace", chemin: g.slice(i).map((q) => ({ ...q })), n: 0, allure: Math.min(2.2, 1.1 + (g.length - i) / 300), objet: "" };
  }
  const d = { x: e.location.x - p.location.x, z: e.location.z - p.location.z };
  const n = Math.hypot(d.x, d.z) || 1;
  return { m, genre: "miroir", base: { ...e.location }, zero: g[g.length - 1], u: { x: d.x / n, z: d.z / n }, retard: 8, file: [], objet: "" };
}

/** Le prochain geste à faire : position, regard, posture. `undefined` = elle ne bouge pas. */
export function suivant(i, solEn) {
  const g = passe(i.m);
  const dernier = g[g.length - 1];
  if (!dernier) return undefined;
  if (i.genre === "trace") {
    // elle continue d'enregistrer pendant qu'elle marche dans tes pas, un peu plus vite que toi
    i.chemin.push({ ...dernier });
    i.n = Math.min(i.chemin.length - 1, i.n + i.allure);
    return i.chemin[Math.floor(i.n)];
  }
  let q = dernier;
  if (i.genre === "miroir") {
    i.file.push({ ...dernier });
    if (i.file.length <= i.retard) return undefined;
    q = i.file.shift();
  }
  if (!i.zero || q.dim !== i.zero.dim) {
    i.zero = q;
    return undefined;
  }
  let dx = q.x - i.zero.x;
  let dz = q.z - i.zero.z;
  let lacet = q.lacet;
  if (i.u) {
    const k = 2 * (dx * i.u.x + dz * i.u.z);
    dx -= k * i.u.x;
    dz -= k * i.u.z;
    lacet = reflet(q.lacet, i.u);
  }
  i.zero = q;
  const s = solEn(i.base.x + dx, i.base.z + dz, i.base.y);
  // un mur chez elle : elle marche sur place, comme contre une vitre
  if (s) i.base = { x: i.base.x + dx, y: s.y, z: i.base.z + dz };
  return { ...i.base, y: i.base.y + q.h, lacet, tangage: q.tangage, accroupi: q.accroupi, coup: q.coup };
}
