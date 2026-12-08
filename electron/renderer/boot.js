// ================= STUDIO BOOT SPLASH (smooth 60fps) =================
(function () {
  function getVersion() {
    try {
      const pkg = require('../../package.json');
      if (pkg && pkg.version) return String(pkg.version).replace(/^v/i, '');
    } catch (_) {}
    return '1.0.0';
  }

  function runStudioBoot() {
    if (document.getElementById('studio-boot-splash') || !document.body) return;

    const version = getVersion();

    const style = document.createElement('style');
    style.textContent = `
      @keyframes studioBootIn {
        0% { opacity: 0; transform: translateY(8px); }
        100% { opacity: 1; transform: translateY(0); }
      }
      @keyframes studioFocusIn {
        0% { opacity: 0; filter: blur(6px); transform: scale(0.94) translateY(6px); }
        100% { opacity: 1; filter: blur(0); transform: scale(1) translateY(0); }
      }
      @keyframes studioSheen {
        0% { transform: translateX(-140%) rotate(8deg); }
        100% { transform: translateX(160%) rotate(8deg); }
      }
      @keyframes studioHaloPulse {
        0% { opacity: 0.55; transform: scale(0.82); }
        70% { opacity: 0; transform: scale(1.35); }
        100% { opacity: 0; transform: scale(1.35); }
      }
      @keyframes studioBorderSpin {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }
      #studio-boot-splash {
        position: fixed !important; top: 36px !important; left: 0 !important; right: 0 !important; bottom: 0 !important;
        background-color: #111114 !important;
        background-image: radial-gradient(circle at 50% 44%, rgba(34, 197, 94, 0.14) 0%, rgba(20, 20, 24, 0.55) 42%, #111114 75%) !important;
        z-index: 99999 !important; overflow: hidden;
        display: flex !important; flex-direction: column; align-items: center; justify-content: center;
        gap: 18px; user-select: none; cursor: pointer;
        transition: opacity 0.42s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .studio-logo-wrap {
        position: relative; width: 80px; height: 80px;
        display: flex; align-items: center; justify-content: center;
        animation: studioFocusIn 0.62s cubic-bezier(0.16, 1, 0.3, 1) both;
      }
      .studio-halo {
        position: absolute; inset: -16px; border-radius: 30px;
        background: radial-gradient(circle, rgba(34, 197, 94, 0.55) 0%, rgba(34, 197, 94, 0) 70%);
        animation: studioHaloPulse 1.9s cubic-bezier(0.16, 1, 0.3, 1) infinite;
        pointer-events: none;
      }
      .studio-ring {
        position: absolute; inset: -2px; border-radius: 22px; padding: 2px;
        background: conic-gradient(from 0deg, rgba(34,197,94,0) 0deg, rgba(74,222,128,0.95) 90deg, rgba(34,197,94,0) 200deg);
        -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
        -webkit-mask-composite: xor;
        mask-composite: exclude;
        animation: studioBorderSpin 2.4s linear infinite;
        pointer-events: none;
      }
      .studio-logo-card {
        position: relative; width: 80px; height: 80px; border-radius: 20px; overflow: hidden;
        background: #1c1c21; border: 1px solid rgba(255, 255, 255, 0.10);
        box-shadow: 0 20px 50px rgba(0, 0, 0, 0.6), 0 0 30px rgba(34, 197, 94, 0.12);
        display: flex; align-items: center; justify-content: center;
      }
      .studio-logo-card img { width: 100%; height: 100%; object-fit: contain; padding: 12px; display: block; }
      .studio-logo-card::after {
        content: ''; position: absolute; top: -30%; bottom: -30%; left: 0; width: 45%;
        background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.28), transparent);
        filter: blur(2px);
        animation: studioSheen 1.1s cubic-bezier(0.16, 1, 0.3, 1) 0.35s both;
      }
      .studio-boot-header {
        display: flex; align-items: center; gap: 9px;
        animation: studioFocusIn 0.6s cubic-bezier(0.16, 1, 0.3, 1) 0.14s both;
      }
      .studio-boot-title {
        font-size: 23px; font-weight: 700; letter-spacing: -0.02em;
        background: linear-gradient(180deg, #ffffff 0%, #c7c7cf 55%, #8e8e98 100%);
        -webkit-background-clip: text; background-clip: text; color: transparent;
      }
      .studio-boot-badge {
        font-size: 10.5px; font-weight: 700; letter-spacing: 0.02em;
        color: #4ade80; background: rgba(34, 197, 94, 0.12);
        border: 1px solid rgba(34, 197, 94, 0.28);
        padding: 2px 8px; border-radius: 999px;
      }
      .studio-boot-progress {
        width: 280px; display: flex; flex-direction: column; gap: 7px;
        animation: studioBootIn 0.5s cubic-bezier(0.16, 1, 0.3, 1) 0.22s both;
      }
      .studio-boot-meta {
        display: flex; justify-content: space-between; align-items: center;
        font-size: 11.5px; color: #71717a;
      }
      #studio-boot-pct { font-variant-numeric: tabular-nums; font-weight: 600; color: #a1a1aa; }
      .studio-boot-track {
        width: 100%; height: 4px; background: rgba(255, 255, 255, 0.07);
        border-radius: 999px; overflow: hidden;
      }
      .studio-boot-fill {
        height: 100%; width: 0%;
        background: linear-gradient(90deg, #16a34a, #4ade80);
        border-radius: 999px; box-shadow: 0 0 12px rgba(34, 197, 94, 0.45);
        will-change: width;
      }
      .studio-boot-hint {
        position: absolute; bottom: 20px; font-size: 11px; color: #52525b; letter-spacing: 0.02em;
        animation: studioBootIn 0.5s ease 0.4s both;
      }
      #studio-boot-splash.boot-exit {
        opacity: 0; pointer-events: none;
      }
      #studio-boot-splash.boot-exit .studio-logo-wrap,
      #studio-boot-splash.boot-exit .studio-boot-header,
      #studio-boot-splash.boot-exit .studio-boot-progress {
        transform: translateY(-16px); filter: blur(6px); opacity: 0;
        transition: transform 0.4s cubic-bezier(0.16, 1, 0.3, 1),
                    filter 0.4s cubic-bezier(0.16, 1, 0.3, 1),
                    opacity 0.4s cubic-bezier(0.16, 1, 0.3, 1);
      }
    `;
    document.head.appendChild(style);

    const splash = document.createElement('div');
    splash.id = 'studio-boot-splash';
    splash.innerHTML = `
      <div class="studio-logo-wrap">
        <span class="studio-halo"></span>
        <span class="studio-ring"></span>
        <div class="studio-logo-card">
          <img src="icon.png" alt="" onerror="this.style.display='none'" />
        </div>
      </div>
      <div class="studio-boot-header">
        <div class="studio-boot-title">Discord Bot Studio</div>
        <span class="studio-boot-badge">v${version}</span>
      </div>
      <div class="studio-boot-progress">
        <div class="studio-boot-meta">
          <span id="studio-boot-status">Initializing studio...</span>
          <span id="studio-boot-pct">0%</span>
        </div>
        <div class="studio-boot-track">
          <div id="studio-boot-fill" class="studio-boot-fill"></div>
        </div>
      </div>
      <div class="studio-boot-hint">Click anywhere to skip</div>
    `;
    document.body.appendChild(splash);

    const fillEl = document.getElementById('studio-boot-fill');
    const pctEl = document.getElementById('studio-boot-pct');
    const statusEl = document.getElementById('studio-boot-status');

    let dismissed = false;
    let rafId = null;

    function dismissSplash() {
      if (dismissed) return;
      dismissed = true;
      if (rafId) cancelAnimationFrame(rafId);
      splash.classList.add('boot-exit');
      setTimeout(() => splash.remove(), 440);
    }

    splash.addEventListener('click', dismissSplash);

    const STAGES = [
      { at: 0.0, text: 'Initializing studio...' },
      { at: 0.34, text: 'Loading blueprints & actions...' },
      { at: 0.67, text: 'Preparing workspace...' },
      { at: 0.9, text: 'Ready' }
    ];

    const DURATION = 1450;
    let startTime = null;

    function frame(ts) {
      if (dismissed) return;
      if (startTime === null) startTime = ts;
      const elapsed = ts - startTime;
      const t = Math.min(1, elapsed / DURATION);
      // cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      const pct = Math.round(eased * 100);

      if (fillEl) fillEl.style.width = pct + '%';
      if (pctEl) pctEl.textContent = pct + '%';

      let stageText = STAGES[0].text;
      for (const s of STAGES) { if (eased >= s.at) stageText = s.text; }
      if (statusEl && statusEl.textContent !== stageText) statusEl.textContent = stageText;

      if (t < 1) {
        rafId = requestAnimationFrame(frame);
      } else {
        if (fillEl) fillEl.style.width = '100%';
        if (pctEl) pctEl.textContent = '100%';
        if (statusEl) statusEl.textContent = 'Ready';
        setTimeout(dismissSplash, 140);
      }
    }

    rafId = requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runStudioBoot);
  } else {
    runStudioBoot();
  }
})();