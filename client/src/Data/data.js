const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, "") ||
  (import.meta.env.DEV
    ? ""
    : import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, "") ||
      "http://localhost:5500");

function getMediaUrl(path) {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalized}` : normalized;
}

export { API_BASE_URL, getMediaUrl };
