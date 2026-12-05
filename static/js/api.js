/**
 * API client wrapper for Lumina Adviento backend.
 */

async function request(url, options = {}) {
  const opts = {
    credentials: "same-origin",
    headers: { ...(options.headers || {}) },
    ...options,
  };
  if (opts.body && !(opts.body instanceof FormData) && typeof opts.body === "object") {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(opts.body);
  }
  const res = await fetch(url, opts);
  const contentType = res.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await res.json() : await res.text();
  if (!res.ok) {
    const msg = (data && data.error) || `Error ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

const tzHeader = () => ({ "X-Timezone-Offset": String(new Date().getTimezoneOffset()) });

export const api = {
  // Auth
  me: () => request("/api/auth/me"),
  register: (payload) => request("/api/auth/register", { method: "POST", body: payload }),
  login: (payload) => request("/api/auth/login", { method: "POST", body: payload }),
  logout: () => request("/api/auth/logout", { method: "POST" }),

  // Calendars
  listCalendars: () => request("/api/calendars"),
  createCalendar: (payload) => request("/api/calendars", { method: "POST", body: payload }),
  getCalendar: (id) => request(`/api/calendars/${id}`),
  updateCalendar: (id, payload, opts = {}) =>
    request(`/api/calendars/${id}`, { method: "PUT", body: payload, ...opts }),
  syncCalendar: (id, payload, opts = {}) =>
    request(`/api/calendars/${id}/sync`, { method: "PUT", body: payload, ...opts }),
  deleteCalendar: (id) => request(`/api/calendars/${id}`, { method: "DELETE" }),
  resetProgress: (id) => request(`/api/calendars/${id}/reset-progress`, { method: "POST" }),

  // Days
  updateDay: (calId, dayNum, payload, opts = {}) =>
    request(`/api/calendars/${calId}/days/${dayNum}`, { method: "PUT", body: payload, ...opts }),

  // Media
  listMedia: () => request("/api/media"),
  uploadMedia: (file, { calendarId = null, kind = null } = {}) => {
    const fd = new FormData();
    if (calendarId) fd.append("calendarId", String(calendarId));
    if (kind) fd.append("kind", kind);
    fd.append("file", file);
    return request("/api/media/upload", { method: "POST", body: fd });
  },
  deleteMedia: (id) => request(`/api/media/${id}`, { method: "DELETE" }),

  // GIPHY & KLIPY GIFs / Stickers
  gifsStatus: () => request("/api/gifs/status"),
  searchGifs: ({ q = "", provider = "all", kind = "gifs", page = 1, limit = 20, giphyKey = "", klipyKey = "" } = {}) => {
    const qs = new URLSearchParams({
      q,
      provider,
      kind,
      page: String(page),
      limit: String(limit),
    });
    const headers = {};
    if (giphyKey) headers["X-Giphy-Key"] = giphyKey;
    if (klipyKey) headers["X-Klipy-Key"] = klipyKey;
    return request(`/api/gifs/search?${qs.toString()}`, { headers });
  },
  resolveGifUrl: (url) => request("/api/gifs/resolve", { method: "POST", body: { url } }),

  // Public / Recipient view
  getPublicCalendar: (slug, pin = "") =>
    request(`/api/public/${encodeURIComponent(slug)}`, {
      headers: { ...tzHeader(), ...(pin ? { "X-Calendar-Pin": pin } : {}) },
    }),
  openPublicDay: (slug, dayNum, pin = "") =>
    request(`/api/public/${encodeURIComponent(slug)}/days/${dayNum}/open`, {
      method: "POST",
      headers: { ...tzHeader(), ...(pin ? { "X-Calendar-Pin": pin } : {}) },
    }),
  reactPublicDay: (slug, dayNum, payload, pin = "") =>
    request(`/api/public/${encodeURIComponent(slug)}/days/${dayNum}/react`, {
      method: "POST",
      headers: { ...tzHeader(), ...(pin ? { "X-Calendar-Pin": pin } : {}) },
      body: payload,
    }),
  redeemPublicCoupon: (slug, dayNum, couponId, pin = "") =>
    request(`/api/public/${encodeURIComponent(slug)}/days/${dayNum}/redeem`, {
      method: "POST",
      headers: { ...tzHeader(), ...(pin ? { "X-Calendar-Pin": pin } : {}) },
      body: { couponId },
    }),
  interactPublicDay: (slug, dayNum, payload, pin = "") =>
    request(`/api/public/${encodeURIComponent(slug)}/days/${dayNum}/interact`, {
      method: "POST",
      headers: { ...tzHeader(), ...(pin ? { "X-Calendar-Pin": pin } : {}) },
      body: payload,
    }),
};
