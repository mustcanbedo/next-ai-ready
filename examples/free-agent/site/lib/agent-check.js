import { agentUrl, inspectAgentPage } from "./agent-evidence.js";
import { CheckError } from "./public-url.js";
import { publicPageAgent, readPublicPage } from "./public-page.js";

const failures = {
  invalid_request: [400, "Send JSON containing one public page URL."],
  invalid_url: [400, "Enter a valid public HTTP or HTTPS URL."],
  invalid_address: [400, "The URL or a redirect must resolve to a supported public address."],
  invalid_credentials: [400, "Use a public URL without credentials or signed access parameters."],
  forbidden: [403, "Open the public check page before sending a request."],
  busy: [429, "The checker is busy. Try again shortly."],
  unreachable: [502, "The public page or its domain could not be reached."],
  redirect: [502, "The page hit a redirect loop or exceeded the redirect limit."],
  timeout: [504, "The page or its DNS did not respond in time."],
};

function json(body, status) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}

function fail(code) {
  const [status, error] = failures[code];
  return json({ code, error }, status);
}

function isSameOrigin(request) {
  const origin = request.headers.get("origin");
  const url = new URL(request.url);
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  if (origin === url.origin) return true;
  // Next's loopback server normalizes 127.0.0.1 to localhost in request.url.
  const loopback = "127.0.0.1" + (url.port ? ":" + url.port : "");
  return url.hostname === "localhost" && request.headers.get("host") === loopback &&
    origin === url.protocol + "//" + loopback;
}

async function requestUrl(request) {
  if (!/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "")) return null;
  if (!request.body) return null;

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 4096) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  const input = JSON.parse(text + decoder.decode());
  return typeof input?.url === "string" && Object.keys(input).length === 1 ? input.url : null;
}

export function createAgentCheck({ readPage = readPublicPage, crawler = publicPageAgent } = {}) {
  let active = 0;
  let windowStart = 0;
  let started = 0;

  return async function check(request) {
    if (!isSameOrigin(request)) return fail("forbidden");
    let url;
    try {
      url = await requestUrl(request);
    } catch {
      return fail("invalid_request");
    }
    if (url === null) return fail("invalid_request");

    let submitted;
    try {
      submitted = agentUrl(url);
    } catch (error) {
      if (error instanceof CheckError) return fail(error.code ?? "invalid_url");
      throw error;
    }

    const minute = Math.floor(Date.now() / 60000);
    if (minute !== windowStart) {
      windowStart = minute;
      started = 0;
    }
    if (active >= 4 || started >= 40) return fail("busy");
    active++;
    started++;

    try {
      return json(await inspectAgentPage(submitted, readPage, crawler));
    } catch (error) {
      if (error instanceof CheckError) return fail(error.code ?? "unreachable");
      if (["AbortError", "TimeoutError"].includes(error?.name) || error?.code === "ABORT_ERR") {
        return fail("timeout");
      }
      return fail("unreachable");
    } finally {
      active--;
    }
  };
}
