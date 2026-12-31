import Parser from "rss-parser";

const parser = new Parser({ timeout: 8000 });

export default async function handler(req, res) {
  const keyword = req.query.keyword;
  if (req.method !== "GET" || typeof keyword !== "string" ||
      !keyword.trim() || keyword.length > 200) {
    return res.status(400).json({ success: false });
  }

  try {
    const query = new URLSearchParams({
      q: keyword.trim(), hl: "en-IN", gl: "IN", ceid: "IN:en",
    });
    const feed = await parser.parseURL("https://news.google.com/rss/search?" + query);
    const articles = feed.items
      .filter(item => item.title && item.link?.startsWith("https://"))
      .map(item => {
        const split = item.title.lastIndexOf(" - ");
        return {
          title: split > 0 ? item.title.slice(0, split) : item.title,
          sourceName: split > 0 ? item.title.slice(split + 3) : "Google News",
          url: item.link,
          publishedAt: item.isoDate || null,
        };
      })
      .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt))
      .slice(0, 20);
    res.setHeader("Cache-Control", "public, s-maxage=30");
    return res.status(200).json({ success: true, articles });
  } catch {
    return res.status(502).json({ success: false });
  }
}
