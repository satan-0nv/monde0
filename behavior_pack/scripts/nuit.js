import { ItemStack, system, world } from "@minecraft/server";
import { change, estElu, etat, vecu } from "./etat.js";
import * as fx from "./effets.js";
import * as sante from "./sante.js";
import { fait, nombre } from "./monstres.js";
import { apres, chance, choix, hasard, joueurs, NS, nuit, special, vivant } from "./util.js";
import { T } from "./langue.js";

/** @type {null | { debut: number, suite: number, noms: Set<string>, tombes: Set<string> }} */
let rouge = null;
export const enCours = () => !!rouge;
const concernes = () => joueurs().filter((p) => vivant(p) && p.dimension.id === "minecraft:overworld" && !estElu(p));

/** La nuit rouge : tout sort en même temps, jusqu'à l'aube. */
export function commence() {
  if (rouge || !concernes().length) return false;
  if (!nuit()) world.setTimeOfDay(13000);
  rouge = { debut: system.currentTick, suite: system.currentTick + 260, noms: new Set(), tombes: new Set() };
  vecu("nuit_rouge");
  for (const p of joueurs()) {
    if (special(p)) continue;
    fx.son(p, "corne");
    fx.secousse(p, 0.3, 3);
    fx.titre(p, T("§4NUIT ROUGE"), { sous: T("§7tenez jusqu'à l'aube"), entree: 20, tenir: 70, sortie: 30 });
    apres(90, "nuit rouge", () => p.isValid && p.sendMessage(T("§4La lune s'est ouverte.§7 Personne ne dormira cette nuit. Cachez-vous, ou restez ensemble.")));
  }
  return true;
}

const lot = () => ["copie", "smile_dog", "enfant", "rampant", "rake", ...(etat.phase >= 5 ? ["erreur_404", "sourire"] : []), ...(etat.phase >= 6 ? ["homme_blanc", "entite_422"] : [])];

/** Toutes les secondes. */
export function tick() {
  if (!rouge) return;
  if (!etat.actif) return arrete();
  const t = system.currentTick - rouge.debut;
  if (!nuit() || t > 20 * 60 * 14) return aube();
  for (const p of concernes()) {
    rouge.noms.add(p.name);
    // le voile est remis régulièrement : une mort ou un autre brouillard l'aurait enlevé
    if (t % 200 < 20) fx.brouillard(p, "sang", 0);
  }
  if (t % 300 < 20) for (const p of concernes()) fx.son(p, choix(["cri_loin", "tambours", "hurlement", "pas_geant"]), { volume: 0.55, ou: { x: p.location.x + hasard(-40, 40), y: p.location.y, z: p.location.z + hasard(-40, 40) } });
  if (system.currentTick < rouge.suite) return;
  rouge.suite = system.currentTick + 20 * hasard(20, 36);
  const l = concernes();
  if (l.length && nombre() < 2 + l.length) fait(choix(lot()), choix(l));
}

export const mort = (p) => { if (rouge) rouge.tombes.add(p.name); };

function arrete() {
  rouge = null;
  for (const p of joueurs()) if (!special(p)) fx.sansBrouillard(p);
}

function aube() {
  if (!rouge) return;
  const { noms, tombes } = rouge;
  arrete();
  const tenu = joueurs().filter((p) => noms.has(p.name) && !tombes.has(p.name) && vivant(p));
  for (const p of joueurs()) {
    fx.son(p, "apaisement");
    fx.titre(p, T("§6AUBE"), { sous: noms.size > 1 ? T`§7${tenu.length} sur ${noms.size} ont tenu` : tenu.length ? T("§7tu as tenu") : T("§7tu n'as pas tenu"), entree: 20, tenir: 60, sortie: 30 });
  }
  for (const p of tenu) {
    sante.change(p, 40);
    for (const [t, n] of [["minecraft:golden_apple", 2], ["minecraft:diamond", 3], [`${NS}:pile`, 2], [`${NS}:fragment`, 1]]) p.dimension.spawnItem(new ItemStack(String(t), Number(n)), p.location);
  }
  if (!tenu.length) {
    change({ corruption: etat.corruption + 6 });
    joueurs().forEach((p) => p.sendMessage(chance(0.5) ? T("§8<> encore une nuit ?") : T("§8<> la prochaine sera plus longue.")));
  }
}
