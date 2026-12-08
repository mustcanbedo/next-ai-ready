import { Resolver } from "node:dns/promises";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList, isIPv4 } from "node:net";
import { CheckError, publicUrl } from "./public-url.js";

export const publicPageAgent = "IndexTriage";

const MAX_BYTES = 1024 * 1024;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const nonPublic = new BlockList();
for (const [prefix, length] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3],
]) {
  nonPublic.addSubnet(prefix, length);
}

async function resolveSystem(hostname, signal) {
  const resolver = new Resolver({ timeout: 2000, tries: 1 });
  const cancel = () => resolver.cancel();
  signal.throwIfAborted();
  signal.addEventListener("abort", cancel, { once: true });
  try {
    return await resolver.resolve4(hostname);
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

async function resolveOverHttps(hostname, signal) {
  const url = new URL("https://dns.google/resolve");
  url.searchParams.set("name", hostname);
  url.searchParams.set("type", "A");
  url.searchParams.set("edns_client_subnet", "0.0.0.0/0");
  const response = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(3500)]),
  });
  if (!response.ok) throw new Error("DNS request failed");
  const answer = await response.json();
  return answer.Status === 0 && !answer.TC
    ? (answer.Answer ?? []).filter(({ type }) => type === 1).map(({ data }) => data)
    : [];
}

async function resolvePublicAddress(hostname, signal) {
  let addresses;
  try {
    addresses = await (process.env.INDEX_TRIAGE_DNS === "google"
      ? resolveOverHttps(hostname, signal)
      : resolveSystem(hostname, signal));
  } catch (error) {
    signal.throwIfAborted();
    const code = error?.name === "TimeoutError" || error?.code === "ETIMEOUT" ? "timeout" : "unreachable";
    throw new CheckError("This domain did not resolve to a reachable public IPv4 address.", code);
  }
  const message = "Only destinations with public IPv4 addresses can be checked.";
  if (!addresses.length) throw new CheckError(message, "unreachable");
  if (addresses.some((address) => !isIPv4(address) || nonPublic.check(address))) {
    throw new CheckError(message, "invalid_address");
  }
  return addresses[0];
}

function get(url, address, signal) {
  const request = url.protocol === "https:" ? httpsRequest : httpRequest;
  return new Promise((resolve, reject) => {
    const req = request(url, {
      method: "GET",
      agent: false,
      family: 4,
      autoSelectFamily: false,
      signal,
      // Use the checked address for this connection while preserving Host and TLS SNI.
      lookup: (_hostname, _options, callback) => callback(null, address, 4),
      headers: {
        "User-Agent": publicPageAgent + "/0.1 (public page diagnostics)",
        "Accept": "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.1",
        "Accept-Encoding": "identity",
      },
    }, async (response) => {
      const result = {
        status: response.statusCode,
        headers: response.headers,
        robotsHeaders: response.headersDistinct["x-robots-tag"] ?? [],
        body: Buffer.alloc(0),
        truncated: false,
      };
      if (REDIRECTS.has(result.status) && result.headers.location) {
        resolve(result);
        response.destroy();
        return;
      }
      if (result.headers["content-encoding"] && result.headers["content-encoding"] !== "identity") {
        resolve({ ...result, unreadableBody: true });
        response.destroy();
        return;
      }
      try {
        const chunks = [];
        let size = 0;
        for await (const chunk of response) {
          const remaining = MAX_BYTES - size;
          if (chunk.length > remaining) {
            chunks.push(chunk.subarray(0, remaining));
            result.truncated = true;
            break;
          }
          size += chunk.length;
          chunks.push(chunk);
        }
        resolve({ ...result, body: Buffer.concat(chunks) });
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
    req.end();
  });
}

export async function readPublicPage(input, signal, { beforeFetch } = {}) {
  const redirects = [];
  const visited = new Set();
  let url = publicUrl(input);
  while (true) {
    if (visited.has(url.href)) throw new CheckError("The page has a redirect loop.", "redirect");
    visited.add(url.href);
    const address = await resolvePublicAddress(url.hostname, signal);
    if (beforeFetch) await beforeFetch(url, redirects.length);
    const response = await get(url, address, signal);
    if (!REDIRECTS.has(response.status) || !response.headers.location) {
      return { ...response, finalUrl: url.href, redirects };
    }
    if (redirects.length >= 4) throw new CheckError("The page exceeded four redirects.", "redirect");
    let next;
    try {
      next = publicUrl(new URL(response.headers.location, url).href);
    } catch (error) {
      const code = error?.code === "invalid_credentials" ? "invalid_credentials" : "invalid_address";
      throw new CheckError("A redirect points outside the supported public web.", code);
    }
    redirects.push({ from: url.href, to: next.href, status: response.status });
    url = next;
  }
}
