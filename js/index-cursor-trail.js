    (function firecrackerCursorTrail() {
        try {
            if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
            const seasonalLayerEl = document.getElementById('seasonalLayer');
            if (!seasonalLayerEl) return;

            const canvas = document.createElement('canvas');
            canvas.setAttribute('aria-hidden', 'true');
            // z-index:500 — this is the fireworks theme's cursor
            // trail, the equivalent of the z-index:500 heart trail
            // every other theme gets (see .cursor-trail-heart), so it
            // needs to sit in FRONT of buttons/content like that one
            // does. It was wrongly set to -1 (grouped in with the
            // purely-ambient background layers like rain/snow, which
            // legitimately do stay behind content) — but this one
            // follows the cursor and is meant to be the interactive
            // foreground effect, not scenery.
            canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:500;display:none;';
            // Appended inside #siteContent (as the very first child,
            // right alongside #seasonalLayer, which uses this exact
            // same z-index:-1 approach and is known to render
            // correctly) rather than as a sibling of #siteContent on
            // body — keeps the negative z-index comparison scoped to
            // the same local stacking context as the buttons it needs
            // to sit behind, instead of being compared against
            // #siteContent as one single whole unit from outside it.
            const fcMountPoint = document.getElementById('siteContent') || document.body;
            fcMountPoint.insertBefore(canvas, fcMountPoint.firstChild);
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            // Warm sparkler / firecracker palette — gold embers with a
            // little rose and lavender mixed in so it still feels like
            // *this* site rather than a generic effect.
            const SPARK_COLORS = ['#FFD27A', '#D4A574', '#FF9E6D', '#D98A93', '#F2C57C', '#B79BD9'];

            let dpr = Math.min(window.devicePixelRatio || 1, 2);
            function resize() {
                dpr = Math.min(window.devicePixelRatio || 1, 2);
                canvas.width = Math.max(1, Math.round(window.innerWidth * dpr));
                canvas.height = Math.max(1, Math.round(window.innerHeight * dpr));
            }
            resize();
            window.addEventListener('resize', resize, { passive: true });

            let active = false;
            let particles = [];
            let lastSpawn = 0;
            let lastX = null, lastY = null;

            function spawnBurst(x, y, count, power) {
                for (let i = 0; i < count; i++) {
                    const angle = Math.random() * Math.PI * 2;
                    const speed = (0.6 + Math.random() * 1.8) * power;
                    particles.push({
                        x, y,
                        vx: Math.cos(angle) * speed,
                        vy: Math.sin(angle) * speed - 0.4, // a slight initial pop upward
                        life: 0,
                        maxLife: 420 + Math.random() * 380,
                        radius: 1.1 + Math.random() * 1.8,
                        color: SPARK_COLORS[(Math.random() * SPARK_COLORS.length) | 0],
                    });
                }
                // Cap the pool so a fast, sustained sweep can't grow unbounded.
                if (particles.length > 260) particles.splice(0, particles.length - 260);
            }

            function onMove(e) {
                if (!active) return;
                const now = performance.now();
                const x = e.clientX, y = e.clientY;
                if (lastX !== null) {
                    const dist = Math.hypot(x - lastX, y - lastY);
                    // Spawn density scales gently with movement speed, like a
                    // dragged sparkler throwing off more sparks the faster it moves.
                    if (now - lastSpawn > 16 || dist > 24) {
                        spawnBurst(x, y, Math.min(3, 1 + Math.floor(dist / 40)), 1);
                        lastSpawn = now;
                    }
                }
                lastX = x; lastY = y;
            }
            function onDown(e) {
                if (!active) return;
                // A small firecracker "pop" on click/tap — playful, not disruptive.
                spawnBurst(e.clientX, e.clientY, 18, 2.2);
            }
            window.addEventListener('pointermove', onMove, { passive: true });
            window.addEventListener('pointerdown', onDown, { passive: true });

            let raf = 0;
            function frame() {
                raf = requestAnimationFrame(frame);
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                const GRAVITY = 0.0022;
                const next = [];
                for (const p of particles) {
                    p.life += 16.7;
                    if (p.life >= p.maxLife) continue;
                    p.vy += GRAVITY * 16.7;
                    p.vx *= 0.985;
                    p.vy *= 0.985;
                    p.x += p.vx;
                    p.y += p.vy;
                    const t = p.life / p.maxLife;
                    const alpha = 1 - t;
                    ctx.save();
                    ctx.globalAlpha = Math.max(0, alpha);
                    ctx.shadowColor = p.color;
                    ctx.shadowBlur = 8;
                    ctx.fillStyle = p.color;
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, Math.max(0.2, p.radius * (1 - t * 0.6)), 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                    next.push(p);
                }
                particles = next;
            }

            function isFireworksTheme() {
                return seasonalLayerEl.classList.contains('fireworks');
            }
            function start() {
                if (active) return;
                active = true;
                canvas.style.display = 'block';
                lastX = null; lastY = null;
                if (!raf) raf = requestAnimationFrame(frame);
            }
            function stop() {
                if (!active) return;
                active = false;
                canvas.style.display = 'none';
                particles = [];
                if (raf) { cancelAnimationFrame(raf); raf = 0; }
                if (canvas.width && canvas.height) ctx.clearRect(0, 0, canvas.width, canvas.height);
            }
            function syncToTheme() {
                if (isFireworksTheme()) start();
                else stop();
            }
            const themeObserver = new MutationObserver(syncToTheme);
            themeObserver.observe(seasonalLayerEl, { attributes: true, attributeFilter: ['class'] });
            syncToTheme();

            document.addEventListener('visibilitychange', () => {
                if (!active) return;
                if (document.hidden) { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
                else if (!raf) { raf = requestAnimationFrame(frame); }
            });
        } catch (err) {
            console.error('Firecracker cursor trail failed to initialize (core site unaffected):', err);
        }
    })();
    