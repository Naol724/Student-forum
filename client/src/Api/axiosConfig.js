import axios from "axios";

const DEFAULT_PROD_API = "https://evangadi-forum-77ig.onrender.com/api";

// Dev: Vite proxy (/api). Prod: Vercel env VITE_API_URL, else known Render URL.
const API_URL =
  import.meta.env.VITE_API_URL?.replace(/\/$/, "") ||
  (import.meta.env.DEV ? "/api" : DEFAULT_PROD_API);

const axiosBase = axios.create({
  baseURL: API_URL,
  timeout: 45000,
});

export default axiosBase;
