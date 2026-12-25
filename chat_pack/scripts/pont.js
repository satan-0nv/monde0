// Lire le chat est réservé à l'API bêta. Ce petit pack ne fait que ça : MONDE 0 reste sur l'API stable et marche sans lui.
import { system, world } from "@minecraft/server";

const envoie = (id, objet) => system.run(() => system.sendScriptEvent(id, JSON.stringify(objet)));
/** Joueurs à qui null a pris la voix : id -> { fin, mots }. */
const muets = new Map();

world.beforeEvents.chatSend.subscribe((ev) => {
  const { sender, message } = ev;
  const m = muets.get(sender.id);
  if (m && system.currentTick < m.fin) {
    ev.cancel = true;
    const mot = m.mots[Math.floor(Math.random() * m.mots.length)];
    system.run(() => world.sendMessage(`<${sender.name}> ${mot}`));
    return;
  }
  envoie("monde0:chat", { id: sender.id, t: message.slice(0, 200) });
});

system.afterEvents.scriptEventReceive.subscribe(({ id, message }) => {
  if (id === "monde0:pont_la") return envoie("monde0:pont", {});
  if (id !== "monde0:muet") return;
  const { j, ticks, mots } = JSON.parse(message);
  muets.set(j, { fin: system.currentTick + ticks, mots });
}, { namespaces: ["monde0"] });

world.afterEvents.worldLoad.subscribe(() => envoie("monde0:pont", {}));
