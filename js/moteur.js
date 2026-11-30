/* ==========================================================
   MOTEUR.JS — Les RÈGLES du jeu
   ----------------------------------------------------------
   Ce fichier ne touche jamais à la page (pas de document.*).
   Il reçoit l'état du joueur, applique les règles, et renvoie
   ce qui s'est passé sous forme d'« événements » :
     { type: 'pv', valeur: -3 }      → le joueur a perdu 3 PV
     { type: 'objet', objet: 'epee' } → un objet a été ramassé
     { type: 'baume' }               → le baume l'a sauvé
     { type: 'effetImage', nom }     → effet visuel demandé
   C'est script.js qui transforme ces événements en animations.

   Avantage : on peut tester toutes les règles sans navigateur
   (voir tests/test-parcours.js).
   ========================================================== */

// ---------- Création de l'état ----------

// L'état contient TOUT ce qui décrit une partie en cours.
// C'est cet objet qui est sauvegardé dans le localStorage.
function creerEtat() {
    return {
        paragraphe: REGLES.paragrapheDepart,
        pv: REGLES.pvDepart,
        pvMax: REGLES.pvMax,
        inventaire: [],      // identifiants d'objets : 'lumiere', 'epee'…
        drapeaux: {},        // ce que le joueur a fait / appris : { recit: true }
        historique: [],      // paragraphes visités, dans l'ordre
        combat: null,        // { coups, tours, journal } pendant le combat
        enAttente: null,     // destination après un jet de dé (anti-triche au rechargement)
        fin: null,           // identifiant de la fin atteinte
        stats: { choix: 0, des: 0, desReussis: 0, degats: 0, soins: 0, debut: Date.now() }
    };
}

// ---------- Petits outils ----------

// Une valeur des données peut être fixe ('foret.jpg')
// ou calculée selon l'état (etat => ...). Cette fonction gère les deux cas.
function evaluer(valeur, etat) {
    return typeof valeur === 'function' ? valeur(etat) : valeur;
}

function lireParagraphe(id) {
    const paragraphe = PARAGRAPHES[id];
    if (!paragraphe) {
        throw new Error('Paragraphe introuvable : ' + id);
    }
    return paragraphe;
}

function lancerDe(alea = Math.random) {
    return Math.floor(alea() * 6) + 1;
}

// ---------- Lecture d'un paragraphe selon l'état ----------

// Ne garde que les choix dont la condition « si » est remplie
function choixVisibles(id, etat) {
    const choix = lireParagraphe(id).choix || [];
    return choix.filter(c => !c.si || c.si(etat));
}

// Texte complet, ou texte court si l'on revient dans un lieu déjà vu
function texteDuParagraphe(id, etat) {
    const paragraphe = lireParagraphe(id);
    const visites = etat.historique.filter(x => x === id).length;
    if (paragraphe.texteRetour && visites > 1) {
        return paragraphe.texteRetour;
    }
    return paragraphe.texte;
}

function imageDuParagraphe(id, etat) {
    return evaluer(lireParagraphe(id).image, etat);
}

// ---------- Points de vie ----------

function modifierPV(etat, delta, evenements) {
    const avant = etat.pv;
    etat.pv = Math.max(0, Math.min(etat.pvMax, etat.pv + delta));
    const variation = etat.pv - avant;

    if (variation < 0) etat.stats.degats -= variation;
    if (variation > 0) etat.stats.soins += variation;
    if (variation !== 0) evenements.push({ type: 'pv', valeur: variation });

    // Seconde chance : le baume du chasseur ramène le héros une fois
    if (etat.pv === 0 && etat.inventaire.includes('baume')) {
        etat.inventaire = etat.inventaire.filter(o => o !== 'baume');
        etat.pv = REGLES.pvBaume;
        evenements.push({ type: 'baume', valeur: REGLES.pvBaume });
    }
}

function estMort(etat) {
    return etat.pv <= 0;
}

// ---------- Effets ----------

// Applique un objet « effets » des données et renvoie la liste des événements
function appliquerEffets(effets, etat) {
    const evenements = [];
    if (!effets) return evenements;

    if (effets.pv) {
        modifierPV(etat, effets.pv, evenements);
    }
    if (effets.objet && !etat.inventaire.includes(effets.objet)) {
        etat.inventaire.push(effets.objet);
        evenements.push({ type: 'objet', objet: effets.objet });
    }
    if (effets.drapeau) {
        etat.drapeaux[effets.drapeau] = true;
    }
    if (effets.effetImage) {
        evenements.push({ type: 'effetImage', nom: effets.effetImage });
    }
    return evenements;
}

// ---------- Déplacements ----------

// Entre dans un paragraphe : suit les aiguillages, applique les effets,
// gère la mort par épuisement. Renvoie l'id final et les événements.
function entrerParagraphe(etat, id) {
    let paragraphe = lireParagraphe(id);

    // 1. Aiguillage : un lieu déjà « terminé » redirige ailleurs
    let securite = 0;
    while (paragraphe.aiguillage) {
        const autre = paragraphe.aiguillage(etat);
        if (!autre) break;
        id = autre;
        paragraphe = lireParagraphe(id);
        if (++securite > 10) throw new Error('Boucle d\'aiguillage sur ' + id);
    }

    // 2. On enregistre le passage
    etat.paragraphe = id;
    etat.enAttente = null;
    etat.historique.push(id);

    // 3. Effets d'arrivée (objets, PV, drapeaux…)
    const evenements = appliquerEffets(paragraphe.effets, etat);

    // 4. Plus de PV (et pas de baume) : direction la fin « À bout de forces »
    if (estMort(etat) && !paragraphe.fin) {
        const suite = entrerParagraphe(etat, REGLES.paragrapheEpuise);
        return { id: suite.id, evenements: evenements.concat(suite.evenements) };
    }

    // 5. Début de combat, ou fin de partie
    if (paragraphe.combat && !etat.combat) {
        etat.combat = { coups: 0, tours: 0, journal: [] };
    }
    if (paragraphe.fin) {
        etat.fin = paragraphe.fin;
    }

    return { id, evenements };
}

// Joue un choix cliqué par le joueur.
// Ne change PAS de paragraphe : renvoie la destination,
// pour que l'affichage puisse d'abord animer le dé s'il y en a un.
function jouerChoix(etat, choix, alea = Math.random) {
    etat.stats.choix++;

    let destination;
    let evenements;
    let epreuve = null;

    if (choix.epreuve) {
        // Épreuve au dé : réussite si le dé atteint le seuil
        const de = lancerDe(alea);
        const reussi = de >= choix.epreuve.seuil;
        const issue = reussi ? choix.epreuve.reussite : choix.epreuve.echec;

        etat.stats.des++;
        if (reussi) etat.stats.desReussis++;

        evenements = appliquerEffets(issue.effets, etat);
        destination = issue.vers;
        epreuve = { de, seuil: choix.epreuve.seuil, reussi, texte: issue.texte };
    } else {
        evenements = appliquerEffets(choix.effets, etat);
        destination = evaluer(choix.vers, etat);
    }

    if (estMort(etat)) {
        destination = REGLES.paragrapheEpuise;
    }

    // On mémorise la destination : si le joueur recharge la page
    // juste après un mauvais jet, il ne peut pas relancer le dé.
    etat.enAttente = destination;
    return { destination, evenements, epreuve };
}

// ---------- Combat ----------

const TEXTES_COMBAT = {
    touche: [
        'Votre lame entaille le bras de l\'ogre, qui rugit de douleur !',
        'Profitant de l\'ouverture, vous plongez votre épée droit vers son cœur !'
    ],
    // Indexé par les dégâts subis (1, 2 ou 3)
    rate: {
        1: 'La massue s\'abat, mais votre bouclier encaisse presque tout le choc.',
        2: 'La massue frappe le bouclier de biais : votre bras tremble sous l\'impact.',
        3: 'La massue frappe de plein fouet : le bouclier plie et vous êtes projeté au sol.'
    }
};

// Un tour de combat : un jet de dé.
// Dé ≥ seuil → le héros touche. Sinon l'ogre frappe :
// dégâts = seuil − dé (le bouclier absorbe le reste), donc 1 à 3 PV.
function tourDeCombat(etat, alea = Math.random) {
    const regles = lireParagraphe(etat.paragraphe).combat;
    const de = lancerDe(alea);
    const evenements = [];
    const touche = de >= regles.seuil;
    let texte;

    etat.combat.tours++;
    etat.stats.des++;

    if (touche) {
        etat.stats.desReussis++;
        texte = TEXTES_COMBAT.touche[etat.combat.coups] || TEXTES_COMBAT.touche[0];
        etat.combat.coups++;
    } else {
        const degats = regles.seuil - de;
        texte = TEXTES_COMBAT.rate[degats];
        modifierPV(etat, -degats, evenements);
    }

    etat.combat.journal.push({ de, touche, texte });

    let issue = null;
    if (etat.combat.coups >= regles.coupsNecessaires) issue = regles.victoire;
    else if (estMort(etat)) issue = REGLES.paragrapheEpuise;
    etat.enAttente = issue;

    return { de, touche, texte, evenements, issue };
}

// ---------- Récapitulatif de fin ----------

// Statistiques de la partie, affichées sur l'écran de fin
function recapitulatif(etat) {
    // Lieux traversés, dans l'ordre de découverte, sans doublon
    const lieux = [];
    for (const id of etat.historique) {
        const lieu = PARAGRAPHES[id].lieu;
        if (lieu && !lieux.includes(lieu)) lieux.push(lieu);
    }

    return {
        lieux: lieux.map(l => LIEUX[l].nom),
        paragraphes: new Set(etat.historique).size,
        choix: etat.stats.choix,
        des: etat.stats.des,
        desReussis: etat.stats.desReussis,
        degats: etat.stats.degats,
        soins: etat.stats.soins,
        pv: etat.pv,
        pvMax: etat.pvMax,
        objets: etat.inventaire.map(o => OBJETS[o].nom),
        duree: Date.now() - etat.stats.debut
    };
}

// Dernier lieu connu (une fin comme « À bout de forces » n'a pas de lieu)
function lieuActuel(etat) {
    for (let i = etat.historique.length - 1; i >= 0; i--) {
        const lieu = PARAGRAPHES[etat.historique[i]].lieu;
        if (lieu) return lieu;
    }
    return null;
}
