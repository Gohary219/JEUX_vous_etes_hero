/* ==========================================================
   EFFETS.JS — Particules d'ambiance
   ----------------------------------------------------------
   Purement décoratif : le jeu fonctionne sans ce fichier.
   Les particules (lucioles, braises, poussière…) prennent
   la couleur du lieu, définie en CSS par --particule.
   Les sons sont dans js/sons.js.
   ========================================================== */

const MOUVEMENT_REDUIT = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const SOURIS = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

// ---------- Particules ----------
// Deux calques : les lucioles DERRIÈRE la page (canvas du HTML),
// les étincelles et la traînée du curseur DEVANT (canvas créé ici).

const Particules = {
    ctx: null,
    ctxAvant: null,
    liste: [],
    couleur: '226, 194, 122',
    image: 0,

    demarrer(canvas) {
        if (MOUVEMENT_REDUIT || !canvas.getContext) return;
        this.ctx = canvas.getContext('2d');

        const avant = document.createElement('canvas');
        avant.className = 'particules particules--avant';
        avant.setAttribute('aria-hidden', 'true');
        document.body.appendChild(avant);
        this.ctxAvant = avant.getContext('2d');

        this.redimensionner();
        window.addEventListener('resize', () => this.redimensionner());

        // Population de fond : quelques dizaines de lucioles selon la taille de l'écran
        const nombre = Math.min(55, Math.round(innerWidth * innerHeight / 22000));
        for (let i = 0; i < nombre; i++) this.liste.push(this.creer(true));

        if (SOURIS) this.suivreCurseur();

        const boucle = () => {
            if (!document.hidden) this.dessiner();
            requestAnimationFrame(boucle);
        };
        requestAnimationFrame(boucle);
    },

    redimensionner() {
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        for (const ctx of [this.ctx, this.ctxAvant]) {
            ctx.canvas.width = innerWidth * ratio;
            ctx.canvas.height = innerHeight * ratio;
            ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        }
    },

    // Traînée de poussière lumineuse derrière la souris
    suivreCurseur() {
        let dernier = 0;
        window.addEventListener('pointermove', evenement => {
            const maintenant = performance.now();
            if (maintenant - dernier < 30 || this.liste.length > 500) return;
            dernier = maintenant;
            this.liste.push({
                x: evenement.clientX + (Math.random() - 0.5) * 4,
                y: evenement.clientY + (Math.random() - 0.5) * 4,
                vx: (Math.random() - 0.5) * 0.6,
                vy: -Math.random() * 0.6,
                r: 0.6 + Math.random() * 1.1,
                phase: 0,
                vie: 25 + Math.random() * 25,
                gravite: 0.015
            });
        });
    },

    // Une luciole qui dérive lentement vers le haut
    creer(nImporteOu) {
        return {
            x: Math.random() * innerWidth,
            y: nImporteOu ? Math.random() * innerHeight : innerHeight + 10,
            vx: (Math.random() - 0.5) * 0.2,
            vy: -(0.15 + Math.random() * 0.35),
            r: 0.8 + Math.random() * 1.8,
            phase: Math.random() * Math.PI * 2,
            vie: Infinity
        };
    },

    // Gerbe d'étincelles à un point précis de l'écran
    eclat(x, y, nombre, couleur) {
        if (!this.ctx) return;
        for (let i = 0; i < nombre; i++) {
            const angle = Math.random() * Math.PI * 2;
            const vitesse = 1 + Math.random() * 4;
            this.liste.push({
                x, y,
                vx: Math.cos(angle) * vitesse,
                vy: Math.sin(angle) * vitesse - 1.5,
                r: 1 + Math.random() * 2,
                phase: 0,
                vie: 50 + Math.random() * 50,
                couleur
            });
        }
    },

    eclatSur(element, nombre, couleur) {
        const rect = element.getBoundingClientRect();
        this.eclat(rect.left + rect.width / 2, rect.top + rect.height / 2, nombre, couleur);
    },

    dessiner() {
        const ctx = this.ctx;
        // La couleur du lieu change rarement : on la relit deux fois par seconde
        if (this.image++ % 30 === 0) {
            this.couleur = getComputedStyle(document.body).getPropertyValue('--particule').trim() || this.couleur;
        }

        const ctxAvant = this.ctxAvant;
        for (const calque of [ctx, ctxAvant]) {
            calque.clearRect(0, 0, innerWidth, innerHeight);
            calque.globalCompositeOperation = 'lighter';
        }

        this.liste = this.liste.filter(p => {
            if (p.vie !== Infinity) {
                // Étincelle : gravité, freinage, puis extinction
                p.vy += p.gravite || 0.06;
                p.vx *= 0.98;
                p.vie--;
                if (p.vie <= 0) return false;
            } else {
                p.phase += 0.03;
                p.vx += Math.sin(p.phase * 0.7) * 0.004;
                if (p.y < -10 || p.x < -10 || p.x > innerWidth + 10) Object.assign(p, this.creer(false));
            }
            p.x += p.vx;
            p.y += p.vy;

            const eclat = p.vie === Infinity
                ? 0.35 + 0.35 * Math.sin(p.phase * 2)
                : Math.min(1, p.vie / 40);
            const couleur = p.couleur || this.couleur;
            const calque = p.vie === Infinity ? ctx : ctxAvant;

            calque.fillStyle = 'rgba(' + couleur + ',' + (eclat * 0.18) + ')';
            calque.beginPath();
            calque.arc(p.x, p.y, p.r * 4, 0, Math.PI * 2);
            calque.fill();
            calque.fillStyle = 'rgba(' + couleur + ',' + eclat + ')';
            calque.beginPath();
            calque.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            calque.fill();
            return true;
        });
    }
};

// ---------- Inclinaison 3D de la scène ----------
// Le cadre penche légèrement vers la souris, et un reflet de lumière
// suit le curseur sur l'image (variables CSS --rx, --ry, --mx, --my).

function activerInclinaison(cadre) {
    if (MOUVEMENT_REDUIT || !SOURIS) return;
    let demande = null;

    cadre.addEventListener('pointermove', evenement => {
        if (demande) return; // une mise à jour par image suffit
        demande = requestAnimationFrame(() => {
            demande = null;
            const rect = cadre.getBoundingClientRect();
            const x = (evenement.clientX - rect.left) / rect.width;
            const y = (evenement.clientY - rect.top) / rect.height;
            cadre.style.setProperty('--ry', ((x - 0.5) * 6).toFixed(2) + 'deg');
            cadre.style.setProperty('--rx', ((0.5 - y) * 6).toFixed(2) + 'deg');
            cadre.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
            cadre.style.setProperty('--my', (y * 100).toFixed(1) + '%');
        });
    });

    cadre.addEventListener('pointerleave', () => {
        cadre.style.setProperty('--rx', '0deg');
        cadre.style.setProperty('--ry', '0deg');
    });
}
