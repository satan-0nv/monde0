import { CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus, EntityInitializationCause, ItemStack, Player, system, world } from "@minecraft/server";
import { MONSTRES, PHASES } from "./lore.js";
import { change, charge, estElu, etat, fixeLangue, vecu, phasePour, restaure, sauve } from "./etat.js";
import * as fx from "./effets.js";
import * as monstres from "./monstres.js";
import * as finale from "./finale.js";
import { donneFragment, EVENEMENTS, lance, memorise, reveil, tire } from "./evenements.js";
import { archive, fixePhase, litFragment, options } from "./menu.js";
import * as lieux from "./lieux.js";
import * as musique from "./musique.js";
import * as maison from "./maison.js";
import * as sante from "./sante.js";
import * as lampe from "./lampe.js";
import * as visions from "./hallucinations.js";
import * as sursauts from "./sursauts.js";
import * as observe from "./observe.js";
import * as cachette from "./cachette.js";
import * as nuitRouge from "./nuit.js";
import * as traitre from "./traitre.js";
import * as objets from "./objets.js";
import * as dialogue from "./dialogue.js";
import { accueille } from "./confort.js";
import { amis, apres, chance, DIM_BUREAU, DIM_COULOIRS, DIM_MAISON, DIM_ZERO, essaie, dehors, hasard, isole, joueurs, NS, nuit, special, vivant } from "./util.js";
import { T } from "./langue.js";

let pret = false;
/** Prochain événement par joueur, en ticks. */
const prochain = new Map();
const dormait = new Set();

// ------------------------------------------------------------ commandes et dimension
system.beforeEvents.startup.subscribe((ev) => {
  for (const d of [DIM_ZERO, DIM_COULOIRS, DIM_BUREAU, DIM_MAISON]) essaie(`dimension ${d}`, () => ev.dimensionRegistry.registerCustomDimension(d));
  ev.blockComponentRegistry.registerCustomComponent(`${NS}:touche`, {
    onPlayerInteract: ({ block, player }) => {
      if (player) system.run(() => essaie("toucher", () => player.isValid && (block.typeId === `${NS}:armoire` ? cachette.entre(player, block) : (block.typeId === `${NS}:souvenir` ? maison : lieux).touche(player, block))));
    },
  });
  const r = ev.customCommandRegistry;
  const P = CustomCommandParamType;
  r.registerEnum(`${NS}:type_monstre`, Object.keys(MONSTRES));
  r.registerEnum(`${NS}:type_lieu`, ["couloirs", "bureau", "maison", "monde_zero", "retour"]);
  r.registerEnum(`${NS}:type_sursaut`, sursauts.NOMS_SURSAUTS);
  r.registerEnum(`${NS}:type_vision`, visions.NOMS_VISIONS);
  r.registerEnum(`${NS}:type_evenement`, EVENEMENTS.map((e) => e.id));
  /** Chaque nom de la liste lance la même commande : un en français, un en anglais. */
  const commande = (/** @type {string} */ noms, description, params, action) => noms.split(" ").forEach((name) => r.registerCommand(
    { name: `${NS}:${name}`, description, permissionLevel: CommandPermissionLevel.GameDirectors, cheatsRequired: false, mandatoryParameters: params },
    (origine, ...args) => {
      const p = origine.sourceEntity;
      if (!(p instanceof Player)) return { status: CustomCommandStatus.Failure, message: T("À lancer en jeu.") };
      system.run(() => essaie(name, () => action(p, ...args)));
      return { status: CustomCommandStatus.Success };
    }));
  // sans le pack de chat, on peut quand même lui écrire
  r.registerCommand({ name: `${NS}:null`, description: "MONDE 0 : write to null / écrire à null", permissionLevel: CommandPermissionLevel.Any, cheatsRequired: false, optionalParameters: [{ name: "message", type: P.String }] },
    (origine, message) => {
      const p = origine.sourceEntity;
      if (!(p instanceof Player)) return { status: CustomCommandStatus.Failure, message: T("À lancer en jeu.") };
      system.run(() => essaie("null", () => {
        if (!message) return p.sendMessage(T("§7Écris ton message entre guillemets : §f/monde0:null \"tu es là ?\""));
        world.sendMessage(`<${p.name}> ${message}`);
        if (!dialogue.ecoute(p, `null ${message}`)) p.sendMessage(T("§8Personne ne répond. Pas encore."));
      }));
      return { status: CustomCommandStatus.Success };
    });
  commande("options", "MONDE 0 : options", [], options);
  commande("phase", "MONDE 0 : jump to a phase (0-7) / saute à une phase", [{ name: "phase", type: P.Integer }], (p, n) => passePhase(Math.min(7, Math.max(0, n)), true));
  commande("evenement event", "MONDE 0 : trigger an event / déclenche un événement", [{ name: `${NS}:type_evenement`, type: P.Enum }], (p, id) => {
    if (!lance(id, p, true)) p.sendMessage(T`§7'${id}' n'a rien pu faire ici.`);
  });
  commande("monstre monster", "MONDE 0 : summon a monster / fait apparaître un monstre", [{ name: `${NS}:type_monstre`, type: P.Enum }], (p, id) => {
    if (!monstres.fait(id, p)) p.sendMessage(T("§7Pas de place ici pour lui."));
  });
  commande("lieu place", "MONDE 0 : go to a place, or come back / va dans un lieu, ou en revient", [{ name: `${NS}:type_lieu`, type: P.Enum }], (p, id) => {
    if (id === "couloirs") lieux.tombe(p);
    else if (id === "bureau") lieux.entreBureau(p);
    else if (id === "maison") {
      if (!maison.entre(p)) p.sendMessage(T("§7Dors d'abord dans un lit : je ne sais pas encore où tu habites."));
    }
    else if (id === "monde_zero") finale.ouvre(p);
    else if (special(p)) lieux.sort(p);
  });
  commande("sante sanity", "MONDE 0 : set your sanity (0-100) / règle ta santé mentale", [{ name: "valeur", type: P.Integer }], (p, n) => {
    if (!etat.actif || !etat.folie) return p.sendMessage(T("§7La santé mentale est coupée. Réactive-la dans §f/monde0:options§7."));
    sante.fixe(p, Math.min(100, Math.max(0, n)));
    p.sendMessage(T`§7Ton esprit : ${sante.nomme(p)}§7.`);
  });
  commande("vision", "MONDE 0 : make you hallucinate / te fait halluciner", [{ name: `${NS}:type_vision`, type: P.Enum }], (p, id) => {
    if (!visions.hallucine(p, 3, (x) => sante.change(p, x), id)) p.sendMessage(T("§7Pas possible ici."));
  });
  commande("sursaut jumpscare", "MONDE 0 : trigger a jumpscare / déclenche un sursaut", [{ name: `${NS}:type_sursaut`, type: P.Enum }], (p, id) => {
    if (!etat.sursauts) p.sendMessage(T("§7Les sursauts sont coupés. Réactive-les dans §f/monde0:options§7."));
    else if (fx.doux(p)) p.sendMessage(T("§7Tu es en mode doux. Change-le dans l'Archive d'Elias, page Confort."));
    else if (!sursauts.force(p, id)) p.sendMessage(T("§7Pas possible ici."));
  });
  commande("livre book", "MONDE 0 : get Elias' Archive again / redonne l'Archive d'Elias", [], donneArchive);
  commande("nettoyer clean", "MONDE 0 : remove monsters and restore blocks / retire les monstres et rend les blocs", [], (p) => {
    monstres.effaceTous();
    visions.dissipeTous();
    monstres.nettoie();
    restaure(true);
    joueurs().forEach((j) => { fx.sansBrouillard(j); lieux.ambiance(j); });
    p.sendMessage(T("§7Propre. Pour l'instant."));
  });
});

world.afterEvents.worldLoad.subscribe(() => {
  charge();
  lampe.charge();
  pret = true;
  // les deux packs ne démarrent pas forcément dans le même ordre
  apres(40, "pont", () => system.sendScriptEvent(`${NS}:pont_la`, "{}"));
});
system.beforeEvents.shutdown.subscribe(() => essaie("sauvegarde", sauve));

// ------------------------------------------------------------ phases
function passePhase(n, force = false) {
  const monte = n > etat.phase;
  if (force) fixePhase(n);
  else change({ phase: n });
  if (!monte) return;
  const { annonce } = PHASES[n];
  for (const p of joueurs()) {
    fx.son(p, n >= 5 ? "impact" : "coup_sourd");
    fx.son(p, n >= 3 ? "drone_3" : "drone_1", { volume: 0.8 });
    if (n >= 5) fx.secousse(p, 0.25, 2.5);
    if (annonce) apres(50, "annonce", () => p.isValid && p.sendMessage(T(annonce)));
    if (!p.hasTag("m0_archive")) donneArchive(p);
    if (n === 7 && !etat.fin) apres(200, "disque", () => vivant(p) && donneDisque(p));
    prochain.set(p.id, system.currentTick + 20 * hasard(40, 90));
  }
  // les pages sont communes au groupe : une seule tombe, aux pieds de quelqu'un au hasard
  apres(90, "page", () => {
    const l = joueurs().filter((p) => vivant(p) && !special(p));
    if (l.length) donneFragment(l[Math.floor(Math.random() * l.length)]);
  });
}

/** Directement dans l'inventaire ; à ses pieds seulement s'il est plein. */
function donne(p, id, n = 1) {
  const pile = new ItemStack(`${NS}:${id}`, n);
  const inv = p.getComponent("minecraft:inventory")?.container;
  const reste = inv ? inv.addItem(pile) : pile;
  if (reste) p.dimension.spawnItem(reste, p.location);
}

function donneArchive(p) {
  donne(p, "archive");
  p.addTag("m0_archive");
  apres(80, "archive", () => p.isValid && p.sendMessage(T("§8§oCe livre était déjà dans tes affaires. Tu ne t'en souvenais pas.")));
}

function donneLampe(p) {
  p.addTag("m0_lampe");
  donne(p, "lampe");
  donne(p, "pile", 2);
  fx.son(p, "lampe_clic");
  p.sendMessage(T("§8§oIl y a une lampe dans tes affaires. Il y a une étiquette : « si elle grésille, ne te retourne pas. E. »"));
}

function donneArmoire(p) {
  p.addTag("m0_armoire");
  donne(p, "armoire");
  p.sendMessage(T("§8§oUne vieille armoire, pliée comme du papier. « Pose-la. Quand il court, entre. Quand il s'arrête devant, ne respire plus. E. »"));
}

function donneDisque(p) {
  p.addTag("m0_disque");
  donne(p, "disque_zero");
  p.sendMessage(T("§4null §8» §7ouvre-le"));
  fx.son(p, "voix_inverse");
}

// ------------------------------------------------------------ directeur
function seconde() {
  const tous = joueurs();
  if (!tous.length) return;
  if (!etat.langue) essaie("langue", () => fixeLangue(tous[0].clientSystemInfo.locale.startsWith("fr") ? "fr" : "en"));
  if (etat.actif) {
    change({ corruption: etat.corruption + (etat.vitesse / 60) });
    const max = etat.fin === "supprime" ? 2 : 7;
    const n = Math.min(max, phasePour(etat.corruption));
    if (n > etat.phase) passePhase(n);
  }
  for (const p of tous) {
    if (special(p)) vecu(p.dimension.id.replace(`${NS}:`, ""));
    memorise(p);
    if (p.isSleeping) dormait.add(p.id);
    else if (dormait.delete(p.id) && etat.actif && world.getTimeOfDay() < 2000) {
      sante.change(p, 45);
      essaie("réveil", () => reveil(p));
    }
    if (!etat.actif || !vivant(p) || special(p)) continue;
    if (etat.phase >= 2 && !p.hasTag("m0_lampe")) donneLampe(p);
    if (etat.phase >= 3 && !p.hasTag("m0_armoire")) donneArmoire(p);
    if (dialogue.ecouteActive() && !p.hasTag("m0_chat")) dialogue.annonce();
    if (etat.phase === 7 && !etat.fin && !p.hasTag("m0_disque")) donneDisque(p);
    if (!prochain.has(p.id)) prochain.set(p.id, system.currentTick + 20 * ecart(p));
    if (system.currentTick < prochain.get(p.id)) continue;
    // un monstre est déjà là : seulement de l'ambiance, pour ne pas noyer la scène
    const e = tire(p, monstres.nombre() > 0 || estElu(p) || cachette.couvert(p));
    prochain.set(p.id, system.currentTick + 20 * ecart(p) * (e?.force === 3 ? 1.7 : e ? 1 : 0.25));
  }
}

/** Délai avant le prochain événement. En groupe serré on espace, un joueur isolé du groupe est visé plus souvent. */
function ecart(p) {
  const n = amis(p).length;
  const groupe = !n ? 1 : isole(p) ? 0.8 : 1 + 0.45 * n;
  return (PHASES[etat.phase].ecart * hasard(0.55, 1.5) * Math.min(groupe, 2.6) * [1, 1, 0.88, 0.72][sante.palier(p)] * (lampe.allumee(p) && nuit() && dehors(p) ? 0.88 : 1)) / Math.sqrt(Math.max(1, etat.vitesse));
}

system.runInterval(() => pret && essaie("seconde", seconde), 20);
system.runInterval(() => pret && essaie("observe", observe.tick), 2);
system.runInterval(() => pret && essaie("habitudes", observe.seconde), 20);
system.runInterval(() => pret && essaie("cachettes", cachette.tick), 4);
system.runInterval(() => pret && essaie("objets", objets.tick), 4);
system.runInterval(() => pret && essaie("nuit rouge", nuitRouge.tick), 20);
system.runInterval(() => pret && essaie("traître", traitre.tick), 20);
system.runInterval(() => pret && essaie("monstres", monstres.tick), 2);
system.runInterval(() => pret && essaie("finale", finale.tick), 10);
system.runInterval(() => pret && essaie("lieux", lieux.tick), 10);
system.runInterval(() => pret && essaie("maison", maison.tick), 10);
system.runInterval(() => pret && essaie("musique", musique.tick), 20);
system.runInterval(() => pret && essaie("santé", sante.tick), 20);
system.runInterval(() => pret && essaie("sursauts", sursauts.tick), 10);
system.runInterval(() => pret && essaie("lampe", lampe.tick), 3);
system.runInterval(() => pret && essaie("visions", visions.tick), 2);
system.runInterval(() => pret && essaie("restauration", () => restaure()), 40);
system.runInterval(() => pret && essaie("sauvegarde", sauve), 100);

// ------------------------------------------------------------ joueurs et créatures
world.afterEvents.playerSpawn.subscribe(({ player: p, initialSpawn }) => essaie("arrivée", () => {
  fx.sansBrouillard(p);
  lieux.ambiance(p);
  if (!initialSpawn) return;
  accueille(p);
  dialogue.retour(p);
  p.onScreenDisplay.resetHudElementsVisibility();
  apres(40, "nettoyage", monstres.nettoie);
  // dès l'arrivée : l'avertissement renvoie à la page Confort de ce livre
  if (!p.hasTag("m0_archive")) apres(100, "archive", () => p.isValid && !p.hasTag("m0_archive") && donneArchive(p));
  if (!etat.actif || etat.phase < 1) return;
  // quelqu'un rejoint une partie déjà hantée
  for (const a of amis(p)) if (etat.phase >= 2) apres(120, "nouveau", () => a.isValid && a.sendMessage(T`§8<> ${p.name} n'était pas prévu.`));
  if (etat.phase >= 2 && chance(0.5)) apres(200, "retour", () => p.isValid && p.sendMessage(T`§8<§k${p.name}§r§8> te revoilà`));
}));

world.afterEvents.playerLeave.subscribe(({ playerId }) => {
  prochain.delete(playerId);
  dormait.delete(playerId);
  fx.oublie(playerId);
  musique.oublie(playerId);
  sante.oublie(playerId);
  lampe.oublie(playerId);
  sursauts.oublie(playerId);
  observe.oublie(playerId);
  cachette.oublie(playerId);
  objets.oublie(playerId);
  dialogue.oublie(playerId);
  visions.dePersonne(playerId);
  if (etat.actif && etat.phase >= 3 && joueurs().length === 1) apres(100, "resté seul", () => joueurs().forEach((p) => p.sendMessage(T("§8<> enfin seuls."))));
});

world.afterEvents.playerDimensionChange.subscribe(({ player, fromDimension }) => {
  visions.dePersonne(player.id);
  if (!fromDimension.id.startsWith(`${NS}:`)) return;
  monstres.effaceTous((c) => c.cible === player.id && !c.boss);
  if (!special(player)) fx.sansBrouillard(player);
});

world.afterEvents.entitySpawn.subscribe(({ entity, cause }) => {
  if (!entity.isValid || !entity.typeId.startsWith(`${NS}:`)) return;
  if (cause === EntityInitializationCause.Loaded) return;
  apres(1, "adoption", () => entity.isValid && !visions.estFantome(entity) && monstres.adopte(entity));
});

world.afterEvents.entityLoad.subscribe(({ entity }) => {
  if (entity.isValid && entity.typeId.startsWith(`${NS}:`)) apres(4, "reste", () => entity.isValid && !monstres.actifs.has(entity.id) && !visions.estFantome(entity) && entity.remove());
});

world.beforeEvents.entityHurt.subscribe((ev) => {
  const e = ev.hurtEntity;
  if (visions.estFantome(e)) {
    ev.cancel = true;
    system.run(() => visions.dissipe(e, "coup_sourd"));
  } else if (e instanceof Player) {
    const d = ev.damageSource?.damagingEntity;
    if (d?.typeId.startsWith(`${NS}:`) && (estElu(e) || (cachette.dedans(e) && !monstres.estBoss(d)))) {
      ev.cancel = true;
      return;
    }
    if (!special(e) || ev.damage < (e.getComponent("minecraft:health")?.currentValue ?? 0)) return;
    ev.cancel = true;
    system.run(() => essaie("recrache", () => lieux.recrache(e)));
  } else if (e.typeId.startsWith(`${NS}:`)) ev.damage *= (e.typeId === `${NS}:null` ? finale.reduction(e) : 1) * objets.force(ev.damageSource.damagingEntity);
});

world.afterEvents.entityHurt.subscribe(({ hurtEntity, damageSource }) => {
  const source = damageSource.damagingEntity;
  if (source instanceof Player && hurtEntity instanceof Player) traitre.coup(source, hurtEntity);
  if (hurtEntity.typeId === "minecraft:player" && source?.isValid && source.typeId.startsWith(`${NS}:`)) {
    monstres.mord(source);
    sante.change(/** @type {Player} */ (hurtEntity), -7);
  }
  if (hurtEntity.isValid && hurtEntity.typeId.startsWith(`${NS}:`)) monstres.touche(hurtEntity, damageSource.damagingEntity);
});

world.afterEvents.entityDie.subscribe(({ deadEntity, damageSource }) => essaie("mort", () => {
  if (deadEntity.typeId === "minecraft:player") {
    if (etat.actif && etat.phase >= 3 && chance(0.6)) world.sendMessage(T("§8<> et un de plus"));
    monstres.effaceTous((c) => c.cible === deadEntity.id && !c.boss);
    visions.dePersonne(deadEntity.id);
    nuitRouge.mort(/** @type {Player} */ (deadEntity));
    sante.change(/** @type {Player} */ (deadEntity), 30);
    return;
  }
  if (!deadEntity.typeId.startsWith(`${NS}:`)) return;
  if (deadEntity.typeId === `${NS}:null`) finale.nullMort(deadEntity);
  if (damageSource.damagingEntity instanceof Player && damageSource.damagingEntity.dimension.id !== DIM_ZERO && deadEntity.typeId !== `${NS}:entite_422` && chance(0.45)) donneFragment(damageSource.damagingEntity);
}));

// ------------------------------------------------------------ objets et bruit
world.afterEvents.itemUse.subscribe(({ source: p, itemStack }) => essaie("objet", () => {
  if (objets.utilise(p, itemStack.typeId)) return;
  switch (itemStack.typeId) {
    case `${NS}:archive`:
      archive(p);
      break;
    case `${NS}:fragment`:
      if (litFragment(p)) objets.retireUn(p);
      break;
    case `${NS}:veilleuse`:
      veilleuse(p);
      break;
    case `${NS}:lampe`:
      lampe.utilise(p);
      break;
    case `${NS}:pile`:
      lampe.utilisePile(p);
      break;
    case `${NS}:disque_zero`:
      if (estElu(p)) finale.pouvoir(p);
      else if (etat.fin === "libere") p.sendMessage(T("§7Le disque est vierge. Il n'y a plus personne dessus."));
      else if (p.dimension.id !== DIM_ZERO) finale.ouvre(p);
      break;
  }
}));

world.afterEvents.itemCompleteUse.subscribe(({ source, itemStack }) => essaie("repas", () => sante.mange(source, itemStack.typeId)));

const recharge = new Map();
function veilleuse(p) {
  const reste = (recharge.get(p.id) ?? 0) - system.currentTick;
  if (reste > 0) {
    fx.barre(p, T`§7La veilleuse se rallume… §f${Math.ceil(reste / 20)} s`);
    return;
  }
  recharge.set(p.id, system.currentTick + 120 * 20);
  p.startItemCooldown(`${NS}_veilleuse`, 120 * 20);
  fx.sansBrouillard(p);
  visions.dePersonne(p.id);
  sante.change(p, 18);
  fx.son(p, "cloche", { pitch: 1.6, volume: 0.6 });
  p.addEffect("minecraft:night_vision", 200, { showParticles: false });
  const revele = traitre.revele(p);
  const recule = monstres.repousse(p, 16);
  if (!revele) fx.barre(p, recule ? T("§fQuelque chose recule.") : T("§7Rien ne bouge. Rien que tu puisses voir."));
}

world.afterEvents.playerBreakBlock.subscribe(({ player, block, brokenBlockPermutation }) => {
  monstres.faitDuBruit(player, 22);
  essaie("sursaut", () => sursauts.minage(player, block.location));
  essaie("traître", () => traitre.torche(player, brokenBlockPermutation.type.id));
  essaie("habitude", () => observe.casse(player, brokenBlockPermutation.type.id));
  if (player.dimension.id === DIM_ZERO && brokenBlockPermutation.type.id === `${NS}:noyau`) essaie("noyau", () => finale.noyauBrise(player, block.location));
});
world.afterEvents.playerPlaceBlock.subscribe(({ player, block }) => {
  monstres.faitDuBruit(player, 14);
  essaie("foyer", () => maison.retientFoyer(player, block));
});
world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
  if (pret && ev.isFirstEvent && essaie("coffre", () => sursauts.coffre(ev.player, ev.block))) ev.cancel = true;
});
world.afterEvents.playerInteractWithBlock.subscribe(({ player, block, isFirstEvent }) => {
  if (!pret || !isFirstEvent) return;
  essaie("habitude", () => observe.ouvre(player, block));
  essaie("porte", () => sursauts.porte(player, block));
});
world.afterEvents.playerSwingStart.subscribe(({ player }) => { if (pret) observe.frappe(player); });
// le chat, transmis par le pack « MONDE 0 - Chat de null »
system.afterEvents.scriptEventReceive.subscribe(({ id, message }) => essaie("chat", () => {
  if (id === `${NS}:pont`) return dialogue.present();
  if (id !== `${NS}:chat`) return;
  dialogue.present();
  const m = JSON.parse(message);
  const p = joueurs().find((j) => j.id === m.id);
  if (p) dialogue.ecoute(p, String(m.t));
}), { namespaces: [NS] });

// pendant la nuit rouge, personne ne dort
world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
  if (!nuitRouge.enCours() || !/bed$/.test(ev.block.typeId)) return;
  ev.cancel = true;
  const { player } = ev;
  system.run(() => player.isValid && fx.barre(player, T("§4la lune te regarde")));
});
// dormir dans la copie déplacerait le vrai point de réapparition ; le reste donnerait des objets gratuits
world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
  if (ev.player.dimension.id !== DIM_MAISON || !/bed$|composter|cauldron|bee|respawn_anchor|jukebox|berr/.test(ev.block.typeId)) return;
  ev.cancel = true;
  const { player } = ev;
  system.run(() => player.isValid && fx.barre(player, T("§8il est encore chaud")));
});
// rien ne se casse dans la copie : sinon elle servirait à dupliquer les blocs de la vraie base
world.beforeEvents.playerBreakBlock.subscribe((ev) => {
  if (ev.player.dimension.id !== DIM_MAISON) return;
  ev.cancel = true;
  const { player } = ev;
  system.run(() => player.isValid && fx.barre(player, T("§8ce n'est pas à toi")));
});
