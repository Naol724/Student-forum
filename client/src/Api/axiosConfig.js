import axios from "axios";

// In Vite dev, use same-origin /api (proxied to Express) to avoid CORS "Network Error".
const API_URL =
  import.meta.env.VITE_API_URL?.replace(/\/$/, "") ||
  (import.meta.env.DEV ? "/api" : "http://localhost:5500/api");

const axiosBase = axios.create({
  baseURL: API_URL,
  timeout: 30000,
});

export default axiosBase;
