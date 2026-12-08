// Next matches header conditions with anchored regular expressions. Select
// clear preferences only, leaving competing fractional weights to HTML.
const markdown = "[Tt][Ee][Xx][Tt]/[Mm][Aa][Rr][Kk][Dd][Oo][Ww][Nn]";
const html = "[Tt][Ee][Xx][Tt]/[Hh][Tt][Mm][Ll]";
const ows = "[ \\t]*";
const quoted = '"(?:[^"\\\\]|\\\\.)*"';
const token = "[a-zA-Z0-9!#$%&'*+.^_`|~-]+";
const parameters = `(?:${ows};${ows}(?![qQ]${ows}=)${token}${ows}=${ows}(?:${quoted}|${token}))*`;
const member = `(?:[^,"]|${quoted})*`;
const maximum = "1(?:\\.0{0,3})?";
const positive = `(?:${maximum}|0\\.(?:[1-9][0-9]{0,2}|0[1-9][0-9]?|00[1-9]))`;
const zero = "0(?:\\.0{0,3})?";

function range(type: string, weight: string, optional = false): string {
  const parameter = `${ows};${ows}[qQ]${ows}=${ows}${weight}${parameters}`;
  return `(?:${member},)*${ows}${type}${parameters}(?:${parameter})${optional ? "?" : ""}${ows}(?:,${member})*`;
}

export const explicitMarkdownRange = range(markdown, "[^,;]+", true);
export const explicitHtmlRange = range(html, "[^,;]+", true);
export const rootMarkdownAccept = [
  { has: [range(markdown, positive, true)], missing: [explicitHtmlRange] },
  { has: [range(markdown, maximum, true), range(html, "0(?:\\.[0-9]{0,3})?")], missing: [range(html, maximum, true)] },
  { has: [range(markdown, positive, true), range(html, zero)], missing: [range(html, positive, true)] },
].map(({ has, missing }) => ({ has, missing: [...missing, range(markdown, zero)] }));
