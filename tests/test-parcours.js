/* ==========================================================
   TEST-PARCOURS.JS — Vérifie l'histoire sans navigateur
   ----------------------------------------------------------
   Lancement :  node tests/test-parcours.js

   1. Vérifie que tous les liens « vers » pointent vers un paragraphe existant.
   2. Explore AUTOMATIQUEMENT toutes les parties possibles
      (chaque choix, chaque résultat de dé) et vérifie que :
      - chaque paragraphe est atteignable ;
      - chacune des fins est atteignable ;
      - aucun paragraphe n'est une impasse (sans choix ni fin).
   3. Rejoue des parcours précis (le parcours de la consigne, la fin
      secrète, les fins de l'ogre, le baume, l'épuisement…).
   ========================================================== */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

// ---------- Chargement des fichiers du jeu dans un « faux » navigateur ----------

const racine = path.join(__dirname, '..');
const code = ['js/histoire.js', 'js/moteur.js']
    .map(f => fs.readFileSync(path.join(racine, f), 'utf8'))
    .join('\n');

const jeu = vm.runInNewContext(code + `
;({ PARAGRAPHES, FINS, REGLES, creerEtat, entrerParagraphe, jouerChoix,
    choixVisibles, tourDeCombat })`);

const { PARAGRAPHES, FINS, REGLES } = jeu;

let erreurs = 0;
function verifier(condition, message) {
    if (condition) {
        console.log('  ✔ ' + message);
    } else {
        console.log('  ✘ ' + message);
        erreurs++;
    }
}

// Renvoie une fonction « aléatoire » qui fait tomber le dé sur une valeur précise
const deTruque = valeur => () => (valeur - 1) / 6 + 1e-9;
const copie = objet => JSON.parse(JSON.stringify(objet));

// ---------- 1. Liens statiques ----------

console.log('\n1. Liens entre paragraphes');
const liensCasses = [];
for (const [id, p] of Object.entries(PARAGRAPHES)) {
    for (const c of p.choix || []) {
        const cibles = c.epreuve ? [c.epreuve.reussite.vers, c.epreuve.echec.vers] : [c.vers];
        for (const cible of cibles) {
            if (typeof cible === 'string' && !PARAGRAPHES[cible]) liensCasses.push(id + ' → ' + cible);
        }
    }
    if (p.combat && !PARAGRAPHES[p.combat.victoire]) liensCasses.push(id + ' → ' + p.combat.victoire);
    if (p.fin && !FINS[p.fin]) liensCasses.push(id + ' : fin inconnue ' + p.fin);
}
verifier(liensCasses.length === 0, 'aucun lien cassé ' + (liensCasses.length ? liensCasses.join(', ') : ''));
console.log('  ' + Object.keys(PARAGRAPHES).length + ' paragraphes, ' + Object.keys(FINS).length + ' fins');

// ---------- 2. Exploration de toutes les parties possibles ----------

console.log('\n2. Exploration exhaustive');

// Deux états qui ont la même « clé » se joueront exactement pareil
const cle = e => [e.paragraphe, e.pv, [...e.inventaire].sort().join(','),
    Object.keys(e.drapeaux).sort().join(','), e.combat ? e.combat.coups : '-'].join('|');

const atteints = new Set();
const finsAtteintes = new Set();
const impasses = new Set();
const dejaVus = new Set();

const depart = jeu.creerEtat();
jeu.entrerParagraphe(depart, REGLES.paragrapheDepart);
const aExplorer = [depart];

while (aExplorer.length) {
    const etat = aExplorer.pop();
    const k = cle(etat);
    if (dejaVus.has(k)) continue;
    dejaVus.add(k);

    const p = PARAGRAPHES[etat.paragraphe];
    atteints.add(etat.paragraphe);
    if (p.fin) {
        finsAtteintes.add(p.fin);
        continue;
    }

    const suivants = [];

    // Combat : on essaie les 6 faces du dé
    if (p.combat) {
        for (let face = 1; face <= 6; face++) {
            const e = copie(etat);
            const r = jeu.tourDeCombat(e, deTruque(face));
            if (r.issue) jeu.entrerParagraphe(e, r.issue);
            suivants.push(e);
        }
    }

    // Choix : chaque choix visible, et pour les épreuves le meilleur et le pire jet
    for (const choix of jeu.choixVisibles(etat.paragraphe, etat)) {
        const faces = choix.epreuve ? [1, 6] : [1];
        for (const face of faces) {
            const e = copie(etat);
            // Les fonctions (conditions) ne survivent pas à la copie JSON :
            // on reprend donc le choix d'origine dans PARAGRAPHES.
            const r = jeu.jouerChoix(e, choix, deTruque(face));
            jeu.entrerParagraphe(e, r.destination);
            suivants.push(e);
        }
    }

    if (suivants.length === 0) impasses.add(etat.paragraphe);
    aExplorer.push(...suivants);
}

const nonAtteints = Object.keys(PARAGRAPHES).filter(id => !atteints.has(id));
const finsManquantes = Object.keys(FINS).filter(id => !finsAtteintes.has(id));

console.log('  ' + dejaVus.size + ' situations différentes explorées');
verifier(nonAtteints.length === 0, 'tous les paragraphes sont atteignables ' + nonAtteints.join(', '));
verifier(finsManquantes.length === 0, 'les ' + Object.keys(FINS).length + ' fins sont atteignables ' + finsManquantes.join(', '));
verifier(impasses.size === 0, 'aucune impasse ' + [...impasses].join(', '));

// ---------- 3. Parcours précis ----------

// Joue une partie à partir d'une liste d'étapes :
// - une chaîne = début du texte du choix à cliquer
// - un nombre  = valeur du dé pour le prochain jet (épreuve ou combat)
function jouer(etapes, preparer) {
    const etat = jeu.creerEtat();
    if (preparer) preparer(etat);
    jeu.entrerParagraphe(etat, REGLES.paragrapheDepart);

    let prochainDe = 6;
    for (const etape of etapes) {
        if (typeof etape === 'number') {
            prochainDe = etape;
            // En combat, un nombre = un tour de combat
            if (PARAGRAPHES[etat.paragraphe].combat) {
                const r = jeu.tourDeCombat(etat, deTruque(etape));
                if (r.issue) jeu.entrerParagraphe(etat, r.issue);
            }
            continue;
        }
        const choix = jeu.choixVisibles(etat.paragraphe, etat).find(c => c.texte.startsWith(etape));
        if (!choix) {
            const dispo = jeu.choixVisibles(etat.paragraphe, etat).map(c => c.texte).join(' / ');
            throw new Error('Choix « ' + etape + ' » absent de ' + etat.paragraphe + ' (disponibles : ' + dispo + ')');
        }
        const r = jeu.jouerChoix(etat, choix, deTruque(prochainDe));
        jeu.entrerParagraphe(etat, r.destination);
    }
    return etat;
}

console.log('\n3. Parcours précis');

// Le parcours de la consigne, du début à la victoire
const consigne = jouer([
    'Entrer dans la forêt',
    'Aller à droite', 'À gauche : rentrer', 6, 'Sauter',
    'Refuser', 'La lumière', 'Aller vers la plaine',
    'Brandir', 6, 'Vous écarter', 'Continuer après le lac',
    'Le bouclier', 'Retourner en arrière vers la clairière',
    'Retourner en arrière vers la tour', 'Retourner vers la forêt',
    'Aller à gauche', 'Lever', 6, 'Traverser', 'Avancer prudemment',
    'Affronter', 6, 6
]);
verifier(consigne.fin === 'victoire', 'parcours de la consigne → victoire');
verifier(['lumiere', 'epee', 'bouclier'].every(o => consigne.inventaire.includes(o)), 'inventaire : lumière, épée, bouclier');
verifier(consigne.historique.includes('tourFinie') && consigne.historique.includes('prairieFinie'),
    'les lieux « terminés » affichent leur texte de retour');

// Les trois fins de la consigne face à l'ogre
const sansLumiere = jouer(['Entrer', 'Aller à gauche', 'Avancer dans l\'obscurité']);
verifier(sansLumiere.fin === 'pics', 'caverne sans lumière → les pics');

const marmite = jouer(['Entrer', 'Aller à droite', 'À gauche', 'Passer par', 'Monter', 'Refuser', 'La lumière',
    'Retourner dans la forêt', 'Aller à gauche', 'Lever', 'Longer', 'Avancer', 'Affronter']);
verifier(marmite.fin === 'marmite', 'ogre sans épée ni bouclier → la marmite');

const massue = jouer(['Entrer', 'Aller à droite', 'À gauche', 'Passer par', 'Monter', 'Refuser', 'La lumière',
    'Aller vers la plaine', 'Brandir', 6, 'Vous écarter', 'Retourner en arrière vers la tour',
    'Retourner vers la forêt', 'Aller à gauche', 'Lever', 'Longer', 'Avancer', 'Affronter']);
verifier(massue.fin === 'massue', 'ogre avec l\'épée sans bouclier → le coup de massue');

// La fin secrète : récit du magicien + parchemin
const secrete = jouer(['Entrer', 'Aller à droite', 'À gauche', 'Passer par', 'Monter', 'Demander qui est',
    'Le suivre', 'La lumière', 'Aller vers la plaine', 'Brandir', 6, 'Vous écarter', 'Continuer',
    6, 'Fouiller', 'Ramper', 'Retourner devant', 'Le bouclier', 'Retourner en arrière vers la clairière',
    'Retourner en arrière vers la tour', 'Retourner vers la forêt', 'Aller à gauche', 'Lever', 'Longer',
    'Avancer', 'Prononcer son vrai nom']);
verifier(secrete.fin === 'secrete', 'récit + parchemin → fin secrète');

// Choix conditionnel sur les PV : la corniche demande 6 PV
const faible = jeu.creerEtat();
faible.pv = 5;
faible.inventaire.push('lumiere');
jeu.entrerParagraphe(faible, 'grotteEclairee');
verifier(!jeu.choixVisibles('grotteEclairee', faible).some(c => c.texte.startsWith('Longer')),
    'la corniche est cachée à 5 PV');

// Le baume sauve une fois
const sauve = jouer(['Entrer', 'Suivre la plainte', 6, 'Ouvrir', 'Revenir'], e => { e.pv = 3; });
jeu.entrerParagraphe(sauve, 'foretLoup'); // −3 PV → 0 PV
verifier(sauve.pv === REGLES.pvBaume && !sauve.inventaire.includes('baume'), 'le baume ramène le héros à ' + REGLES.pvBaume + ' PV');

// Sans baume, 0 PV → fin « À bout de forces »
const epuise = jouer(['Entrer', 'Suivre la plainte', 1, 'Ouvrir'], e => { e.pv = 2; });
verifier(epuise.fin === 'epuise', 'perdre tous ses PV → à bout de forces');

// Combat : avec 2 PV, deux mauvais jets suffisent à mourir
const combat = jeu.creerEtat();
combat.inventaire.push('epee', 'bouclier');
combat.pv = 2;
jeu.entrerParagraphe(combat, 'ogreCombat');
let r = jeu.tourDeCombat(combat, deTruque(1)); // −3 PV
if (r.issue) jeu.entrerParagraphe(combat, r.issue);
verifier(combat.fin === 'epuise', 'combat perdu par épuisement');

// ---------- Bilan ----------

console.log('\n' + (erreurs === 0 ? 'TOUS LES TESTS PASSENT ✔' : erreurs + ' TEST(S) EN ÉCHEC ✘') + '\n');
process.exit(erreurs === 0 ? 0 : 1);
