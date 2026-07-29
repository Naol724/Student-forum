import axios from "axios";

const axiosBase = axios.create({
  baseURL: "http://localhost:5500/api",
  // baseURL: "https://eva-forum.naol.online",
});

export default axiosBase;
