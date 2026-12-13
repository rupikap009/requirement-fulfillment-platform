const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();
const configuredApiHost = import.meta.env.VITE_API_HOST?.trim();
const apiHostUrl = configuredApiHost
  ? `${/^https?:\/\//i.test(configuredApiHost) ? "" : "https://"}${configuredApiHost}`
  : null;
const apiBase = (
  configuredApiUrl ||
  (apiHostUrl
    ? `${apiHostUrl.replace(/\/+$/, "")}/api/v1`
    : import.meta.env.PROD
      ? "https://assemble-api.onrender.com/api/v1"
      : "http://localhost:8000/api/v1")
).replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  let response: Response;
  try {
    response = await fetch(`${apiBase}${path}`, {
      ...init,
      headers,
      credentials: "include",
    });
  } catch {
    throw new ApiError("The Assemble API could not be reached. Check the deployment status and try again.", 0);
  }
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => null) as { detail?: string } | null;
  if (!response.ok) {
    const message = typeof body?.detail === "string" ? body.detail : `Request failed (${response.status}).`;
    if (
      response.status === 401 &&
      !["/auth/me", "/auth/login", "/auth/register"].includes(path.split("?")[0])
    ) {
      window.dispatchEvent(new CustomEvent("assemble:session-expired"));
    }
    throw new ApiError(message, response.status);
  }
  return body as T;
}

export const json = (value: unknown) => JSON.stringify(value);
