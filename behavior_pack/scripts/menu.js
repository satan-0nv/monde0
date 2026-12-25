import { habitude } from "./observe.js";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { CommandPermissionLevel } from "@minecraft/server";
import { change, etat, fixeLangue, phasePour, remiseAZero, restaure, VITESSES } from "./etat.js";
import { MONSTRES, PHENOMENES, PAGES, PHASES } from "./lore.js";
import { effaceTous } from "./monstres.js";
import * as fx from "./effets.js";
import { joueurs } from "./util.js";
import { fixe, nomme } from "./sante.js";
import { dissipeTous } from "./hallucinations.js";
import { avertit } from "./confort.js";
import { estAnglais, T } from "./langue.js";

const erreur = (e) => console.warn(`[MONDE 0] menu : ${e}`);
const admin = (p) => p.commandPermissionLevel >= CommandPermissionLevel.GameDirectors;

export function lisPage(p, i, retour = false) {
  const g = PAGES[i];
  fx.son(p, "item.book.page_turn", { pitch: 0.8 });
  new ActionFormData().title(T(g.titre)).body(`${T(g.texte)}\n\n`).button(retour ? T("Retour") : T("Fermer")).show(p).then((r) => { if (retour && !r.canceled) pages(p); }).catch(erreur);
}

/** Lire un fragment dévoile la page suivante, si le monde est assez abîmé pour la montrer. */
export function litFragment(p) {
  const i = etat.pages;
  if (i >= PAGES.length) {
    p.sendMessage(T("§7Tu connais déjà cette page. L'encre est encore humide."));
    return false;
  }
  if (PAGES[i].phase > etat.phase) {
    p.sendMessage(T("§7La page est blanche. §8§oPas encore."));
    return false;
  }
  change({ pages: i + 1 });
  p.sendMessage(T`§7Page ajoutée à l'Archive §8(${i + 1}/${PAGES.length})`);
  lisPage(p, i);
  return true;
}

function pages(p) {
  const f = new ActionFormData().title(T("Pages d'Elias")).body(etat.pages ? "" : T("§7Aucune page. Utilise une §fPage arrachée§7 pour la lire."));
  for (let i = 0; i < etat.pages; i++) f.button(T(PAGES[i].titre));
  f.button(T("Retour")).show(p).then((r) => {
    if (r.canceled || r.selection === undefined) return;
    if (r.selection === etat.pages) archive(p);
    else lisPage(p, r.selection, true);
  }).catch(erreur);
}

function bestiaire(p) {
  const f = new ActionFormData().title(T("Ce que tu as vu"));
  for (const [id, m] of Object.entries(MONSTRES)) {
    const vu = etat.vus.includes(id);
    f.header(vu ? T(m.nom) : "§8???").label(vu ? `§7${T(m.note)}` : T("§8Pas encore.")).divider();
  }
  f.header(T("§cCe que tu as vécu")).divider();
  for (const [id, m] of Object.entries(PHENOMENES)) {
    const vu = etat.vecus.includes(id);
    f.header(vu ? T(m.nom) : "§8???").label(vu ? `§7${T(m.note)}` : T("§8Pas encore.")).divider();
  }
  f.button(T("Retour")).show(p).then((r) => { if (!r.canceled) archive(p); }).catch(erreur);
}

const OBJETS = [
  ["Armoire", "Entre dedans quand on te chasse. Accroupis-toi pour ne plus respirer.", "8 planches autour d'1 lingot de fer"],
  ["Talkie-walkie", "Où est l'autre, et dans quel état. Méfie-toi de qui répond.", "3 rangées : cuivre à gauche / fer, redstone, fer / 3 fers"],
  ["Détecteur", "Bipe de plus en plus vite à l'approche. Un esprit abîmé lit n'importe quoi.", "3 rangées : cuivre, vide, cuivre / fer, redstone, fer / fer au centre"],
  ["Calmants x2", "Rend 35 d'esprit. Deux d'affilée, et les murs bougent.", "En colonne : sucre, coquelicot, papier"],
  ["Sel consacré x2", "Un cercle où rien n'entre, 40 secondes. Pas lui.", "3 poudres d'os, 1 pépite d'or dessous au centre"],
  ["Boîte à musique", "Ils l'écoutent 18 secondes. Pars.", "2 rangées : planche, fer, planche / planche, redstone, planche"],
  ["Lame d'Elias", "Frappe une fois et demie plus fort ce qui n'aurait pas dû exister.", "En colonne : diamant, épée en fer, obsidienne"],
];
function objets(p) {
  new ActionFormData().title(T("Objets")).body(`${OBJETS.map(([nom, usage, craft]) => `§f${T(nom)}\n§7${T(usage)}\n§8${T(craft)}`).join("\n\n")}\n\n`)
    .button(T("Retour")).show(p).then((r) => { if (!r.canceled) archive(p); }).catch(erreur);
}

const note = (p) => {
  const h = habitude(p);
  return h ? T`\n§8§oUne ligne que tu n'as pas écrite :\n« ${h}. »§r\n` : "";
};
export function archive(p) {
  const f = new ActionFormData().title(T("Archive d'Elias"))
    .body(T`État du monde : §c${T(PHASES[etat.phase].nom)}§r\nPages : ${etat.pages}/${PAGES.length}\nTon esprit : ${nomme(p)}§r\nCréatures vues : ${etat.vus.length}/${Object.keys(MONSTRES).length}\nPhénomènes vécus : ${etat.vecus.length}/${Object.keys(PHENOMENES).length}\nFins : ${etat.fins.length}/4\n${etat.phase >= 3 ? note(p) : ""}`)
    .button(T("Lire les pages")).button(T("Bestiaire")).button(T("Objets")).button(T("Confort\n§8flashs, sursauts, sons"));
  if (admin(p)) f.button("Options");
  f.show(p).then((r) => {
    if (r.canceled) return;
    [pages, bestiaire, objets, avertit, options][r.selection ?? 0](p, undefined);
  }).catch(erreur);
}

export function options(p) {
  if (!admin(p)) return;
  const v = Math.max(0, VITESSES.findIndex((x) => x[1] === etat.vitesse));
  new ModalFormData().title("MONDE 0 — options")
    .toggle(T("Horreur active"), { defaultValue: etat.actif })
    .dropdown(T("Vitesse de progression (temps de jeu jusqu'à Null)"), VITESSES.map((x) => T(String(x[0]))), { defaultValueIndex: v })
    .slider(T("Volume des sons d'horreur (%)"), 0, 100, { valueStep: 10, defaultValue: Math.round(etat.volume * 100) })
    .toggle(T("Sursauts (images et cris soudains)"), { defaultValue: etat.sursauts })
    .toggle(T("Flashs (à couper si épilepsie)"), { defaultValue: etat.flashs })
    .toggle(T("Musique dynamique (suit la tension)"), { defaultValue: etat.musique })
    .toggle(T("Santé mentale et hallucinations"), { defaultValue: etat.folie })
    .toggle(T("Afficher la jauge (œil et pile)"), { defaultValue: etat.jauge })
    .toggle(T("Modifier des blocs (torches, terrain ; terrain rendu ensuite)"), { defaultValue: etat.blocs })
    .toggle(T("Construire des structures (cabanes, panneaux…)"), { defaultValue: etat.structures })
    .toggle(T("§cTout recommencer à zéro"), { defaultValue: false })
    .dropdown("Langue / Language", ["Français", "English"], { defaultValueIndex: estAnglais() ? 1 : 0 })
    .submitButton(T("Appliquer"))
    .show(p).then((r) => {
      if (r.canceled || !r.formValues) return;
      const x = /** @type {any[]} */ (r.formValues);
      change({ actif: x[0], vitesse: Number(VITESSES[x[1]][1]), volume: x[2] / 100, sursauts: x[3], flashs: x[4], musique: x[5], folie: x[6], jauge: x[7], blocs: x[8], structures: x[9] });
      fixeLangue(x[11] ? "en" : "fr");
      if (x[10]) {
        remiseAZero();
        joueurs().forEach((j) => fixe(j, 100, false));
      }
      if (!x[0] || !x[6] || x[10]) dissipeTous();
      if (x[10] || !x[0]) {
        effaceTous();
        restaure(true);
      }
      p.sendMessage(x[10] ? T("§7Le monde a tout oublié. Toi non.") : T("§7Options appliquées."));
    }).catch(erreur);
}

export function fixePhase(n) {
  change({ corruption: PHASES[n].seuil + 0.01, phase: phasePour(PHASES[n].seuil + 0.01), actif: true });
}
