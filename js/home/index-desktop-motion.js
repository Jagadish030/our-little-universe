    (function initDesktopMotionSuite() {
      try {
        // 1. Strict device & motion capability gating
        const isDesktop = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
        const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!isDesktop || prefersReducedMotion) return;

        // ─── 3. Magnetic Buttons ───
        function setupMagneticButtons() {
            const magneticSelectors = '.add-btn, .fav-filter-btn, .theme-btn, .music-btn, .nav-dock-btn, .touch-heart';

            document.addEventListener('mousemove', (e) => {
                const btns = document.querySelectorAll(magneticSelectors);
                btns.forEach((btn) => {
                    const rect = btn.getBoundingClientRect();
                    const btnCenterX = rect.left + rect.width / 2;
                    const btnCenterY = rect.top + rect.height / 2;

                    const dist = Math.hypot(e.clientX - btnCenterX, e.clientY - btnCenterY);
                    const magnetRadius = Math.max(rect.width, 60);

                    if (dist < magnetRadius) {
                        const pull = (1 - dist / magnetRadius) * 8;
                        const angle = Math.atan2(e.clientY - btnCenterY, e.clientX - btnCenterX);
                        const pullX = Math.cos(angle) * pull;
                        const pullY = Math.sin(angle) * pull;
                        btn.style.transform = `translate(${pullX.toFixed(1)}px, ${pullY.toFixed(1)}px)`;
                    } else if (btn.style.transform && btn.style.transform.startsWith('translate(')) {
                        btn.style.transform = '';
                    }
                });
            }, { passive: true });
        }

        // ─── 4. Memory Constellation Stardust Lines ───
        function setupConstellationStardust() {
            const sky = document.getElementById('constellationSky');
            if (!sky) return;

            let canvas = document.getElementById('constellationCanvas');
            if (!canvas) {
                canvas = document.createElement('canvas');
                canvas.id = 'constellationCanvas';
                sky.prepend(canvas);
            }

            const ctx = canvas.getContext('2d');
            function syncCanvasSize() {
                canvas.width = sky.clientWidth;
                canvas.height = sky.clientHeight;
            }
            syncCanvasSize();
            window.addEventListener('resize', syncCanvasSize, { passive: true });

            let activeStar = null;
            sky.addEventListener('mouseover', (e) => {
                const star = e.target.closest('.constellation-star');
                if (star) {
                    activeStar = star;
                    drawStardustConnections();
                }
            });

            sky.addEventListener('mouseout', (e) => {
                if (e.target.closest('.constellation-star')) {
                    activeStar = null;
                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                }
            });

            function drawStardustConnections() {
                if (!activeStar) return;
                ctx.clearRect(0, 0, canvas.width, canvas.height);

                const allStars = Array.from(sky.querySelectorAll('.constellation-star'));
                const rectSky = sky.getBoundingClientRect();
                const actRect = activeStar.getBoundingClientRect();
                const ax = actRect.left + actRect.width / 2 - rectSky.left;
                const ay = actRect.top + actRect.height / 2 - rectSky.top;

                allStars.forEach((star) => {
                    if (star === activeStar) return;
                    const sr = star.getBoundingClientRect();
                    const sx = sr.left + sr.width / 2 - rectSky.left;
                    const sy = sr.top + sr.height / 2 - rectSky.top;
                    const dist = Math.hypot(ax - sx, ay - sy);

                    if (dist < 220) {
                        const alpha = (1 - dist / 220) * 0.85;
                        ctx.save();
                        ctx.beginPath();
                        ctx.moveTo(ax, ay);
                        ctx.lineTo(sx, sy);
                        ctx.strokeStyle = `rgba(255, 242, 177, ${alpha.toFixed(2)})`;
                        ctx.lineWidth = 1.6;
                        ctx.setLineDash([4, 4]);
                        ctx.stroke();

                        // Tiny stardust point along line
                        const midX = (ax + sx) / 2;
                        const midY = (ay + sy) / 2;
                        ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
                        ctx.beginPath();
                        ctx.arc(midX, midY, 2, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.restore();
                    }
                });
            }
        }

        // ─── 5. Origami Paper Stamp Delivery (wax seal removed completely) ───
        function setupOrigamiDelivery() {
            function triggerDeliveryAnimation(originBtn, targetWallSelector) {
                const originRect = originBtn.getBoundingClientRect();
                const targetWall = document.querySelector(targetWallSelector);
                if (!targetWall) return;
                const targetRect = targetWall.getBoundingClientRect();

                const targetX = (targetRect.left + targetRect.width / 2) - (originRect.left + originRect.width / 2);
                const targetY = (targetRect.top + targetRect.height / 2) - (originRect.top + originRect.height / 2);

                // Create flying origami envelope stamp
                const stamp = document.createElement('div');
                stamp.className = 'origami-stamp-fly';
                stamp.textContent = '💌';
                stamp.style.left = `${originRect.left + originRect.width / 2 - 30}px`;
                stamp.style.top = `${originRect.top + originRect.height / 2 - 24}px`;
                stamp.style.setProperty('--target-x', `${targetX}px`);
                stamp.style.setProperty('--target-y', `${targetY}px`);
                document.body.appendChild(stamp);
                setTimeout(() => stamp.remove(), 900);
            }

            const noteForm = document.getElementById('noteForm');
            if (noteForm) {
                noteForm.addEventListener('submit', () => {
                    const submitBtn = noteForm.querySelector('button[type="submit"]');
                    if (submitBtn) triggerDeliveryAnimation(submitBtn, '#notesWall');
                });
            }

            const doodleForm = document.getElementById('doodleForm');
            if (doodleForm) {
                doodleForm.addEventListener('submit', () => {
                    const submitBtn = document.getElementById('doodleSubmitBtn');
                    if (submitBtn) triggerDeliveryAnimation(submitBtn, '#doodlesWall');
                });
            }
        }

        // Initialize all desktop interactions once DOM is ready
        function init() {
            setupMagneticButtons();
            setupConstellationStardust();
            setupOrigamiDelivery();
        }

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', init);
        } else {
            init();
        }
      } catch (err) {
          console.error('Desktop motion suite failed to initialize (core site unaffected):', err);
      }
    })();
    