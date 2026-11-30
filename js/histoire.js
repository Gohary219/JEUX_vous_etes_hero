/* ==========================================================
   HISTOIRE.JS — Les DONNÉES du jeu (aucun affichage ici)
   ----------------------------------------------------------
   Toute l'histoire est décrite sous forme d'objets.
   Le moteur (moteur.js) lit ces objets, et script.js les affiche.
   Ajouter un paragraphe = ajouter un objet, sans toucher au code.

   Forme d'un paragraphe :
   {
     lieu      : lieu du schéma (sert à la carte et à l'ambiance)
     titre     : titre affiché au-dessus du texte
     image     : nom de l'image (ou fonction qui choisit selon l'état)
     texte     : tableau de paragraphes
     enigme    : (optionnel) texte d'énigme mis en valeur
     aiguillage: (optionnel) fonction qui redirige vers un autre
                 paragraphe selon l'état (ex : tour déjà visitée)
     effets    : (optionnel) appliqués en arrivant :
                 { pv: +3, objet: 'epee', drapeau: 'recit', effetImage: 'assombrir' }
     choix     : liste de choix (voir plus bas)
     combat    : (optionnel) combat au dé contre l'ogre
     fin       : (optionnel) identifiant de la fin atteinte
   }

   Forme d'un choix :
   {
     texte  : libellé du bouton
     vers   : paragraphe suivant (texte, ou fonction selon l'état)
     si     : (optionnel) condition d'affichage → choix conditionnel
     badge  : (optionnel) petite étiquette (« Orbe », « 6 PV »…)
     effets : (optionnel) effets appliqués au moment du choix
     epreuve: (optionnel) épreuve au dé { seuil, reussite, echec }
   }
   ========================================================== */

// ---------- Petites fonctions de condition ----------
// Elles renvoient une fonction qui reçoit l'état du joueur
// et répond true / false. Elles rendent les données lisibles :
// si: possede('lumiere')  se lit « si le joueur possède la lumière ».

const possede = objet => etat => etat.inventaire.includes(objet);
const nePossedePas = objet => etat => !etat.inventaire.includes(objet);
const drapeau = nom => etat => Boolean(etat.drapeaux[nom]);
const sansDrapeau = nom => etat => !etat.drapeaux[nom];
const pvAuMoins = n => etat => etat.pv >= n;
const tous = (...conditions) => etat => conditions.every(condition => condition(etat));

// ---------- Réglages généraux ----------

const REGLES = {
    pvDepart: 10,
    pvMax: 10,
    paragrapheDepart: 'prologue',
    paragrapheEpuise: 'finEpuise', // où l'on va quand les PV tombent à 0
    pvBaume: 3                     // PV rendus par le baume de seconde chance
};

// ---------- Objets de l'inventaire ----------

const OBJETS = {
    lumiere:   { nom: 'Orbe de lumière', image: 'img/lumiere.png',   description: 'Éclaire les ténèbres de la caverne et du lac.' },
    epee:      { nom: 'Épée du lac',     image: 'img/epee.png',      description: 'Une lame scintillante, arrachée au lac noir.' },
    bouclier:  { nom: 'Bouclier d\'acier', image: 'img/bouclier.png', description: 'Absorbe une partie des coups.' },
    baume:     { nom: 'Baume de Valbrume', image: 'img/baume.svg',   description: 'Vous sauve une fois si vos PV tombent à 0.' },
    parchemin: { nom: 'Parchemin scellé', image: 'img/parchemin.svg', description: '« Seul ton vrai nom, prononcé sans haine… »' }
};

// ---------- Lieux du schéma (carte des choix) ----------
// x / y : position sur la carte, en pourcentage.
// liens : chemins dessinés entre les lieux (repris de schemaHistoire.png).

const LIEUX = {
    foret:    { nom: 'La forêt',          x: 50, y: 14 },
    grotte:   { nom: 'La caverne',        x: 20, y: 38 },
    ogre:     { nom: 'Le repaire',        x: 20, y: 80 },
    tour:     { nom: 'La tour',           x: 80, y: 30 },
    magicien: { nom: 'Le sommet',         x: 50, y: 52 },
    prairie:  { nom: 'La clairière',      x: 80, y: 60 },
    batisse:  { nom: 'La bâtisse',        x: 80, y: 88 }
};

const LIENS = [
    ['foret', 'grotte'], ['grotte', 'ogre'],
    ['foret', 'tour'], ['tour', 'magicien'],
    ['tour', 'prairie'], ['prairie', 'batisse']
];

// ---------- Les fins ----------

const FINS = {
    victoire:     { numero: 1,  type: 'victoire', titre: 'Le cœur de l\'ogre' },
    secrete:      { numero: 2,  type: 'secrete',  titre: 'Le vrai nom' },
    fuite:        { numero: 3,  type: 'fuite',    titre: 'La forge éteinte' },
    tenebres:     { numero: 4,  type: 'mort',     titre: 'Englouti par les ténèbres' },
    lac:          { numero: 5,  type: 'mort',     titre: 'Le baiser du lac' },
    chute:        { numero: 6,  type: 'mort',     titre: 'Le rire du magicien' },
    lumiereNoire: { numero: 7,  type: 'mort',     titre: 'L\'éclair de lumière noire' },
    pics:         { numero: 8,  type: 'mort',     titre: 'Les pics de la caverne' },
    marmite:      { numero: 9,  type: 'mort',     titre: 'La marmite' },
    massue:       { numero: 10, type: 'mort',     titre: 'Le coup de massue' },
    epuise:       { numero: 11, type: 'mort',     titre: 'À bout de forces' }
};

// ---------- Les paragraphes ----------

const PARAGRAPHES = {

    /* ===================== PROLOGUE ===================== */

    prologue: {
        lieu: 'foret',
        titre: 'Valbrume, avant l\'aube',
        image: 'foret.jpg',
        texte: [
            'À Valbrume, la forge de Bran est froide pour la première fois depuis vingt ans. Cette nuit, un ogre a défoncé la porte de l\'atelier et emporté Maëlle, la fille du forgeron, sous les yeux de son père.',
            'Bran vous a serré les mains sans un mot. Vous avez pris la route avant l\'aube, avec pour seul bagage votre courage et les empreintes énormes que la bête a laissées dans la boue.',
            'Les traces mènent droit à la forêt de Brumenoire.'
        ],
        choix: [
            { texte: 'Entrer dans la forêt', vers: 'foret' }
        ]
    },

    /* ===================== SCÈNE 1 : LA FORÊT ===================== */

    foret: {
        lieu: 'foret',
        titre: 'La forêt',
        image: 'foret.jpg',
        texte: [
            'Le héros poursuit un ogre monstrueux qui a enlevé la fille du forgeron. Il l\'a suivi jusque dans une forêt dense et inquiétante. Les arbres étouffent la lumière et chaque craquement de branche lui rappelle la présence de l\'ogre et le danger pour la jeune fille.',
            'Vous avancez à pas silencieux dans la forêt, vos yeux scrutant chaque ombre. L\'ogre est proche et, quelque part dans cette obscurité, la fille du forgeron est prisonnière.',
            'Devant vous, le chemin se divise : à gauche, une caverne sombre et étroite, d\'où s\'échappent des échos inquiétants ; à droite, une construction en pierre ancienne, peut-être un fort ou une tour, qui semble encore habitée.'
        ],
        // Texte plus court quand on revient au carrefour
        texteRetour: [
            'Vous voici de nouveau au carrefour de Brumenoire. Le vent fait gémir les branches, et le temps presse pour la fille du forgeron.',
            'À gauche, la caverne sombre. À droite, la tour de pierre.'
        ],
        choix: [
            { texte: 'Aller à gauche vers la caverne obscure', vers: 'grotteEntree' },
            { texte: 'Aller à droite vers la construction en pierre', vers: 'tourDevant' },
            { texte: 'Suivre la plainte étouffée qui monte des fourrés', vers: 'foretCri', si: sansDrapeau('chasseur'), badge: 'Détour' }
        ]
    },

    foretCri: {
        lieu: 'foret',
        titre: 'Une plainte dans les fourrés',
        image: 'foret.jpg',
        texte: [
            'Vous écartez les ronces. Un homme est à terre, la jambe prise dans un collet de fer rouillé. C\'est un chasseur de Valbrume ; il vous reconnaît et vous supplie à voix basse de l\'aider.',
            'Entre les troncs, deux yeux jaunes brillent. Un loup, attiré par l\'odeur du sang, tourne autour de vous en grondant. Ouvrir le piège prendra du temps, et le loup n\'attendra pas.'
        ],
        choix: [
            {
                texte: 'Ouvrir les mâchoires du piège',
                epreuve: {
                    seuil: 3,
                    reussite: { vers: 'foretChasseur', texte: 'Le piège cède dans un claquement sec.' },
                    echec:    { vers: 'foretLoup',     texte: 'Le fer résiste… et le loup bondit !' }
                }
            },
            { texte: 'L\'abandonner et revenir au carrefour', vers: 'foret', effets: { drapeau: 'chasseur' } }
        ]
    },

    foretChasseur: {
        lieu: 'foret',
        titre: 'La reconnaissance du chasseur',
        image: 'foret.jpg',
        effets: { objet: 'baume', drapeau: 'chasseur' },
        texte: [
            'Les mâchoires de fer s\'ouvrent dans un claquement sec. Le loup, effrayé par le bruit, détale dans les fourrés.',
            'Le chasseur vous glisse une petite fiole dans la main : « Du baume de Valbrume. Si un jour vos forces vous quittent, il vous ramènera. » Puis il ajoute, plus bas : « N\'allez jamais vers le lac sans lumière. Personne n\'en revient. »'
        ],
        choix: [
            { texte: 'Revenir au carrefour', vers: 'foret' }
        ]
    },

    foretLoup: {
        lieu: 'foret',
        titre: 'Les crocs du loup',
        image: 'foret.jpg',
        effets: { pv: -3, drapeau: 'chasseur' },
        texte: [
            'Le piège résiste. Le loup profite de votre hésitation et bondit : ses crocs se referment sur votre bras avant que vous ne parveniez à le repousser d\'un coup de pied.',
            'Quand vous vous relevez, le chasseur a disparu dans la nuit en traînant la jambe. Votre bras saigne abondamment.'
        ],
        choix: [
            { texte: 'Panser votre bras et revenir au carrefour', vers: 'foret' }
        ]
    },

    /* ===================== SCÈNE 2 : LA TOUR ===================== */

    tourDevant: {
        lieu: 'tour',
        titre: 'La tour',
        image: 'tour.jpg',
        // Une fois l'orbe obtenue, la tour n'a plus rien à offrir
        aiguillage: etat => (etat.inventaire.includes('lumiere') ? 'tourFinie' : null),
        texte: [
            'Après avoir choisi le chemin à droite dans la forêt, le héros arrive devant une tour en pierre ancienne. Malgré son apparence abîmée par le temps, la tour semble habitée : de la fumée s\'échappe d\'une cheminée branlante, et on entend des craquements venant de l\'intérieur.',
            'L\'air est lourd et chargé de tension. L\'ogre pourrait s\'y trouver, et la fille du forgeron être retenue à l\'intérieur ou à proximité.',
            'Vous vous tenez devant la tour. Ses murs sont couverts de lierre, et certaines pierres semblent prêtes à tomber. Pourtant, des signes de vie sont présents : une lumière vacille à travers une fenêtre fissurée et de petits bruits proviennent de l\'intérieur. Devant vous, le chemin se divise à nouveau.'
        ],
        choix: [
            { texte: 'À gauche : rentrer dans la tour', vers: 'tourEscalier' },
            { texte: 'À droite : partir vers la clairière', vers: 'prairieEntree' },
            { texte: 'En arrière : revenir vers la forêt', vers: 'foret' }
        ]
    },

    tourFinie: {
        lieu: 'tour',
        titre: 'Le pied de la tour',
        image: 'tour.jpg',
        texte: [
            'Je n\'ai plus rien à faire ici. Je ferais mieux de retourner en arrière ou d\'avancer vers la clairière.'
        ],
        choix: [
            { texte: 'Avancer vers la clairière', vers: 'prairieEntree' },
            { texte: 'Retourner vers la forêt', vers: 'foret' }
        ]
    },

    tourEscalier: {
        lieu: 'tour',
        titre: 'L\'escalier effondré',
        image: 'tour.jpg',
        texte: [
            'La porte cède sans un bruit. À l\'intérieur, un escalier en colimaçon grimpe dans la pénombre, éclairé de loin en loin par des bougies qui ne semblent jamais fondre.',
            'À mi-hauteur, les marches s\'arrêtent net : un pan entier de l\'escalier s\'est effondré, et le vide vous sépare de la suite. Sur votre gauche, une porte basse s\'ouvre sur une pièce poussiéreuse.'
        ],
        choix: [
            {
                texte: 'Sauter par-dessus le vide',
                epreuve: {
                    seuil: 3,
                    reussite: { vers: 'magicienAccueil', texte: 'Vous atterrissez souplement de l\'autre côté.' },
                    echec:    { vers: 'magicienAccueil', texte: 'Vos doigts glissent : vous vous rattrapez de justesse, les genoux en sang.', effets: { pv: -3 } }
                }
            },
            { texte: 'Passer par la pièce poussiéreuse', vers: 'tourBibliotheque' }
        ]
    },

    tourBibliotheque: {
        lieu: 'tour',
        titre: 'La bibliothèque oubliée',
        image: 'tour.jpg',
        effets: { drapeau: 'portrait' },
        texte: [
            'C\'est une bibliothèque abandonnée. Des grimoires moisissent sur les étagères, et un escalier de service, étroit mais intact, monte vers les étages.',
            'Au-dessus de la cheminée éteinte, un portrait attire votre regard : un homme à la barbe grise, la main posée sur l\'épaule d\'un garçon au sourire timide. Sur le cadre, une plaque ternie : « Orvald et son fils, au printemps de la comète ».'
        ],
        choix: [
            { texte: 'Monter par l\'escalier de service', vers: 'magicienAccueil' }
        ]
    },

    /* ===================== SCÈNE 6 : LE MAGICIEN ===================== */

    magicienAccueil: {
        lieu: 'magicien',
        titre: 'Le sommet de la tour',
        image: 'magicien.jpg',
        texte: [
            'Le héros monte tout en haut de la tour. Au sommet, il découvre un magicien étrange, apparemment fou mais bienveillant.',
            'Devant vous se tient un magicien à l\'allure dégingandée, ses vêtements flottant comme animés par un souffle invisible. Il vous sourit et vous invite à vous asseoir.',
            '« Ah, enfin un visiteur ! », dit-il d\'une voix chantante. « Prenez donc une collation et une boisson chaude, vous en aurez besoin pour la suite. »'
        ],
        choix: [
            { texte: 'Accepter la collation', vers: 'magicienCollation' },
            { texte: 'Refuser poliment : le temps presse', vers: 'magicienBalcon' },
            { texte: 'Demander qui est l\'enfant du portrait', vers: 'magicienPortrait', si: drapeau('portrait'), badge: 'Portrait' }
        ]
    },

    magicienCollation: {
        lieu: 'magicien',
        titre: 'Thé à la menthe et pain d\'épices',
        image: 'magicien.jpg',
        effets: { pv: 3, drapeau: 'recit' },
        texte: [
            'Le thé est brûlant et sent la menthe sauvage ; le pain d\'épices fond sur la langue. Une chaleur douce chasse la fatigue de vos membres.',
            'Le magicien vous regarde manger avec une tendresse étrange. « Mon fils aussi avait votre appétit… », murmure-t-il. « Aldric. Une sorcière l\'a maudit il y a dix hivers, et je ne l\'ai jamais revu. » Il détourne les yeux et se lève brusquement.'
        ],
        choix: [
            { texte: 'Le suivre vers le balcon', vers: 'magicienBalcon' }
        ]
    },

    magicienPortrait: {
        lieu: 'magicien',
        titre: 'Le portrait',
        image: 'magicien.jpg',
        effets: { drapeau: 'recit' },
        texte: [
            'Le sourire du magicien se fige. Il reste longtemps silencieux, les doigts crispés sur sa tasse.',
            '« Aldric. Mon fils. Il avait un cœur d\'or et des colères terribles. Une sorcière l\'a maudit il y a dix hivers, et il a disparu dans la forêt. » Il se lève, la voix brisée. « Venez. Vous n\'êtes pas monté jusqu\'ici pour écouter un vieil homme. »'
        ],
        choix: [
            { texte: 'Le suivre vers le balcon', vers: 'magicienBalcon' }
        ]
    },

    magicienBalcon: {
        lieu: 'magicien',
        titre: 'L\'énigme du magicien',
        image: 'magicien.jpg',
        texte: [
            'Le magicien vous conduit vers le balcon. De là, vous apercevez la caverne sombre de la forêt.',
            '« Là-bas vit l\'ogre qui a enlevé la fille du forgeron. Il est féroce et la caverne est truffée de pièges. Aucune lumière ne pénètre dans son antre. Si vous voulez survivre et espérer secourir la jeune fille, vous aurez besoin d\'un objet utile… Mais pour l\'obtenir, vous devez répondre à mon énigme : »'
        ],
        enigme: 'Je ne peux pas être vue,\nmais je guide tous les pas.\nSans moi, le voyageur se perd.\nQui suis-je ?',
        choix: [
            { texte: 'Le vent', vers: 'finChute' },
            { texte: 'La lumière', vers: 'magicienLumiere' },
            { texte: 'L\'ombre', vers: 'finChute' }
        ]
    },

    magicienLumiere: {
        lieu: 'magicien',
        titre: 'L\'orbe de lumière',
        image: 'magicien.jpg',
        effets: { objet: 'lumiere' },
        texte: [
            'Le magicien sourit et vous tend un objet magique lumineux : un orbe de lumière, que vous ajoutez à votre inventaire.',
            'Il explique que cet objet permettra d\'éclairer la caverne et d\'éviter les pièges. Le héros redescend en bas de la tour. Il n\'a désormais plus que deux choix.'
        ],
        choix: [
            { texte: 'Retourner dans la forêt pour prendre le chemin de la caverne', vers: 'foret' },
            { texte: 'Aller vers la plaine', vers: 'prairieEntree' }
        ]
    },

    /* ===================== SCÈNE 3 : LA CLAIRIÈRE ===================== */

    prairieEntree: {
        lieu: 'prairie',
        titre: 'La clairière',
        image: 'prairie.jpg',
        aiguillage: etat => (etat.inventaire.includes('epee') ? 'prairieFinie' : null),
        texte: [
            'Après avoir quitté la tour, le héros s\'avance dans une clairière lugubre. Au bout, un lac noir reflète à peine les arbres environnants. Plus il s\'approche, plus l\'obscurité devient oppressante.',
            'Un lac noir se dessine devant vous, et l\'air devient glacial. Soudain, le noir total vous engloutit. Une force invisible vous attire vers le lac…'
        ],
        choix: [
            { texte: 'Brandir l\'orbe de lumière', vers: 'prairieLac', si: possede('lumiere'), badge: 'Orbe' },
            { texte: 'Lutter contre la force qui vous attire', vers: 'finTenebres', si: nePossedePas('lumiere') }
        ]
    },

    prairieLac: {
        lieu: 'prairie',
        titre: 'La dame du lac',
        image: 'prairie.jpg',
        texte: [
            'L\'orbe s\'embrase dans votre main et repousse les ténèbres. Une épée scintillante surgit du lac, et une femme fantomatique apparaît, vous poussant doucement vers l\'arme.',
            'Sa voix n\'est qu\'un souffle glacé : « Prends-la… elle t\'attend depuis si longtemps… » Votre cœur bat à tout rompre, et vous sentez une présence menaçante derrière vous.'
        ],
        choix: [
            { texte: 'Saisir l\'épée qu\'elle vous tend', vers: 'finLac' },
            {
                texte: 'Vous écarter au dernier moment',
                epreuve: {
                    seuil: 3,
                    reussite: { vers: 'prairieEpee', texte: 'Vous pivotez d\'un mouvement rapide et précis.' },
                    echec:    { vers: 'prairieEpee', texte: 'Vous pivotez trop tard : la lame spectrale vous entaille l\'épaule.', effets: { pv: -2 } }
                }
            }
        ]
    },

    prairieEpee: {
        lieu: 'prairie',
        titre: 'L\'épée du lac',
        image: 'prairie.jpg',
        effets: { objet: 'epee' },
        texte: [
            'Au dernier moment, vous réussissez à vous écarter de la femme fantomatique. Emportée par son élan, elle s\'empale sur l\'épée à votre place et disparaît dans un cri silencieux.',
            'Vous récupérez l\'épée et l\'ajoutez à votre inventaire, tremblant mais vivant. Derrière le lac, vous apercevez une vieille bâtisse en bois !'
        ],
        choix: [
            { texte: 'Continuer après le lac vers le vieux bâtiment en bois', vers: 'batisseDevant' },
            { texte: 'Retourner en arrière vers la tour', vers: 'tourDevant' }
        ]
    },

    prairieFinie: {
        lieu: 'prairie',
        titre: 'Le lac apaisé',
        image: 'prairie.jpg',
        texte: [
            'Je n\'ai plus rien à faire ici. Je ferais mieux d\'aller voir la bâtisse ou de retourner en arrière !'
        ],
        choix: [
            { texte: 'Aller vers la vieille bâtisse en bois', vers: 'batisseDevant' },
            { texte: 'Retourner en arrière vers la tour', vers: 'tourDevant' }
        ]
    },

    /* ===================== SCÈNE 4 : LA BÂTISSE ===================== */

    batisseDevant: {
        lieu: 'batisse',
        titre: 'La bâtisse en bois',
        image: 'batiment.jpg',
        aiguillage: etat => (etat.inventaire.includes('bouclier') ? 'batisseFinie' : null),
        texte: [
            'Après avoir traversé le lac et récupéré l\'épée, le héros arrive devant une vieille bâtisse en bois, délabrée par le temps. Les planches grincent sous le vent, et la structure semble prête à s\'effondrer.',
            'La bâtisse semble abandonnée depuis des décennies. Cependant, en observant de plus près, vous découvrez une énigme gravée sur la pierre de la cheminée :'
        ],
        enigme: 'Je suis levé pour protéger,\nJe repousse ce qui menace.\nSans moi, le courage ne suffit pas.\nQui suis-je ?',
        choix: [
            { texte: 'Le casque', vers: 'finLumiereNoire' },
            { texte: 'Le bouclier', vers: 'batisseBouclier' },
            { texte: 'L\'épée', vers: 'finLumiereNoire' },
            { texte: 'Fouiller la bâtisse avant de répondre', vers: 'batisseFouille', si: sansDrapeau('fouille'), badge: 'Détour' }
        ]
    },

    batisseFouille: {
        lieu: 'batisse',
        titre: 'Le plancher pourri',
        image: 'batiment.jpg',
        texte: [
            'Vous poussez la porte. L\'intérieur sent la cendre froide et le bois mouillé. Le plancher ploie dangereusement sous chacun de vos pas.',
            'Au fond de la pièce, un coffret repose sur une poutre, au-dessus d\'un trou béant. Pour l\'atteindre, il faudra s\'avancer sur les planches pourries.'
        ],
        choix: [
            {
                texte: 'Ramper jusqu\'au coffret',
                epreuve: {
                    seuil: 4,
                    reussite: { vers: 'batisseParchemin',     texte: 'Les planches gémissent, mais tiennent bon.' },
                    echec:    { vers: 'batisseEffondrement', texte: 'Un craquement sinistre… le plancher cède !' }
                }
            },
            { texte: 'Renoncer et retourner devant la cheminée', vers: 'batisseDevant', effets: { drapeau: 'fouille' } }
        ]
    },

    batisseParchemin: {
        lieu: 'batisse',
        titre: 'Le parchemin scellé',
        image: 'batiment.jpg',
        effets: { objet: 'parchemin', drapeau: 'fouille' },
        texte: [
            'Dans le coffret, un parchemin scellé de cire noire. Vous brisez le sceau.',
            'L\'écriture est fine et cruelle : « Toi qui as tant crié, deviens donc la bête de ta colère. Nul fer ne te rendra ton visage ; seul ton vrai nom, prononcé sans haine, brisera ce que j\'ai fait. » En guise de signature, un simple dessin : un œil fermé.'
        ],
        choix: [
            { texte: 'Retourner devant la cheminée', vers: 'batisseDevant' }
        ]
    },

    batisseEffondrement: {
        lieu: 'batisse',
        titre: 'La chute',
        image: 'batiment.jpg',
        effets: { pv: -2, drapeau: 'fouille' },
        texte: [
            'Une planche cède sous votre genou. Vous basculez dans le vide et heurtez durement le sol de la cave.',
            'Le coffret est tombé avec vous et s\'est fracassé : ce qu\'il contenait n\'est plus que poussière humide. Vous remontez péniblement.'
        ],
        choix: [
            { texte: 'Retourner devant la cheminée', vers: 'batisseDevant' }
        ]
    },

    batisseBouclier: {
        lieu: 'batisse',
        titre: 'La cachette secrète',
        image: 'batiment.jpg',
        effets: { objet: 'bouclier' },
        texte: [
            'La cheminée en pierre s\'ouvre lentement, révélant une cachette secrète. À l\'intérieur se trouve un bouclier en acier, que le héros ajoute à son inventaire.',
            'Le héros est désormais mieux protégé pour le combat final contre l\'ogre.'
        ],
        choix: [
            { texte: 'Retourner en arrière vers la clairière', vers: 'prairieEntree' }
        ]
    },

    batisseFinie: {
        lieu: 'batisse',
        titre: 'La cheminée ouverte',
        image: 'batiment.jpg',
        texte: [
            'Je n\'ai plus rien à faire ici. Il va être temps d\'aller voir ce qu\'il se passe dans la grotte !'
        ],
        choix: [
            { texte: 'Retourner en arrière vers la clairière', vers: 'prairieEntree' }
        ]
    },

    /* ===================== SCÈNE 7 : LA CAVERNE ===================== */

    grotteEntree: {
        lieu: 'grotte',
        titre: 'La caverne sombre',
        // Sans lumière, on ne voit rien : image noire
        image: etat => (etat.inventaire.includes('lumiere') ? 'grotte.jpg' : 'fond-noir.jpg'),
        texte: [
            'Le héros se tient devant l\'entrée de la caverne. L\'air à l\'intérieur est glacial, et une obscurité totale y règne. Les murs sont humides, le sol irrégulier, et chaque bruit résonne de façon inquiétante.',
            'Vous pénétrez dans la caverne. L\'obscurité est totale, et l\'air est lourd. Le moindre pas est dangereux et les échos de vos mouvements vous font frissonner. Vous savez que l\'ogre vit quelque part plus loin.'
        ],
        choix: [
            { texte: 'Lever l\'orbe de lumière', vers: 'grotteEclairee', si: possede('lumiere'), badge: 'Orbe' },
            { texte: 'Avancer dans l\'obscurité', vers: 'finPics', si: nePossedePas('lumiere') },
            { texte: 'Rebrousser chemin vers la forêt', vers: 'foret' }
        ]
    },

    grotteEclairee: {
        lieu: 'grotte',
        titre: 'Le gouffre',
        image: 'grotte.jpg',
        texte: [
            'La caverne s\'illumine grâce à l\'objet lumineux. Vous pouvez voir clairement le chemin, éviter les pièges et avancer sans encombre.',
            'Mais bientôt, le sol s\'arrête au bord d\'un gouffre. Un pont de corde rongé par l\'humidité enjambe le vide. Le long de la paroi, une corniche étroite permet peut-être de passer… si l\'on a encore la force de s\'agripper à la roche.'
        ],
        choix: [
            {
                texte: 'Traverser le pont de corde',
                epreuve: {
                    seuil: 3,
                    reussite: { vers: 'grotteAntre', texte: 'Le pont tangue, mais tient bon.' },
                    echec:    { vers: 'grotteAntre', texte: 'Une planche se brise ! Vous vous hissez de l\'autre côté, les mains en sang.', effets: { pv: -3 } }
                }
            },
            { texte: 'Longer la corniche à la force des bras', vers: 'grotteAntre', si: pvAuMoins(6), badge: '6 PV' }
        ]
    },

    grotteAntre: {
        lieu: 'grotte',
        titre: 'Au cœur de la caverne',
        image: 'grotte.jpg',
        texte: [
            'La progression vers le cœur de la caverne et l\'ogre devient possible. Une odeur de fumée et de viande bouillie monte des profondeurs.',
            'Tout près, vous entendez le crépitement d\'un feu… et une voix de jeune fille qui fredonne pour se donner du courage.'
        ],
        choix: [
            { texte: 'Avancer prudemment vers l\'ogre et la fille du forgeron', vers: 'ogreRepaire' }
        ]
    },

    /* ===================== SCÈNE 8 : LE REPAIRE DE L'OGRE ===================== */

    ogreRepaire: {
        lieu: 'ogre',
        titre: 'Le repaire de l\'ogre',
        image: 'ogre.jpg',
        texte: [
            'Le héros arrive dans une grande salle humide et sombre, éclairée par le feu de la marmite bouillante. La fille du forgeron est enfermée dans une cage en bois au fond de la salle. L\'ogre, énorme et menaçant, s\'active autour de sa marmite, certainement pour y préparer un repas macabre.',
            'Alors que vous entrez dans la pièce, l\'ogre vous voit. Il se redresse, massue à la main, et pousse un grondement guttural : « Ah… un invité imprévu ! Vous allez rejoindre votre amie ici ! »',
            'Il s\'avance vers vous, sa massue prête à frapper. La tension est à son comble…'
        ],
        choix: [
            {
                texte: 'Affronter l\'ogre',
                // Les trois fins de la consigne selon l'inventaire
                vers: etat => {
                    const epee = etat.inventaire.includes('epee');
                    const bouclier = etat.inventaire.includes('bouclier');
                    if (epee && bouclier) return 'ogreCombat';
                    if (epee) return 'finMassue';
                    return 'finMarmite';
                }
            },
            { texte: 'Prononcer son vrai nom : « Aldric ! »', vers: 'finSecrete', si: tous(drapeau('recit'), possede('parchemin')), badge: 'Secret' },
            { texte: 'Fuir et abandonner la fille du forgeron', vers: 'finFuite' }
        ]
    },

    ogreCombat: {
        lieu: 'ogre',
        titre: 'Le combat',
        image: 'ogre.jpg',
        texte: [
            'Vous levez le bouclier et tirez l\'épée. L\'ogre fait tournoyer sa massue au-dessus de sa tête en ricanant.',
            'Il faudra le toucher deux fois pour en venir à bout. Sur 4, 5 ou 6, vous frappez. En dessous, c\'est l\'ogre qui frappe, et votre bouclier n\'absorbe qu\'une partie du choc.'
        ],
        combat: {
            coupsNecessaires: 2,
            seuil: 4,
            victoire: 'finVictoire'
        },
        // Même pendant le combat, la fin secrète reste possible
        choix: [
            { texte: 'Baisser l\'épée et crier : « Aldric ! »', vers: 'finSecrete', si: tous(drapeau('recit'), possede('parchemin')), badge: 'Secret' }
        ]
    },

    /* ===================== LES FINS ===================== */

    finVictoire: {
        lieu: 'ogre',
        titre: 'Victoire',
        image: 'victoire.jpg',
        fin: 'victoire',
        texte: [
            'Le héros attaque avec son épée. L\'ogre tente de l\'éviter et lui assène un coup de massue. Grâce au bouclier, le héros bloque le coup puissant.',
            'Profitant de l\'ouverture, il contre-attaque et transperce le cœur de l\'ogre avec son épée. L\'ogre s\'effondre, vaincu.',
            'Le héros libère la fille du forgeron de sa cage. Elle est saine et sauve, et l\'aventure se termine triomphalement. Ce soir-là, à Valbrume, la forge de Bran se rallume.'
        ]
    },

    finSecrete: {
        lieu: 'ogre',
        titre: 'Le vrai nom',
        image: 'victoire.jpg',
        fin: 'secrete',
        texte: [
            'Vous levez la main, paume ouverte. D\'une voix claire, sans la moindre haine, vous appelez : « Aldric ! »',
            'La massue s\'immobilise à un pouce de votre tête. L\'ogre vacille, porte ses énormes mains à son visage… et sa peau grise se fendille comme une vieille écorce. Là où se tenait la bête, un jeune homme tombe à genoux, en larmes.',
            'Ensemble, vous libérez la fille du forgeron. Cette nuit-là, au sommet de la tour, une lumière brille plus fort que jamais : un père a retrouvé son fils. Personne n\'est mort, et c\'est peut-être la plus belle des victoires.'
        ]
    },

    finFuite: {
        lieu: 'ogre',
        titre: 'La forge éteinte',
        image: 'fond-noir.jpg',
        fin: 'fuite',
        texte: [
            'Vous reculez pas à pas, puis vous courez. Derrière vous, les cris de la jeune fille se mêlent au rire de l\'ogre.',
            'Vous êtes vivant. Mais à Valbrume, la forge de Bran ne se rallumera jamais, et vous ne pourrez plus jamais croiser son regard.'
        ]
    },

    finTenebres: {
        lieu: 'prairie',
        titre: 'Englouti par les ténèbres',
        image: 'prairie.jpg',
        effets: { effetImage: 'assombrir' },
        fin: 'tenebres',
        texte: [
            'Vous luttez de toutes vos forces, mais vos pieds glissent sur l\'herbe gelée. Le noir total vous engloutit.',
            'Le héros meurt mystérieusement, sans jamais savoir ce qui l\'a frappé.'
        ]
    },

    finLac: {
        lieu: 'prairie',
        titre: 'Le baiser du lac',
        image: 'died.jpg',
        fin: 'lac',
        texte: [
            'Vos doigts se referment sur la garde. Aussitôt, la main fantomatique se pose sur la vôtre, glacée comme l\'hiver. « Enfin… », souffle-t-elle.',
            'L\'eau noire monte autour de vos chevilles, de vos genoux, de votre poitrine. Vous rejoignez sous la surface tous ceux qui, avant vous, ont voulu prendre l\'épée.'
        ]
    },

    finChute: {
        lieu: 'magicien',
        titre: 'Le rire du magicien',
        image: 'died.jpg',
        fin: 'chute',
        texte: [
            'Le visage du magicien se tord, son rire devient hystérique. Il pousse soudain le héros du balcon.',
            'Le héros meurt de la chute, fin dramatique immédiate.'
        ]
    },

    finLumiereNoire: {
        lieu: 'batisse',
        titre: 'L\'éclair de lumière noire',
        image: 'died.jpg',
        fin: 'lumiereNoire',
        texte: [
            'Une force mystérieuse surgit de la bâtisse, et le héros est instantanément désintégré, disparu dans un éclair de lumière noire.'
        ]
    },

    finPics: {
        lieu: 'grotte',
        titre: 'Les pics de la caverne',
        image: 'died.jpg',
        fin: 'pics',
        texte: [
            'L\'obscurité totale vous empêche de voir quoi que ce soit. Vous avancez, mais votre pied heurte un trou rempli de pics en bois que vous ne pouviez pas voir.',
            'Vous tombez et êtes mortellement blessé. Fin dramatique immédiate.'
        ]
    },

    finMarmite: {
        lieu: 'ogre',
        titre: 'La marmite',
        image: 'died.jpg',
        fin: 'marmite',
        texte: [
            'Le héros tente de se défendre, mais il est complètement désarmé. L\'ogre l\'attrape sans effort, le ligote et le place dans la marmite à côté de la fille du forgeron.',
            'La scène se termine tragiquement pour les deux victimes.'
        ]
    },

    finMassue: {
        lieu: 'ogre',
        titre: 'Le coup de massue',
        image: 'died.jpg',
        fin: 'massue',
        texte: [
            'Le héros frappe de toutes ses forces avec son épée. L\'ogre esquive habilement et riposte d\'un violent coup de massue, tuant instantanément le héros.',
            'La fille du forgeron reste prisonnière et le sort du héros est scellé.'
        ]
    },

    finEpuise: {
        lieu: null, // on peut mourir d'épuisement n'importe où : on garde le dernier lieu
        titre: 'À bout de forces',
        image: 'died.jpg',
        fin: 'epuise',
        texte: [
            'Vos jambes se dérobent. Vos blessures ont eu raison de vous, et le monde se brouille lentement.',
            'Quelque part dans Brumenoire, la fille du forgeron attend un sauveur qui ne viendra pas.'
        ]
    }
};
