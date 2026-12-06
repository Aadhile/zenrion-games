// public/js/games-ui.js
// Shared Epic Games Store modal, clickable image lightbox, library claiming, and playable mini-game arcade.

(function () {
  let gameMap = {};
  let ownedIds = new Set();
  let activeAnimationId = null;
  let activeKeyCleanups = [];

  function ensureOverlays() {
    if (!document.getElementById('gameModalBackdrop')) {
      const modalWrap = document.createElement('div');
      modalWrap.id = 'gameModalBackdrop';
      modalWrap.className = 'modal-backdrop';
      modalWrap.innerHTML = `<div class="game-modal" id="gameModalContent"></div>`;
      modalWrap.addEventListener('click', (e) => {
        if (e.target === modalWrap) closeGameModal();
      });
      document.body.appendChild(modalWrap);
    }

    if (!document.getElementById('lightboxBackdrop')) {
      const lb = document.createElement('div');
      lb.id = 'lightboxBackdrop';
      lb.className = 'lightbox-backdrop';
      lb.innerHTML = `
        <img id="lightboxImg" src="" alt="Preview" />
        <div class="lightbox-caption" id="lightboxCaption">Click anywhere to close</div>
      `;
      lb.addEventListener('click', closeLightbox);
      document.body.appendChild(lb);
    }
  }

  function registerGames(gamesList, userLibrary = []) {
    (gamesList || []).forEach((g) => {
      if (g && g.id) gameMap[g.id] = g;
    });
    const extraOwned = JSON.parse(localStorage.getItem('zenrion_claimed_games') || '[]');
    ownedIds = new Set([
      ...(userLibrary || []).map((g) => g.id),
      ...extraOwned,
    ]);
  }

  function isOwned(gameId) {
    return ownedIds.has(gameId);
  }

  function claimGame(gameId) {
    ownedIds.add(gameId);
    const extra = JSON.parse(localStorage.getItem('zenrion_claimed_games') || '[]');
    if (!extra.includes(gameId)) {
      extra.push(gameId);
      localStorage.setItem('zenrion_claimed_games', JSON.stringify(extra));
    }
    window.dispatchEvent(new CustomEvent('zenrion:library-updated'));
  }

  function openLightbox(src, caption) {
    ensureOverlays();
    const lb = document.getElementById('lightboxBackdrop');
    document.getElementById('lightboxImg').src = src;
    document.getElementById('lightboxCaption').textContent = caption ? `${caption} — Click anywhere to close` : 'Click anywhere to close';
    lb.classList.add('open');
  }

  function closeLightbox() {
    const lb = document.getElementById('lightboxBackdrop');
    if (lb) lb.classList.remove('open');
  }

  function stopArcade() {
    if (activeAnimationId) {
      cancelAnimationFrame(activeAnimationId);
      activeAnimationId = null;
    }
    activeKeyCleanups.forEach((fn) => fn());
    activeKeyCleanups = [];
  }

  function closeGameModal() {
    stopArcade();
    const wrap = document.getElementById('gameModalBackdrop');
    if (wrap) wrap.classList.remove('open');
  }

  function openGameModal(gameId, autoLaunch = false) {
    ensureOverlays();
    const game = gameMap[gameId];
    if (!game) return;

    if (autoLaunch) {
      renderArcadeView(game);
      document.getElementById('gameModalBackdrop').classList.add('open');
      return;
    }

    const owned = isOwned(game.id);
    const modal = document.getElementById('gameModalContent');
    modal.innerHTML = `
      <button class="modal-close" type="button" id="modalCloseBtn" title="Close">&times;</button>
      <div class="modal-banner" id="modalBannerClick">
        <img src="${game.image}" alt="${game.title}" />
        <div class="modal-banner-scrim"></div>
        <span class="zoom-hint">&#128269; Click image to enlarge</span>
      </div>
      <div class="modal-body">
        <div class="modal-poster" id="modalPosterClick" title="Click to view full artwork">
          <img src="${game.image}" alt="${game.title} Cover" />
        </div>
        <div class="modal-info">
          <span class="hero-tag" style="margin-bottom:8px;">${game.badge || 'EPIC STORE'}</span>
          <h2>${game.title}</h2>
          <div class="modal-meta-line">
            <span class="rating-pill">&#9733; ${game.rating || '4.8'}</span>
            <span>${game.players || '2.5k'} active players</span>
            <span>${owned ? '&#10004; In Your Library' : (game.price || 'Free')}</span>
          </div>
          <p class="modal-desc">${game.description || 'Action-packed title available on the Zenrion Epic Launcher.'}</p>
          <div class="tag-row" style="margin-bottom:10px;">
            ${(game.tags || []).map((t) => `<span class="tag">${t}</span>`).join('')}
            ${(game.features || []).map((f) => `<span class="tag" style="border:1px solid var(--border);">${f}</span>`).join('')}
          </div>
          <div class="modal-actions">
            <button class="btn btn-primary" type="button" id="modalPlayBtn">&#9654; Play Now</button>
            ${
              owned
                ? `<button class="btn btn-secondary" type="button" disabled style="opacity:0.75;cursor:default;">&#10004; Owned in Library</button>`
                : `<button class="btn btn-secondary" type="button" id="modalGetBtn">+ ${game.price === 'Free' ? 'Get Free Game' : `Add to Library (${game.price || '$19.99'})`}</button>`
            }
          </div>
          <div class="spec-grid">
            <div class="spec-item"><span>Developer</span><strong>${game.developer || 'Zenrion Studios'}</strong></div>
            <div class="spec-item"><span>Publisher</span><strong>${game.publisher || 'Zenrion Publishing'}</strong></div>
            <div class="spec-item"><span>Release Date</span><strong>${game.releaseDate || '2026'}</strong></div>
            <div class="spec-item"><span>Arcade Engine</span><strong>Built-in HTML5 (${game.minigame || 'shooter'})</strong></div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('modalCloseBtn').onclick = closeGameModal;
    document.getElementById('modalBannerClick').onclick = () => openLightbox(game.image, `${game.title} — Key Art`);
    document.getElementById('modalPosterClick').onclick = () => openLightbox(game.image, `${game.title} — Cover Art`);
    document.getElementById('modalPlayBtn').onclick = () => renderArcadeView(game);

    const getBtn = document.getElementById('modalGetBtn');
    if (getBtn) {
      getBtn.onclick = () => {
        claimGame(game.id);
        openGameModal(game.id, false);
      };
    }

    document.getElementById('gameModalBackdrop').classList.add('open');
  }

  function renderArcadeView(game) {
    stopArcade();
    const modal = document.getElementById('gameModalContent');
    const mode = game.minigame || 'shooter';
    const instructions = {
      shooter: 'Move mouse or Arrow/WASD keys · Auto-fires plasma bolts · Blast drones & collect blue cores',
      racer: 'Use Left / Right arrows (or A / D or mouse) to dodge oncoming traffic and grab turbo boosts',
      stealth: 'Use Arrow / WASD keys to collect all glowing data nodes while avoiding sweeping red scanners',
      arena: 'Move with WASD / Arrows and Click or press Space to unleash melee shockwaves against bots',
    }[mode];

    modal.innerHTML = `
      <button class="modal-close" type="button" id="arcadeCloseBtn" title="Close">&times;</button>
      <div class="arcade-shell">
        <div class="arcade-header">
          <div>
            <span class="hero-tag" style="margin-bottom:4px;">LIVE LAUNCH · ${mode.toUpperCase()}</span>
            <h2 style="font-size:20px;">${game.title}</h2>
          </div>
          <div class="arcade-hud">
            <span>SCORE: <strong id="hudScore" style="color:#38bdf8;">0</strong></span>
            <span>INTEGRITY: <strong id="hudHp" style="color:#22c55e;">100%</strong></span>
          </div>
        </div>
        <canvas class="arcade-canvas" id="arcadeCanvas" width="820" height="410"></canvas>
        <div class="arcade-controls">
          <span>${instructions}</span>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-secondary" type="button" id="arcadeBackBtn" style="width:auto;padding:7px 14px;font-size:12px;">&#8592; Details</button>
            <button class="btn btn-primary" type="button" id="arcadeRestartBtn" style="width:auto;padding:7px 14px;font-size:12px;">Restart</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('arcadeCloseBtn').onclick = closeGameModal;
    document.getElementById('arcadeBackBtn').onclick = () => openGameModal(game.id, false);
    document.getElementById('arcadeRestartBtn').onclick = () => renderArcadeView(game);

    startCanvasGame(document.getElementById('arcadeCanvas'), mode, game.title);
  }

  function startCanvasGame(canvas, mode, title) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const scoreEl = document.getElementById('hudScore');
    const hpEl = document.getElementById('hudHp');

    let score = 0;
    let hp = 100;
    let gameOver = false;
    let tick = 0;
    const keys = {};
    const player = { x: W / 2, y: mode === 'racer' ? H - 70 : H / 2, r: 15, vx: 0, vy: 0 };
    const pointer = { x: player.x, y: player.y, active: false };
    let bullets = [];
    let enemies = [];
    let pickups = [];
    let particles = [];
    let shockwaves = [];

    function onKeyDown(e) {
      keys[e.key.toLowerCase()] = true;
      if (e.code === 'Space' && mode === 'arena' && !gameOver) {
        e.preventDefault();
        triggerShockwave();
      }
    }
    function onKeyUp(e) {
      keys[e.key.toLowerCase()] = false;
    }
    function onMouseMove(e) {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * W;
      pointer.y = ((e.clientY - rect.top) / rect.height) * H;
      pointer.active = true;
    }
    function onClick() {
      if (mode === 'arena' && !gameOver) triggerShockwave();
    }

    function triggerShockwave() {
      shockwaves.push({ x: player.x, y: player.y, r: 16, max: 115 });
    }

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('click', onClick);
    activeKeyCleanups.push(() => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('click', onClick);
    });

    function spawnParticles(x, y, color, count = 10) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 1.5 + Math.random() * 3.5;
        particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 24, color });
      }
    }

    function updateHud() {
      if (scoreEl) scoreEl.textContent = score;
      if (hpEl) {
        hpEl.textContent = `${Math.max(0, hp)}%`;
        hpEl.style.color = hp > 50 ? '#22c55e' : hp > 25 ? '#f59e0b' : '#f43f5e';
      }
    }

    function loop() {
      tick++;
      ctx.fillStyle = '#090b12';
      ctx.fillRect(0, 0, W, H);

      // Subtle background grid
      ctx.strokeStyle = 'rgba(0, 116, 228, 0.08)';
      ctx.lineWidth = 1;
      const offset = (tick * 2) % 40;
      for (let gx = 0; gx < W; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }
      for (let gy = offset; gy < H; gy += 40) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }

      if (!gameOver) {
        const speed = 5.2;
        if (keys['arrowleft'] || keys['a']) player.x -= speed;
        if (keys['arrowright'] || keys['d']) player.x += speed;
        if (mode !== 'racer') {
          if (keys['arrowup'] || keys['w']) player.y -= speed;
          if (keys['arrowdown'] || keys['s']) player.y += speed;
        }
        if (pointer.active && (mode === 'shooter' || mode === 'racer')) {
          player.x += (pointer.x - player.x) * 0.16;
          if (mode === 'shooter') player.y += (pointer.y - player.y) * 0.16;
        }
        player.x = Math.max(24, Math.min(W - 24, player.x));
        player.y = Math.max(24, Math.min(H - 24, player.y));

        if (mode === 'shooter') {
          if (tick % 10 === 0) {
            bullets.push({ x: player.x, y: player.y - 16, vy: -9.5 });
          }
          if (tick % 32 === 0) {
            enemies.push({ x: 30 + Math.random() * (W - 60), y: -20, vy: 2.3 + Math.random() * 2.2, r: 15 });
          }
          if (tick % 130 === 0) {
            pickups.push({ x: 40 + Math.random() * (W - 80), y: -15, vy: 2.4, r: 10 });
          }
        } else if (mode === 'racer') {
          // Road lanes
          ctx.fillStyle = 'rgba(255,255,255,0.06)';
          ctx.fillRect(180, 0, 8, H);
          ctx.fillRect(W - 188, 0, 8, H);
          if (tick % 24 === 0) {
            enemies.push({ x: 205 + Math.random() * (W - 410), y: -30, vy: 4.5 + Math.min(4, score / 400), r: 18 });
          }
          if (tick % 75 === 0) {
            pickups.push({ x: 205 + Math.random() * (W - 410), y: -20, vy: 4.2, r: 11 });
          }
          score += 1;
        } else if (mode === 'stealth') {
          if (pickups.length < 3) {
            pickups.push({ x: 60 + Math.random() * (W - 120), y: 50 + Math.random() * (H - 100), vy: 0, r: 11 });
          }
          if (enemies.length < 4 && tick % 40 === 0) {
            enemies.push({
              x: Math.random() < 0.5 ? 20 : W - 20,
              y: 40 + Math.random() * (H - 80),
              vx: (Math.random() < 0.5 ? 1 : -1) * (2.2 + Math.random() * 1.6),
              vy: (Math.random() - 0.5) * 2.4,
              r: 18,
            });
          }
        } else if (mode === 'arena') {
          if (tick % 42 === 0) {
            const edge = Math.floor(Math.random() * 4);
            const ex = edge === 0 ? 0 : edge === 1 ? W : Math.random() * W;
            const ey = edge === 2 ? 0 : edge === 3 ? H : Math.random() * H;
            enemies.push({ x: ex, y: ey, r: 15, speed: 1.9 + Math.min(2, score / 500) });
          }
        }

        // Update bullets
        bullets = bullets.filter((b) => {
          b.y += b.vy;
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(b.x - 2.5, b.y - 8, 5, 14);
          return b.y > -20;
        });

        // Update shockwaves (arena)
        shockwaves = shockwaves.filter((sw) => {
          sw.r += 7;
          ctx.strokeStyle = `rgba(0, 116, 228, ${1 - sw.r / sw.max})`;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
          ctx.stroke();
          enemies = enemies.filter((en) => {
            if (Math.hypot(en.x - sw.x, en.y - sw.y) < sw.r + en.r) {
              score += 50;
              spawnParticles(en.x, en.y, '#0074e4', 12);
              return false;
            }
            return true;
          });
          return sw.r < sw.max;
        });

        // Update pickups
        pickups = pickups.filter((p) => {
          p.y += p.vy || 0;
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          if (Math.hypot(p.x - player.x, p.y - player.y) < p.r + player.r) {
            score += 100;
            hp = Math.min(100, hp + 10);
            spawnParticles(p.x, p.y, '#38bdf8', 12);
            return false;
          }
          return p.y < H + 30;
        });

        // Update enemies
        enemies = enemies.filter((en) => {
          if (mode === 'arena') {
            const ang = Math.atan2(player.y - en.y, player.x - en.x);
            en.x += Math.cos(ang) * en.speed;
            en.y += Math.sin(ang) * en.speed;
          } else if (mode === 'stealth') {
            en.x += en.vx;
            en.y += en.vy;
            if (en.x < 20 || en.x > W - 20) en.vx *= -1;
            if (en.y < 20 || en.y > H - 20) en.vy *= -1;
          } else {
            en.y += en.vy;
          }

          // Bullet hit
          let hit = false;
          bullets = bullets.filter((b) => {
            if (!hit && Math.hypot(b.x - en.x, b.y - en.y) < en.r + 6) {
              hit = true;
              return false;
            }
            return true;
          });
          if (hit) {
            score += 40;
            spawnParticles(en.x, en.y, '#f43f5e', 10);
            return false;
          }

          // Player hit
          if (Math.hypot(en.x - player.x, en.y - player.y) < en.r + player.r - 2) {
            hp -= 25;
            spawnParticles(player.x, player.y, '#f43f5e', 14);
            if (hp <= 0) gameOver = true;
            return false;
          }

          // Draw enemy
          ctx.fillStyle = mode === 'stealth' ? 'rgba(244, 63, 94, 0.35)' : '#f43f5e';
          ctx.beginPath();
          ctx.arc(en.x, en.y, en.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fda4af';
          ctx.lineWidth = 2;
          ctx.stroke();

          return en.y < H + 40;
        });

        updateHud();
      }

      // Particles
      particles = particles.filter((pt) => {
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.life--;
        ctx.fillStyle = pt.color;
        ctx.globalAlpha = Math.max(0, pt.life / 24);
        ctx.fillRect(pt.x, pt.y, 4, 4);
        ctx.globalAlpha = 1;
        return pt.life > 0;
      });

      // Draw Player
      ctx.fillStyle = '#0074e4';
      ctx.beginPath();
      ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      if (gameOver) {
        ctx.fillStyle = 'rgba(9, 11, 18, 0.78)';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 30px Space Grotesk, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${title} — Mission Complete`, W / 2, H / 2 - 14);
        ctx.fillStyle = '#38bdf8';
        ctx.font = '600 18px Inter, sans-serif';
        ctx.fillText(`Final Score: ${score} · Click Restart to play again`, W / 2, H / 2 + 24);
      }

      activeAnimationId = requestAnimationFrame(loop);
    }

    activeAnimationId = requestAnimationFrame(loop);
  }

  window.ZenrionGamesUI = {
    registerGames,
    isOwned,
    claimGame,
    openGameModal,
    closeGameModal,
    openLightbox,
    closeLightbox,
  };
})();
