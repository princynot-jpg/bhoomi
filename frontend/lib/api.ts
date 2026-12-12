export function getApiBaseUrl() {
  const configuredBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim().replace(/\/$/, "");
  if (configuredBaseUrl) return configuredBaseUrl;

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "The account service is not configured for this website. Set NEXT_PUBLIC_API_BASE_URL to the deployed API URL and redeploy the frontend.",
    );
  }

  if (typeof window !== "undefined") {
    return `${window.location.protocol}//${window.location.hostname}:5000`;
  }

  return "http://localhost:5000";
}
