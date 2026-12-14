/** @param {string} title */
export function wikiTitleKey(title) {
  return title.replaceAll("_", " ").replace(/\s+/g, " ").trim();
}

/** @param {string} title */
export function fileTitleKey(title) {
  return wikiTitleKey(title).toLowerCase();
}

/** @param {string} pathname @returns {string | undefined} */
export function perArticleTitle(pathname) {
  const parts = pathname.split("/");
  const index = parts.indexOf("per-article");
  // per-article/{project}/{access}/{agent}/{title}/daily/{start}/{end}
  const raw = index === -1 ? undefined : parts[index + 4];
  if (!raw) return undefined;
  try {
    return decodeURIComponent(raw);
  } catch {
    return undefined;
  }
}
