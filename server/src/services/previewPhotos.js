const Story = require("../models/Story");
const { createImageQueries } = require("./imageService");

let index;
let expires = 0;
let pending;

function topic(title) {
  const [query] = createImageQueries(title);
  return query === "editorial news photography" ? null : query;
}

// Start alongside RSS. A slow database must never hold up headlines.
function warmPhotos() {
  if (pending || Date.now() < expires) return;
  pending = Story.find({ imageProvider: "Unsplash", imageUrl: /^https:\/\/images\.unsplash\.com\// })
    .sort({ _id: -1 }).limit(1000)
    .select("headline sources.url imageUrl imageProvider imagePhotographer imagePhotographerUrl -_id")
    .lean().then(rows => {
      const articles = new Map();
      const topics = new Map();
      for (const { headline, sources, ...photo } of rows) {
        for (const { url } of sources) {
          if (!articles.has(url)) articles.set(url, photo);
        }
        const key = topic(headline);
        if (!key) continue;
        if (!topics.has(key)) topics.set(key, []);
        topics.get(key).push(photo);
      }
      index = { articles, topics };
      expires = Date.now() + 60000;
    }).catch(() => { expires = Date.now() + 10000; })
    .finally(() => { pending = null; });
}

function addPhotos(items) {
  if (!index) return items;
  const used = new Set();
  const matched = items.map(item => {
    const photo = item.imageUrl ? item : index.articles.get(item.url);
    if (!photo) return item;
    used.add(photo.imageUrl);
    return { ...item, ...photo };
  });
  return matched.map(item => {
    if (item.imageUrl) return item;
    const options = index.topics.get(topic(item.title));
    const photo = options?.find(candidate => !used.has(candidate.imageUrl));
    if (!photo) return item;
    used.add(photo.imageUrl);
    return { ...item, ...photo, illustrative: true };
  });
}

module.exports = { warmPhotos, addPhotos };
