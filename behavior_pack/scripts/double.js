import { EquipmentSlot } from "@minecraft/server";
import { essaie } from "./util.js";

/** @type {[EquipmentSlot, string][]} */
const PIECES = [
  [EquipmentSlot.Head, "slot.armor.head"], [EquipmentSlot.Chest, "slot.armor.chest"],
  [EquipmentSlot.Legs, "slot.armor.legs"], [EquipmentSlot.Feet, "slot.armor.feet"],
  [EquipmentSlot.Mainhand, "slot.weapon.mainhand"],
];
const met = (e, slot, id) => essaie("habille", () => e.runCommand(`replaceitem entity @s ${slot} 0 ${id}`));

/** La Copie porte ce que le joueur porte à cet instant. Ça se voit chez tout le monde : pas pour une vision à plusieurs. */
export function habille(e, modele, equipement = true) {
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
