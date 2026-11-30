/* ==========================================================
   SAUVEGARDE.JS — Sauvegarde automatique (localStorage)
   ----------------------------------------------------------
   Deux informations sont gardées dans le navigateur :
   - la partie en cours (l'objet « etat » du moteur, en JSON) ;
   - la liste des fins déjà découvertes (conservée entre les parties).

   Chaque accès est entouré d'un try/catch : en navigation privée,
   le localStorage peut être bloqué. Le jeu marche alors quand même,
   simplement sans sauvegarde.
   ========================================================== */

const CLE_PARTIE = 'brumenoire.partie';
const CLE_FINS = 'brumenoire.fins';

function sauvegarderPartie(etat) {
    try {
        localStorage.setItem(CLE_PARTIE, JSON.stringify(etat));
    } catch (erreur) {
        // Stockage indisponible : on continue sans sauvegarder
    }
}

// Renvoie la partie sauvegardée, ou null s'il n'y en a pas (ou si elle est invalide)
function chargerPartie() {
    try {
        const texte = localStorage.getItem(CLE_PARTIE);
        if (!texte) return null;

        const etat = JSON.parse(texte);
        // Une sauvegarde d'une ancienne version de l'histoire peut pointer
        // vers un paragraphe qui n'existe plus : on l'ignore.
        if (!etat || !PARAGRAPHES[etat.paragraphe] || etat.fin) return null;
        return etat;
    } catch (erreur) {
        return null;
    }
}

function effacerPartie() {
    try {
        localStorage.removeItem(CLE_PARTIE);
    } catch (erreur) {
        // rien à faire
    }
}

function finsDecouvertes() {
    try {
        const liste = JSON.parse(localStorage.getItem(CLE_FINS) || '[]');
        return Array.isArray(liste) ? liste.filter(id => FINS[id]) : [];
    } catch (erreur) {
        return [];
    }
}

// Ajoute une fin à la collection. Renvoie true si elle est nouvelle.
function enregistrerFin(id) {
    const liste = finsDecouvertes();
    if (liste.includes(id)) return false;

    liste.push(id);
    try {
        localStorage.setItem(CLE_FINS, JSON.stringify(liste));
    } catch (erreur) {
        // rien à faire
    }
    return true;
}
