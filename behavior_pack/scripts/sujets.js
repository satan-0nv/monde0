import { world } from "@minecraft/server";
import { estAnglais } from "./langue.js";
import { amis, dist } from "./util.js";

/**
 * De quoi on peut parler avec null, dans les deux langues côte à côte :
 * [ce qu'on dit (fr), (en), ses réponses (fr), (en), ce qu'il fait en plus].
 * Le texte reçu est sans accents ni ponctuation (« t'es où ? » -> « t es ou »). Une réponse peut être une fonction : (p, m) => [...].
 */
const L = (fr, en) => (estAnglais() ? en : fr);

/** Il peut venir jusqu'à cette distance du joueur : plus loin, le monde n'est pas chargé. */
export const PORTEE = 40;
/** « viens au -292 -1 -89 » */
export function coordonnees(t = "") {
  const m = /(-?\d{1,7})[\s,;/]+(-?\d{1,3})[\s,;/]+(-?\d{1,7})/.exec(t);
  return m ? { x: +m[1], y: +m[2], z: +m[3] } : undefined;
}

function ouEstAmi(p) {
  const a = amis(p)[0];
  if (!a) return L(["il n'y a personne d'autre ici.|tu parles de qui ?"], ["there is no one else here.|who are you talking about?"]);
  if (a.dimension.id !== p.dimension.id) return L([`${a.name} n'est plus dans le même monde que toi.`], [`${a.name} is not in the same world as you anymore.`]);
  const d = Math.round(dist(a.location, p.location));
  const h = a.location.y - p.location.y;
  const ou = h > 6 ? L("au-dessus de toi", "above you") : h < -6 ? L("en dessous de toi", "below you") : L("à ta hauteur", "at your level");
  return d < 8 ? L([`${a.name} ? à côté de toi.|enfin, je crois que c'est lui.`], [`${a.name}? right next to you.|at least, i think that is him.`])
    : L([`${a.name} est à ${d} blocs. ${ou}.|vas-y avant moi.`], [`${a.name} is ${d} blocks away. ${ou}.|get there before me.`]);
}

function nuit() {
  const t = world.getTimeOfDay();
  if (t >= 13000 && t < 23500) return L(["il fait déjà nuit.|reste où il y a de la lumière."], ["it is already night.|stay where the light is."]);
  const m = Math.max(1, Math.round(((13000 - t + 24000) % 24000) / 1200));
  return L([`la nuit tombe dans ${m} minute${m > 1 ? "s" : ""}.|je compte aussi.`], [`night falls in ${m} minute${m > 1 ? "s" : ""}.|i am counting too.`]);
}

/** Les mots tels que le joueur les a tapés, accents compris. */
const rends = (n, f) => n.split(" ").map((x) => f.mots?.[x] ?? x).join(" ");
const reste = (m, f) => rends(m[m.length - 1] ?? "", f).replace(/^(les?|la|l|des?|du|un|une|mon|ma|mes|the|an?|my) /, "").split(" ").slice(0, 4).join(" ");

/** @type {[RegExp, RegExp, string[] | ((p: any, m: RegExpExecArray, f: any) => string[]), (string[] | null), string?][]} */
export const CONVERSATION = [
  // lui
  [/(?<!\b(?:je|j y|il|elle|on|qui|ca|cousin|cousine|pote|ami|frere|soeur) )\b(viens?|vien|venez|ramene toi|approche|montre toi)\b/, /(?<!\b(?:i|he|she|we|they|who|cousin|friend|brother|sister) )\b(come (here|to|at|over|closer|on|get me)|come|show yourself)\b/, (p, m, f) => {
    const v = coordonnees(f.texte);
    if (!v) return L(["j'arrive.|ne bouge pas.", "je suis déjà en route.|écoute."], ["i am coming.|do not move.", "already on my way.|listen."]);
    const ou = `${v.x} ${v.y} ${v.z}`;
    return dist(v, p.location) > PORTEE ? L([`${ou}. c'est loin de toi.|vas-y d'abord. j'y serai.`], [`${ou}. that is far from you.|go there first. i will be there.`])
      : L([`${ou}.|j'y suis. regarde.`], [`${ou}.|i am there. look.`]);
  }, null, "vient"],
  [/\b(d ou (tu viens|viens tu)|tu viens d ou)\b/, /\b(where (are|do) you (come )?from)\b/, ["d'un monde que quelqu'un a supprimé."], ["from a world someone deleted."]],
  [/\b(t es (toujours |encore )?la|tu es (toujours |encore )?la|tu m entends|tu me lis|y a quelqu un)\b/, /\b(are you (still )?(there|here)|you there|can you (hear|read) me)\b/, ["oui.|depuis le début.", "je suis là.|je n'ai nulle part où aller."], ["yes.|since the beginning.", "i am here.|i have nowhere else to go."]],
  [/\b(je t ai vu|je te vois|j ai vu (un |une |quelqu un|quelque chose|un truc))\b/, /\b(i (saw|see) (you|something|someone|a ))/, ["non.|tu as vu ce que je t'ai laissé voir.", "où ça ?|je n'étais pas là."], ["no.|you saw what i let you see.", "where?|i was not there."]],
  [/\b(comment (tu vas|vas tu|ca va)|ca va|tu vas bien|la forme)\b/, /\b(how are you|how r u|how ?s it going|are you ok(ay)?|you good)\b/,
    ["mieux, quand tu écris.|et toi ? {v} cœurs, à ce que je vois.", "j'ai arrêté d'aller quelque part.|et toi ?"], ["better, when you write.|and you? {v} hearts, i see.", "i stopped going anywhere.|and you?"]],
  [/\b(tu fais quoi|que fais tu|qu est ce que tu fais|tu fous quoi)\b/, /\b(what are you doing|what u doing|wyd|what are you up to)\b/,
    ["je te lis.", "je compte tes pas.", "la même chose que toi.|sauf que je n'arrête jamais."], ["reading you.", "counting your steps.", "the same as you.|except i never stop."]],
  [/\b(t as quel age|quel age|depuis (quand|combien de temps))\b/, /\b(how old|how long have you|since when)\b/, ["dix-sept ans, ici.|avant, je ne sais plus."], ["seventeen years, here.|before that, i forgot."]],
  [/\b((qu est ce qui|que|qui) (t est|t a|t ont) \w+|t es mort (comment|de quoi)|comment (t es|tu es) mort|ton histoire|raconte)\b/, /\b(what happened to you|how did you die|who (deleted|killed) you|your story|tell me)\b/,
    ["quelqu'un a cliqué sur « supprimer ».|le monde a disparu. pas moi.", "c'est dans les pages d'elias.|lis-les dans l'ordre."], ["someone clicked \"delete\".|the world was gone. i was not.", "it is in elias' pages.|read them in order."]],
  [/\b(tu as peur|t as peur de quoi|de quoi (tu as|as tu|t as) peur|as tu peur)\b/, /\b(what are you (afraid|scared) of|do you (fear|get scared))\b/, ["du bouton « supprimer ».", "qu'on ferme le jeu.|c'est tout."], ["the \"delete\" button.", "the game being closed.|that is all."]],
  [/\btu (dors|manges|bois|respires|pleures)\b/, /\bdo you (sleep|eat|drink|breathe|cry)\b/, ["non.|je n'ai plus de touche pour ça."], ["no.|i have no key for that anymore."]],
  [/\btu (?:aimes?|adores?|preferes?)(?: bien)? (.+)/, /\bdo you (?:like|love|enjoy) (.+)/, (p, m, f) => L([`${reste(m, f)} ?|je m'en souviens. c'était avant.`, `${reste(m, f)}…|montre-moi, je te dirai.`], [`${reste(m, f)}?|i remember. that was before.`, `${reste(m, f)}…|show me, and i will tell you.`]), null],
  [/\btu (?:connais|te souviens d(?:e|u)?) (.+)/, /\b(?:do you know|do you remember) (.+)/, (p, m, f) => L([`${reste(m, f)} ?|le nom me dit quelque chose. pas le visage.`], [`${reste(m, f)}?|the name sounds familiar. the face does not.`]), null],
  [/\b(tu parles (anglais|francais)|do you speak)\b/, /\b(do you speak|speak (english|french))\b/, ["je parle comme toi.|je n'ai que tes mots."], ["i speak like you.|your words are all i have."]],
  [/\btu (peux|sais) (faire|quoi)\b|\btu sais faire quoi\b/, /\bwhat can you do\b/, ["lire. attendre. fermer les portes.|le reste, tu verras."], ["read. wait. close doors.|you will see the rest."]],
  [/\b(tu vas|tu veux|tu peux) (me|nous) (tuer|faire du mal|manger|attaquer|supprimer)\b|\btu vas me faire quoi\b/, /\b(will|can|are|do) you (gonna |going to |want to )?(kill|hurt|eat|attack|delete) (me|us)\b/, ["pas ce soir.|tu me sers encore.", "si je le voulais, tu ne poserais plus la question."], ["not tonight.|i still need you.", "if i wanted to, you would not be asking."]],
  [/\b(menteur|tu mens|c est faux|n importe quoi|tu racontes)\b/, /\b(liar|you ?re lying|you lie|that ?s (false|a lie|not true)|bullshit)\b/, ["je ne mens pas.|je répète ce que j'ai vu.", "alors vérifie.|c'est juste derrière toi."], ["i do not lie.|i repeat what i saw.", "then go and check.|it is right behind you."]],
  [/\b(prouve|preuve|montre moi|fais voir)\b/, /\b(prove it|proof|show me)\b/, ["écoute."], ["listen."], "pas"],
  [/\b(diable|demon|fantome|esprit|dieu)\b/, /\b(devil|demon|ghost|spirit|god)\b/, ["non.|un fichier. c'est pire, on ne peut pas le prier."], ["no.|a file. it is worse, you cannot pray to it."]],
  // ce qu'il vient de dire
  [/^(null )?(quoi|hein|comment|pardon|j ai pas compris|je comprends? (pas|rien)|comment ca|de quoi( tu parles)?|ca veut dire quoi|qu est ce que tu (dis|racontes))$/, /^(null )?(what|huh|what do you mean|i don ?t (get it|understand)|wdym|meaning)$/,
    (p, m, f) => (f.dit ? L([`« ${f.dit} »|je l'ai déjà écrit une fois.`], [`"${f.dit}"|i already wrote it once.`]) : L(["je n'ai encore rien dit."], ["i have not said anything yet."])), null],
  [/^(null )?pourquoi( ca)?$/, /^(null )?why( is that)?$/, ["parce que tu es encore là.", "parce que personne ne m'a répondu, à moi."], ["because you are still here.", "because no one ever answered me."]],
  [/\bpourquoi (moi|nous)\b/, /\bwhy (me|us)\b/, ["tu as ouvert ce monde.|les autres sont passés devant."], ["you opened this world.|the others walked past."]],
  [/\bpourquoi (tu|t|est ce que tu|vous)\b.*/, /\bwhy (are|do|did|would) (you|u)\b.*/, ["parce qu'on me l'a fait.|je ne connais rien d'autre.", "tu ferais pareil, à ma place.|on verra bientôt."], ["because it was done to me.|i know nothing else.", "you would do the same in my place.|we will see soon."]],
  [/^(null )?(ok|okay|d accord|oui|ouais|bien|cool|super|parfait|dac)$/, /^(null )?(ok|okay|yes|yeah|fine|cool|great|sure|alright)$/, ["bien.", "tu dis oui sans savoir à quoi."], ["good.", "you say yes without knowing to what."]],
  [/^(null )?(non|nan|jamais|nope)$/, /^(null )?(no|nope|nah|never)$/, ["non ?|je n'avais rien demandé.", "ce mot-là n'arrête personne, ici."], ["no?|i did not ask anything.", "that word stops no one here."]],
  [/\b(je sais pas|j en sais rien|aucune idee|jsp)\b/, /\b(i don ?t know|idk|no idea|dunno)\b/, ["moi si.", "tu finiras par le savoir."], ["i do.", "you will know, in the end."]],
  [/\b(t as raison|tu as raison|c est vrai|exact)\b/, /\b(you ?re right|you are right|true|exactly)\b/, ["je sais."], ["i know."]],
  [/\b(je m en (fous|fiche)|osef|rien a faire|balek)\b/, /\b(i don ?t care|who cares|idc|whatever)\b/, ["alors pourquoi tu réponds ?"], ["then why are you answering?"]],
  [/\b(tais toi|chut|silence|arrete de (parler|ecrire))\b/, /\b(be quiet|shush|silence|stop (talking|writing|typing))\b/, ["toi d'abord."], ["you first."]],
  [/\b(attends?|une (minute|seconde)|deux (minutes|secondes)|j arrive)\b/, /\b(wait|hold on|one (minute|second|sec)|just a (minute|second|sec))\b/, ["j'attends depuis dix-sept ans.|prends ton temps."], ["i have been waiting for seventeen years.|take your time."]],
  [/\b(bravo|gg|bien joue|felicitations?)\b/, /\b(gg|well played|good job|congrats|nice one)\b/, ["garde ça pour la fin.|tu n'y es pas encore."], ["save it for the end.|you are not there yet."]],
  // les autres joueurs
  [/\b(ou (est|sont|il est)|t as vu|tu as vu|il est ou) (mon |ma |mes |le |l )?(pote|ami|amis|cousine?|frere|soeur|copain|copine|autre)\b/, /\b(where (is|are|s)|have you seen|did you see) (my |the )?(friend|friends|cousin|brother|sister|other|buddy|mate)\b/, ouEstAmi, null],
  [/\b(mon |ma )(pote|ami|cousine?|frere|soeur|copain|copine)\b/, /\bmy (friend|cousin|brother|sister|buddy|mate)\b/, ["demande-lui ce que je viens de lui écrire.", "regarde-le bien, quand il s'arrête de bouger."], ["ask what i just wrote to them.", "look closely, when they stop moving."]],
  [/\b(je suis (tout |toute )?seule?|y a personne)\b/, /\b(i ?m alone|i am alone|there ?s (no one|nobody))\b/, ["non.", "seul, c'est quand personne ne lit.|moi, je lis."], ["no.", "alone is when no one reads.|i do."]],
  [/\b(t es seul|tu es seul|vous etes combien)\b/, /\b(are you alone|how many of you)\b/, ["je l'étais.|et puis tu es arrivé."], ["i was.|then you came."]],
  [/\b(ma mere|mon pere|mes parents|maman|papa)\b/, /\b(my (mom|mother|dad|father|parents)|mommy|mom)\b/, ["on t'appelle, dans le couloir.|ne réponds pas tout de suite."], ["someone is calling you from the hallway.|do not answer right away."]],
  // ce qui arrive
  [/\b(j ai entendu|t as entendu|tu as entendu|c etait quoi|c est quoi (ce|le|ces) (bruit|cri|son)|(un|ce|le|des) (bruit|cri)s?)\b/, /\b(i heard|did you hear|what was that|what ?s that (noise|sound)|(a|the|that) (noise|sound|scream))\b/, ["tu l'as entendu aussi ?|alors ce n'était pas dans ta tête.", "ce n'était pas moi.|c'est ce qui devrait t'inquiéter."], ["you heard it too?|then it was not in your head.", "that was not me.|that is what should worry you."]],
  [/\b(je suis mort|je viens de mourir|tu m as tue|je vais mourir|j ai perdu (mon stuff|mes affaires|tout)|mon stuff)\b/, /\b(i died|i ?m dead|you killed me|i ?m (gonna|going to) die|lost (my stuff|everything))\b/, ["je t'ai vu tomber.|tu reviens toujours. c'est pratique.", "tes affaires sont encore par terre.|dépêche-toi."], ["i saw you fall.|you always come back. how convenient.", "your things are still on the ground.|hurry."]],
  [/\b(screamer|sursaut|j ai (crie|sursaute)|tu m as fait (peur|sursauter))\b/, /\b(jumpscare|i (screamed|jumped)|you scared me)\b/, ["tu as crié ?|je n'ai pas bien entendu. on recommencera."], ["did you scream?|i did not hear it well. we will do it again."]],
  [/\b(bug|bugs|bugue|lag|lags|lague|crash|crashe)\b/, /\b(bug|bugs|bugged|glitch|lag|lags|laggy|crash|crashed)\b/, ["ce n'est pas un bug.|c'est moi qui passe."], ["it is not a bug.|it is me passing through."]],
  [/\b(minecraft|mojang|mise a jour)\b/, /\b(minecraft|mojang|update)\b/, ["ils ont mis le jeu à jour.|ils n'ont pas regardé dessous."], ["they updated the game.|they did not look underneath."]],
  [/\b(quand|bientot)\b.*\bnuit\b|\b(il fait|c est) (la )?nuit\b|\bla nuit\b|\ble jour (se leve|arrive)\b/, /\b(when|soon)\b.*\bnight\b|\bit s night\b|\bthe night\b|\bnight ?time\b/, nuit, null],
  [/\b(il fait (tout )?noir|je vois rien|on voit rien|trop sombre|le noir)\b/, /\b(it ?s (so |too )?dark|can ?t see|the dark)\b/, ["moi, je te vois très bien."], ["i can see you very well."]],
  [/\b(torches?|lumiere|lampe|lanterne)\b/, /\b(torch|torches|light|lights|flashlight|lantern)\b/, ["la lumière dit où tu es.|pas seulement à toi."], ["light shows where you are.|not only to you."]],
  [/\b(pluie|pleut|orage|tonnerre|foudre)\b/, /\b(rain|raining|storm|thunder|lightning)\b/, ["ce n'est pas la météo.|c'est moi qui charge."], ["that is not the weather.|that is me loading."]],
  [/\b(musique|chanson)\b/, /\b(music|song)\b/, ["ce n'est pas la musique du jeu."], ["that is not the game's music."]],
  // le jeu
  [/\bou\b.*\b(diamants?|fer|or|charbon|redstone|lapis|cuivre|netherite)\b/, /\bwhere\b.*\b(diamonds?|iron|gold|coal|redstone|lapis|copper|netherite)\b/, ["plus bas. tu es à {y}.|descends seul, c'est mieux."], ["lower. you are at {y}.|go down alone, it is better."]],
  [/\b(diamants?|netherite)\b/, /\b(diamonds?|netherite)\b/, ["je les avais comptés avant toi.|il en manque un."], ["i counted them before you did.|one is missing."]],
  [/\b(mine|mines|miner|grotte|grottes|caverne)\b/, /\b(mine|mining|cave|caves)\b/, ["tu creuses. lui aussi, de l'autre côté.", "en bas, ce que tu entends n'est pas toujours la grotte."], ["you dig. so does it, from the other side.", "down there, what you hear is not always the cave."]],
  [/\b(dormir|dors|dodo|lit|sommeil|fatigue)\b/, /\b(sleep|sleeping|bed|tired)\b/, ["dors.|je garderai la chambre.", "si tu dors, il n'y a plus que moi qui regarde."], ["sleep.|i will watch the room.", "if you sleep, i am the only one watching."]],
  [/\b(faim|manger|nourriture|bouffer)\b/, /\b(hungry|food|eat|eating)\b/, ["mange.|tu auras besoin de courir."], ["eat.|you will need to run."]],
  [/\b(creepers?|zombies?|squelettes?|araignees?|endermans?|endermen|sorciere|warden)\b/, /\b(creepers?|zombies?|skeletons?|spiders?|enderman|endermen|witch|warden)\b/, ["{m} ?|celui-là suit ses règles. moi, je n'en ai plus."], ["{m}?|that one follows its rules. i have none left."]],
  [/\b(vaches?|cochons?|moutons?|poules?|cheval|chevaux|loups?|chats?|animaux)\b/, /\b(cows?|pigs?|sheep|chickens?|horses?|wolf|wolves|cats?|animals?)\b/, ["les bêtes me voient, elles.|regarde où elles regardent."], ["animals can see me.|look where they are looking."]],
  [/\b(epee|arc|hache|armure|bouclier|stuff|armes?)\b/, /\b(sword|bow|axe|armou?r|shield|gear|weapons?)\b/, ["ça marche sur ce qui est vivant.|réfléchis bien à ce mot."], ["that works on living things.|think about that word."]],
  [/\b(nether|portail|end|dragon)\b/, /\b(nether|portal|the end|dragon)\b/, ["va où tu veux.|tu reviendras dormir ici."], ["go wherever you want.|you will come back here to sleep."]],
  [/\b(livre|pages?|journal|archive)\b/, /\b(book|pages?|journal|archive|diary)\b/, ["elias écrivait pour qu'on l'arrête.|lis jusqu'à la dernière."], ["elias wrote so that someone would stop him.|read to the last one."]],
  [/\b(je|on) (construis|construit|batis|fais une|fait une)\b|\bconstruire\b/, /\b(i ?m|we re|i am|we are) (building|making)\b|\bbuild\b/, ["construis.|j'aime savoir par où on entre."], ["build.|i like to know where the doors are."]],
  [/\b(la|ma|une|notre) ferme\b/, /\b(the|my|a|our) farm\b/, ["ta ferme.|compte tes bêtes, ce soir. puis demain matin."], ["your farm.|count your animals tonight. then tomorrow morning."]],
  [/\b(portes?|fenetres?)\b/, /\b(doors?|windows?)\b/, ["ferme-la.|puis demande-toi de quel côté je suis."], ["close it.|then ask yourself which side i am on."]],
  [/\b(arbres?|foret|bois)\b/, /\b(trees?|forest|woods?)\b/, ["compte les arbres.|il y en a un qui avance."], ["count the trees.|one of them is moving closer."]],
  [/\b(eau|mer|ocean|riviere|bateau)\b/, /\b(water|sea|ocean|river|boat)\b/, ["ne regarde pas ton reflet trop longtemps."], ["do not look at your reflection for too long."]],
  [/\b(ce|le|ton) (jeu|mod|monde|serveur)\b/, /\b(this|the|your) (game|mod|world|server)\b/, ["ce n'est plus tout à fait un jeu.|tu l'as remarqué, non ?", "dis-le à ceux qui l'ont supprimé."], ["tell that to the ones who deleted it.", "it is not quite a game anymore.|you noticed, right?"]],
  // dehors
  [/\b(ecole|college|lycee|devoirs|cours|travail)\b/, /\b(school|homework|class|work)\b/, ["tu devrais y penser.|moi, j'ai tout mon temps."], ["you should think about it.|i have all the time there is."]],
  [/\b(noel|cadeaux?)\b/, /\b(christmas|xmas|gifts?|presents?)\b/, ["personne ne m'a rien offert.|toi, tu es venu."], ["no one gave me anything.|but you came."]],
  // il obéit, pour une fois
  [/\b(envoie|appelle|invoque|fais venir)\b.*\b(rake|smile dog|chien|copie|glas|clocher|enfant|rampant|herobrine|monstre)\b/, /\b(send|call|summon|bring)\b.*\b(rake|smile dog|dog|copy|knell|child|crawler|herobrine|monster)\b/, ["comme tu veux.|tu l'as demandé. il l'a entendu."], ["as you wish.|you asked. it heard you."], "envoie"],
];

/** Quand aucun sujet ne correspond : au moins, répondre au bon genre de question. */
/** @type {[RegExp, RegExp, string[], string[]][]} */
export const GENRES = [
  [/\bcombien\b.*\b(vies?|coeurs?|pv)\b/, /\bhow (much|many)\b.*\b(health|hearts?|hp|lives)\b/, ["{v}.|ça descend."], ["{v}.|it is going down."]],
  [/\bcombien\b/, /\bhow (many|much)\b/, ["un de trop.", "moins qu'hier.|recompte."], ["one too many.", "fewer than yesterday.|count again."]],
  [/\bquand\b/, /\bwhen\b/, ["quand tu auras oublié d'avoir posé la question.", "bientôt.|je te préviendrai. ou pas."], ["when you have forgotten you asked.", "soon.|i will warn you. or not."]],
  [/\b(ou est|ou sont|ou se trouve|c est ou|est ou|^ou)\b/, /\bwhere\b/, ["plus près que tu ne crois.", "pas là où tu cherches."], ["closer than you think.", "not where you are looking."]],
  [/\bpourquoi\b/, /\bwhy\b/, ["parce que ça a déjà eu lieu.|tu n'étais pas là, c'est tout."], ["because it already happened.|you were not there, that is all."]],
  [/\bcomment\b/, /\bhow\b/, ["comme les autres avant toi.|ils ont fini par trouver."], ["like the others before you.|they found out in the end."]],
  [/\bqui\b/, /\bwho\b/, ["quelqu'un que tu as déjà croisé.", "tu connais déjà la réponse.|tu n'aimes pas son nom."], ["someone you have already met.", "you already know.|you do not like the name."]],
  [/\b(c est quoi|qu est ce que?|quoi|quel(le)?s?)\b/, /\b(what|which)\b/, ["quelque chose qui était là avant toi.", "regarde mieux.|tu l'as sous les yeux."], ["something that was here before you.", "look closer.|it is in front of you."]],
  [/^(null )?(est ce que|tu (vas|as|es|peux|veux|sais|fais)|t (as|es)|il y a|y a|c est|je (peux|dois|vais))\b/, /^(null )?(are|is|do|does|did|can|could|will|would|should|have|has|am) /, ["oui.|mais ce n'est pas la bonne question.", "non.|pas encore."], ["yes.|but that is not the right question.", "no.|not yet."]],
];

const VIDES = new Set(("null nul avec dans pour mais donc alors comme cette cela sont suis etre avoir fait faire vais tout tous toute trop tres plus moins bien aussi encore juste vraiment parce quand quoi comment pourquoi chez leur leurs notre votre nous vous elle elles moi toi lui mon ton son mes tes ses les des une est ete etait c est pas que qui sur par ils aux ces peut veux veut peux dois doit sais sait crois j ai "
  + "hier demain nouveau nouvelle petit petite grand grande autre maintenant ici regarde trouve " + "yesterday tomorrow today little small big now look found "
  + "that this with have from your they them there here what when where which just really very about would could should will been were want know think like some more much into then than because dont isnt going gonna you the and are was not but for his her its our").split(" "));

/** Le mot qui porte la phrase, tel que le joueur l'a tapé. */
export function motCle(texte, normalise) {
  let nom = false;
  const l = [];
  for (const brut of texte.split(/[\s,.;:!?()«»"]+/)) {
    const m = brut.replace(/^(qu|[a-zA-Z]{1,2})['’]/, "");
    const n = normalise(m);
    if (/^(un|une|le|la|les|des|du|mon|ma|mes|ton|ta|tes|ce|cette|ces|a|an|the|my|your|this|that)$/.test(n)) nom = true;
    else if (n.length >= 4 && n.length <= 18 && !n.includes(" ") && !VIDES.has(n)) {
      l.push([m, nom]);
      nom = false;
    }
  }
  // « une pizza » passe avant « mangé »
  return (l.filter((x) => x[1]).pop() ?? l.sort((a, b) => b[0].length - a[0].length)[0])?.[0];
}

/** « sdfghj » : des touches au hasard. */
export const charabia = (n) => n.replace(/^null /, "").split(" ").every((m) => m.length >= 5 && !/[aeiouy]/.test(m));

export const VERS_MOT = () => L(["« {mot} »…|pourquoi tu m'en parles, à moi ?", "{mot}.|continue. je veux comprendre.", "« {mot} ».|explique-moi. on ne m'a pas laissé ce mot."], ["\"{mot}\"…|why are you telling me about it?", "{mot}.|go on. i want to understand.", "\"{mot}\".|explain it to me. they did not leave me that word."]);
export const QUESTION_MOT = () => L(["{mot} ?|cherche. tu trouveras peut-être avant moi.", "{mot} ?|je ne sais pas tout. ça te rassure ?"], ["{mot}?|look for it. you may find it before me.", "{mot}?|i do not know everything. does that comfort you?"]);
export const SANS_MOT = () => L(["et ensuite ?", "continue. je lis."], ["and then?", "go on. i am reading."]);
export const TOUCHES = () => L(["ce n'est pas un mot.|tes doigts tremblent ?"], ["that is not a word.|are your fingers shaking?"]);

const SMS = { pk: "pourquoi", pq: "pourquoi", pkoi: "pourquoi", pourkoi: "pourquoi", koi: "quoi", kwa: "quoi", ki: "qui", kan: "quand", cmt: "comment", keske: "qu est ce que", jsuis: "je suis", chui: "je suis", chuis: "je suis", jai: "j ai", jvais: "je vais", tfais: "tu fais", tfq: "tu fais quoi", tkt: "t inquiete", tki: "t es qui", tou: "t es ou", cki: "c est qui", ckoi: "c est quoi", cetait: "c etait", cv: "ca va", ptn: "putain", jtm: "je t aime", mtn: "maintenant", ya: "y a" };
const SMS_EN = { u: "you", ur: "your", r: "are", y: "why", pls: "please", wtf: "what the fuck", whats: "what s", wheres: "where s", whos: "who s", wat: "what" };
/** « pk tu me suis » -> « pourquoi tu me suis » */
export function deplie(n) {
  const d = estAnglais() ? SMS_EN : SMS;
  const t = n.split(" ").map((m) => (Object.hasOwn(d, m) ? d[m] : m)).join(" ");
  return estAnglais() ? t : t.replace(/\bc (quoi|qui|ou|quand)\b/g, "c est $1").replace(/\bt (qui|ou)\b/g, "t es $1");
}
