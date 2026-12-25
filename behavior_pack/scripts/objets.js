import { EquipmentSlot, system } from "@minecraft/server";
import { etat } from "./etat.js";
import * as fx from "./effets.js";
import * as sante from "./sante.js";
import * as cachette from "./cachette.js";
import { hallucine } from "./hallucinations.js";
import { actifs } from "./monstres.js";
import { amis, apres, chance, choix, dist, joueurs, NS, special, vivant } from "./util.js";
import { T } from "./langue.js";

export function retireUn(p) {
  const main = p.getComponent("minecraft:inventory")?.container?.getSlot(p.selectedSlotIndex);
  if (!main?.hasItem()) return;
  if (main.amount > 1) main.amount--;
  else main.setItem(undefined);
}

const repos = new Map();
/** Vrai si l'objet peut resservir ; sinon l'annonce. */
function pret(p, nom, secondes) {
  const cle = p.id + nom;
  const reste = (repos.get(cle) ?? 0) - system.currentTick;
  if (reste > 0) {
    fx.barre(p, T`§8encore ${Math.ceil(reste / 20)} s`);
    return false;
  }
  repos.set(cle, system.currentTick + secondes * 20);
  return true;
}

const CAPS = ["sud", "sud-ouest", "ouest", "nord-ouest", "nord", "nord-est", "est", "sud-est"];
export const cap = (de, vers) => T(CAPS[Math.round((((Math.atan2(-(vers.x - de.x), vers.z - de.z) * 180) / Math.PI + 360) % 360) / 45) % 8]);

const VOIX = ["§7…ici {n}. {n}, tu me reçois ? §8C'est ta voix.", "§7…ne rentre pas à la maison…", "§8(quelqu'un respire dans l'appareil)", "§7…il en reste un dans la mine. Il a ton nom…"];
function talkie(p) {
  if (!pret(p, "talkie", 8)) return;
  fx.son(p, "radio", { volume: 0.5, pitch: 1.3 });
  const l = amis(p);
  apres(24, "talkie", () => {
    if (!p.isValid) return;
    if (!l.length || (etat.phase >= 4 && chance(0.18))) {
      p.sendMessage(`§b[talkie] ${T(choix(VOIX)).replaceAll("{n}", p.name)}`);
      fx.son(p, "murmures", { volume: 0.6 });
      return;
    }
    for (const a of l) {
      if (!a.isValid) continue;
      const ici = a.dimension.id === p.dimension.id;
      p.sendMessage(T`§b[talkie] §f${a.name}§7 : ${!vivant(a) ? T("§cpas de réponse") : ici ? T`${Math.round(dist(a.location, p.location))} blocs, ${cap(p.location, a.location)}` : special(a) ? T("§cn'est plus dans ce monde") : T("dans une autre dimension")}§7. Esprit : ${sante.nomme(a)}§7.`);
      fx.son(a, "radio", { volume: 0.3, pitch: 1.4 });
    }
  });
}

const scans = new Map();
function detecteur(p) {
  if (!pret(p, "detecteur", 30)) return;
  scans.set(p.id, { fin: system.currentTick + 20 * 25, bip: 0 });
  fx.son(p, "lampe_clic");
}
/** Toutes les 4 ticks : le détecteur bipe de plus en plus vite. Un esprit abîmé lit n'importe quoi. */
export function tick() {
  for (const [id, s] of scans) {
    const p = joueurs().find((j) => j.id === id);
    if (!p || system.currentTick > s.fin) {
      scans.delete(id);
      continue;
    }
    if (system.currentTick < s.bip) continue;
    let d = Math.min(99, ...[...actifs.values()].filter((c) => c.e.isValid && c.e.dimension.id === p.dimension.id).map((c) => dist(c.e.location, p.location)));
    if (sante.palier(p) >= 2 && chance(0.3)) d = 3 + Math.random() * 30;
    const n = d > 48 ? 0 : Math.ceil((48 - d) / 6);
    s.bip = system.currentTick + (n ? Math.max(4, Math.round(d * 0.8)) : 30);
    fx.son(p, n ? "note.pling" : "random.click", { pitch: n ? 0.8 + n * 0.12 : 0.6, volume: n ? 0.7 : 0.3 });
    fx.barre(p, n ? `§c${"▮".repeat(n)}§8${"▯".repeat(8 - n)}` : "§8▯▯▯▯▯▯▯▯");
  }
}

const doses = new Map();
function calmants(p) {
  retireUn(p);
  sante.change(p, 35);
  fx.son(p, "random.drink", { pitch: 1.3 });
  const t = doses.get(p.id) ?? -9999;
  doses.set(p.id, system.currentTick);
  if (system.currentTick - t < 20 * 90) {
    p.sendMessage(T("§8§oTrop vite. Les murs se rapprochent."));
    apres(40, "surdose", () => p.isValid && hallucine(p, 3, () => {}));
  } else p.sendMessage(T("§7Ton cœur ralentit."));
}

function sel(p) {
  if (!pret(p, "sel", 5)) return;
  retireUn(p);
  cachette.cercle(p, 40);
  fx.son(p, "cloche", { pitch: 1.8, volume: 0.5 });
  p.sendMessage(T("§fLe cercle tiendra 40 secondes.§7 Rien n'y entre. Reste dedans."));
}

function leurre(p) {
  if (!pret(p, "leurre", 5)) return;
  retireUn(p);
  const l = fx.derriere(p, -9);
  cachette.leurre(p, 18, l);
  for (const t of [1, 120, 240]) apres(t, "leurre", () => p.isValid && fx.sonMonde(p.dimension, "berceuse", l));
  p.sendMessage(T("§7La boîte se met à chanter devant toi. §8Ils l'écoutent. Pars, vite."));
}

const USAGES = { talkie, detecteur, calmants, sel, leurre };
/** Renvoie vrai si c'était un de ces objets. */
export function utilise(p, id) {
  const f = USAGES[id.replace(`${NS}:`, "")];
  if (!f) return false;
  f(p);
  return true;
}

/** La Lame d'Elias frappe moitié plus fort ce qui n'aurait pas dû exister. */
export const force = (e) => (e?.isValid && e.typeId === "minecraft:player" && e.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand)?.typeId === `${NS}:lame` ? 1.5 : 1);
export const oublie = (id) => { scans.delete(id); doses.delete(id); };
