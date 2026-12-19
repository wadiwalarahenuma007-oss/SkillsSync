import axios from "axios";
import { apiUrl } from "./api";

const client = axios.create({
  withCredentials: true,
});

export function getErrorMessage(err, fallback = "Something went wrong. Please try again.") {
  return err?.response?.data?.message || err?.message || fallback;
}

export async function downloadProtectedFile(endpointPath, suggestedName = "document.pdf") {
  const url = endpointPath.startsWith("http") ? endpointPath : apiUrl(endpointPath);
  const res = await client.get(url, { responseType: "blob" });
  const blobUrl = window.URL.createObjectURL(res.data);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.setAttribute("download", suggestedName);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1500);
}

export async function viewProtectedFile(endpointPath) {
  const url = endpointPath.startsWith("http") ? endpointPath : apiUrl(endpointPath);
  const res = await client.get(url, { responseType: "blob" });
  const blobUrl = window.URL.createObjectURL(res.data);
  window.open(blobUrl, "_blank", "noopener,noreferrer");
  setTimeout(() => window.URL.revokeObjectURL(blobUrl), 60000);
}

export function formatDateShort(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function statusBadgeClass(status) {
  switch (String(status || "").toLowerCase()) {
    case "active":
    case "offered":
    case "selected":
    case "completed":
    case "verified":
      return "badge-green";
    case "shortlisted":
    case "upcoming":
    case "rescheduled":
      return "badge-cyan";
    case "interview":
    case "review":
      return "badge-primary";
    case "draft":
    case "pending":
      return "badge-yellow";
    case "rejected":
    case "closed":
    case "cancelled":
      return "badge-red";
    default:
      return "badge-gray";
  }
}

export function formatStatusLabel(status) {
  const s = String(status || "").trim();
  if (!s) return "—";
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export { client as apiClient };
