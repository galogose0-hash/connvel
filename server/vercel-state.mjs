import { get, put } from "@vercel/blob";
import seedState from "./seed-state.mjs";
import { normalizeState } from "./normalize.js";

const STATE_PATHNAME = "connvel/state.json";
const POSTER_PREFIX = "connvel/posters/";
const AUTHOR_PHOTO_PREFIX = "connvel/author-photos/";
const BLOB_ACCESS = "private";
const MAX_POSTER_BYTES = 4 * 1024 * 1024;

export async function openStore() {
  return { kind: "vercel-blob" };
}

async function readBlobText(pathname) {
  var result = await get(pathname, { access: BLOB_ACCESS, useCache: false });
  if (!result || result.statusCode !== 200 || !result.stream) {
    return null;
  }
  return await new Response(result.stream).text();
}

export async function readState(store) {
  var raw = await readBlobText(STATE_PATHNAME);
  if (raw) {
    var parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      /* Data rusak ditimpa ulang dari seed di bawah. */
    }
    if (parsed && typeof parsed === "object") {
      var needsProducts = !Array.isArray(parsed.products);
      var stored = normalizeState(parsed);
      var defaults = null;
      var migrated = false;
      if (!stored.authors.length || needsProducts) {
        defaults = normalizeState(seedState);
      }
      if (!stored.authors.length) {
        stored.authors = defaults.authors.map(function (author) {
          return Object.assign({}, author);
        });
      }
      if (needsProducts) {
        stored.products = defaults.products.map(function (product) {
          return Object.assign({}, product, { thumbnails: product.thumbnails.slice() });
        });
        migrated = true;
      }
      if (migrated) {
        await writeState(store, stored);
      }
      return stored;
    }
  }
  var seeded = normalizeState(seedState);
  await writeState(store, seeded);
  return seeded;
}

export async function writeState(store, state) {
  await put(STATE_PATHNAME, JSON.stringify(state), {
    access: BLOB_ACCESS,
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json"
  });
}

export function adminToken() {
  return String(process.env.CONNVEL_ADMIN_TOKEN || "").trim();
}

export function hasAuthHeader(request) {
  return Boolean(String(request.headers.get("authorization") || "").trim());
}

export function isAuthorized(request) {
  var token = adminToken();
  if (!token) {
    return false;
  }
  var header = String(request.headers.get("authorization") || "");
  return header === "Bearer " + token;
}

function posterPublicPath(novel) {
  var poster = String(novel.poster || "");
  if (!poster) {
    return poster;
  }
  if (poster.indexOf("data:") === 0 || poster.indexOf("/") === 0) {
    return "/api/poster/" + novel.id;
  }
  return poster;
}

function authorPublicPath(author) {
  var photo = String((author && author.photo) || "");
  if (!photo) {
    return "";
  }
  if (photo.indexOf("data:") === 0 || photo.indexOf("/api/author-photo/") === 0) {
    return "/api/author-photo/" + encodeURIComponent(author.id);
  }
  if (photo.charAt(0) === "/" || /^https?:\/\//i.test(photo)) {
    return photo;
  }
  return "/" + photo.replace(/^(\.\.\/)+/, "");
}

export function sanitizeState(state) {
  var source = state && typeof state === "object" ? state : {};
  var novels = (Array.isArray(source.novels) ? source.novels : [])
    .filter(function (novel) {
      return novel && novel.visible !== false;
    })
    .map(function (novel) {
      return {
        id: novel.id,
        title: novel.title,
        author: novel.author,
        genre: novel.genre,
        type: novel.type === "Cerpen" ? "Cerpen" : "Novel",
        status: novel.status,
        chapters: novel.chapters,
        visible: true,
        poster: posterPublicPath(novel),
        synopsis: novel.synopsis
      };
    });

  var authors = (Array.isArray(source.authors) ? source.authors : [])
    .filter(function (author) {
      return author && author.visible !== false &&
        (String(author.name || "").trim() || String(author.penName || "").trim());
    })
    .map(function (author) {
      return {
        id: String(author.id || ""),
        name: String(author.name || ""),
        penName: String(author.penName || ""),
        genre: String(author.genre || ""),
        background: String(author.background || ""),
        photo: authorPublicPath(author),
        works: Array.isArray(author.works) ? author.works.slice() : [],
        visible: true
      };
    });

  var products = (Array.isArray(source.products) ? source.products : [])
    .filter(function (product) {
      return product && product.visible !== false && String(product.title || "").trim();
    })
    .map(function (product) {
      return {
        id: String(product.id || ""),
        title: String(product.title || "").trim(),
        description: String(product.description || "").trim(),
        image: String(product.image || ""),
        thumbnails: Array.isArray(product.thumbnails) ? product.thumbnails.slice() : [],
        url: String(product.url || ""),
        merchant: String(product.merchant || ""),
        price: String(product.price || ""),
        badge: String(product.badge || ""),
        order: Number.isFinite(product.order) ? product.order : 0,
        visible: true
      };
    });

  var announcementSource = Array.isArray(source.announcements)
    ? source.announcements
    : source.announcement && typeof source.announcement === "object"
      ? [source.announcement]
      : [];

  var announcements = announcementSource
    .filter(function (announcement) {
      return announcement &&
        typeof announcement === "object" &&
        announcement.visible !== false &&
        String(announcement.title || "").trim();
    })
    .map(function (announcement) {
      return {
        id: String(announcement.id || ""),
        title: String(announcement.title || "").trim(),
        body: String(announcement.body || "").trim(),
        date: String(announcement.date || "").slice(0, 10),
        updatedAt: String(announcement.updatedAt || "").trim()
      };
    });

  return {
    novels: novels,
    authors: authors,
    products: products,
    home: source.home && typeof source.home === "object" ? source.home : {},
    announcements: announcements,
    comments: Array.isArray(source.comments) ? source.comments : [],
    submissions: [],
    editorLetter: source.editorLetter && typeof source.editorLetter === "object" ? source.editorLetter : {},
    editorPicks: source.editorPicks && typeof source.editorPicks === "object" ? source.editorPicks : {}
  };
}

export async function persistPosters(store, state) {
  for (const novel of state.novels) {
    var poster = String(novel.poster || "");
    var match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s.exec(poster);
    if (!match) {
      continue;
    }
    var mime = match[1].toLowerCase();
    var bytes = Buffer.from(match[2], "base64");
    if (!bytes.length || bytes.length > MAX_POSTER_BYTES) {
      var error = new Error("Poster " + novel.title + " tidak valid atau terlalu besar (maksimal 4 MB).");
      error.status = 413;
      throw error;
    }
    await put(POSTER_PREFIX + novel.id, bytes, {
      access: BLOB_ACCESS,
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: mime
    });
    novel.poster = "/api/poster/" + novel.id;
  }
}

export async function readPoster(store, novelId) {
  var state = await readState(store);
  var novel = state.novels.find(function (item) {
    return item.id === novelId && item.visible !== false;
  });
  if (!novel) {
    return null;
  }
  if (String(novel.poster || "") !== "/api/poster/" + novelId) {
    return null;
  }
  var result = await get(POSTER_PREFIX + novelId, { access: BLOB_ACCESS, useCache: false });
  if (!result || result.statusCode !== 200 || !result.stream) {
    return null;
  }
  return {
    mime: result.blob.contentType || "application/octet-stream",
    stream: result.stream
  };
}

export async function persistAuthorPhotos(store, state) {
  for (const author of state.authors || []) {
    var photo = String(author.photo || "");
    var match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s.exec(photo);
    if (!match) {
      continue;
    }
    var mime = match[1].toLowerCase();
    var bytes = Buffer.from(match[2], "base64");
    if (!bytes.length || bytes.length > MAX_POSTER_BYTES) {
      var error = new Error("Foto profil " + (author.name || author.penName) + " tidak valid atau terlalu besar (maksimal 4 MB).");
      error.status = 413;
      throw error;
    }
    await put(AUTHOR_PHOTO_PREFIX + author.id, bytes, {
      access: BLOB_ACCESS,
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: mime
    });
    author.photo = "/api/author-photo/" + author.id;
  }
}

export async function readAuthorPhoto(store, authorId) {
  var state = await readState(store);
  var author = state.authors.find(function (item) {
    return item.id === authorId && item.visible !== false;
  });
  if (!author) {
    return null;
  }
  if (String(author.photo || "") !== "/api/author-photo/" + authorId) {
    return null;
  }
  var result = await get(AUTHOR_PHOTO_PREFIX + authorId, { access: BLOB_ACCESS, useCache: false });
  if (!result || result.statusCode !== 200 || !result.stream) {
    return null;
  }
  return {
    mime: result.blob.contentType || "application/octet-stream",
    stream: result.stream
  };
}
