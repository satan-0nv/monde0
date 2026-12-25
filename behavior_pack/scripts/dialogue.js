import { ItemStack, system, WeatherType, world } from "@minecraft/server";
import { change, etat } from "./etat.js";
import * as fx from "./effets.js";
import * as sante from "./sante.js";
import { lance } from "./evenements.js";
import { effaceTous, fait } from "./monstres.js";
import { deux, estAnglais, T } from "./langue.js";
import { habitude } from "./observe.js";
import { charabia, CONVERSATION, coordonnees, deplie, GENRES, motCle, PORTEE, QUESTION_MOT, SANS_MOT, TOUCHES, VERS_MOT } from "./sujets.js";
import { amis, apres, chance, choix, dist, entier, essaie, joueurs, NS, sol, special, vivant } from "./util.js";

// ---------------------------------------------------------------- Ce qu'il comprend

/** « T'es   NUUUUL !!! » -> « t es nul » ; « c0nn@rd » -> « connard ». Les nombres seuls (303, 404) sont gardés. */
export function normalise(t) {
  return t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/œ/g, "oe")
    .split(/\s+/).map((m) => (/[a-z]/.test(m) ? m.replace(/[0134@5$]/g, (c) => ({ 0: "o", 1: "i", 3: "e", 4: "a", "@": "a", 5: "s", $: "s" })[c] ?? c) : m)).join(" ")
    .replace(/[^a-z0-9 ]/g, " ").replace(/([a-z])\1{2,}/g, "$1").replace(/\s+/g, " ").trim();
}

const GRAVE = deux(
  /\b(fils de pu?te?|fdp|ntm|nique\w*(?: (?:ta|tes|toi)(?: \w+)?)?|encule\w*|salope|salopard|conn?ard|conn?asse|batard|pute|va te faire(?: \w+)?|ta mere|ta gueule|tg|ferme (?:ta gueule|ta bouche)|pd|fuck\w*|bitch|asshole|motherfucker|sale chien|grosse? merde|sale merde|tu es une merde|t es une merde)\b/,
  /\b(shut (?:the (?:fuck|hell) )?up|son of a bitch|piece of shit|go to hell|kill yourself|(?:mother)?fuck\w*|bitch\w*|asshole|dickhead|cunt|bastard|whore|slut|stfu|kys)\b/);
const LEGER = deux(
  /\b(con|conne|debile|idiote?|abruti|cretin|imbecile|stupide|moche|laid|nulle|naze|bouffon|clown|minable|pathetique|ridicule|tocard|trou ?du ?c\w*|boulet|guignol|noob|loser|trash|stupid|dumb|ugly|tu pues|je te deteste|casse toi|degage|creve|^(?:null |nul )?la ferme$|ferme la$|(?:es|est|trop|si|vraiment|gros|sale|tellement) nul)\b/,
  /\b(stupid|idiots?|dumb\w*|moron|ugly|loser|trash|garbage|pathetic|useless|worthless|lame|noob|clown|coward|ridiculous|boring|annoying|weirdo|you suck|i hate you|get lost|crap|shit\w*)\b/);
const PROVOCATION = deux(
  /(pas peur|viens (te battre|me chercher|la|ici)|t as peur|approche|montre toi|je vais te (tuer|battre|defoncer|buter|niquer|detruire|supprimer|fumer|terminer)|je t ai (battu|tue|supprime)|trop facile|1 ?v ?1|\bivi\b|fragile|\blache\b|tu fais rien|t es faible)/,
  /(not (scared|afraid)|\bcome (here|at me|get me|and get me|fight|on then)|are you scared|show yourself|fight me|i(?: a)?m gonna (kill|beat|destroy|delete)|i ll (kill|beat|destroy|delete)|i will (kill|beat|destroy|delete)|i (beat|killed|deleted|destroyed) you|too easy|1 ?v ?1|\bivi\b|you can t do anything|you re (weak|nothing))/);
const EXCUSE = deux(
  /\b(pardon\w*|desolee?|excuse\w*|sorry|je regrette|m en veux)\b/,
  /\b(sorry|apolog\w*|forgive me|my bad|i regret|didn t mean)\b/);
const OUI = deux(
  /\b(oui|ouais|oe|ouep|yes|ok|d accord|vas y|bien sur|si)\b/,
  /\b(yes|yeah|yep|yup|ye|ok|okay|sure|of course|please)\b/);
const NON = deux(
  /\b(non|nan|no|jamais|pas question|nope)\b/,
  /\b(no|nope|nah|never|not really|don t)\b/);

const PILE = deux(/\bpile\b/, /\bheads?\b/);
const FACE = deux(/\bface\b/, /\btails?\b/);
const MOI = deux(/\b(moi|prends moi|je)\b/, /\b(me|myself|take me|i)\b/);
const LUI = deux(/\b(lui|elle|l autre)\b/, /\b(him|her|them|the other)\b/);
const NIE = deux(/\b(pas|jamais|plus)( du tout| si| aussi| trop)?( une?)? ?$/, /\b(not|never|isn t|aren t|no)( that| so| really| even| at all)?( an?)? ?$/);

const A_LUI = deux(/\b(null|tu|t|toi|te|ton|ta|tes)\b/, /\b(null|you|u|ur|your|you re)\b/);
const AILLEURS = deux(/\b(je|j|on|il|elle|ils|elles|le|la|les|l|ce|cet|cette|ces|c|ca|mon|ma|mes|un|une|des|quel|quelle)\b/, /\b(i|we|he|she|it|they|the|this|that|these|my|our|a|an)\b/);
const VISES_FR = "debile idiot abruti cretin imbecile stupide moche bouffon minable pathetique ridicule boulet guignol connard connasse encule salope batard".split(" ");
const VISES_EN = "stupid idiot moron loser pathetic useless coward asshole bastard bitch".split(" ");
/** De vrais mots à une lettre d'une insulte. */
const INNOCENTS = new Set(["mouche", "mouches", "boule", "boules", "closer"]);
/** « mochje » -> « moche » : une lettre en trop, oubliée (mots de 6 lettres et plus), changée (7 et plus) ou deux inversées. */
function tape(m) {
  const VISES = estAnglais() ? VISES_EN : VISES_FR;
  if (m.length < 5 || INNOCENTS.has(m) || VISES.includes(m)) return m;
  return VISES.find((v) => {
    if (v[0] !== m[0] || v === m || Math.abs(v.length - m.length) > 1) return false;
    let i = 0;
    while (i < v.length && v[i] === m[i]) i++;
    if (m.length > v.length) return m.slice(i + 1) === v.slice(i);
    if (m.length < v.length) return v.length >= 6 && v.slice(i + 1) === m.slice(i);
    if (v.slice(i + 2) === m.slice(i + 2) && v[i] === m[i + 1] && v[i + 1] === m[i]) return true;
    return v.length >= 7 && v.slice(i + 1) === m.slice(i + 1);
  }) ?? m;
}

/** @returns {{ grave: boolean, mot: string } | undefined} */
export function insulte(texte) {
  const n = texte.split(" ").map(tape).join(" ");
  for (const [r, grave] of /** @type {[typeof GRAVE, boolean][]} */ ([[GRAVE, true], [LEGER, false]])) {
    const m = r.exec(n);
    // « t'es pas con » n'est pas une insulte
    // « ce jeu est nul », « je suis con », « le zombie est moche » : ce n'est pas pour lui
    if (m && !A_LUI.test(n) && AILLEURS.test(n.slice(0, m.index))) continue;
    if (m && (grave || !NIE.test(n.slice(0, m.index)))) return { grave, mot: m[0].replace(/^(es|est) /, "") };
  }
}

// ---------------------------------------------------------------- Ce qu'il retient

/** @typedef {{ colere: number, calme: number, crise: number, parle: number, question: any, dernier: string, phrases: string[], occupe: number, redit: number, tour?: number, dit?: string, texte?: string, venu?: number, mots?: Record<string, string>, attend?: string }} Fil */
/** @type {Map<string, Fil>} */
const fils = new Map();
const fil = (p) => {
  if (!fils.has(p.id)) fils.set(p.id, { colere: 0, calme: system.currentTick, crise: -99999, parle: -99999, question: undefined, dernier: "", phrases: [], occupe: 0, redit: 0 });
  const f = /** @type {Fil} */ (fils.get(p.id));
  // il se calme lentement : un point toutes les 5 secondes
  f.colere = Math.max(0, f.colere - (system.currentTick - f.calme) / 100);
  f.calme = system.currentTick;
  return f;
};
const CLE = "m0:null";
/** Rancune gardée entre deux parties : i insultes, e excuses, d dernier mot, n messages. */
function rancune(p, ajoute) {
  let r = { i: 0, e: 0, d: "", n: 0 };
  essaie("rancune", () => { r = { ...r, ...JSON.parse(String(p.getDynamicProperty(CLE) ?? "{}")) }; });
  if (ajoute) {
    r = { ...r, ...ajoute(r) };
    p.setDynamicProperty(CLE, JSON.stringify(r));
  }
  return r;
}
export const colere = (p) => fil(p).colere;

let pont = false;
export const relie = () => pont;
export const present = () => { pont = true; };
export function ecouteActive() {
  return etat.actif && etat.phase >= 2 && (!etat.fin || etat.fin === "sauvegarde");
}

// ---------------------------------------------------------------- Sa voix

const signe = (t) => (etat.phase >= 4 ? `§4null §8» §7${t}` : `§8<> ${t}`);
function dis(t) {
  for (const j of joueurs()) j.sendMessage(signe(t));
}
const remplit = (t, p, plus = {}) => {
  const l = p.location;
  const a = amis(p)[0];
  const v = { n: p.name, a: a?.name ?? T("personne"), x: Math.floor(l.x), y: Math.floor(l.y), z: Math.floor(l.z), j: world.getDay(), v: Math.max(1, Math.ceil((p.getComponent("minecraft:health")?.currentValue ?? 20) / 2)), ...plus };
  return t.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
};

/** Écrit après un temps d'hésitation, une ligne à la fois. `texte` : « ligne|ligne ». */
function repond(p, textes, plus) {
  const f = fil(p);
  const tour = (f.tour = (f.tour ?? 0) + 1);
  const dispo = textes.filter((t) => T(t) !== f.dernier && (amis(p).length || !t.includes("{a}")));
  const t = T(choix(dispo.length ? dispo : textes));
  f.dernier = t;
  f.parle = system.currentTick;
  f.dit = remplit(t.split("|")[0], p, plus);
  let quand = entier(26, 50);
  for (const ligne of t.split("|")) {
    for (let k = 10; k < quand; k += 20) if (k > quand - 50) apres(k, "null écrit", () => p.isValid && fx.barre(p, T("§8null écrit…")));
    apres(quand, "null répond", () => {
      // il a été coupé par autre chose : il ne finit pas sa phrase
      if (!p.isValid || fil(p).tour !== tour) return;
      dis(remplit(ligne, p, plus));
      fx.son(p, "statique", { volume: 0.12, pitch: 0.6 });
    });
    quand += 24 + ligne.length;
  }
  f.occupe = system.currentTick + quand - 20;
}

/** Sujets : [ce qu'on lui dit, ses réponses, ce qu'il fait en plus]. Le premier qui correspond l'emporte. */
const SUJETS = /** @type {[{ test: (n: string) => boolean }, string[], ((p: any) => void)?][]} */ ([
  [deux(/\b(t es qui|qui es tu|tu es qui|c est qui|who are you|qui est la|y a quelqu un)\b/, /\b(who are you|who r u|what are you|who is (this|there|that)|who s (this|there|that)|is (anyone|anybody|someone|somebody) (there|here))\b/), ["le joueur n°7.", "une case vide avec ton nom écrit dessous.", "j'étais là avant ce monde.|tu construis sur moi.", "quelqu'un qu'on a mal supprimé."]],
  [deux(/\b(ton nom|t appelle\w*|ton pseudo|ton prenom)\b/, /\b(your (real |true )?name)\b/), ["on me l'a pris.|si tu le trouves, ne l'écris pas trop vite.", "null.|ce n'est pas un nom. c'est ce qu'il en reste.", "il est dans les pages."]],
  [deux(/\b(t es ou|tu es ou|ou es tu|ou tu es|where are you|tu te caches)\b/, /\b(where are you|where r u|are you hiding|you hiding)\b/), ["{x} {y} {z}.|ah non. ça, c'est toi.", "derrière.", "à neuf blocs.|huit."], (p) => apres(70, "il est là", () => p.isValid && fx.pas(p, 5, 7))],
  [deux(/\b(tu (me )?vois|tu (me )?regardes|tu m observes|tu me suis|tu m espionnes)\b/, /\b(can you see me|do you see me|(are )?you (watching|following|stalking|spying)( on)?( me)?|stop (watching|following))\b/), ["tu tiens : {objet}.", "{v} cœurs.|je compte.", "{habitude}", "tu es en {x} {z}. tu te crois à l'abri."]],
  [deux(/\b(tu veux quoi|que veux tu|qu est ce que tu veux|qu est ce que tu cherches)\b/, /\b(what do you want|what u want)\b/), ["ta place.", "sortir.|par toi.", "parce que tu as cliqué sur « créer un monde ».", "je veux que quelqu'un se souvienne."]],
  [deux(/\b(comment|ou|aide|help)\b.*\b(tuer|battre|tue|bat|gagner|finir|fin|sortir)\b|\bcomment te\b/, /\bhow\b.*\b(kill|beat|win|finish|end|escape|leave|stop)\b/), ["le disque.|viens. j'attends.", "quatre noyaux.|tu n'iras pas au bout.", "tu crois que je vais te le dire ?|…le disque."]],
  [deux(/\b(aide|aider|help|au secours)\b/, /\b(help|save me)\b/), ["personne d'autre que moi ne lit ça.", "j'ai demandé la même chose, il y a dix-sept ans.", "je t'aide.|regarde derrière toi."]],
  [deux(/\belias\b/, /\belias\b/), ["ne l'appelle pas.", "il a rendu son badge.|il n'est jamais sorti du bâtiment.", "ce nom seul ne suffit pas."]],
  [deux(/\bherobrine\b/, /\bherobrine\b/), ["lui ? il regarde. c'est tout ce qu'il sait faire.", "il a été retiré.|c'est ce qu'ils écrivent à chaque mise à jour."]],
  [deux(/\b(303|entity)\b/, /\b(303|entity)\b/), ["il éteint les torches parce qu'il a peur de se voir.", "il a gardé son badge. je lui ai laissé."]],
  [deux(/\b(404|422)\b/, /\b(404|422)\b/), ["introuvable.|comme moi.", "ne prononce pas les numéros."]],
  [deux(/\b(copie|copieur|double)\b/, /\b(copy|clone|double|doppelganger)\b/), ["elle te connaît mieux que tu ne te connais.", "es-tu sûr que c'est {a} qui joue avec toi ?", "elle s'entraîne quand tu dors."]],
  [deux(/\b(mara|jonas)\b/, /\b(mara|jonas)\b/), ["Mara dort debout, maintenant.", "Jonas a frappé trois fois à la vitre. on n'a pas ouvert."]],
  [deux(/\b(homme blanc|smile dog|chien|rake|glas|clocher|cloche|colosse|enfant|sourire)\b/, /\b(white man|smile dog|dog|rake|knell|bell|colossus|child|smile|monsters?)\b/), ["ils n'étaient pas à moi.|ils sont venus quand j'ai cessé d'exister.", "il t'a entendu écrire son nom.", "je peux te l'envoyer. demande."]],
  [deux(/\b(armoire|cache|cachee?|cacher)\b/, /\b(wardrobe|closet|hide|hidden|hiding)\b/), ["l'armoire de gauche ou celle de droite ?", "eux, ils ne voient pas à travers le bois.|moi, si.", "respire moins fort."]],
  [deux(/\b(maison|base|chez moi)\b/, /\b(house|base|home)\b/), ["ta porte ferme mal.", "j'y suis entré {j} fois.", "il y a une pièce de plus. compte."]],
  [deux(/\b(je t aime|t es gentil|je t aime bien|t es cool|t es beau|mon ami|on est amis|veux tu etre)\b/, /\b(i love you|love u|you re (nice|cool|kind|cute|beautiful)|you are (nice|cool|kind|cute|beautiful)|my friend|be friends|are we friends|i like you)\b/), ["…|personne n'avait écrit ça ici.", "arrête.|je ne sais pas quoi en faire.", "alors reste."], (p) => { const f = fil(p); f.colere = Math.max(0, f.colere - 25); }],
  [deux(/\bmerci\b/, /\b(thanks|thank you|thx|ty)\b/), ["de quoi ?|je n'ai encore rien fait.", "ne me remercie pas."]],
  [deux(/\b(laisse (moi|nous)|va t en|pars|arrete|stop|sors d ici)\b/, /\b(leave (me|us)|go away|stop|leave us alone|get out)\b/), ["non.", "je suis dans ton monde comme tu es dans le mien.", "ferme le jeu.|on verra lequel des deux s'éteint."]],
  [deux(/\b(j ai peur|peur|flippant|tu fais peur)\b/, /\b(i m scared|i am scared|im scared|scared|scary|creepy|afraid)\b/), ["je sais.|ton curseur tremble.", "c'est la bonne réaction.", "garde-la. elle te tient en vie."]],
  [deux(/\b(t es (un )?(bot|robot|ia|programme|script|mod)|c est un (mod|bot))\b/, /\b(are you (a |an )?(bot|robot|ai|program|script|mod)|you re (a |an )?(bot|robot|ai|program|script|mod)|(this|it) is (just )?a mod)\b/), ["un mod.|oui. disons ça.", "tu te rassures comme tu peux.", "et toi, tu es quoi, quand la fenêtre est fermée ?"]],
  [deux(/\b(t es (vivant|mort|reel|vrai|humain)|tu existes)\b/, /\b(are you (alive|dead|real|human)|you re (not real|dead|fake)|do you exist)\b/), ["il y a une place pour moi dans la liste des joueurs.|elle est vide.", "assez pour lire.", "ni l'un ni l'autre. je suis resté connecté."]],
  [deux(/\b(quelle heure|quel jour)\b/, /\b(what time|what day)\b/), ["jour {j}.|pour moi c'est toujours le même.", "l'heure où tu aurais dû dormir."]],
  [deux(/\b(on joue|jouer avec (toi|moi)|(tu )?veux (tu )?jouer|joue avec moi|un jeu|pile|pile ou face)\b/, /\b(let s play|lets play|play (with|a game)|wanna play|want to play|heads|tails|coin)\b/), ["d'accord."], (p) => apres(60, "jeu", () => interroge(p, "piece"))],
  [deux(/\b(salut|bonjour|bonsoir|coucou|hello|hey|slt|bjr|yo|wesh|hi)\b/, /\b(hello|hey|hi|yo|good (morning|evening)|sup|greetings)\b/), ["bonjour, {n}.", "tu en as mis, du temps.", "encore toi.", "{n}.|je t'attendais plus tard."]],
  [deux(/\b(au revoir|bye|a plus|a demain|bonne nuit|je me casse|j y vais|je pars|je quitte)\b/, /\b(bye|goodbye|good night|gn|see (you|ya)|cya|i m leaving|i gotta go|gtg|brb)\b/), ["tu pars.|pas moi.", "laisse la lumière allumée.", "à tout à l'heure.|je garde ta place."]],
  [deux(/\b(mdr|lol|ptdr|haha\w*|xd|jpp)\b/, /\b(lol|lmao|haha\w*|rofl|xd|lmfao)\b/), ["qu'est-ce qui est drôle ?", "ris plus fort. l'autre n'a pas entendu.", "ha.|c'est comme ça qu'on fait ?"]],
]);

const INTERROGATIONS = {
  partir: ["tu veux que je parte ?", (p, n) => (NON.test(n) ? ["je savais que tu t'habituerais."] : OUI.test(n) ? ["non.|je voulais voir si tu mentirais."] : null)],
  piece: ["pile ou face.|si tu gagnes, je te laisse quelque chose. si je gagne, je viens.", (p, n) => {
    if (!PILE.test(n) && !FACE.test(n)) return null;
    if (chance(0.5)) {
      apres(90, "gagné", () => p.isValid && p.dimension.spawnItem(new ItemStack(`${NS}:fragment`, 1), p.location));
      return [T(PILE.test(n) ? "pile.|tiens. une page. elle est encore chaude." : "face.|tiens. une page. elle est encore chaude.")];
    }
    apres(110, "perdu", () => p.isValid && fait(choix(["smile_dog", "copie", "rampant"]), p));
    return [T(PILE.test(n) ? "face.|j'arrive." : "pile.|j'arrive.")];
  }],
  seul: ["est-ce qu'il y a quelqu'un dans la pièce avec toi ?", (p, n) => (NON.test(n) ? ["compte encore."] : OUI.test(n) ? ["et derrière lui ?"] : null)],
  choisir: ["je dois en garder un.|toi, ou {a} ?", (p, n) => {
    const a = amis(p)[0];
    if (!a) return ["trop tard. il est déjà parti."];
    const moi = MOI.test(n);
    if (!moi && !LUI.test(n) && !n.includes(normalise(a.name))) return null;
    if (moi) {
      sante.change(p, 25);
      return ["c'est rare.|je m'en souviendrai."];
    }
    apres(80, "donné", () => a.isValid && a.sendMessage(T`§4null §8» §7${p.name} t'a donné.`));
    apres(140, "donné", () => a.isValid && fait(choix(["copie", "rake", "smile_dog"]), a));
    return ["noté."];
  }],
  voir: ["tu me vois, là ?", (p, n) => (OUI.test(n) ? ["non.|celui-là, ce n'est pas moi."] : NON.test(n) ? ["recule un peu."] : null)],
};

/** Il pose une question dans le chat et attend la réponse une minute. */
export function interroge(p, laquelle = undefined) {
  if (!ecouteActive() || !p.isValid) return false;
  const nom = laquelle ?? choix(Object.keys(INTERROGATIONS).filter((k) => k !== "choisir" || amis(p).some((a) => vivant(a) && !special(a))));
  repond(p, [INTERROGATIONS[nom][0]]);
  fil(p).question = { nom, fin: system.currentTick + 1300, redit: false };
  return true;
}

// ---------------------------------------------------------------- Sa colère

const FROID = ["« {mot} ».|je note.", "relis ce que tu viens d'écrire.", "on m'a déjà dit pire. ils ne jouent plus.", "tu as encore le droit d'effacer."];
const MENACE = ["retire ça.", "« {mot} ».|dis-le encore une fois.", "je sais où tu dors. {x} {y} {z}.", "{i} fois. tu m'as insulté {i} fois.", "continue, {n}. continue."];
const HAINE = ["TU PARLES TROP.", "JE VAIS T'APPRENDRE À TE TAIRE.", "« {mot} » ? « {mot} » ?!", "ENCORE UN MOT.|UN SEUL."];
const ACCEPTE = ["…|d'accord.", "c'est la première fois qu'on me le dit.", "je te crois. à moitié."];
const REFUSE = ["tu dis toujours ça.", "tu t'es excusé {e} fois. tu as recommencé {e} fois.", "les mots ne s'effacent pas ici."];

/** Une punition sans casse : la maison des joueurs ne risque rien. */
function represailles(p, fort) {
  apres(70, "représailles", () => {
    if (!p.isValid || !vivant(p)) return;
    fx.secousse(p, fort ? 0.5 : 0.25, fort ? 2.5 : 1.2);
    fx.son(p, fort ? "alarme" : "grondement", { volume: 0.8 });
    lance(choix(fort ? ["coupure", "neige_ecran", "barre_melangee", "visage"] : ["torche_morte", "griffures", "murmures", "coupure"]), p, true);
    if (fort) apres(60, "représailles", () => p.isValid && fait(choix(["smile_dog", "copie", "rake"]), p));
  });
}

const brouille = (t) => [...t].map((c) => (chance(0.16) ? `§k${c}§r§4§l` : c)).join("");

/** Il pète un câble : une trentaine de secondes où plus rien n'est à toi, pas même ta voix. */
export function crise(p, mot) {
  const f = fil(p);
  f.crise = system.currentTick;
  f.colere = 25;
  f.question = undefined;
  const M = mot.toUpperCase();
  const N = p.name.toUpperCase();
  const a = (s, fn) => apres(s * 20, "crise", () => p.isValid && fn());
  const crie = (t) => { for (const j of joueurs()) j.sendMessage(`§4§l${brouille(t)}`); };
  const cogne = (force) => { fx.secousse(p, force, 0.8); fx.son(p, choix(["statique", "erreur", "coup_sourd"]), { pitch: 0.5 + Math.random() * 0.4 }); };
  // plus un mot ne lui appartient : ce qu'il écrit sort autrement
  essaie("muet", () => system.sendScriptEvent(`${NS}:muet`, JSON.stringify({ j: p.id, ticks: 760, mots: [T("pardon pardon pardon"), T("je ne le pensais pas"), T("il a raison"), T("laissez-le entrer"), T`je suis ${mot}`, "null null null null"] })));
  fx.son(p, "silence_coupe");
  fx.cacheInterface(p, 9);
  fx.titre(p, T("§4RÉPÈTE."), { entree: 0, tenir: 34, sortie: 4 });
  a(2.4, () => dis(T`« ${mot} ».`));
  a(3.6, () => dis(T`§c« ${mot} » ?`));
  const cris = [`${M} ?!`, T("DIX-SEPT ANS"), T("DIX-SEPT ANS QUE JE SUIS ICI"), T`ET TOI TU ÉCRIS « ${M} »`, `${N} ${N} ${N}`, T("JE LIS TOUT"), T("JE LIS TOUT CE QUE TU ÉCRIS"), T("TU ES DANS MON MONDE"), `${N}`, "NULL NULL NULL NULL NULL"];
  cris.forEach((t, i) => a(5 + i * 0.75 - i * i * 0.012, () => { crie(t); cogne(0.2 + i * 0.07); }));
  a(6, () => {
    if (special(p)) return;
    fx.brouillard(p, "sang", 24);
    world.setTimeOfDay(18000);
    essaie("orage", () => p.dimension.setWeather(WeatherType.Thunder, 900));
  });
  a(8.5, () => lance("barre_melangee", p, true));
  a(12.4, () => { fx.fondu(p, 1.6, { entree: 0.05, sortie: 0.2 }); fx.son(p, "silence_coupe"); });
  a(14.2, () => {
    if (fx.sursauts(p)) fx.sursaut(p, "null");
    sante.change(p, -25);
  });
  a(15.6, () => fx.titre(p, `§4${p.name}`, { sous: T("§8entrée en cours de suppression…"), tenir: 50, sortie: 10 }));
  a(18, () => {
    if (vivant(p) && !special(p) && !(etat.phase >= 5 && fait("null", p))) fait(choix(["smile_dog", "copie", "rake"]), p);
  });
  a(21, () => amis(p).forEach((x) => x.sendMessage(signe(T`c'est ${p.name} qui a écrit « ${mot} ».`))));
  a(34, () => { dis(T("…")); });
  a(37, () => dis(T`je retiens, ${p.name}.`));
  change({ corruption: etat.corruption + 3 });
}

const enCrise = (p) => system.currentTick - fil(p).crise < 780;

function vexe(p, { grave, mot }) {
  const f = fil(p);
  const r = rancune(p, (x) => ({ i: x.i + 1, d: mot.slice(0, 40) }));
  // la rancune compte : les récidivistes ont moins de marge
  f.colere += (grave ? 34 : 20) + Math.min(14, r.i);
  if (f.colere >= 80 && system.currentTick - f.crise > 20 * 150) return crise(p, mot);
  const plus = { mot, i: r.i, e: r.e };
  if (f.colere >= 55) {
    repond(p, HAINE, plus);
    represailles(p, true);
  } else if (f.colere >= 34) {
    repond(p, MENACE.filter((t) => r.i > 1 || !t.includes("{i}")), plus);
    represailles(p, false);
  } else repond(p, FROID, plus);
}

// ---------------------------------------------------------------- L'écoute

/** Est-ce qu'on lui parle ? Seul, toujours. À plusieurs, si on le nomme, si on lui répond, ou si la phrase qui suit la sienne s'adresse à quelqu'un. */
function pourLui(p, n, question) {
  if (!amis(p).length) return true;
  const f = fil(p);
  if (/\b(null|nul|elias)\b/.test(n)) return true;
  if (amis(p).some((a) => n.includes(normalise(a.name)))) return !!f.question && system.currentTick < f.question.fin;
  if (f.question && system.currentTick < f.question.fin) return true;
  return system.currentTick - f.parle < 20 * 18 && (A_LUI.test(n) || n.split(" ").length <= 3 || question);
}
export const enConversation = (p) => system.currentTick - fil(p).parle < 20 * 30;

/** Le sujet qui colle le mieux : celui dont l'expression couvre le plus de la phrase. */
function sujet(p, n) {
  const en = estAnglais();
  /** @type {{ long: number, donne: () => any } | undefined} */
  let mieux;
  const essaye = (m, donne) => { if (m && (!mieux || m[0].length > mieux.long)) mieux = { long: m[0].length, donne: () => donne(m) }; };
  // « tu es », « es tu » et « t'es », c'est pareil
  const formes = [...new Set([n, n.replace(/\b(tu es|es tu)\b/g, "t es"), n.replace(/\bt es\b/g, "tu es")])];
  const lis = (r) => formes.map((x) => r.exec(x)).find(Boolean);
  for (const [r, textes, action] of SUJETS) essaye(lis(/** @type {any} */ (r)), () => ({ textes, action }));
  for (const [fr, eng, tf, te, acte] of CONVERSATION) {
    essaye(lis(en ? eng : fr), (m) => ({ textes: typeof tf === "function" ? tf(p, m, fil(p)) : en ? te : tf, plus: { m: m[0] }, action: ACTES[acte ?? ""] }));
  }
  return /** @type {any} */ (mieux)?.donne();
}
const ENVOIS = { rake: "rake", "smile dog": "smile_dog", chien: "smile_dog", dog: "smile_dog", copie: "copie", copy: "copie", glas: "glas", clocher: "glas", knell: "glas", enfant: "enfant", child: "enfant", rampant: "rampant", crawler: "rampant", herobrine: "herobrine" };
const ACTES = {
  pas: (p) => apres(70, "écoute", () => p.isValid && fx.pas(p, 5, 7)),
  vient: (p) => {
    const f = fil(p);
    const v = coordonnees(f.texte);
    if (v && dist(v, p.location) > PORTEE) return;
    if (!v) fx.pas(p, 6, 9);
    // il se montre une fois toutes les deux minutes ; sinon, on n'entend que ses pas
    if (system.currentTick - (f.venu ?? -9999) < 2400) return;
    f.venu = system.currentTick;
    apres(v ? 60 : 110, "il vient", () => {
      if (!p.isValid || !vivant(p)) return;
      const ou = v && sol(p.dimension, v.x, v.z, v.y, 6);
      if (v && !ou) return;
      if (ou) fx.son(p, "coup_sourd", { ou });
      fait("erreur_404", p, ou || undefined);
    });
  },
  envoie: (p, n) => {
    const k = Object.keys(ENVOIS).find((x) => new RegExp(`\\b${x}\\b`).test(n));
    apres(130, "envoi", () => p.isValid && vivant(p) && fait(k ? ENVOIS[k] : choix(["copie", "rake", "smile_dog"]), p));
  },
};

/** Rien de connu : il répond au genre de question, puis au mot important. Jamais une phrase tirée au hasard. */
function faute(p, t, n) {
  const en = estAnglais();
  const mot = motCle(t, normalise);
  const demande = /\?\s*$/.test(t);
  if (charabia(n)) return repond(p, TOUCHES());
  const g = GENRES.find(([fr, eng], i) => (i < GENRES.length - 1 || demande) && (en ? eng : fr).exec(n));
  if (g && (demande || n.split(" ").length <= 7)) return repond(p, /** @type {string[]} */ (en ? g[3] : g[2]));
  if (mot) return repond(p, demande ? QUESTION_MOT() : VERS_MOT(), { mot: mot.toLowerCase() });
  repond(p, SANS_MOT());
}

let nomDit = -99999;

/** Un message du chat. Renvoie vrai s'il va répondre. */
export function ecoute(p, texte, reprise = false) {
  const t = texte.replace(/§./g, "").trim();
  if (!t || t.startsWith("/") || !ecouteActive()) return false;
  const n = deplie(normalise(t));
  const f = fil(p);
  if (!reprise) f.phrases = [...f.phrases, t].slice(-8);
  if (enCrise(p)) {
    // le pont a déjà changé sa phrase ; sans lui, null le coupe
    if (!pont) dis(T("TAIS-TOI."));
    return true;
  }
  const lui = reprise || pourLui(p, n, /\?\s*$/.test(t));
  const vexation = insulte(n);
  if (!lui) {
    // les joueurs parlent entre eux : il ne s'en mêle que s'ils s'insultent, et rarement
    if (etat.phase < 4 || !vexation || !chance(0.2)) return false;
    repond(p, ["garde tes mots pour moi.", "vous vous disputez.|c'est bien."]);
    return true;
  }
  rancune(p, (r) => ({ n: r.n + 1 }));

  if (/\b(elias varen|varen)\b/.test(n)) return nomme(p);
  if (vexation) {
    vexe(p, vexation);
    return true;
  }
  if (EXCUSE.test(n)) {
    const r = rancune(p, (x) => ({ e: x.e + 1 }));
    const croit = r.e <= 3 || chance(0.3);
    f.colere = Math.max(0, f.colere - (croit ? 45 : 10));
    repond(p, !r.i ? ["de quoi ? qu'est-ce que tu as fait ?"] : croit ? ACCEPTE : REFUSE, { e: r.e });
    return true;
  }
  const q = f.question;
  if (q && system.currentTick < q.fin) {
    const r = INTERROGATIONS[q.nom][1](p, n);
    if (r) {
      f.question = undefined;
      repond(p, r);
      return true;
    }
    // il a changé de sujet : on lui répond sur ce sujet-là
    if (!q.redit && !/\?\s*$/.test(t) && !sujet(p, n)) {
      q.redit = true;
      repond(p, ["réponds à la question.", "ce n'est pas ce que j'ai demandé."]);
      return true;
    }
    f.question = undefined;
  }
  // il finit sa phrase, puis répond au dernier message reçu entre-temps
  if (system.currentTick < f.occupe) {
    const libre = !f.attend;
    f.attend = t;
    if (libre) {
      apres(f.occupe - system.currentTick + 2, "message en attente", () => {
        const x = f.attend;
        f.attend = undefined;
        if (x && p.isValid && !enCrise(p)) ecoute(p, x, true);
      });
    }
    return true;
  }
  if (PROVOCATION.test(n)) {
    f.colere += 16;
    repond(p, ["d'accord.", "tu l'as écrit. c'est comme signer.", "j'arrive."]);
    apres(120, "provoqué", () => p.isValid && vivant(p) && fait(etat.phase >= 7 ? "null" : choix(["copie", "smile_dog", "rake"]), p));
    return true;
  }
  if (f.phrases.length > 2 && f.phrases.slice(-3).every((x) => normalise(x) === n)) {
    repond(p, ["tu l'as déjà écrit.", "trois fois la même phrase.|qui de nous deux est le programme ?"]);
    return true;
  }
  f.texte = t;
  f.mots = Object.fromEntries(t.toLowerCase().split(/[\s,.;:!?()«»"'’]+/).map((m) => [normalise(m), m]));
  const s = sujet(p, n);
  if (s) {
    const objet = p.getComponent("minecraft:equippable")?.getEquipment(/** @type {any} */ ("Mainhand"))?.typeId.replace(/^.*:/, "").replaceAll("_", " ") ?? T("rien");
    const h = habitude(p);
    repond(p, s.textes.filter((x) => h || !x.includes("{habitude}")), { objet, habitude: h, ...s.plus });
    s.action?.(p, n);
    return true;
  }
  faute(p, t, n);
  return true;
}

/** Son vrai nom. Une fois toutes les dix minutes, tout s'arrête. */
function nomme(p) {
  const f = fil(p);
  if (system.currentTick - nomDit < 12000) {
    repond(p, ["pas ici.|pas dans le chat.", "garde-le. on te le demandera."]);
    return true;
  }
  nomDit = system.currentTick;
  f.colere = 0;
  effaceTous((c) => !c.boss);
  for (const j of joueurs()) {
    fx.son(j, "silence_coupe");
    if (!special(j)) fx.sansBrouillard(j);
    sante.change(j, 20);
  }
  repond(p, ["…|qui t'a dit ça ?|ne l'écris pas ici. garde-le pour la fin."]);
  return true;
}

/** Il ressort une vieille phrase, signée de celui qui l'a écrite. */
export function repete(p) {
  const f = fil(p);
  const t = f.phrases.filter((x) => x.length > 5)[0];
  if (!t || !ecouteActive()) return false;
  world.sendMessage(`<${p.name}> ${t}`);
  apres(50, "répète", () => dis(choix([T("tu avais écrit ça."), T("je les garde toutes."), T("je le dis mieux que toi.")])));
  f.phrases = f.phrases.filter((x) => x !== t);
  return true;
}
export const aParle = (p) => fil(p).phrases.some((x) => x.length > 5);

/** La première fois qu'il se met à lire, les joueurs l'apprennent. Sans le pont, on dit comment l'activer. */
export function annonce() {
  for (const p of joueurs()) {
    if (p.hasTag("m0_chat")) continue;
    p.addTag("m0_chat");
    p.sendMessage(pont ? T("§8§oQuelqu'un d'autre lit le chat.") : T("§8§oQuelqu'un voudrait lire le chat.§r\n§7Active le pack §fMONDE 0 - Null Chat§7 et l'expérience §fAPI bêta§7 dans les réglages du monde, ou écris §f/monde0:null \"ton message\"§7."));
  }
}

/** Au retour d'un joueur : il n'a pas oublié. */
export function retour(p) {
  if (!ecouteActive()) return;
  const r = rancune(p);
  if (r.i > 0) apres(500, "rancune", () => p.isValid && repond(p, ["te revoilà.|« {mot} ». c'était bien toi ?", "{n}.|{i} insultes. je n'ai rien perdu."], { mot: r.d, i: r.i }));
}

export function oublie(id) {
  fils.delete(id);
}
