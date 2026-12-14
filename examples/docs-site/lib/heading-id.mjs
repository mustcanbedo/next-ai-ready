// Shared by the HTML renderer and the docs-only graph finalizer.
export function headingId(text) {
  return text.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, "-").replace(/(^-|-$)/g, "");
}
