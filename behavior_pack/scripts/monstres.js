import { EntityDamageCause, ItemStack, system } from "@minecraft/server";
import { MONSTRES } from "./lore.js";
import { blocTemporaire, change, estTorche, etat, estElu } from "./etat.js";
import * as fx from "./effets.js";
import { habille, prend, videMain } from "./double.js";
import * as observe from "./observe.js";
import * as cachette from "./cachette.js";
import {
  amis, apres, bloc, chance, choix, dehors, directionH, dist, endroit, entier, essaie, fois, hasard, joueurs, lumiere, moins, norme, NS, plancher, plus, sol, special, tourne, vivant, voit,
} from "./util.js";
import { T } from "./langue.js";

/** @type {Map<string, any>} id d'entité -> cerveau en mémoire */
export const actifs = new Map();
const bruit = new Map();

export function faitDuBruit(p, n) {
  bruit.set(p.id, Math.min(100, (bruit.get(p.id) ?? 0) + n));
}

export const nombre = (type) => [...actifs.values()].filter((c) => !type || c.type === type).length;
const mode = (c, m) => {
  if (c.mode === m || !c.e.isValid) return;
  c.mode = m;
  c.e.triggerEvent(`${NS}:${m}`);
};
const actif = (c, v = true) => {
  if (c.actif === v) return;
  c.actif = v;
  c.e.setProperty(`${NS}:actif`, v);
};

function inscrit(e, p) {
  const type = e.typeId.split(":")[1];
  const c = { e, type, cible: p?.id, ne: system.currentTick, etape: 0, minuteur: 0, mode: "fige", actif: false, coups: 0, morsures: 0, fin: false };
  actifs.set(e.id, c);
  return c;
}

export function invoque(type, p, ou, { m = "fige", boss = false } = {}) {
  const e = p.dimension.spawnEntity(`${NS}:${type}`, ou);
  const c = inscrit(e, p);
  c.boss = boss;
  c.mode = "";
  e.setRotation({ x: 0, y: versAngle(moins(p.location, ou)) });
  apres(1, "mode", () => mode(c, m));
  return c;
}

const versAngle = (v) => (Math.atan2(-v.x, v.z) * 180) / Math.PI;

/** Vraiment sous les yeux d'un joueur : au milieu de l'écran, sans rien devant. */
const apercu = (c, j) => voit(j, haut(c), 0.75, 44, true) || voit(j, haut(c, 0.45), 0.75, 44, true);

/** Une créature ne compte comme « vue » dans l'Archive que si quelqu'un l'a eue devant lui. */
function remarque(c) {
  if (c.vu || !joueurs().some((j) => j.dimension.id === c.e.dimension.id && apercu(c, j))) return;
  c.regard = (c.regard ?? 0) + 2;
  if (c.regard < 8) return;
  c.vu = true;
  if (!etat.vus.includes(c.type)) change({ vus: [...etat.vus, c.type] });
}

/** Tant que personne ne l'a vue, elle attire l'oreille, puis reparaît dans le champ de vision. */
function montre(c, p, bruitage) {
  mode(c, "fige");
  if (c.regard) return;
  c.attente = (c.attente ?? 0) + 2;
  if (c.attente % 60 === 20) fx.sonMonde(c.e.dimension, bruitage, c.e.location);
  if (c.attente < 100 || c.attente % 20) return;
  const l = endroit(p, { min: 9, max: 17, cote: "devant", portee: 6, hauteur: 3, visible: true });
  if (!l) return;
  if (fx.flashs(p)) fx.fondu(p, 0.15, { entree: 0.02, sortie: 0.1 });
  deplace(c, l, p.location);
  c.attente = 0;
}
const EN_FACE = { entite_303: "employe_303", homme_blanc: "homme_blanc" };

/** Entités posées à l'œuf ou à la commande : on leur donne aussi un cerveau. */
export function adopte(e) {
  if (actifs.has(e.id) || !e.isValid) return;
  const p = joueurs().filter((j) => j.dimension.id === e.dimension.id).sort((a, b) => dist(a.location, e.location) - dist(b.location, e.location))[0];
  inscrit(e, p);
}

export function efface(c, { fumee = true, bruitage = undefined } = {}) {
  if (c.fin) return;
  c.fin = true;
  actifs.delete(c.e.id);
  // personne ne l'a vue : sa présentation n'a pas eu lieu, elle reviendra
  if (!c.vu && EN_FACE[c.type]) change({ presentes: etat.presentes.filter((x) => x !== EN_FACE[c.type]) });
  if (!c.e.isValid) return;
  const { dimension, location } = c.e;
  if (fumee) fx.fumee(dimension, location, 2);
  if (bruitage) fx.sonMonde(dimension, bruitage, location);
  c.e.remove();
}

export function effaceTous(filtre = (_c) => true) {
  for (const c of [...actifs.values()]) if (filtre(c)) essaie("efface", () => efface(c));
}

/** Supprime les monstres laissés par une session précédente. */
export function nettoie() {
  for (const p of joueurs()) for (const e of p.dimension.getEntities({ families: [NS] })) if (!actifs.has(e.id)) essaie("nettoyage", () => e.remove());
}

function deplace(c, vers, regarde) {
  c.e.tryTeleport(vers, regarde ? { facingLocation: regarde } : undefined);
}

function blesse(c, p, n) {
  p.applyDamage(n, { cause: EntityDamageCause.entityAttack, damagingEntity: c.e });
}

const haut = (c, k = 0.85) => plus(c.e.location, { x: 0, y: MONSTRES[c.type].hauteur * k, z: 0 });
const regarde = (c, p, cos) => voit(p, haut(c), cos) || voit(p, haut(c, 0.4), cos);

/** Bruits de pas des poursuivants, plus lourds quand ils sont proches. */
function pasLourds(c, p, son = "pas") {
  if (system.currentTick < (c.pas ?? 0)) return;
  const v = c.e.getVelocity();
  if (Math.hypot(v.x, v.z) < 0.03) return;
  c.pas = system.currentTick + (c.type === "glas" ? 15 : 6);
  fx.sonMonde(c.e.dimension, son, c.e.location, { pitch: hasard(0.8, 1), volume: 1 });
  if (son === "pas_geant" && dist(p.location, c.e.location) < 60) fx.secousse(p, 0.12, 0.4);
}

function poursuite(c, p) {
  mode(c, "chasse");
  if (!c.musique) {
    c.musique = fx.son(p, "poursuite");
  }
  pasLourds(c, p);
}
export const dansPoursuite = (p) => [...actifs.values()].some((c) => c.cible === p.id && c.musique && c.mode === "chasse");
const finPoursuite = (c) => essaie("musique", () => c.musique?.fade(1.5, 0));

/** Un cerveau par monstre. Appelé toutes les 2 ticks avec : cerveau, joueur ciblé, distance, âge (s). */
/** La Copie refait les gestes du joueur qu'elle a observé. */
function imite(c) {
  const i = c.imite;
  if (!i.m.isValid) return;
  mode(c, "imite");
  const { dimension } = c.e;
  const g = observe.suivant(i, (x, z, y) => sol(dimension, x, z, y, 1));
  if (!g) return;
  c.e.tryTeleport({ x: g.x, y: g.y, z: g.z }, { rotation: { x: g.tangage, y: g.lacet } });
  if (g.accroupi !== i.accroupi) c.e.setProperty(`${NS}:accroupi`, (i.accroupi = g.accroupi));
  if (g.coup) c.e.playAnimation(`animation.${NS}.coup_joueur`);
  const objet = system.currentTick % 10 < 2 ? observe.enMain(i.m) : i.objet;
  if (objet !== i.objet) prend(c.e, (i.objet = objet));
}

/** Ceux qui restent au loin : ils ne fouillent pas, ils attendent. */
const LOINTAINS = new Set(["herobrine", "geant", "glas", "vache_creuse"]);

/** Marche vers un point sans passer par l'IA du jeu, qui viserait le joueur à travers les murs. */
function vers(c, but) {
  const l = c.e.location;
  const v = norme({ x: but.x - l.x, y: 0, z: but.z - l.z });
  const w = c.e.getVelocity();
  const f = c.fouille;
  c.e.setRotation({ x: 0, y: (Math.atan2(-v.x, v.z) * 180) / Math.PI });
  if (f.t % 20 < 2) {
    f.bloque = f.ici && dist(f.ici, l) < 0.4;
    f.ici = { ...l };
  }
  if (Math.hypot(w.x, w.z) < 0.15) c.e.applyImpulse({ x: v.x * 0.09, y: f.bloque && f.t % 20 < 2 ? 0.42 : 0, z: v.z * 0.09 });
}

/** Sa proie a disparu : il sait seulement où il l'a vue pour la dernière fois. Il fouille autour, écoute, puis abandonne. */
function cherche(c, p, d) {
  const lieu = cachette.piste(p);
  if (!lieu) return;
  let f = c.fouille;
  if (!f) {
    finPoursuite(c);
    c.musique = undefined;
    // il n'ouvre à coup sûr que s'il était sur tes talons quand tu es entré, et encore, une fois sur trois
    const talons = c.mode === "chasse" && cachette.dedans(p) && lieu.depuis < 12 && dist(c.e.location, lieu.avant) < 4;
    f = c.fouille = { t: 0, fin: entier(240, 380), ouvre: talons && chance(0.35), but: { ...lieu.avant }, limite: 90 };
    mode(c, "erre");
    actif(c, false);
  }
  f.t += 2;
  if (f.ouvre) f.but = lieu.porte;
  const la = Math.hypot(f.but.x - c.e.location.x, f.but.z - c.e.location.z);
  if (la > 1.3 && f.t < f.limite && !f.pause) vers(c, f.but);
  else if (f.ouvre) {
    f.arrive ??= f.t;
    if (f.arrive === f.t) fx.sonMonde(c.e.dimension, "griffes", c.e.location);
    if (f.t - f.arrive >= 44) return decouvre(c, p);
  } else if (!f.pause) f.pause = f.t + entier(24, 50);
  else if (f.t >= f.pause) {
    // il s'est arrêté, il a écouté : il va voir ailleurs, et une seule fois, par hasard, devant la bonne porte
    const porte = !f.porte && cachette.dedans(p) && chance(0.35);
    f.porte ||= porte;
    const a = hasard(0, Math.PI * 2);
    const r = hasard(5, 9);
    f.but = porte ? lieu.porte : plus(lieu.avant, { x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r });
    f.limite = f.t + 80;
    f.pause = 0;
  }
  if (f.t % 56 < 2) fx.sonMonde(c.e.dimension, choix(["respiration", "griffes", "grondement"]), c.e.location, { volume: 0.7 });
  if (f.t % 20 < 2 && cachette.dedans(p) && cachette.fouille(p, d)) return decouvre(c, p);
  if (f.t < f.fin || f.ouvre) return;
  fx.sonMonde(c.e.dimension, "pas", c.e.location, { pitch: 0.7 });
  if (cachette.dedans(p)) apres(30, "parti", () => p.isValid && fx.barre(p, T("§8les pas s'éloignent")));
  efface(c, { fumee: false });
}

function decouvre(c, p) {
  cachette.sort(p);
  c.fouille = undefined;
  fx.sursaut(p, c.type);
  blesse(c, p, 3);
  actif(c);
  poursuite(c, p);
}

const CERVEAUX = {
  herobrine(c, p, d, age) {
    if (c.coups > 0) {
      poursuite(c, p);
      if (age > 40 || c.coups > 6) efface(c, { bruitage: "coup_sourd" });
      return;
    }
    if (regarde(c, p, 0.94)) c.minuteur += 2;
    if (d < 13 || c.minuteur > 70) {
      const surprise = etat.phase >= 3 && chance(0.35);
      efface(c, { bruitage: "coup_sourd" });
      if (surprise) apres(entier(50, 110), "retour", () => {
        if (!vivant(p)) return;
        const l = sol(p.dimension, ...devant(p, 2.6), p.location.y, 3);
        if (!l) return;
        const r = invoque("herobrine", p, l);
        r.eclair = true;
        fx.sursaut(p, "herobrine", { cri: "impact" });
        apres(12, "fin", () => efface(r));
      });
    }
  },

  vache_creuse(c, p, d) {
    if (!c.actif) {
      if (d < 7 || c.coups > 0) {
        actif(c);
        c.minuteur = 0;
        fx.sonMonde(c.e.dimension, "cri_grave", c.e.location);
        fx.secousse(p, 0.25, 0.8);
      }
      return;
    }
    c.minuteur += 2;
    if (c.minuteur > 24) poursuite(c, p);
    if (c.minuteur > 700 || d > 46) efface(c, { bruitage: "grondement" });
  },

  entite_303(c, p, d, age) {
    if (c.badge === undefined) c.badge = possede(p, `${NS}:badge_303`);
    if (c.badge) {
      if (!c.vu && age < 40) return montre(c, p, "statique");
      if (d < 16 || age > 12) {
        p.sendMessage(`§c<303> §7${choix([T("garde ce badge."), T("ne dors pas cette nuit."), T("elle n'est plus Mara."), T("le code, c'était pour nous protéger."), T("il est derrière la porte sans maison.")])}`);
        p.dimension.spawnItem(new ItemStack(`${NS}:fragment`, 1), c.e.location);
        efface(c, { bruitage: "statique" });
      } else mode(c, "erre");
      return;
    }
    if (!c.vu) return montre(c, p, "statique");
    // il soutient le regard deux ou trois secondes, éteint les torches, puis détale
    if (regarde(c, p, 0.75)) c.minuteur += 2;
    if (c.minuteur > 50 || d < 5) {
      if (c.mode !== "fuite") fx.son(p, "statique", { ou: c.e.location });
      mode(c, "fuite");
      c.etape += 2;
      if (c.etape > 90) efface(c, { bruitage: "glitch" });
      return;
    }
    mode(c, c.minuteur ? "fige" : "erre");
    if (system.currentTick % 40 < 2) eteint(c.e.dimension, c.e.location, 7, 2);
  },

  copie(c, p, d, age) {
    if (!c.nomme) {
      c.nomme = true;
      // à plusieurs, elle vole le nom d'un ami éloigné ; seul, elle prend le tien
      const loin = amis(p).filter((a) => a.dimension.id !== p.dimension.id || dist(a.location, p.location) > 20);
      c.nom = loin.length ? choix(loin).name : p.name;
      c.e.nameTag = c.nom;
      const m = joueurs().find((j) => j.name === c.nom) ?? p;
      habille(c.e, m);
      if (c.mode === "fige") c.imite = observe.prepare(c.e, p, m, chance(0.5));
      apres(30, "copie", () => p.isValid && !c.fin && p.sendMessage(`<${c.nom}> ${(chance(0.6) && observe.habitude(p)) || choix([T("viens voir"), T("eh, par ici"), T("j'ai trouvé un truc"), loin.length ? T("je suis juste à côté") : T("pourquoi tu me suis ?")])}`));
    }
    if (d < 6 || c.coups > 0) {
      if (!c.actif) {
        c.e.nameTag = "§k" + c.nom;
        videMain(c.e);
        c.e.setProperty(`${NS}:accroupi`, false);
        fx.sursaut(p, "copie", { cri: "cri_aigu" });
        actif(c);
      }
    }
    if (c.actif) {
      poursuite(c, p);
      c.minuteur += 2;
      if (c.minuteur > 500 || d > 44) efface(c);
    } else {
      if (c.imite) imite(c);
      if (age > (c.imite ? 45 : 25) && !regarde(c, p)) efface(c, { fumee: false });
    }
  },

  enfant(c, p, d, age) {
    if (!c.actif && system.currentTick % 200 < 2) fx.sonMonde(c.e.dimension, "pleurs", c.e.location);
    if (c.actif) {
      poursuite(c, p);
      c.minuteur += 2;
      if (c.minuteur > 360 || d > 40) efface(c);
      return;
    }
    if (d < 7 && (p.isSprinting || c.coups > 0)) {
      actif(c);
      fx.sursaut(p, "enfant", { cri: "cri_aigu" });
    } else if (d < 3 && p.isSneaking) {
      c.minuteur += 2;
      if (c.minuteur > 30) {
        p.dimension.spawnItem(new ItemStack(`${NS}:fragment`, 1), haut(c, 0.4));
        p.sendMessage(T("§7§oMerci de ne pas avoir couru."));
        efface(c);
      }
    } else if (d < 3) {
      c.minuteur -= 1;
      if (c.minuteur < -30) { actif(c); fx.sursaut(p, "enfant", { cri: "cri_aigu" }); }
    } else if (age > 85) efface(c);
  },

  rampant(c, p, d, age) {
    if (system.currentTick % 50 < 2) fx.sonMonde(c.e.dimension, "cliquetis", c.e.location);
    if (age < 1.5) return;
    const clair = p.dimension.getLightLevel(plancher(p.location)) >= 12;
    c.minuteur = clair ? c.minuteur + 2 : Math.max(0, c.minuteur - 1);
    if (c.minuteur > 120) {
      mode(c, "fuite");
      if (c.minuteur > 200) efface(c, { bruitage: "cliquetis" });
    } else poursuite(c, p);
  },

  ecouteur(c, p, d, age) {
    const b = bruit.get(p.id) ?? 0;
    if (system.currentTick % 60 < 2) fx.sonMonde(c.e.dimension, "cliquetis", c.e.location, { pitch: 0.6 });
    if ((b > 26 && d < 34) || d < 1.8 || c.coups > c.etape) {
      c.etape = c.coups;
      if (c.minuteur <= 0) fx.sonMonde(c.e.dimension, "cri_grave", c.e.location);
      c.minuteur = 110;
    }
    if (c.minuteur > 0) {
      c.minuteur -= 2;
      actif(c);
      poursuite(c, p);
    } else {
      actif(c, false);
      mode(c, "erre");
      if (d < 12 && p.isSneaking) fx.barre(p, T("§8il écoute"));
    }
    if (age > 100 && c.minuteur <= 0) efface(c, { bruitage: "grondement" });
  },

  dormeur(c, p, d, age) {
    if (c.coups > 0) {
      actif(c);
      poursuite(c, p);
      if (age > 30) efface(c);
      return;
    }
    if (regarde(c, p, 0.8)) c.minuteur += 2;
    if (c.minuteur > 60 && !c.etape) {
      c.etape = 1;
      fx.fondu(p, 0.5, { entree: 0.05, sortie: 0.8 });
      fx.son(p, "voix_inverse");
      apres(8, "dormeur", () => efface(c, { fumee: false }));
    }
  },

  erreur_404(c, p, d) {
    if (c.coups >= 3) {
      fx.brouillard(p, "statique", 3);
      p.sendMessage(T("§c404 §7— objet dispersé."));
      p.dimension.spawnItem(new ItemStack(`${NS}:fragment`, 1), c.e.location);
      efface(c, { bruitage: "erreur" });
      return;
    }
    mode(c, "chasse");
    c.minuteur += 2;
    if (c.minuteur < (d > 20 ? 20 : 46)) return;
    c.minuteur = 0;
    const l = endroit(p, { min: 3, max: 12, portee: 6 });
    if (!l) return;
    taches(c.e.dimension, c.e.location, 2, `${NS}:bloc_corrompu`, 90, 5);
    deplace(c, l, p.location);
    fx.sonMonde(c.e.dimension, "glitch", l, { pitch: hasard(0.7, 1.2) });
    if (chance(0.3)) melangeBarre(p);
    if (chance(0.25)) fx.barre(p, `§4404 §k${p.name}`);
  },

  sourire(c, p, d, age) {
    const clair = lumiere(p) >= 9;
    c.lueur = clair ? (c.lueur ?? 0) + 2 : 0;
    if (c.lueur > 50 || c.coups > 1) return efface(c, { bruitage: "rire" });
    const loin = Math.max(0, 15 - age * (0.22 + etat.phase * 0.03));
    if (system.currentTick % 120 < 2) fx.son(p, "rire", { ou: c.e.location, pitch: hasard(0.75, 0.95), volume: 0.8 });
    if (loin <= 1.6) {
      fx.sursaut(p, "sourire", { cri: "cri_aigu" });
      p.addEffect("minecraft:blindness", 70, { showParticles: false });
      blesse(c, p, 6);
      return efface(c);
    }
    const dir = c.dir ?? (c.dir = directionH(p));
    const v = directionH(p);
    c.dir = norme(plus(fois(dir, 0.97), fois(v, 0.03)));
    const l = plus(p.location, fois(c.dir, loin));
    deplace(c, { x: l.x, y: p.location.y + 0.2, z: l.z }, p.getHeadLocation());
    actif(c, loin < 5);
  },

  homme_blanc(c, p, d, age) {
    if (!c.vu) return montre(c, p, "murmures");
    if (!c.etape) {
      // il est là, bien visible ; la brume ne tombe qu'ensuite
      c.etape = 1;
      c.ne = system.currentTick;
      fx.son(p, "impact", { volume: 0.7 });
      apres(50, "brume", () => p.isValid && !c.fin && fx.brouillard(p, "brume", 45));
    }
    const vu = joueurs().some((j) => j.dimension.id === c.e.dimension.id && regarde(c, j, 0.5));
    if (vu) {
      mode(c, "fige");
      c.vuPendant = (c.vuPendant ?? 0) + 2;
      if (d < 12 && system.currentTick % 24 < 2) fx.son(p, "battement", { volume: 1 - d / 16 });
      if (c.vuPendant > 1100) efface(c);
      return;
    }
    if (d < 2.6) {
      fx.brouillard(p, "blanc", 7);
      fx.fondu(p, 0.4, { entree: 0, sortie: 1.4, couleur: { red: 1, green: 1, blue: 1 } });
      fx.sursaut(p, "homme_blanc");
      p.addEffect("minecraft:slowness", 80, { amplifier: 2, showParticles: false });
      blesse(c, p, 10);
      return efface(c, { fumee: false });
    }
    c.minuteur += 2;
    if (c.minuteur % 14 < 2) fx.sonMonde(c.e.dimension, "coup_sourd", c.e.location, { volume: 0.35, pitch: 1.5 });
    const v = norme({ ...moins(p.location, c.e.location), y: 0 });
    const pasDe = Math.min(0.62, Math.max(0.05, d - 1.8));
    const x = c.e.location.x + v.x * pasDe;
    const z = c.e.location.z + v.z * pasDe;
    const l = sol(c.e.dimension, x, z, c.e.location.y, 2, 2);
    if (l) {
      c.bloque = 0;
      deplace(c, { x, y: l.y, z }, p.location);
    } else if ((c.bloque = (c.bloque ?? 0) + 1) > 40) {
      c.bloque = 0;
      const autre = endroit(p, { min: 7, max: 14, cote: "derriere", hauteur: 3, cache: true });
      if (autre) deplace(c, autre, p.location);
    }
    if (age > 100) efface(c);
  },

  smile_dog(c, p, d, age) {
    if (c.actif) {
      poursuite(c, p);
      c.minuteur += 2;
      if (c.minuteur > 360 || d > 40 || c.coups > 5) efface(c, { bruitage: "chien" });
      return;
    }
    if (!c.etape) {
      c.etape = 1;
      p.sendMessage(T("§7<> §ffais passer le mot"));
    }
    if (d < 4 || c.coups > 0 || (p.isSprinting && d < 30 && age > 2)) {
      fx.sursaut(p, "smile_dog", { cri: "cri_aigu" });
      actif(c);
    } else if (regarde(c, p, 0.8)) {
      c.minuteur += 2;
      c.oublie = 0;
      if (c.minuteur > 160) efface(c, { bruitage: "rire" });
    } else if ((c.oublie = (c.oublie ?? 0) + 2) > 90) {
      c.oublie = 0;
      const l = endroit(p, { min: Math.max(3.5, d * 0.5), max: Math.max(5, d * 0.7), portee: 5, cache: true });
      if (l) deplace(c, l, p.location);
      fx.sonMonde(c.e.dimension, "chien", c.e.location);
    }
  },

  rake(c, p, d, age) {
    if (system.currentTick % 70 < 2) fx.sonMonde(c.e.dimension, "os", c.e.location);
    if (c.coups >= 5 || c.morsures >= 3) return efface(c, { bruitage: "cri_loin" });
    if (c.morsures > c.etape) {
      c.etape = c.morsures;
      c.minuteur = 110;
      fx.son(p, "griffes");
    }
    if (c.minuteur > 0) {
      c.minuteur -= 2;
      actif(c, false);
      mode(c, "fuite");
    } else if (c.charge || d < 9 || age > 7 || regarde(c, p, 0.9)) {
      if (!c.charge) fx.sonMonde(c.e.dimension, "cri_aigu", c.e.location);
      c.charge = true;
      actif(c);
      poursuite(c, p);
    }
  },

  entite_422(c, p) {
    // trois silhouettes : les fausses tremblent, la vraie est parfaitement immobile
    if (!c.groupe) return;
    const faux = c.groupe.find((f) => f !== c && !f.fin && f.coups > 0);
    if (c.coups > 0) {
      c.groupe.forEach((f) => efface(f, { bruitage: "glitch" }));
      p.sendMessage(T("§b422 §7— requête comprise."));
      p.dimension.spawnItem(new ItemStack(`${NS}:fragment`, 1), p.location);
      return;
    }
    if (faux) {
      blesse(faux, p, 3);
      fx.sursaut(p, "entite_422", { cri: "erreur" });
      efface(faux);
    }
    c.minuteur += 2;
    if (c.minuteur < 100) return;
    c.minuteur = 0;
    c.etape++;
    fx.son(p, "silence_coupe");
    const debout = c.groupe.filter((f) => !f.fin && f.e.isValid);
    if (c.etape >= 5) {
      fx.sursaut(p, "entite_422");
      blesse(c, p, 8);
      debout.forEach((f) => efface(f));
      return;
    }
    const depart = hasard(0, 6.28);
    debout.forEach((f, i) => {
      const v = fois(tourne({ x: 1, y: 0, z: 0 }, depart + (i * 6.28) / debout.length), 10 - c.etape * 1.8);
      const l = sol(p.dimension, p.location.x + v.x, p.location.z + v.z, p.location.y, 4);
      if (l) deplace(f, l, p.location);
    });
  },

  /** Le Glas entend courir et creuser. Trois volées, puis il renonce. Un toit suffit à l'arrêter. */
  glas(c, p, d) {
    if (!c.actif) {
      if (system.currentTick % 190 < 2) fx.sonMonde(c.e.dimension, "grincement", haut(c, 0.9), { pitch: 0.6 });
      if (d < 15 || c.coups > 0 || (d < 46 && (bruit.get(p.id) ?? 0) > 50)) {
        actif(c);
        fx.sonMonde(c.e.dimension, "glas", haut(c, 0.9));
        fx.secousse(p, 0.35, 2);
      }
      return;
    }
    mode(c, "chasse");
    if (!c.musique) c.musique = fx.son(p, "poursuite");
    pasLourds(c, p, "pas_geant");
    c.minuteur += 2;
    c.abri = dehors(p) ? 0 : (c.abri ?? 0) + 2;
    if (c.minuteur % 400 === 0) fx.sonMonde(c.e.dimension, "glas", haut(c, 0.9), { pitch: 0.85 });
    if (c.abri > 140 || d > 64 || c.minuteur > 1100) efface(c, { bruitage: "cloche" });
  },

  geant(c, p, d, age) {
    if (age < 1) return;
    if (!c.cap) {
      const v = norme({ ...moins(p.location, c.e.location), y: 0 });
      c.cap = tourne(v, chance(0.5) ? 1.35 : -1.35);
      fx.sonMonde(c.e.dimension, "corne", c.e.location);
    }
    const n = plus(c.e.location, fois(c.cap, 0.17));
    const l = sol(c.e.dimension, n.x, n.z, c.e.location.y, 12, 1);
    if (!l) return efface(c, { fumee: false });
    c.y = (c.y ?? c.e.location.y) + (l.y - (c.y ?? c.e.location.y)) * 0.15;
    deplace(c, { x: n.x, y: c.y, z: n.z }, plus({ x: n.x, y: c.y, z: n.z }, fois(c.cap, 8)));
    if (system.currentTick >= (c.pas ?? 0)) {
      c.pas = system.currentTick + 36;
      fx.sonMonde(c.e.dimension, "pas_geant", n);
      if (d < 70) fx.secousse(p, Math.max(0.05, 0.4 - d / 200), 0.6);
      if (d < 5) blesse(c, p, 14);
    }
    if (age > 40 && !c.etape) {
      c.etape = 1;
      fx.sonMonde(c.e.dimension, "corne", n, { pitch: 0.85 });
    }
  },

  null(c, p, d, age) {
    if (c.boss || c.adieu) return;
    if (!c.etape) {
      if (system.currentTick % 50 < 2) eteint(c.e.dimension, c.e.location, 10, 3);
      if (regarde(c, p, 0.93)) c.minuteur += 2;
      if (d > 9 && c.minuteur < 60) return;
      c.etape = 1;
      c.minuteur = 0;
      fx.brouillard(p, "noir", 14);
      fx.sursaut(p, "null");
      actif(c);
    }
    c.minuteur += 2;
    if (c.minuteur < 260) poursuite(c, p);
    else {
      p.sendMessage(T`§7<§k${p.name}§r§7> §8pas encore.`);
      efface(c, { bruitage: "silence_coupe" });
    }
  },
};

const devant = (p, d) => {
  const l = plus(p.location, fois(directionH(p), d));
  return [l.x, l.z];
};

export function tick() {
  for (const p of joueurs()) {
    let b = bruit.get(p.id) ?? 0;
    b = Math.max(0, b - 1.2);
    if (p.isSprinting) b += 3;
    else if (!p.isSneaking && !p.isOnGround) b += 2.4;
    bruit.set(p.id, Math.min(100, b));
  }
  for (const c of [...actifs.values()]) {
    if (!c.e.isValid) {
      actifs.delete(c.e.id);
      finPoursuite(c);
      continue;
    }
    let p = joueurs().find((j) => j.id === c.cible);
    if (!p || !vivant(p) || estElu(p) || p.dimension.id !== c.e.dimension.id) p = joueurs().find((j) => vivant(j) && !estElu(j) && j.dimension.id === c.e.dimension.id);
    const age = (system.currentTick - c.ne) / 20;
    if (!p || (age > MONSTRES[c.type].vie && !c.boss) || dist(p.location, c.e.location) > 110) {
      efface(c);
      finPoursuite(c);
      continue;
    }
    // la proie est cachée : il se rabat sur quelqu'un de visible, sinon il fouille
    if (!c.boss && cachette.couvert(p)) p = joueurs().find((j) => vivant(j) && !estElu(j) && !cachette.couvert(j) && j.dimension.id === c.e.dimension.id && dist(j.location, c.e.location) < 26) ?? p;
    c.cible = p.id;
    const recul = !c.boss && cachette.sel(c.e);
    if (recul) {
      mode(c, "fige");
      c.e.tryTeleport(plus(c.e.location, recul), { facingLocation: p.location });
      continue;
    }
    if (!c.boss && cachette.couvert(p)) {
      if (!LOINTAINS.has(c.type)) essaie("cherche", () => cherche(c, p, dist(p.location, c.e.location)));
      continue;
    }
    c.fouille = undefined;
    essaie("remarque", () => remarque(c));
    essaie(`cerveau ${c.type}`, () => CERVEAUX[c.type](c, p, dist(p.location, c.e.location), age));
    if (c.fin) finPoursuite(c);
  }
}

export const estBoss = (e) => !!actifs.get(e.id)?.boss;
export function mord(e) {
  const c = actifs.get(e.id);
  if (c) c.morsures++;
}

export function possede(p, type) {
  const inv = p.getComponent("minecraft:inventory")?.container;
  for (let i = 0; inv && i < inv.size; i++) if (inv.getItem(i)?.typeId === type) return true;
  return false;
}

export function touche(e, source) {
  const c = actifs.get(e.id);
  if (c && source?.typeId === "minecraft:player") {
    c.coups++;
    c.cible = source.id;
  }
}

/** Éteint des torches proches. La torche tombe au sol : rien n'est perdu. */
export function eteint(dim, ou, rayon, max) {
  if (!etat.blocs) return 0;
  let n = 0;
  const o = plancher(ou);
  for (let y = -3; y <= 4 && n < max; y++) for (let x = -rayon; x <= rayon && n < max; x++) for (let z = -rayon; z <= rayon && n < max; z++) {
    const b = bloc(dim, { x: o.x + x, y: o.y + y, z: o.z + z });
    if (!estTorche(b)) continue;
    const objet = new ItemStack(b.typeId, 1);
    const l = b.location;
    b.setType("minecraft:air");
    dim.spawnItem(objet, plus(l, { x: 0.5, y: 0.3, z: 0.5 }));
    fx.sonMonde(dim, "random.fizz", l, { volume: 0.6, pitch: 0.7 });
    n++;
  }
  return n;
}

export function taches(dim, ou, rayon, type, secondes, max) {
  let n = 0;
  for (let i = 0; i < max * 4 && n < max; i++) {
    const l = sol(dim, ou.x + hasard(-rayon, rayon), ou.z + hasard(-rayon, rayon), ou.y, 4, 1);
    if (l && blocTemporaire(dim, { x: l.x, y: l.y - 1, z: l.z }, type, secondes)) n++;
  }
  return n;
}

export function melangeBarre(p) {
  const inv = p.getComponent("minecraft:inventory")?.container;
  if (!inv) return;
  const a = entier(0, 8);
  const b = entier(0, 8);
  if (a !== b) inv.swapItems(a, b, inv);
}

/** La Veilleuse repousse tout, sauf le Null du Monde 0. */
export function repousse(p, rayon) {
  let n = 0;
  for (const c of [...actifs.values()]) {
    if (c.boss || !c.e.isValid || c.e.dimension.id !== p.dimension.id || dist(c.e.location, p.location) > rayon) continue;
    efface(c, { bruitage: "coup_sourd" });
    finPoursuite(c);
    n++;
  }
  return n;
}

// ---- mises en scène d'arrivée
/** En plein dans le champ de vision ; à défaut à proximité, et `montre` l'y ramènera. */
const enFace = (p, min, max) => endroit(p, { min, max, cote: "devant", portee: 10, hauteur: 3, visible: true }) ?? endroit(p, { min: 7, max, portee: 10, hauteur: 2 });
const ARRIVEES = {
  herobrine: (p) => endroit(p, { min: 28, max: 44, cote: "devant", portee: 16 }),
  vache_creuse: (p) => endroit(p, { min: 18, max: 32, portee: 12 }),
  entite_303: (p) => enFace(p, 11, 19),
  copie: (p) => endroit(p, { min: 16, max: 28, portee: 10, cote: "devant" }),
  enfant: (p) => endroit(p, { min: 12, max: 22, portee: 8, cache: true }),
  rampant: (p) => endroit(p, { min: 10, max: 22, portee: 8, hauteur: 1, cache: true, sombre: true }),
  ecouteur: (p) => endroit(p, { min: 16, max: 28, portee: 10, hauteur: 3, cache: true }),
  dormeur: (p) => endroit(p, { min: 1.5, max: 4, portee: 2 }),
  erreur_404: (p) => endroit(p, { min: 8, max: 16, portee: 8 }),
  sourire: (p) => plus(p.location, fois(directionH(p), 15)),
  homme_blanc: (p) => enFace(p, 13, 21),
  smile_dog: (p) => endroit(p, { min: 13, max: 22, portee: 8 }),
  rake: (p) => endroit(p, { min: 14, max: 24, portee: 8, cache: true }),
  entite_422: (p) => endroit(p, { min: 8, max: 11, portee: 5 }),
  glas: (p) => endroit(p, { min: 32, max: 50, portee: 18, hauteur: 7 }),
  geant: (p) => endroit(p, { min: 42, max: 56, portee: 24, hauteur: 8, cote: "devant" }),
  null: (p) => endroit(p, { min: 16, max: 28, portee: 10, cache: true }),
};

export function fait(type, p) {
  if (special(p) || estElu(p) || nombre() >= 4 + joueurs().length) return undefined;
  const l = ARRIVEES[type](p);
  if (!l) return undefined;
  const c = invoque(type, p, l);
  if (type === "entite_422") {
    const groupe = [c];
    for (const a of [2.09, 4.19]) {
      const v = tourne(moins(l, p.location), a);
      const autre = sol(p.dimension, p.location.x + v.x, p.location.z + v.z, p.location.y, 5);
      if (!autre) continue;
      const f = invoque(type, p, autre);
      groupe.push(f);
      apres(2, "422", () => f.e.isValid && actif(f));
    }
    c.groupe = groupe;
    fx.son(p, "statique");
    p.sendMessage(T`§b[422] §7Entité non traitable : §f${p.name}§7. Laquelle est la vraie ?`);
  }
  if (type === "glas") fx.son(p, "cloche", { ou: l, pitch: 0.7 });
  if (type === "homme_blanc") {
    fx.son(p, "murmures", { ou: fx.derriere(p, 3), volume: 0.7 });
  }
  if (type === "null") {
    fx.son(p, "silence_coupe");
    fx.brouillard(p, "crepuscule", 40);
  }
  if (type === "erreur_404") {
    fx.son(p, "erreur");
    p.sendMessage("§c[World] 404: " + T`§7'${p.name}' introuvable dans ce monde.`);
  }
  if (type === "rampant") fx.son(p, "cliquetis", { ou: l });
  if (type === "ecouteur") fx.son(p, "grondement", { ou: l });
  return c;
}
