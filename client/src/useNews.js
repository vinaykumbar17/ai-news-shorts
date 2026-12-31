import { useEffect, useState } from "react";
import { headlines, mergeStories, searchNews } from "./services/newsApi";

function readHome() {
  try {
    const saved = JSON.parse(localStorage.getItem("home-v1"));
    if (Date.now() - saved.time < 3600000 && Array.isArray(saved.stories)) return saved.stories;
  } catch { /* Storage may be disabled. */ }
  return [];
}

export default function useNews() {
  const [query, setQuery] = useState({ keyword: "news", category: "All" });
  const [stories, setStories] = useState(readHome);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  function load(keyword, category = "") {
    if (!keyword) return;
    if (keyword !== query.keyword) setStories(category === "All" ? readHome() : []);
    setLoading(true);
    setError("");
    setQuery({ keyword, category });
  }

  useEffect(() => {
    const { keyword, category } = query;
    const controller = new AbortController();
    const { signal } = controller;
    let timer;

    async function refresh() {
      if (signal.aborted) return;
      setLoading(true);
      setError("");
      const cached = category === "All" ? readHome() : [];
      const previous = new Map();
      for (const story of cached) {
        if (story.summary) {
          for (const source of story.sources) previous.set(source.url, story);
        }
      }
      let previews = [];
      let details = [];
      const publish = () => {
        if (signal.aborted) return;
        const next = mergeStories(details, previews);
        if (!next.length) return;
        setStories(next);
        setLoading(false);
        if (category === "All") {
          try {
            localStorage.setItem("home-v1", JSON.stringify({ time: Date.now(), stories: next }));
          } catch { /* Keep the in-memory feed. */ }
        }
      };
      const results = await Promise.allSettled([
        headlines(keyword, category, signal).then(items => {
          previews = items.map(item => {
            const saved = previous.get(item._id);
            if (!saved || (item.imageUrl && !saved.imageUrl)) return item;
            return saved;
          });
          publish();
        }),
        searchNews(keyword, 20, signal).then(data => {
          details = data.stories;
          publish();
        }),
      ]);
      if (signal.aborted) return;
      if (!details.length && !previews.length) {
        if (category === "All" || results.some(r => r.status === "rejected")) {
          setError("Could not refresh the feed. Any visible stories are from the last update.");
        } else setStories([]);
      }
      setLoading(false);
      timer = setTimeout(refresh, 300000);
    }

    // Defer until after React's development mount check.
    timer = setTimeout(refresh, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return { stories, query, load, loading, error, setError };
}
