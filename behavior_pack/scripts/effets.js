import { CameraShakeType, HudElement, HudVisibility, system } from "@minecraft/server";
import { etat } from "./etat.js";
import { apres, entier, essaie, fois, directionH, hasard, NS, plus } from "./util.js";
import { T } from "./langue.js";
import { HURLEMENTS } from "./hurlements.js";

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

/** Planche U+ED00 : 8 images par visage, de tout petit au fond du noir jusqu'à remplir l'écran. */
const VISAGES = ["null", "herobrine", "homme_blanc", "copie", "sourire", "erreur_404", "ecouteur", "enfant", "dormeur", "rampant", "vache_creuse", "entite_303", "geant", "statique", "rake", "entite_422", "smile_dog", "glas"];
/** [tick, image] : il part de loin, accélère, puis reste collé à toi en tremblant. */
const COURSE = [[0, 0], [2, 1], [4, 2], [5, 3], [6, 4], [7, 5], [9, 6], [11, 5], [13, 7], [15, 6], [17, 7]];
/** @type {Map<string, number>} joueur -> dernier screamer */
const derniers = new Map();
export const oublie = (id) => derniers.delete(id);

/**
 * Le screamer : l'écran devient noir, une inspiration, puis la tête te court dessus avec un énorme bruit.
 * `noir` = durée du noir en ticks. En plein combat, un deuxième trop proche se passe de noir : on doit pouvoir se battre.
 * `repit` = ticks de faux répit : le noir s'en va, le jeu revient, et c'est là qu'elle attaque. Renvoie le délai avant le cri.
 * Il n'y a qu'un seul passage du noir à l'image, jamais de clignotement. Respecte les options d'accessibilité.
 */
export function sursaut(p, nom, { noir = entier(7, 12), repit = 0 } = {}) {
  if (!sursauts(p)) {
    son(p, "coup_sourd", { volume: 0.8 });
    return 0;
  }
  const passe = system.currentTick - (derniers.get(p.id) ?? -1e9);
  if (passe < 40) return 0;
  const attente = flashs(p) && passe > 200 ? noir : 0;
  const delai = attente && repit ? attente + repit : attente;
  derniers.set(p.id, system.currentTick + delai);
  const aveugle = (t) => essaie("noir", () => p.addEffect("blindness", t, { showParticles: false }));
  if (attente) {
    fondu(p, attente / 20, { entree: 0, sortie: repit ? 0.7 : 0.05 });
    // sans répit, le monde reste noir derrière la tête, même quand le fondu s'arrête
    if (!repit) aveugle(attente + 30);
    cacheInterface(p, (attente + (repit ? 0 : 24)) / 20);
    if (attente > 14) son(p, "souffle_noir");
  }
  const tete = VISAGES.includes(nom) ? nom : "null";
  const visage = 0xed00 + 8 * VISAGES.indexOf(tete);
  apres(delai + 1, "screamer", () => {
    if (!p.isValid) return;
    if (delai > attente) {
      aveugle(30);
      cacheInterface(p, 1.2);
    }
// le choc, puis la voix : de vrais sons du jeu ralentis et empilés, différents pour chacun
    son(p, `fracas_${tete}`);
    const ecart = hasard(0.96, 1.04);
    for (const [id, pitch, n, t] of HURLEMENTS[tete]) {
      const crie = () => {
        for (let k = 0; k < n; k++) if (p.isValid) son(p, id, { pitch: pitch * ecart * (1 - 0.05 * k) });
      };
      if (t) apres(t, "hurlement", crie);
      else crie();
    }
    secousse(p, 0.9, 1);
    for (const [t, i] of COURSE) {
      const montre = () => p.isValid && titre(p, String.fromCharCode(visage + i), { tenir: 8, sortie: t === 17 ? 5 : 0 });
      if (t) apres(t, "screamer", montre);
      else montre();
    }
  });
  return delai;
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
