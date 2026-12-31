const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api";

async function fetchNews(url, signal) {
  const response = await fetch(url, { signal, cache: "no-store" });
  if (!response.ok) throw new Error("News request failed");
  const data = await response.json();
  if (!data.success) throw new Error("News unavailable");
  return data;
}

function request(path, signal) {
  return fetchNews(API_BASE_URL + "/stories" + path, signal);
}

export const getStories = () => request("");
export const searchNews = (keyword, limit = 20, signal) =>
  request("/search?" + new URLSearchParams({ keyword, limit }), signal);

export async function headlines(keyword, category, signal) {
  const query = new URLSearchParams({ keyword, preview: "1" });
  let articles;
  try {
    const timeout = AbortSignal.timeout(5000);
    const previewSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const data = await request("/google-news?" + query, previewSignal);
    articles = data.articles;
  } catch (error) {
    if (signal?.aborted || import.meta.env.DEV) throw error;
    const fallback = await fetchNews("/api/headlines?" + query, signal);
    articles = fallback.articles;
  }
  return articles.map(article => ({
    _id: article.url,
    headline: article.title,
    category: category === "All" ? "General" : category,
    publishedAt: article.publishedAt,
    imageUrl: article.imageUrl,
    imageProvider: article.imageProvider,
    imagePhotographer: article.imagePhotographer,
    imagePhotographerUrl: article.imagePhotographerUrl,
    illustrative: article.illustrative,
    sources: [article],
  }));
}

// Prefer enriched versions of the same article, even in multi-source clusters.
export function mergeStories(details, previews) {
  const photos = new Map();
  for (const preview of previews) {
    if (!preview.imageUrl) continue;
    for (const source of preview.sources) photos.set(source.url, preview);
  }
  const enriched = details.map(story => {
    if (story.imageUrl) return story;
    const match = story.sources.map(source => photos.get(source.url)).find(Boolean);
    if (!match) return story;
    const { imageUrl, imageProvider, illustrative, imagePhotographer, imagePhotographerUrl } = match;
    return { ...story, imageUrl, imageProvider, illustrative, imagePhotographer, imagePhotographerUrl };
  });
  const seen = new Set();
  return [...enriched, ...previews].filter(story => {
    const keys = [story.headline.trim().toLowerCase(), ...story.sources.map(s => s.url).filter(Boolean)];
    if (keys.some(key => seen.has(key))) return false;
    keys.forEach(key => seen.add(key));
    return true;
  }).sort((a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0)).slice(0, 20);
}
