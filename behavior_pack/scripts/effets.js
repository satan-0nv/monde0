import { CameraShakeType, HudElement, HudVisibility, system } from "@minecraft/server";
import { etat } from "./etat.js";
import { apres, essaie, fois, directionH, hasard, NS, plus } from "./util.js";
import { T } from "./langue.js";

export const IMAGES = Object.fromEntries(
  ["null", "herobrine", "homme_blanc", "copie", "sourire", "erreur_404", "ecouteur", "enfant", "dormeur", "rampant", "vache_creuse", "entite_303", "geant", "statique", "rake", "entite_422", "smile_dog"]
    .map((n, i) => [n, String.fromCharCode(0xeb00 + i)]));

/** Réglage personnel : `LU` = a répondu à l'avertissement, `DOUX` = sans flashs ni sursauts. Sans réponse, on reste doux. */
export const LU = "m0_averti";
export const DOUX = "m0_doux";
export const doux = (p) => p.hasTag(DOUX) || !p.hasTag(LU);
export const flashs = (p) => etat.flashs && !doux(p);
export const sursauts = (p) => etat.sursauts && !doux(p);

/** Son pour un seul joueur. Sans `ou`, il est placé sur lui. */
export function son(p, id, { ou = p.location, volume = 1, pitch = 1 } = {}) {
  if (!p.isValid || etat.volume <= 0) return undefined;
  return essaie(`son ${id}`, () => p.playSound(id.includes(".") ? id : `${NS}.${id}`, { location: ou, volume: volume * etat.volume * (doux(p) ? 0.5 : 1), pitch }));
}

export function sonMonde(dim, id, ou, { volume = 1, pitch = 1 } = {}) {
  if (etat.volume <= 0) return;
  essaie(`son ${id}`, () => dim.playSound(id.includes(".") ? id : `${NS}.${id}`, ou, { volume: volume * etat.volume, pitch }));
}

export const derriere = (p, d = 5) => plus(p.location, fois(directionH(p), -d));

export function pas(p, n, distance, rythme = 9) {
  for (let i = 0; i < n; i++) {
    apres(1 + i * rythme, "pas", () => p.isValid && son(p, "pas", { ou: derriere(p, distance - i * (distance / (n + 2))), volume: 0.9, pitch: hasard(0.85, 1) }));
  }
}

const brouillards = new Map();
export function brouillard(p, nom, secondes) {
  essaie("brouillard", () => {
    const tag = `m0_${nom}`;
    p.fogSettings.remove(tag);
    p.fogSettings.push(`${NS}:${nom}`, tag);
    const cle = p.id + tag;
    const jeton = system.currentTick;
    brouillards.set(cle, jeton);
    if (secondes > 0) apres(secondes * 20, "fin brouillard", () => p.isValid && brouillards.get(cle) === jeton && p.fogSettings.remove(tag));
  });
}
export function sansBrouillard(p) {
  for (const n of ["brume", "blanc", "sang", "noir", "statique", "monde_zero", "crepuscule", "couloirs", "bureau", "maison"]) essaie("sans brouillard", () => p.fogSettings.remove(`m0_${n}`));
}

export function fondu(p, tenir, { entree = 0.05, sortie = 0.6, couleur = { red: 0, green: 0, blue: 0 } } = {}) {
  // en mode doux, l'écran s'assombrit lentement et ne passe jamais au blanc ni au rouge
  if (doux(p)) {
    entree = Math.max(0.5, entree);
    sortie = Math.max(0.8, sortie);
    couleur = { red: 0, green: 0, blue: 0 };
  }
  essaie("fondu", () => p.camera.fade({ fadeColor: couleur, fadeTime: { fadeInTime: entree, holdTime: tenir, fadeOutTime: sortie } }));
}

export function secousse(p, intensite, duree) {
  essaie("secousse", () => p.camera.addShake({ intensity: intensite * (doux(p) ? 0.3 : 1), duration: duree, type: CameraShakeType.Rotational }));
}

export function titre(p, texte, { sous = undefined, entree = 0, tenir = 30, sortie = 10 } = {}) {
  essaie("titre", () => p.onScreenDisplay.setTitle(texte, { fadeInDuration: entree, stayDuration: tenir, fadeOutDuration: sortie, ...(sous ? { subtitle: sous } : {}) }));
}

export const image = (p, nom, ticks = 10) => titre(p, IMAGES[nom] ?? IMAGES.statique, { tenir: ticks, sortie: 4 });

/** Le sursaut complet : coupure du son, image, cri, secousse. Respecte les options d'accessibilité. */
export function sursaut(p, nom, { cri = "sursaut" } = {}) {
  if (!sursauts(p)) {
    son(p, "coup_sourd", { volume: 0.8 });
    return;
  }
  son(p, cri);
  secousse(p, 0.5, 0.7);
  if (flashs(p)) fondu(p, 0.12, { entree: 0, sortie: 0.35 });
  image(p, nom, 14);
}

export function cacheInterface(p, secondes) {
  essaie("interface", () => p.onScreenDisplay.setHudVisibility(HudVisibility.Hide, [HudElement.Hotbar, HudElement.Health, HudElement.Hunger, HudElement.Crosshair, HudElement.ProgressBar, HudElement.Armor]));
  apres(secondes * 20, "interface", () => p.isValid && p.onScreenDisplay.resetHudElementsVisibility());
}

export function fumee(dim, ou, h = 2) {
  if (!dim.isChunkLoaded(ou)) return;
  for (let i = 0; i < 14; i++) {
    essaie("fumée", () => dim.spawnParticle("minecraft:basic_smoke_particle", { x: ou.x + hasard(-0.4, 0.4), y: ou.y + hasard(0, h), z: ou.z + hasard(-0.4, 0.4) }));
  }
}

const barres = new Map();
/** Message court au-dessus de la barre d'objets. La jauge lui laisse la place un instant. */
export function barre(p, texte) {
  barres.set(p.id, system.currentTick + 50);
  p.onScreenDisplay.setActionBar(texte);
}
export const barreLibre = (p) => system.currentTick >= (barres.get(p.id) ?? 0);

/** Petites icônes de la planche U+EC00 : cinq états d'œil, cinq états de pile. */
export const ICONES = { oeil: [0, 1, 2, 3, 4].map((i) => String.fromCharCode(0xec00 + i)), pile: [5, 6, 7, 8, 9].map((i) => String.fromCharCode(0xec00 + i)) };

export const corrompt = (texte, taux = 0.25) => [...texte].map((c) => (c !== " " && Math.random() < taux ? `§k${c}§r` : c)).join("");
export const remplit = (t, p) => t.replaceAll(T("{nom}"), p.name).replace("{x}", String(Math.floor(p.location.x))).replace("{y}", String(Math.floor(p.location.y))).replace("{z}", String(Math.floor(p.location.z)));
