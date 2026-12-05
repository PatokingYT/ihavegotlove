/**
 * Sculptural Liquid Chrome 3D SVG Artworks + Interactive 3D Liquid Glass Elements:
 * 1. `CHROME_SVGS`: High-detail metallic liquid-chrome SVG icons/sculptures (heart, orbital star, flower, blob, rose, chain, asterisk, ribbon)
 * 2. `renderButton3DElement`: Tactile 3D Liquid Glass / Chrome pill button that opens a customizable floating 3D Mini-Card ("Cartita Pequeña")
 * 3. `renderHeart3DElement`: Interactive 3D Liquid Glass + Sculptural Chrome Heart Card with 3D cursor tilt & 180° flip reveal!
 */

import { attachSpringTilt, getParticles } from "./particles.js?v=2.5.1";
import { isLightHex } from "./themes.js?v=2.5.1";

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

let svgUidSeq = 1;

/**
 * Generates crisp metallic liquid-chrome SVG markup with unique gradient IDs so
 * multiple instances on the same canvas never collide.
 */
export function getChromeSvg(kind = "chrome-heart", accent = "#c084fc") {
  const id = `chr_${svgUidSeq++}`;
  const defs = `
    <defs>
      <linearGradient id="${id}_m" x1="12%" y1="4%" x2="88%" y2="96%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="18%" stop-color="#d4d8e2"/>
        <stop offset="36%" stop-color="#2b2d36"/>
        <stop offset="52%" stop-color="#f8fafc"/>
        <stop offset="68%" stop-color="#4b5060"/>
        <stop offset="85%" stop-color="#e5e7eb"/>
        <stop offset="100%" stop-color="#181920"/>
      </linearGradient>
      <linearGradient id="${id}_rim" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.98"/>
        <stop offset="50%" stop-color="${esc(accent)}" stop-opacity="0.65"/>
        <stop offset="100%" stop-color="#ffffff" stop-opacity="0.9"/>
      </linearGradient>
      <radialGradient id="${id}_spec" cx="32%" cy="24%" r="48%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95"/>
        <stop offset="45%" stop-color="#ffffff" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
      </radialGradient>
      <filter id="${id}_glow" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="0" dy="8" stdDeviation="7" flood-color="#000000" flood-opacity="0.45"/>
        <feDropShadow dx="0" dy="0" stdDeviation="4" flood-color="${esc(accent)}" flood-opacity="0.35"/>
      </filter>
    </defs>
  `;

  if (kind === "chrome-star") {
    return `<svg viewBox="0 0 160 160" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">${defs}
      <g filter="url(#${id}_glow)">
        <ellipse cx="80" cy="82" rx="64" ry="22" transform="rotate(-22 80 82)" fill="none" stroke="url(#${id}_m)" stroke-width="6.5"/>
        <ellipse cx="80" cy="82" rx="64" ry="22" transform="rotate(-22 80 82)" fill="none" stroke="url(#${id}_rim)" stroke-width="1.6"/>
        <path d="M80 18 C83 56 96 69 132 80 C96 91 83 104 80 142 C77 104 64 91 28 80 C64 69 77 56 80 18 Z"
              fill="url(#${id}_m)" stroke="url(#${id}_rim)" stroke-width="2.2"/>
        <path d="M80 28 C82 58 92 70 116 80 C92 90 82 102 80 130 C78 102 68 90 44 80 C68 70 78 58 80 28 Z"
              fill="url(#${id}_spec)"/>
        <circle cx="116" cy="48" r="3.5" fill="#ffffff"/>
      </g>
    </svg>`;
  }

  if (kind === "chrome-flower") {
    return `<svg viewBox="0 0 160 160" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">${defs}
      <g filter="url(#${id}_glow)">
        <g fill="url(#${id}_m)" stroke="url(#${id}_rim)" stroke-width="2">
          <path d="M80 14 C94 34 94 56 80 74 C66 56 66 34 80 14 Z"/>
          <path d="M80 146 C94 126 94 104 80 86 C66 104 66 126 80 146 Z"/>
          <path d="M14 80 C34 66 56 66 74 80 C56 94 34 94 14 80 Z"/>
          <path d="M146 80 C126 66 104 66 86 80 C104 94 126 94 146 80 Z"/>
          <path d="M33 33 C54 38 66 50 74 74 C50 66 38 54 33 33 Z"/>
          <path d="M127 127 C106 122 94 110 86 86 C110 94 122 106 127 127 Z"/>
          <path d="M127 33 C122 54 110 66 86 74 C94 50 106 38 127 33 Z"/>
          <path d="M33 127 C38 106 50 94 74 86 C66 110 54 122 33 127 Z"/>
        </g>
        <circle cx="80" cy="80" r="18" fill="url(#${id}_m)" stroke="#ffffff" stroke-width="2"/>
        <circle cx="75" cy="75" r="7" fill="url(#${id}_spec)"/>
      </g>
    </svg>`;
  }

  if (kind === "chrome-blob") {
    return `<svg viewBox="0 0 160 160" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">${defs}
      <g filter="url(#${id}_glow)">
        <path d="M46 22 C60 12 67 42 84 52 C104 62 128 24 140 38 C152 52 114 78 112 96 C110 114 144 124 132 138 C120 152 96 114 78 112 C60 110 42 146 26 134 C12 122 48 96 52 78 C56 60 18 60 22 44 C26 30 34 30 46 22 Z"
              fill="url(#${id}_m)" stroke="url(#${id}_rim)" stroke-width="2.4"/>
        <path d="M52 34 C62 28 68 50 82 58 C98 66 118 42 126 50" fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round" opacity="0.72"/>
      </g>
    </svg>`;
  }

  if (kind === "chrome-chain") {
    return `<svg viewBox="0 0 160 160" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">${defs}
      <g filter="url(#${id}_glow)" fill="none" stroke-linecap="round" stroke-linejoin="round">
        <path d="M58 52 C44 36 20 44 20 66 C20 88 58 112 58 112 C58 112 96 88 96 66 C96 44 72 36 58 52 Z"
              stroke="url(#${id}_m)" stroke-width="11"/>
        <path d="M58 52 C44 36 20 44 20 66 C20 88 58 112 58 112 C58 112 96 88 96 66 C96 44 72 36 58 52 Z"
              stroke="#ffffff" stroke-width="2" opacity="0.85"/>
        <path d="M104 64 C90 48 66 56 66 78 C66 100 104 124 104 124 C104 124 142 100 142 78 C142 56 118 48 104 64 Z"
              stroke="url(#${id}_m)" stroke-width="11"/>
        <path d="M104 64 C90 48 66 56 66 78 C66 100 104 124 104 124 C104 124 142 100 142 78 C142 56 118 48 104 64 Z"
              stroke="url(#${id}_rim)" stroke-width="2.2"/>
      </g>
    </svg>`;
  }

  if (kind === "chrome-rose") {
    return `<svg viewBox="0 0 160 160" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">${defs}
      <g filter="url(#${id}_glow)">
        <path d="M80 96 C78 118 76 134 74 148" stroke="url(#${id}_m)" stroke-width="6" stroke-linecap="round"/>
        <path d="M77 124 C56 118 44 104 42 94 C58 96 72 106 77 124 Z" fill="url(#${id}_m)" stroke="url(#${id}_rim)" stroke-width="1.5"/>
        <path d="M78 134 C98 128 114 114 116 102 C100 104 86 114 78 134 Z" fill="url(#${id}_m)" stroke="url(#${id}_rim)" stroke-width="1.5"/>
        <path d="M80 24 C108 24 126 44 122 68 C118 92 98 102 80 102 C62 102 42 92 38 68 C34 44 52 24 80 24 Z"
              fill="url(#${id}_m)" stroke="url(#${id}_rim)" stroke-width="2.2"/>
        <path d="M60 56 C64 40 94 38 98 56 C102 72 86 84 72 78 C60 72 64 56 78 54 C88 53 90 64 80 68"
              fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" opacity="0.9"/>
        <circle cx="64" cy="44" r="6" fill="url(#${id}_spec)"/>
      </g>
    </svg>`;
  }

  if (kind === "chrome-asterisk") {
    return `<svg viewBox="0 0 160 160" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">${defs}
      <g filter="url(#${id}_glow)">
        ${[0, 36, 72, 108, 144, 180, 216, 252, 288, 324]
          .map(
            (deg) =>
              `<rect x="72" y="14" width="16" height="52" rx="8" transform="rotate(${deg} 80 80)" fill="url(#${id}_m)" stroke="url(#${id}_rim)" stroke-width="1.8"/>`
          )
          .join("")}
        <circle cx="80" cy="80" r="24" fill="#101016" stroke="url(#${id}_rim)" stroke-width="2"/>
      </g>
    </svg>`;
  }

  // Default: Sculptural Gothic/Liquid Chrome 3D Heart
  return `<svg viewBox="0 0 160 160" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">${defs}
    <g filter="url(#${id}_glow)">
      <path d="M80 138 C80 138 22 102 22 58 C22 34 41 19 61 23 C71 25 77 32 80 41 C83 32 89 25 99 23 C119 19 138 34 138 58 C138 102 80 138 80 138 Z"
            fill="url(#${id}_m)" stroke="url(#${id}_rim)" stroke-width="2.6"/>
      <path d="M80 124 C80 124 34 94 34 58 C34 42 46 32 60 35 C69 37 75 44 80 54 C85 44 91 37 100 35 C114 32 126 42 126 58 C126 94 80 124 80 124 Z"
            fill="url(#${id}_spec)"/>
      <path d="M44 54 C46 42 54 36 64 38" fill="none" stroke="#ffffff" stroke-width="4.5" stroke-linecap="round" opacity="0.92"/>
      <path d="M124 34 L127 42 L135 45 L127 48 L124 56 L121 48 L113 45 L121 42 Z" fill="#ffffff" opacity="0.92"/>
    </g>
  </svg>`;
}

export const CHROME_STICKER_PACK = [
  { id: "chrome-heart", name: "Corazón Chrome 3D" },
  { id: "chrome-star", name: "Estrella Orbital Chrome" },
  { id: "chrome-chain", name: "Corazones Enlazados" },
  { id: "chrome-flower", name: "Cruz / Flor Chrome" },
  { id: "chrome-rose", name: "Rosa Metálica 3D" },
  { id: "chrome-blob", name: "Mercurio Líquido" },
  { id: "chrome-asterisk", name: "Asterisco Chrome" },
];

export const BUTTON_3D_STYLES = [
  { id: "liquid-glass", name: "Liquid Glass (Apple Cristal)" },
  { id: "chrome-mercury", name: "Liquid Chrome (Plata 3D)" },
  { id: "neon-glass", name: "Obsidiana Neon Glass" },
  { id: "white-pearl", name: "Perla Blanca 3D" },
];

export const HEART_3D_SHAPES = [
  { id: "chrome-heart", name: "Corazón Chrome 3D" },
  { id: "chrome-chain", name: "Corazones Enlazados 3D" },
  { id: "chrome-star", name: "Estrella Orbital Chrome" },
  { id: "chrome-rose", name: "Rosa Metálica 3D" },
  { id: "chrome-flower", name: "Flor / Cruz Chrome" },
  { id: "chrome-blob", name: "Escultura Mercurio" },
];

/* ==========================================================================
   Floating 3D Mini-Card Popup ("Cartita Pequeña" opened by a 3D Button)
   ========================================================================== */

export function openMiniCardPopup(el) {
  document.getElementById("mini-card-3d-overlay")?.remove();
  const accent = el.accent || "#c084fc";
  const cardTheme = el.cardTheme || "liquid-glass-dark";
  const isLightCard = cardTheme === "liquid-glass-white";

  const overlay = document.createElement("div");
  overlay.id = "mini-card-3d-overlay";
  overlay.className = "minicard3d-overlay";

  overlay.innerHTML = `
    <div class="minicard3d-panel theme-${esc(cardTheme)} tilt-glass-card" id="minicard3d-panel" style="--lg-accent:${esc(
    accent
  )}">
      <div class="lg-corner-flare top-right"></div>
      <div class="lg-corner-flare bottom-left"></div>
      <div class="minicard3d-top">
        <div class="minicard3d-emblem">${getChromeSvg(el.chromeIcon || "chrome-heart", accent)}</div>
        <button type="button" class="minicard3d-close" id="close-minicard3d" title="Cerrar">✕</button>
      </div>
      ${
        el.cardBadge
          ? `<div class="minicard3d-badge" style="color:${isLightCard ? "#111114" : "#f4f4f6"}">${esc(
              el.cardBadge
            )}</div>`
          : ""
      }
      <h3 class="minicard3d-title">${esc(el.cardTitle || "Una cartita secreta para ti")}</h3>
      ${
        el.cardImage
          ? `<div class="minicard3d-photo"><img src="${esc(el.cardImage)}" alt="Recuerdo" /></div>`
          : ""
      }
      <p class="minicard3d-body">${esc(
        el.cardMessage || "Cada pequeño detalle contigo brilla más que mil estrellas. Te amo infinito."
      )}</p>
      ${
        el.cardSignature
          ? `<div class="minicard3d-sign">${esc(el.cardSignature)}</div>`
          : ""
      }
    </div>
  `;

  document.body.appendChild(overlay);
  const panel = overlay.querySelector("#minicard3d-panel");
  const detachTilt = attachSpringTilt(panel, { maxTilt: 10, scale: 1.015 });

  const close = () => {
    detachTilt();
    overlay.classList.add("leaving");
    setTimeout(() => overlay.remove(), 260);
  };

  overlay.querySelector("#close-minicard3d")?.addEventListener("click", close);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) close();
  });
}

/* ==========================================================================
   1. Interactive 3D Liquid Glass / Chrome Button Element (`button3d`)
   ========================================================================== */

export function renderButton3DElement(el, { editable = false } = {}) {
  const btn = document.createElement("button");
  btn.type = "button";
  const styleId = el.buttonStyle || "liquid-glass";
  const accent = el.accent || "#c084fc";
  btn.className = `el-btn3d style-${styleId}`;
  btn.style.setProperty("--lg-accent", accent);
  if (el.textColor) btn.style.color = el.textColor;

  const iconHtml =
    el.chromeIcon && el.chromeIcon !== "none"
      ? `<span class="btn3d-chrome-ic">${getChromeSvg(el.chromeIcon, accent)}</span>`
      : "";

  btn.innerHTML = `
    <span class="btn3d-flare"></span>
    <span class="btn3d-content">
      ${iconHtml}
      <span class="btn3d-label">${esc(el.label || "Abrir cartita secreta ✦")}</span>
      <span class="btn3d-arrow">→</span>
    </span>
  `;

  if (!editable) {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const rect = btn.getBoundingClientRect();
      getParticles().burstHearts3D(rect.left + rect.width / 2, rect.top + rect.height / 2, 20);
      openMiniCardPopup(el);
    });
  }

  return btn;
}

/* ==========================================================================
   2. Interactive 3D Liquid Chrome Heart Card (`heart3d`) — 180° Flip Card!
   ========================================================================== */

export function renderHeart3DElement(el, { editable = false } = {}) {
  const accent = el.accent || "#c084fc";
  const cardTheme = el.cardTheme || "liquid-glass-dark";
  const shape = el.chromeShape || "chrome-heart";
  const showBackInEditor = Boolean(editable && el._previewBack);

  const scene = document.createElement("div");
  scene.className = `el-heart3d-scene theme-${cardTheme}${showBackInEditor ? " is-flipped" : ""}`;
  scene.style.setProperty("--lg-accent", accent);

  scene.innerHTML = `
    <div class="heart3d-flipper">
      <!-- FRONT: Sculptural 3D Liquid Chrome Heart on Liquid Glass Card -->
      <div class="heart3d-face heart3d-front">
        <div class="lg-corner-flare top-right"></div>
        <div class="lg-corner-flare bottom-left"></div>
        <div class="heart3d-tag">${esc(el.badge || "✦ CHROME HEART 3D ✦")}</div>
        <div class="heart3d-sculpture">${getChromeSvg(shape, accent)}</div>
        <div class="heart3d-front-title">${esc(el.frontTitle || "Mi corazón es tuyo")}</div>
        <div class="heart3d-front-hint">${esc(el.frontHint || "Toca la carta para voltear ↻")}</div>
      </div>

      <!-- BACK: Hidden Romantic Liquid Glass Letter -->
      <div class="heart3d-face heart3d-back">
        <div class="lg-corner-flare top-right"></div>
        <div class="lg-corner-flare bottom-left"></div>
        <div class="heart3d-tag">${esc(el.backBadge || "♥ PARA TI ♥")}</div>
        <div class="heart3d-back-title">${esc(el.backTitle || "Un mensaje desde mi corazón")}</div>
        ${
          el.backImage
            ? `<div class="heart3d-back-photo"><img src="${esc(el.backImage)}" alt="Recuerdo" /></div>`
            : ""
        }
        <div class="heart3d-back-msg">${esc(
          el.backMessage ||
            "Gracias por existir y hacer mis días tan especiales. Cada latido lleva tu nombre."
        )}</div>
        <div class="heart3d-back-sign">${esc(el.backSignature || "Siempre tuyo ♥")}</div>
      </div>
    </div>
  `;

  if (!editable) {
    attachSpringTilt(scene, { maxTilt: 12, scale: 1.02 });
    scene.addEventListener("click", (e) => {
      e.stopPropagation();
      const willFlip = !scene.classList.contains("is-flipped");
      scene.classList.toggle("is-flipped");
      if (willFlip) {
        const rect = scene.getBoundingClientRect();
        getParticles().burstHearts3D(rect.left + rect.width / 2, rect.top + rect.height / 2, 24);
      }
    });
  }

  return scene;
}
