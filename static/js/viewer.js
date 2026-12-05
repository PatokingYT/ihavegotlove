/**
 * Alive Romantic Advent Calendar Viewer (/c/:slug)
 * Features: 3D spring cursor-tilt glass cards, rotating typewriter phrases,
 * looping video/image backgrounds, cursor sparkle trail, customizable text colors,
 * animated 3D doors, Canva day modal, love coupon redemption, and reactions.
 */

import { api } from "./api.js?v=2.6.0";
import { escapeHtml, renderReadOnlyCanvas } from "./canvasEditor.js?v=2.6.0";
import { attachSpringTilt, getParticles, startTypewriter } from "./particles.js?v=2.6.0";
import { FONT_OPTIONS, isLightHex } from "./themes.js?v=2.6.0";

function fontStack(fontName, defaultFallback = "Georgia, serif") {
  const found = FONT_OPTIONS.find((f) => f.name === fontName);
  const fb =
    found?.category === "script"
      ? '"Brush Script MT", "Segoe Script", cursive'
      : found?.category === "sans"
      ? '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
      : defaultFallback;
  return `"${fontName || "Playfair Display"}", ${fb}`;
}

/**
 * Apply a calendar's theme colors, typography, glassmorphism, and live particles.
 */
export function applyCalendarTheme(settings, { isAppChrome = false } = {}) {
  const root = document.documentElement;
  const c = settings?.colors || {};
  const bgPrimary = c.bgPrimary || "#fafafa";
  const textPrimary = c.textPrimary || "#18181b";
  const titleColor = c.titleColor || textPrimary;

  root.style.setProperty("--bg-primary", bgPrimary);
  root.style.setProperty("--bg-secondary", c.bgSecondary || "#f0f0f5");
  root.style.setProperty("--surface", c.surface || "#ffffff");
  root.style.setProperty("--accent", c.accent || "#111111");
  root.style.setProperty("--accent-secondary", c.accentSecondary || "#e11d48");
  root.style.setProperty("--title-color", titleColor);
  root.style.setProperty("--text-primary", textPrimary);
  root.style.setProperty("--text-muted", c.textMuted || "#71717a");
  root.style.setProperty("--font-display", fontStack(settings?.displayFont || "Playfair Display", "Georgia, serif"));
  root.style.setProperty("--font-body", fontStack(settings?.bodyFont || "Plus Jakarta Sans", "sans-serif"));
  root.style.setProperty("--title-scale", String(settings?.titleScale || 1));
  root.style.setProperty("--card-glass-opacity", String(settings?.cardGlassOpacity ?? 0.78));
  root.style.setProperty("--card-blur", `${settings?.cardBlur ?? 18}px`);

  const hasDarkMediaBg = Boolean(settings?.customBgVideo || settings?.customBgImage);
  const isLight = isAppChrome ? true : !hasDarkMediaBg && isLightHex(bgPrimary);

  getParticles().configure(settings?.effectType || "snow", settings?.effectIntensity ?? 45, {
    isLight,
    trailMode: settings?.cursorTrail ?? (isAppChrome ? "none" : "sparkles"),
  });
}

function seededShuffle(items, seedStr) {
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function isDayUnlocked(dayObj, settings, isPreview = false) {
  if (isPreview) return true;
  if (dayObj?.locked) return false;
  if ((settings.unlockMode || "december") !== "december") return true;
  const now = new Date();
  return now.getMonth() === 11 && now.getDate() >= dayObj.day_number;
}

export async function mountPublicViewer({
  root,
  slug,
  toast,
  onNavigate,
  previewData = null,
  onExitPreview = null,
}) {
  let pinValue = sessionStorage.getItem(`cal_pin_${slug}`) || "";
  let data = previewData;
  let bgAudio = null;
  let bgPlaying = false;
  let activeModalCleanup = null;
  const effectCleanups = [];

  const clearEffects = () => {
    while (effectCleanups.length) {
      const fn = effectCleanups.pop();
      try { fn(); } catch {}
    }
  };

  const cleanup = () => {
    clearEffects();
    if (bgAudio) {
      bgAudio.pause();
      bgAudio = null;
    }
    if (activeModalCleanup) {
      activeModalCleanup();
      activeModalCleanup = null;
    }
  };

  async function load(pinAttempt = "") {
    if (previewData) {
      data = previewData;
      renderCalendarExperience();
      return;
    }
    root.innerHTML = `<div style="min-height:100vh; display:grid; place-items:center; color:var(--ui-muted)">Cargando calendario...</div>`;
    try {
      data = await api.getPublicCalendar(slug, pinAttempt);
      if (data.lockedByPin) {
        applyCalendarTheme(data.calendar.settings);
        renderPinGate(
          data.calendar.settings,
          pinAttempt ? "Contraseña incorrecta. Intenta de nuevo." : ""
        );
      } else {
        if (pinAttempt) {
          pinValue = pinAttempt;
          sessionStorage.setItem(`cal_pin_${slug}`, pinAttempt);
        }
        renderCalendarExperience();
      }
    } catch (err) {
      root.innerHTML = `
        <div style="min-height:100vh; display:grid; place-items:center; padding:24px; text-align:center">
          <div class="auth-card" style="margin:0 auto">
            <div style="font-size:2.4rem; margin-bottom:10px">🕯️</div>
            <h2 style="font-family:var(--font-display); margin:0 0 10px">Calendario no encontrado</h2>
            <p style="color:var(--ui-muted); margin:0 0 20px">${escapeHtml(err.message)}</p>
            <button type="button" class="btn btn-primary" id="back-home-btn">Ir al inicio</button>
          </div>
        </div>
      `;
      root.querySelector("#back-home-btn")?.addEventListener("click", () => onNavigate("/"));
    }
  }

  function renderPinGate(settings, errorMsg = "") {
    clearEffects();
    root.innerHTML = `
      <div class="intro-overlay">
        <div class="intro-card tilt-glass-card" id="pin-tilt-card" style="max-width:440px">
          <div class="brand-pill" style="margin-bottom:14px">♥ ihavegotlove · Enlace Privado</div>
          <div class="intro-seal">🔒</div>
          <h1 style="font-size:1.95rem; margin-bottom:8px">${escapeHtml(settings.title)}</h1>
          <p style="margin:6px 0 18px">Este calendario está protegido con contraseña.<br/>
            ${
              settings.pinHint
                ? `<small style="color:var(--accent-secondary); font-weight:600">Pista: ${escapeHtml(
                    settings.pinHint
                  )}</small>`
                : ""
            }
          </p>
          ${errorMsg ? `<div class="auth-error">${escapeHtml(errorMsg)}</div>` : ""}
          <form id="pin-form">
            <div class="field" style="position:relative">
              <input class="input" id="pin-input" type="password" autocomplete="off" placeholder="Ingresa la contraseña del enlace..." required style="text-align:center; font-size:1.02rem; padding-right:40px" />
              <button type="button" id="toggle-pin-vis" title="Mostrar/ocultar" style="position:absolute; right:8px; top:50%; transform:translateY(-50%); border:none; background:transparent; cursor:pointer; font-size:1rem; opacity:0.65">👁️</button>
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%; padding:12px">
              Desbloquear calendario ✨
            </button>
          </form>
        </div>
      </div>
    `;
    effectCleanups.push(attachSpringTilt(root.querySelector("#pin-tilt-card"), { maxTilt: 9 }));
    const pinInp = root.querySelector("#pin-input");
    pinInp?.focus();
    root.querySelector("#toggle-pin-vis")?.addEventListener("click", () => {
      if (!pinInp) return;
      pinInp.type = pinInp.type === "password" ? "text" : "password";
    });
    root.querySelector("#pin-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const val = pinInp.value.trim();
      if (val) load(val);
    });
  }

  function startBgMusic(settings) {
    if (!settings.bgMusicUrl) return;
    if (!bgAudio) {
      bgAudio = new Audio(settings.bgMusicUrl);
      bgAudio.loop = true;
      bgAudio.volume = 0.45;
    }
    bgAudio
      .play()
      .then(() => {
        bgPlaying = true;
        updateMusicPill();
      })
      .catch(() => {});
  }

  function toggleBgMusic(settings) {
    if (!settings.bgMusicUrl) return;
    if (!bgAudio) {
      startBgMusic(settings);
      return;
    }
    if (bgPlaying) {
      bgAudio.pause();
      bgPlaying = false;
    } else {
      bgAudio.play().catch(() => {});
      bgPlaying = true;
    }
    updateMusicPill();
  }

  function updateMusicPill() {
    const pill = root.querySelector("#ambient-music-pill");
    if (!pill) return;
    pill.classList.toggle("playing", bgPlaying);
    const label = pill.querySelector(".music-state");
    if (label) label.textContent = bgPlaying ? "Sonando · Pausar" : "Reproducir música";
  }

  function renderCalendarExperience() {
    clearEffects();
    const { calendar, days } = data;
    const s = calendar.settings;
    const isPreview = Boolean(previewData);
    applyCalendarTheme(s);

    const openedCount = days.filter((d) => d.opened_at).length;
    const total = days.length || 24;
    const pct = Math.round((openedCount / Math.max(1, total)) * 100);
    const orderedDays = s.shuffleDoors ? seededShuffle(days, calendar.slug || "cal") : days;
    const titleFxClass =
      s.titleEffect && s.titleEffect !== "none" ? `title-fx-${s.titleEffect}` : "";

    const phrases = (s.introPhrases || s.subtitle || "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);

    const isLightTheme = !s.customBgVideo && !s.customBgImage && isLightHex(s.colors?.bgPrimary || "#fafafa");
    const overlayColor = isLightTheme
      ? `rgba(255, 255, 255, ${s.bgOverlayOpacity ?? 0.25})`
      : `rgba(10, 10, 18, ${s.bgOverlayOpacity ?? 0.36})`;

    const bgStyle = s.customBgVideo
      ? ""
      : s.customBgImage
      ? `background-image:url("${escapeHtml(s.customBgImage)}"); filter:blur(${s.bgBlur || 0}px); transform:scale(1.04);`
      : `background:radial-gradient(circle at 20% 10%, ${escapeHtml(
          s.colors?.bgSecondary || "#f0f0f5"
        )}, ${escapeHtml(s.colors?.bgPrimary || "#fafafa")} 72%);`;

    root.innerHTML = `
      <div class="viewer-root">
        <div class="viewer-bg-layer" style='${bgStyle}'>
          ${
            s.customBgVideo
              ? `<video class="viewer-bg-video" src="${escapeHtml(
                  s.customBgVideo
                )}" autoplay loop muted playsinline style="filter:blur(${s.bgBlur || 0}px); transform:scale(1.04)"></video>`
              : ""
          }
        </div>
        <div class="viewer-bg-overlay" style='background:${
          s.customBgImage || s.customBgVideo ? overlayColor : "transparent"
        };'></div>

        ${
          s.introEnabled
            ? `
          <div class="intro-overlay" id="intro-overlay" style="${
            s.introBgImage && !s.introBgVideo
              ? `background:linear-gradient(${overlayColor}, ${overlayColor}), url('${escapeHtml(
                  s.introBgImage
                )}') center/cover no-repeat;`
              : ""
          }">
            ${
              s.introBgVideo
                ? `<video class="viewer-bg-video" src="${escapeHtml(
                    s.introBgVideo
                  )}" autoplay loop muted playsinline style="opacity:0.85"></video>`
                : ""
            }
            <div class="intro-card tilt-glass-card" id="intro-tilt-card">
              <div class="intro-seal">${escapeHtml(s.doorInitials || "♥")}</div>
              ${s.introBadge ? `<div class="brand-pill" style="margin-bottom:10px">${escapeHtml(s.introBadge)}</div>` : ""}
              <h1 class="${titleFxClass}">${escapeHtml(s.introTitle || s.title)}</h1>
              ${
                s.introTypewriter !== false && phrases.length
                  ? `<div class="typewriter-line"><span id="intro-tw-text"></span><span class="typewriter-caret"></span></div>`
                  : ""
              }
              <p>${escapeHtml(s.introText || "")}</p>
              <button type="button" class="btn btn-primary" id="intro-enter-btn" style="padding:13px 28px; font-size:0.96rem; background:var(--accent); color:${
                isLightHex(s.colors?.accent || "#111111") ? "#111114" : "#ffffff"
              }">
                ${escapeHtml(s.introButtonText || "Click para entrar")} ✨
              </button>
            </div>
          </div>
        `
            : ""
        }

        ${
          isPreview
            ? `
          <div class="topbar" style="z-index:160">
            <div style="font-weight:700; font-size:0.84rem; color:#111114">👁️ Vista Previa · ${escapeHtml(
              s.recipientName || "tu novia"
            )}</div>
            <div style="display:flex; gap:6px; flex-wrap:wrap">
              ${s.introEnabled ? `<button type="button" class="btn btn-glass btn-sm" id="replay-intro-btn">↺ Entrada</button>` : ""}
              <button type="button" class="btn btn-primary btn-sm" id="exit-preview-btn">← Studio</button>
            </div>
          </div>
        `
            : data.isOwner
            ? `
          <div style="position:fixed; top:14px; right:16px; z-index:120; display:flex; gap:8px">
            <button type="button" class="btn btn-glass btn-sm" id="owner-studio-btn">✏️ Editar en Studio</button>
          </div>
        `
            : ""
        }

        <div class="viewer-content">
          <header class="viewer-hero-card tilt-glass-card" id="hero-tilt-card">
            <div class="brand-pill" style="margin-bottom:8px">✦ Para ${escapeHtml(s.recipientName || "ti")} ✦</div>
            <h1 class="${titleFxClass}">${escapeHtml(s.title)}</h1>
            ${
              s.introTypewriter !== false && phrases.length
                ? `<div class="typewriter-line" style="margin-bottom:6px"><span id="hero-tw-text"></span><span class="typewriter-caret"></span></div>`
                : ""
            }
            <p>${escapeHtml(s.subtitle || "")}</p>
            <div class="viewer-progress-pill">
              <span id="progress-text">${openedCount} de ${total} sorpresas abiertas</span>
              <div class="viewer-progress-bar">
                <div class="viewer-progress-fill" id="progress-fill" style="width:${pct}%"></div>
              </div>
            </div>
          </header>

          <div style="text-align:center">
            <div class="scroll-hint">
              <span>Elige una puerta</span>
              <span>↓</span>
            </div>
          </div>

          <section class="doors-grid door-style-${escapeHtml(s.doorStyle || "minimal")}" style="--cols:${
      s.columns || 6
    }" id="doors-grid">
            ${orderedDays
              .map((d, idx) => {
                const unlocked = isDayUnlocked(d, s, isPreview);
                const opened = unlocked && Boolean(d.opened_at);
                return `
                <div class="door-scene ${opened ? "opened" : ""}" data-day="${d.day_number}" style="--idx:${idx}">
                  <div class="door-card tilt-glass-card">
                    <div class="door-interior">
                      <span style="font-size:1.7rem">${escapeHtml(d.door?.icon || "💌")}</span>
                      <strong style="font-family:var(--font-display); font-size:1.05rem; color:var(--title-color)">Día ${d.day_number}</strong>
                      <span style="font-size:0.74rem; color:var(--accent-secondary); font-weight:600">Ver sorpresa</span>
                    </div>
                    <div class="door-flap">
                      ${
                        d.door?.coverImage
                          ? `<img class="door-cover-img" src="${escapeHtml(d.door.coverImage)}" alt="" />`
                          : ""
                      }
                      ${!unlocked ? `<span class="door-lock-tag" title="Se abre el ${d.day_number} de diciembre">🔒 Dic ${d.day_number}</span>` : ""}
                      <div class="door-num">${d.day_number}</div>
                      ${
                        s.doorStyle === "wax-seal"
                          ? `<div class="door-wax-badge">${escapeHtml(s.doorInitials || "♥")}</div>`
                          : `<div style="font-size:1.28rem; margin-top:5px">${escapeHtml(d.door?.icon || "✨")}</div>`
                      }
                      <div class="door-sub">${escapeHtml(
                        unlocked ? d.door?.subtitle || "Toca para abrir" : `Disponible el ${d.day_number} dic`
                      )}</div>
                    </div>
                  </div>
                </div>
              `;
              })
              .join("")}
          </section>

          <footer style="text-align:center; margin-top:52px; color:var(--text-muted); font-size:0.86rem">
            ${escapeHtml(s.footerNote || `Hecho con amor por ${s.senderName || ""}`)}
          </footer>
        </div>

        ${
          s.bgMusicUrl
            ? `
          <button type="button" class="ambient-music-pill" id="ambient-music-pill">
            <span class="disc">♪</span>
            <div style="text-align:left">
              <div style="font-weight:700; font-size:0.8rem">${escapeHtml(s.bgMusicTitle || "Música de fondo")}</div>
              <div class="music-state" style="font-size:0.7rem; color:#71717a">Reproducir música</div>
            </div>
          </button>
        `
            : ""
        }

        <div id="day-modal-root"></div>
      </div>
    `;

    // Attach 3D spring tilt physics if enabled
    if (s.cardTilt3D !== false) {
      const introCard = root.querySelector("#intro-tilt-card");
      const heroCard = root.querySelector("#hero-tilt-card");
      if (introCard) effectCleanups.push(attachSpringTilt(introCard, { maxTilt: 11, scale: 1.02 }));
      if (heroCard) effectCleanups.push(attachSpringTilt(heroCard, { maxTilt: 7, scale: 1.012 }));
      root.querySelectorAll(".door-card").forEach((card) => {
        effectCleanups.push(attachSpringTilt(card, { maxTilt: 10, scale: 1.03 }));
      });
    }

    // Attach typewriter animations
    if (s.introTypewriter !== false && phrases.length) {
      const introTw = root.querySelector("#intro-tw-text");
      const heroTw = root.querySelector("#hero-tw-text");
      if (introTw) effectCleanups.push(startTypewriter(introTw, phrases));
      if (heroTw) effectCleanups.push(startTypewriter(heroTw, phrases));
    }

    // Intro entrance button
    const introOverlay = root.querySelector("#intro-overlay");
    root.querySelector("#intro-enter-btn")?.addEventListener("click", (e) => {
      getParticles().burst(e.clientX || window.innerWidth / 2, e.clientY || window.innerHeight / 2, 55);
      startBgMusic(s);
      introOverlay?.classList.add("leaving");
      setTimeout(() => {
        if (introOverlay) introOverlay.style.display = "none";
      }, 760);
    });

    root.querySelector("#replay-intro-btn")?.addEventListener("click", () => {
      if (introOverlay) {
        introOverlay.style.display = "flex";
        requestAnimationFrame(() => introOverlay.classList.remove("leaving"));
      }
    });

    root.querySelector("#exit-preview-btn")?.addEventListener("click", () => {
      cleanup();
      if (onExitPreview) onExitPreview();
    });

    root.querySelector("#owner-studio-btn")?.addEventListener("click", () => {
      cleanup();
      onNavigate(`/studio/${calendar.id}`);
    });

    root.querySelector("#ambient-music-pill")?.addEventListener("click", () => toggleBgMusic(s));

    // Doors click
    root.querySelectorAll(".door-scene").forEach((scene) => {
      scene.addEventListener("click", () => {
        const num = Number(scene.dataset.day);
        const dayObj = days.find((d) => d.day_number === num);
        if (!dayObj) return;

        if (!isDayUnlocked(dayObj, s, isPreview) || !dayObj.canvas) {
          scene.classList.remove("locked-shake");
          void scene.offsetWidth;
          scene.classList.add("locked-shake");
          const msg = (s.lockedMessage || "¡Espera hasta el {day} de diciembre para abrir esta sorpresa!").replace(
            /\{day\}/g,
            String(num)
          );
          toast(`🔒 ${msg}`);
          return;
        }

        const wasClosed = !scene.classList.contains("opened");
        const triggerReveal = () => {
          const animType = s.giftAnimation || "gift-box-3d";
          if (animType !== "none" && wasClosed) {
            playOpeningAnimation3D(animType, dayObj, s, () => {
              openDayModal(dayObj, s, calendar.slug, isPreview);
            });
          } else if (animType !== "none") {
            playOpeningAnimation3D(animType, dayObj, s, () => {
              openDayModal(dayObj, s, calendar.slug, isPreview);
            });
          } else {
            openDayModal(dayObj, s, calendar.slug, isPreview);
          }
        };

        if (wasClosed) {
          scene.classList.add("opened");
          const rect = scene.getBoundingClientRect();
          getParticles().burstHearts3D(rect.left + rect.width / 2, rect.top + rect.height / 2, num === total ? 55 : 26);
          getParticles().burst(rect.left + rect.width / 2, rect.top + rect.height / 2, num === total ? 95 : 36);
          dayObj.opened_at = Math.floor(Date.now() / 1000);
          if (!isPreview) {
            api.openPublicDay(calendar.slug, num, pinValue).catch(() => {});
          }
          const nowOpened = days.filter((d) => d.opened_at).length;
          const pText = root.querySelector("#progress-text");
          const pFill = root.querySelector("#progress-fill");
          if (pText) pText.textContent = `${nowOpened} de ${total} sorpresas abiertas`;
          if (pFill) pFill.style.width = `${Math.round((nowOpened / Math.max(1, total)) * 100)}%`;

          setTimeout(triggerReveal, 340);
        } else {
          triggerReveal();
        }
      });
    });
  }

  /**
   * Play immersive 3D gift opening animation (3D Gift Box, 3D Hearts Bloom, or 3D Wax Envelope)
   * right before morphing smoothly into the day's Canva surprise modal!
   */
  function playOpeningAnimation3D(animType, dayObj, settings, onComplete) {
    const modalRoot = root.querySelector("#day-modal-root");
    if (!modalRoot) {
      onComplete();
      return;
    }

    const accent = settings.colors?.accentSecondary || "#e11d48";
    const boxMain = settings.colors?.accent || "#111114";
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      modalRoot.innerHTML = "";
      onComplete();
    };

    if (animType === "hearts-3d") {
      modalRoot.innerHTML = `
        <div class="gift3d-overlay" id="gift3d-overlay">
          <div class="hearts3d-bloom-stage">
            <div class="heart3d-orb h1">💖</div>
            <div class="heart3d-orb h2">❤️</div>
            <div class="heart3d-orb h3">💗</div>
            <div class="heart3d-orb h4">✨</div>
            <div class="heart3d-center-badge" style="border-color:${escapeHtml(accent)}">
              <span>Día ${dayObj.day_number}</span>
            </div>
          </div>
          <div class="gift3d-hint">Abriendo tu sorpresa...</div>
        </div>
      `;
      getParticles().burstHearts3D(window.innerWidth / 2, window.innerHeight / 2, 48);
      modalRoot.querySelector("#gift3d-overlay")?.addEventListener("click", finish);
      setTimeout(finish, 1150);
      return;
    }

    if (animType === "envelope-3d") {
      modalRoot.innerHTML = `
        <div class="gift3d-overlay" id="gift3d-overlay">
          <div class="env3d-scene" id="env3d-scene">
            <div class="env3d-body">
              <div class="env3d-letter">
                <span style="font-size:1.5rem">${escapeHtml(dayObj.door?.icon || "💌")}</span>
                <strong>Día ${dayObj.day_number}</strong>
              </div>
              <div class="env3d-flap"></div>
              <div class="env3d-front"></div>
              <div class="env3d-seal" style="background:${escapeHtml(accent)}">${escapeHtml(
        settings.doorInitials || "♥"
      )}</div>
            </div>
          </div>
          <div class="gift3d-hint">Toca para abrir el sobre 💌</div>
        </div>
      `;
      const scene = modalRoot.querySelector("#env3d-scene");
      const openNow = () => {
        if (scene?.classList.contains("is-open")) return;
        scene?.classList.add("is-open");
        getParticles().burstHearts3D(window.innerWidth / 2, window.innerHeight / 2, 34);
        setTimeout(finish, 820);
      };
      modalRoot.querySelector("#gift3d-overlay")?.addEventListener("click", openNow);
      setTimeout(openNow, 520);
      return;
    }

    // Default: True CSS 3D Gift Box with lid, ribbon, bow & 3D heart explosion!
    modalRoot.innerHTML = `
      <div class="gift3d-overlay" id="gift3d-overlay">
        <div class="gift3d-scene" id="gift3d-scene" style="--g-box:${escapeHtml(boxMain)}; --g-ribbon:${escapeHtml(
      accent
    )}">
          <div class="gift3d-cube">
            <div class="gift3d-lid">
              <div class="gift3d-lid-top">
                <div class="gift3d-bow"><span></span><span></span></div>
              </div>
              <div class="gift3d-lid-side s-front"></div>
              <div class="gift3d-lid-side s-back"></div>
              <div class="gift3d-lid-side s-left"></div>
              <div class="gift3d-lid-side s-right"></div>
            </div>
            <div class="gift3d-face f-front"></div>
            <div class="gift3d-face f-back"></div>
            <div class="gift3d-face f-left"></div>
            <div class="gift3d-face f-right"></div>
            <div class="gift3d-face f-bottom"></div>
            <div class="gift3d-glow-core"><span>${escapeHtml(dayObj.door?.icon || "💖")}</span></div>
          </div>
        </div>
        <div class="gift3d-hint">Toca el regalo para abrir Día ${dayObj.day_number} 🎁</div>
      </div>
    `;

    const scene = modalRoot.querySelector("#gift3d-scene");
    const popGift = () => {
      if (scene?.classList.contains("is-popped")) return;
      scene?.classList.add("is-popped");
      getParticles().burstHearts3D(window.innerWidth / 2, window.innerHeight / 2, 46);
      getParticles().burst(window.innerWidth / 2, window.innerHeight / 2, 46);
      setTimeout(finish, 860);
    };
    modalRoot.querySelector("#gift3d-overlay")?.addEventListener("click", popGift);
    setTimeout(popGift, 720);
  }

  function openDayModal(dayObj, settings, calSlug, isPreview) {
    const modalRoot = root.querySelector("#day-modal-root");
    if (!modalRoot) return;
    if (activeModalCleanup) activeModalCleanup();

    const selectedEmojiInit = dayObj.reaction?.emoji || "❤️";
    const reactNoteInit = dayObj.reaction?.note || "";
    const emojiChoices = ["❤️", "🥹", "😍", "🥰", "😭", "✨", "🔥", "💖"];

    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="day-modal-backdrop">
        <div class="modal-panel">
          <div class="modal-header">
            <div>
              <span style="font-size:0.74rem; text-transform:uppercase; letter-spacing:0.1em; color:#e11d48; font-weight:700">
                ${escapeHtml(dayObj.door?.icon || "✨")} Día ${dayObj.day_number}
              </span>
              <h2>${escapeHtml(dayObj.door?.label || `Día ${dayObj.day_number}`)}</h2>
            </div>
            <button type="button" class="btn btn-glass btn-sm" id="close-day-modal">✕ Cerrar</button>
          </div>

          <div class="viewer-canvas-container" id="modal-canvas-mount"></div>

          <div class="reaction-box">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:8px; flex-wrap:wrap">
              <strong style="font-size:0.88rem; color:#111114">💌 Déjale una reacción a ${escapeHtml(
                settings.senderName || "tu pareja"
              )}</strong>
              ${
                dayObj.reaction
                  ? `<span style="font-size:0.76rem; color:#e11d48; font-weight:600">✓ Reacción enviada</span>`
                  : ""
              }
            </div>
            <div class="reaction-emojis" id="react-emojis">
              ${emojiChoices
                .map(
                  (em) =>
                    `<button type="button" class="react-emoji-btn ${
                      selectedEmojiInit === em ? "active" : ""
                    }" data-em="${em}">${em}</button>`
                )
                .join("")}
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap">
              <input class="input" id="react-note" style="flex:1; min-width:200px" placeholder="Escribe un mensajito de respuesta..." value="${escapeHtml(
                reactNoteInit
              )}" />
              <button type="button" class="btn btn-rose btn-sm" id="send-react-btn">Enviar amor 💖</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const closeModal = () => {
      if (activeModalCleanup) {
        activeModalCleanup();
        activeModalCleanup = null;
      }
      modalRoot.innerHTML = "";
    };

    modalRoot.querySelector("#close-day-modal").addEventListener("click", closeModal);
    modalRoot.querySelector("#day-modal-backdrop").addEventListener("click", (e) => {
      if (e.target.id === "day-modal-backdrop") closeModal();
    });

    const canvasMount = modalRoot.querySelector("#modal-canvas-mount");
    activeModalCleanup = renderReadOnlyCanvas(canvasMount, dayObj.canvas, {
      redeemedCoupons: dayObj.redeemed_coupons || [],
      interactions: dayObj.interactions || {},
      onInteract: async (elementId, result) => {
        if (!dayObj.interactions) dayObj.interactions = {};
        dayObj.interactions[elementId] = result;
        if (!isPreview) {
          api.interactPublicDay(calSlug, dayObj.day_number, { elementId, result }, pinValue).catch(() => {});
        }
      },
      onRedeemCoupon: async (couponId, btn) => {
        if (!dayObj.redeemed_coupons) dayObj.redeemed_coupons = [];
        dayObj.redeemed_coupons.push(couponId);
        btn.disabled = true;
        btn.innerHTML = "<span>✓ Canjeado</span>";
        btn.className = "coupon-chrome-btn is-redeemed";
        btn.style.background = "";
        btn.style.color = "";
        btn.closest(".el-coupon-chrome")?.classList.add("is-redeemed");
        getParticles().burst(window.innerWidth / 2, window.innerHeight / 2, 70);
        toast("¡Cupón canjeado! Tu pareja lo verá guardado 🎟️💖");
        if (!isPreview) {
          api.redeemPublicCoupon(calSlug, dayObj.day_number, couponId, pinValue).catch(() => {});
        }
      },
    });

    let currentEmoji = selectedEmojiInit;
    modalRoot.querySelectorAll("[data-em]").forEach((b) => {
      b.addEventListener("click", () => {
        currentEmoji = b.dataset.em;
        modalRoot.querySelectorAll("[data-em]").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
      });
    });

    modalRoot.querySelector("#send-react-btn").addEventListener("click", async () => {
      const note = modalRoot.querySelector("#react-note").value.trim();
      dayObj.reaction = { emoji: currentEmoji, note, at: Math.floor(Date.now() / 1000) };
      if (!isPreview) {
        try {
          await api.reactPublicDay(calSlug, dayObj.day_number, { emoji: currentEmoji, note }, pinValue);
        } catch (err) {
          toast(err.message, true);
          return;
        }
      }
      getParticles().burst(window.innerWidth / 2, window.innerHeight * 0.65, 36);
      toast("¡Reacción enviada con amor! 💌");
    });
  }

  await load(pinValue);
  return cleanup;
}
