import { BlockPermutation, EquipmentSlot, system, world } from "@minecraft/server";
import * as fx from "./effets.js";
import { actifs } from "./monstres.js";
import { apres, bloc, chance, dist, essaie, fois, joueurs, LUEURS, NS, plancher, plus, vivant } from "./util.js";
import { T } from "./langue.js";

const LAMPE = `${NS}:lampe`;
const PILE = `${NS}:pile`;
const PORTEE = 13;
const PAS = 3;
/** Une pile neuve tient environ 6 min 30 d'éclairage continu. */
const USURE = (100 / 390) * (PAS / 20);

/** @type {Map<string, any>} */
const lampes = new Map();
/** Blocs de lumière posés dans le monde. Notés sur le disque : après un plantage, ils sont retirés au lancement. */
let poses = [];
let sale = false;
const cle = (l) => `${l.d},${l.x},${l.y},${l.z}`;

function lampeDe(p) {
  let s = lampes.get(p.id);
  if (!s) {
    const pile = p.getDynamicProperty("m0:pile");
    s = { on: false, pile: typeof pile === "number" ? pile : 100, lueurs: [], panne: 0, bruit: 0 };
    lampes.set(p.id, s);
  }
  return s;
}

export function charge() {
  poses = essaie("lecture lueurs", () => JSON.parse(String(world.getDynamicProperty("m0:lueurs") ?? "[]"))) ?? [];
}

export function tenue(p) {
  const e = p.getComponent("minecraft:equippable");
  return e?.getEquipment(EquipmentSlot.Mainhand)?.typeId === LAMPE || e?.getEquipment(EquipmentSlot.Offhand)?.typeId === LAMPE;
}

export const allumee = (p) => !!lampes.get(p.id)?.eclaire;
export const pile = (p) => lampeDe(p).pile;

/** Fausse panne : la pile n'est pas vide, mais plus rien ne s'allume pendant un moment. */
export function panne(p, ticks) {
  if (!allumee(p)) return false;
  lampeDe(p).panne = system.currentTick + ticks;
  fx.son(p, "neon_mort");
  return true;
}

function pose(l, niveau) {
  const b = bloc(world.getDimension(l.d), l);
  if (!b) return false;
  const ici = LUEURS.includes(b.typeId) && poses.some((x) => cle(x) === cle(l));
  if (!b.isAir && !ici) return false;
  const id = `minecraft:light_block_${niveau}`;
  if (b.typeId !== id) b.setPermutation(BlockPermutation.resolve(id));
  if (!ici) {
    poses.push(l);
    sale = true;
  }
  return true;
}

/** Retire les lueurs que personne n'utilise. Un bloc hors des zones chargées reste noté et attend. */
function menage() {
  const utiles = new Set([...lampes.values()].flatMap((s) => s.lueurs.map(cle)));
  const reste = poses.filter((l) => {
    if (utiles.has(cle(l))) return true;
    const b = essaie("lueur", () => bloc(world.getDimension(l.d), l));
    if (!b) return true;
    if (LUEURS.includes(b.typeId)) b.setType("minecraft:air");
    return false;
  });
  if (reste.length !== poses.length) sale = true;
  poses = reste;
  if (sale) world.setDynamicProperty("m0:lueurs", JSON.stringify(poses));
  sale = false;
}

/** Une lueur sur soi, une au bout du faisceau, juste devant l'obstacle. */
function eclaire(p) {
  const d = p.dimension.id;
  const tete = p.getHeadLocation();
  const v = p.getViewDirection();
  const choc = p.dimension.getBlockFromRay(tete, v, { maxDistance: PORTEE, includePassableBlocks: false, includeLiquidBlocks: true, excludeTypes: LUEURS });
  const fin = choc ? Math.max(0, dist(plus(choc.block.location, { x: 0.5, y: 0.5, z: 0.5 }), tete) - 0.9) : PORTEE;
  const r = [];
  const soi = { d, ...plancher(tete) };
  if (pose(soi, 9)) r.push(soi);
  for (const recul of [0, 1, 2]) {
    if (fin - recul < 1.5) break;
    const l = { d, ...plancher(plus(tete, fois(v, fin - recul))) };
    if (cle(l) === cle(soi)) break;
    if (!pose(l, 14)) continue;
    r.push(l);
    break;
  }
  return r;
}

const menace = (p) => {
  let d = 99;
  for (const c of actifs.values()) if (c.e.isValid && c.e.dimension.id === p.dimension.id) d = Math.min(d, dist(c.e.location, p.location));
  return d;
};

/** Toutes les 3 ticks. */
export function tick() {
  for (const p of joueurs()) {
    const s = lampeDe(p);
    s.tenue = tenue(p);
    let on = s.on && s.tenue && s.pile > 0 && vivant(p) && system.currentTick >= s.panne;
    if (on) {
      s.pile = Math.max(0, s.pile - USURE);
      if (s.pile <= 0) {
        fx.son(p, "neon_mort");
        fx.barre(p, T("§7Plus de pile. §8Utilise la lampe pour en remettre une."));
        on = false;
      } else {
        // elle grésille quand quelque chose approche : c'est le seul avertissement
        const pres = menace(p);
        const taux = pres < 16 ? 0.12 + (16 - pres) / 60 : s.pile < 12 ? 0.08 : 0;
        if (taux && system.currentTick >= s.bruit && chance(0.2)) {
          fx.son(p, "lampe_gresille", { volume: 0.7 });
          s.bruit = system.currentTick + 70;
        }
        if (fx.flashs(p) && chance(taux)) on = false;
      }
      if (Math.abs(Number(p.getDynamicProperty("m0:pile") ?? 101) - s.pile) >= 1 || !s.pile) p.setDynamicProperty("m0:pile", s.pile);
    }
    s.eclaire = s.on && s.tenue && s.pile > 0 && system.currentTick >= s.panne;
    s.lueurs = on ? essaie("lampe", () => eclaire(p)) ?? [] : [];
  }
  menage();
}

function prendsPile(p) {
  const inv = p.getComponent("minecraft:inventory")?.container;
  for (let i = 0; inv && i < inv.size; i++) {
    const o = inv.getItem(i);
    if (o?.typeId !== PILE) continue;
    if (o.amount > 1) {
      o.amount--;
      inv.setItem(i, o);
    } else inv.setItem(i, undefined);
    return true;
  }
  return false;
}

/** Changer la pile prend une seconde et demie, dans le noir. */
function remplace(p, s) {
  if (s.change) return;
  if (!prendsPile(p)) {
    fx.son(p, "lampe_clic", { pitch: 0.8 });
    fx.barre(p, T("§7Clic. §8Clic. §7Il te faut une pile."));
    return;
  }
  s.change = true;
  s.on = false;
  fx.son(p, "lampe_clic", { pitch: 0.7 });
  fx.barre(p, T("§7Tu changes la pile à tâtons…"));
  apres(30, "pile", () => {
    s.change = false;
    s.pile = 100;
    if (!p.isValid) return;
    p.setDynamicProperty("m0:pile", 100);
    s.on = true;
    fx.son(p, "lampe_clic");
  });
}

export function utilise(p) {
  const s = lampeDe(p);
  if (s.pile <= 0) return remplace(p, s);
  s.on = !s.on;
  fx.son(p, "lampe_clic", { pitch: s.on ? 1 : 0.85 });
}

export function utilisePile(p) {
  const s = lampeDe(p);
  if (s.pile > 80) return fx.barre(p, T("§7La pile de ta lampe est encore bonne."));
  remplace(p, s);
}

export function oublie(id) {
  lampes.delete(id);
}
