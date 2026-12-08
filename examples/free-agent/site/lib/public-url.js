export class CheckError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

export function publicUrl(input) {
  if (typeof input !== "string" || input.trim().length === 0 || input.length > 2048) {
    throw new CheckError("Enter a public page URL.");
  }
  const value = input.trim();
  let url;
  try {
    url = new URL(/^[\w+.-]+:\/\//.test(value) ? value : "https://" + value);
  } catch {
    throw new CheckError("Enter a valid public page URL.");
  }
  const labels = url.hostname.split(".");
  const validDomain = labels.length >= 2 &&
    labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)) &&
    !["localhost", "local", "internal", "test", "invalid", "onion"].includes(labels.at(-1));
  const message = "Use a public HTTP or HTTPS domain on its standard port.";
  if (url.username || url.password) throw new CheckError(message, "invalid_credentials");
  if (!["http:", "https:"].includes(url.protocol) || url.port ||
      url.hostname.length > 253 || !validDomain || /^\d+$/.test(labels.at(-1))) {
    throw new CheckError(message, "invalid_address");
  }
  url.hash = "";
  return url;
}
