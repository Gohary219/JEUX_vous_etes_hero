/* ==========================================================
   SCRIPT.JS — L'AFFICHAGE du jeu
   ----------------------------------------------------------
   Rôle : transformer l'état du moteur en page HTML, et
   transformer les clics du joueur en appels au moteur.

   Les autres fichiers (chargés avant celui-ci, voir index.html) :
   - js/histoire.js   : les données de l'histoire
   - js/moteur.js     : les règles (PV, dé, combat…)
   - js/sauvegarde.js : la sauvegarde automatique
   - js/sons.js       : musique, ambiances et bruitages
   - js/effets.js     : particules et inclinaison 3D
   ========================================================== */

// == Éléments du DOM réutilisables ==

const sceneImage = document.getElementById('scene-image');
const storyTitle = document.getElementById('story-title');
const storyText = document.getElementById('story-text');
const enigmeBloc = document.getElementById('enigme');
const evenementsBloc = document.getElementById('evenements');
const choices = document.getElementById('choices');
const inventoryDiv = document.getElementById('inventory');
const pvBloc = document.getElementById('pv');
const pvValeur = document.getElementById('pv-valeur');
const pvBarre = pvBloc.querySelector('.pv-barre');
const pvRemplissage = document.getElementById('pv-remplissage');
const pvFantome = document.getElementById('pv-fantome');
const boutonRecommencer = document.getElementById('bouton-recommencer');
const sceneFrame = document.querySelector('.scene-frame');
const storySection = document.getElementById('story');
const carteBloc = document.getElementById('carte-bloc');
const carte = document.getElementById('carte');
const sceneLegende = document.getElementById('scene-legende');
const boutonSon = document.getElementById('bouton-son');

// == Variables globales ==

// Toute la partie en cours (PV, inventaire, historique…) : voir creerEtat() dans moteur.js.
// L'ancien tableau « inventory » du squelette est devenu etat.inventaire.
let etat = null;

// Augmente à chaque changement d'écran : une animation de dé encore en cours
// sait ainsi qu'elle ne doit plus rien afficher (ex. : clic sur « Recommencer »)
let numeroEcran = 0;

// Durée du roulement du dé (aucune si le joueur préfère réduire les animations)
const DUREE_DE = MOUVEMENT_REDUIT ? 0 : 700;

// Moment où l'écran actuel a commencé, et durée d'écriture de son texte (en s) :
// les choix attendent que le texte soit écrit pour apparaître
let debutEcran = 0;
let finTexte = 0;

// == Fonctions utilitaires d'affichage ==

// Les grosses images JPG ont une copie compressée dans img/opt/
function cheminImage(nom) {
    return nom.endsWith('.jpg') ? 'img/opt/' + nom : 'img/' + nom;
}

// Crée un bouton de choix et l'ajoute à la page.
// options.badge : petite étiquette (« Orbe », « Secret »…)
// options.epreuve : affiche le seuil du dé à atteindre
function ajouterChoix(texte, action, options = {}) {
    const bouton = document.createElement('button');
    bouton.type = 'button';
    bouton.className = 'choix';

    const libelle = document.createElement('span');
    libelle.className = 'choix-texte';
    libelle.textContent = texte;
    bouton.appendChild(libelle);

    if (options.epreuve) {
        const de = document.createElement('span');
        de.className = 'choix-badge choix-badge--de';
        de.textContent = 'Dé ' + options.epreuve.seuil + '+';
        bouton.appendChild(de);
    }
    if (options.badge) {
        const badge = document.createElement('span');
        badge.className = 'choix-badge';
        badge.textContent = options.badge;
        bouton.appendChild(badge);
    }
    if (options.principal) {
        bouton.classList.add('choix--principal');
    }

    bouton.addEventListener('click', () => {
        // Un double-clic ne doit pas jouer le choix deux fois :
        // on désactive tous les choix dès le premier clic
        if (bouton.disabled) return;
        activerChoix(false);
        Son.jouer('clic');
        action();
    });
    bouton.addEventListener('mouseenter', () => {
        if (!bouton.disabled) Son.jouer('survol');
    });

    // Les choix se déroulent l'un après l'autre, une fois le texte écrit
    const ecoule = (performance.now() - debutEcran) / 1000;
    const rang = choices.children.length;
    bouton.style.animationDelay = (Math.max(0, finTexte - ecoule) + rang * 0.09).toFixed(2) + 's';

    choices.appendChild(bouton);
    return bouton;
}

// Écrit les paragraphes mot à mot : chaque mot apparaît comme une goutte
// d'encre qui se fixe sur le parchemin. Le texte complet est tout de suite
// dans la page (lecteurs d'écran) : seule son apparition est animée.
function ecrireTexte(textes) {
    storyText.innerHTML = '';
    const nombreMots = textes.join(' ').split(/\s+/).length;
    const pas = Math.min(0.04, 1.8 / nombreMots); // jamais plus de 1,8 s d'écriture
    let index = 0;

    for (const texte of textes) {
        const p = document.createElement('p');
        for (const morceau of texte.split(/(\s+)/)) {
            if (!morceau) continue;
            if (/^\s+$/.test(morceau)) {
                p.append(morceau); // les espaces restent du texte simple
                continue;
            }
            const mot = document.createElement('span');
            mot.className = 'mot';
            mot.style.animationDelay = (0.25 + index++ * pas).toFixed(3) + 's';
            mot.textContent = morceau;
            p.appendChild(mot);
        }
        storyText.appendChild(p);
    }

    debutEcran = performance.now();
    finTexte = 0.25 + index * pas + 0.3;
    storySection.classList.remove('instant');
}

// Grand chiffre qui jaillit de l'image (−3 en rouge, +3 en vert, « Touché ! » en or)
function afficherChiffre(texte, type) {
    const chiffre = document.createElement('span');
    chiffre.className = 'chiffre chiffre--' + type;
    chiffre.setAttribute('aria-hidden', 'true'); // la ligne d'événement l'annonce déjà
    chiffre.textContent = texte;
    chiffre.style.setProperty('--x', (35 + Math.random() * 30) + '%');
    sceneFrame.appendChild(chiffre);
    setTimeout(() => chiffre.remove(), 1500);
}

function activerChoix(actifs) {
    choices.querySelectorAll('button').forEach(bouton => {
        bouton.disabled = !actifs;
    });
}

// Ajoute une ligne d'information sous le texte (PV perdus, objet trouvé…)
function afficherEvenement(texte, type) {
    const ligne = document.createElement('p');
    ligne.className = 'evenement evenement--' + type;
    ligne.textContent = texte;
    evenementsBloc.appendChild(ligne);
}

// Met à jour le texte et la barre des points de vie (et le battement de cœur)
function mettreAJourPV() {
    pvValeur.textContent = etat.pv + ' / ' + etat.pvMax;
    pvRemplissage.style.transform = 'scaleX(' + etat.pv / etat.pvMax + ')';
    pvFantome.style.transform = pvRemplissage.style.transform; // suit avec un temps de retard (CSS)
    pvBarre.setAttribute('aria-valuenow', etat.pv);
    pvBarre.setAttribute('aria-valuemax', etat.pvMax);
    pvBloc.classList.toggle('pv--faible', etat.pv <= 3);
    Son.coeur(etat.pv <= 3 && !etat.fin);
}

// Faces de dé en Unicode (⚀ ⚁ ⚂ ⚃ ⚄ ⚅), utilisées dans le journal du combat
function faceDe(valeur) {
    return '⚀⚁⚂⚃⚄⚅'[valeur - 1];
}

// Dessine un vrai dé : une grille 3 × 3 dont on allume certains points
const POINTS_DE = {
    1: [4], 2: [0, 8], 3: [0, 4, 8],
    4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8]
};

function dessinerDe(element, valeur) {
    element.innerHTML = '';
    element.setAttribute('aria-label', 'Dé : ' + valeur);
    for (let i = 0; i < 9; i++) {
        const point = document.createElement('span');
        point.className = POINTS_DE[valeur].includes(i) ? 'point point--plein' : 'point';
        element.appendChild(point);
    }
}

// Effet caméra : à chaque scène, l'image glisse lentement dans une direction au hasard
function choisirMouvementCamera() {
    sceneFrame.style.setProperty('--kb-x', (Math.random() * 6 - 3).toFixed(1) + '%');
    sceneFrame.style.setProperty('--kb-y', (Math.random() * 4 - 2).toFixed(1) + '%');
}

// Relance une animation CSS : on retire la classe, on force le navigateur
// à recalculer la mise en page, puis on remet la classe
function rejouerAnimation(element, classe) {
    element.classList.remove(classe);
    void element.offsetWidth;
    element.classList.add(classe);
}

// Fait rouler le dé dans « element », puis appelle suite() une fois posé
function animerDe(element, valeur, suite) {
    const ecran = numeroEcran;
    element.className = 'de';
    element.setAttribute('role', 'img');
    dessinerDe(element, valeur);

    if (!DUREE_DE) {
        element.classList.add('de--pose');
        Son.jouer('pose');
        suite();
        return;
    }

    element.classList.add('de--roule');
    Son.jouer('de');
    let face = 0;
    const minuteur = setInterval(() => {
        dessinerDe(element, (face++ % 6) + 1);
    }, 70);

    setTimeout(() => {
        clearInterval(minuteur);
        if (ecran !== numeroEcran) return; // le joueur a changé d'écran entre-temps
        dessinerDe(element, valeur);
        element.classList.replace('de--roule', 'de--pose');
        Son.jouer('pose');
        suite();
    }, DUREE_DE);
}

// Dessine la carte des lieux : chemins, lieux visités et position actuelle
function dessinerCarte() {
    const SVG = 'http://www.w3.org/2000/svg';
    const visites = new Set(etat.historique.map(id => PARAGRAPHES[id].lieu).filter(Boolean));
    const actuel = lieuActuel(etat);
    // Les coordonnées de LIEUX sont en % : on écrase un peu la hauteur
    const position = id => [LIEUX[id].x, LIEUX[id].y * 0.7];

    function creer(nom, attributs, parent) {
        const element = document.createElementNS(SVG, nom);
        for (const [cle, valeur] of Object.entries(attributs)) element.setAttribute(cle, valeur);
        parent.appendChild(element);
        return element;
    }

    carte.innerHTML = '';
    for (const [a, b] of LIENS) {
        const [x1, y1] = position(a);
        const [x2, y2] = position(b);
        const vu = visites.has(a) && visites.has(b);
        creer('line', { x1, y1, x2, y2, class: 'carte-lien' + (vu ? ' carte-lien--vu' : '') }, carte);
    }
    for (const [id, lieu] of Object.entries(LIEUX)) {
        const [x, y] = position(id);
        const vu = visites.has(id);
        let classe = 'carte-lieu';
        if (vu) classe += ' carte-lieu--vu';
        if (id === actuel) classe += ' carte-lieu--actuel';

        const groupe = creer('g', { class: classe }, carte);
        creer('circle', { cx: x, cy: y, r: 2.6 }, groupe);
        const nom = creer('text', { x, y: y + 7 }, groupe);
        nom.textContent = vu ? lieu.nom : '???';
    }
}

// == Fonctions globales (squelette du TP) ==

// Fonction qui affiche la scène de la mort
// (appelée par afficherFin pour toutes les fins de type « mort »)
function mort() {
    document.body.classList.add('est-mort');
}

// Fonction de gestion des images dans l'inventaire :
// chaque objet occupe une case, avec une bulle d'information au survol
function inventoryImg(item, nouveau) {
    const objet = OBJETS[item];
    const caseObjet = document.createElement('div');
    caseObjet.className = 'case case--pleine';
    if (nouveau) caseObjet.classList.add('case--nouvelle');
    caseObjet.tabIndex = 0;
    caseObjet.dataset.info = objet.nom + ' — ' + objet.description;

    const img = document.createElement('img');
    img.src = objet.image;
    img.alt = objet.nom;
    caseObjet.appendChild(img);
    inventoryDiv.appendChild(caseObjet);
}

// Les objets possédés, puis des cases vides pour ceux qui restent à trouver
function redessinerInventaire(nouveau) {
    inventoryDiv.innerHTML = '';
    etat.inventaire.forEach(item => inventoryImg(item, item === nouveau));
    for (let i = etat.inventaire.length; i < Object.keys(OBJETS).length; i++) {
        const vide = document.createElement('div');
        vide.className = 'case';
        vide.setAttribute('aria-hidden', 'true');
        inventoryDiv.appendChild(vide);
    }
}

// Grande carte « Objet obtenu » qui apparaît quelques secondes sur l'image
function annoncerObjet(item) {
    const objet = OBJETS[item];
    const annonce = document.createElement('div');
    annonce.className = 'trouvaille';
    annonce.setAttribute('aria-hidden', 'true'); // la ligne d'événement l'annonce déjà

    const img = document.createElement('img');
    img.src = objet.image;
    img.alt = '';
    const titre = document.createElement('p');
    titre.className = 'trouvaille-titre';
    titre.textContent = 'Objet obtenu';
    const nom = document.createElement('p');
    nom.className = 'trouvaille-nom';
    nom.textContent = objet.nom;

    annonce.append(img, titre, nom);
    sceneFrame.appendChild(annonce);
    setTimeout(() => annonce.remove(), 2800);
    Particules.eclatSur(sceneFrame, 40, '255, 220, 130');
}

// Transforme les événements renvoyés par le moteur en retours visuels
function jouerEvenements(evenements) {
    for (const ev of evenements) {
        if (ev.type === 'pv' && ev.valeur < 0) {
            afficherEvenement('Vous perdez ' + -ev.valeur + ' PV.', 'degats');
            afficherChiffre('−' + -ev.valeur, 'degats');
            rejouerAnimation(sceneFrame, 'flash-degats');
            rejouerAnimation(pvBloc, 'pv--choc');
            Son.jouer('degats');
        } else if (ev.type === 'pv') {
            afficherEvenement('Vous regagnez ' + ev.valeur + ' PV.', 'soin');
            afficherChiffre('+' + ev.valeur, 'soin');
            rejouerAnimation(sceneFrame, 'flash-soin');
            Son.jouer('soin');
        } else if (ev.type === 'objet') {
            redessinerInventaire(ev.objet);
            annoncerObjet(ev.objet);
            afficherEvenement('Objet obtenu : ' + OBJETS[ev.objet].nom, 'objet');
            Son.jouer('objet');
        } else if (ev.type === 'baume') {
            redessinerInventaire(); // le baume a été consommé
            afficherEvenement('Le baume de Valbrume vous arrache à la mort ! (+' + ev.valeur + ' PV)', 'soin');
            afficherChiffre('+' + ev.valeur, 'soin');
            rejouerAnimation(sceneFrame, 'flash-soin');
            Son.jouer('soin');
        } else if (ev.type === 'effetImage') {
            // Petit délai : la transition CSS ne se lance que si la classe
            // est ajoutée APRÈS l'affichage de la nouvelle image
            setTimeout(() => sceneImage.classList.add(ev.nom), 50);
        }
    }
    mettreAJourPV();
}

// == Navigation entre les paragraphes ==

// Entre dans un paragraphe (moteur), sauvegarde, puis affiche
function allerA(id) {
    if (!etat) etat = creerEtat();

    const resultat = entrerParagraphe(etat, id);

    if (etat.fin) {
        effacerPartie(); // partie terminée : plus rien à reprendre
    } else {
        sauvegarderPartie(etat);
    }

    afficherParagraphe(resultat.id);
    jouerEvenements(resultat.evenements);
}

// Affiche un paragraphe : image, titre, texte, énigme, choix
function afficherParagraphe(id) {
    const paragraphe = PARAGRAPHES[id];
    numeroEcran++;

    // 1. Image de la scène, ambiance colorée du lieu et animations d'entrée
    document.body.classList.remove('est-mort', 'est-victorieux', 'accueil');
    document.body.dataset.lieu = lieuActuel(etat) || '';
    sceneImage.classList.remove('assombrir');
    sceneImage.src = cheminImage(imageDuParagraphe(id, etat));
    sceneImage.alt = paragraphe.titre;
    choisirMouvementCamera();
    rejouerAnimation(sceneFrame, 'changement');
    rejouerAnimation(storySection, 'apparition');
    // Ambiance sonore du lieu (ou musique de combat) ; les fins ont la leur, voir afficherFin
    if (!paragraphe.fin) {
        Son.ambiance(paragraphe.combat ? 'combat' : lieuActuel(etat));
        Son.jouer(paragraphe.enigme ? 'mystere' : 'page');
    }

    // Nom du lieu en bas de l'image, réanimé quand on change de lieu
    const lieu = LIEUX[lieuActuel(etat)];
    const nomLieu = lieu && !paragraphe.fin ? lieu.nom : '';
    if (sceneLegende.textContent !== nomLieu) {
        sceneLegende.textContent = nomLieu;
        rejouerAnimation(sceneLegende, 'legende--entree');
    }
    sceneLegende.hidden = !nomLieu;

    // 2. Titre et texte
    storyTitle.textContent = paragraphe.titre;
    ecrireTexte(texteDuParagraphe(id, etat));

    // 3. Énigme éventuelle : elle se grave une fois le texte écrit
    enigmeBloc.hidden = !paragraphe.enigme;
    enigmeBloc.textContent = paragraphe.enigme || '';
    enigmeBloc.style.animationDelay = finTexte.toFixed(2) + 's';
    finTexte += paragraphe.enigme ? 0.8 : 0;

    // 4. On vide les anciens événements et les anciens choix
    evenementsBloc.innerHTML = '';
    choices.innerHTML = '';

    pvBloc.hidden = false;
    boutonRecommencer.hidden = false;
    carteBloc.hidden = false;
    mettreAJourPV();
    dessinerCarte();

    // 5. Selon le type de paragraphe : fin, combat, ou choix classiques
    if (paragraphe.fin) {
        afficherFin();
    } else {
        if (paragraphe.combat) afficherCombat();
        for (const choix of choixVisibles(id, etat)) {
            ajouterChoix(choix.texte, () => choisir(choix), choix);
        }
    }

    // Accessibilité : le focus clavier revient au titre du nouveau paragraphe
    storyTitle.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Le joueur clique sur un choix
function choisir(choix) {
    const resultat = jouerChoix(etat, choix);
    sauvegarderPartie(etat);

    if (resultat.epreuve) {
        afficherResultatDe(resultat);
    } else {
        allerA(resultat.destination);
    }
}

// Fait rouler le dé, affiche le résultat de l'épreuve, puis un bouton « Continuer »
function afficherResultatDe(resultat) {
    const { de, seuil, reussi, texte } = resultat.epreuve;

    choices.innerHTML = '';
    const zoneDe = document.createElement('p');
    evenementsBloc.appendChild(zoneDe);

    animerDe(zoneDe, de, () => {
        zoneDe.classList.add(reussi ? 'de--reussi' : 'de--rate');
        Son.jouer(reussi ? 'reussite' : 'echec');
        afficherEvenement('Le dé tombe sur ' + de + ' (il fallait ' + seuil + ' ou plus) : '
            + (reussi ? 'réussite !' : 'échec…'), reussi ? 'reussite' : 'echec');
        afficherEvenement(texte, 'recit');
        jouerEvenements(resultat.evenements);

        ajouterChoix('Continuer', () => allerA(resultat.destination), { principal: true }).focus();
    });
}

// == Combat contre l'ogre ==

function afficherCombat() {
    const regles = PARAGRAPHES[etat.paragraphe].combat;

    const bloc = document.createElement('div');

    const de = document.createElement('p');
    de.id = 'combat-de';
    bloc.appendChild(de);

    const compteur = document.createElement('p');
    compteur.className = 'combat-compteur';
    compteur.id = 'combat-compteur';
    bloc.appendChild(compteur);

    const journal = document.createElement('ol');
    journal.className = 'combat-journal';
    journal.id = 'combat-journal';
    bloc.appendChild(journal);

    evenementsBloc.appendChild(bloc);

    // En cas de reprise de sauvegarde, on réaffiche les tours déjà joués
    etat.combat.journal.forEach(ajouterLigneCombat);
    mettreAJourCompteur(regles);

    ajouterChoix('Frapper : lancer le dé', tourSuivant, { epreuve: { seuil: regles.seuil } });
}

function ajouterLigneCombat(tour) {
    const ligne = document.createElement('li');
    ligne.className = tour.touche ? 'touche' : 'rate';
    ligne.textContent = faceDe(tour.de) + '  ' + tour.texte;
    document.getElementById('combat-journal').appendChild(ligne);
}

function mettreAJourCompteur(regles) {
    document.getElementById('combat-compteur').textContent =
        'Coups portés : ' + etat.combat.coups + ' / ' + regles.coupsNecessaires
        + '  ·  Tour ' + (etat.combat.tours + 1);
}

function tourSuivant() {
    const regles = PARAGRAPHES[etat.paragraphe].combat;
    const resultat = tourDeCombat(etat);
    sauvegarderPartie(etat);

    const zoneDe = document.getElementById('combat-de');
    animerDe(zoneDe, resultat.de, () => {
        zoneDe.classList.add(resultat.touche ? 'de--reussi' : 'de--rate');
        if (resultat.touche) {
            rejouerAnimation(sceneFrame, 'flash-coup');
            afficherChiffre('Touché !', 'coup');
            Son.jouer('coup');
            Particules.eclatSur(sceneFrame, 30, '255, 230, 160');
        }

        ajouterLigneCombat(etat.combat.journal[etat.combat.journal.length - 1]);
        mettreAJourCompteur(regles);
        jouerEvenements(resultat.evenements);

        if (resultat.issue) {
            choices.innerHTML = '';
            const texte = resultat.issue === regles.victoire ? 'Porter le coup final' : 'Continuer';
            ajouterChoix(texte, () => allerA(resultat.issue), { principal: true }).focus();
        } else {
            activerChoix(true); // le combat continue : on peut relancer
        }
    });
}

// == Écran de fin ==

function afficherFin() {
    const fin = FINS[etat.fin];
    const nouvelle = enregistrerFin(etat.fin);
    const decouvertes = finsDecouvertes();
    const recap = recapitulatif(etat);
    const total = Object.keys(FINS).length;

    Son.coeur(false);
    if (fin.type === 'mort') {
        mort();
        Son.jouer('mort');
        Son.ambiance('mort');
    }
    if (fin.type === 'victoire' || fin.type === 'secrete') {
        document.body.classList.add('est-victorieux');
        Son.jouer('victoire');
        Son.ambiance('victoire');
        // Trois gerbes d'étincelles dorées, l'une après l'autre
        [0, 350, 700].forEach(delai => setTimeout(() => Particules.eclatSur(sceneFrame, 60, '255, 215, 120'), delai));
    }
    if (fin.type === 'fuite') {
        Son.jouer('fuite');
        Son.ambiance('mort');
    }
    boutonRecommencer.hidden = true;

    const bloc = document.createElement('div');
    bloc.className = 'recap recap--' + fin.type;

    // Bandeau de la fin
    const bandeau = document.createElement('p');
    bandeau.className = 'recap-fin';
    bandeau.textContent = 'Fin ' + fin.numero + ' / ' + total + ' — ' + fin.titre;
    bloc.appendChild(bandeau);

    if (nouvelle) {
        const nouveau = document.createElement('p');
        nouveau.className = 'recap-nouvelle';
        nouveau.textContent = 'Nouvelle fin découverte !';
        bloc.appendChild(nouveau);
    }

    // Statistiques du parcours
    const minutes = Math.floor(recap.duree / 60000);
    const secondes = String(Math.floor(recap.duree / 1000) % 60).padStart(2, '0');
    const lignes = [
        ['Parcours', recap.lieux.join(' → ')],
        ['Paragraphes lus', recap.paragraphes],
        ['Choix faits', recap.choix],
        ['Jets de dé', recap.des + (recap.des ? ' (' + recap.desReussis + ' réussis)' : '')],
        ['PV perdus / regagnés', recap.degats + ' / ' + recap.soins],
        ['PV restants', recap.pv + ' / ' + recap.pvMax],
        ['Objets', recap.objets.length ? recap.objets.join(', ') : 'aucun'],
        ['Durée', minutes + ' min ' + secondes + ' s']
    ];
    const liste = document.createElement('dl');
    liste.className = 'recap-stats';
    for (const [terme, valeur] of lignes) {
        const dt = document.createElement('dt');
        dt.textContent = terme;
        const dd = document.createElement('dd');
        dd.textContent = valeur;
        liste.append(dt, dd);
    }
    bloc.appendChild(liste);

    bloc.appendChild(creerGalerieFins(decouvertes, etat.fin));
    // Le bilan se déplie une fois le texte de la fin écrit, puis viennent les boutons
    bloc.style.animationDelay = finTexte.toFixed(2) + 's';
    finTexte += 0.5;
    evenementsBloc.appendChild(bloc);

    ajouterChoix('Rejouer', demarrerNouvellePartie, { principal: true });
    ajouterChoix('Retour à l\'accueil', afficherAccueil);
}

// Liste des fins : découvertes (avec leur titre) ou encore mystérieuses
function creerGalerieFins(decouvertes, finActuelle) {
    const total = Object.keys(FINS).length;
    const galerie = document.createElement('div');
    galerie.className = 'galerie';

    const titre = document.createElement('h3');
    titre.textContent = 'Fins découvertes : ' + decouvertes.length + ' / ' + total;
    galerie.appendChild(titre);

    const liste = document.createElement('ol');
    for (const [id, fin] of Object.entries(FINS)) {
        const item = document.createElement('li');
        const connue = decouvertes.includes(id);
        item.className = 'galerie-fin--' + (connue ? fin.type : 'inconnue');
        if (id === finActuelle) item.classList.add('galerie-fin--actuelle');
        item.textContent = connue ? fin.titre : '???';
        liste.appendChild(item);
    }
    galerie.appendChild(liste);
    return galerie;
}

// == Accueil, nouvelle partie, reprise ==

function afficherAccueil() {
    etat = null;
    numeroEcran++;
    document.body.classList.remove('est-mort', 'est-victorieux');
    document.body.classList.add('accueil');
    delete document.body.dataset.lieu;
    sceneImage.classList.remove('assombrir');
    rejouerAnimation(storySection, 'apparition');
    rejouerAnimation(sceneFrame, 'changement');
    sceneImage.src = 'img/opt/foret.jpg';
    sceneImage.alt = 'La forêt de Brumenoire';
    choisirMouvementCamera();
    sceneLegende.textContent = '';
    sceneLegende.hidden = true;
    Son.ambiance('accueil');
    Son.coeur(false);

    storyTitle.textContent = 'Les ombres de Brumenoire';
    ecrireTexte([
        'Bienvenue dans le jeu dont vous êtes le héros.',
        'Un ogre a enlevé la fille du forgeron. Vos choix, votre courage… et un peu de chance aux dés décideront de son sort.',
        'Pour commencer la partie, cliquez sur l\'image ou sur le bouton ci-dessous.'
    ]);
    enigmeBloc.hidden = true;
    evenementsBloc.innerHTML = '';
    choices.innerHTML = '';
    inventoryDiv.innerHTML = '';
    pvBloc.hidden = true;
    boutonRecommencer.hidden = true;
    carteBloc.hidden = true;

    const decouvertes = finsDecouvertes();
    if (decouvertes.length) {
        evenementsBloc.appendChild(creerGalerieFins(decouvertes, null));
    }

    const sauvegarde = chargerPartie();
    if (sauvegarde) {
        const lieu = LIEUX[lieuActuel(sauvegarde)];
        ajouterChoix('Reprendre la partie', () => reprendrePartie(sauvegarde),
            { badge: (lieu ? lieu.nom + ' · ' : '') + sauvegarde.pv + ' PV', principal: true });
        ajouterChoix('Nouvelle partie', demarrerNouvellePartie);
    } else {
        ajouterChoix('Commencer l\'aventure', demarrerNouvellePartie, { principal: true });
    }
}

function demarrerNouvellePartie() {
    effacerPartie();
    etat = creerEtat();
    redessinerInventaire();
    Son.jouer('debut');
    allerA(REGLES.paragrapheDepart);
}

function reprendrePartie(sauvegarde) {
    etat = sauvegarde;
    redessinerInventaire();

    // Un jet de dé avait déjà été fait avant de quitter : on applique son issue
    if (etat.enAttente) {
        allerA(etat.enAttente);
    } else {
        afficherParagraphe(etat.paragraphe);
    }
}

// == Fonctions scènes (squelette du TP) ==
// Chaque scène du schéma (schemaHistoire.png) correspond à un paragraphe
// d'entrée dans histoire.js. Ces fonctions restent des raccourcis pratiques,
// utilisables aussi depuis la console du navigateur (ex. : sceneOgre()).

// Fonction qui affiche la scène de la forêt
function sceneForet() {
    allerA('foret');
}

// Fonction qui affiche la scène de la tour
function sceneTour() {
    allerA('tourDevant');
}

// Fonction qui affiche la scène de la prairie
function scenePrairie() {
    allerA('prairieEntree');
}

// Fonction qui affiche la scène du bâtiment
function sceneBat() {
    allerA('batisseDevant');
}

// Fonction qui affiche la scène du magicien
function sceneMagicien() {
    allerA('magicienAccueil');
}

function sceneGrotte() {
    allerA('grotteEntree');
}

function sceneOgre() {
    allerA('ogreRepaire');
}

// == Démarrage ==

// Met à jour l'icône du bouton son
function afficherBoutonSon() {
    boutonSon.setAttribute('aria-pressed', Son.actif);
    boutonSon.title = Son.actif ? 'Couper le son' : 'Activer le son';
}

document.addEventListener('DOMContentLoaded', () => {
    afficherAccueil();
    Particules.demarrer(document.getElementById('particules'));
    activerInclinaison(sceneFrame);
    afficherBoutonSon();

    // Un clic sur le parchemin (hors boutons) termine tout de suite l'écriture du texte
    storySection.addEventListener('click', evenement => {
        if (evenement.target.closest('button')) return;
        storySection.classList.add('instant');
        finTexte = 0;
    });

    boutonSon.addEventListener('click', () => {
        Son.basculer();
        afficherBoutonSon();
        Son.jouer('activer');
    });

    // Un clic sur l'image de l'écran titre lance (ou reprend) la partie
    sceneImage.addEventListener('click', () => {
        if (etat) return;
        const sauvegarde = chargerPartie();
        if (sauvegarde) {
            reprendrePartie(sauvegarde);
        } else {
            demarrerNouvellePartie();
        }
    });

    boutonRecommencer.addEventListener('click', () => {
        if (confirm('Recommencer depuis le début ? La partie en cours sera perdue.')) {
            demarrerNouvellePartie();
        }
    });

    // Raccourcis clavier : touches 1 à 9 pour choisir
    document.addEventListener('keydown', evenement => {
        if (evenement.ctrlKey || evenement.altKey || evenement.metaKey) return;
        const numero = Number(evenement.key);
        if (numero >= 1 && numero <= 9) {
            const bouton = choices.querySelectorAll('button')[numero - 1];
            if (bouton) bouton.click();
        }
    });
});
