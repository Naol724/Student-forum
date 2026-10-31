const DEFAULT_PROD_BASE = "https://evangadi-forum-77ig.onrender.com";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, "") ||
  (import.meta.env.DEV
    ? ""
    : import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, "") ||
      DEFAULT_PROD_BASE);

function getMediaUrl(path) {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalized}` : normalized;
}

export { API_BASE_URL, getMediaUrl };
