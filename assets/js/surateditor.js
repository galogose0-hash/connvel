(function () {
  "use strict";

  var CAROUSEL_THRESHOLD = 5;
  var WHEEL_GAIN = 0.12;
  var BUTTON_GAIN = 0.09;
  var MAX_VELOCITY = 48;
  var FRICTION = 0.92;
  var MIN_VELOCITY = 0.2;
  var home = {};
  var carousel = {
    viewport: null,
    track: null,
    loopWidth: 0,
    guard: false
  };
  var motion = {
    velocity: 0,
    frame: 0,
    last: 0
  };

  function nowMs() {
    return window.performance && window.performance.now ? window.performance.now() : Date.now();
  }

  function scheduleFrame(callback) {
    if (window.requestAnimationFrame) {
      return window.requestAnimationFrame(callback);
    }
    return window.setTimeout(function () { callback(nowMs()); }, 16);
  }

  function cancelFrame(id) {
    if (window.cancelAnimationFrame) {
      window.cancelAnimationFrame(id);
    } else {
      window.clearTimeout(id);
    }
  }

  function nextFrame(callback) {
    scheduleFrame(callback);
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function paragraphs(value) {
    var text = String(value || "").replace(/\r\n/g, "\n").trim();
    if (!text) {
      return "";
    }
    return text.split(/\n\s*\n/).map(function (paragraph) {
      return "<p>" + escapeHtml(paragraph.trim()).replace(/\n/g, "<br>") + "</p>";
    }).join("\n");
  }

  function formatDate(value) {
    var raw = String(value || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      return "";
    }
    var date = new Date(raw + "T00:00:00");
    if (isNaN(date.getTime())) {
      return "";
    }
    return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(date);
  }

  function setText(selector, value) {
    Array.prototype.forEach.call(document.querySelectorAll(selector), function (element) {
      element.textContent = value;
    });
  }

  function setHtml(selector, value) {
    Array.prototype.forEach.call(document.querySelectorAll(selector), function (element) {
      element.innerHTML = value;
    });
  }

  function setHidden(selector, hidden) {
    Array.prototype.forEach.call(document.querySelectorAll(selector), function (element) {
      element.hidden = hidden;
    });
  }

  function posterFor(novel) {
    var poster = String((novel && novel.poster) || "assets/images/connvel-book.jpg");
    if (!poster) {
      return "../assets/images/connvel-book.jpg";
    }
    if (poster.indexOf("data:") === 0 || poster.charAt(0) === "/" || /^https?:\/\//i.test(poster)) {
      return poster;
    }
    return "../" + poster.replace(/^(\.\.\/)+/, "");
  }

  function novelHref(novel) {
    return "../novel/" + encodeURIComponent(novel.id) + ".html";
  }

  function coverBadgesMarkup(novel) {
    var labels = [];
    if (novel.id === home.spotlight) {
      labels.push({ kind: "editor", text: "Pilihan editor" });
    }
    if ((home.trending || []).indexOf(novel.id) !== -1) {
      labels.push({ kind: "trending", text: "Trending" });
    }
    if (!labels.length) {
      return "";
    }
    return '<span class="cover-badges">' + labels.map(function (label) {
      return '<span class="cover-badge cover-badge--' + label.kind + '">' + label.text + "</span>";
    }).join("") + "</span>";
  }

  function buildPosterCard(novel) {
    return '<a class="editor-poster-card" href="' + escapeHtml(novelHref(novel)) + '">' +
      '<span class="editor-poster-card-cover"><img src="' + escapeHtml(posterFor(novel)) +
      '" alt="Sampul ' + escapeHtml(novel.title) + '" width="700" height="1050" loading="lazy">' +
      coverBadgesMarkup(novel) + "</span>" +
      '<span class="editor-poster-card-title">' + escapeHtml(novel.title) + "</span>" +
      '<span class="editor-poster-card-meta">' +
      escapeHtml(novel.genre || "Cerita Connvel") + " · " + escapeHtml(novel.author || "Penulis Connvel") +
      "</span></a>";
  }

  function visibleNovels(data) {
    return ((data && data.novels) || []).filter(function (novel) {
      return novel && novel.visible !== false;
    });
  }

  function novelById(data, id) {
    if (!id) {
      return null;
    }
    return visibleNovels(data).find(function (novel) { return novel.id === id; }) || null;
  }

  function editorPickFor(data) {
    var home = (data && data.home) || {};
    return novelById(data, home.spotlight);
  }

  function trendingFor(data) {
    var home = (data && data.home) || {};
    return (Array.isArray(home.trending) ? home.trending : [])
      .map(function (id) { return novelById(data, id); })
      .filter(Boolean);
  }

  function cardGap() {
    var styles = window.getComputedStyle(carousel.track);
    var gap = parseFloat(styles.columnGap);
    if (!isFinite(gap)) {
      gap = parseFloat(styles.gap);
    }
    return isFinite(gap) ? gap : 0;
  }

  function wrappedLeft(left) {
    if (!carousel.loopWidth) {
      return left;
    }
    var max = carousel.track.scrollWidth - carousel.viewport.clientWidth;
    if (max <= 0) {
      return left;
    }
    if (left >= max) {
      return left - carousel.loopWidth;
    }
    if (left <= 0) {
      return left + carousel.loopWidth;
    }
    return left;
  }

  function wrapCarousel() {
    if (!carousel.loopWidth || carousel.guard || motion.frame) {
      return;
    }
    var left = wrappedLeft(carousel.viewport.scrollLeft);
    if (left === carousel.viewport.scrollLeft) {
      return;
    }
    carousel.guard = true;
    carousel.viewport.scrollLeft = left;
    nextFrame(function () { carousel.guard = false; });
  }

  function stopMotion() {
    if (motion.frame) {
      cancelFrame(motion.frame);
    }
    motion.frame = 0;
    motion.velocity = 0;
  }

  function startMotion() {
    if (motion.frame || !carousel.loopWidth) {
      return;
    }
    motion.last = nowMs();
    motion.frame = scheduleFrame(tickMotion);
  }

  function tickMotion(timestamp) {
    var elapsed = timestamp - motion.last;
    motion.last = timestamp;
    var step = Math.min(Math.max(elapsed / 16.67, 0.25), 3);
    carousel.viewport.scrollLeft = wrappedLeft(carousel.viewport.scrollLeft + motion.velocity * step);
    motion.velocity *= Math.pow(FRICTION, step);
    if (Math.abs(motion.velocity) > MIN_VELOCITY) {
      motion.frame = scheduleFrame(tickMotion);
    } else {
      stopMotion();
    }
  }

  function addVelocity(amount) {
    motion.velocity = Math.max(-MAX_VELOCITY, Math.min(MAX_VELOCITY, motion.velocity + amount));
    startMotion();
  }

  function scrollCarousel(direction) {
    if (!carousel.loopWidth) {
      return;
    }
    var card = carousel.track.querySelector(".editor-poster-card");
    var step = card ? card.getBoundingClientRect().width + cardGap() : 240;
    addVelocity(direction * Math.min(step * BUTTON_GAIN, MAX_VELOCITY * 0.6));
  }

  function wheelDelta(event) {
    var delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    if (event.deltaMode === 1) {
      delta *= 16;
    } else if (event.deltaMode === 2) {
      delta *= carousel.viewport.clientWidth;
    }
    return delta;
  }

  function handleWheel(event) {
    if (!carousel.loopWidth) {
      return;
    }
    var delta = wheelDelta(event);
    if (!delta) {
      return;
    }
    event.preventDefault();
    addVelocity(delta * WHEEL_GAIN);
  }

  function initCarousel() {
    carousel.viewport = document.querySelector("[data-trending-viewport]");
    carousel.track = document.querySelector("[data-trending-track]");
    if (!carousel.viewport || !carousel.track) {
      return;
    }

    carousel.viewport.addEventListener("scroll", wrapCarousel, { passive: true });
    carousel.viewport.addEventListener("wheel", handleWheel, { passive: false });
    Array.prototype.forEach.call(document.querySelectorAll("[data-trending-control]"), function (button) {
      button.addEventListener("click", function () {
        scrollCarousel(button.getAttribute("data-trending-control") === "next" ? 1 : -1);
      });
    });
  }

  function renderTrending(novels) {
    if (!carousel.track) {
      return;
    }
    var looping = novels.length > CAROUSEL_THRESHOLD;
    var controls = document.querySelectorAll("[data-trending-control]");

    stopMotion();
    carousel.loopWidth = 0;
    carousel.viewport.classList.toggle("is-carousel", looping);
    Array.prototype.forEach.call(controls, function (button) { button.hidden = !looping; });
    setHidden("[data-trending-empty]", novels.length > 0);

    if (!novels.length) {
      carousel.track.innerHTML = "";
      carousel.viewport.hidden = true;
      return;
    }
    carousel.viewport.hidden = false;

    if (!looping) {
      carousel.track.innerHTML = novels.map(buildPosterCard).join("");
      carousel.viewport.scrollLeft = 0;
      return;
    }

    var cards = novels.map(buildPosterCard).join("");
    carousel.track.innerHTML = cards + cards + cards;
    nextFrame(function () {
      var count = novels.length;
      var first = carousel.track.children[0];
      var middle = carousel.track.children[count];
      if (first && middle) {
        carousel.loopWidth = middle.offsetLeft - first.offsetLeft;
      }
      carousel.viewport.scrollLeft = carousel.loopWidth;
    });
  }

  function applyLetter(data) {
    if (!document.querySelector("[data-letter-body]")) {
      return;
    }
    var letter = (data && data.editorLetter) || {};
    var title = String(letter.title || "Surat dari Redaksi").trim();
    setText("[data-letter-title]", title);
    setText("[data-letter-date]", formatDate(letter.date));
    setText("[data-letter-signature]", letter.signature ? "— " + String(letter.signature).trim() : "");
    setHtml("[data-letter-body]", paragraphs(letter.body) || "<p>Belum ada surat editor saat ini.</p>");
    document.title = title + " — Connvel";
  }

  function applyPicks(data) {
    if (!document.querySelector("[data-pick-feature]")) {
      return;
    }
    var picks = (data && data.editorPicks) || {};
    setText("[data-picks-title]", picks.title || "Pilihan Editor & Trending");
    setText("[data-picks-intro]", picks.intro || "");
    setText("[data-picks-editor-note]", picks.editorNote || "");
    setText("[data-picks-trending-note]", picks.trendingNote || "");
    setText("[data-picks-closing]", picks.closing || "");
    setHidden("[data-picks-intro]", !picks.intro);
    setHidden("[data-picks-editor-note]", !picks.editorNote);
    setHidden("[data-picks-trending-note]", !picks.trendingNote);
    setHidden("[data-picks-closing]", !picks.closing);

    var pick = editorPickFor(data);
    setHtml("[data-pick-feature]", pick ? buildPosterCard(pick) : "");
    setHidden("[data-pick-empty]", Boolean(pick));
    renderTrending(trendingFor(data));
  }

  function applyState(data) {
    home = (data && data.home) || {};
    applyLetter(data);
    applyPicks(data);
  }

  function loadLocalState() {
    try {
      if (!window.ConnvelStore) {
        return false;
      }
      if (!window.localStorage.getItem(window.ConnvelStore.STORAGE_KEY)) {
        return false;
      }
      applyState(window.ConnvelStore.load());
      return true;
    } catch (error) {
      return false;
    }
  }

  function start() {
    initCarousel();
    if (!window.fetch) {
      loadLocalState();
      return;
    }
    window.fetch("/api/state", { cache: "no-store" }).then(function (response) {
      if (!response.ok) {
        throw new Error("Backend tidak tersedia.");
      }
      return response.json();
    }).then(function (payload) {
      applyState(payload && payload.state ? payload.state : payload);
    }).catch(function () {
      loadLocalState();
    });
  }

  start();
})();
