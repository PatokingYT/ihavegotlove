/**
 * Crisp White Minimal Bento Dashboard (envys.lol vibe in pure White!) +
 * Ultra-Customizable Global Studio + Canva Day Editor Shell.
 */

import { api } from "./api.js?v=2.2.0";
import { DayCanvasEditor, escapeHtml } from "./canvasEditor.js?v=2.2.0";
import { closeRgbPicker, openRgbPicker } from "./rgbPicker.js?v=2.2.0";
import {
  CURSOR_TRAIL_OPTIONS,
  DOOR_STYLES,
  EFFECT_OPTIONS,
  FONT_OPTIONS,
  GIFT_ANIMATION_OPTIONS,
  QUICK_TEXT_COLORS,
  ROMANTIC_THEMES,
  TITLE_EFFECT_OPTIONS,
} from "./themes.js?v=2.2.0";
import { applyCalendarTheme, mountPublicViewer } from "./viewer.js?v=2.2.0";

export const APP_VERSION = "v2.2.0";

function openCreditsModal(toast) {
  document.getElementById("credits-modal-overlay")?.remove();
  const wrap = document.createElement("div");
  wrap.id = "credits-modal-overlay";
  wrap.className = "modal-backdrop";
  wrap.innerHTML = `
    <div class="modal-panel" style="max-width:440px; text-align:center; padding:32px 26px">
      <div style="display:flex; justify-content:flex-end; margin-bottom:4px">
        <button type="button" class="btn btn-glass btn-sm" id="close-credits-btn">✕</button>
      </div>
      <div class="bento-banner-avatar" style="margin:0 auto 14px; width:62px; height:62px; font-size:1.5rem">♥</div>
      <h2 style="margin:0 0 6px; font-family:var(--font-display); font-size:1.75rem; color:#111114">ihavegotlove</h2>
      <div style="display:inline-flex; align-items:center; gap:6px; padding:4px 12px; border-radius:999px; background:#f4f4f6; border:1px solid var(--ui-border); font-size:0.78rem; font-weight:700; color:#111114; margin-bottom:20px">
        <span>Versión actual</span>
        <span style="color:#e11d48">${APP_VERSION}</span>
      </div>

      <div style="padding:16px; border-radius:16px; background:#fafafa; border:1px solid var(--ui-border); margin-bottom:18px; text-align:left">
        <div style="font-size:0.72rem; font-weight:700; text-transform:uppercase; letter-spacing:0.06em; color:var(--ui-muted); margin-bottom:6px">
          Creado por
        </div>
        <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap">
          <div>
            <strong style="font-size:1.05rem; color:#111114">@ihavegotlag</strong>
            <div style="font-size:0.78rem; color:var(--ui-muted)">en Instagram</div>
          </div>
          <a href="https://instagram.com/ihavegotlag" target="_blank" rel="noopener noreferrer" class="btn btn-rose btn-sm">
            📸 Instagram ↗
          </a>
        </div>
      </div>

      <div style="font-size:0.76rem; color:var(--ui-muted); line-height:1.6; margin-bottom:16px">
        Incluye: Editor Canva · Quizzes de pareja · Puzzles 3D de foto · Animaciones 3D de regalos · Selector RGB · Encriptación AES y enlaces privados.
      </div>

      <button type="button" class="btn btn-primary btn-sm" id="copy-ig-btn" style="width:100%">
        ❐ Copiar @ihavegotlag
      </button>
    </div>
  `;
  document.body.appendChild(wrap);
  const close = () => wrap.remove();
  wrap.querySelector("#close-credits-btn")?.addEventListener("click", close);
  wrap.addEventListener("click", (e) => {
    if (e.target === wrap) close();
  });
  wrap.querySelector("#copy-ig-btn")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText("@ihavegotlag");
      toast?.("¡@ihavegotlag copiado! 📸");
    } catch {
      toast?.("@ihavegotlag en Instagram");
    }
  });
}

function formatShortDate(ts) {
  if (!ts) return "Hoy";
  return new Date(ts * 1000).toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/* ==========================================================================
   1. Authentication View (Crisp White Minimal Split)
   ========================================================================== */

export function mountAuthView({ root, onAuthSuccess, toast }) {
  let mode = "login";

  function render(errorMsg = "") {
    applyCalendarTheme(
      {
        colors: ROMANTIC_THEMES[0].colors,
        displayFont: "Playfair Display",
        bodyFont: "Plus Jakarta Sans",
        effectType: "snow",
        effectIntensity: 32,
        cursorTrail: "sparkles",
      },
      { isAppChrome: true }
    );

    root.innerHTML = `
      <div class="auth-shell">
        <div class="auth-hero">
          <div class="brand-pill">✦ ihavegotlove ✦</div>
          <h1>Crea un calendario de adviento <em>vivo e inolvidable</em> para tu novia</h1>
          <p>
            Estética minimalista, animaciones ultra-fluidas en 3D, texto máquina de escribir,
            fondos con video o foto, y un editor estilo Canva para cada día con canciones, notas de voz y cupones.
          </p>
          <div class="feature-chips">
            <div class="feature-chip">
              <span class="icon">🎨</span>
              <div><strong>Editor tipo Canva</strong><span>Arrastra, rota, cambia colores de texto, fotos polaroid y stickers.</span></div>
            </div>
            <div class="feature-chip">
              <span class="icon">✨</span>
              <div><strong>Animaciones Vivas 3D</strong><span>Tarjetas con tilt al cursor, efecto máquina de escribir y destellos.</span></div>
            </div>
            <div class="feature-chip">
              <span class="icon">🎵</span>
              <div><strong>Canciones & Voz</strong><span>Vinilo interactivo MP3, Spotify/YouTube y grabadora de micrófono.</span></div>
            </div>
            <div class="feature-chip">
              <span class="icon">🤍</span>
              <div><strong>100% Customizable</strong><span>Fuentes, colores de texto, video de fondo, portada y PIN secreto.</span></div>
            </div>
          </div>
        </div>

        <div class="auth-card">
          <div class="auth-tabs">
            <button type="button" class="auth-tab ${mode === "login" ? "active" : ""}" id="tab-login">Iniciar Sesión</button>
            <button type="button" class="auth-tab ${mode === "register" ? "active" : ""}" id="tab-register">Crear Cuenta</button>
          </div>

          ${errorMsg ? `<div class="auth-error">${escapeHtml(errorMsg)}</div>` : ""}

          <form id="auth-form">
            <div class="field">
              <label>Nombre de usuario</label>
              <input class="input" id="auth-username" required autocomplete="username" placeholder="ej. juan" />
            </div>

            ${
              mode === "register"
                ? `
              <div class="field">
                <label>Tu nombre (para dedicatorias)</label>
                <input class="input" id="auth-display" required placeholder="ej. Juan" />
              </div>
            `
                : ""
            }

            <div class="field">
              <label>Contraseña</label>
              <input class="input" id="auth-password" type="password" required autocomplete="${
                mode === "login" ? "current-password" : "new-password"
              }" placeholder="Mínimo 6 caracteres" />
            </div>

            ${
              mode === "register"
                ? `
              <div class="field">
                <label>Confirmar contraseña</label>
                <input class="input" id="auth-password2" type="password" required placeholder="Repite tu contraseña" />
              </div>
            `
                : ""
            }

            <button type="submit" class="btn btn-primary" style="width:100%; margin-top:8px; padding:12px">
              ${mode === "login" ? "Entrar a mi Studio →" : "Crear cuenta gratis →"}
            </button>
          </form>
          <div style="margin-top:16px; text-align:center">
            <button type="button" id="auth-credits-btn" style="border:none; background:transparent; color:var(--ui-muted); font-size:0.78rem; cursor:pointer; font-family:inherit">
              ✦ Créditos · ${APP_VERSION} · @ihavegotlag
            </button>
          </div>
        </div>
      </div>
    `;

    root.querySelector("#auth-credits-btn")?.addEventListener("click", () => openCreditsModal(toast));

    root.querySelector("#tab-login").addEventListener("click", () => {
      mode = "login";
      render();
    });
    root.querySelector("#tab-register").addEventListener("click", () => {
      mode = "register";
      render();
    });

    root.querySelector("#auth-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const username = root.querySelector("#auth-username").value.trim();
      const password = root.querySelector("#auth-password").value;

      try {
        if (mode === "register") {
          const displayName = root.querySelector("#auth-display").value.trim();
          const password2 = root.querySelector("#auth-password2").value;
          if (password !== password2) {
            render("Las contraseñas no coinciden.");
            return;
          }
          const res = await api.register({ username, displayName, password });
          toast(`¡Bienvenido, ${res.user.display_name}! Cuenta creada ✨`);
          onAuthSuccess(res.user);
        } else {
          const res = await api.login({ username, password });
          toast(`¡Hola de nuevo, ${res.user.display_name}! ✨`);
          onAuthSuccess(res.user);
        }
      } catch (err) {
        render(err.message);
      }
    });
  }

  render();
}

/* ==========================================================================
   2. White Bento Dashboard ("Resumen" & "Mis Calendarios" — envys.lol vibe!)
   ========================================================================== */

export async function mountDashboardView({ root, user, onNavigate, onLogout, toast }) {
  applyCalendarTheme(
    {
      colors: ROMANTIC_THEMES[0].colors,
      displayFont: "Playfair Display",
      bodyFont: "Plus Jakarta Sans",
      effectType: "none",
      effectIntensity: 0,
      cursorTrail: "none",
    },
    { isAppChrome: true }
  );

  let calendars = [];
  let activeNav = "overview"; // overview | calendars

  async function refresh() {
    root.innerHTML = `<div style="min-height:100vh; display:grid; place-items:center; color:var(--ui-muted)">Cargando tu panel...</div>`;
    try {
      const res = await api.listCalendars();
      calendars = res.calendars || [];
      render();
    } catch (err) {
      toast(err.message, true);
    }
  }

  function render() {
    const primaryCal = calendars[0] || null;
    const totalOpened = calendars.reduce((s, c) => s + (c.opened_count || 0), 0);
    const totalReactions = calendars.reduce((s, c) => s + (c.reactions_count || 0), 0);
    const totalDaysConfigured = primaryCal ? primaryCal.settings?.totalDays || 24 : 24;
    const primaryShareUrl = primaryCal ? `${window.location.origin}/c/${primaryCal.slug}` : "";

    // Completion checklist based on primary calendar
    const checks = [
      { label: "Crea tu cuenta en ihavegotlove", done: true, action: null },
      { label: "Crea tu primer calendario de adviento", done: Boolean(primaryCal), action: "create" },
      {
        label: "Personaliza textos de entrada y tipografía",
        done: Boolean(primaryCal && primaryCal.settings?.introTitle),
        action: primaryCal ? `studio:${primaryCal.id}:intro` : "create",
      },
      {
        label: "Agrega música de fondo o video/foto",
        done: Boolean(
          primaryCal &&
            (primaryCal.settings?.bgMusicUrl ||
              primaryCal.settings?.customBgImage ||
              primaryCal.settings?.customBgVideo)
        ),
        action: primaryCal ? `studio:${primaryCal.id}:share` : "create",
      },
      {
        label: "Comparte el enlace con tu novia",
        done: totalOpened > 0,
        action: primaryCal ? "copy-primary" : "create",
      },
    ];
    const doneCount = checks.filter((c) => c.done).length;
    const pct = Math.round((doneCount / checks.length) * 100);
    const circumference = 2 * Math.PI * 22;
    const dashOffset = circumference * (1 - pct / 100);

    root.innerHTML = `
      <div class="bento-app">
        <aside class="bento-sidebar">
          <div class="bento-brand" id="sb-brand">
            <span class="bento-brand-dot">♥</span>
            <span>ihavegotlove</span>
          </div>

          <div class="bento-nav-group">
            <button type="button" class="bento-nav-item ${activeNav === "overview" ? "active" : ""}" data-nav="overview">
              <span>⌂</span><span>Resumen</span>
            </button>
            <button type="button" class="bento-nav-item ${activeNav === "calendars" ? "active" : ""}" data-nav="calendars">
              <span>🗓️</span><span>Mis Calendarios</span>
            </button>
            ${
              primaryCal
                ? `
              <button type="button" class="bento-nav-item" id="sb-open-studio">
                <span>✎</span><span>Personalizar</span>
              </button>
            `
                : ""
            }
          </div>

          <div class="bento-nav-label">CREAR</div>
          <div class="bento-nav-group">
            <button type="button" class="bento-nav-item" id="sb-new-cal">
              <span>＋</span><span>Nuevo calendario</span>
            </button>
            <button type="button" class="bento-nav-item" id="sb-credits">
              <span>✦</span><span>Créditos <small style="opacity:0.65">(${APP_VERSION})</small></span>
            </button>
          </div>

          <div class="bento-sidebar-footer">
            ${
              primaryCal
                ? `
              <button type="button" class="btn btn-glass btn-sm" style="width:100%; justify-content:flex-start" id="sb-view-page">
                ↗ Mi página
              </button>
              <button type="button" class="btn btn-glass btn-sm" style="width:100%; justify-content:flex-start" id="sb-copy-link">
                🔗 Comparte tu calendario
              </button>
            `
                : ""
            }
            <div class="bento-user-box">
              <div class="bento-avatar">${escapeHtml((user.display_name || "U").slice(0, 1).toUpperCase())}</div>
              <div style="min-width:0; flex:1">
                <div style="font-size:0.83rem; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis">${escapeHtml(
                  user.display_name
                )}</div>
                <div style="font-size:0.72rem; color:var(--ui-muted)">@${escapeHtml(user.username)}</div>
              </div>
              <button type="button" class="btn btn-glass btn-sm" id="logout-btn" title="Cerrar sesión" style="padding:5px 8px">⏻</button>
            </div>
          </div>
        </aside>

        <main class="bento-main anim-enter">
          <div class="bento-page-header">
            <h1>${activeNav === "overview" ? "Resumen" : "Mis Calendarios"}</h1>
            <p>Un vistazo a tu cuenta y a tus calendarios de adviento personalizados.</p>
          </div>

          <!-- Top Profile / Active Calendar Banner (envys.lol style in white!) -->
          <div class="bento-card bento-profile-banner">
            <div class="bento-banner-left">
              <div class="bento-banner-avatar">${escapeHtml((user.display_name || "L").slice(0, 1).toUpperCase())}</div>
              <div>
                <div style="font-size:0.78rem; color:var(--ui-muted); margin-bottom:2px">Hola de nuevo 👋</div>
                <div style="font-size:1.3rem; font-weight:700; letter-spacing:-0.02em; color:#111114">
                  ${escapeHtml(primaryCal ? primaryCal.title : user.display_name)}
                </div>
                <div style="font-size:0.78rem; color:var(--ui-muted)">
                  ${
                    primaryCal
                      ? `${escapeHtml(window.location.host)}/c/${escapeHtml(primaryCal.slug)}`
                      : "Crea tu primer calendario para obtener tu enlace mágico"
                  }
                </div>
              </div>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap">
              ${
                primaryCal
                  ? `
                <button type="button" class="btn btn-glass btn-sm" id="banner-copy">❐ Copiar link</button>
                <button type="button" class="btn btn-glass btn-sm" id="banner-edit">🎨 Abrir Studio</button>
                <button type="button" class="btn btn-primary btn-sm" id="banner-view">↗ Ver calendario</button>
              `
                  : `<button type="button" class="btn btn-primary" id="banner-create">＋ Crear mi calendario</button>`
              }
            </div>
          </div>

          ${
            activeNav === "overview"
              ? `
            <!-- 4 Crisp KPI Cards -->
            <div class="bento-kpi-grid">
              <div class="bento-card">
                <div class="bento-kpi-top"><span>Calendarios</span><span class="bento-kpi-icon">🗓️</span></div>
                <div class="bento-kpi-val">${calendars.length}</div>
                <div class="bento-kpi-sub">Total creados en tu cuenta</div>
              </div>
              <div class="bento-card">
                <div class="bento-kpi-top"><span>Puertas abiertas</span><span class="bento-kpi-icon">🔓</span></div>
                <div class="bento-kpi-val">${totalOpened}</div>
                <div class="bento-kpi-sub">De ${totalDaysConfigured} sorpresas</div>
              </div>
              <div class="bento-card">
                <div class="bento-kpi-top"><span>Reacciones de amor</span><span class="bento-kpi-icon">💌</span></div>
                <div class="bento-kpi-val">${totalReactions}</div>
                <div class="bento-kpi-sub">Respuestas de tu novia</div>
              </div>
              <div class="bento-card">
                <div class="bento-kpi-top"><span>Miembro desde</span><span class="bento-kpi-icon">📅</span></div>
                <div class="bento-kpi-val" style="font-size:1.3rem; padding-top:6px">${formatShortDate(
                  user.created_at
                )}</div>
                <div class="bento-kpi-sub">@${escapeHtml(user.username)}</div>
              </div>
            </div>

            <!-- Middle Bento Split: Calendars Preview + Completion Ring -->
            <div class="bento-mid-grid">
              <div class="bento-card" style="display:flex; flex-direction:column; justify-content:space-between">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px">
                  <strong style="font-size:0.95rem">Tus calendarios activos</strong>
                  <button type="button" class="btn btn-glass btn-sm" id="mid-new-btn">＋ Nuevo</button>
                </div>
                ${
                  calendars.length === 0
                    ? `
                  <div style="text-align:center; padding:36px 12px; color:var(--ui-muted)">
                    <div style="font-size:2rem; margin-bottom:8px">🎁</div>
                    <strong style="display:block; color:#111114; margin-bottom:4px">Todavía no creaste un calendario</strong>
                    <span style="font-size:0.84rem">Haz clic en «Nuevo» para diseñar tu regalo con Canva y animaciones 3D.</span>
                  </div>
                `
                    : `
                  <div style="display:flex; flex-direction:column; gap:10px">
                    ${calendars
                      .slice(0, 4)
                      .map((c) => {
                        const col = c.settings?.colors || ROMANTIC_THEMES[0].colors;
                        return `
                        <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; padding:12px 14px; border:1px solid var(--ui-border); border-radius:12px; background:#fafafa">
                          <div style="display:flex; align-items:center; gap:12px; min-width:0">
                            <span style="width:36px; height:36px; border-radius:10px; background:${escapeHtml(
                              col.bgSecondary || "#f0f0f5"
                            )}; border:1px solid var(--ui-border); display:grid; place-items:center; font-size:1rem">🎁</span>
                            <div style="min-width:0">
                              <div style="font-weight:700; font-size:0.9rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis">${escapeHtml(
                                c.title
                              )}</div>
                              <div style="font-size:0.75rem; color:var(--ui-muted)">Para ${escapeHtml(
                                c.settings?.recipientName || "Mi Amor"
                              )} · ${c.settings?.totalDays || 24} días · ${c.opened_count || 0} abiertos</div>
                            </div>
                          </div>
                          <div style="display:flex; gap:6px; flex-shrink:0">
                            <button type="button" class="btn btn-primary btn-sm" data-edit="${c.id}">Editar</button>
                            <button type="button" class="btn btn-glass btn-sm" data-open="${escapeHtml(c.slug)}">↗</button>
                          </div>
                        </div>
                      `;
                      })
                      .join("")}
                  </div>
                `
                }
              </div>

              <div class="bento-card">
                <div class="ring-header">
                  <div class="ring-wrap">
                    <svg viewBox="0 0 54 54">
                      <circle cx="27" cy="27" r="22" fill="none" stroke="#ececf0" stroke-width="4.5"></circle>
                      <circle cx="27" cy="27" r="22" fill="none" stroke="#111114" stroke-width="4.5" stroke-linecap="round"
                        stroke-dasharray="${circumference.toFixed(1)}" stroke-dashoffset="${dashOffset.toFixed(1)}"></circle>
                    </svg>
                    <div class="ring-text">${pct}%</div>
                  </div>
                  <div>
                    <strong style="display:block; font-size:0.95rem">Completa tu regalo</strong>
                    <span style="font-size:0.78rem; color:var(--ui-muted)">Haz que cada detalle se sienta vivo y mágico.</span>
                  </div>
                </div>
                <div class="checklist-items">
                  ${checks
                    .map(
                      (ch) => `
                    <div class="checklist-row" data-check-action="${escapeHtml(ch.action || "")}">
                      <div style="display:flex; align-items:center; gap:9px">
                        <span class="check-dot ${ch.done ? "done" : ""}">${ch.done ? "✓" : ""}</span>
                        <span>${escapeHtml(ch.label)}</span>
                      </div>
                      <span style="color:#a1a1aa">→</span>
                    </div>
                  `
                    )
                    .join("")}
                </div>
              </div>
            </div>

            <!-- Accesos rápidos -->
            <div style="font-weight:700; font-size:0.95rem; margin-bottom:12px">Accesos rápidos</div>
            <div class="quick-access-grid">
              <div class="bento-card interactive" id="qa-canva">
                <div class="bento-kpi-icon" style="margin-bottom:10px">🎨</div>
                <strong style="display:block; font-size:0.92rem; margin-bottom:3px">Editor Canva por Día</strong>
                <span style="font-size:0.78rem; color:var(--ui-muted)">Fotos, canciones MP3, notas de voz y colores</span>
              </div>
              <div class="bento-card interactive" id="qa-appearance">
                <div class="bento-kpi-icon" style="margin-bottom:10px">✨</div>
                <strong style="display:block; font-size:0.92rem; margin-bottom:3px">Apariencia y Animaciones</strong>
                <span style="font-size:0.78rem; color:var(--ui-muted)">Colores de texto, fuentes, 3D tilt y video de fondo</span>
              </div>
              <div class="bento-card interactive" id="qa-intro">
                <div class="bento-kpi-icon" style="margin-bottom:10px">💌</div>
                <strong style="display:block; font-size:0.92rem; margin-bottom:3px">Pantalla de Entrada</strong>
                <span style="font-size:0.78rem; color:var(--ui-muted)">Texto máquina de escribir y bienvenida</span>
              </div>
            </div>
          `
              : `
            <div style="display:flex; justify-content:flex-end; margin-bottom:16px">
              <button type="button" class="btn btn-primary" id="list-new-btn">＋ Crear Nuevo Calendario</button>
            </div>
            <div class="calendar-cards-grid">
              ${calendars
                .map((c) => {
                  const col = c.settings?.colors || ROMANTIC_THEMES[0].colors;
                  const shareUrl = `${window.location.origin}/c/${c.slug}`;
                  return `
                  <article class="cal-card">
                    <div class="cal-card-banner" style="background:linear-gradient(135deg, ${escapeHtml(
                      col.bgPrimary || "#fafafa"
                    )}, ${escapeHtml(col.bgSecondary || "#f0f0f5")})">
                      <span style="font-size:0.72rem; color:${escapeHtml(
                        col.accentSecondary || "#e11d48"
                      )}; font-weight:700; letter-spacing:0.06em; text-transform:uppercase">
                        Para ${escapeHtml(c.settings?.recipientName || "Mi Amor")}
                      </span>
                      <h3 style="margin:0; font-family:'${escapeHtml(
                        c.settings?.displayFont || "Playfair Display"
                      )}', serif; font-size:1.3rem; color:${escapeHtml(col.titleColor || col.textPrimary || "#111114")}">
                        ${escapeHtml(c.title)}
                      </h3>
                    </div>
                    <div class="cal-card-body">
                      <div class="cal-card-meta">
                        <span>📅 ${c.settings?.totalDays || 24} días</span>
                        <span>🔓 ${c.opened_count || 0} abiertos</span>
                        <span>💖 ${c.reactions_count || 0} reacciones</span>
                      </div>
                      <div class="cal-card-actions">
                        <button type="button" class="btn btn-primary btn-sm" data-edit="${c.id}">🎨 Studio</button>
                        <button type="button" class="btn btn-glass btn-sm" data-open="${escapeHtml(c.slug)}">↗ Ver</button>
                        <button type="button" class="btn btn-glass btn-sm" data-copy="${escapeHtml(shareUrl)}">🔗 Link</button>
                        <button type="button" class="btn btn-danger btn-sm" data-del="${c.id}" title="Eliminar">🗑</button>
                      </div>
                    </div>
                  </article>
                `;
                })
                .join("")}
            </div>
          `
          }
        </main>
      </div>
      <div id="create-modal-root"></div>
    `;

    // Wire Sidebar & Banner
    root.querySelectorAll("[data-nav]").forEach((b) => {
      b.addEventListener("click", () => {
        activeNav = b.dataset.nav;
        render();
      });
    });
    root.querySelector("#logout-btn").addEventListener("click", onLogout);
    root.querySelector("#sb-new-cal")?.addEventListener("click", openCreateModal);
    root.querySelector("#sb-credits")?.addEventListener("click", () => openCreditsModal(toast));
    root.querySelector("#banner-create")?.addEventListener("click", openCreateModal);
    root.querySelector("#mid-new-btn")?.addEventListener("click", openCreateModal);
    root.querySelector("#list-new-btn")?.addEventListener("click", openCreateModal);

    const copyPrimary = async () => {
      if (!primaryShareUrl) return;
      try {
        await navigator.clipboard.writeText(primaryShareUrl);
        toast("¡Enlace copiado! Compártelo con tu novia 💌");
      } catch {
        toast(primaryShareUrl);
      }
    };

    root.querySelector("#sb-open-studio")?.addEventListener("click", () => onNavigate(`/studio/${primaryCal.id}`));
    root.querySelector("#sb-view-page")?.addEventListener("click", () => onNavigate(`/c/${primaryCal.slug}`));
    root.querySelector("#sb-copy-link")?.addEventListener("click", copyPrimary);
    root.querySelector("#banner-copy")?.addEventListener("click", copyPrimary);
    root.querySelector("#banner-edit")?.addEventListener("click", () => onNavigate(`/studio/${primaryCal.id}`));
    root.querySelector("#banner-view")?.addEventListener("click", () => onNavigate(`/c/${primaryCal.slug}`));

    root.querySelector("#qa-canva")?.addEventListener("click", () => {
      if (primaryCal) onNavigate(`/studio/${primaryCal.id}`);
      else openCreateModal();
    });
    root.querySelector("#qa-appearance")?.addEventListener("click", () => {
      if (primaryCal) {
        sessionStorage.setItem("lumina_init_tab", "fonts");
        onNavigate(`/studio/${primaryCal.id}`);
      } else openCreateModal();
    });
    root.querySelector("#qa-intro")?.addEventListener("click", () => {
      if (primaryCal) {
        sessionStorage.setItem("lumina_init_tab", "intro");
        onNavigate(`/studio/${primaryCal.id}`);
      } else openCreateModal();
    });

    root.querySelectorAll("[data-check-action]").forEach((row) => {
      row.addEventListener("click", () => {
        const act = row.dataset.checkAction;
        if (!act) return;
        if (act === "create") openCreateModal();
        else if (act === "copy-primary") copyPrimary();
        else if (act.startsWith("studio:")) {
          const [, id, tab] = act.split(":");
          sessionStorage.setItem("lumina_init_tab", tab);
          onNavigate(`/studio/${id}`);
        }
      });
    });

    root.querySelectorAll("[data-edit]").forEach((b) => {
      b.addEventListener("click", () => onNavigate(`/studio/${b.dataset.edit}`));
    });
    root.querySelectorAll("[data-open]").forEach((b) => {
      b.addEventListener("click", () => onNavigate(`/c/${b.dataset.open}`));
    });
    root.querySelectorAll("[data-copy]").forEach((b) => {
      b.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(b.dataset.copy);
          toast("¡Enlace copiado! 💌");
        } catch {
          toast(b.dataset.copy);
        }
      });
    });
    root.querySelectorAll("[data-del]").forEach((b) => {
      b.addEventListener("click", async () => {
        if (!confirm("¿Seguro que deseas eliminar este calendario y todos sus días?")) return;
        try {
          await api.deleteCalendar(b.dataset.del);
          toast("Calendario eliminado.");
          refresh();
        } catch (err) {
          toast(err.message, true);
        }
      });
    });
  }

  function openCreateModal() {
    const mount = root.querySelector("#create-modal-root");
    let chosenTheme = ROMANTIC_THEMES[0];

    mount.innerHTML = `
      <div class="modal-backdrop" id="create-backdrop">
        <div class="modal-panel" style="max-width:540px">
          <div class="modal-header">
            <h2>✨ Crear Nuevo Calendario</h2>
            <button type="button" class="btn btn-glass btn-sm" id="close-create">✕</button>
          </div>
          <form id="create-cal-form">
            <div class="field">
              <label>Título del Calendario</label>
              <input class="input" id="nc-title" required value="24 Días Contigo" placeholder="ej. Nuestro Adviento" />
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px">
              <div class="field">
                <label>Nombre de tu novia</label>
                <input class="input" id="nc-recipient" required placeholder="ej. Sofía" />
              </div>
              <div class="field">
                <label>Tu nombre</label>
                <input class="input" id="nc-sender" required value="${escapeHtml(user.display_name)}" />
              </div>
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px">
              <div class="field">
                <label>Contraseña del enlace 🔒</label>
                <input class="input" id="nc-pin" required minlength="3" placeholder="ej. teamo14" />
              </div>
              <div class="field">
                <label>Pista para ella (opcional)</label>
                <input class="input" id="nc-pin-hint" placeholder="ej. Nuestra fecha" />
              </div>
            </div>
            <div class="field">
              <label>Cantidad de días</label>
              <select class="select" id="nc-days">
                <option value="24" selected>24 días (Adviento clásico)</option>
                <option value="25">25 días (Hasta Navidad)</option>
                <option value="12">12 días (Edición corta)</option>
                <option value="7">7 días (Semana especial)</option>
              </select>
            </div>
            <div class="field">
              <label>Tema inicial (100% personalizable después)</label>
              <div class="theme-grid" id="nc-themes">
                ${ROMANTIC_THEMES.slice(0, 4)
                  .map(
                    (t, i) => `
                  <button type="button" class="theme-card ${i === 0 ? "active" : ""}" data-theme-idx="${i}">
                    <div class="theme-dots">
                      <span style="background:${t.colors.bgPrimary}"></span>
                      <span style="background:${t.colors.accent}"></span>
                      <span style="background:${t.colors.accentSecondary}"></span>
                    </div>
                    <div>
                      <strong style="display:block; font-size:0.85rem">${escapeHtml(t.name)}</strong>
                      <span style="font-size:0.73rem; color:var(--ui-muted)">${escapeHtml(t.description)}</span>
                    </div>
                  </button>`
                  )
                  .join("")}
              </div>
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%; padding:12px">
              Crear y abrir en Studio Canva →
            </button>
          </form>
        </div>
      </div>
    `;

    mount.querySelector("#close-create").addEventListener("click", () => (mount.innerHTML = ""));
    mount.querySelector("#create-backdrop").addEventListener("click", (e) => {
      if (e.target.id === "create-backdrop") mount.innerHTML = "";
    });
    mount.querySelectorAll("[data-theme-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        chosenTheme = ROMANTIC_THEMES[Number(btn.dataset.themeIdx)];
        mount.querySelectorAll("[data-theme-idx]").forEach((x) => x.classList.remove("active"));
        btn.classList.add("active");
      });
    });

    mount.querySelector("#create-cal-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await api.createCalendar({
          title: mount.querySelector("#nc-title").value.trim(),
          recipientName: mount.querySelector("#nc-recipient").value.trim(),
          senderName: mount.querySelector("#nc-sender").value.trim(),
          pinCode: mount.querySelector("#nc-pin").value.trim(),
          pinHint: mount.querySelector("#nc-pin-hint").value.trim(),
          totalDays: Number(mount.querySelector("#nc-days").value),
          themeId: chosenTheme.id,
          colors: chosenTheme.colors,
        });
        toast("¡Calendario creado! Bienvenido al Studio 🎨");
        onNavigate(`/studio/${res.calendar.id}`);
      } catch (err) {
        toast(err.message, true);
      }
    });
  }

  await refresh();
}

/* ==========================================================================
   3. Creator Studio View (White Minimal Customizer + Canva Day Editor)
   ========================================================================== */

export async function mountStudioView({ root, calendarId, user, onNavigate, toast }) {
  let calendar = null;
  let days = [];
  let mediaLibrary = [];

  let studioMode = "overview"; // overview | day | preview
  let globalTab = sessionStorage.getItem("lumina_init_tab") || "intro";
  sessionStorage.removeItem("lumina_init_tab");
  let activeDayNum = 1;
  let dayEditor = null;
  let previewCleanup = null;

  // Rock-solid independent auto-save & version-guarded state (no lost edits!)
  let settingsDirty = false;
  let settingsVersion = 0;
  let settingsSaveTimer = null;
  let settingsSaving = false;
  const dirtyDays = new Set();
  const dayVersions = new Map();
  const daySaveTimers = new Map();

  const onPageHide = () => {
    if (settingsDirty || dirtyDays.size > 0) {
      saveAllDirty({ keepalive: true });
    }
  };
  const onBeforeUnload = (e) => {
    if (settingsDirty || dirtyDays.size > 0) {
      saveAllDirty({ keepalive: true });
      e.preventDefault();
      e.returnValue = "";
    }
  };
  window.addEventListener("pagehide", onPageHide);
  window.addEventListener("beforeunload", onBeforeUnload);

  const cleanup = () => {
    closeRgbPicker();
    window.removeEventListener("pagehide", onPageHide);
    window.removeEventListener("beforeunload", onBeforeUnload);
    if (settingsSaveTimer) clearTimeout(settingsSaveTimer);
    daySaveTimers.forEach((t) => clearTimeout(t));
    daySaveTimers.clear();
    if (dayEditor) {
      dayEditor.destroy();
      dayEditor = null;
    }
    if (previewCleanup) {
      previewCleanup();
      previewCleanup = null;
    }
  };

  root.innerHTML = `<div style="min-height:100vh; display:grid; place-items:center; color:var(--ui-muted)">Cargando Studio Canva...</div>`;

  try {
    const [calRes, mediaRes] = await Promise.all([api.getCalendar(calendarId), api.listMedia()]);
    calendar = calRes.calendar;
    days = calRes.days;
    mediaLibrary = mediaRes.media || [];
    // Ensure new color keys exist for older saved calendars
    calendar.settings.colors = {
      bgPrimary: "#fafafa",
      bgSecondary: "#f0f0f5",
      surface: "#ffffff",
      accent: "#111111",
      accentSecondary: "#e11d48",
      titleColor: calendar.settings.colors?.textPrimary || "#111114",
      textPrimary: "#18181b",
      textMuted: "#71717a",
      ...(calendar.settings.colors || {}),
    };
  } catch (err) {
    toast(err.message, true);
    onNavigate("/");
    return cleanup;
  }

  function updateSaveBadge(customText = null, isBusy = false) {
    const badge = root.querySelector("#save-badge");
    if (!badge) return;
    if (customText) {
      badge.textContent = customText;
      badge.classList.toggle("saving", isBusy);
      return;
    }
    if (settingsSaving) {
      badge.textContent = "⏳ Guardando...";
      badge.classList.add("saving");
    } else if (settingsDirty || dirtyDays.size > 0) {
      badge.textContent = "● Sin guardar...";
      badge.classList.add("saving");
    } else {
      badge.textContent = "✓ Todo guardado";
      badge.classList.remove("saving");
    }
  }

  function scheduleSettingsSave() {
    settingsDirty = true;
    settingsVersion++;
    updateSaveBadge();
    if (settingsSaveTimer) clearTimeout(settingsSaveTimer);
    settingsSaveTimer = setTimeout(() => saveSettingsNow(), 550);
  }

  async function saveSettingsNow({ keepalive = false, force = false } = {}) {
    if (settingsSaveTimer) {
      clearTimeout(settingsSaveTimer);
      settingsSaveTimer = null;
    }
    if (!settingsDirty && !force) return true;
    const versionAtStart = settingsVersion;
    const payload = {
      title: calendar.settings.title,
      settings: JSON.parse(JSON.stringify(calendar.settings)),
    };
    settingsSaving = true;
    updateSaveBadge("⏳ Guardando...", true);
    try {
      const res = await api.updateCalendar(calendar.id, payload, { keepalive });
      // NEVER clobber newer local edits made while the PUT request was in flight!
      if (settingsVersion === versionAtStart) {
        calendar.title = res.calendar.title;
        settingsDirty = false;
      } else {
        // Newer edits happened during save — immediately schedule another save!
        settingsSaveTimer = setTimeout(() => saveSettingsNow(), 250);
      }
      if (days.length !== calendar.settings.totalDays) {
        const refreshed = await api.getCalendar(calendar.id);
        // Preserve any locally edited dirty days when refreshing day count
        const existingMap = new Map(days.map((d) => [d.day_number, d]));
        days = refreshed.days.map((rd) => (dirtyDays.has(rd.day_number) ? existingMap.get(rd.day_number) || rd : rd));
        if (studioMode === "overview") renderOverviewCenter();
      }
      settingsSaving = false;
      updateSaveBadge();
      return true;
    } catch (err) {
      settingsSaving = false;
      settingsDirty = true;
      updateSaveBadge("⚠️ Error al guardar", true);
      if (!keepalive) toast(`Error al guardar configuración: ${err.message}`, true);
      return false;
    }
  }

  function scheduleDaySave(dayNum) {
    dirtyDays.add(dayNum);
    dayVersions.set(dayNum, (dayVersions.get(dayNum) || 0) + 1);
    updateSaveBadge();
    const prev = daySaveTimers.get(dayNum);
    if (prev) clearTimeout(prev);
    daySaveTimers.set(
      dayNum,
      setTimeout(() => saveDayNow(dayNum), 550)
    );
  }

  async function saveDayNow(dayNum, { keepalive = false, force = false } = {}) {
    const prev = daySaveTimers.get(dayNum);
    if (prev) {
      clearTimeout(prev);
      daySaveTimers.delete(dayNum);
    }
    if (!dirtyDays.has(dayNum) && !force) return true;
    const d = days.find((x) => x.day_number === dayNum);
    if (!d) return true;
    const versionAtStart = dayVersions.get(dayNum) || 0;
    const payload = {
      door: JSON.parse(JSON.stringify(d.door)),
      canvas: JSON.parse(JSON.stringify(d.canvas)),
    };
    updateSaveBadge("⏳ Guardando día...", true);
    try {
      await api.updateDay(calendar.id, dayNum, payload, { keepalive });
      if ((dayVersions.get(dayNum) || 0) === versionAtStart) {
        dirtyDays.delete(dayNum);
      } else {
        daySaveTimers.set(dayNum, setTimeout(() => saveDayNow(dayNum), 250));
      }
      updateSaveBadge();
      return true;
    } catch (err) {
      dirtyDays.add(dayNum);
      updateSaveBadge("⚠️ Error al guardar", true);
      if (!keepalive) toast(`Error al guardar Día ${dayNum}: ${err.message}`, true);
      return false;
    }
  }

  async function saveAllDirty({ keepalive = false, forceActive = false } = {}) {
    const tasks = [];
    if (settingsDirty || forceActive) {
      tasks.push(saveSettingsNow({ keepalive, force: forceActive }));
    }
    const dayNums = new Set(dirtyDays);
    if (forceActive && studioMode === "day") dayNums.add(activeDayNum);
    for (const num of dayNums) {
      tasks.push(saveDayNow(num, { keepalive, force: forceActive }));
    }
    if (tasks.length === 0) return true;
    const results = await Promise.all(tasks);
    return results.every(Boolean);
  }

  async function handleUploadFile(file, kind = null) {
    try {
      toast(`Subiendo ${file.name}...`);
      const res = await api.uploadMedia(file, { calendarId: calendar.id, kind });
      mediaLibrary.unshift(res.media);
      if (dayEditor) dayEditor.setMediaLibrary(mediaLibrary);
      toast(`✓ ${file.name} subido`);
      return res.media;
    } catch (err) {
      toast(err.message || "Error al subir archivo.", true);
      return null;
    }
  }

  async function handleDeleteMedia(id) {
    try {
      await api.deleteMedia(id);
      mediaLibrary = mediaLibrary.filter((m) => m.id !== id);
      if (dayEditor) dayEditor.setMediaLibrary(mediaLibrary);
      toast("Archivo eliminado.");
    } catch (err) {
      toast(err.message, true);
    }
  }

  function renderStudio() {
    if (dayEditor) {
      dayEditor.destroy();
      dayEditor = null;
    }
    if (previewCleanup) {
      previewCleanup();
      previewCleanup = null;
    }

    if (studioMode === "preview") {
      mountPublicViewer({
        root,
        slug: calendar.slug,
        toast,
        onNavigate,
        previewData: {
          calendar: JSON.parse(JSON.stringify(calendar)),
          days: JSON.parse(JSON.stringify(days)),
        },
        onExitPreview: () => {
          studioMode = "overview";
          renderStudio();
        },
      }).then((fn) => {
        previewCleanup = fn;
      });
      return;
    }

    applyCalendarTheme(calendar.settings, { isAppChrome: true });

    root.innerHTML = `
      <div class="studio-shell">
        <header class="studio-topbar">
          <div class="studio-topbar-left">
            <button type="button" class="btn btn-glass btn-sm" id="st-back">← Resumen</button>
            <strong style="font-size:0.95rem; max-width:190px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis">
              ${escapeHtml(calendar.settings.title)}
            </strong>
          </div>

          <div class="studio-topbar-center">
            <div class="studio-mode-tabs">
              <button type="button" class="studio-mode-btn ${studioMode === "overview" ? "active" : ""}" id="mode-overview">
                🗓️ Diseño & Días
              </button>
              <button type="button" class="studio-mode-btn ${studioMode === "day" ? "active" : ""}" id="mode-day">
                🎨 Canva (Día ${activeDayNum})
              </button>
            </div>
            ${
              studioMode === "day"
                ? `
              <div style="display:flex; align-items:center; gap:4px">
                <button type="button" class="btn btn-glass btn-sm" id="prev-day-btn">◀</button>
                <select class="select" id="day-jump-select" style="width:auto; padding:6px 10px; font-size:0.8rem">
                  ${days
                    .map(
                      (d) =>
                        `<option value="${d.day_number}" ${d.day_number === activeDayNum ? "selected" : ""}>Día ${
                          d.day_number
                        } ${d.door?.icon || ""}</option>`
                    )
                    .join("")}
                </select>
                <button type="button" class="btn btn-glass btn-sm" id="next-day-btn">▶</button>
              </div>
            `
                : ""
            }
          </div>

          <div class="studio-topbar-right">
            <span class="save-badge" id="save-badge">✓ Todo guardado</span>
            <button type="button" class="btn btn-glass btn-sm" id="st-credits" title="Créditos y versión">✦ ${APP_VERSION}</button>
            <button type="button" class="btn btn-glass btn-sm" id="st-save">💾 Guardar</button>
            <button type="button" class="btn btn-glass btn-sm" id="st-preview">👁️ Vista Previa</button>
            <button type="button" class="btn btn-primary btn-sm" id="st-share">🔗 Compartir</button>
          </div>
        </header>

        <div class="studio-body" id="studio-body" data-mobile-pane="center">
          <aside class="studio-left" id="studio-left"></aside>
          <main class="studio-center" id="studio-center"></main>
          ${studioMode === "day" ? `<aside class="studio-right" id="studio-right"></aside>` : ""}
        </div>

        <nav class="mobile-studio-bar" id="mobile-studio-bar">
          <button type="button" class="mobile-bar-btn" data-mpane="left">
            <span>${studioMode === "day" ? "✦" : "⚙️"}</span>
            <span>${studioMode === "day" ? "Añadir" : "Personalizar"}</span>
          </button>
          <button type="button" class="mobile-bar-btn active" data-mpane="center">
            <span>${studioMode === "day" ? "🎨" : "🗓️"}</span>
            <span>${studioMode === "day" ? "Lienzo" : "Días"}</span>
          </button>
          ${
            studioMode === "day"
              ? `
            <button type="button" class="mobile-bar-btn" data-mpane="right">
              <span>🎚️</span>
              <span>Propiedades</span>
            </button>
          `
              : ""
          }
        </nav>
      </div>
    `;

    // Mobile pane switcher
    const studioBody = root.querySelector("#studio-body");
    root.querySelectorAll("[data-mpane]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pane = btn.dataset.mpane;
        if (studioBody) studioBody.dataset.mobilePane = pane;
        root.querySelectorAll("[data-mpane]").forEach((x) => x.classList.remove("active"));
        btn.classList.add("active");
        if (pane === "center" && dayEditor) {
          requestAnimationFrame(() => dayEditor.applyZoom());
        }
      });
    });

    root.querySelector("#st-back").addEventListener("click", async () => {
      await saveAllDirty();
      cleanup();
      onNavigate("/");
    });
    root.querySelector("#mode-overview").addEventListener("click", async () => {
      await saveAllDirty();
      studioMode = "overview";
      renderStudio();
    });
    root.querySelector("#mode-day").addEventListener("click", async () => {
      await saveAllDirty();
      studioMode = "day";
      renderStudio();
    });
    root.querySelector("#st-credits")?.addEventListener("click", () => openCreditsModal(toast));
    root.querySelector("#st-save").addEventListener("click", async () => {
      const ok = await saveAllDirty({ forceActive: true });
      if (ok) toast("¡Todos tus cambios fueron guardados! ✓");
    });
    root.querySelector("#st-preview").addEventListener("click", async () => {
      await saveAllDirty({ forceActive: true });
      studioMode = "preview";
      renderStudio();
    });
    root.querySelector("#st-share").addEventListener("click", async () => {
      const url = `${window.location.origin}/c/${calendar.slug}`;
      const pin = calendar.settings.pinCode || "teamo24";
      const text = `💌 ${calendar.settings.title}\nLink: ${url}\n🔒 Contraseña: ${pin}`;
      try {
        await navigator.clipboard.writeText(text);
        toast(`¡Link y contraseña copiados! 🔒 (${pin})`);
      } catch {
        toast(`Link: ${url} · Clave: ${pin}`);
      }
    });

    if (studioMode === "day") {
      root.querySelector("#prev-day-btn")?.addEventListener("click", async () => {
        await saveDayNow(activeDayNum);
        activeDayNum = activeDayNum > 1 ? activeDayNum - 1 : days.length;
        renderStudio();
      });
      root.querySelector("#next-day-btn")?.addEventListener("click", async () => {
        await saveDayNow(activeDayNum);
        activeDayNum = activeDayNum < days.length ? activeDayNum + 1 : 1;
        renderStudio();
      });
      root.querySelector("#day-jump-select")?.addEventListener("change", async (e) => {
        await saveDayNow(activeDayNum);
        activeDayNum = Number(e.target.value);
        renderStudio();
      });

      const dayObj = days.find((d) => d.day_number === activeDayNum) || days[0];
      dayEditor = new DayCanvasEditor({
        leftMount: root.querySelector("#studio-left"),
        stageMount: root.querySelector("#studio-center"),
        rightMount: root.querySelector("#studio-right"),
        day: dayObj,
        calendar,
        mediaLibrary,
        onUploadFile: handleUploadFile,
        onDeleteMedia: handleDeleteMedia,
        onDirtyChange: () => scheduleDaySave(dayObj.day_number),
        toast,
      });
    } else {
      renderGlobalLeftSidebar();
      renderOverviewCenter();
    }
  }

  function renderColorField(key, label, value, includeSwatches = false) {
    const val = value || "#111114";
    return `
      <div class="field">
        <label>${label}</label>
        <div class="color-control-row">
          <button type="button" class="rgb-trigger-btn" data-col-rgb="${key}" data-rgb-label="${escapeHtml(label)}" data-rgb-val="${escapeHtml(val)}">
            <span class="rgb-trigger-dot"><span style="background:${escapeHtml(val)}"></span></span>
            <span class="rgb-trigger-label" style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap">${escapeHtml(val)}</span>
            <span style="margin-left:auto; opacity:0.6; font-size:0.72rem">RGB ▾</span>
          </button>
        </div>
        ${
          includeSwatches
            ? `<div class="quick-swatches">
                ${QUICK_TEXT_COLORS.slice(0, 8)
                  .map(
                    (c) =>
                      `<button type="button" class="quick-swatch" data-col-swatch="${key}" data-val="${c}" style="background:${c}" title="${c}"></button>`
                  )
                  .join("")}
              </div>`
            : ""
        }
      </div>
    `;
  }

  function renderGlobalLeftSidebar() {
    const left = root.querySelector("#studio-left");
    const s = calendar.settings;

    const tabs = [
      { id: "intro", icon: "💌", label: "Entrada" },
      { id: "fonts", icon: "✒️", label: "Fuentes" },
      { id: "doors", icon: "✨", label: "Efectos" },
      { id: "share", icon: "🔒", label: "Acceso" },
    ];

    left.innerHTML = `
      <div class="left-tabs">
        ${tabs
          .map(
            (t) => `
          <button type="button" class="left-tab ${globalTab === t.id ? "active" : ""}" data-gtab="${t.id}">
            <span style="font-size:1.05rem">${t.icon}</span>
            <span>${t.label}</span>
          </button>`
          )
          .join("")}
      </div>
      <div class="studio-pane-scroll" id="global-left-body"></div>
    `;

    left.querySelectorAll("[data-gtab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        globalTab = btn.dataset.gtab;
        renderGlobalLeftSidebar();
      });
    });

    const body = left.querySelector("#global-left-body");

    if (globalTab === "intro") {
      body.innerHTML = `
        <h4 class="section-title">Textos del Calendario</h4>
        <div class="field">
          <label>Título Principal</label>
          <input class="input" id="g-title" value="${escapeHtml(s.title)}" />
        </div>
        <div class="field">
          <label>Subtítulo / Dedicatoria</label>
          <textarea class="textarea" id="g-subtitle">${escapeHtml(s.subtitle || "")}</textarea>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; align-items:end">
          <div class="field">
            <label>Para</label>
            <input class="input" id="g-recipient" value="${escapeHtml(s.recipientName || "")}" />
          </div>
          <div class="field">
            <label>De</label>
            <input class="input" id="g-sender" value="${escapeHtml(s.senderName || "")}" />
          </div>
        </div>
        <div class="field">
          <label>Pie de página</label>
          <input class="input" id="g-footer" value="${escapeHtml(s.footerNote || "")}" />
        </div>

        <hr style="border:none; border-top:1px solid var(--ui-border); margin:16px 0" />

        <h4 class="section-title">Pantalla de Entrada (Animada)</h4>
        <div class="toggle-row">
          <span>Mostrar pantalla de entrada</span>
          <label class="switch">
            <input type="checkbox" id="g-intro-enabled" ${s.introEnabled ? "checked" : ""} />
            <span class="switch-slider"></span>
          </label>
        </div>
        <div class="toggle-row">
          <span>Efecto máquina de escribir</span>
          <label class="switch">
            <input type="checkbox" id="g-intro-tw" ${s.introTypewriter !== false ? "checked" : ""} />
            <span class="switch-slider"></span>
          </label>
        </div>
        <div class="field">
          <label>Frases animadas (1 por línea)</label>
          <textarea class="textarea" id="g-intro-phrases" placeholder="~Para mi persona favorita&#10;~24 días contigo">${escapeHtml(
            s.introPhrases || ""
          )}</textarea>
        </div>
        <div class="field">
          <label>Etiqueta superior</label>
          <input class="input" id="g-intro-badge" value="${escapeHtml(s.introBadge || "")}" />
        </div>
        <div class="field">
          <label>Título de entrada</label>
          <input class="input" id="g-intro-title" value="${escapeHtml(s.introTitle || "")}" />
        </div>
        <div class="field">
          <label>Texto de bienvenida</label>
          <textarea class="textarea" id="g-intro-text">${escapeHtml(s.introText || "")}</textarea>
        </div>
        <div class="field">
          <label>Texto del botón</label>
          <input class="input" id="g-intro-btn" value="${escapeHtml(s.introButtonText || "")}" />
        </div>
        <div class="field">
          <label>Fondo de la pantalla de entrada (Imagen, GIF o Video)</label>
          <div style="display:flex; gap:6px; margin-bottom:6px">
            <label class="btn btn-primary btn-sm" style="flex:1; cursor:pointer">
              🖼️ / 🎬 Subir Imagen, GIF o Video
              <input type="file" id="g-intro-media" accept="image/*,.gif,video/*" style="display:none" />
            </label>
            ${
              s.introBgImage || s.introBgVideo
                ? `<button type="button" class="btn btn-danger btn-sm" id="g-intro-bg-clear">×</button>`
                : ""
            }
          </div>
          ${
            s.introBgVideo
              ? `<small style="color:#e11d48">✓ Video de entrada cargado</small>`
              : s.introBgImage
              ? `<small style="color:#111114">✓ Imagen / GIF de entrada cargado</small>`
              : ""
          }
        </div>
      `;

      const wireText = (id, key) => {
        body.querySelector(id)?.addEventListener("input", (e) => {
          s[key] = e.target.value;
          scheduleSettingsSave();
          renderOverviewCenter();
        });
      };
      wireText("#g-title", "title");
      wireText("#g-subtitle", "subtitle");
      wireText("#g-recipient", "recipientName");
      wireText("#g-sender", "senderName");
      wireText("#g-footer", "footerNote");
      wireText("#g-intro-badge", "introBadge");
      wireText("#g-intro-title", "introTitle");
      wireText("#g-intro-text", "introText");
      wireText("#g-intro-phrases", "introPhrases");
      wireText("#g-intro-btn", "introButtonText");

      body.querySelector("#g-intro-enabled")?.addEventListener("change", (e) => {
        s.introEnabled = e.target.checked;
        scheduleSettingsSave();
      });
      body.querySelector("#g-intro-tw")?.addEventListener("change", (e) => {
        s.introTypewriter = e.target.checked;
        scheduleSettingsSave();
      });
      body.querySelector("#g-intro-media")?.addEventListener("change", async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const isVid = (f.type || "").startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(f.name);
        const up = await handleUploadFile(f, isVid ? "video" : "image");
        if (up) {
          if (isVid) {
            s.introBgVideo = up.url;
            s.introBgImage = "";
          } else {
            s.introBgImage = up.url;
            s.introBgVideo = "";
          }
          scheduleSettingsSave();
          renderGlobalLeftSidebar();
        }
      });
      body.querySelector("#g-intro-bg-clear")?.addEventListener("click", () => {
        s.introBgImage = "";
        s.introBgVideo = "";
        scheduleSettingsSave();
        renderGlobalLeftSidebar();
      });
    } else if (globalTab === "fonts") {
      body.innerHTML = `
        <h4 class="section-title">Tipografías y Efecto de Título</h4>
        <div class="field">
          <label>Fuente de Títulos y Números</label>
          <select class="select" id="g-display-font">
            ${FONT_OPTIONS.map(
              (f) =>
                `<option value="${escapeHtml(f.name)}" ${s.displayFont === f.name ? "selected" : ""}>${escapeHtml(
                  f.label
                )}</option>`
            ).join("")}
          </select>
        </div>
        <div class="field">
          <label>Fuente de Textos y Mensajes</label>
          <select class="select" id="g-body-font">
            ${FONT_OPTIONS.map(
              (f) =>
                `<option value="${escapeHtml(f.name)}" ${s.bodyFont === f.name ? "selected" : ""}>${escapeHtml(
                  f.label
                )}</option>`
            ).join("")}
          </select>
        </div>
        <div class="field">
          <label>Animación del Título</label>
          <select class="select" id="g-title-fx">
            ${TITLE_EFFECT_OPTIONS.map(
              (ef) =>
                `<option value="${ef.id}" ${(s.titleEffect || "glow") === ef.id ? "selected" : ""}>${escapeHtml(
                  ef.name
                )}</option>`
            ).join("")}
          </select>
        </div>
        <div class="field">
          <label>Escala de Títulos (${Math.round((s.titleScale || 1) * 100)}%)</label>
          <input type="range" min="0.8" max="1.35" step="0.05" value="${s.titleScale || 1}" id="g-title-scale" />
        </div>

        <hr style="border:none; border-top:1px solid var(--ui-border); margin:16px 0" />

        <h4 class="section-title">Colores de Texto (En Vivo)</h4>
        ${renderColorField("titleColor", "Color de Títulos", s.colors.titleColor || s.colors.textPrimary, true)}
        ${renderColorField("textPrimary", "Color de Texto Principal", s.colors.textPrimary, true)}
        ${renderColorField("textMuted", "Color de Subtítulos / Detalles", s.colors.textMuted, false)}

        <hr style="border:none; border-top:1px solid var(--ui-border); margin:16px 0" />

        <h4 class="section-title">Fondo del Calendario (Imagen / GIF / Video)</h4>
        <div class="field">
          <div style="display:flex; gap:6px; margin-bottom:6px">
            <label class="btn btn-primary btn-sm" style="flex:1; cursor:pointer">
              🖼️ / 🎬 Subir Imagen, GIF o Video
              <input type="file" id="g-fonts-bg-media" accept="image/*,.gif,video/*" style="display:none" />
            </label>
            ${
              s.customBgImage || s.customBgVideo
                ? `<button type="button" class="btn btn-danger btn-sm" id="g-fonts-bg-clear">×</button>`
                : ""
            }
          </div>
          ${
            s.customBgVideo
              ? `<small style="color:#e11d48">✓ Video de fondo en bucle activo</small>`
              : s.customBgImage
              ? `<small style="color:#111114">✓ Imagen / GIF de fondo activo</small>`
              : `<small style="color:var(--ui-muted)">Soporta PNG, JPG, GIF animado y Video MP4/WebM.</small>`
          }
        </div>
        ${
          s.customBgImage || s.customBgVideo
            ? `
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px">
            <div class="field">
              <label>Blur (${s.bgBlur || 0}px)</label>
              <input type="range" min="0" max="16" value="${s.bgBlur || 0}" id="g-fonts-bg-blur" />
            </div>
            <div class="field">
              <label>Capa (${Math.round((s.bgOverlayOpacity ?? 0.25) * 100)}%)</label>
              <input type="range" min="0" max="0.85" step="0.05" value="${s.bgOverlayOpacity ?? 0.25}" id="g-fonts-bg-overlay" />
            </div>
          </div>
        `
            : ""
        }

        <hr style="border:none; border-top:1px solid var(--ui-border); margin:16px 0" />

        <h4 class="section-title">Colores de Fondo y Acento (RGB)</h4>
        ${renderColorField("bgPrimary", "Fondo 1 (RGB)", s.colors.bgPrimary)}
        ${renderColorField("bgSecondary", "Fondo 2 (RGB)", s.colors.bgSecondary)}
        ${renderColorField("surface", "Tarjetas (RGB)", s.colors.surface)}
        ${renderColorField("accent", "Botón / Acento (RGB)", s.colors.accent)}
        ${renderColorField("accentSecondary", "Acento Secundario (RGB)", s.colors.accentSecondary)}

        <hr style="border:none; border-top:1px solid var(--ui-border); margin:16px 0" />

        <h4 class="section-title">Temas Preestablecidos</h4>
        <div class="theme-grid">
          ${ROMANTIC_THEMES.map(
            (t) => `
            <button type="button" class="theme-card ${s.themeId === t.id ? "active" : ""}" data-apply-theme="${t.id}">
              <div class="theme-dots">
                <span style="background:${t.colors.bgPrimary}"></span>
                <span style="background:${t.colors.accent}"></span>
                <span style="background:${t.colors.accentSecondary}"></span>
              </div>
              <div>
                <strong style="display:block; font-size:0.83rem">${escapeHtml(t.name)}</strong>
                <span style="font-size:0.72rem; color:var(--ui-muted)">${escapeHtml(t.description)}</span>
              </div>
            </button>`
          ).join("")}
        </div>
      `;

      body.querySelector("#g-display-font").addEventListener("change", (e) => {
        s.displayFont = e.target.value;
        applyCalendarTheme(s, { isAppChrome: true });
        scheduleSettingsSave();
        renderOverviewCenter();
      });
      body.querySelector("#g-body-font").addEventListener("change", (e) => {
        s.bodyFont = e.target.value;
        applyCalendarTheme(s, { isAppChrome: true });
        scheduleSettingsSave();
        renderOverviewCenter();
      });
      body.querySelector("#g-title-fx").addEventListener("change", (e) => {
        s.titleEffect = e.target.value;
        scheduleSettingsSave();
        renderOverviewCenter();
      });
      body.querySelector("#g-title-scale").addEventListener("input", (e) => {
        s.titleScale = Number(e.target.value);
        applyCalendarTheme(s, { isAppChrome: true });
        scheduleSettingsSave();
        renderOverviewCenter();
      });

      const updateGlobalColor = (key, val) => {
        s.colors[key] = val;
        const btn = body.querySelector(`[data-col-rgb="${key}"]`);
        if (btn) {
          btn.dataset.rgbVal = val;
          const dot = btn.querySelector(".rgb-trigger-dot span");
          const lbl = btn.querySelector(".rgb-trigger-label");
          if (dot) dot.style.background = val;
          if (lbl) lbl.textContent = val;
        }
        applyCalendarTheme(s, { isAppChrome: true });
        renderOverviewCenter();
        scheduleSettingsSave();
      };

      body.querySelectorAll("[data-col-rgb]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const key = btn.dataset.colRgb;
          openRgbPicker({
            anchorEl: btn,
            initialColor: s.colors[key] || "#111114",
            title: `RGB · ${btn.dataset.rgbLabel || key}`,
            onChange: (css) => updateGlobalColor(key, css),
            onCommit: (css) => updateGlobalColor(key, css),
          });
        });
      });
      body.querySelectorAll("[data-col-swatch]").forEach((btn) => {
        btn.addEventListener("click", () => updateGlobalColor(btn.dataset.colSwatch, btn.dataset.val));
      });

      // Background Image / GIF / Video upload right from Fuentes/Fondo tab
      body.querySelector("#g-fonts-bg-media")?.addEventListener("change", async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const isVid = (f.type || "").startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(f.name);
        const up = await handleUploadFile(f, isVid ? "video" : "image");
        if (up) {
          if (isVid) {
            s.customBgVideo = up.url;
            s.customBgImage = "";
          } else {
            s.customBgImage = up.url;
            s.customBgVideo = "";
          }
          scheduleSettingsSave();
          renderGlobalLeftSidebar();
          renderOverviewCenter();
        }
      });
      body.querySelector("#g-fonts-bg-clear")?.addEventListener("click", () => {
        s.customBgImage = "";
        s.customBgVideo = "";
        scheduleSettingsSave();
        renderGlobalLeftSidebar();
        renderOverviewCenter();
      });
      body.querySelector("#g-fonts-bg-blur")?.addEventListener("input", (e) => {
        s.bgBlur = Number(e.target.value);
        scheduleSettingsSave();
        renderOverviewCenter();
      });
      body.querySelector("#g-fonts-bg-overlay")?.addEventListener("input", (e) => {
        s.bgOverlayOpacity = Number(e.target.value);
        scheduleSettingsSave();
        renderOverviewCenter();
      });

      body.querySelectorAll("[data-apply-theme]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const theme = ROMANTIC_THEMES.find((t) => t.id === btn.dataset.applyTheme);
          if (!theme) return;
          s.themeId = theme.id;
          s.colors = { ...theme.colors };
          s.displayFont = theme.displayFont;
          s.bodyFont = theme.bodyFont;
          s.effectType = theme.effectType;
          s.doorStyle = theme.doorStyle;
          applyCalendarTheme(s, { isAppChrome: true });
          scheduleSettingsSave();
          renderGlobalLeftSidebar();
          renderOverviewCenter();
          toast(`Tema "${theme.name}" aplicado ✨`);
        });
      });
    } else if (globalTab === "doors") {
      body.innerHTML = `
        <h4 class="section-title">Animaciones Vivas 3D</h4>
        <div class="field">
          <label>Animación al abrir cada sorpresa 🎁</label>
          <select class="select" id="g-gift-anim">
            ${GIFT_ANIMATION_OPTIONS.map(
              (ga) =>
                `<option value="${ga.id}" ${(s.giftAnimation || "gift-box-3d") === ga.id ? "selected" : ""}>${escapeHtml(
                  ga.name
                )}</option>`
            ).join("")}
          </select>
        </div>
        <div class="toggle-row">
          <span>Efecto 3D Tilt al mover el mouse</span>
          <label class="switch">
            <input type="checkbox" id="g-tilt3d" ${s.cardTilt3D !== false ? "checked" : ""} />
            <span class="switch-slider"></span>
          </label>
        </div>
        <div class="field">
          <label>Estela mágica del cursor</label>
          <select class="select" id="g-cursor-trail">
            ${CURSOR_TRAIL_OPTIONS.map(
              (ct) =>
                `<option value="${ct.id}" ${(s.cursorTrail || "sparkles") === ct.id ? "selected" : ""}>${escapeHtml(
                  ct.name
                )}</option>`
            ).join("")}
          </select>
        </div>
        <div class="field">
          <label>Partículas ambientales</label>
          <select class="select" id="g-effect">
            ${EFFECT_OPTIONS.map(
              (ef) =>
                `<option value="${ef.id}" ${s.effectType === ef.id ? "selected" : ""}>${escapeHtml(ef.name)}</option>`
            ).join("")}
          </select>
        </div>
        <div class="field">
          <label>Intensidad partículas (${s.effectIntensity ?? 45}%)</label>
          <input type="range" min="0" max="100" value="${s.effectIntensity ?? 45}" id="g-effect-int" />
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px">
          <div class="field">
            <label>Opacidad Cristal (${Math.round((s.cardGlassOpacity ?? 0.78) * 100)}%)</label>
            <input type="range" min="0.25" max="1" step="0.05" value="${s.cardGlassOpacity ?? 0.78}" id="g-glass-op" />
          </div>
          <div class="field">
            <label>Blur Cristal (${s.cardBlur ?? 18}px)</label>
            <input type="range" min="0" max="32" value="${s.cardBlur ?? 18}" id="g-glass-blur" />
          </div>
        </div>

        <hr style="border:none; border-top:1px solid var(--ui-border); margin:16px 0" />

        <h4 class="section-title">Fondo con Imagen, GIF o Video</h4>
        <div class="field">
          <div style="display:flex; gap:6px; margin-bottom:6px">
            <label class="btn btn-primary btn-sm" style="flex:1; cursor:pointer">
              🖼️ / 🎬 Subir Imagen, GIF o Video
              <input type="file" id="g-bg-media-upload" accept="image/*,.gif,video/*" style="display:none" />
            </label>
            ${
              s.customBgImage || s.customBgVideo
                ? `<button type="button" class="btn btn-danger btn-sm" id="g-bg-clear">×</button>`
                : ""
            }
          </div>
          ${
            s.customBgVideo
              ? `<small style="color:#e11d48">✓ Video de fondo en bucle activo</small>`
              : s.customBgImage
              ? `<small style="color:#111114">✓ Imagen / GIF de fondo activo</small>`
              : `<small style="color:var(--ui-muted)">Sube una foto, GIF animado o video MP4/WebM en bucle.</small>`
          }
        </div>
        ${
          s.customBgImage || s.customBgVideo
            ? `
          <div class="field">
            <label>Desenfoque fondo (${s.bgBlur || 0}px)</label>
            <input type="range" min="0" max="16" value="${s.bgBlur || 0}" id="g-bg-blur" />
          </div>
          <div class="field">
            <label>Capa suave sobre fondo (${Math.round((s.bgOverlayOpacity ?? 0.25) * 100)}%)</label>
            <input type="range" min="0" max="0.85" step="0.05" value="${s.bgOverlayOpacity ?? 0.25}" id="g-bg-overlay" />
          </div>
        `
            : ""
        }

        <hr style="border:none; border-top:1px solid var(--ui-border); margin:16px 0" />

        <h4 class="section-title">Puertas y Reglas</h4>
        <div class="field">
          <label>Estilo de las puertas</label>
          <select class="select" id="g-door-style">
            ${DOOR_STYLES.map(
              (ds) =>
                `<option value="${ds.id}" ${s.doorStyle === ds.id ? "selected" : ""}>${escapeHtml(
                  ds.name
                )} — ${escapeHtml(ds.desc)}</option>`
            ).join("")}
          </select>
        </div>
        <div class="field">
          <label>Iniciales del Sello</label>
          <input class="input" id="g-initials" maxlength="10" value="${escapeHtml(s.doorInitials || "♥")}" />
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px">
          <div class="field">
            <label>Total días</label>
            <input type="number" class="input" id="g-total-days" min="1" max="31" value="${s.totalDays || 24}" />
          </div>
          <div class="field">
            <label>Columnas</label>
            <select class="select" id="g-cols">
              ${[3, 4, 5, 6]
                .map((n) => `<option value="${n}" ${(s.columns || 6) === n ? "selected" : ""}>${n} cols</option>`)
                .join("")}
            </select>
          </div>
        </div>
        <div class="toggle-row">
          <span>Desordenar números</span>
          <label class="switch">
            <input type="checkbox" id="g-shuffle" ${s.shuffleDoors ? "checked" : ""} />
            <span class="switch-slider"></span>
          </label>
        </div>
        <div class="field">
          <label>Apertura por fecha</label>
          <select class="select" id="g-unlock-mode">
            <option value="december" ${(s.unlockMode || "december") === "december" ? "selected" : ""}>Bloqueado por fecha real (1–24 de Diciembre)</option>
            <option value="all" ${s.unlockMode === "all" ? "selected" : ""}>Todos desbloqueados (Modo libre)</option>
          </select>
        </div>
        <div class="field">
          <label>Mensaje de día bloqueado</label>
          <textarea class="textarea" id="g-locked-msg">${escapeHtml(s.lockedMessage || "")}</textarea>
        </div>
      `;

      body.querySelector("#g-gift-anim")?.addEventListener("change", (e) => {
        s.giftAnimation = e.target.value;
        scheduleSettingsSave();
      });
      body.querySelector("#g-tilt3d").addEventListener("change", (e) => {
        s.cardTilt3D = e.target.checked;
        scheduleSettingsSave();
      });
      body.querySelector("#g-cursor-trail").addEventListener("change", (e) => {
        s.cursorTrail = e.target.value;
        applyCalendarTheme(s, { isAppChrome: true });
        scheduleSettingsSave();
      });
      body.querySelector("#g-effect").addEventListener("change", (e) => {
        s.effectType = e.target.value;
        applyCalendarTheme(s, { isAppChrome: true });
        scheduleSettingsSave();
      });
      body.querySelector("#g-effect-int").addEventListener("input", (e) => {
        s.effectIntensity = Number(e.target.value);
        applyCalendarTheme(s, { isAppChrome: true });
        scheduleSettingsSave();
      });
      body.querySelector("#g-glass-op").addEventListener("input", (e) => {
        s.cardGlassOpacity = Number(e.target.value);
        applyCalendarTheme(s, { isAppChrome: true });
        scheduleSettingsSave();
      });
      body.querySelector("#g-glass-blur").addEventListener("input", (e) => {
        s.cardBlur = Number(e.target.value);
        applyCalendarTheme(s, { isAppChrome: true });
        scheduleSettingsSave();
      });
      body.querySelector("#g-bg-media-upload")?.addEventListener("change", async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const isVid = (f.type || "").startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(f.name);
        const up = await handleUploadFile(f, isVid ? "video" : "image");
        if (up) {
          if (isVid) {
            s.customBgVideo = up.url;
            s.customBgImage = "";
          } else {
            s.customBgImage = up.url;
            s.customBgVideo = "";
          }
          scheduleSettingsSave();
          renderGlobalLeftSidebar();
          renderOverviewCenter();
        }
      });
      body.querySelector("#g-bg-clear")?.addEventListener("click", () => {
        s.customBgImage = "";
        s.customBgVideo = "";
        scheduleSettingsSave();
        renderGlobalLeftSidebar();
        renderOverviewCenter();
      });
      body.querySelector("#g-bg-blur")?.addEventListener("input", (e) => {
        s.bgBlur = Number(e.target.value);
        scheduleSettingsSave();
      });
      body.querySelector("#g-bg-overlay")?.addEventListener("input", (e) => {
        s.bgOverlayOpacity = Number(e.target.value);
        scheduleSettingsSave();
      });
      body.querySelector("#g-door-style").addEventListener("change", (e) => {
        s.doorStyle = e.target.value;
        scheduleSettingsSave();
      });
      body.querySelector("#g-initials").addEventListener("input", (e) => {
        s.doorInitials = e.target.value;
        scheduleSettingsSave();
      });
      body.querySelector("#g-total-days").addEventListener("change", (e) => {
        s.totalDays = Math.max(1, Math.min(31, Number(e.target.value) || 24));
        settingsDirty = true;
        settingsVersion++;
        saveSettingsNow({ force: true });
      });
      body.querySelector("#g-cols").addEventListener("change", (e) => {
        s.columns = Number(e.target.value);
        scheduleSettingsSave();
      });
      body.querySelector("#g-shuffle").addEventListener("change", (e) => {
        s.shuffleDoors = e.target.checked;
        scheduleSettingsSave();
      });
      body.querySelector("#g-unlock-mode").addEventListener("change", (e) => {
        s.unlockMode = e.target.value;
        scheduleSettingsSave();
      });
      body.querySelector("#g-locked-msg").addEventListener("input", (e) => {
        s.lockedMessage = e.target.value;
        scheduleSettingsSave();
      });
    } else if (globalTab === "share") {
      const shareUrl = `${window.location.origin}/c/${calendar.slug}`;
      body.innerHTML = `
        <h4 class="section-title">Música Ambiental de Fondo</h4>
        <div class="field">
          <label>Canción (MP3 / OGG / M4A)</label>
          <div style="display:flex; gap:6px">
            <label class="btn btn-primary btn-sm" style="flex:1; cursor:pointer">
              🎵 Subir canción de fondo
              <input type="file" id="g-bgm-upload" accept="audio/*" style="display:none" />
            </label>
            ${s.bgMusicUrl ? `<button type="button" class="btn btn-danger btn-sm" id="g-bgm-clear">×</button>` : ""}
          </div>
          ${s.bgMusicUrl ? `<small style="color:#e11d48">✓ Canción cargada</small>` : ""}
        </div>
        <div class="field">
          <label>Nombre visible de la canción</label>
          <input class="input" id="g-bgm-title" value="${escapeHtml(s.bgMusicTitle || "")}" placeholder="ej. Nuestra canción" />
        </div>

        <hr style="border:none; border-top:1px solid var(--ui-border); margin:16px 0" />

        <h4 class="section-title">Contraseña Obligatoria del Enlace 🔒</h4>
        <p style="font-size:0.78rem; color:var(--ui-muted); margin:0 0 12px; line-height:1.45">
          Toda persona que abra el link de este calendario deberá ingresar esta contraseña.
        </p>
        <div class="field">
          <label>Contraseña del enlace (mín. 3 caracteres)</label>
          <input class="input" id="g-pin-code" minlength="3" value="${escapeHtml(s.pinCode || "teamo24")}" placeholder="ej. teamo14" />
        </div>
        <div class="field">
          <label>Pista para ella</label>
          <input class="input" id="g-pin-hint" value="${escapeHtml(s.pinHint || "")}" placeholder="Una fecha o palabra nuestra" />
        </div>

        <hr style="border:none; border-top:1px solid var(--ui-border); margin:16px 0" />

        <h4 class="section-title">Enlace Regalo Protegido</h4>
        <div class="field">
          <input class="input" readonly value="${escapeHtml(shareUrl)}" />
        </div>
        <div style="display:flex; gap:8px; margin-bottom:8px">
          <button type="button" class="btn btn-primary btn-sm" id="g-copy-url" style="flex:1">📋 Copiar Link + Clave</button>
          <a class="btn btn-glass btn-sm" href="${escapeHtml(shareUrl)}" target="_blank">↗ Abrir</a>
        </div>
        <button type="button" class="btn btn-glass btn-sm" id="g-copy-only-url" style="width:100%; margin-bottom:16px">🔗 Copiar solo el link</button>

        <button type="button" class="btn btn-danger btn-sm" id="g-reset-progress" style="width:100%">
          ↺ Reiniciar puertas abiertas
        </button>
      `;

      body.querySelector("#g-bgm-upload")?.addEventListener("change", async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const up = await handleUploadFile(f, "audio");
        if (up) {
          s.bgMusicUrl = up.url;
          if (!s.bgMusicTitle) s.bgMusicTitle = f.name.replace(/\.[^.]+$/, "");
          scheduleSettingsSave();
          renderGlobalLeftSidebar();
        }
      });
      body.querySelector("#g-bgm-clear")?.addEventListener("click", () => {
        s.bgMusicUrl = "";
        s.bgMusicTitle = "";
        scheduleSettingsSave();
        renderGlobalLeftSidebar();
      });
      body.querySelector("#g-bgm-title")?.addEventListener("input", (e) => {
        s.bgMusicTitle = e.target.value;
        scheduleSettingsSave();
      });
      body.querySelector("#g-pin-code")?.addEventListener("input", (e) => {
        s.pinEnabled = true;
        s.pinCode = e.target.value;
        scheduleSettingsSave();
      });
      body.querySelector("#g-pin-hint")?.addEventListener("input", (e) => {
        s.pinHint = e.target.value;
        scheduleSettingsSave();
      });
      body.querySelector("#g-copy-url")?.addEventListener("click", async () => {
        const msg = `💌 ${s.title}\nLink: ${shareUrl}\n🔒 Contraseña: ${s.pinCode || "teamo24"}`;
        try {
          await navigator.clipboard.writeText(msg);
          toast("¡Link y contraseña copiados! 💌");
        } catch {
          toast(msg);
        }
      });
      body.querySelector("#g-copy-only-url")?.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(shareUrl);
          toast("¡Enlace copiado! 🔗");
        } catch {
          toast(shareUrl);
        }
      });
      body.querySelector("#g-reset-progress")?.addEventListener("click", async () => {
        if (!confirm("¿Reiniciar todas las puertas a cerradas y borrar reacciones de prueba?")) return;
        await api.resetProgress(calendar.id);
        days.forEach((d) => {
          d.opened_at = null;
          d.reaction = null;
          d.redeemed_coupons = [];
        });
        renderOverviewCenter();
        toast("Puertas reiniciadas ✓");
      });
    }
  }

  function renderOverviewCenter() {
    const center = root.querySelector("#studio-center");
    if (!center) return;
    const s = calendar.settings;
    const titleFxClass =
      s.titleEffect && s.titleEffect !== "none" ? `title-fx-${s.titleEffect}` : "";

    center.innerHTML = `
      <div class="studio-center-scroll">
        <div style="max-width:960px; margin:0 auto">
          <!-- Live Theme, Font, Text Color & Media Background Preview Card -->
          <div style="position:relative; overflow:hidden; text-align:center; padding:30px 24px; border-radius:20px; background:${
            s.customBgImage && !s.customBgVideo
              ? `url('${escapeHtml(s.customBgImage)}') center/cover no-repeat`
              : `linear-gradient(145deg, ${escapeHtml(s.colors.bgPrimary)}, ${escapeHtml(s.colors.bgSecondary)})`
          }; border:1px solid var(--ui-border); box-shadow:var(--ui-shadow-sm); margin-bottom:24px">
            ${
              s.customBgVideo
                ? `<video src="${escapeHtml(
                    s.customBgVideo
                  )}" autoplay loop muted playsinline style="position:absolute; inset:0; width:100%; height:100%; object-fit:cover; filter:blur(${
                    s.bgBlur || 0
                  }px); z-index:0"></video>`
                : ""
            }
            ${
              s.customBgImage || s.customBgVideo
                ? `<div style="position:absolute; inset:0; background:rgba(15,15,24,${
                    s.bgOverlayOpacity ?? 0.25
                  }); z-index:1"></div>`
                : ""
            }
            <div style="position:relative; z-index:2">
              <div class="brand-pill" style="margin-bottom:10px">✦ Para ${escapeHtml(s.recipientName || "Mi Amor")} ✦</div>
              <h2 class="${titleFxClass}" style="font-family:'${escapeHtml(s.displayFont)}', serif; font-size:calc(2.1rem * ${
      s.titleScale || 1
    }); margin:0 0 8px; color:${escapeHtml(s.colors.titleColor || s.colors.textPrimary)}">${escapeHtml(s.title)}</h2>
              <p style="font-family:'${escapeHtml(s.bodyFont)}', sans-serif; margin:0; color:${escapeHtml(
      s.colors.textMuted
    )}; font-size:0.95rem">${escapeHtml(s.subtitle || "")}</p>
            </div>
          </div>

          <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px">
            <div>
              <h3 style="margin:0; font-size:1.15rem; font-weight:700; color:#111114">Haz clic en cualquier día para diseñarlo en Canva</h3>
              <p style="margin:4px 0 0; font-size:0.84rem; color:var(--ui-muted)">
                Cambia textos, colores, fotos, canciones, notas de voz y stickers con libertad total.
              </p>
            </div>
          </div>

          <div class="studio-days-grid">
            ${days
              .map((d) => {
                const els = d.canvas?.elements || [];
                const imgCount = els.filter((e) => e.type === "image").length;
                const audioCount = els.filter((e) => e.type === "audio" || e.type === "voice" || e.type === "embed").length;
                const couponCount = els.filter((e) => e.type === "coupon").length;
                const quizCount = els.filter((e) => e.type === "quiz").length;
                const puzzleCount = els.filter((e) => e.type === "puzzle").length;
                return `
                <div class="studio-day-tile" data-open-day="${d.day_number}">
                  <div style="display:flex; align-items:center; justify-content:space-between">
                    <span class="studio-day-num">${d.day_number}</span>
                    <span style="font-size:1.3rem">${escapeHtml(d.door?.icon || "💌")}</span>
                  </div>
                  <div style="font-size:0.78rem; color:var(--ui-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis">
                    ${escapeHtml(d.door?.subtitle || "Personalizar día")}
                  </div>
                  <div class="studio-day-badges">
                    <span>✦ ${els.length}</span>
                    ${imgCount ? `<span>📸 ${imgCount}</span>` : ""}
                    ${audioCount ? `<span>🎵 ${audioCount}</span>` : ""}
                    ${quizCount ? `<span>💘 Quiz</span>` : ""}
                    ${puzzleCount ? `<span>🧩 3D</span>` : ""}
                    ${couponCount ? `<span>🎟️ ${couponCount}</span>` : ""}
                    ${d.reaction ? `<span>${escapeHtml(d.reaction.emoji)}</span>` : ""}
                  </div>
                </div>
              `;
              })
              .join("")}
          </div>
        </div>
      </div>
    `;

    center.querySelectorAll("[data-open-day]").forEach((tile) => {
      tile.addEventListener("click", () => {
        activeDayNum = Number(tile.dataset.openDay);
        studioMode = "day";
        renderStudio();
      });
    });
  }

  renderStudio();
  return cleanup;
}
