/**
 * Main SPA Entry Point & Client-Side Router for Lumina Adviento.
 */

import { api } from "./api.js?v=2.5.0";
import { mountAuthView, mountDashboardView, mountStudioView } from "./studio.js?v=2.5.0";
import { mountPublicViewer } from "./viewer.js?v=2.5.0";

const appEl = document.getElementById("app");
const toastContainer = document.getElementById("toast-container");

let currentUser = null;
let currentCleanup = null;

export function toast(message, isError = false) {
  const el = document.createElement("div");
  el.className = `toast${isError ? " error" : ""}`;
  el.textContent = message;
  toastContainer.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transform = "translateY(8px)";
    el.style.transition = "all 0.25s ease";
    setTimeout(() => el.remove(), 260);
  }, 3400);
}

function navigate(path) {
  if (window.location.pathname !== path) {
    window.history.pushState({}, "", path);
  }
  route();
}

async function handleLogout() {
  try {
    await api.logout();
  } catch {}
  currentUser = null;
  toast("Sesión cerrada.");
  navigate("/");
}

async function route() {
  if (typeof currentCleanup === "function") {
    currentCleanup();
    currentCleanup = null;
  }

  const path = window.location.pathname;

  // Public gift view: /c/:slug
  const publicMatch = path.match(/^\/c\/([^/]+)\/?$/);
  if (publicMatch) {
    const slug = decodeURIComponent(publicMatch[1]);
    currentCleanup = await mountPublicViewer({
      root: appEl,
      slug,
      toast,
      onNavigate: navigate,
    });
    return;
  }

  // Ensure auth state is loaded
  if (currentUser === null) {
    try {
      const me = await api.me();
      currentUser = me.user || false;
    } catch {
      currentUser = false;
    }
  }

  if (!currentUser) {
    mountAuthView({
      root: appEl,
      toast,
      onAuthSuccess: (user) => {
        currentUser = user;
        navigate("/");
      },
    });
    return;
  }

  // Creator studio: /studio/:id
  const studioMatch = path.match(/^\/studio\/(\d+)\/?$/);
  if (studioMatch) {
    const calId = Number(studioMatch[1]);
    currentCleanup = await mountStudioView({
      root: appEl,
      calendarId: calId,
      user: currentUser,
      onNavigate: navigate,
      toast,
    });
    return;
  }

  // Dashboard
  await mountDashboardView({
    root: appEl,
    user: currentUser,
    onNavigate: navigate,
    onLogout: handleLogout,
    toast,
  });
}

window.addEventListener("popstate", route);
route();
