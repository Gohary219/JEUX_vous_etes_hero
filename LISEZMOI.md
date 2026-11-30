# Les ombres de Brumenoire — Le jeu dont vous êtes le héros

Un ogre a enlevé la fille du forgeron. Le joueur la poursuit à travers la forêt,
la tour, la clairière, la bâtisse et la caverne : ses choix, ses objets et ses
jets de dé décident de l'une des 11 fins possibles.

## Lancer le jeu

Ouvrir `index.html` dans un navigateur récent (Chrome, Edge, Firefox, Safari).
Aucune installation n'est nécessaire.

Tests automatiques de l'histoire (facultatif, nécessite Node.js) :

```
node tests/test-parcours.js
```

## Organisation du code

| Fichier | Rôle |
|---|---|
| `index.html` | Structure de la page |
| `style.css` | Apparence (thème grimoire, animations, version mobile) |
| `js/histoire.js` | **Données** : paragraphes, choix, objets, lieux, fins |
| `js/moteur.js` | **Règles** : PV, dé, combat, objets — sans aucun affichage |
| `js/sauvegarde.js` | Sauvegarde automatique de la partie et des fins découvertes |
| `js/sons.js` | Musique, ambiances et bruitages (générés par Web Audio) |
| `js/effets.js` | Particules (lucioles, étincelles) et inclinaison 3D de l'image |
| `script.js` | **Affichage** : relie le moteur à la page et aux clics du joueur |
| `tests/test-parcours.js` | Explore toutes les parties possibles et vérifie l'histoire |
| `histoire.md`, `schemaHistoire.png` | Énoncé de l'histoire et schéma des scènes |

Séparer les données, les règles et l'affichage permet d'ajouter un paragraphe
en modifiant seulement `histoire.js`, et de tester toutes les règles sans
navigateur.

## Fonctionnalités

- Les 7 scènes du schéma, avec les trois fins de la consigne face à l'ogre.
- Points de vie, épreuves au dé, combat au tour par tour contre l'ogre.
- Inventaire de 5 objets, dont un baume de seconde chance et un parchemin.
- Choix conditionnels (objet possédé, PV suffisants, indice découvert).
- Une fin secrète et une galerie des 11 fins découvertes.
- Carte des lieux visités et récapitulatif de la partie à la fin.
- Sauvegarde automatique : on peut fermer la page et reprendre plus tard.
- Ambiance sonore propre à chaque lieu et animations (bouton son en haut à droite).
- Adapté au mobile, jouable au clavier (touches 1 à 9) et respect du réglage
  « réduire les animations » du système.
