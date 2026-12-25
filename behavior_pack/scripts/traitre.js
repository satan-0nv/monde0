import { ItemStack, system } from "@minecraft/server";
import { estElu, etat, vecu } from "./etat.js";
import * as fx from "./effets.js";
import * as sante from "./sante.js";
import { fait } from "./monstres.js";
import { hallucine } from "./hallucinations.js";
import { amis, apres, chance, choix, dist, hasard, joueurs, lumiere, special, vivant } from "./util.js";
import { T } from "./langue.js";

/** @type {null | { id: string, victime: string, mission: string, fait: number, fin: number, message: number, faux: boolean }} */
let infection = null;
export const infecte = (p) => !!infection && !infection.faux && infection.id === p.id;

/** Missions : [texte, total à atteindre]. */
const MISSIONS = {
  torches: ["Éteins 4 torches", 4],
  proche: ["Reste à moins de 5 blocs de {a}", 40],
  noir: ["Attire {a} dans le noir", 15],
  frappe: ["Frappe {a}, une seule fois", 1],
};
const texte = (m, nom) => T(String(MISSIONS[m][0])).replace("{a}", nom);
const candidats = () => joueurs().filter((p) => vivant(p) && !special(p) && !estElu(p));

/** Un joueur est infecté en secret. Une fois sur quatre, personne ne l'est : seul le doute s'installe. */
export function commence(p, vrai = false) {
  const l = candidats();
  if (infection || l.length < 2) return false;
  const lui = l.includes(p) ? p : choix(l);
  const victime = choix(l.filter((x) => x !== lui));
  const faux = !vrai && chance(0.25);
  const mission = choix(Object.keys(MISSIONS));
  infection = { id: lui.id, victime: victime.id, mission, fait: 0, fin: system.currentTick + 20 * 240, message: system.currentTick + 20 * hasard(30, 50), faux };
  vecu("traitre");
  for (const j of l) apres(faux || j !== lui ? 160 : 1, "traître", () => {
    if (!j.isValid) return;
    if (faux || j !== lui) {
      fx.son(j, "voix_tete");
      j.sendMessage(T("§8<> l'un de vous n'est plus lui-même.\n§8§oLa Veilleuse le dira, si tu l'allumes assez près de lui."));
      return;
    }
    fx.son(j, "voix_inverse");
    fx.fondu(j, 0.6, { entree: 0.1, sortie: 1.2, couleur: { red: 0.3, green: 0, blue: 0 } });
    fx.titre(j, T("§4INFECTÉ"), { sous: T("§7ne le dis à personne"), entree: 10, tenir: 60, sortie: 20 });
    j.sendMessage(T`§4null §8» §7tu es à moi pour quatre minutes. §c${texte(mission, victime.name)}§7.\n§8Réussis, et tu guéris avec une récompense. Échoue, et tu paieras. Ne te fais pas démasquer.`);
  });
  return true;
}

const MENSONGES = ["viens, j'ai trouvé un truc", "éteins ta lampe, il nous voit", "c'est bon il est parti", "j'ai posé des diamants pour toi dehors", "ne va pas voir {b}", "tu peux dormir, je surveille", "pourquoi t'es derrière moi ?"];

function finit(lui, victime, reussi) {
  infection = null;
  if (!lui?.isValid) return;
  if (reussi) {
    lui.sendMessage(T("§4null §8» §7bien. §8Je te rends à toi-même."));
    fx.son(lui, "apaisement");
    sante.change(lui, 40);
    for (const [t, n] of [["minecraft:golden_apple", 1], ["minecraft:diamond", 2]]) lui.dimension.spawnItem(new ItemStack(String(t), Number(n)), lui.location);
    if (victime?.isValid && vivant(victime)) {
      sante.change(victime, -15);
      victime.sendMessage(T("§8<> tu aurais dû te méfier."));
      fait(choix(["copie", "rake", "smile_dog"]), victime);
    }
  } else {
    lui.sendMessage(T("§4null §8» §7inutile."));
    sante.change(lui, -30);
    fx.sursaut(lui, "null");
  }
}

/** Toutes les secondes. */
export function tick() {
  if (!infection) return;
  const i = infection;
  const lui = joueurs().find((p) => p.id === i.id);
  const victime = joueurs().find((p) => p.id === i.victime);
  if (!lui || !victime || !etat.actif) {
    infection = null;
    return;
  }
  if (i.faux) {
    if (system.currentTick > i.fin) infection = null;
    return;
  }
  const [, total] = MISSIONS[i.mission];
  const pres = vivant(victime) && lui.dimension.id === victime.dimension.id;
  if (i.mission === "proche" && pres && dist(lui.location, victime.location) < 5) i.fait++;
  if (i.mission === "noir" && pres && dist(lui.location, victime.location) < 24 && lumiere(victime) <= 4) i.fait++;
  if (i.fait >= Number(total)) return finit(lui, victime, true);
  if (system.currentTick > i.fin) return finit(lui, victime, false);
  if (system.currentTick % 60 < 20) fx.barre(lui, `§4${texte(i.mission, victime.name)} §7${Math.min(i.fait, Number(total))}/${total} §8${Math.ceil((i.fin - system.currentTick) / 20)} s`);
  if (system.currentTick >= i.message) {
    i.message = system.currentTick + 20 * hasard(35, 60);
    // sa voix ne lui appartient plus : les autres reçoivent des messages qu'il n'a pas écrits
    const autre = amis(lui).find((a) => a !== victime);
    const t = T(choix(MENSONGES.filter((m) => autre || !m.includes("{b}")))).replace("{b}", autre?.name ?? "");
    if (chance(0.7)) for (const a of amis(lui)) a.sendMessage(`<${lui.name}> ${t}`);
    else hallucine(lui, 2, () => {});
  }
}

export function torche(p, id) {
  if (infecte(p) && infection?.mission === "torches" && /torch$|lantern$|campfire$/.test(id)) infection.fait++;
}
export function coup(source, touche) {
  if (infecte(source) && infection?.mission === "frappe" && touche.id === infection.victime) infection.fait++;
}

/** La Veilleuse révèle : guérit l'infecté s'il est près. Renvoie vrai si elle a répondu quelque chose. */
export function revele(p) {
  if (!infection || infection.id === p.id) return false;
  const lui = joueurs().find((j) => j.id === infection?.id);
  const autre = lui && !infection.faux ? lui : amis(p)[0];
  if (!autre || autre.dimension.id !== p.dimension.id || dist(autre.location, p.location) > 9) return false;
  if (infection.faux) {
    p.sendMessage(T`§7La lumière passe sur ${autre.name}. §fIl n'y a rien. §8§oAlors qui a écrit ce message ?`);
    infection = null;
    return true;
  }
  infection = null;
  for (const j of joueurs()) j.sendMessage(T`§fLa lumière a touché §c${autre.name}§f. Ce qui était en lui est parti.`);
  for (const j of [p, autre]) {
    sante.change(j, 25);
    fx.son(j, "cloche", { pitch: 1.3 });
  }
  return true;
}
