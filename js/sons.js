/* ==========================================================
   SONS.JS — Musique, ambiances et bruitages
   ----------------------------------------------------------
   Tout est synthétisé par le navigateur (Web Audio) : aucun
   fichier audio. Trois couches se superposent :
   - l'AMBIANCE du lieu, en boucle (vent, grillons, gouttes,
     feu, chœur…), avec un fondu enchaîné d'un lieu à l'autre ;
   - les BRUITAGES déclenchés par le jeu (dé, épée, dégâts…) ;
   - le BATTEMENT DE CŒUR quand les PV sont bas.
   Une réverbération commune donne de la profondeur à l'ensemble.

   Utilisation depuis script.js :
     Son.jouer('coup')       → un bruitage (voir SONS plus bas)
     Son.ambiance('grotte')  → change d'ambiance (voir AMBIANCES)
     Son.coeur(true)         → active le battement de cœur
   ========================================================== */

const CLE_SON = 'brumenoire.son';

// Numéro de note MIDI → fréquence (69 = la 440 Hz, 60 = do central)
const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);

const hasard = (min, max) => min + Math.random() * (max - min);
const auHasard = liste => liste[Math.floor(Math.random() * liste.length)];

function lireReglageSon() {
    try {
        return localStorage.getItem(CLE_SON) !== '0';
    } catch (erreur) {
        return true;
    }
}

const Son = {
    actif: lireReglageSon(),
    ctx: null,
    sfx: null,          // bus des bruitages
    fond: null,         // bus des ambiances
    envoiReverb: null,  // entrée de la réverbération
    tampons: {},        // bruits blanc, rose et brun pré-calculés
    ambianceVoulue: null,
    ambianceEnCours: null,
    coeurMinuteur: null,
    dernierSurvol: 0,

    // ---------- Mise en place ----------

    // Le navigateur n'autorise le son qu'après un geste du joueur :
    // le contexte audio est donc créé au premier clic
    preparer() {
        if (!this.ctx) {
            const Contexte = window.AudioContext || window.webkitAudioContext;
            if (!Contexte) return null;
            const ctx = this.ctx = new Contexte();

            // Un compresseur en sortie évite la saturation quand les sons s'empilent
            const compresseur = ctx.createDynamicsCompressor();
            compresseur.threshold.value = -18;
            compresseur.ratio.value = 4;
            compresseur.connect(ctx.destination);

            const maitre = this.gain(0.9, compresseur);
            this.sfx = this.gain(1, maitre);
            this.fond = this.gain(0.55, maitre);

            const reverb = ctx.createConvolver();
            reverb.buffer = this.impulsion(3.2);
            reverb.connect(this.gain(0.45, maitre));
            this.envoiReverb = this.gain(1, reverb);

            this.creerTampons();
        }
        if (this.ctx.state === 'suspended') {
            this.ctx.resume().then(() => this.ambiance(this.ambianceVoulue));
        }
        return this.ctx;
    },

    gain(valeur, destination) {
        const noeud = this.ctx.createGain();
        noeud.gain.value = valeur;
        if (destination) noeud.connect(destination);
        return noeud;
    },

    // Réponse d'une grande salle de pierre : un bruit qui s'éteint lentement
    impulsion(duree) {
        const taille = Math.floor(this.ctx.sampleRate * duree);
        const tampon = this.ctx.createBuffer(2, taille, this.ctx.sampleRate);
        for (let canal = 0; canal < 2; canal++) {
            const donnees = tampon.getChannelData(canal);
            for (let i = 0; i < taille; i++) {
                donnees[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / taille, 3.5);
            }
        }
        return tampon;
    },

    // Bruit blanc (aigu, sifflant), rose (vent) et brun (grondement, eau)
    creerTampons() {
        const taille = this.ctx.sampleRate * 4;
        const creer = remplir => {
            const tampon = this.ctx.createBuffer(1, taille, this.ctx.sampleRate);
            remplir(tampon.getChannelData(0));
            return tampon;
        };
        this.tampons.blanc = creer(d => {
            for (let i = 0; i < taille; i++) d[i] = Math.random() * 2 - 1;
        });
        this.tampons.rose = creer(d => {
            let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
            for (let i = 0; i < taille; i++) {
                const w = Math.random() * 2 - 1;
                b0 = 0.99886 * b0 + w * 0.0555179;
                b1 = 0.99332 * b1 + w * 0.0750759;
                b2 = 0.969 * b2 + w * 0.153852;
                b3 = 0.8665 * b3 + w * 0.3104856;
                b4 = 0.55 * b4 + w * 0.5329522;
                b5 = -0.7616 * b5 - w * 0.016898;
                d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
                b6 = w * 0.115926;
            }
        });
        this.tampons.brun = creer(d => {
            let dernier = 0;
            for (let i = 0; i < taille; i++) {
                dernier = (dernier + 0.02 * (Math.random() * 2 - 1)) / 1.02;
                d[i] = dernier * 3.5;
            }
        });
    },

    // ---------- Commandes utilisées par script.js ----------

    basculer() {
        this.actif = !this.actif;
        try {
            localStorage.setItem(CLE_SON, this.actif ? '1' : '0');
        } catch (erreur) {
            // rien à faire
        }
        if (this.actif) {
            if (this.preparer()) this.ambiance(this.ambianceVoulue);
        } else if (this.ambianceEnCours) {
            this.ambianceEnCours.arreter();
            this.ambianceEnCours = null;
        }
    },

    jouer(nom) {
        if (!this.actif || !SONS[nom]) return;
        if (nom === 'survol') {
            // Pas de contexte audio créé par un simple survol, et pas de mitraillage
            if (!this.ctx || performance.now() - this.dernierSurvol < 60) return;
            this.dernierSurvol = performance.now();
        }
        if (!this.preparer()) return;
        SONS[nom](this, this.ctx.currentTime + 0.02);
        if (!this.ambianceEnCours) this.ambiance(this.ambianceVoulue);
    },

    // Change d'ambiance avec un fondu enchaîné (même nom = rien ne change)
    ambiance(nom) {
        this.ambianceVoulue = nom;
        if (!this.actif || !this.ctx) return;
        if (this.ambianceEnCours && this.ambianceEnCours.nom === nom) return;
        if (this.ambianceEnCours) this.ambianceEnCours.arreter();
        this.ambianceEnCours = AMBIANCES[nom] ? this.creerAmbiance(nom) : null;
    },

    // Battement de cœur : « poum-poum » toutes les 0,85 s
    coeur(actif) {
        if (actif === Boolean(this.coeurMinuteur)) return;
        if (!actif) {
            clearInterval(this.coeurMinuteur);
            this.coeurMinuteur = null;
            return;
        }
        const battre = () => {
            if (!this.actif || !this.ctx) return;
            const t = this.ctx.currentTime + 0.02;
            [[0, 0.5], [0.24, 0.35]].forEach(([decalage, volume]) => {
                this.impact(t + decalage, 95, 42, 0.16, volume, { filtre: 'lowpass', ff: 260 });
                this.souffle({ t: t + decalage, duree: 0.08, volume: volume * 0.5, filtre: 'lowpass', ff: 180, couleur: 'brun' });
            });
        };
        battre();
        this.coeurMinuteur = setInterval(battre, 850);
    },

    // ---------- Briques de base ----------

    // Une note avec enveloppe. Options : t, freq, fin (glissando), glisse (durée du glissando),
    // duree, volume, type, detune, attaque, relache (note tenue), filtre, ff, ffFin, q,
    // pan (-1 gauche → 1 droite), reverb (quantité envoyée), sortie
    voix(o) {
        const source = this.ctx.createOscillator();
        source.type = o.type || 'sine';
        source.frequency.setValueAtTime(o.freq, o.t);
        if (o.fin) source.frequency.exponentialRampToValueAtTime(o.fin, o.t + (o.glisse || o.duree));
        if (o.detune) source.detune.value = o.detune;
        this.chaine(source, o);
        source.start(o.t);
        source.stop(o.t + o.duree + 0.1);
    },

    // Un bruit filtré avec enveloppe (souffle, choc, crépitement, cymbale…)
    souffle(o) {
        const source = this.ctx.createBufferSource();
        source.buffer = this.tampons[o.couleur || 'blanc'];
        source.loop = true;
        this.chaine(source, o);
        source.start(o.t, Math.random() * 3);
        source.stop(o.t + o.duree + 0.1);
    },

    // source → filtre → enveloppe → panoramique → sortie (+ réverbération)
    chaine(source, o) {
        const ctx = this.ctx;
        const t = o.t;
        const volume = o.volume || 0.2;
        const attaque = o.attaque || 0.005;
        let noeud = source;

        if (o.filtre) {
            const filtre = ctx.createBiquadFilter();
            filtre.type = o.filtre;
            filtre.frequency.setValueAtTime(o.ff, t);
            filtre.Q.value = o.q || 1;
            if (o.ffFin) filtre.frequency.exponentialRampToValueAtTime(o.ffFin, t + (o.ffDuree || o.duree));
            noeud.connect(filtre);
            noeud = filtre;
        }

        const enveloppe = ctx.createGain();
        enveloppe.gain.setValueAtTime(0.0001, t);
        enveloppe.gain.exponentialRampToValueAtTime(volume, t + attaque);
        if (o.relache) enveloppe.gain.setValueAtTime(volume, Math.max(t + attaque, t + o.duree - o.relache));
        enveloppe.gain.exponentialRampToValueAtTime(0.0001, t + o.duree);
        noeud.connect(enveloppe);
        noeud = enveloppe;

        if (o.pan && ctx.createStereoPanner) {
            const panoramique = ctx.createStereoPanner();
            panoramique.pan.value = o.pan;
            noeud.connect(panoramique);
            noeud = panoramique;
        }

        noeud.connect(o.sortie || this.sfx);
        if (o.reverb) noeud.connect(this.gain(o.reverb, this.envoiReverb));
    },

    // ---------- Instruments ----------

    impact(t, freq, fin, duree, volume, extra = {}) {
        this.voix({ t, freq, fin, duree, volume, attaque: 0.002, ...extra });
    },

    // Cloche : partiels inharmoniques, les plus aigus s'éteignent plus vite
    cloche(t, freq, duree, volume, extra = {}) {
        [[1, 1], [2, 0.5], [2.76, 0.35], [4.07, 0.18], [5.4, 0.1]].forEach(([rapport, niveau], i) => {
            this.voix({ t, freq: freq * rapport, duree: duree / (1 + i * 0.6), volume: volume * niveau, attaque: 0.002, ...extra });
        });
    },

    // Gong : partiels très inharmoniques et légèrement désaccordés
    gong(t, freq, duree, volume, extra = {}) {
        [[1, 1], [1.48, 0.6], [2.1, 0.45], [2.94, 0.3], [3.6, 0.2], [4.7, 0.12]].forEach(([rapport, niveau], i) => {
            this.voix({ t, freq: freq * rapport * hasard(0.998, 1.002), duree: duree / (1 + i * 0.35), volume: volume * niveau, attaque: 0.015, ...extra });
        });
        this.souffle({ t, duree: 1.5, volume: volume * 0.3, filtre: 'bandpass', ff: freq * 8, q: 1.5, ...extra });
    },

    // Lame d'acier : partiels d'une barre métallique
    metal(t, freq, duree, volume, extra = {}) {
        [[1, 1], [2.76, 0.6], [5.4, 0.4], [8.93, 0.25], [13.34, 0.15]].forEach(([rapport, niveau], i) => {
            this.voix({ t, freq: freq * rapport, duree: duree / (1 + i * 0.8), volume: volume * niveau, attaque: 0.001, ...extra });
        });
    },

    // Cuivre : deux dents de scie désaccordées, le filtre s'ouvre à l'attaque
    cuivre(t, freq, duree, volume, extra = {}) {
        [-6, 6].forEach(detune => this.voix({
            t, freq, duree, volume: volume / 2, type: 'sawtooth', detune,
            attaque: 0.05, relache: Math.min(0.4, duree * 0.5),
            filtre: 'lowpass', ff: freq * 1.5, ffFin: freq * 6, ffDuree: 0.1, q: 1.5,
            ...extra
        }));
    },

    // Harpe : attaque sèche, le son s'assombrit en s'éteignant
    pince(t, freq, volume, extra = {}) {
        this.voix({ t, freq, duree: 1.8, volume, type: 'triangle', attaque: 0.003, filtre: 'lowpass', ff: freq * 8, ffFin: freq * 2, ...extra });
        this.voix({ t, freq: freq * 2, duree: 0.6, volume: volume * 0.3, attaque: 0.003, ...extra });
    },

    // Nappe de cordes : dents de scie désaccordées, filtrées, à l'attaque lente
    nappe(t, frequences, duree, volume, extra = {}) {
        frequences.forEach(freq => [-7, 7].forEach(detune => this.voix({
            t, freq, duree, volume, type: 'sawtooth', detune,
            attaque: duree * 0.3, relache: duree * 0.4, filtre: 'lowpass', ff: 900, q: 0.5,
            ...extra
        })));
    },

    // Timbale / tambour de guerre : corps grave + peau + frappe
    timbale(t, freq, volume, extra = {}) {
        this.voix({ t, freq, fin: freq * 0.75, duree: 0.8, volume, attaque: 0.002, ...extra });
        this.voix({ t, freq: freq * 2, fin: freq * 1.5, duree: 0.25, volume: volume * 0.4, type: 'triangle', attaque: 0.002, ...extra });
        this.souffle({ t, duree: 0.12, volume: volume * 0.6, filtre: 'lowpass', ff: 500, couleur: 'brun', ...extra });
    },

    // Choc d'un dé d'os sur le bois
    clac(t, volume, hauteur) {
        this.souffle({ t, duree: 0.025, volume, filtre: 'bandpass', ff: 3200 * hauteur, q: 1.5 });
        this.voix({ t, freq: 2100 * hauteur, duree: 0.04, volume: volume * 0.15, type: 'triangle', attaque: 0.001 });
        this.voix({ t, freq: 3400 * hauteur, duree: 0.03, volume: volume * 0.08, attaque: 0.001 });
    },

    // Grincement de bois : des clics très rapprochés, filtrés très serré
    grincement(t, extra = {}) {
        const duree = hasard(0.6, 1.2);
        this.voix({
            t, freq: hasard(18, 28), fin: hasard(35, 55), glisse: duree, duree, volume: 0.35,
            type: 'sawtooth', filtre: 'bandpass', ff: hasard(650, 1050), q: 9, attaque: 0.1,
            ...extra
        });
    },

    oiseau(t, extra = {}) {
        const base = hasard(2500, 4000);
        const notes = 2 + Math.floor(Math.random() * 4);
        for (let i = 0; i < notes; i++) {
            this.voix({ t: t + i * 0.09, freq: base, fin: base * hasard(1.3, 1.7), duree: 0.06, volume: 0.025, ...extra });
        }
    },

    // ---------- Ambiances en boucle ----------

    // Construit une ambiance : tous ses sons passent par « sortie »,
    // qu'on monte en fondu au début et qu'on baisse à l'arrêt
    creerAmbiance(nom) {
        const ctx = this.ctx;
        const sortie = this.gain(0, this.fond);
        sortie.gain.setValueAtTime(0.0001, ctx.currentTime);
        sortie.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 2.5);

        const a = {
            nom,
            sortie,
            sources: [],
            minuteurs: [],
            actif: true,

            // Bruit continu filtré (vent, eau, feu…)
            bruit: (couleur, typeFiltre, ff, q, volume) => {
                const source = ctx.createBufferSource();
                source.buffer = this.tampons[couleur];
                source.loop = true;
                const filtre = ctx.createBiquadFilter();
                filtre.type = typeFiltre;
                filtre.frequency.value = ff;
                filtre.Q.value = q;
                const niveau = this.gain(volume, sortie);
                source.connect(filtre).connect(niveau);
                source.start(0, Math.random() * 3);
                a.sources.push(source);
                return { filtre, gain: niveau };
            },

            // Note tenue (bourdon)
            osc: (type, freq, volume, ff) => {
                const source = ctx.createOscillator();
                source.type = type;
                source.frequency.value = freq;
                const niveau = this.gain(volume, sortie);
                if (ff) {
                    const filtre = ctx.createBiquadFilter();
                    filtre.type = 'lowpass';
                    filtre.frequency.value = ff;
                    source.connect(filtre).connect(niveau);
                } else {
                    source.connect(niveau);
                }
                source.start();
                a.sources.push(source);
                return { osc: source, gain: niveau };
            },

            // Voix de chœur « aah » : une dent de scie passée dans deux formants
            choeur: (freq, volume) => {
                const source = ctx.createOscillator();
                source.type = 'sawtooth';
                source.frequency.value = freq;
                const niveau = this.gain(volume, sortie);
                [[750, 5], [1150, 7]].forEach(([ff, q]) => {
                    const formant = ctx.createBiquadFilter();
                    formant.type = 'bandpass';
                    formant.frequency.value = ff;
                    formant.Q.value = q;
                    source.connect(formant).connect(niveau);
                });
                a.lfo(hasard(4.5, 5.5), 4, source.detune); // vibrato
                source.start();
                a.sources.push(source);
                return niveau;
            },

            // Oscillation lente d'un réglage (le vent qui forcit puis faiblit…)
            lfo: (freq, profondeur, parametre) => {
                const source = ctx.createOscillator();
                source.frequency.value = freq;
                source.connect(this.gain(profondeur, parametre));
                source.start();
                a.sources.push(source);
            },

            // Événement à intervalle aléatoire entre min et max secondes
            repeter: (min, max, jouer) => {
                const index = a.minuteurs.push(0) - 1;
                const suivant = () => {
                    if (!a.actif) return;
                    jouer(ctx.currentTime + 0.05);
                    a.minuteurs[index] = setTimeout(suivant, hasard(min, max) * 1000);
                };
                a.minuteurs[index] = setTimeout(suivant, hasard(0, max) * 500);
            },

            // Musique : on programme « periode » secondes d'avance, en boucle
            boucle: (periode, jouer) => {
                jouer(ctx.currentTime + 0.1);
                a.minuteurs.push(setInterval(() => a.actif && jouer(ctx.currentTime + 0.1), periode * 1000));
            },

            arreter: () => {
                a.actif = false;
                a.minuteurs.forEach(minuteur => clearTimeout(minuteur));
                const t = ctx.currentTime;
                sortie.gain.cancelScheduledValues(t);
                sortie.gain.setValueAtTime(Math.max(sortie.gain.value, 0.0001), t);
                sortie.gain.exponentialRampToValueAtTime(0.0001, t + 2);
                setTimeout(() => {
                    a.sources.forEach(source => source.stop());
                    sortie.disconnect();
                }, 2200);
            }
        };

        AMBIANCES[nom](this, a);
        return a;
    }
};

// ==========================================================
// BRUITAGES — chacun reçoit (Son, instant de départ)
// ==========================================================

const SONS = {
    // Survol d'un choix : un tic de verre presque imperceptible
    survol: (s, t) => s.voix({ t, freq: 2400, duree: 0.04, volume: 0.025 }),

    // Clic sur un choix : plume / bois
    clic: (s, t) => {
        s.voix({ t, freq: 1100, fin: 600, duree: 0.06, volume: 0.1, type: 'triangle' });
        s.souffle({ t, duree: 0.03, volume: 0.12, filtre: 'bandpass', ff: 3000, q: 2 });
        s.impact(t, 180, 90, 0.1, 0.12);
    },

    // Page qu'on tourne : trois froissements qui montent dans l'aigu
    page: (s, t) => {
        [0, 0.06, 0.13].forEach((decalage, i) => s.souffle({
            t: t + 0.08 + decalage, duree: 0.18 - i * 0.03, volume: 0.06 + i * 0.03,
            filtre: 'bandpass', ff: 1500 + i * 1200, ffFin: 4500, q: 0.9, couleur: 'rose'
        }));
    },

    // Énigme : deux cloches en triton, bourdon grave et souffle qui monte
    mystere: (s, t) => {
        s.cloche(t, NOTE(69), 3, 0.06, { reverb: 0.8, pan: -0.3 });
        s.cloche(t + 0.35, NOTE(75), 3, 0.05, { reverb: 0.8, pan: 0.3 });
        s.souffle({ t, duree: 2.5, volume: 0.05, filtre: 'bandpass', ff: 600, ffFin: 2500, q: 3, attaque: 1.5, reverb: 0.5 });
        s.voix({ t, freq: NOTE(38), duree: 3, volume: 0.1, type: 'triangle', attaque: 0.8, relache: 1.5, filtre: 'lowpass', ff: 300 });
    },

    // Début de l'aventure : aspiration, puis gong et accord de ré mineur
    debut: (s, t) => {
        s.souffle({ t, duree: 1, volume: 0.15, filtre: 'bandpass', ff: 300, ffFin: 3000, q: 1, attaque: 0.9 });
        s.gong(t + 0.9, NOTE(38), 6, 0.22, { reverb: 0.5 });
        s.timbale(t + 0.9, 65, 0.4);
        s.nappe(t + 0.9, [NOTE(50), NOTE(53), NOTE(57)], 5, 0.03, { reverb: 0.6 });
    },

    // Dé qui roule : grondement sur le bois + chocs irréguliers
    de: (s, t) => {
        s.souffle({ t, duree: 0.6, volume: 0.12, filtre: 'lowpass', ff: 500, couleur: 'brun' });
        for (let d = 0; d < 0.6; d += hasard(0.045, 0.115)) {
            s.clac(t + d, hasard(0.25, 0.5), hasard(0.85, 1.2));
        }
    },

    // Dé qui se pose : trois rebonds qui s'amortissent
    pose: (s, t) => {
        s.clac(t, 0.6, 1);
        s.clac(t + 0.08, 0.35, 1.05);
        s.clac(t + 0.14, 0.18, 1.1);
        s.impact(t, 190, 80, 0.18, 0.35);
    },

    // Jet réussi : deux cloches claires et un scintillement
    reussite: (s, t) => {
        s.cloche(t, NOTE(84), 1.4, 0.09, { reverb: 0.5 });
        s.cloche(t + 0.09, NOTE(91), 1.6, 0.08, { reverb: 0.5 });
        s.souffle({ t, duree: 0.8, volume: 0.04, filtre: 'highpass', ff: 5000, ffFin: 9000, attaque: 0.05, reverb: 0.4 });
    },

    // Jet raté : cuivres graves dissonants (seconde mineure)
    echec: (s, t) => {
        s.cuivre(t, NOTE(45), 1.1, 0.12, { reverb: 0.3 });
        s.cuivre(t, NOTE(46), 1.1, 0.1);
        s.impact(t, 90, 40, 0.5, 0.4);
    },

    // Coup d'épée : sifflement de la lame, puis choc d'acier
    coup: (s, t) => {
        s.souffle({ t, duree: 0.16, volume: 0.25, filtre: 'bandpass', ff: 700, ffFin: 4000, q: 1.2 });
        s.metal(t + 0.12, 587, 1.2, 0.1, { reverb: 0.35 });
        s.souffle({ t: t + 0.12, duree: 0.08, volume: 0.35, filtre: 'highpass', ff: 3500 });
        s.impact(t + 0.12, 160, 60, 0.25, 0.35);
    },

    // Dégâts : choc sourd dans le corps + craquement + cordes qui grincent
    degats: (s, t) => {
        s.impact(t, 130, 32, 0.45, 0.7);
        s.souffle({ t, duree: 0.3, volume: 0.45, filtre: 'lowpass', ff: 1200, ffFin: 200, couleur: 'brun' });
        s.souffle({ t, duree: 0.06, volume: 0.3, filtre: 'bandpass', ff: 2200 });
        [NOTE(57), NOTE(58)].forEach(f => s.voix({
            t: t + 0.02, freq: f, fin: f * 0.94, duree: 0.5, volume: 0.05,
            type: 'sawtooth', filtre: 'lowpass', ff: 1400, reverb: 0.2
        }));
    },

    // Soin : souffle lumineux, cascade de cloches en do majeur, nappe douce
    soin: (s, t) => {
        s.souffle({ t, duree: 1.2, volume: 0.05, filtre: 'highpass', ff: 3000, ffFin: 8000, attaque: 0.3, reverb: 0.6 });
        [72, 76, 79, 84, 88].forEach((n, i) => s.cloche(t + i * 0.07, NOTE(n), 1.6, 0.05, { reverb: 0.6, pan: (i - 2) * 0.2 }));
        s.nappe(t, [NOTE(60), NOTE(64), NOTE(67)], 1.6, 0.02, { reverb: 0.6 });
    },

    // Objet trouvé : souffle qui monte, pluie d'étincelles, accord de cloches
    objet: (s, t) => {
        s.souffle({ t, duree: 0.35, volume: 0.12, filtre: 'bandpass', ff: 400, ffFin: 6000, q: 1.5 });
        for (let i = 0; i < 10; i++) {
            s.voix({
                t: t + 0.05 + i * 0.035, freq: NOTE(auHasard([84, 86, 88, 91, 93, 96])),
                duree: 0.25, volume: 0.04, type: 'triangle', pan: hasard(-0.7, 0.7), reverb: 0.5
            });
        }
        [84, 88, 91].forEach(n => s.cloche(t + 0.35, NOTE(n), 2.2, 0.05, { reverb: 0.6 }));
    },

    // Mort : inspiration, gong grave, cuivres en ré mineur, plainte descendante
    mort: (s, t) => {
        s.souffle({ t, duree: 1.2, volume: 0.18, filtre: 'bandpass', ff: 200, ffFin: 2000, q: 1, attaque: 1.1 });
        s.gong(t + 1.1, 55, 7, 0.3, { reverb: 0.6 });
        s.timbale(t + 1.1, 45, 0.6);
        [38, 41, 45].forEach(n => s.cuivre(t + 1.2, NOTE(n), 4.5, 0.08, { attaque: 0.8, relache: 2.5, ffFin: NOTE(n) * 3, reverb: 0.5 }));
        [62, 60, 58, 57].forEach((n, i) => s.voix({
            t: t + 1.8 + i * 0.7, freq: NOTE(n), duree: 1.2, volume: 0.03,
            type: 'triangle', attaque: 0.2, relache: 0.6, reverb: 0.7
        }));
    },

    // Victoire : roulement de timbales, fanfare de cuivres, cymbale et cloches
    victoire: (s, t) => {
        for (let i = 0; i < 12; i++) s.timbale(t + i * 0.05, 82, 0.05 + i * 0.02);
        const m = t + 0.65;
        [[67, 0, 0.16], [67, 0.18, 0.12], [72, 0.32, 0.3], [76, 0.64, 0.3], [79, 0.96, 1.8]].forEach(([n, decalage, duree]) => {
            s.cuivre(m + decalage, NOTE(n), duree + 0.1, 0.12, { reverb: 0.4 });
        });
        [48, 55, 60, 64].forEach(n => s.cuivre(m + 0.96, NOTE(n), 2.4, 0.06, { attaque: 0.1, relache: 1, reverb: 0.5 }));
        s.timbale(m + 0.96, 65, 0.6);
        s.souffle({ t: m + 0.96, duree: 2.5, volume: 0.1, filtre: 'highpass', ff: 6000, reverb: 0.5 });
        [84, 88, 91, 96].forEach((n, i) => s.cloche(m + 1.1 + i * 0.1, NOTE(n), 2, 0.04, { reverb: 0.7 }));
    },

    // Fuite : harpe qui descend sur un accord mineur
    fuite: (s, t) => {
        [69, 67, 65, 64, 62].forEach((n, i) => s.pince(t + i * 0.45, NOTE(n), 0.12, { reverb: 0.6 }));
        s.nappe(t, [NOTE(50), NOTE(53), NOTE(57)], 3.5, 0.025, { reverb: 0.6 });
    },

    // Son réactivé
    activer: (s, t) => {
        [79, 84].forEach((n, i) => s.cloche(t + i * 0.08, NOTE(n), 0.8, 0.06, { reverb: 0.4 }));
    }
};

// ==========================================================
// AMBIANCES — chacune reçoit (Son, outils de l'ambiance)
// ==========================================================

// Accords de quatre temps, avec arpège de harpe : sert au thème et à la victoire
function jouerAccords(s, a, t, accords, volume) {
    accords.forEach((accord, i) => {
        const debut = t + i * 4;
        s.nappe(debut, accord.map(NOTE), 4.6, volume, { sortie: a.sortie, reverb: 0.25 });
        s.voix({ t: debut, freq: NOTE(accord[0] - 12), duree: 4.4, volume: 0.06, attaque: 0.5, relache: 1.5, sortie: a.sortie });
        for (let k = 0; k < 8; k++) {
            if (Math.random() < 0.35) continue;
            const note = accord[k % 3] + (k >= 4 ? 24 : 12);
            s.pince(debut + k * 0.5, NOTE(note), 0.035, { sortie: a.sortie, reverb: 0.35, pan: hasard(-0.5, 0.5) });
        }
    });
}

const AMBIANCES = {
    // Écran titre : thème en ré mineur (Rém – Si♭ – Solm – La) sur fond de vent
    accueil: (s, a) => {
        const vent = a.bruit('rose', 'bandpass', 400, 0.8, 0.12);
        a.lfo(0.06, 200, vent.filtre.frequency);
        a.boucle(16, t => jouerAccords(s, a, t, [[50, 53, 57], [46, 50, 53], [43, 46, 50], [45, 49, 52]], 0.02));
    },

    // Forêt : vent dans les branches, grillons, hibou, branche qui craque
    foret: (s, a) => {
        const vent = a.bruit('rose', 'bandpass', 500, 0.7, 0.16);
        a.lfo(0.07, 250, vent.filtre.frequency);
        a.lfo(0.11, 0.06, vent.gain.gain);
        a.repeter(0.4, 1.6, t => {
            const freq = hasard(4300, 4900);
            const pan = hasard(-0.8, 0.8);
            const chants = 3 + Math.floor(Math.random() * 4);
            for (let i = 0; i < chants; i++) {
                s.voix({ t: t + i * 0.045, freq, duree: 0.025, volume: 0.012, sortie: a.sortie, pan });
            }
        });
        a.repeter(9, 20, t => {
            const pan = hasard(-0.5, 0.5);
            [[0, 400, 370, 0.4], [0.45, 360, 330, 0.22], [0.62, 360, 330, 0.22]].forEach(([decalage, freq, fin, duree]) => {
                s.voix({ t: t + decalage, freq, fin, duree, volume: 0.05, attaque: 0.06, filtre: 'lowpass', ff: 900, sortie: a.sortie, reverb: 0.15, pan });
            });
        });
        a.repeter(12, 25, t => {
            for (let i = 0; i < 3; i++) {
                s.souffle({ t: t + i * 0.03 + hasard(0, 0.02), duree: 0.03, volume: 0.08, filtre: 'highpass', ff: 1800, sortie: a.sortie, pan: 0.6 });
            }
        });
    },

    // Caverne : grondement sourd, bourdon, gouttes qui résonnent, éboulements lointains
    grotte: (s, a) => {
        a.bruit('brun', 'lowpass', 160, 0.7, 0.35);
        a.osc('triangle', 55, 0.05, 300);
        a.osc('triangle', 55.6, 0.05, 300);
        a.repeter(0.7, 2.8, t => {
            const freq = hasard(900, 2000);
            s.voix({ t, freq, fin: freq * 0.45, glisse: 0.06, duree: 0.12, volume: 0.07, sortie: a.sortie, reverb: 0.3, pan: hasard(-0.8, 0.8) });
        });
        a.repeter(15, 30, t => {
            for (let i = 0; i < 6; i++) {
                s.souffle({ t: t + i * 0.08 + hasard(0, 0.05), duree: 0.25, volume: 0.1, filtre: 'lowpass', ff: 400, couleur: 'brun', sortie: a.sortie, reverb: 0.2 });
            }
        });
    },

    // Repaire de l'ogre : feu qui ronfle et crépite, marmite, bourdon menaçant, souffle de la bête
    ogre: (s, a) => {
        const feu = a.bruit('brun', 'lowpass', 700, 0.5, 0.22);
        a.lfo(3.3, 0.06, feu.gain.gain);
        a.osc('sawtooth', 41, 0.05, 140);
        a.osc('sawtooth', 41.5, 0.05, 140);
        a.repeter(0.04, 0.3, t => s.souffle({
            t, duree: hasard(0.004, 0.02), volume: hasard(0.05, 0.2),
            filtre: 'highpass', ff: 2500, sortie: a.sortie, pan: hasard(-0.4, 0.4)
        }));
        a.repeter(0.2, 0.9, t => {
            const freq = hasard(140, 300);
            s.voix({ t, freq, fin: freq * 1.9, duree: 0.07, volume: 0.04, sortie: a.sortie, pan: 0.4 });
        });
        a.repeter(8, 16, t => {
            s.souffle({ t, duree: 1.6, volume: 0.12, filtre: 'bandpass', ff: 300, ffFin: 180, q: 4, attaque: 0.6, couleur: 'rose', sortie: a.sortie });
            s.voix({ t, freq: 62, fin: 52, duree: 1.6, volume: 0.06, type: 'sawtooth', attaque: 0.6, filtre: 'lowpass', ff: 260, sortie: a.sortie });
        });
    },

    // Tour : vent qui hurle dans les meurtrières, bois qui grince, cloche lointaine
    tour: (s, a) => {
        const vent1 = a.bruit('rose', 'bandpass', 520, 7, 1.2);
        const vent2 = a.bruit('rose', 'bandpass', 800, 9, 0.9);
        a.lfo(0.05, 180, vent1.filtre.frequency);
        a.lfo(0.083, 260, vent2.filtre.frequency);
        a.lfo(0.04, 0.5, vent1.gain.gain);
        a.repeter(7, 15, t => s.grincement(t, { sortie: a.sortie, pan: hasard(-0.5, 0.5) }));
        a.repeter(14, 26, t => s.cloche(t, NOTE(45), 4, 0.05, { sortie: a.sortie, reverb: 0.25 }));
    },

    // Sommet du magicien : accord scintillant, carillons, sorts murmurés
    magicien: (s, a) => {
        a.bruit('rose', 'bandpass', 700, 0.6, 0.05);
        [64, 68, 71, 75].forEach((n, i) => {
            const voix = a.osc('sine', NOTE(n), 0.012);
            a.lfo(3 + i * 0.7, 0.006, voix.gain.gain);
        });
        a.repeter(0.5, 2.2, t => s.cloche(t, NOTE(auHasard([76, 78, 80, 83, 85, 88, 90])), 2.5, 0.025, {
            sortie: a.sortie, reverb: 0.3, pan: hasard(-0.8, 0.8)
        }));
        a.repeter(10, 18, t => s.souffle({
            t, duree: 2.5, volume: 0.06, filtre: 'bandpass', ff: 800, ffFin: 4000, q: 5, attaque: 1.5, sortie: a.sortie, reverb: 0.25
        }));
    },

    // Clairière et lac noir : clapotis, brise glacée, chœur fantôme en la mineur
    prairie: (s, a) => {
        const eau = a.bruit('brun', 'lowpass', 380, 0.7, 0.25);
        a.lfo(0.15, 0.12, eau.gain.gain);
        a.bruit('rose', 'highpass', 3000, 0.5, 0.025);
        [57, 60, 64].forEach((n, i) => {
            const voix = a.choeur(NOTE(n), 0.07);
            a.lfo(0.07 + i * 0.02, 0.05, voix.gain);
        });
        a.repeter(1.5, 3.5, t => s.souffle({
            t, duree: 0.9, volume: 0.15, filtre: 'lowpass', ff: 500, attaque: 0.3, couleur: 'brun', sortie: a.sortie, pan: hasard(-0.6, 0.6)
        }));
    },

    // Bâtisse : vent qui siffle entre les planches, grincements, volet qui claque
    batisse: (s, a) => {
        const sifflet = a.bruit('rose', 'bandpass', 950, 6, 0.6);
        a.lfo(0.09, 150, sifflet.filtre.frequency);
        a.lfo(0.05, 0.4, sifflet.gain.gain);
        a.bruit('brun', 'lowpass', 300, 0.7, 0.15);
        a.repeter(4, 10, t => s.grincement(t, { sortie: a.sortie, pan: hasard(-0.7, 0.7) }));
        a.repeter(9, 18, t => {
            for (let i = 0; i < 3; i++) {
                s.impact(t + i * 0.11, 220, 90, 0.08, 0.1 - i * 0.025, { sortie: a.sortie, reverb: 0.15 });
            }
        });
    },

    // Combat : tambours de guerre à 100 BPM, basse obstinée, cordes tendues
    combat: (s, a) => {
        a.bruit('brun', 'lowpass', 120, 0.7, 0.2);
        const temps = 0.6;
        const basse = [38, 38, 41, 38, 40, 38, 36, 37];
        a.boucle(temps * 8, t => {
            [0, 1.5, 2, 3, 4, 5.5, 6, 6.5, 7, 7.5].forEach(b => {
                const fort = b % 4 === 0;
                s.timbale(t + b * temps, fort ? 70 : 82, fort ? 0.35 : 0.2, { sortie: a.sortie });
            });
            for (let i = 0; i < 16; i++) {
                s.voix({
                    t: t + i * temps / 2, freq: NOTE(basse[i % 8]), duree: temps / 2 * 0.9, volume: 0.07,
                    type: 'sawtooth', filtre: 'lowpass', ff: 500, ffFin: 250, sortie: a.sortie
                });
            }
            s.nappe(t + 4 * temps, [NOTE(62), NOTE(63)], 4 * temps, 0.012, { sortie: a.sortie, reverb: 0.15 });
        });
    },

    // Après la mort : bourdon funèbre, vent, glas lointain
    mort: (s, a) => {
        a.osc('triangle', 36.7, 0.1, 200);
        a.osc('sine', 73.4, 0.04);
        const vent = a.bruit('rose', 'bandpass', 300, 1, 0.08);
        a.lfo(0.05, 120, vent.filtre.frequency);
        a.repeter(6, 12, t => s.cloche(t, NOTE(50), 5, 0.025, { sortie: a.sortie, reverb: 0.3 }));
    },

    // Après la victoire : accords lumineux (Do – Fa – Lam – Sol) et oiseaux du matin
    victoire: (s, a) => {
        // Les accords démarrent 3 s plus tard pour laisser finir la fanfare
        a.boucle(16, t => jouerAccords(s, a, t + 3, [[48, 52, 55], [53, 57, 60], [45, 48, 52], [55, 59, 62]], 0.018));
        a.repeter(3, 7, t => s.oiseau(t, { sortie: a.sortie, pan: hasard(-0.7, 0.7) }));
    }
};

// Le premier geste du joueur débloque l'audio et lance l'ambiance en attente
['pointerdown', 'keydown'].forEach(type => document.addEventListener(type, () => {
    if (Son.actif && Son.preparer()) Son.ambiance(Son.ambianceVoulue);
}));
