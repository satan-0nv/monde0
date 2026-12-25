export const PHASES = [
  { nom: "Silence", seuil: 0, ecart: 330, annonce: null },
  { nom: "Présence", seuil: 15, ecart: 210, annonce: "§8Tu n'as pas créé ce monde. Tu l'as rouvert." },
  { nom: "Observation", seuil: 40, ecart: 170, annonce: "§8Quelque chose a appris ton nom." },
  { nom: "Contact", seuil: 75, ecart: 140, annonce: "§7Ne réponds pas si on t'appelle." },
  { nom: "Intrusion", seuil: 120, ecart: 115, annonce: "§7Ils savent où tu dors." },
  { nom: "Corruption", seuil: 170, ecart: 95, annonce: "§cSECTEUR 5 ILLISIBLE. LE MONDE CONTINUE QUAND MÊME." },
  { nom: "Effacement", seuil: 230, ecart: 80, annonce: "§fIl a commencé par les bords. Il arrive." },
  { nom: "NULL", seuil: 300, ecart: 65, annonce: "§4§lnull" },
];

export const PAGES = [
  { phase: 1, titre: "Testeur n°7", texte: "Je m'appelle Elias Varen. On m'a payé pour marcher.\n\nC'était tout le travail : ouvrir un monde, marcher, noter ce qui casse, fermer le monde. On était neuf testeurs. Le premier monde, celui qui servait de modèle à tous les autres, on l'appelait le Monde 0.\n\nPersonne ne savait qui l'avait généré." },
  { phase: 1, titre: "Les bruits", texte: "Dans le Monde 0, il y avait un bruit sourd sous le sol. Toujours. On a cru à un défaut du son.\n\nPuis Mara a coupé le son du jeu.\n\nElle l'entendait encore." },
  { phase: 2, titre: "Le premier joueur", texte: "Un homme aux yeux blancs se tient au loin. Il ne court pas, il n'attaque pas. Il regarde.\n\nLes autres l'appellent Herobrine et inventent des histoires de frère mort. Moi j'ai lu les registres : c'est le premier joueur jamais connecté. Personne n'a enregistré sa déconnexion.\n\nIl n'est pas méchant. Il attend que quelqu'un ferme le monde." },
  { phase: 2, titre: "L'employé 303", texte: "Le badge 303 a été désactivé un vendredi. Il avait essayé de publier ce qu'on avait trouvé.\n\nLe lundi, son compte jouait encore. Capuche blanche, yeux rouges. Il éteint nos lumières.\n\nJe crois qu'il veut nous empêcher de voir quelque chose. Je crois qu'il nous protège." },
  { phase: 2, titre: "Les bêtes", texte: "Compte les pattes. Regarde les yeux.\n\nLe jeu sait fabriquer une vache. La chose qui vit ici a seulement VU des vaches. Elle essaie. De loin, c'est presque ça.\n\nN'approche pas de celle qui ne broute pas." },
  { phase: 2, titre: "Une lampe", texte: "Fer, verre, redstone. Une pile tient six minutes, et tu n'en auras jamais assez : garde du cuivre.\n\nElle grésille quand l'un d'eux approche. Ce n'est pas un défaut. C'est moi qui l'ai voulu.\n\nQuand elle s'éteint d'un coup alors que la pile est pleine, ne la crois pas. Attends. Respire." },
  { phase: 3, titre: "Ma copie", texte: "Aujourd'hui je me suis vu devant la maison. Mon nom au-dessus de ma tête. Il m'a écrit de venir.\n\nMara est sortie le rejoindre, elle croyait que c'était moi.\n\nSi quelqu'un porte ton nom, il porte aussi l'envie d'être le seul." },
  { phase: 3, titre: "L'enfant", texte: "Il pleure la nuit. Cache son visage. Le plus jeune des testeurs avait amené son fils un samedi, juste pour lui montrer.\n\nN'accours pas. Il a peur de ceux qui courent.\n\nApproche ACCROUPI, lentement. Il garde des pages dans ses poches." },
  { phase: 3, titre: "Ce que je vois", texte: "J'ai demandé à Mara si elle voyait l'homme au fond du couloir. Elle a dit non.\n\nLe noir me ronge. Le jour, un repas chaud et le sommeil me réparent. À deux, on tient mieux.\n\nCeux qui n'existent pas ne laissent pas de traces, et un coup les efface.\n\nMais il faut oser frapper." },
  { phase: 3, titre: "Fais passer le mot", texte: "Un chien s'est assis devant ma fenêtre. Il souriait avec des dents d'homme.\n\nIl ne veut pas mordre. Il veut qu'on parle de lui, c'est comme ça qu'il se copie.\n\nNe cours pas. Regarde-le bien en face, sans bouger, jusqu'à ce qu'il s'ennuie.\n\nVoilà. Maintenant toi aussi tu sais qu'il existe." },
  { phase: 3, titre: "L'armoire", texte: "J'ai passé la nuit dans l'armoire du couloir. Il est venu jusqu'à la porte. Je voyais ses pieds entre les lames.\n\nIl ne voit pas à travers le bois. Il écoute.\n\nAccroupis-toi et ne respire plus tant qu'il est devant. Reprends ton souffle quand il s'éloigne. Et entre avant qu'il te voie : sinon, il sait ouvrir." },
  { phase: 4, titre: "Il lit", texte: "J'ai écrit dans le chat, pour rire : « il y a quelqu'un ? »\n\nIl a répondu avant que j'appuie sur Entrée.\n\nIl répond à presque tout. Il retient ce qu'on lui dit, et il le ressort des jours plus tard. Jonas l'a insulté quatre fois. À la quatrième, ce n'était plus Jonas qui écrivait.\n\nSi tu l'as blessé, excuse-toi vite. Il ne croit les excuses que trois fois." },
  { phase: 4, titre: "Sous la pierre", texte: "Le Rampant vit là où tu mines. Il déteste la lumière, il fatigue vite : cours vers une torche et tiens bon.\n\nL'autre, celui aux grandes oreilles, n'a plus d'yeux. Il ne te cherche pas. Il t'ÉCOUTE.\n\nAccroupis-toi. Ne casse rien. Ne saute pas. Laisse-le passer." },
  { phase: 4, titre: "Mara", texte: "Mara ne dort plus dans son lit. Elle dort debout, au pied du mien.\n\nSes cheveux ont poussé. Elle répète une adresse mémoire.\n\nQuand je lui parle, elle ouvre la bouche beaucoup trop grand." },
  { phase: 4, titre: "Trois griffures", texte: "Jonas appelait ça le Rake. Il frappe une fois, puis recule pour voir ce que tu fais.\n\nTrois passages, jamais plus. Jonas les a comptés sur sa porte.\n\nLa quatrième marque, c'est Jonas qui l'a faite, de l'intérieur." },
  { phase: 4, titre: "La Veilleuse", texte: "J'ai fabriqué une lampe. Six lingots de fer, deux d'or, une torche au milieu.\n\nLa lumière ne leur fait rien. C'est ce qu'elle rappelle qui les chasse : quelqu'un, quelque part, a laissé une veilleuse allumée pour un enfant.\n\nElle met du temps à se rallumer. Compte." },
  { phase: 4, titre: "La nuit rouge", texte: "Une nuit, la lune s'est ouverte. Tout ce que j'ai décrit dans ces pages est sorti en même temps.\n\nLes lits ne marchent plus, ces nuits-là. Rien ne sert de courir, il en revient toujours.\n\nOn était quatre au coucher du soleil. À l'aube, j'ai compté deux fois. On était deux." },
  { phase: 4, titre: "L'un de nous", texte: "Jonas m'a écrit : « viens, j'ai trouvé un truc ». Jonas était assis à côté de moi. Il ne touchait pas son clavier.\n\nIl choisit quelqu'un, il lui promet de le rendre, et il lui demande une petite chose contre un ami. Une seule.\n\nAllume la Veilleuse près de celui dont tu doutes. Et si elle ne montre rien, demande-toi qui t'a fait douter." },
  { phase: 4, titre: "Les couloirs", texte: "Il y a des endroits où le monde n'a pas été terminé. Si tu passes à travers, tu arrives derrière.\n\nMoquette humide. Papier jaune. Des néons qui bourdonnent sur des milliards de pièces vides.\n\nTant que ça bourdonne, tu es seul.\n\nLes obsidiennes sans maison y mènent aussi. Touche le Rien au milieu." },
  { phase: 5, titre: "404", texte: "Ce n'est pas un monstre. C'est une question sans réponse.\n\nQuand le monde cherche quelque chose qui a été effacé, il trouve un trou en forme de cette chose. Error 404 est ce trou, et il a appris à marcher.\n\nIl cherche ce qu'il était. Il ouvre tout. Il mélange tout. Il te trouvera avant de se trouver." },
  { phase: 5, titre: "Ce que j'ai dans les poches", texte: "Une boîte à musique : ils s'arrêtent pour l'écouter, je n'ai jamais su pourquoi. Du sel : ils ne passent pas le cercle. Un détecteur qui bipe quand ils approchent, et qui ment quand je suis fatigué.\n\nLe talkie de Mara marche encore. Quelqu'un y répond.\n\nEt une lame, noire à la garde. Je l'ai faite pour lui. Je n'ai pas pu m'en servir." },
  { phase: 5, titre: "Dans le noir", texte: "Le Sourire n'a pas de corps parce que personne n'a jamais éclairé assez pour en voir un.\n\nChaque fois que tu clignes, il est plus près.\n\nReste dans la lumière. Il n'existe que là où elle manque." },
  { phase: 5, titre: "Le clocher", texte: "On n'a jamais construit d'église. Un soir, il y avait un clocher sur la colline.\n\nLe matin, il était plus près.\n\nIl sonne une fois par nom. Le mien a sonné en septième. Ne regarde pas ce qui lui sert de battant.\n\nIl entend la course et la pioche de très loin. Le Glas ne passe pas sous un toit : reste à l'abri, il finit par repartir." },
  { phase: 5, titre: "Mon bureau", texte: "La porte marquée E.V. est quelque part dans les couloirs. Derrière, l'étage où l'on travaillait tous les neuf.\n\nLe code de la salle des serveurs est noté en quatre morceaux, sur les bureaux. J'ai laissé là-bas le badge de 303 et mes dernières pages.\n\nQuand la porte s'ouvre, l'alarme réveille Mara. Repère la sortie AVANT." },
  { phase: 6, titre: "L'Homme blanc", texte: "Il est la couleur d'une page vide. C'est lui qui efface.\n\nQuand la direction a ordonné de supprimer le Monde 0, c'est lui qu'elle a lancé. Un simple programme de nettoyage. Il fait son travail depuis dix-sept ans.\n\nIL NE BOUGE PAS TANT QU'ON LE REGARDE. Recule. Ne te retourne pas. Ne cligne pas." },
  { phase: 6, titre: "Au-dessus des arbres", texte: "Le Colosse ne nous voit pas. On est trop petits, trop récents.\n\nIl marche autour du monde depuis qu'il y a un monde. Je crois que le bruit sourd, sous le sol, c'est seulement lui.\n\nJ'espère que c'est seulement lui." },
  { phase: 6, titre: "422", texte: "Entité non traitable. Le serveur comprend la demande, mais refuse d'obéir.\n\nIl se montre toujours en trois exemplaires. Deux tremblent, parce qu'ils font semblant.\n\nFrappe celui qui ne bouge pas." },
  { phase: 7, titre: "Null", texte: "On ne peut pas supprimer un joueur connecté. Alors on a supprimé tout le reste : son nom, sa peau, sa position, son histoire.\n\nIl reste un joueur dont chaque champ est vide. Null.\n\nChaque monde créé depuis est écrit par-dessus lui. Il sent chacun de tes blocs. Il ne te hait pas. Il veut être à ta place, n'importe quelle place." },
  { phase: 7, titre: "La chaise vide", texte: "Un monde a besoin d'un null. C'est ce que personne n'avait compris.\n\nOn peut l'effacer, on peut le relever. On peut aussi s'asseoir à sa place. Les créatures ne te toucheront plus : elles attendront tes ordres.\n\nMais tes amis, eux, seront toujours en bas. Et tu les entendras poser chaque bloc." },
  { phase: 7, titre: "Elias", texte: "Le Disque Zéro ouvre le Monde 0. Brise les quatre noyaux, il redeviendra assez réel pour mourir.\n\nOn te demandera de choisir. SUPPRIMER est un mensonge : on a déjà essayé, c'est comme ça qu'il est né.\n\nSi tu as toutes mes pages, il y a un autre bouton. Il suffit de lui rendre un nom.\n\nMoi, je ne peux pas. Regarde mes mains. Je n'ai plus que le contour.\n\nLe testeur n°7, c'était lui. C'était moi." },
];

/** Bestiaire : `phase` = premiere apparition possible, `vie` = duree de presence en secondes. */
/** Ce qui n'est pas une créature, mais qu'on n'oublie pas. */
export const PHENOMENES = {
  maison: { nom: "La Maison déformée", note: "Elle est à toi, à un détail près. Le détail change." },
  couloirs: { nom: "Les Couloirs", note: "Jaunes, humides, sans fin. Il y a des armoires. Il y a une raison." },
  bureau: { nom: "Le Bureau d'E.V.", note: "Neuf places, quatre morceaux de code, une alarme." },
  nuit_rouge: { nom: "La Nuit rouge", note: "Tout sort en même temps, jusqu'à l'aube. Personne ne dort. Ceux qui tiennent sont récompensés." },
  traitre: { nom: "L'Infecté", note: "L'un de vous obéit, quatre minutes. La Veilleuse le révèle et le guérit. Seulement à plusieurs." },
  monde_zero: { nom: "Le Monde 0", note: "Quatre noyaux, et quelqu'un au milieu." },
};

export const MONSTRES = {
  herobrine: { nom: "Herobrine", phase: 1, vie: 50, hauteur: 2, note: "Observe de loin. Disparaît si on approche ou si on le fixe. N'attaque que ceux qui le frappent." },
  vache_creuse: { nom: "La Vache creuse", phase: 2, vie: 150, hauteur: 2, note: "Une bête immobile qui te fixe. Garde tes distances : elle se lève." },
  entite_303: { nom: "Entity 303", phase: 2, vie: 60, hauteur: 2, note: "Éteint les torches et fuit quand on le regarde. Laisse parfois une page." },
  copie: { nom: "La Copie", phase: 3, vie: 75, hauteur: 2, note: "Porte ton nom. T'invite à venir. N'y va pas." },
  enfant: { nom: "L'Enfant", phase: 3, vie: 90, hauteur: 2, note: "Approche accroupi et il te donnera une page. Cours vers lui et tu le regretteras." },
  rampant: { nom: "Le Rampant", phase: 4, vie: 50, hauteur: 1, note: "Chasse sous terre. La lumière forte le ralentit et le fait fuir." },
  ecouteur: { nom: "L'Écouteur", phase: 4, vie: 100, hauteur: 3, note: "Aveugle. Accroupis-toi, ne casse rien, ne saute pas." },
  dormeur: { nom: "La Dormeuse", phase: 4, vie: 40, hauteur: 3, note: "Debout au pied du lit au réveil. Ne la frappe pas, elle s'en va." },
  erreur_404: { nom: "Error 404", phase: 5, vie: 45, hauteur: 2, note: "Se téléporte, corrompt le sol, mélange ta barre d'objets. Trois coups le dispersent." },
  sourire: { nom: "Le Sourire", phase: 5, vie: 70, hauteur: 2, note: "N'existe que dans le noir. Reste près d'une lumière." },
  homme_blanc: { nom: "L'Homme blanc", phase: 6, vie: 100, hauteur: 4, note: "Immobile tant qu'on le regarde. Ne lui tourne pas le dos." },
  smile_dog: { nom: "Smile Dog", phase: 3, vie: 80, hauteur: 1, note: "Ne cours pas. Fixe-le sans bouger jusqu'à ce qu'il parte. Dans ton dos, il se rapproche." },
  rake: { nom: "Le Rake", phase: 4, vie: 70, hauteur: 2, note: "Frappe puis recule, trois fois. Profite de ses replis pour t'abriter ou le toucher." },
  glas: { nom: "Le Glas", phase: 5, vie: 120, hauteur: 7, note: "Un clocher qui marche. Il entend la course et le minage de loin. Mets-toi sous un toit." },
  entite_422: { nom: "Entity 422", phase: 6, vie: 60, hauteur: 2, note: "Trois silhouettes. Frappe celle qui ne tremble pas." },
  geant: { nom: "Le Colosse", phase: 6, vie: 75, hauteur: 4, note: "Traverse l'horizon. Reste loin de ses pieds." },
  null: { nom: "Null", phase: 7, vie: 60, hauteur: 2, note: "Un joueur dont il ne reste que l'absence." },
};

export const CHUCHOTEMENTS = [
  ["…", "tu es seul ?", "il y a quelqu'un d'autre", "ne ferme pas le jeu"],
  ["je te vois", "derrière", "pourquoi tu construis ici", "ce lit est le mien"],
  ["ouvre la porte", "{nom}", "{nom} tu m'entends", "arrête de miner", "tu respires fort"],
  ["ce n'est pas ton corps", "on a gardé ta place", "il manque une page", "ne te retourne pas"],
  ["{nom} = null", "rends-moi mon nom", "il efface les bords", "le disque tourne encore"],
];

export const PANNEAUX = [
  ["JE SUIS\nTOUJOURS ICI", "NE DORS PAS\nICI", "TU ÉTAIS\nDÉJÀ VENU"],
  ["CE N'EST PAS\nUNE VACHE", "{nom}", "ARRÊTE DE\nCREUSER", "IL ÉCOUTE"],
  ["NE LE QUITTE PAS\nDES YEUX", "404\nNOM INTROUVABLE", "ELIAS\n2009 - NULL", "{x} {y} {z}\nCE SERA LÀ"],
];

export const ERREURS = [
  "[Scripting][error]-TypeError: cannot read property 'name' of null    at <joueur> (monde0.js:7)",
  "[Entity][error]-Entity 303 | disconnected account is still sending input",
  "[World][error]-404 | chunk (0, 0) not found. Reading from 'monde_0' instead.",
  "[Player][warning]-{nom} | duplicate player found in world. Keeping the other one.",
  "[Sound][error]-Cannot stop sound 'under_floor': sound was never started.",
  "[Memory][error]-Write access denied: sector is alive.",
];
