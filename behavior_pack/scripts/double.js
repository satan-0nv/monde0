import { EquipmentSlot } from "@minecraft/server";
import { SKINS } from "./skins_joueurs.js";
import { essaie, NS } from "./util.js";

/** @type {[EquipmentSlot, string][]} */
const PIECES = [
  [EquipmentSlot.Head, "slot.armor.head"], [EquipmentSlot.Chest, "slot.armor.chest"],
  [EquipmentSlot.Legs, "slot.armor.legs"], [EquipmentSlot.Feet, "slot.armor.feet"],
  [EquipmentSlot.Mainhand, "slot.weapon.mainhand"],
];
const met = (e, slot, id) => essaie("habille", () => e.runCommand(`replaceitem entity @s ${slot} 0 ${id}`));

/**
 * Donne à la Copie l'apparence d'un joueur : son skin s'il est dans le dossier « skins »,
 * et ce qu'il porte à cet instant. L'équipement se voit chez tout le monde : pas pour une vision à plusieurs.
 */
export function habille(e, modele, equipement = true) {
  e.setProperty(`${NS}:skin`, SKINS[modele.name.toLowerCase()] ?? 0);
  const porte = equipement && modele.getComponent("minecraft:equippable");
  if (!porte) return;
  for (const [ou, slot] of PIECES) {
    const objet = porte.getEquipment(ou);
    if (objet) met(e, slot, objet.typeId);
  }
}

export const prend = (e, id) => met(e, "slot.weapon.mainhand", id);
/** Elle lâche l'objet pour attaquer : elle ne frappe jamais avec ton épée. */
export const videMain = (e) => prend(e, "air");
