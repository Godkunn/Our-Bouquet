(function (global) {
  'use strict';

  // Soft WebAudio generative music-box & ambient pad (zero external files)
  function createAmbientMusic() {
    let ctx = null;
    let master = null;
    let timer = null;
    let playing = false;
    let step = 0;

    // Gentle romantic progression in F major / D minor (frequencies in Hz)
    const chords = [
      [349.23, 440.0, 523.25, 659.25], // Fmaj7
      [293.66, 349.23, 440.0, 523.25], // Dm7
      [233.08, 293.66, 349.23, 440.0], // Bbmaj7
      [261.63, 329.63, 392.0, 493.88], // Cmaj7/G
    ];

    function ensureCtx() {
      if (ctx) return;
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = 0.0;
      master.connect(ctx.destination);
    }

    function playBell(freq, vol, dur) {
      if (!ctx || !master) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc2.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc2.frequency.setValueAtTime(freq * 2, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      const g2 = ctx.createGain();
      g2.gain.value = 0.16;

      osc.connect(gain);
      osc2.connect(g2);
      g2.connect(gain);
      gain.connect(master);

      osc.start(now);
      osc2.start(now);
      osc.stop(now + dur + 0.05);
      osc2.stop(now + dur + 0.05);
    }

    function tick() {
      if (!playing || !ctx) return;
      const chord = chords[Math.floor(step / 4) % chords.length];
      const note = chord[step % chord.length];
      playBell(note, 0.075, 2.8);
      if (step % 4 === 0) {
        playBell(chord[0] * 0.5, 0.045, 3.8);
      }
      step++;
    }

    return {
      isPlaying: () => playing,
      start() {
        ensureCtx();
        if (!ctx) return false;
        if (ctx.state === 'suspended') ctx.resume();
        if (playing) return true;
        playing = true;
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setTargetAtTime(0.85, ctx.currentTime, 0.6);
        tick();
        timer = global.setInterval(tick, 950);
        return true;
      },
      stop() {
        playing = false;
        if (timer) {
          global.clearInterval(timer);
          timer = null;
        }
        if (ctx && master) {
          master.gain.setTargetAtTime(0.0, ctx.currentTime, 0.25);
        }
      },
      chime() {
        if (!playing || !ctx) return;
        const notes = [659.25, 783.99, 880.0, 1046.5];
        notes.forEach((f, idx) => {
          global.setTimeout(() => playBell(f, 0.045, 1.9), idx * 75);
        });
      },
    };
  }

  function init() {
    const canvas = document.getElementById('gl');
    const renderer = global.FlowerWebGL.createRenderer(canvas);
    if (!renderer) {
      document.body.innerHTML =
        '<div style="padding:40px;color:#fff;text-align:center;font-family:sans-serif">Ваш браузер не поддерживает WebGL. Откройте ссылку в Safari, Chrome, Firefox или Edge, чтобы увидеть 3D букет для Кати.</div>';
      return;
    }

    const scenes = global.FlowerGarden.SCENES;
    let currentIndex = 0;

    const introOverlay = document.getElementById('intro-overlay');
    const openGiftBtn = document.getElementById('open-gift-btn');
    const hud = document.getElementById('hud');
    const pillsWrap = document.getElementById('chapter-pills');
    const prevBtn = document.getElementById('prev-btn');
    const nextBtn = document.getElementById('next-btn');
    const storyBox = document.querySelector('.chapter-story');
    const kickerEl = document.getElementById('chapter-kicker');
    const titleEl = document.getElementById('chapter-title');
    const textEl = document.getElementById('chapter-text');
    const ruEl = document.getElementById('chapter-ru');

    const sparkleBtn = document.getElementById('sparkle-btn');
    const audioBtn = document.getElementById('audio-btn');
    const audioLabel = document.getElementById('audio-label');
    const noteBtn = document.getElementById('note-btn');
    const hideUiBtn = document.getElementById('hide-ui-btn');
    const showUiBtn = document.getElementById('show-ui-btn');

    const loveModal = document.getElementById('love-modal');
    const closeLoveBtn = document.getElementById('close-love-btn');
    const backToBouquetBtn = document.getElementById('back-to-bouquet-btn');

    const music = createAmbientMusic();

    function updateAudioUI() {
      const on = music.isPlaying();
      audioBtn.setAttribute('aria-pressed', String(on));
      audioLabel.textContent = on ? 'Звук вкл' : 'Звук выкл';
    }

    // Build chapter pills
    const pillButtons = scenes.map((sc, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chapter-pill' + (idx === 0 ? ' active' : '');
      btn.textContent = sc.shortLabel;
      btn.addEventListener('click', () => goToScene(idx));
      pillsWrap.appendChild(btn);
      return btn;
    });

    function renderChapterText(sc) {
      storyBox.classList.add('switching');
      global.setTimeout(() => {
        kickerEl.textContent = sc.kicker;
        titleEl.textContent = sc.title;
        textEl.textContent = sc.text;
        ruEl.textContent = sc.ru;
        storyBox.classList.remove('switching');
      }, 220);
    }

    function goToScene(idx) {
      const normalized = (idx + scenes.length) % scenes.length;
      if (normalized === currentIndex) return;
      currentIndex = normalized;
      const sc = scenes[currentIndex];
      pillButtons.forEach((b, i) => b.classList.toggle('active', i === currentIndex));
      pillButtons[currentIndex].scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      renderer.switchToScene(sc);
      renderChapterText(sc);
    }

    openGiftBtn.addEventListener('click', () => {
      introOverlay.classList.remove('active');
      hud.classList.remove('hidden');
      renderer.triggerPulse();
      music.start();
      updateAudioUI();
      // Gently pre-build remaining scenes shortly after opening for instant switching
      global.setTimeout(() => renderer.preloadAll(), 600);
    });

    prevBtn.addEventListener('click', () => goToScene(currentIndex - 1));
    nextBtn.addEventListener('click', () => goToScene(currentIndex + 1));

    sparkleBtn.addEventListener('click', () => {
      renderer.triggerPulse();
      music.chime();
    });

    audioBtn.addEventListener('click', () => {
      if (music.isPlaying()) {
        music.stop();
      } else {
        music.start();
      }
      updateAudioUI();
    });

    function openLoveNote() {
      loveModal.classList.add('active');
    }

    function closeLoveNote() {
      loveModal.classList.remove('active');
    }

    noteBtn.addEventListener('click', openLoveNote);
    closeLoveBtn.addEventListener('click', closeLoveNote);
    backToBouquetBtn.addEventListener('click', closeLoveNote);
    loveModal.addEventListener('click', (e) => {
      if (e.target === loveModal) closeLoveNote();
    });

    hideUiBtn.addEventListener('click', () => {
      hud.classList.add('hidden');
      showUiBtn.classList.remove('hidden');
    });

    showUiBtn.addEventListener('click', () => {
      showUiBtn.classList.add('hidden');
      hud.classList.remove('hidden');
    });

    // Pointer / Touch Orbit + Pinch Zoom + Tap-to-Sparkle
    const activePointers = new Map();
    let dragging = false;
    let movedDist = 0;
    let lastX = 0;
    let lastY = 0;
    let lastPinchDist = null;

    canvas.addEventListener('pointerdown', (e) => {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch (_) {}
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointers.size === 1) {
        dragging = true;
        movedDist = 0;
        lastX = e.clientX;
        lastY = e.clientY;
      } else if (activePointers.size === 2) {
        dragging = false;
        const pts = Array.from(activePointers.values());
        lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      renderer.state.parallaxX = (e.clientX / global.innerWidth) * 2 - 1;
      renderer.state.parallaxY = (e.clientY / global.innerHeight) * 2 - 1;

      if (!activePointers.has(e.pointerId)) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (lastPinchDist != null && dist > 0) {
          const ratio = dist / lastPinchDist;
          renderer.state.targetZoom = Math.min(2.2, Math.max(0.58, renderer.state.targetZoom * ratio));
        }
        lastPinchDist = dist;
        return;
      }

      if (dragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        movedDist += Math.hypot(dx, dy);
        lastX = e.clientX;
        lastY = e.clientY;
        renderer.state.targetYaw += dx * 0.007;
        renderer.state.targetPitch = Math.max(
          -1.15,
          Math.min(1.15, renderer.state.targetPitch + dy * 0.0055)
        );
      }
    });

    function releasePointer(e) {
      if (activePointers.size === 1 && dragging && movedDist < 7) {
        renderer.triggerPulse();
        music.chime();
      }
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) lastPinchDist = null;
      if (activePointers.size === 0) dragging = false;
    }

    canvas.addEventListener('pointerup', releasePointer);
    canvas.addEventListener('pointercancel', releasePointer);

    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 0.92 : 1.08;
        renderer.state.targetZoom = Math.min(2.3, Math.max(0.55, renderer.state.targetZoom * factor));
      },
      { passive: false }
    );

    global.addEventListener('resize', renderer.resize);

    global.addEventListener('keydown', (e) => {
      if (e.key === ' ') {
        renderer.state.paused = !renderer.state.paused;
        e.preventDefault();
      } else if (e.key === 'ArrowRight') {
        goToScene(currentIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        goToScene(currentIndex - 1);
      } else if (e.key >= '1' && e.key <= '5') {
        goToScene(Number(e.key) - 1);
      } else if (e.key.toLowerCase() === 's') {
        renderer.triggerPulse();
        music.chime();
      } else if (e.key.toLowerCase() === 'r') {
        renderer.resetView();
      } else if (e.key.toLowerCase() === 'l') {
        loveModal.classList.toggle('active');
      } else if (e.key.toLowerCase() === 'h') {
        const hidden = hud.classList.contains('hidden');
        if (hidden && !introOverlay.classList.contains('active')) {
          showUiBtn.classList.add('hidden');
          hud.classList.remove('hidden');
        } else if (!hidden) {
          hud.classList.add('hidden');
          showUiBtn.classList.remove('hidden');
        }
      } else if (e.key === 'Escape') {
        closeLoveNote();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
