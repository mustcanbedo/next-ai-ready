import { inspectResponse, readRobots } from "./inspect.js";
import { CheckError, publicUrl } from "./public-url.js";

class RobotsEvidence extends Error {
  constructor(url, redirectCount, robots, status) {
    super("The crawler policy prevented a page request.");
    this.url = url;
    this.redirectCount = redirectCount;
    this.robots = robots;
    this.status = status;
  }
}

const credentialQuery = /^(?:auth|authorization|authorizationcode|token|accesstoken|idtoken|refreshtoken|apikey|key|secret|clientsecret|password|passwd|session|sessionid|jwt|sig|signature|oauth.*|xamz.*|xgoog.*)$/;

function requireAnonymous(url) {
  for (const name of url.searchParams.keys()) {
    if (credentialQuery.test(name.toLowerCase().replace(/[^a-z0-9]/g, ""))) {
      throw new CheckError("Use a public URL without credentials or signed access parameters.", "invalid_credentials");
    }
  }
}

export function agentUrl(input) {
  const url = publicUrl(input);
  requireAnonymous(url);
  return url;
}

function htmlSignal(content, observed) {
  if (observed) return "observed";
  return content?.html && !content.truncated ? "not_observed" : "unknown";
}

export async function inspectAgentPage(submitted, readPage, crawler, signal = AbortSignal.timeout(12000)) {
  const policies = new Map();
  let robotsStatus = null;

  const readPolicy = (url, policySignal) => readPage(url, policySignal, { beforeFetch: requireAnonymous });
  async function authorize(url, redirectCount) {
    requireAnonymous(url);
    if (!policies.has(url.origin)) {
      const policySignal = AbortSignal.any([signal, AbortSignal.timeout(3500)]);
      policies.set(url.origin, await readRobots(url, policySignal, readPolicy, { requirePlainText: true }));
      signal.throwIfAborted();
    }
    const policy = policies.get(url.origin);
    robotsStatus = policy.status;
    const allowed = policy.isAllowed(url.href, crawler);
    if (allowed !== true) {
      throw new RobotsEvidence(url, redirectCount, allowed === false ? "disallowed" : "unknown", robotsStatus);
    }
  }

  let page;
  let finalUrl;
  let redirectCount;
  let robots = "allowed";
  try {
    page = await readPage(submitted.href, signal, { beforeFetch: authorize });
    finalUrl = new URL(page.finalUrl);
    redirectCount = page.redirects.length;
  } catch (error) {
    if (!(error instanceof RobotsEvidence)) throw error;
    finalUrl = error.url;
    redirectCount = error.redirectCount;
    robots = error.robots;
    robotsStatus = error.status;
  }
  const content = page && inspectResponse(page, { includeDeclarations: true });

  return {
    checkedAt: new Date().toISOString(),
    submittedUrl: submitted.origin,
    finalUrl: finalUrl.origin,
    signals: {
      httpStatus: page?.status ?? null,
      redirectCount,
      robots,
      robotsStatus,
      html: content?.html ? "observed" : content?.type && !page.unreadableBody ? "not_observed" : "unknown",
      visibleText: htmlSignal(content, content?.textCount > 0),
      title: htmlSignal(content, Boolean(content?.title)),
      heading: htmlSignal(content, Boolean(content?.heading)),
      truncated: content?.truncated ?? false,
      declarations: content?.declarations ?? [],
      declarationSources: content?.declarationSources ?? {},
    },
  };
}
