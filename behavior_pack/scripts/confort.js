import { ActionFormData, FormCancelationReason } from "@minecraft/server-ui";
import { CommandPermissionLevel } from "@minecraft/server";
import { fixeLangue } from "./etat.js";
import { estAnglais, T } from "./langue.js";
import { DOUX, LU } from "./effets.js";
import { apres } from "./util.js";

const ouverts = new Set();
const AVIS = "§cCe mod contient :§r\n- des flashs et des images soudaines\n- des cris et des sons très forts\n- des tremblements d'écran, le noir complet\n\n§fIl peut provoquer des crises chez les personnes épileptiques.§r Il est déconseillé aux enfants et aux personnes sensibles.\n\nIl fait aussi semblant : fausses erreurs, fausses déconnexions, faux messages de tes amis. §fTout reste dans le jeu§r : il ne lit pas tes fichiers et ne touche pas à ton compte.\n\nLe mode doux retire les flashs et les sursauts, et baisse les sons et les secousses. §fIl réduit le risque sans le supprimer : en cas d'épilepsie, ne joue pas.§r Il ne change rien pour les autres joueurs. Tu peux changer d'avis à tout moment dans l'Archive d'Elias, page Confort.\n";

/** Avertissement et réglage personnel. Tant que le joueur n'a pas répondu, il est en mode doux. */
export function avertit(p, essais = 90) {
  if (!p.isValid || ouverts.has(p.id)) return;
  ouverts.add(p.id);
  const chef = p.commandPermissionLevel >= CommandPermissionLevel.GameDirectors;
  const f = new ActionFormData().title(T("MONDE 0 — avant de jouer")).body(T(AVIS))
    .button(T("Expérience complète")).button(T("Mode doux\n§8sans flashs ni sursauts"));
  if (chef) f.button(estAnglais() ? "Passer en français" : "Switch to English");
  f.show(p).then((r) => {
    ouverts.delete(p.id);
    if (!p.isValid) return;
    // le jeu charge encore, ou le chat est ouvert : on repose la question
    if (r.canceled && r.cancelationReason === FormCancelationReason.UserBusy) {
      if (essais > 0) apres(40, "avertissement", () => avertit(p, essais - 1));
      return;
    }
    if (r.selection === 2) {
      fixeLangue(estAnglais() ? "fr" : "en");
      return avertit(p);
    }
    const doux = r.canceled || r.selection !== 0;
    p.addTag(LU);
    if (doux) p.addTag(DOUX);
    else p.removeTag(DOUX);
    p.sendMessage(doux ? T("§7Mode doux activé. §8Tu peux le changer dans l'Archive d'Elias, page Confort.") : T("§7Expérience complète. §8Tu peux passer en mode doux dans l'Archive d'Elias, page Confort."));
  }).catch((e) => {
    ouverts.delete(p.id);
    console.warn(`[MONDE 0] avertissement : ${e}`);
  });
}

/** À l'arrivée d'un joueur qui n'a jamais répondu. */
export const accueille = (p) => { if (!p.hasTag(LU)) apres(60, "avertissement", () => avertit(p)); };
