"use strict";

var render = require("./render");

var DEFAULT_EDITOR_LETTER = {
  title: "Surat dari Redaksi",
  body: "Halo, penjelajah cerita!\n\nMinggu ini kami memilih sebuah cerita yang mengajak kita berjalan perlahan: melihat peta, mengikuti jejak, dan akhirnya menemukan jalan pulang yang tidak pernah tercatat. Kami percaya cerita seperti ini layak dinikmati dengan sabar, satu bab demi satu bab.\n\nTerima kasih telah membaca, memberi ruang untuk setiap kisah, dan terus kembali ke Connvel. Jika kamu punya cerita yang ingin dibagikan, ruang tulis kami selalu terbuka.",
  date: "2026-11-28",
  signature: "Langlang, Owner Connvel"
};

var DEFAULT_EDITOR_PICKS = {
  title: "Pilihan Editor & Trending",
  intro: "Dua sudut pandang untuk menemukan cerita berikutnya: satu dari meja redaksi, satu dari pembaca yang terus berbicara tentangnya.",
  editorNote: "Pilihan redaksi minggu ini: novel yang menuntun kita kembali ke tempat yang hilang dari peta.",
  trendingNote: "Cerita yang paling banyak dibaca dan diperbincangkan minggu ini.",
  closing: "Semua judul di atas bisa kamu temukan di katalog Connvel. Selamat membaca!"
};

function editorText(value, fallback) {
  if (value == null) {
    return fallback;
  }
  return String(value).trim();
}

function normalizeEditorLetter(raw) {
  var source = raw && typeof raw === "object" ? raw : {};
  var date = String(source.date == null ? DEFAULT_EDITOR_LETTER.date : source.date).slice(0, 10);
  return {
    title: editorText(source.title, DEFAULT_EDITOR_LETTER.title),
    body: editorText(source.body, DEFAULT_EDITOR_LETTER.body),
    date: date,
    signature: editorText(source.signature, DEFAULT_EDITOR_LETTER.signature)
  };
}

function normalizeEditorPicks(raw) {
  var source = raw && typeof raw === "object" ? raw : {};
  return {
    title: editorText(source.title, DEFAULT_EDITOR_PICKS.title),
    intro: editorText(source.intro, DEFAULT_EDITOR_PICKS.intro),
    editorNote: editorText(source.editorNote, DEFAULT_EDITOR_PICKS.editorNote),
    trendingNote: editorText(source.trendingNote, DEFAULT_EDITOR_PICKS.trendingNote),
    closing: editorText(source.closing, DEFAULT_EDITOR_PICKS.closing)
  };
}

function toInteger(value, fallback) {
  var number = parseInt(value, 10);
  return Number.isFinite(number) ? number : fallback;
}

function uniqueId(base, used) {
  var id = base || "novel";
  var index = 2;
  while (used[id]) {
    id = base + "-" + index;
    index += 1;
  }
  used[id] = true;
  return id;
}

function isHttpUrl(value) {
  var text = String(value || "").trim();
  try {
    var parsed = new URL(text);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch (error) {
    return false;
  }
}

function productMediaUrl(value) {
  var text = String(value || "").trim();
  if (text.indexOf("/assets/") === 0) {
    return text;
  }
  if (/^data:image\/(?:png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(text)) {
    return text;
  }
  return isHttpUrl(text) ? text : "";
}

function normalizeProducts(raw) {
  var usedProductIds = {};
  var products = [];

  (Array.isArray(raw) ? raw : []).forEach(function (candidate) {
    if (!candidate || typeof candidate !== "object") {
      return;
    }
    var title = String(candidate.title || "").trim().slice(0, 140);
    var url = String(candidate.url || "").trim();
    if (!title || !isHttpUrl(url)) {
      return;
    }
    var baseId = render.slugify(candidate.id) || render.slugify(title) || "produk";
    if (baseId === "index") {
      baseId = "produk";
    }
    var id = uniqueId(baseId, usedProductIds);
    var thumbnails = [];
    var seenThumbnails = {};

    (Array.isArray(candidate.thumbnails) ? candidate.thumbnails : []).forEach(function (thumbnail) {
      var media = productMediaUrl(thumbnail);
      if (media && !seenThumbnails[media]) {
        seenThumbnails[media] = true;
        thumbnails.push(media);
      }
    });

    products.push({
      id: id,
      title: title,
      description: String(candidate.description || "").trim().slice(0, 500),
      image: productMediaUrl(candidate.image),
      thumbnails: thumbnails,
      url: url,
      merchant: String(candidate.merchant || "").trim().slice(0, 80),
      price: String(candidate.price || "").trim().slice(0, 80),
      badge: String(candidate.badge || "").trim().slice(0, 80),
      order: toInteger(candidate.order, products.length + 1),
      visible: candidate.visible !== false
    });
  });

  products.sort(function (a, b) { return a.order - b.order; });
  return products;
}

function normalizeState(raw) {
  var source = raw && typeof raw === "object" ? raw : {};
  var usedNovelIds = {};
  var novels = [];
  var novelIdMap = {};

  (Array.isArray(source.novels) ? source.novels : []).forEach(function (candidate) {
    if (!candidate || typeof candidate !== "object") {
      return;
    }
    var title = String(candidate.title || "").trim();
    if (!title) {
      return;
    }
    var baseId = render.slugify(candidate.id) || render.slugify(title) || "novel";
    var id = uniqueId(baseId, usedNovelIds);
    if (candidate.id && candidate.id !== id) {
      novelIdMap[candidate.id] = id;
    }
    novels.push({
      id: id,
      title: title,
      author: String(candidate.author || "").trim(),
      genre: String(candidate.genre || "Fantasi").trim(),
      type: String(candidate.type || "").trim().toLowerCase() === "cerpen" ? "Cerpen" : "Novel",
      status: candidate.status === "Completed" ? "Completed" : "Ongoing",
      chapters: Math.max(0, toInteger(candidate.chapters, 0)),
      visible: candidate.visible !== false,
      poster: String(candidate.poster || "").trim(),
      synopsis: String(candidate.synopsis || "").trim()
    });
  });

  var knownNovelIds = {};
  novels.forEach(function (novel) {
    knownNovelIds[novel.id] = true;
  });

  var usedChapterIds = {};
  var chapterKeys = {};
  var chapters = [];

  (Array.isArray(source.chapters) ? source.chapters : []).forEach(function (candidate) {
    if (!candidate || typeof candidate !== "object") {
      return;
    }
    var novelId = novelIdMap[candidate.novelId] || candidate.novelId;
    if (!knownNovelIds[novelId]) {
      return;
    }
    var number = toInteger(candidate.number, 0);
    if (number < 1) {
      return;
    }
    var key = novelId + ":" + number;
    if (chapterKeys[key]) {
      return;
    }
    chapterKeys[key] = true;

    var desiredId = String(candidate.id || "").trim() || novelId + "-bab-" + number;
    var id = desiredId;
    var suffix = 2;
    while (usedChapterIds[id]) {
      id = desiredId + "-" + suffix;
      suffix += 1;
    }
    usedChapterIds[id] = true;

    chapters.push({
      id: id,
      novelId: novelId,
      number: number,
      title: String(candidate.title || "Bab " + number).trim(),
      date: String(candidate.date || "").slice(0, 10),
      published: Boolean(candidate.published),
      content: String(candidate.content || "")
    });
  });

  chapters.sort(function (a, b) {
    if (a.novelId !== b.novelId) {
      return a.novelId.localeCompare(b.novelId);
    }
    return a.number - b.number;
  });

  novels.forEach(function (novel) {
    var own = chapters.filter(function (chapter) { return chapter.novelId === novel.id; });
    var highest = own.reduce(function (max, chapter) {
      return Math.max(max, chapter.number);
    }, 0);
    if (!novel.chapters) {
      novel.chapters = highest;
    }
  });

  var usedAuthorIds = {};
  var authors = [];

  (Array.isArray(source.authors) ? source.authors : []).forEach(function (candidate) {
    if (!candidate || typeof candidate !== "object") {
      return;
    }
    var name = String(candidate.name || "").trim();
    var penName = String(candidate.penName || "").trim();
    if (!name && !penName) {
      return;
    }
    var baseId = render.slugify(candidate.id) || render.slugify(penName) || render.slugify(name) || "penulis";
    if (baseId === "index") {
      baseId = "penulis";
    }
    var id = uniqueId(baseId, usedAuthorIds);
    var works = [];
    var seenWorks = {};

    (Array.isArray(candidate.works) ? candidate.works : []).forEach(function (work) {
      var title = String(work && typeof work === "object" ? work.title : work || "").trim().slice(0, 140);
      var key = title.toLowerCase();
      if (title && !seenWorks[key]) {
        seenWorks[key] = true;
        works.push(title);
      }
    });

    authors.push({
      id: id,
      name: name || penName,
      penName: penName || name,
      genre: String(candidate.genre || "").trim(),
      background: String(candidate.background || "").trim(),
      photo: String(candidate.photo || "").trim(),
      works: works.slice(0, 30),
      visible: candidate.visible !== false
    });
  });

  var visibleIds = novels.filter(function (novel) { return novel.visible; }).map(function (novel) {
    return novel.id;
  });

  function uniqueKnownIds(values, limit) {
    var seen = {};
    var result = [];
    (Array.isArray(values) ? values : []).forEach(function (value) {
      var id = novelIdMap[value] || value;
      if (knownNovelIds[id] && !seen[id] && result.length < limit) {
        seen[id] = true;
        result.push(id);
      }
    });
    return result;
  }

  var homeSource = source.home && typeof source.home === "object" ? source.home : {};
  var latest = uniqueKnownIds(homeSource.latest, 6);
  var trending = uniqueKnownIds(homeSource.trending, 10);
  var spotlight = novelIdMap[homeSource.spotlight] || homeSource.spotlight;
  if (!knownNovelIds[spotlight] || visibleIds.indexOf(spotlight) === -1) {
    spotlight = visibleIds[0] || novels[0] && novels[0].id || "";
  }

  var submissions = (Array.isArray(source.submissions) ? source.submissions : [])
    .filter(function (submission) {
      return submission && typeof submission === "object" && submission.id;
    })
    .map(function (submission) {
      return {
        id: String(submission.id),
        name: String(submission.name || ""),
        email: String(submission.email || ""),
        phone: String(submission.phone || ""),
        novelTitle: String(submission.novelTitle || ""),
        chapter: String(submission.chapter || ""),
        message: String(submission.message || ""),
        date: String(submission.date || ""),
        status: submission.status === "dibaca" ? "dibaca" : "baru"
      };
    });

  var usedCommentIds = {};
  var comments = [];

  (Array.isArray(source.comments) ? source.comments : []).forEach(function (candidate) {
    if (!candidate || typeof candidate !== "object") {
      return;
    }
    var novelId = novelIdMap[candidate.novelId] || String(candidate.novelId || "");
    var message = String(candidate.message || "").trim();
    if (!message || !knownNovelIds[novelId]) {
      return;
    }
    var desiredId = String(candidate.id || "").trim() || "com-" + (comments.length + 1);
    var id = desiredId;
    var suffix = 2;
    while (usedCommentIds[id]) {
      id = desiredId + "-" + suffix;
      suffix += 1;
    }
    usedCommentIds[id] = true;

    comments.push({
      id: id,
      novelId: novelId,
      name: String(candidate.name || "").trim() || "Pembaca Connvel",
      message: message,
      date: String(candidate.date || "")
    });
  });

  var legacyAnnouncement = source.announcement && typeof source.announcement === "object"
    ? source.announcement
    : null;
  var announcementCandidates = Array.isArray(source.announcements)
    ? source.announcements
    : legacyAnnouncement
      ? [legacyAnnouncement]
      : [];

  function announcementUpdatedAt(candidate) {
    var updatedAt = String(candidate.updatedAt || "").trim();
    if (updatedAt) {
      return updatedAt;
    }
    var date = String(candidate.date || "").slice(0, 10);
    return date ? date + "T00:00:00" : "";
  }

  var usedAnnouncementIds = {};
  var announcements = [];

  announcementCandidates.forEach(function (candidate, index) {
    if (!candidate || typeof candidate !== "object") {
      return;
    }
    var title = String(candidate.title || "").trim();
    if (!title) {
      return;
    }
    var desiredId = String(candidate.id || "").trim() || "ann-" + (index + 1);
    var id = desiredId;
    var suffix = 2;
    while (usedAnnouncementIds[id]) {
      id = desiredId + "-" + suffix;
      suffix += 1;
    }
    usedAnnouncementIds[id] = true;

    announcements.push({
      id: id,
      title: title,
      body: String(candidate.body || "").trim(),
      date: String(candidate.date || "").slice(0, 10),
      updatedAt: announcementUpdatedAt(candidate),
      visible: candidate.visible !== false
    });
  });

  announcements.sort(function (a, b) {
    if (a.date === b.date) {
      return 0;
    }
    if (!a.date) {
      return 1;
    }
    if (!b.date) {
      return -1;
    }
    return a.date < b.date ? 1 : -1;
  });

  return {
    novels: novels,
    chapters: chapters,
    authors: authors,
    products: normalizeProducts(source.products),
    home: {
      spotlight: spotlight,
      latest: latest,
      trending: trending
    },
    announcements: announcements,
    submissions: submissions,
    comments: comments,
    editorLetter: normalizeEditorLetter(source.editorLetter),
    editorPicks: normalizeEditorPicks(source.editorPicks)
  };
}

module.exports = {
  normalizeState: normalizeState
};
