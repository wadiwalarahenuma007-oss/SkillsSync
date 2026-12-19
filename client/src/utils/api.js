export const PROD_API_URL = "https://skillssync-a4r9.onrender.com";

export const getApiBaseUrl = () => {
  if (import.meta.env.VITE_API_URL) {
    return String(import.meta.env.VITE_API_URL).replace(/\/+$/, "");
  }
  if (
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1")
  ) {
    // Uses Vite dev proxy (/api -> http://localhost:3000)
    return "";
  }
  return PROD_API_URL;
};

export const API_BASE = getApiBaseUrl();

export const apiUrl = (path) => {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE}${cleanPath}`;
};

export const resolveAssetUrl = (path) => {
  if (!path) return "";
  const cleaned = String(path).trim();
  if (cleaned.startsWith("data:") || cleaned.startsWith("blob:")) return cleaned;
  if (cleaned.startsWith("http://localhost:3000/")) {
    const rel = cleaned.slice("http://localhost:3000".length);
    return `${API_BASE}${rel}`;
  }
  if (cleaned.startsWith("http://") || cleaned.startsWith("https://")) return cleaned;
  const clean = cleaned.startsWith("/") ? cleaned : `/${cleaned}`;
  return `${API_BASE}${clean}`;
};
