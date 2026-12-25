import { ItemStack, WeatherType, world } from "@minecraft/server";
import { MessageFormData } from "@minecraft/server-ui";
import { CHUCHOTEMENTS, ERREURS } from "./lore.js";
import { blocTemporaire, change, etat } from "./etat.js";
import * as fx from "./effets.js";
import { eteint, fait, melangeBarre, taches } from "./monstres.js";
import { batit, panneau } from "./structures.js";
import { tombe } from "./lieux.js";
import * as maison from "./maison.js";
import * as traitre from "./traitre.js";
import * as dialogue from "./dialogue.js";
import * as nuitRouge from "./nuit.js";
import {
  amis, apres, bloc, chance, choix, dehors, directionH, dist, endroit, entier, essaie, fois, hasard, joueurs, NS, isole, nuit, plancher, plus, solo, sousTerre, special, vivant,
} from "./util.js";
import { T } from "./langue.js";

const chuchote = () => T(choix(CHUCHOTEMENTS[Math.min(CHUCHOTEMENTS.length - 1, entier(0, Math.floor(etat.phase / 1.6)))]));

function cherche(p, r, test) {
  const o = plancher(p.location);
  const trouves = [];
  for (let y = -3; y <= 4; y++) for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) {
    const b = bloc(p.dimension, { x: o.x + x, y: o.y + y, z: o.z + z });
    if (b && test(b)) trouves.push(b);
  }
  return trouves;
}

function basculePorte(b) {
  const ouvert = b.permutation.getState("open_bit");
  b.setPermutation(b.permutation.withState("open_bit", !ouvert));
  return !ouvert;
}
const estPorte = (b) => /_door$|trapdoor$|fence_gate$/.test(b.typeId) && !/iron/.test(b.typeId) && b.permutation.getState("upper_block_bit") !== true;

const historique = new Map();
/** Garde les positions récentes, pour le « retour arrière » façon lag. */
export function memorise(p) {
  const h = historique.get(p.id) ?? [];
  h.push({ ...p.location, d: p.dimension.id, sol: p.isOnGround });
  if (h.length > 8) h.shift();
  historique.set(p.id, h);
}

/** Un ami présent dans la même dimension, ou undefined en solo. */
const ami = (p, min = 0, max = 1e9) => choix(amis(p).filter((a) => vivant(a) && a.dimension.id === p.dimension.id && dist(a.location, p.location) >= min && dist(a.location, p.location) <= max));
const seul = () => solo();
const attaquer = (type) => (p) => !!fait(type, p);

/**
 * id, phase mini, poids, intensité (1 discret, 2 marquant, 3 danger), condition, action.
 * L'action renvoie false si elle n'a rien pu faire : le directeur en choisit alors une autre.
 */
/** @type {any[][]} */
const LISTE = [
  // ---------------- Phase 0 : presque rien
  ["coup_lointain", 0, 10, 1, null, (p) => { fx.son(p, "coup_sourd", { ou: plus(p.location, { x: hasard(-22, 22), y: -8, z: hasard(-22, 22) }), volume: 0.6 }); }],
  ["pas_derriere", 0, 9, 1, (p) => p.isOnGround, (p) => { fx.pas(p, entier(2, 4), 8); }],
  ["betes_figees", 0, 7, 1, dehors, (p) => {
    const betes = p.dimension.getEntities({ location: p.location, maxDistance: 26, families: ["animal"] });
    if (!betes.length) return false;
    for (let i = 0; i < 40; i++) apres(i * 4, "bêtes", () => p.isValid && betes.forEach((b) => b.isValid && b.lookAt(p.getHeadLocation())));
  }],
  ["silence", 0, 6, 1, null, (p) => { world.stopMusic(); fx.son(p, "silence_coupe", { volume: 0.5 }); }],

  // ---------------- Phase 1 : présence
  ["drone_1", 1, 9, 1, null, (p) => { fx.son(p, "drone_1", { volume: 0.7 }); }],
  ["porte_seule", 1, 10, 1, null, (p) => {
    const portes = cherche(p, 9, estPorte);
    if (!portes.length) return false;
    const b = choix(portes);
    const ouverte = basculePorte(b);
    fx.sonMonde(p.dimension, ouverte ? "random.door_open" : "random.door_close", b.location, { pitch: 0.75 });
    fx.sonMonde(p.dimension, "grincement", b.location);
  }],
  ["torche_morte", 1, 10, 1, null, (p) => eteint(p.dimension, p.location, 10, 1) > 0],
  ["toc_mur", 1, 10, 1, null, (p) => { fx.son(p, "toc_mur", { ou: fx.derriere(p, 6) }); }],
  ["grondement", 1, 9, 1, null, (p) => { fx.son(p, "grondement", { ou: plus(p.location, { x: 0, y: -14, z: 0 }) }); fx.secousse(p, 0.08, 3); }],
  ["herobrine", 1, 8, 2, dehors, attaquer("herobrine")],
  ["message_vide", 1, 6, 1, null, (p) => { p.sendMessage("<> " + chuchote().replaceAll(T("{nom}"), p.name)); }],
  ["faux_arrivant", 1, 6, 1, seul, (p) => {
    p.sendMessage(T("§eElias a rejoint la partie"));
    apres(entier(60, 200), "faux départ", () => p.isValid && p.sendMessage(chance(0.5) ? T("§eElias a quitté la partie") : T("§eElias a quitté la partie§r\n§eElias a quitté la partie")));
  }],
  ["souffle", 1, 8, 1, null, (p) => { fx.son(p, "respiration", { ou: fx.derriere(p, 2), volume: 0.7 }); }],
  ["murmures", 1, 8, 1, null, (p) => { fx.son(p, "murmures", { ou: fx.derriere(p, 4) }); }],
  ["croix", 1, 5, 1, dehors, (p) => batit("croix", p)],
  ["cabane", 1, 9, 1, dehors, (p) => batit("cabane", p)],
  ["minage_voisin", 1, 7, 1, sousTerre, (p) => {
    const l = plus(p.location, { x: hasard(-9, 9), y: hasard(-3, 3), z: hasard(-9, 9) });
    for (let i = 0; i < entier(5, 9); i++) apres(1 + i * 7, "minage", () => p.isValid && fx.son(p, "dig.stone", { ou: l, volume: 0.9, pitch: 0.7 }));
    apres(80, "minage", () => p.isValid && fx.son(p, "coup_sourd", { ou: l, volume: 0.6 }));
  }],

  ["craquements", 1, 7, 1, null, (p) => { fx.son(p, "os", { ou: fx.derriere(p, 7), volume: 0.7 }); }],
  ["berceuse", 1, 6, 1, () => nuit(), (p) => { fx.son(p, "berceuse", { ou: plus(p.location, { x: hasard(-14, 14), y: -4, z: hasard(-14, 14) }) }); }],
  ["compteur", 1, 7, 1, seul, (p) => { fx.barre(p, T("§7Joueurs connectés : §f2§7/1")); fx.son(p, "coup_sourd", { volume: 0.4 }); }],

  // ---------------- Phase 2 : observation
  ["telephone", 2, 7, 1, null, (p) => {
    const l = plus(p.location, { x: hasard(-18, 18), y: -10, z: hasard(-18, 18) });
    fx.son(p, "telephone", { ou: l });
    apres(150, "téléphone", () => p.isValid && fx.son(p, "murmures", { ou: l }));
  }],
  ["cri_loin", 2, 8, 1, null, (p) => { fx.son(p, "cri_loin", { ou: plus(p.location, fois(directionH(p), -45)) }); }],
  ["ton_message", 2, 7, 1, seul, (p) => {
    p.sendMessage(`<${p.name}> ${choix([T("il y a quelqu'un ?"), T("je suis encore là"), T("pourquoi j'ai écrit ça")])}`);
    apres(70, "réponse", () => p.isValid && p.sendMessage(T("<> oui")));
  }],
  ["faux_progres", 2, 6, 1, null, (p) => { p.sendMessage(T`${p.name} a obtenu le progrès §a[${choix([T("Il t'a vu"), T("Tu n'es pas seul"), T("Dormir une dernière fois"), T("Mauvais monde")])}]`); fx.son(p, "random.levelup", { pitch: 0.4 }); }],
  ["ami_menteur", 2, 9, 1, null, (p) => {
    const a = ami(p);
    if (!a) return false;
    p.sendMessage(`<${a.name}> ${choix([T("ne te retourne pas"), T("c'est toi derrière moi ?"), T("j'ai pas écrit ça"), T("pose ton épée"), T("on est combien là")])}`);
  }],
  ["drone_2", 2, 8, 1, null, (p) => { fx.son(p, "drone_2", { volume: 0.8 }); }],
  ["panneau", 2, 9, 1, null, (p) => {
    if (!etat.structures) return false;
    const l = endroit(p, { min: 5, max: 14, cote: "derriere", cache: true, portee: 5 });
    if (!l || !bloc(p.dimension, l)?.isAir) return false;
    panneau(p, l);
    fx.son(p, "dig.wood", { ou: l, pitch: 0.8 });
  }],
  ["tunnel", 2, 5, 1, dehors, (p) => batit("tunnel", p)],
  ["vache", 2, 8, 2, (p) => dehors(p) && !nuit(), attaquer("vache_creuse")],
  ["employe_303", 2, 8, 2, null, attaquer("entite_303")],
  ["brume", 2, 8, 1, dehors, (p) => { fx.brouillard(p, "brume", entier(50, 100)); fx.son(p, "infra", { volume: 0.7 }); }],
  ["cloche", 2, 6, 1, null, (p) => {
    const l = plus(p.location, fois(directionH(p), 40));
    for (let i = 0; i < 3; i++) apres(1 + i * 70, "cloche", () => p.isValid && fx.son(p, "cloche", { ou: l }));
  }],
  ["mort_ancienne", 2, 6, 1, null, (p) => { p.sendMessage(choix([T`${p.name} est mort`, T`${p.name} a été oublié`, T("Elias a suffoqué dans un mur"), T`${p.name} est tombé hors du monde`])); }],
  ["coffre_grince", 2, 7, 1, null, (p) => {
    const c = cherche(p, 9, (b) => /chest$|barrel$/.test(b.typeId));
    if (!c.length) return false;
    fx.sonMonde(p.dimension, "random.chestopen", choix(c).location, { pitch: 0.7 });
    apres(40, "coffre", () => fx.sonMonde(p.dimension, "random.chestclosed", choix(c).location, { pitch: 0.6 }));
  }],
  ["erreur_script", 2, 8, 1, null, (p) => { p.sendMessage("§c" + fx.remplit(T(choix(ERREURS)), p)); fx.son(p, "statique", { volume: 0.35 }); }],
  ["orage", 2, 5, 1, dehors, (p) => {
    p.dimension.setWeather(WeatherType.Thunder, 20 * 90);
    fx.son(p, "corne", { ou: plus(p.location, fois(directionH(p), 60)), volume: 0.8 });
  }],

  // ---------------- Phase 3 : contact
  ["copie", 3, 9, 3, null, attaquer("copie")],
  ["enfant", 3, 9, 2, (p) => nuit() || sousTerre(p), attaquer("enfant")],
  ["deconnexion", 3, 6, 2, null, (p) => {
    fx.son(p, "erreur");
    fx.cacheInterface(p, 3);
    const f = new MessageFormData().title(T("Déconnecté du serveur")).body(choix([
      T`Code d'erreur : 303\n\n${p.name} est déjà connecté à ce monde.`, T("Le monde a été supprimé le 18/12/2009.\n\nVoulez-vous continuer à y jouer ?"), T`Erreur interne :\njava.lang.NullPointerException: ${p.name}`]))
      .button1(T("Rester")).button2(T("Rester"));
    f.show(p).then(() => p.isValid && p.sendMessage(T("§8bon choix")), () => {});
  }],
  ["battement", 3, 9, 1, null, (p) => { fx.son(p, "battement_long"); }],
  ["pas_course", 3, 9, 2, (p) => p.isOnGround, (p) => {
    fx.pas(p, 9, 16, 5);
    apres(48, "pas course", () => p.isValid && fx.son(p, "respiration", { ou: fx.derriere(p, 1), volume: 1 }));
  }],
  ["tombe", 3, 6, 1, dehors, (p) => batit("tombe", p)],
  ["ton_nom", 3, 7, 1, null, (p) => {
    fx.son(p, "voix_inverse");
    apres(40, "nom", () => p.isValid && fx.titre(p, "§8" + fx.corrompt(p.name, 0.4), { entree: 20, tenir: 20, sortie: 30 }));
  }],
  ["arbres_nus", 3, 6, 1, dehors, (p) => {
    const f = cherche(p, 9, (b) => /leaves/.test(b.typeId)).slice(0, 60);
    if (f.length < 8 || !etat.blocs) return false;
    f.forEach((b) => blocTemporaire(p.dimension, b.location, "minecraft:air", 240));
    fx.son(p, "infra");
  }],
  ["drone_3", 3, 8, 1, null, (p) => { fx.son(p, "drone_3"); }],

  ["smile_dog", 3, 9, 2, (p) => nuit() || !dehors(p), attaquer("smile_dog")],
  ["silhouette", 3, 8, 2, null, (p) => {
    // une image trop brève pour être sûr de l'avoir vue
    const l = endroit(p, { min: 9, max: 16, cote: "devant", portee: 6 });
    if (!l) return false;
    const c = fait("herobrine", p);
    if (!c) return false;
    c.e.tryTeleport(l, { facingLocation: p.location });
    apres(9, "silhouette", () => c.e.isValid && !c.fin && (fx.fumee(p.dimension, l), c.e.remove()));
    fx.son(p, "coup_sourd", { volume: 0.7 });
  }],
  ["oreille", 3, 8, 1, null, (p) => { fx.son(p, "oreille", { ou: fx.derriere(p, 0.8) }); }],
  ["tambours", 3, 7, 1, null, (p) => { fx.son(p, "tambours", { ou: plus(p.location, { x: hasard(-30, 30), y: -16, z: hasard(-30, 30) }) }); }],
  ["ami_parti", 3, 9, 2, null, (p) => {
    const a = ami(p, 12);
    if (!a) return false;
    p.sendMessage(T`§e${a.name} a quitté la partie`);
    fx.son(p, "silence_coupe");
    apres(entier(140, 260), "ami", () => p.isValid && p.sendMessage(T`<${a.isValid ? a.name : "?"}> t'es où ?`));
  }],
  ["un_de_trop", 3, 7, 1, null, (p) => {
    const a = ami(p);
    if (!a) return false;
    const n = joueurs().length;
    for (const j of joueurs()) j.sendMessage(T`§8<> vous êtes ${n + 1}. un seul ne s'en est pas rendu compte.`);
    [p, a].forEach((j) => fx.son(j, "infra"));
  }],
  ["dernier_joueur", 3, 7, 1, seul, (p) => { fx.titre(p, T("§8dernier joueur en ligne"), { entree: 30, tenir: 40, sortie: 40 }); fx.son(p, "couche_3", { volume: 0.6 }); }],

  // ---------------- Phase 4 : intrusion
  ["noclip", 4, 7, 2, (p) => p.isOnGround, (p) => tombe(p)],
  ["rake", 4, 9, 3, (p) => nuit() || sousTerre(p), attaquer("rake")],
  ["griffures", 4, 8, 2, (p) => !dehors(p), (p) => {
    for (let i = 0; i < 3; i++) apres(1 + i * 34, "griffures", () => p.isValid && fx.son(p, "griffes", { ou: fx.derriere(p, 6 - i * 2), pitch: 0.8 }));
  }],
  ["ami_mort", 4, 8, 2, null, (p) => {
    const a = ami(p, 16);
    if (!a) return false;
    p.sendMessage(`${a.name} ${choix([T("a été tué par null"), T("a été effacé"), T("est tombé hors du monde")])}`);
    fx.son(p, "cri_loin", { ou: a.location });
  }],
  ["compte_a_rebours", 4, 7, 2, null, (p) => {
    for (let i = 10; i >= 0; i--) apres(1 + (10 - i) * 20, "rebours", () => {
      if (!p.isValid) return;
      fx.barre(p, i ? `§4${i}` : T("§8retourne-toi"));
      fx.son(p, i ? "battement" : "respiration", { ou: i ? p.location : fx.derriere(p, 1) });
    });
  }],
  ["rampant", 4, 10, 3, (p) => sousTerre(p) || nuit(), attaquer("rampant")],
  ["ecouteur", 4, 8, 3, (p) => sousTerre(p) || nuit(), attaquer("ecouteur")],
  ["coupure", 4, 8, 2, null, (p) => {
    fx.son(p, "silence_coupe");
    apres(30, "coupure", () => {
      if (!p.isValid) return;
      fx.fondu(p, 3.2, { entree: 0, sortie: 0.2 });
      fx.son(p, "respiration", { ou: fx.derriere(p, 1) });
      fx.pas(p, 5, 6, 10);
      apres(70, "retour lumière", () => p.isValid && fx.son(p, "coup_sourd"));
    });
  }],
  ["maison_visitee", 4, 9, 2, (p) => !dehors(p) && !sousTerre(p), (p) => {
    const portes = cherche(p, 10, estPorte);
    if (!portes.length) return false;
    fx.sonMonde(p.dimension, "toc_mur", portes[0].location);
    apres(90, "visite", () => {
      if (!p.isValid) return;
      portes.forEach((b) => b.isValid && b.permutation.getState("open_bit") === false && basculePorte(b));
      fx.sonMonde(p.dimension, "grincement", portes[0].location);
      eteint(p.dimension, p.location, 10, 4);
      apres(30, "visite", () => p.isValid && fx.son(p, "respiration", { ou: portes[0].location }));
    });
  }],
  ["porte_isolee", 4, 5, 1, dehors, (p) => batit("porte", p)],
  ["plafond", 4, 8, 1, (p) => !dehors(p), (p) => { for (let i = 0; i < 7; i++) apres(1 + i * 11, "plafond", () => p.isValid && fx.son(p, "coup_sourd", { ou: plus(p.location, { x: i - 3, y: 5, z: 1 }), volume: 0.8 })); }],
  ["visage", 4, 7, 3, null, (p) => { fx.son(p, "montee", { volume: 0.8 }); apres(140, "visage", () => p.isValid && fx.sursaut(p, choix(["dormeur", "copie", "enfant", "rampant"]))); }],

  // ---------------- Phase 5 : corruption
  ["erreur_404", 5, 10, 3, null, attaquer("erreur_404")],
  ["sourire", 5, 10, 3, (p) => p.dimension.getLightLevel(plancher(p.getHeadLocation())) <= 6, attaquer("sourire")],
  ["secteur", 5, 9, 1, null, (p) => { fx.son(p, "glitch"); return taches(p.dimension, p.location, 9, choix([`${NS}:bloc_corrompu`, `${NS}:bloc_statique`]), 300, 22) > 0; }],
  ["retour_arriere", 5, 8, 2, (p) => p.isOnGround, (p) => {
    const h = (historique.get(p.id) ?? []).find((l) => l.sol && l.d === p.dimension.id && dist(l, p.location) > 3 && dist(l, p.location) < 40);
    if (!h || !p.tryTeleport({ x: h.x, y: h.y, z: h.z }, { checkForBlocks: true })) return false;
    fx.son(p, "glitch");
    if (fx.flashs(p)) fx.image(p, "statique", 3);
  }],
  ["gravite", 5, 6, 2, (p) => p.isOnGround, (p) => { p.addEffect("minecraft:levitation", 24, { showParticles: false }); p.addEffect("minecraft:slow_falling", 120, { showParticles: false }); fx.son(p, "infra"); }],
  ["barre_melangee", 5, 6, 1, null, (p) => { melangeBarre(p); melangeBarre(p); fx.son(p, "statique", { volume: 0.5 }); }],
  ["neige_ecran", 5, 7, 2, null, (p) => {
    fx.brouillard(p, "statique", 9);
    fx.son(p, "statique");
    if (fx.flashs(p)) for (let i = 0; i < 3; i++) apres(6 + i * 16, "neige", () => p.isValid && fx.image(p, i === 2 ? "null" : "statique", 4));
  }],
  ["monolithe", 5, 5, 1, dehors, (p) => batit("monolithe", p)],

  ["maison", 5, 6, 2, (p) => p.isOnGround && !!maison.foyer(p), (p) => {
    if (!maison.entre(p)) return false;
    fx.son(p, "voix_inverse");
  }],
  ["glas", 5, 9, 3, dehors, attaquer("glas")],
  ["glas_loin", 5, 7, 1, dehors, (p) => { fx.son(p, "glas", { ou: plus(p.location, fois(directionH(p), -90)), pitch: 0.85 }); }],
  ["radio", 5, 7, 1, null, (p) => {
    fx.son(p, "radio");
    apres(110, "radio", () => p.isValid && p.sendMessage(`§8[radio] …${choix(["Jonas", "Inès", "Paul", "Léna"])}… Mara… Elias… §7${p.name}…`));
  }],
  ["echange", 5, 7, 2, (p) => p.isOnGround, (p) => {
    const a = ami(p, 6, 70);
    if (!a || !a.isOnGround || special(a)) return false;
    const [x, y] = [{ ...p.location }, { ...a.location }];
    p.teleport(y);
    a.teleport(x);
    [p, a].forEach((j) => { fx.fondu(j, 0.15, { entree: 0, sortie: 0.5 }); fx.son(j, "glitch"); });
  }],
  ["ami_faux", 5, 8, 2, null, (p) => {
    const a = ami(p, 0, 14);
    if (!a) return false;
    p.sendMessage(T`§8<> ce n'est pas ${a.name}.`);
    a.sendMessage(T`§8<> ${p.name} vient de lire quelque chose sur toi.`);
    fx.son(p, "voix_inverse");
  }],

  // ---------------- Phase 6 : effacement
  ["entite_422", 6, 9, 3, null, attaquer("entite_422")],
  ["alarme", 6, 6, 2, null, (p) => { fx.son(p, "alarme"); fx.brouillard(p, "sang", 8); apres(120, "alarme", () => p.isValid && fx.son(p, "impact")); }],
  ["encercle", 6, 6, 2, dehors, (p) => {
    const l = [0, 1, 2, 3].map(() => fait("herobrine", p)).filter(Boolean);
    apres(60, "encerclé", () => { fx.son(p, "silence_coupe"); l.forEach((c) => c.e.isValid && c.e.remove()); });
    return l.length > 1;
  }],
  ["homme_blanc", 6, 11, 3, null, attaquer("homme_blanc")],
  ["colosse", 6, 9, 2, dehors, attaquer("geant")],
  ["ciel_rouge", 6, 7, 2, dehors, (p) => { fx.brouillard(p, "sang", 80); fx.son(p, "corne"); fx.son(p, "drone_3"); }],
  ["heures_manquantes", 6, 5, 2, () => joueurs().length === 1, (p) => {
    fx.son(p, "silence_coupe");
    apres(32, "heures", () => {
      if (!p.isValid) return;
      fx.fondu(p, 1.6, { entree: 0, sortie: 1 });
      world.setTimeOfDay(18000);
      p.sendMessage(T("§8[World] 7 heures n'ont pas été enregistrées."));
    });
  }],
  ["page_blanche", 6, 7, 2, dehors, (p) => { fx.brouillard(p, "blanc", 14); fx.son(p, "infra"); fx.cacheInterface(p, 14); apres(200, "page blanche", () => p.isValid && fx.pas(p, 6, 9)); }],

  ["traitre", 4, 6, 2, (p) => amis(p).some((a) => vivant(a) && !special(a)), (p) => traitre.commence(p)],
  ["nuit_rouge", 4, 9, 3, (p) => nuit() && world.getTimeOfDay() < 16500 && p.dimension.id === "minecraft:overworld", () => nuitRouge.commence()],

  ["null_question", 3, 7, 1, () => dialogue.relie() && dialogue.ecouteActive(), (p) => dialogue.interroge(p)],
  ["null_repete", 3, 7, 1, (p) => dialogue.aParle(p), (p) => dialogue.repete(p)],

  // ---------------- Phase 7 : null
  ["null", 7, 12, 3, () => !etat.fin, attaquer("null")],
  ["convergence", 7, 6, 3, () => !etat.fin, (p) => ["copie", "rampant", "erreur_404"].map((t) => fait(t, p)).some(Boolean)],
  ["appel", 7, 8, 1, () => !etat.fin, (p) => { fx.son(p, "voix_inverse"); fx.titre(p, "§4null", { sous: T("§8ouvre le disque"), tenir: 40, entree: 10, sortie: 30 }); }],
];


export const EVENEMENTS = LISTE.map(([id, phase, poids, force, condition, action]) => ({ id, phase, poids, force, condition, action }));
const PAR_ID = new Map(EVENEMENTS.map((e) => /** @type {[string, any]} */ ([e.id, e])));

/** Première apparition garantie de chaque créature, dans l'ordre, dès que sa phase est atteinte. */
export const PRESENTATIONS = ["herobrine", "vache", "employe_303", "copie", "enfant", "smile_dog", "rampant", "ecouteur", "rake", "noclip", "erreur_404", "sourire", "glas", "maison", "traitre", "nuit_rouge", "homme_blanc", "colosse", "entite_422", "null"];

export function lance(id, p, force = false) {
  const e = PAR_ID.get(id);
  if (!e || !vivant(p)) return false;
  if (!force && e.condition && !essaie(`condition ${id}`, () => e.condition(p))) return false;
  if (essaie(`événement ${id}`, () => e.action(p) !== false) !== true) return false;
  change({ recents: [...etat.recents, id].slice(-8) });
  return true;
}

/** Choisit et joue un événement adapté. `calme` interdit les événements dangereux. */
const BAVARDS = new Set(["message_vide", "ton_message", "ami_menteur", "ami_parti", "un_de_trop", "ami_faux", "null_question", "null_repete"]);
export function tire(p, calme) {
  const attendus = calme ? [] : PRESENTATIONS.filter((id) => PAR_ID.get(id).phase <= etat.phase && !etat.presentes.includes(id));
  if (attendus.length && chance(attendus.length > 1 ? 0.9 : 0.6)) {
    // si le premier ne peut pas venir ici (il lui faut la nuit, une grotte…), on tente le suivant
    const id = attendus.find((x) => lance(x, p));
    if (id) {
      change({ presentes: [...etat.presentes, id] });
      return PAR_ID.get(id);
    }
  }
  // en pleine conversation avec null, rien d'autre n'écrit dans le chat : ça passerait pour une réponse à côté
  const parle = dialogue.enConversation(p);
  let reste = EVENEMENTS.filter((e) => !(parle && BAVARDS.has(e.id)) && e.phase <= etat.phase && !etat.recents.includes(e.id) && !(calme && e.force > 1));
  for (let essai = 0; essai < 10 && reste.length; essai++) {
    const poids = (e) => e.poids * (e.force === 3 && amis(p).length && isole(p) ? 1.6 : 1) * (e.phase === etat.phase ? 2 : 1) * (etat.phase - e.phase > 3 && e.force === 1 ? 0.6 : 1);
    let r = Math.random() * reste.reduce((s, e) => s + poids(e), 0);
    const e = reste.find((x) => (r -= poids(x)) <= 0) ?? reste[0];
    if (lance(e.id, p)) return e;
    reste = reste.filter((x) => x !== e);
  }
  return undefined;
}

export function donneFragment(p, n = 1) {
  p.dimension.spawnItem(new ItemStack(`${NS}:fragment`, n), plus(p.location, { x: 0, y: 0.5, z: 0 }));
}

/** Au réveil : la Dormeuse, ou un détail qui a changé pendant la nuit. */
export function reveil(p) {
  if (etat.phase < 2) return;
  // le meilleur moment : on croit se réveiller chez soi
  if (etat.phase >= 5 && chance(etat.maison ? 0.12 : 0.6) && maison.entre(p, true)) return;
  if (etat.phase >= 4 && (!etat.vus.includes("dormeur") || chance(0.3))) {
    fx.fondu(p, 1, { entree: 0, sortie: 1.5 });
    apres(15, "dormeuse", () => vivant(p) && fait("dormeur", p));
    return;
  }
  if (chance(0.5)) {
    const l = endroit(p, { min: 1.5, max: 5, portee: 2 });
    if (l && etat.structures && bloc(p.dimension, l)?.isAir) panneau(p, l, choix([T("TU PARLES\nEN DORMANT"), T("J'AI COMPTÉ\nTES RESPIRATIONS"), T`BONNE NUIT\n${p.name}`]));
  }
  if (chance(0.35)) donneFragment(p);
}
