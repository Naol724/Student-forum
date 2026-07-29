import axios from "axios";

const API_URL =
  import.meta.env.VITE_API_URL?.replace(/\/$/, "") ||
  "http://localhost:5500/api";

const axiosBase = axios.create({
  baseURL: API_URL,
});

export default axiosBase;
