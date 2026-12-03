(function () {
  "use strict";

  var SESSION_KEY = "connvel_admin_session";
  var API_STATE_URL = "/api/state";
  var MAX_LATEST = 6;
  var MAX_TRENDING = 10;
  var MAX_POSTER_SIZE = 1.5 * 1024 * 1024;
  var AUTHOR_PHOTO_SIZE = 800;
  var MAX_AUTHOR_PHOTO_SOURCE_SIZE = 12 * 1024 * 1024;
  var PRODUCT_PHOTO_SIZE = 800;
  var MAX_PRODUCT_PHOTO_SOURCE_SIZE = 12 * 1024 * 1024;
  var MAX_PRODUCT_DETAIL_PHOTOS = 12;
  var MAX_HISTORY = 60;
  var HISTORY_DELAY = 400;

  var VIEWS = {
    ringkasan: { label: "Ringkasan", title: "Ringkasan" },
    beranda: { label: "Kelola Beranda", title: "Kelola Beranda" },
    katalog: { label: "Kelola Katalog", title: "Kelola Katalog" },
    novel: { label: "Novel & Bab", title: "Novel & Bab" },
    penulis: { label: "Penulis", title: "Kelola Penulis" },
    "kotak-masuk": { label: "Kotak Masuk Penulis", title: "Kotak Masuk Penulis" },
    komentar: { label: "Kelola Komentar", title: "Komentar Pembaca" },
    pengumuman: { label: "Pengumuman", title: "Kelola Pengumuman" },
    produk: { label: "Produk Affiliate", title: "Kelola Produk Affiliate" },
    "surat-pilihan": { label: "Surat dan Pilihan", title: "Surat dan Pilihan" }
  };

  var EMPTY_DATA = {
    novels: [],
    chapters: [],
    authors: [],
    home: { spotlight: "", latest: [], trending: [] },
    products: [],
    announcements: [],
    submissions: [],
    comments: [],
    editorLetter: { title: "", body: "", date: "", signature: "" },
    editorPicks: { title: "", intro: "", editorNote: "", trendingNote: "", closing: "" }
  };
  var DATA = EMPTY_DATA;
  var selectedNovelId = "";
  var currentView = "ringkasan";
  var pendingPoster = "";
  var editingNovelId = "";
  var editingAuthorId = "";
  var editingProductId = "";
  var pendingAuthorPhoto = "";
  var authorCustomWorks = [];
  var authorCrop = {
    image: null,
    zoom: 1,
    scale: 1,
    x: 0,
    y: 0,
    dragging: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    applied: false,
    previousPhoto: "",
    previousSource: ""
  };
  var pendingProductImage = "";
  var pendingProductDetails = [];
  var productPhotoQueue = [];
  var pendingDetailReplaceIndex = -1;
  var productCrop = {
    image: null,
    zoom: 1,
    scale: 1,
    x: 0,
    y: 0,
    dragging: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    applied: false,
    finished: true,
    finish: null,
    target: null,
    previousValue: "",
    previousSource: ""
  };
  var editingChapterId = "";
  var editingCommentId = "";
  var editingAnnouncementId = "";
  var apiAvailable = false;
  var toastTimer = null;
  var homeStatusTimer = null;
  var novelStatusTimer = null;
  var announcementStatusTimer = null;
  var editorStatusTimer = null;

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function $$(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function contentToText(value) {
    var content = String(value || "");
    if (!/<\/?(p|blockquote|div|span|em|strong|br|h[1-6]|mark|hr)\b/i.test(content)) {
      return content.trim();
    }
    try {
      var doc = new DOMParser().parseFromString(content, "text/html");
      return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
    } catch (error) {
      return content.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    }
  }

  function looksLikeHtml(value) {
    return /<\/?(p|blockquote|div|span|em|strong|br|h[1-6]|mark|hr)\b/i.test(String(value || ""));
  }

  function textToEditorHtml(value) {
    var content = String(value || "").trim();
    if (!content) {
      return "";
    }
    return content.split(/\n\s*\n/).map(function (paragraph) {
      return "<p>" + escapeHtml(paragraph.trim()).replace(/\n/g, "<br>") + "</p>";
    }).join("");
  }

  function chapterContentHtml(value) {
    var content = String(value || "").trim();
    if (!content) {
      return "";
    }
    return looksLikeHtml(content) ? content : textToEditorHtml(content);
  }

  var INLINE_FORMATS = {
    accent: {
      tag: "span",
      className: "chapter-accent",
      placeholder: "teks berwarna"
    },
    muted: {
      tag: "span",
      className: "chapter-muted",
      placeholder: "teks redup"
    },
    highlight: {
      tag: "span",
      className: "chapter-highlight",
      placeholder: "teks disorot"
    },
    strong: {
      tag: "strong",
      className: "",
      placeholder: "teks tebal"
    },
    em: {
      tag: "em",
      className: "",
      placeholder: "teks miring"
    }
  };

  var BLOCK_FORMATS = {
    opening: {
      tag: "p",
      className: "chapter-opening",
      placeholder: "Tulis paragraf pembuka yang kuat di sini."
    },
    epigraph: {
      tag: "blockquote",
      className: "chapter-epigraph",
      innerTag: "p",
      placeholder: "Tulis kutipan pembuka di sini."
    },
    note: {
      tag: "p",
      className: "chapter-note",
      placeholder: "Tulis catatan penting di sini."
    },
    card: {
      tag: "div",
      className: "chapter-card",
      innerTag: "p",
      label: "Catatan",
      placeholder: "Tulis isi kartu di sini."
    },
    "quote-card": {
      tag: "div",
      className: "chapter-card chapter-card--quote",
      innerTag: "blockquote",
      label: "Kutipan",
      placeholder: "Tulis kutipan yang ingin ditonjolkan."
    },
    letter: {
      tag: "div",
      className: "chapter-letter",
      innerTag: "p",
      signature: "— Nama",
      placeholder: "Tulis isi surat di sini."
    },
    continued: {
      tag: "p",
      className: "chapter-continued",
      placeholder: "Bersambung..."
    },
    divider: {
      divider: true
    }
  };

  function setEditorEmptyState(editor) {
    var hasContent = editor.textContent.trim() !== "" ||
      Boolean(editor.querySelector("img, .chapter-divider"));
    editor.classList.toggle("is-empty", !hasContent);
  }

  function ensureHistory(editor) {
    if (!editor._history) {
      editor._history = {
        stack: [editor.innerHTML],
        index: 0,
        timer: null,
        restoring: false
      };
    }
    return editor._history;
  }

  function historyButton(editor, action) {
    var toolbar = document.querySelector('[data-editor-toolbar="' + editor.id + '"]');
    return toolbar ? toolbar.querySelector('[data-editor-action="' + action + '"]') : null;
  }

  function updateHistoryButtons(editor) {
    var history = ensureHistory(editor);
    var undoButton = historyButton(editor, "undo");
    var redoButton = historyButton(editor, "redo");
    var canUndo = history.index > 0 || Boolean(history.timer);
    var canRedo = history.index < history.stack.length - 1;

    if (undoButton) {
      undoButton.disabled = !canUndo;
    }
    if (redoButton) {
      redoButton.disabled = !canRedo;
    }
  }

  function commitHistory(editor) {
    var history = ensureHistory(editor);
    if (history.restoring) {
      return;
    }
    if (history.timer) {
      window.clearTimeout(history.timer);
      history.timer = null;
    }

    var html = editor.innerHTML;
    if (html === history.stack[history.index]) {
      updateHistoryButtons(editor);
      return;
    }

    history.stack = history.stack.slice(0, history.index + 1);
    history.stack.push(html);
    if (history.stack.length > MAX_HISTORY) {
      history.stack.shift();
    }
    history.index = history.stack.length - 1;
    updateHistoryButtons(editor);
  }

  function scheduleHistory(editor) {
    var history = ensureHistory(editor);
    window.clearTimeout(history.timer);
    history.timer = window.setTimeout(function () {
      history.timer = null;
      commitHistory(editor);
    }, HISTORY_DELAY);
    updateHistoryButtons(editor);
  }

  function resetHistory(editor) {
    var history = ensureHistory(editor);
    if (history.timer) {
      window.clearTimeout(history.timer);
    }
    editor._history = {
      stack: [editor.innerHTML],
      index: 0,
      timer: null,
      restoring: false
    };
    editor._savedRange = null;
    updateHistoryButtons(editor);
  }

  function restoreHistory(editor) {
    var history = ensureHistory(editor);
    history.restoring = true;
    editor.innerHTML = history.stack[history.index];
    history.restoring = false;
    editor._savedRange = null;
    setEditorEmptyState(editor);

    var caret = document.createRange();
    caret.selectNodeContents(editor);
    caret.collapse(false);
    focusEditorRange(editor, caret);
    updateHistoryButtons(editor);
  }

  function undoEditor(editor) {
    var history = ensureHistory(editor);
    if (history.timer) {
      commitHistory(editor);
    }
    if (history.index <= 0) {
      updateHistoryButtons(editor);
      return;
    }
    history.index -= 1;
    restoreHistory(editor);
  }

  function redoEditor(editor) {
    var history = ensureHistory(editor);
    if (history.timer) {
      commitHistory(editor);
    }
    if (history.index >= history.stack.length - 1) {
      updateHistoryButtons(editor);
      return;
    }
    history.index += 1;
    restoreHistory(editor);
  }

  function rememberEditorSelection(editor) {
    var selection = window.getSelection();
    if (!selection || !selection.rangeCount) {
      return;
    }
    var range = selection.getRangeAt(0);
    if (editor.contains(range.commonAncestorContainer)) {
      editor._savedRange = range.cloneRange();
    }
  }

  function editorRange(editor) {
    var selection = window.getSelection();
    if (selection && selection.rangeCount) {
      var range = selection.getRangeAt(0);
      if (editor.contains(range.commonAncestorContainer)) {
        return range;
      }
    }
    if (editor._savedRange) {
      var saved = editor._savedRange.cloneRange();
      if (editor.contains(saved.commonAncestorContainer)) {
        return saved;
      }
    }
    var fallback = document.createRange();
    fallback.selectNodeContents(editor);
    fallback.collapse(false);
    return fallback;
  }

  function focusEditorRange(editor, range) {
    editor.focus();
    var selection = window.getSelection();
    if (!selection) {
      return;
    }
    selection.removeAllRanges();
    selection.addRange(range);
  }

  function selectNodeContents(node) {
    var range = document.createRange();
    range.selectNodeContents(node);
    var selection = window.getSelection();
    if (!selection) {
      return;
    }
    selection.removeAllRanges();
    selection.addRange(range);
  }

  function editorBlock(editor, range) {
    var node = range.startContainer;
    if (node.nodeType === 3) {
      node = node.parentNode;
    }
    while (node && node !== editor) {
      if (/^(P|DIV|BLOCKQUOTE|H[1-6]|LI)$/.test(node.tagName)) {
        return node;
      }
      node = node.parentNode;
    }
    return null;
  }

  function applyInlineFormat(editor, spec) {
    var range = editorRange(editor);
    focusEditorRange(editor, range);
    range = editorRange(editor);

    var wrapper = document.createElement(spec.tag);
    if (spec.className) {
      wrapper.className = spec.className;
    }

    if (range.collapsed) {
      wrapper.textContent = spec.placeholder;
      range.insertNode(wrapper);
    } else {
      wrapper.appendChild(range.extractContents());
      range.insertNode(wrapper);
    }

    editor.normalize();
    editor.focus();
    selectNodeContents(wrapper);
    editor.dispatchEvent(new Event("input", { bubbles: true }));
    commitHistory(editor);
  }

  function createBlockWrapper(spec) {
    var wrapper = document.createElement(spec.tag);
    if (spec.className) {
      wrapper.className = spec.className;
    }

    var host = wrapper;
    if (spec.label) {
      var label = document.createElement("p");
      label.className = "chapter-card-label";
      label.textContent = spec.label;
      wrapper.appendChild(label);
    }
    if (spec.innerTag) {
      host = document.createElement(spec.innerTag);
      wrapper.appendChild(host);
    }

    return { wrapper: wrapper, host: host };
  }

  function insertDivider(editor, range) {
    var divider = document.createElement("div");
    divider.className = "chapter-divider";
    divider.setAttribute("role", "separator");
    divider.appendChild(document.createElement("span"));

    var block = editorBlock(editor, range);
    if (block && editor.contains(block) && block.parentNode) {
      block.parentNode.insertBefore(divider, block.nextSibling);
    } else {
      editor.appendChild(divider);
    }

    var caret = document.createRange();
    caret.setStartAfter(divider);
    caret.collapse(true);
    focusEditorRange(editor, caret);
    editor.dispatchEvent(new Event("input", { bubbles: true }));
    commitHistory(editor);
  }

  function applyBlockFormat(editor, spec) {
    if (spec.divider) {
      insertDivider(editor, editorRange(editor));
      return;
    }

    var range = editorRange(editor);
    focusEditorRange(editor, range);
    range = editorRange(editor);

    var block = editorBlock(editor, range);
    var built = createBlockWrapper(spec);
    var host = built.host;

    if (block && editor.contains(block)) {
      while (block.firstChild) {
        host.appendChild(block.firstChild);
      }
      block.parentNode.replaceChild(built.wrapper, block);
    } else {
      editor.appendChild(built.wrapper);
    }

    var hadContent = host.textContent.trim() !== "";
    if (!hadContent) {
      host.innerHTML = "";
      host.textContent = spec.placeholder || "";
    }

    if (spec.signature) {
      var signature = document.createElement("p");
      signature.className = "letter-signature";
      signature.textContent = spec.signature;
      built.wrapper.appendChild(signature);
    }

    editor.focus();
    if (hadContent) {
      var caret = document.createRange();
      caret.selectNodeContents(host);
      caret.collapse(false);
      focusEditorRange(editor, caret);
    } else {
      selectNodeContents(host);
    }
    editor.dispatchEvent(new Event("input", { bubbles: true }));
    commitHistory(editor);
  }

  function applyChapterFormat(editor, format) {
    if (format === "clear") {
      clearFormat(editor);
      return;
    }
    var inline = INLINE_FORMATS[format];
    if (inline) {
      applyInlineFormat(editor, inline);
      return;
    }
    var block = BLOCK_FORMATS[format];
    if (block) {
      applyBlockFormat(editor, block);
    }
  }

  function rangeIntersectsNode(range, node) {
    if (!node || !node.parentNode) {
      return false;
    }
    if (typeof range.intersectsNode === "function") {
      try {
        return range.intersectsNode(node);
      } catch (error) {
        return false;
      }
    }
    if (typeof Range === "undefined") {
      return false;
    }
    var nodeRange = document.createRange();
    nodeRange.selectNode(node);
    return range.compareBoundaryPoints(Range.END_TO_START, nodeRange) < 0 &&
      range.compareBoundaryPoints(Range.START_TO_END, nodeRange) > 0;
  }

  function unwrapNode(node) {
    var parent = node.parentNode;
    if (!parent) {
      return;
    }
    while (node.firstChild) {
      parent.insertBefore(node.firstChild, node);
    }
    parent.removeChild(node);
  }

  function clearFormat(editor) {
    var selection = window.getSelection();
    var range = null;

    if (selection && selection.rangeCount) {
      var candidate = selection.getRangeAt(0);
      if (editor.contains(candidate.commonAncestorContainer)) {
        range = candidate;
      }
    }

    if (!range || range.collapsed) {
      showToast("Pilih kata atau kalimat yang ingin dihapus formatnya dulu.");
      editor.focus();
      return;
    }

    var inlineSelector = "span.chapter-accent, span.chapter-muted, span.chapter-highlight, strong, em, b, i";
    var blockSelector = ".chapter-opening, .chapter-note, .chapter-card, .chapter-letter, .chapter-epigraph, .chapter-continued";

    var inlines = $$(inlineSelector, editor).filter(function (node) {
      return rangeIntersectsNode(range, node);
    });
    var blocks = $$(blockSelector, editor).filter(function (node) {
      return rangeIntersectsNode(range, node);
    });
    var dividers = $$(".chapter-divider", editor).filter(function (node) {
      return rangeIntersectsNode(range, node);
    });

    if (!inlines.length && !blocks.length && !dividers.length) {
      showToast("Tidak ada format pada teks yang dipilih.");
      return;
    }

    inlines.forEach(function (node) {
      if (node.isConnected && editor.contains(node)) {
        unwrapNode(node);
      }
    });

    blocks.forEach(function (block) {
      if (!block.isConnected || !editor.contains(block)) {
        return;
      }
      Array.prototype.slice.call(block.children).forEach(function (child) {
        if (child.classList && (child.classList.contains("chapter-card-label") || child.classList.contains("letter-signature"))) {
          block.removeChild(child);
        }
      });
      block.classList.remove(
        "chapter-opening",
        "chapter-note",
        "chapter-card",
        "chapter-card--quote",
        "chapter-letter",
        "chapter-epigraph",
        "chapter-continued"
      );
    });

    dividers.forEach(function (divider) {
      if (divider.isConnected && divider.parentNode) {
        divider.parentNode.removeChild(divider);
      }
    });

    editor.normalize();
    setEditorEmptyState(editor);
    editor.dispatchEvent(new Event("input", { bubbles: true }));
    commitHistory(editor);

    var caret = document.createRange();
    caret.selectNodeContents(editor);
    caret.collapse(false);
    focusEditorRange(editor, caret);
    showToast("Format pada teks terpilih sudah dihapus.");
  }

  function setEditorContent(editor, value) {
    editor.innerHTML = chapterContentHtml(value);
    editor._savedRange = null;
    setEditorEmptyState(editor);
    resetHistory(editor);
  }

  function getEditorContent(editor) {
    setEditorEmptyState(editor);
    if (editor.classList.contains("is-empty")) {
      return "";
    }
    return editor.innerHTML.replace(/\r\n/g, "\n").trim();
  }

  function initChapterEditorTools() {
    try {
      document.execCommand("defaultParagraphSeparator", false, "p");
    } catch (error) {
      error = null;
    }

    var editors = $$("[data-chapter-editor]");

    editors.forEach(function (editor) {
      editor.addEventListener("input", function () {
        setEditorEmptyState(editor);
        rememberEditorSelection(editor);
        scheduleHistory(editor);
      });
      editor.addEventListener("keyup", function () {
        rememberEditorSelection(editor);
      });
      editor.addEventListener("mouseup", function () {
        rememberEditorSelection(editor);
      });
      editor.addEventListener("focus", function () {
        rememberEditorSelection(editor);
      });
      editor.addEventListener("blur", function () {
        rememberEditorSelection(editor);
      });
      editor.addEventListener("keydown", function (event) {
        if (!(event.ctrlKey || event.metaKey) || event.altKey) {
          return;
        }
        var key = String(event.key || "").toLowerCase();
        if (key === "z" && !event.shiftKey) {
          event.preventDefault();
          undoEditor(editor);
        } else if (key === "y" || (key === "z" && event.shiftKey)) {
          event.preventDefault();
          redoEditor(editor);
        }
      });
      setEditorEmptyState(editor);
      resetHistory(editor);
    });

    document.addEventListener("selectionchange", function () {
      editors.forEach(rememberEditorSelection);
    });

    $$("[data-editor-toolbar]").forEach(function (toolbar) {
      toolbar.addEventListener("mousedown", function (event) {
        if (event.target.closest("[data-chapter-format], [data-editor-action]")) {
          event.preventDefault();
        }
      });
      toolbar.addEventListener("click", function (event) {
        var actionButton = event.target.closest("[data-editor-action]");
        var formatButton = event.target.closest("[data-chapter-format]");
        if (!actionButton && !formatButton) {
          return;
        }
        var editor = document.getElementById(toolbar.getAttribute("data-editor-toolbar"));
        if (!editor) {
          return;
        }
        if (actionButton && toolbar.contains(actionButton)) {
          var action = actionButton.getAttribute("data-editor-action");
          if (action === "undo") {
            undoEditor(editor);
          } else if (action === "redo") {
            redoEditor(editor);
          }
          return;
        }
        if (formatButton && toolbar.contains(formatButton)) {
          applyChapterFormat(editor, formatButton.getAttribute("data-chapter-format"));
        }
      });
    });
  }

  function sortAnnouncements(list) {
    return list.map(function (item, index) {
      return { item: item, index: index };
    }).sort(function (a, b) {
      if (a.item.date === b.item.date) {
        return a.index - b.index;
      }
      if (!a.item.date) {
        return 1;
      }
      if (!b.item.date) {
        return -1;
      }
      return a.item.date < b.item.date ? 1 : -1;
    }).map(function (entry) {
      return entry.item;
    });
  }

  function hydrateAnnouncements(source) {
    var list = Array.isArray(source.announcements) ? source.announcements : [];
    if (!list.length && source.announcement && typeof source.announcement === "object" && source.announcement.title) {
      list = [Object.assign({ id: "ann-1" }, source.announcement)];
    }
    return sortAnnouncements(list.filter(function (item) {
      return item && typeof item === "object" && String(item.title || "").trim();
    }).map(function (item, index) {
      return {
        id: String(item.id || "").trim() || "ann-" + (index + 1),
        title: String(item.title || "").trim(),
        body: String(item.body || "").trim(),
        date: String(item.date || "").slice(0, 10),
        updatedAt: String(item.updatedAt || "").trim(),
        visible: item.visible !== false
      };
    }));
  }

  function hydrateEditorLetter(source) {
    var value = source && typeof source === "object" ? source : {};
    return {
      title: String(value.title || "").trim(),
      body: String(value.body || "").trim(),
      date: String(value.date || "").slice(0, 10),
      signature: String(value.signature || "").trim()
    };
  }

  function hydrateEditorPicks(source) {
    var value = source && typeof source === "object" ? source : {};
    return {
      title: String(value.title || "").trim(),
      intro: String(value.intro || "").trim(),
      editorNote: String(value.editorNote || "").trim(),
      trendingNote: String(value.trendingNote || "").trim(),
      closing: String(value.closing || "").trim()
    };
  }

  function hydrateProducts(source) {
    var list = source && Array.isArray(source.products) ? source.products : [];
    return list.filter(function (item) { return item && typeof item === "object"; }).map(function (item) {
      var thumbnails = Array.isArray(item.thumbnails) ? item.thumbnails : [];
      return Object.assign({}, item, {
        id: String(item.id || ""),
        title: String(item.title || "").trim(),
        description: String(item.description || "").trim(),
        image: String(item.image || "").trim(),
        thumbnails: thumbnails.map(function (thumb) { return String(thumb || "").trim(); }).filter(Boolean),
        url: String(item.url || "").trim(),
        merchant: String(item.merchant || "").trim(),
        price: String(item.price == null ? "" : item.price).trim(),
        badge: String(item.badge || "").trim(),
        order: Math.max(0, Number(item.order) || 0),
        visible: item.visible !== false
      });
    });
  }

  function hydrateData(raw) {
    var source = raw && typeof raw === "object" ? raw : {};
    return {
      novels: Array.isArray(source.novels) ? source.novels : [],
      chapters: Array.isArray(source.chapters) ? source.chapters : [],
      authors: Array.isArray(source.authors) ? source.authors : [],
      home: Object.assign({ spotlight: "", latest: [], trending: [] }, source.home || {}),
      products: hydrateProducts(source),
      announcements: hydrateAnnouncements(source),
      submissions: Array.isArray(source.submissions) ? source.submissions : [],
      comments: Array.isArray(source.comments) ? source.comments : [],
      editorLetter: hydrateEditorLetter(source.editorLetter),
      editorPicks: hydrateEditorPicks(source.editorPicks)
    };
  }

  function setMode(serverActive) {
    var pill = $("#dash-mode-pill");
    var note = $("#dash-mode-note");
    apiAvailable = serverActive;

    if (!pill || !note) {
      return;
    }

    pill.classList.toggle("is-offline", !serverActive);
    pill.innerHTML = '<span aria-hidden="true"></span> ' + (serverActive ? "Mode server" : "Backend offline");
    note.textContent = serverActive
      ? "Mode server: perubahan tersimpan ke penyimpanan daring (Vercel Blob atau data/connvel.json saat lokal)."
      : "Mode lokal: backend tidak aktif. Jalankan npm start agar perubahan menulis file HTML.";
  }

  function apiRequest(method, payload) {
    var session = getSession();
    var headers = {};
    if (payload) {
      headers["Content-Type"] = "application/json";
    }
    if (session && session.token) {
      headers["Authorization"] = "Bearer " + session.token;
    }
    return window.fetch(API_STATE_URL, {
      method: method,
      cache: "no-store",
      headers: headers,
      body: payload ? JSON.stringify(payload) : undefined
    }).then(function (response) {
      return response.text().then(function (text) {
        var body = {};
        try {
          body = text ? JSON.parse(text) : {};
        } catch (error) {
          body = {};
        }
        if (!response.ok) {
          var failure = new Error(body.error || "Server mengembalikan status " + response.status + ".");
          failure.statusCode = response.status;
          throw failure;
        }
        return body;
      });
    });
  }

  function loadState() {
    return apiRequest("GET").then(function (payload) {
      DATA = hydrateData(payload.state || payload);
      setMode(true);
      mirrorState();
    }).catch(function (error) {
      if (error && error.statusCode === 401) {
        logout();
        return;
      }
      DATA = hydrateData(window.ConnvelStore ? window.ConnvelStore.load() : EMPTY_DATA);
      setMode(false);
      showToast("Backend belum aktif. Jalankan npm start untuk membuat file HTML.");
      console.warn(error);
    });
  }

  function mirrorState() {
    try {
      if (window.ConnvelStore) {
        window.ConnvelStore.save(DATA);
      }
    } catch (error) {
      /* Salinan browser hanya dipakai sebagai fallback situs publik. */
    }
  }

  function slugify(value) {
    return String(value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function uniqueNovelId(title) {
    var base = slugify(title) || "novel";
    var id = base;
    var index = 2;
    while (DATA.novels.some(function (novel) { return novel.id === id; })) {
      id = base + "-" + index;
      index += 1;
    }
    return id;
  }

  function uniqueAuthorId(name) {
    var base = slugify(name) || "penulis";
    if (base === "index") {
      base = "penulis";
    }
    var id = base;
    var index = 2;
    while (DATA.authors.some(function (author) { return author.id === id; })) {
      id = base + "-" + index;
      index += 1;
    }
    return id;
  }

  function uniqueProductId(title) {
    var base = slugify(title) || "produk";
    var id = base;
    var index = 2;
    while ((DATA.products || []).some(function (product) { return product.id === id; })) {
      id = base + "-" + index;
      index += 1;
    }
    return id;
  }

  function selectedGenres(container) {
    return $$('input[type="checkbox"]:checked', container).map(function (input) {
      return input.value;
    });
  }

  function setSelectedGenres(container, value) {
    var selected = String(value || "").split(",").map(function (item) {
      return item.trim();
    }).filter(Boolean);

    $$('input[type="checkbox"]', container).forEach(function (input) {
      input.checked = selected.indexOf(input.value) !== -1;
    });
  }

  function joinGenres(values) {
    var seen = {};
    var result = [];
    values.forEach(function (value) {
      var genre = String(value || "").trim();
      if (genre && !seen[genre]) {
        seen[genre] = true;
        result.push(genre);
      }
    });
    return result.join(", ");
  }

  function toDate(value) {
    if (!value) {
      return null;
    }
    var date = /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? new Date(value + "T00:00:00")
      : new Date(value);
    return isNaN(date.getTime()) ? null : date;
  }

  function formatDate(value) {
    var date = toDate(value);
    if (!date) {
      return "Belum diatur";
    }
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric"
    }).format(date);
  }

  function formatDateTime(value) {
    var date = toDate(value);
    if (!date) {
      return "Belum diatur";
    }
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }).format(date);
  }

  function todayISO() {
    return nowLocalISO().slice(0, 10);
  }

  function nowLocalISO() {
    var now = new Date();
    var local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 19);
  }

  function novelById(id) {
    return DATA.novels.find(function (novel) { return novel.id === id; }) || null;
  }

  function authorById(id) {
    return DATA.authors.find(function (author) { return author.id === id; }) || null;
  }

  function authorSrc(author) {
    var photo = String((author && author.photo) || "");
    if (!photo) {
      return "";
    }
    if (photo.indexOf("data:") === 0 || photo.charAt(0) === "/") {
      return photo;
    }
    return "../" + photo.replace(/^(\.\.\/)+/, "");
  }

  function productSrc(value) {
    var source = String(value || "");
    if (!source) {
      return "";
    }
    if (source.indexOf("data:") === 0 || source.charAt(0) === "/" || /^https?:\/\//i.test(source)) {
      return source;
    }
    return "../" + source.replace(/^(\.\.\/)+/, "");
  }

  function authorInitials(author) {
    var source = String((author && author.penName) || (author && author.name) || "?").trim();
    var parts = source.split(/\s+/).filter(Boolean);
    if (parts.length > 1) {
      return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
    }
    return source.slice(0, 2).toUpperCase() || "?";
  }

  function authorThumb(author, extraClass) {
    var classes = "novel-thumb" + (extraClass ? " " + extraClass : "");
    var photo = authorSrc(author);
    if (photo) {
      return '<span class="' + classes + '"><img src="' + escapeHtml(photo) + '" alt=""></span>';
    }
    return '<span class="' + classes + ' novel-thumb--fallback" aria-hidden="true">' +
      escapeHtml(authorInitials(author)) + "</span>";
  }

  function chaptersFor(novelId) {
    return DATA.chapters
      .filter(function (chapter) { return chapter.novelId === novelId; })
      .slice()
      .sort(function (a, b) { return Number(a.number) - Number(b.number); });
  }

  function currentNovel() {
    return novelById(selectedNovelId);
  }

  function posterSrc(novel) {
    if (!novel || !novel.poster) {
      return "";
    }
    if (novel.poster.indexOf("data:") === 0 || novel.poster.charAt(0) === "/") {
      return novel.poster;
    }
    return "../" + novel.poster.replace(/^(\.\.\/)+/, "");
  }

  function thumbMarkup(novel, extraClass) {
    var classes = "novel-thumb" + (extraClass ? " " + extraClass : "");
    if (novel && novel.poster) {
      return '<span class="' + classes + '"><img src="' + escapeHtml(posterSrc(novel)) + '" alt=""></span>';
    }
    return '<span class="' + classes + ' novel-thumb--fallback" aria-hidden="true">' +
      escapeHtml((novel && novel.title ? novel.title.charAt(0) : "?").toUpperCase()) +
      "</span>";
  }

  function resetPosterPreview() {
    var preview = $("#poster-preview");
    preview.classList.remove("has-image");
    preview.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#dash-icon-image"/></svg><span>Pilih gambar</span>';
  }

  function showPosterPreview(source) {
    var preview = $("#poster-preview");
    preview.classList.add("has-image");
    preview.innerHTML = '<img src="' + escapeHtml(source) + '" alt="Pratinjau poster">';
  }

  function showToast(message) {
    var toast = $("#dash-toast");
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toast.classList.remove("is-visible");
    }, 3200);
  }

  function commit(message) {
    if (!apiAvailable) {
      try {
        mirrorState();
        if (message) {
          showToast(message + " (hanya tersimpan di browser)");
        }
        return Promise.resolve(true);
      } catch (error) {
        showToast("Data gagal disimpan. Penyimpanan browser mungkin penuh.");
        return Promise.resolve(false);
      }
    }

    var previousSelection = selectedNovelId;
    return apiRequest("PUT", DATA).then(function (payload) {
      DATA = hydrateData(payload.state || DATA);
      if (selectedNovelId === previousSelection && !novelById(selectedNovelId)) {
        selectedNovelId = DATA.novels.length ? DATA.novels[0].id : "";
      }
      mirrorState();
      if (message) {
        showToast(message);
      }
      return true;
    }).catch(function (error) {
      if (error && error.statusCode === 401) {
        showToast("Sesi kunci admin berakhir. Silakan masuk kembali.");
        window.setTimeout(logout, 1200);
        return false;
      }
      showToast("Gagal menyimpan ke server: " + error.message);
      return false;
    });
  }

  function setStatus(element, message, timerName) {
    element.textContent = message;
    element.classList.add("is-visible");
    if (timerName === "home") {
      window.clearTimeout(homeStatusTimer);
      homeStatusTimer = window.setTimeout(function () {
        element.textContent = "";
        element.classList.remove("is-visible");
      }, 3600);
    }
    if (timerName === "novel") {
      window.clearTimeout(novelStatusTimer);
      novelStatusTimer = window.setTimeout(function () {
        element.textContent = "";
        element.classList.remove("is-visible");
      }, 3600);
    }
    if (timerName === "announcement") {
      window.clearTimeout(announcementStatusTimer);
      announcementStatusTimer = window.setTimeout(function () {
        element.textContent = "";
        element.classList.remove("is-visible");
      }, 3600);
    }
    if (timerName === "editor") {
      window.clearTimeout(editorStatusTimer);
      editorStatusTimer = window.setTimeout(function () {
        element.textContent = "";
        element.classList.remove("is-visible");
      }, 3600);
    }
  }

  function getSession() {
    try {
      return JSON.parse(window.sessionStorage.getItem(SESSION_KEY));
    } catch (error) {
      return null;
    }
  }

  function logout() {
    window.sessionStorage.removeItem(SESSION_KEY);
    window.location.replace("/HSBdu634NSD23r57mDNmeokf/oKSxm/Sndnj0/");
  }

  function openSidebar() {
    var sidebar = $("#dash-sidebar");
    var scrim = $("#sidebar-scrim");
    sidebar.classList.add("is-open");
    scrim.hidden = false;
    document.body.classList.add("dash-nav-open");
    $("#sidebar-open").setAttribute("aria-expanded", "true");
  }

  function closeSidebar() {
    var sidebar = $("#dash-sidebar");
    var scrim = $("#sidebar-scrim");
    sidebar.classList.remove("is-open");
    scrim.hidden = true;
    document.body.classList.remove("dash-nav-open");
    $("#sidebar-open").setAttribute("aria-expanded", "false");
  }

  function syncBerandaNav(view) {
    var parent = $('[data-nav-group="beranda"]');
    var submenu = $("#nav-group-beranda");
    if (!parent || !submenu) {
      return;
    }
    var active = view === "beranda" || view === "surat-pilihan";
    parent.classList.toggle("has-active", active);
    parent.setAttribute("aria-expanded", active ? "true" : "false");
    submenu.hidden = !active;
  }

  function setView(view, updateLocation) {
    if (!VIEWS[view]) {
      view = "ringkasan";
    }
    currentView = view;
    syncBerandaNav(view);

    $$("[data-view-panel]").forEach(function (panel) {
      panel.hidden = panel.getAttribute("data-view-panel") !== view;
    });

    $$("[data-view]").forEach(function (button) {
      var active = button.getAttribute("data-view") === view;
      button.classList.toggle("is-active", active);
      if (active) {
        button.setAttribute("aria-current", "page");
      } else {
        button.removeAttribute("aria-current");
      }
    });

    $("#current-view-label").textContent = VIEWS[view].label;
    $("#dash-view-title").textContent = VIEWS[view].title;
    document.title = VIEWS[view].label + " - Dashboard Connvel";

    if (updateLocation !== false) {
      try {
        window.history.replaceState(null, "", "#" + view);
      } catch (error) {
        /* Riwayat tidak tersedia pada beberapa konteks file lokal. */
      }
    }

    if (view === "ringkasan") {
      renderSummary();
    } else if (view === "beranda") {
      renderHome();
    } else if (view === "katalog") {
      renderCatalog();
    } else if (view === "novel") {
      renderNovelSelect();
    } else if (view === "penulis") {
      renderAuthors();
    } else if (view === "kotak-masuk") {
      renderInbox();
    } else if (view === "komentar") {
      renderComments();
    } else if (view === "pengumuman") {
      renderAnnouncement();
    } else if (view === "produk") {
      renderProducts();
    } else if (view === "surat-pilihan") {
      renderEditor();
    }

    closeSidebar();
  }

  function renderSummary() {
    var visibleNovels = DATA.novels.filter(function (novel) { return novel.visible; }).length;
    var totalChapters = DATA.novels.reduce(function (total, novel) {
      return total + (Number(novel.chapters) || 0);
    }, 0);
    var publishedChapters = DATA.chapters.filter(function (chapter) { return chapter.published; }).length;
    var draftChapters = DATA.chapters.filter(function (chapter) { return !chapter.published; }).length;
    var newSubmissions = DATA.submissions.filter(function (submission) { return submission.status === "baru"; }).length;

    var stats = [
      {
        label: "Total novel",
        value: DATA.novels.length,
        detail: visibleNovels + " tampil di katalog",
        icon: "dash-icon-book"
      },
      {
        label: "Total bab",
        value: totalChapters,
        detail: DATA.chapters.length + " bab tercatat di editor",
        icon: "dash-icon-layers"
      },
      {
        label: "Bab terbit",
        value: publishedChapters,
        detail: draftChapters + " bab masih draf",
        icon: "dash-icon-check"
      },
      {
        label: "Kiriman baru",
        value: newSubmissions,
        detail: DATA.submissions.length + " total di kotak masuk",
        icon: "dash-icon-inbox"
      }
    ];

    $("#stats-grid").innerHTML = stats.map(function (stat) {
      return '<article class="stat-card">' +
        '<span class="stat-icon" aria-hidden="true"><svg class="icon"><use href="#' + stat.icon + '"/></svg></span>' +
        '<p class="stat-label">' + escapeHtml(stat.label) + "</p>" +
        '<strong class="stat-value">' + escapeHtml(stat.value) + "</strong>" +
        '<span class="stat-detail">' + escapeHtml(stat.detail) + "</span>" +
        "</article>";
    }).join("");

    var pending = DATA.chapters
      .filter(function (chapter) { return !chapter.published; })
      .slice()
      .sort(function (a, b) {
        return (toDate(a.date) || new Date(0)) - (toDate(b.date) || new Date(0));
      })
      .slice(0, 5);

    if (!pending.length) {
      $("#pending-chapters").innerHTML = '<li class="mini-empty">Semua bab sudah dirilis. Ruang tunggu sedang tenang.</li>';
    } else {
      $("#pending-chapters").innerHTML = pending.map(function (chapter) {
        var novel = novelById(chapter.novelId);
        return '<li class="mini-item">' +
          '<span class="mini-item-icon" aria-hidden="true"><svg class="icon"><use href="#dash-icon-layers"/></svg></span>' +
          "<div><strong>" + escapeHtml(chapter.title) + "</strong>" +
          "<span>" + escapeHtml(novel ? novel.title : "Novel") + " · Bab " + escapeHtml(chapter.number) + "</span></div>" +
          '<span class="mini-date">' + escapeHtml(formatDate(chapter.date)) + "</span>" +
          "</li>";
      }).join("");
    }

    var recent = DATA.submissions
      .slice()
      .sort(function (a, b) {
        return (toDate(b.date) || new Date(0)) - (toDate(a.date) || new Date(0));
      })
      .slice(0, 3);

    if (!recent.length) {
      $("#recent-submissions").innerHTML = '<li class="mini-empty">Belum ada kiriman penulis.</li>';
    } else {
      $("#recent-submissions").innerHTML = recent.map(function (submission) {
        return '<li class="mini-item">' +
          '<span class="mini-item-icon" aria-hidden="true">' + escapeHtml((submission.name || "?").charAt(0).toUpperCase()) + "</span>" +
          "<div><strong>" + escapeHtml(submission.novelTitle) + "</strong>" +
          "<span>" + escapeHtml(submission.name) + " · " + escapeHtml(formatDate(submission.date)) + "</span></div>" +
          '<span class="status-pill ' + (submission.status === "baru" ? "is-new" : "is-read") + '">' +
          (submission.status === "baru" ? "Baru" : "Dibaca") + "</span>" +
          "</li>";
      }).join("");
    }

    var newCount = newSubmissions;
    var badge = $("#nav-inbox-count");
    badge.textContent = newCount > 9 ? "9+" : String(newCount);
    badge.hidden = newCount === 0;
  }

  function renderHome() {
    var visibleNovels = DATA.novels.filter(function (novel) { return novel.visible; });
    var visibleIds = visibleNovels.map(function (novel) { return novel.id; });

    var latest = DATA.home.latest.filter(function (id) {
      return visibleIds.indexOf(id) !== -1;
    }).slice(0, MAX_LATEST);

    var trending = DATA.home.trending.filter(function (id) {
      return visibleIds.indexOf(id) !== -1;
    }).slice(0, MAX_TRENDING);

    renderHomeChoices($("#latest-options"), latest, MAX_LATEST, "latest");
    renderHomeChoices($("#trending-options"), trending, MAX_TRENDING, "trending");

    var spotlight = DATA.home.spotlight;
    if (visibleIds.indexOf(spotlight) === -1) {
      spotlight = visibleIds[0] || "";
    }

    $("#editor-pick-select").innerHTML = visibleNovels.length
      ? visibleNovels.map(function (novel) {
        return '<option value="' + escapeHtml(novel.id) + '"' +
          (novel.id === spotlight ? " selected" : "") + ">" +
          escapeHtml(novel.title) + "</option>";
      }).join("")
      : '<option value="">Belum ada novel yang tampil</option>';

    $("#home-status").textContent = "";
    $("#home-status").classList.remove("is-visible");
  }

  function renderHomeChoices(container, selectedIds, max, group) {
    var visibleNovels = DATA.novels.filter(function (novel) { return novel.visible; });
    var selected = selectedIds.slice(0, max);

    if (!visibleNovels.length) {
      container.innerHTML = '<p class="empty-inline">Tampilkan setidaknya satu novel di katalog terlebih dahulu.</p>';
      return;
    }

    container.innerHTML = visibleNovels.map(function (novel) {
      var checked = selected.indexOf(novel.id) !== -1;
      return '<label class="novel-check' + (checked ? " is-selected" : "") + '">' +
        '<input type="checkbox" value="' + escapeHtml(novel.id) + '" data-home-group="' + group + '"' +
        (checked ? " checked" : "") + ">" +
        '<span class="novel-check-body">' +
        thumbMarkup(novel, "novel-thumb--check") +
        '<span class="novel-check-copy"><strong>' + escapeHtml(novel.title) + "</strong>" +
        "<span>" + escapeHtml(novel.author) + " · " + escapeHtml(novel.genre) + "</span></span>" +
        '<span class="novel-check-mark" aria-hidden="true"><svg class="icon"><use href="#dash-icon-check"/></svg></span>' +
        "</span>" +
        "</label>";
    }).join("");

    syncHomeLimit(container, group === "latest" ? MAX_LATEST : MAX_TRENDING);
  }

  function syncHomeLimit(container, max) {
    var checked = container.querySelectorAll('input[type="checkbox"]:checked').length;
    var group = container.getAttribute("id") === "latest-options" ? "latest" : "trending";
    var limitReached = checked >= max;
    var counter = group === "latest" ? $("#latest-count") : $("#trending-count");

    $$("input[type='checkbox']", container).forEach(function (input) {
      input.disabled = !input.checked && limitReached;
      input.closest(".novel-check").classList.toggle("is-selected", input.checked);
    });

    counter.textContent = checked + " / " + max;
    counter.classList.toggle("is-full", limitReached);
  }

  function handleHomeChoiceChange(event) {
    var input = event.target.closest('input[data-home-group]');
    if (!input) {
      return;
    }
    var container = input.closest(".novel-check-grid");
    var group = input.getAttribute("data-home-group");
    var max = group === "latest" ? MAX_LATEST : MAX_TRENDING;
    var checked = container.querySelectorAll('input[type="checkbox"]:checked').length;

    if (checked > max) {
      input.checked = false;
      showToast("Maksimal " + max + " novel untuk bagian ini.");
    }

    syncHomeLimit(container, max);
  }

  function renderCatalog() {
    var query = $("#catalog-search").value.trim().toLowerCase();
    var novels = DATA.novels.filter(function (novel) {
      if (!query) {
        return true;
      }
      return [novel.title, novel.author, novel.genre, novel.synopsis].join(" ").toLowerCase().indexOf(query) !== -1;
    });

    $("#novel-table-body").innerHTML = novels.map(function (novel) {
      return "<tr>" +
        '<td><div class="novel-cell">' +
        thumbMarkup(novel) +
        '<div class="novel-cell-copy"><strong>' + escapeHtml(novel.title) + "</strong>" +
        "<span>" + escapeHtml(novel.author) + "</span></div>" +
        "</div></td>" +
        '<td><span class="genre-pill">' + escapeHtml(novel.genre) + "</span></td>" +
        "<td>" + escapeHtml(novel.chapters) + " bab</td>" +
        '<td><span class="status-pill ' + (novel.visible ? "is-live" : "is-hidden") + '">' +
        (novel.visible ? "Tampil" : "Disembunyikan") + "</span></td>" +
        '<td><div class="row-actions">' +
        '<button class="icon-button" type="button" data-edit-novel="' + escapeHtml(novel.id) + '" aria-label="Edit ' + escapeHtml(novel.title) + '">' +
        '<svg class="icon" aria-hidden="true"><use href="#dash-icon-edit"/></svg></button>' +
        '<button class="table-action" type="button" data-toggle-novel="' + escapeHtml(novel.id) + '">' +
        (novel.visible ? "Sembunyikan" : "Tampilkan") + "</button>" +
        '<button class="icon-button icon-button--danger" type="button" data-delete-novel="' + escapeHtml(novel.id) + '" aria-label="Hapus ' + escapeHtml(novel.title) + '">' +
        '<svg class="icon" aria-hidden="true"><use href="#dash-icon-trash"/></svg></button>' +
        "</div></td>" +
        "</tr>";
    }).join("");

    $("#catalog-empty").hidden = novels.length !== 0;
  }

  function renderAuthors() {
    var query = $("#author-dash-search").value.trim().toLowerCase();
    var authors = DATA.authors.filter(function (author) {
      if (!query) {
        return true;
      }
      return [author.name, author.penName, author.genre, (author.works || []).join(" ")]
        .join(" ")
        .toLowerCase()
        .indexOf(query) !== -1;
    });

    $("#author-table-body").innerHTML = authors.map(function (author) {
      var displayName = author.name || author.penName || "Penulis";
      var works = Array.isArray(author.works) ? author.works : [];
      return "<tr>" +
        '<td><div class="novel-cell">' + authorThumb(author) +
        '<div class="novel-cell-copy"><strong>' + escapeHtml(displayName) + "</strong>" +
        "<span>Profil penulis</span></div></div></td>" +
        "<td>" + escapeHtml(author.penName || "—") + "</td>" +
        '<td><span class="genre-pill">' + escapeHtml(author.genre || "Umum") + "</span></td>" +
        "<td>" + escapeHtml(works.length) + " karya</td>" +
        '<td><span class="status-pill ' + (author.visible !== false ? "is-live" : "is-hidden") + '">' +
        (author.visible !== false ? "Tampil" : "Disembunyikan") + "</span></td>" +
        '<td><div class="row-actions">' +
        '<button class="icon-button" type="button" data-edit-author="' + escapeHtml(author.id) + '" aria-label="Edit ' + escapeHtml(displayName) + '">' +
        '<svg class="icon" aria-hidden="true"><use href="#dash-icon-edit"/></svg></button>' +
        '<button class="table-action" type="button" data-toggle-author="' + escapeHtml(author.id) + '">' +
        (author.visible !== false ? "Sembunyikan" : "Tampilkan") + "</button>" +
        '<button class="icon-button icon-button--danger" type="button" data-delete-author="' + escapeHtml(author.id) + '" aria-label="Hapus ' + escapeHtml(displayName) + '">' +
        '<svg class="icon" aria-hidden="true"><use href="#dash-icon-trash"/></svg></button>' +
        "</div></td></tr>";
    }).join("");

    $("#author-dash-empty").hidden = authors.length !== 0;
  }

  function productById(id) {
    return (DATA.products || []).find(function (product) { return product.id === id; }) || null;
  }

  function productThumb(product) {
    var image = product && product.image ? String(product.image).trim() : "";
    if (image) {
      return '<span class="novel-thumb"><img src="' + escapeHtml(image) + '" alt=""></span>';
    }
    return '<span class="novel-thumb novel-thumb--fallback" aria-hidden="true">' +
      escapeHtml((product && product.title ? product.title.charAt(0) : "?").toUpperCase()) + "</span>";
  }

  function renderProducts() {
    var query = $("#product-search").value.trim().toLowerCase();
    var products = (DATA.products || []).filter(function (product) {
      if (!query) {
        return true;
      }
      return [product.title, product.description, product.merchant, product.badge, product.price, product.url]
        .join(" ")
        .toLowerCase()
        .indexOf(query) !== -1;
    }).sort(function (a, b) {
      var difference = (Number(a.order) || 0) - (Number(b.order) || 0);
      return difference || String(a.title || "").localeCompare(String(b.title || ""));
    });

    $("#product-table-body").innerHTML = products.map(function (product) {
      var isVisible = product.visible !== false;
      return "<tr>" +
        '<td><div class="novel-cell">' + productThumb(product) +
        '<div class="novel-cell-copy"><strong>' + escapeHtml(product.title) + "</strong></div></div></td>" +
        "<td>" + escapeHtml(product.merchant || "—") + "</td>" +
        "<td>" + escapeHtml(product.price || "—") + "</td>" +
        "<td>" + escapeHtml(Number(product.order) || 0) + "</td>" +
        '<td><span class="status-pill ' + (isVisible ? "is-live" : "is-hidden") + '">' +
        (isVisible ? "Tampil" : "Disembunyikan") + "</span></td>" +
        '<td><div class="row-actions">' +
        '<button class="icon-button" type="button" data-edit-product="' + escapeHtml(product.id) +
        '" aria-label="Edit ' + escapeHtml(product.title) + '">' +
        '<svg class="icon" aria-hidden="true"><use href="#dash-icon-edit"/></svg></button>' +
        '<button class="table-action" type="button" data-toggle-product="' + escapeHtml(product.id) + '">' +
        (isVisible ? "Sembunyikan" : "Tampilkan") + "</button>" +
        '<button class="icon-button icon-button--danger" type="button" data-delete-product="' + escapeHtml(product.id) +
        '" aria-label="Hapus ' + escapeHtml(product.title) + '">' +
        '<svg class="icon" aria-hidden="true"><use href="#dash-icon-trash"/></svg></button>' +
        "</div></td></tr>";
    }).join("");

    $("#product-empty").hidden = products.length !== 0;
  }

  function renderNovelSelect() {
    var select = $("#novel-select");
    if (!DATA.novels.length) {
      selectedNovelId = "";
      select.innerHTML = '<option value="">Belum ada novel</option>';
      select.disabled = true;
      renderNovelEditor();
      return;
    }

    select.disabled = false;
    if (!novelById(selectedNovelId)) {
      selectedNovelId = DATA.novels[0].id;
    }

    select.innerHTML = DATA.novels.map(function (novel) {
      return '<option value="' + escapeHtml(novel.id) + '">' +
        escapeHtml(novel.title) + (novel.visible ? "" : " (disembunyikan)") + "</option>";
    }).join("");
    select.value = selectedNovelId;

    renderNovelEditor();
  }

  function renderNovelEditor() {
    var novel = currentNovel();
    var form = $("#novel-detail-form");
    var controls = $$("input, select, textarea, button", form);

    if (!novel) {
      controls.forEach(function (control) { control.disabled = true; });
      $("#novel-title").value = "";
      $("#novel-author").value = "";
      setSelectedGenres($("#novel-genre"), "Fantasi");
      $("#novel-status").value = "Ongoing";
      $("#novel-type").value = "Novel";
      $("#novel-chapters").value = "";
      $("#novel-synopsis").value = "";
      $("#chapter-subtitle").textContent = "Tambahkan novel terlebih dahulu untuk mengelola bab.";
      $("#chapter-table-body").innerHTML = "";
      $("#chapter-empty").hidden = false;
      $("#chapter-empty").textContent = "Belum ada novel di katalog.";
      $("#add-chapter-button").disabled = true;
      $("#release-preview").innerHTML = '<p class="empty-inline">Belum ada alur baca untuk ditampilkan.</p>';
      return;
    }

    controls.forEach(function (control) { control.disabled = false; });
    $("#novel-title").value = novel.title;
    $("#novel-author").value = novel.author;
    setSelectedGenres($("#novel-genre"), novel.genre);
    $("#novel-status").value = novel.status || "Ongoing";
    $("#novel-type").value = novel.type || "Novel";
    $("#novel-chapters").value = novel.chapters || 0;
    $("#novel-synopsis").value = novel.synopsis || "";
    $("#novel-status-message").textContent = "";
    $("#chapter-subtitle").textContent = "Bab untuk " + novel.title + ".";
    $("#add-chapter-button").disabled = false;

    renderChapterTable();
    renderReleasePreview();
  }

  function renderChapterTable() {
    var novel = currentNovel();
    var chapters = novel ? chaptersFor(novel.id).sort(function (a, b) {
      return Number(b.number) - Number(a.number);
    }) : [];

    if (!novel || !chapters.length) {
      $("#chapter-table-body").innerHTML = "";
      $("#chapter-empty").hidden = false;
      $("#chapter-empty").textContent = novel
        ? "Belum ada bab untuk novel ini. Tambahkan bab pertama."
        : "Belum ada novel di katalog.";
      return;
    }

    $("#chapter-empty").hidden = true;
    $("#chapter-table-body").innerHTML = chapters.map(function (chapter) {
      var excerpt = contentToText(chapter.content).replace(/\s+/g, " ").trim();
      if (excerpt.length > 90) {
        excerpt = excerpt.slice(0, 90) + "...";
      }
      return "<tr>" +
        '<td><span class="chapter-number">Bab ' + escapeHtml(chapter.number) + "</span></td>" +
        '<td><div class="chapter-cell"><strong>' + escapeHtml(chapter.title) + "</strong>" +
        '<span>' + escapeHtml(excerpt || "Belum ada isi naskah.") + "</span></div></td>" +
        "<td>" + escapeHtml(formatDate(chapter.date)) + "</td>" +
        '<td><label class="switch-field switch-field--table">' +
        '<span class="switch">' +
        '<input type="checkbox" data-chapter-toggle="' + escapeHtml(chapter.id) + '"' +
        (chapter.published ? " checked" : "") + ">" +
        '<span class="switch-track" aria-hidden="true"></span>' +
        "</span>" +
        '<span class="switch-state ' + (chapter.published ? "is-live" : "is-draft") + '">' +
        (chapter.published ? "Terbit" : "Draf") + "</span>" +
        "</label></td>" +
        '<td><div class="row-actions">' +
        '<button class="icon-button" type="button" data-edit-chapter="' + escapeHtml(chapter.id) + '" aria-label="Edit naskah bab ' + escapeHtml(chapter.number) + '">' +
        '<svg class="icon" aria-hidden="true"><use href="#dash-icon-edit"/></svg></button>' +
        '<button class="icon-button icon-button--danger" type="button" data-delete-chapter="' + escapeHtml(chapter.id) + '" aria-label="Hapus bab ' + escapeHtml(chapter.number) + '">' +
        '<svg class="icon" aria-hidden="true"><use href="#dash-icon-trash"/></svg></button>' +
        "</div></td>" +
        "</tr>";
    }).join("");
  }

  function renderReleasePreview() {
    var novel = currentNovel();
    var container = $("#release-preview");

    if (!novel) {
      container.innerHTML = '<p class="empty-inline">Belum ada alur baca untuk ditampilkan.</p>';
      return;
    }

    var chapters = chaptersFor(novel.id);
    if (!chapters.length) {
      container.innerHTML = '<p class="empty-inline">Belum ada bab. Tambahkan bab untuk melihat alur rilis.</p>';
      return;
    }

    var firstPublished = chapters.find(function (chapter) { return chapter.published; }) || chapters[0];
    var next = chapters.find(function (chapter) {
      return Number(chapter.number) === Number(firstPublished.number) + 1;
    });
    var unlocked = Boolean(next && next.published);

    container.innerHTML =
      '<p class="release-preview-label">Pratinjau alur dari bab terbit pertama</p>' +
      '<div class="release-flow">' +
      '<div class="release-node">' +
      '<span class="release-node-label">Bab ' + escapeHtml(firstPublished.number) + "</span>" +
      "<strong>" + escapeHtml(firstPublished.title) + "</strong>" +
      '<span class="status-pill ' + (firstPublished.published ? "is-live" : "is-draft") + '">' +
      (firstPublished.published ? "Terbit" : "Draf") + "</span>" +
      "</div>" +
      '<span class="release-arrow" aria-hidden="true">→</span>' +
      '<div class="release-node">' +
      '<span class="release-node-label">' + (next ? "Bab " + escapeHtml(next.number) : "Belum ada") + "</span>" +
      "<strong>" + escapeHtml(next ? next.title : "Bab berikutnya") + "</strong>" +
      '<span class="status-pill ' + (next ? (next.published ? "is-live" : "is-draft") : "is-hidden") + '">' +
      (next ? (next.published ? "Terbit" : "Draf") : "Belum dibuat") + "</span>" +
      "</div>" +
      "</div>" +
      '<p class="release-verdict ' + (unlocked ? "is-open" : "is-locked") + '">' +
      (unlocked
        ? '<svg class="icon" aria-hidden="true"><use href="#dash-icon-check"/></svg> Tombol Selanjutnya akan aktif di halaman baca.'
        : '<svg class="icon" aria-hidden="true"><use href="#dash-icon-close"/></svg> Tombol Selanjutnya tetap nonaktif sampai bab tujuan dirilis.') +
      "</p>";
  }

  function renderInbox() {
    var filter = $("#submission-filter").value;
    var submissions = DATA.submissions.slice().sort(function (a, b) {
      return (toDate(b.date) || new Date(0)) - (toDate(a.date) || new Date(0));
    });

    if (filter !== "semua") {
      submissions = submissions.filter(function (submission) {
        return submission.status === filter;
      });
    }

    $("#submission-list").innerHTML = submissions.map(function (submission) {
      var isNew = submission.status === "baru";
      var mailSubject = encodeURIComponent("Naskah " + submission.novelTitle + " - Connvel");
      return '<article class="submission-card' + (isNew ? " is-new" : "") + '">' +
        '<div class="submission-head">' +
        '<div class="submission-title">' +
        '<span class="status-pill ' + (isNew ? "is-new" : "is-read") + '">' + (isNew ? "Baru" : "Dibaca") + "</span>" +
        "<h3>" + escapeHtml(submission.novelTitle) + "</h3>" +
        "<p>" + escapeHtml(submission.chapter) + "</p>" +
        "</div>" +
        '<time datetime="' + escapeHtml(submission.date) + '">' + escapeHtml(formatDateTime(submission.date)) + "</time>" +
        "</div>" +
        '<div class="submission-author">' +
        '<span class="submission-avatar" aria-hidden="true">' + escapeHtml((submission.name || "?").charAt(0).toUpperCase()) + "</span>" +
        "<div><strong>" + escapeHtml(submission.name) + "</strong>" +
        "<span>" + escapeHtml(submission.email) + " · " + escapeHtml(submission.phone) + "</span></div>" +
        "</div>" +
        '<p class="submission-message">' + escapeHtml(submission.message) + "</p>" +
        '<div class="submission-actions">' +
        (isNew
          ? '<button class="btn btn-primary btn-small" type="button" data-mark-submission="' + escapeHtml(submission.id) + '">' +
            '<svg class="icon" aria-hidden="true"><use href="#dash-icon-check"/></svg> Tandai Dibaca</button>'
          : '<span class="submission-read-note"><svg class="icon" aria-hidden="true"><use href="#dash-icon-check"/></svg> Sudah ditinjau</span>') +
        '<a class="btn btn-outline btn-small" href="mailto:' + escapeHtml(submission.email) + "?subject=" + mailSubject + '">Balas Email</a>' +
        '<button class="table-action table-action--danger" type="button" data-delete-submission="' + escapeHtml(submission.id) + '">Hapus</button>' +
        "</div>" +
        "</article>";
    }).join("");

    $("#submission-empty").hidden = submissions.length !== 0;
  }

  function commentsFor(filterId) {
    var comments = DATA.comments.slice().sort(function (a, b) {
      return (toDate(b.date) || new Date(0)) - (toDate(a.date) || new Date(0));
    });
    if (filterId && filterId !== "semua") {
      comments = comments.filter(function (comment) {
        return comment.novelId === filterId;
      });
    }
    return comments;
  }

  function renderComments() {
    var filterSelect = $("#comment-filter");
    var current = filterSelect.value;
    var known = DATA.novels.some(function (novel) { return novel.id === current; });

    filterSelect.innerHTML = ['<option value="semua">Semua novel</option>'].concat(
      DATA.novels.map(function (novel) {
        return '<option value="' + escapeHtml(novel.id) + '">' + escapeHtml(novel.title) + "</option>";
      })
    ).join("");
    filterSelect.value = known ? current : "semua";

    var comments = commentsFor(filterSelect.value);

    $("#dash-comment-list").innerHTML = comments.map(function (comment) {
      var novel = novelById(comment.novelId);
      return '<article class="submission-card">' +
        '<div class="submission-head">' +
        '<div class="submission-title">' +
        "<h3>" + escapeHtml(comment.name) + "</h3>" +
        "<p>" + escapeHtml(novel ? novel.title : "Novel") + "</p>" +
        "</div>" +
        '<time datetime="' + escapeHtml(comment.date) + '">' + escapeHtml(formatDateTime(comment.date)) + "</time>" +
        "</div>" +
        '<p class="submission-message">' + escapeHtml(comment.message) + "</p>" +
        '<div class="submission-actions">' +
        '<button class="btn btn-outline btn-small" type="button" data-edit-comment="' + escapeHtml(comment.id) + '">' +
        '<svg class="icon" aria-hidden="true"><use href="#dash-icon-edit"/></svg> Edit</button>' +
        '<button class="table-action table-action--danger" type="button" data-delete-comment="' + escapeHtml(comment.id) + '">Hapus</button>' +
        "</div>" +
        "</article>";
    }).join("");

    $("#comment-empty").hidden = comments.length !== 0;
  }

  function openCommentEditor(comment) {
    var novel = novelById(comment.novelId);
    editingCommentId = comment.id;

    $("#comment-editor-subtitle").textContent =
      (novel ? novel.title : "Novel") + " · dikirim " + formatDateTime(comment.date);
    $("#comment-editor-name").value = comment.name || "";
    $("#comment-editor-message").value = comment.message || "";
    $("#comment-form-error").textContent = "";
    $("#comment-form-error").classList.remove("is-visible");

    openDialog($("#comment-dialog"));
    window.setTimeout(function () { $("#comment-editor-name").focus(); }, 30);
  }

  function resetCommentEditor() {
    editingCommentId = "";
    $("#comment-editor-form").reset();
    $("#comment-form-error").textContent = "";
    $("#comment-form-error").classList.remove("is-visible");
  }

  function announcementById(id) {
    return (DATA.announcements || []).find(function (item) {
      return item.id === id;
    }) || null;
  }

  function renderAnnouncementList() {
    var list = sortAnnouncements(DATA.announcements || []);

    $("#announcement-list").innerHTML = list.map(function (item) {
      var isVisible = item.visible !== false;
      return '<article class="submission-card' + (isVisible ? " is-new" : "") + '">' +
        '<div class="submission-head">' +
        '<div class="submission-title">' +
        '<span class="status-pill ' + (isVisible ? "is-new" : "is-read") + '">' + (isVisible ? "Tampil" : "Disembunyikan") + "</span>" +
        "<h3>" + escapeHtml(item.title) + "</h3>" +
        "</div>" +
        '<time datetime="' + escapeHtml(item.date) + '">' + escapeHtml(formatDate(item.date) || "Tanpa tanggal") + "</time>" +
        "</div>" +
        '<p class="submission-message">' + escapeHtml(item.body) + "</p>" +
        '<div class="submission-actions">' +
        '<button class="btn btn-outline btn-small" type="button" data-edit-announcement="' + escapeHtml(item.id) + '">' +
        '<svg class="icon" aria-hidden="true"><use href="#dash-icon-edit"/></svg> Edit</button>' +
        '<button class="table-action table-action--danger" type="button" data-delete-announcement="' + escapeHtml(item.id) + '">Hapus</button>' +
        "</div>" +
        "</article>";
    }).join("");

    $("#announcement-empty").hidden = list.length !== 0;
  }

  function fillAnnouncementForm(item) {
    editingAnnouncementId = item.id;
    $("#announcement-title").value = item.title || "";
    $("#announcement-date").value = item.date || todayISO();
    $("#announcement-body").value = item.body || "";
    $("#announcement-visible").checked = item.visible !== false;
    $("#announcement-editor-kicker").textContent = "Sunting pengumuman";
    $("#announcement-editor-title").textContent = "Perbarui Kabar";
    $("#announcement-submit-label").textContent = "Simpan Perubahan";
    $("#announcement-cancel").hidden = false;
  }

  function resetAnnouncementForm() {
    editingAnnouncementId = "";
    $("#announcement-form").reset();
    $("#announcement-date").value = todayISO();
    $("#announcement-visible").checked = true;
    $("#announcement-editor-kicker").textContent = "Pengumuman baru";
    $("#announcement-editor-title").textContent = "Kabar untuk Pembaca";
    $("#announcement-submit-label").textContent = "Tambah Pengumuman";
    $("#announcement-cancel").hidden = true;
  }

  function renderAnnouncement() {
    renderAnnouncementList();
    var editing = announcementById(editingAnnouncementId);
    if (editing) {
      fillAnnouncementForm(editing);
    } else {
      resetAnnouncementForm();
    }
  }

  function renderEditor() {
    var letter = DATA.editorLetter || EMPTY_DATA.editorLetter;
    $("#editor-letter-title").value = letter.title || "";
    $("#editor-letter-date").value = letter.date || "";
    $("#editor-letter-body").value = letter.body || "";
    $("#editor-letter-signature").value = letter.signature || "";

    var picks = DATA.editorPicks || EMPTY_DATA.editorPicks;
    $("#editor-picks-title").value = picks.title || "";
    $("#editor-picks-intro").value = picks.intro || "";
    $("#editor-picks-editor-note").value = picks.editorNote || "";
    $("#editor-picks-trending-note").value = picks.trendingNote || "";
    $("#editor-picks-closing").value = picks.closing || "";

    var home = DATA.home || {};
    var editorPick = (DATA.novels || []).find(function (novel) { return novel.id === home.spotlight; });
    var trending = (home.trending || []).map(function (id) {
      return (DATA.novels || []).find(function (novel) { return novel.id === id; });
    }).filter(Boolean);

    $("#editor-picks-preview").innerHTML =
      '<p class="dash-kicker">Pilihan editor</p><p>' +
      escapeHtml(editorPick ? editorPick.title : "Belum ada novel pilihan editor.") +
      '</p><p class="dash-kicker">Trending (' + trending.length + " / " + MAX_TRENDING + ")</p><p>" +
      escapeHtml(trending.length
        ? trending.map(function (novel) { return novel.title; }).join(", ")
        : "Belum ada novel trending.") + "</p>";
  }

  function renderAll() {
    renderSummary();
    renderHome();
    renderCatalog();
    renderNovelSelect();
    renderAuthors();
    renderInbox();
    renderComments();
    renderAnnouncement();
    renderProducts();
    renderEditor();
  }

  function openDialog(dialog) {
    if (typeof dialog.showModal === "function") {
      dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
  }

  function closeDialog(dialog) {
    if (typeof dialog.close === "function") {
      dialog.close();
    } else {
      dialog.removeAttribute("open");
    }
  }

  function setNovelDialogMode(novel) {
    var editing = Boolean(novel);
    editingNovelId = editing ? novel.id : "";
    $("#novel-dialog-kicker").textContent = editing ? "Edit novel" : "Katalog baru";
    $("#novel-dialog-title").textContent = editing ? "Edit Novel" : "Tambah Novel Baru";
    $("#novel-submit-label").textContent = editing ? "Simpan Perubahan" : "Simpan Novel";
    $("#novel-submit-icon").setAttribute("href", editing ? "#dash-icon-check" : "#dash-icon-plus");
  }

  function resetNovelForm() {
    $("#novel-form").reset();
    $("#new-novel-type").value = "Novel";
    $("#new-novel-chapters").value = "0";
    $("#novel-form-error").textContent = "";
    $("#novel-form-error").classList.remove("is-visible");
    pendingPoster = "";
    $("#new-novel-poster").value = "";
    resetPosterPreview();
    setNovelDialogMode(null);
  }

  function openNovelDialog(novel) {
    resetNovelForm();

    if (novel) {
      setNovelDialogMode(novel);
      $("#new-novel-title").value = novel.title || "";
      $("#new-novel-author").value = novel.author || "";
      setSelectedGenres($("#new-novel-genre"), novel.genre);
      $("#new-novel-status").value = novel.status || "Ongoing";
      $("#new-novel-type").value = novel.type || "Novel";
      $("#new-novel-chapters").value = String(novel.chapters || 0);
      $("#new-novel-synopsis").value = novel.synopsis || "";
      pendingPoster = novel.poster || "";
      if (pendingPoster) {
        showPosterPreview(posterSrc(novel));
      }
    }

    openDialog($("#novel-dialog"));
    window.setTimeout(function () { $("#new-novel-title").focus(); }, 30);
  }

  function setAuthorDialogMode(author) {
    var editing = Boolean(author);
    editingAuthorId = editing ? author.id : "";
    $("#author-dialog-kicker").textContent = editing ? "Edit penulis" : "Penulis baru";
    $("#author-dialog-title").textContent = editing ? "Edit Penulis" : "Tambah Penulis";
  }

  function workKey(title) {
    return String(title || "").trim().toLowerCase();
  }

  function authorWorkOptionMarkup(title, novel, selected) {
    var checked = selected.some(function (item) { return workKey(item) === workKey(title); });
    var thumb = novel
      ? thumbMarkup(novel, "novel-thumb--check")
      : '<span class="novel-thumb novel-thumb--check novel-thumb--fallback" aria-hidden="true">' +
        escapeHtml(String(title || "?").charAt(0).toUpperCase()) + "</span>";
    var meta = novel
      ? escapeHtml(novel.author) + " · " + escapeHtml(novel.genre)
      : "Karya tambahan";

    return '<label class="novel-check' + (checked ? " is-selected" : "") +
      '" data-title="' + escapeHtml(workKey(title)) + '">' +
      '<input type="checkbox" value="' + escapeHtml(title) + '"' + (checked ? " checked" : "") + ">" +
      '<span class="novel-check-body">' + thumb +
      '<span class="novel-check-copy"><strong>' + escapeHtml(title) + "</strong>" +
      "<span>" + meta + "</span></span>" +
      '<span class="novel-check-mark" aria-hidden="true"><svg class="icon"><use href="#dash-icon-check"/></svg></span>' +
      "</span></label>";
  }

  function syncAuthorWorksValue() {
    var container = $("#author-work-list");
    var selected = $$('input[type="checkbox"]:checked', container).map(function (input) {
      return input.value;
    });
    $("#author-works").value = selected.slice(0, 30).join("\n");
    $$(".novel-check", container).forEach(function (option) {
      var input = option.querySelector('input[type="checkbox"]');
      option.classList.toggle("is-selected", Boolean(input && input.checked));
    });
  }

  function applyAuthorWorkFilter() {
    var term = ($("#author-work-search").value || "").trim().toLowerCase();
    var visible = 0;
    $$(".novel-check", $("#author-work-list")).forEach(function (option) {
      var haystack = (option.getAttribute("data-title") || "") + " " + option.textContent.toLowerCase();
      var show = !term || haystack.indexOf(term) !== -1;
      option.hidden = !show;
      if (show) {
        visible += 1;
      }
    });
    $("#author-work-empty").hidden = visible !== 0;
  }

  function renderAuthorWorkPicker(selected) {
    var selectedTitles = Array.isArray(selected) ? selected : [];
    var used = {};
    var options = DATA.novels.filter(function (novel) { return novel.visible !== false; }).map(function (novel) {
      used[workKey(novel.title)] = true;
      return authorWorkOptionMarkup(novel.title, novel, selectedTitles);
    });

    authorCustomWorks.forEach(function (title) {
      if (used[workKey(title)]) {
        return;
      }
      used[workKey(title)] = true;
      options.push(authorWorkOptionMarkup(title, null, selectedTitles));
    });

    $("#author-work-list").innerHTML = options.join("");
    applyAuthorWorkFilter();
    syncAuthorWorksValue();
  }

  function addAuthorWork() {
    var input = $("#author-work-custom");
    var title = input.value.trim().slice(0, 140);
    if (!title) {
      input.focus();
      return;
    }

    var existing = $$('input[type="checkbox"]', $("#author-work-list")).find(function (checkbox) {
      return workKey(checkbox.value) === workKey(title);
    });

    if (existing) {
      existing.checked = true;
    } else {
      var selected = $$('input[type="checkbox"]:checked', $("#author-work-list")).map(function (checkbox) {
        return checkbox.value;
      });
      authorCustomWorks.push(title);
      renderAuthorWorkPicker(selected.concat(title));
    }

    input.value = "";
    $("#author-work-search").value = "";
    applyAuthorWorkFilter();
    syncAuthorWorksValue();
    input.focus();
  }

  function pendingAuthorPreviewSource() {
    if (!pendingAuthorPhoto) {
      return "";
    }
    if (pendingAuthorPhoto.indexOf("data:") === 0 || pendingAuthorPhoto.charAt(0) === "/") {
      return pendingAuthorPhoto;
    }
    var original = editingAuthorId ? authorById(editingAuthorId) : null;
    if (original && original.photo === pendingAuthorPhoto) {
      return authorSrc(original);
    }
    return pendingAuthorPhoto.replace(/^(\.\.\/)+/, "");
  }

  function clampAuthorCropPosition() {
    if (!authorCrop.image) {
      return;
    }
    var width = authorCrop.image.naturalWidth * authorCrop.scale;
    var height = authorCrop.image.naturalHeight * authorCrop.scale;
    authorCrop.x = Math.min(0, Math.max(AUTHOR_PHOTO_SIZE - width, authorCrop.x));
    authorCrop.y = Math.min(0, Math.max(AUTHOR_PHOTO_SIZE - height, authorCrop.y));
  }

  function drawAuthorCrop() {
    var canvas = $("#author-crop-canvas");
    if (!canvas || !authorCrop.image) {
      return;
    }
    var context = canvas.getContext("2d");
    context.clearRect(0, 0, AUTHOR_PHOTO_SIZE, AUTHOR_PHOTO_SIZE);
    context.fillStyle = "#efe5d5";
    context.fillRect(0, 0, AUTHOR_PHOTO_SIZE, AUTHOR_PHOTO_SIZE);
    context.drawImage(
      authorCrop.image,
      authorCrop.x,
      authorCrop.y,
      authorCrop.image.naturalWidth * authorCrop.scale,
      authorCrop.image.naturalHeight * authorCrop.scale
    );
  }

  function openAuthorCrop(dataUrl) {
    var error = $("#author-form-error");
    var image = new Image();
    image.onload = function () {
      var canvas = $("#author-crop-canvas");
      canvas.width = AUTHOR_PHOTO_SIZE;
      canvas.height = AUTHOR_PHOTO_SIZE;
      authorCrop.image = image;
      authorCrop.zoom = 1;
      authorCrop.scale = Math.max(
        AUTHOR_PHOTO_SIZE / image.naturalWidth,
        AUTHOR_PHOTO_SIZE / image.naturalHeight
      );
      authorCrop.x = (AUTHOR_PHOTO_SIZE - image.naturalWidth * authorCrop.scale) / 2;
      authorCrop.y = (AUTHOR_PHOTO_SIZE - image.naturalHeight * authorCrop.scale) / 2;
      authorCrop.previousPhoto = pendingAuthorPhoto;
      authorCrop.previousSource = pendingAuthorPreviewSource();
      authorCrop.applied = false;
      $("#author-crop-zoom").value = "1";
      clampAuthorCropPosition();
      drawAuthorCrop();
      error.textContent = "";
      error.classList.remove("is-visible");
      openDialog($("#author-crop-dialog"));
    };
    image.onerror = function () {
      error.textContent = "Foto profil gagal dibaca. Coba gambar lain.";
      error.classList.add("is-visible");
      $("#author-photo").value = "";
    };
    image.src = dataUrl;
  }

  function applyAuthorCrop() {
    var canvas = $("#author-crop-canvas");
    if (!canvas || !authorCrop.image) {
      return;
    }
    drawAuthorCrop();
    pendingAuthorPhoto = canvas.toDataURL("image/jpeg", 0.86);
    resetAuthorPhotoPreview(pendingAuthorPhoto);
    authorCrop.applied = true;
    closeDialog($("#author-crop-dialog"));
  }

  function resetAuthorPhotoPreview(source) {
    var preview = $("#author-photo-preview");
    if (source) {
      preview.classList.add("has-image");
      preview.innerHTML = '<img src="' + escapeHtml(source) + '" alt="Pratinjau foto profil">';
    } else {
      preview.classList.remove("has-image");
      preview.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#dash-icon-image"/></svg><span>Pilih gambar</span>';
    }
  }

  function renderProductImageList() {
    var list = $("#product-image-list");
    if (!pendingProductImage) {
      list.innerHTML = '<p class="product-photo-empty">Belum ada foto thumbnail yang terunggah.</p>';
      $("#product-image-hint").textContent = "Belum ada foto thumbnail. Foto utama juga dipakai sebagai fallback foto rincian.";
      return;
    }

    list.innerHTML = '<div class="product-uploaded-item" data-product-image-replace title="Klik untuk mengganti">' +
      '<img src="' + escapeHtml(productSrc(pendingProductImage)) + '" alt="Foto thumbnail produk yang terunggah">' +
      '<span class="product-detail-item-tools">' +
      '<button class="product-photo-remove" type="button" data-product-image-remove aria-label="Hapus foto thumbnail">' +
      '<svg class="icon" aria-hidden="true"><use href="#dash-icon-close"/></svg></button>' +
      "</span></div>";
    $("#product-image-hint").textContent = "Klik foto untuk mengganti. Klik silang untuk menghapus.";
  }

  function resetProductImagePreview(source) {
    var preview = $("#product-image-preview");
    if (source) {
      preview.classList.add("has-image");
      preview.innerHTML = '<img src="' + escapeHtml(source) + '" alt="Pratinjau foto thumbnail produk">';
    } else {
      preview.classList.remove("has-image");
      preview.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#dash-icon-image"/></svg><span>Pilih gambar</span>';
    }
    renderProductImageList();
  }

  function renderProductDetailList(activeIndex) {
    var list = $("#product-detail-list");
    var active = typeof activeIndex === "number" ? activeIndex : -1;
    if (!pendingProductDetails.length) {
      list.innerHTML = '<p class="product-photo-empty">Belum ada foto rincian yang terunggah.</p>';
    } else {
      list.innerHTML = pendingProductDetails.map(function (value, index) {
        return '<div class="product-detail-item' + (index === active ? " is-active" : "") + '" data-detail-item="' + index + '">' +
          '<span class="product-detail-index">' + (index + 1) + "</span>" +
          '<img src="' + escapeHtml(productSrc(value)) + '" alt="Foto rincian ' + (index + 1) + '">' +
          '<span class="product-detail-item-tools">' +
          '<button class="product-detail-tool" type="button" data-detail-replace="' + index + '" aria-label="Ganti foto rincian ' + (index + 1) + '">' +
          '<svg class="icon" aria-hidden="true"><use href="#dash-icon-edit"/></svg></button>' +
          '<button class="product-photo-remove" type="button" data-detail-remove="' + index + '" aria-label="Hapus foto rincian ' + (index + 1) + '">' +
          '<svg class="icon" aria-hidden="true"><use href="#dash-icon-close"/></svg></button>' +
          "</span></div>";
      }).join("");
    }
    $("#product-thumbnails").value = pendingProductDetails.join("\n");
    $("#product-detail-hint").textContent = pendingProductDetails.length
      ? pendingProductDetails.length + " dari " + MAX_PRODUCT_DETAIL_PHOTOS + " foto rincian tersimpan. Klik silang untuk menghapus."
      : "Belum ada foto rincian.";
  }

  function clampProductCropPosition() {
    if (!productCrop.image) {
      return;
    }
    var width = productCrop.image.naturalWidth * productCrop.scale;
    var height = productCrop.image.naturalHeight * productCrop.scale;
    productCrop.x = Math.min(0, Math.max(PRODUCT_PHOTO_SIZE - width, productCrop.x));
    productCrop.y = Math.min(0, Math.max(PRODUCT_PHOTO_SIZE - height, productCrop.y));
  }

  function drawProductCrop() {
    var canvas = $("#product-crop-canvas");
    if (!canvas || !productCrop.image) {
      return;
    }
    var context = canvas.getContext("2d");
    context.clearRect(0, 0, PRODUCT_PHOTO_SIZE, PRODUCT_PHOTO_SIZE);
    context.fillStyle = "#efe5d5";
    context.fillRect(0, 0, PRODUCT_PHOTO_SIZE, PRODUCT_PHOTO_SIZE);
    context.drawImage(
      productCrop.image,
      productCrop.x,
      productCrop.y,
      productCrop.image.naturalWidth * productCrop.scale,
      productCrop.image.naturalHeight * productCrop.scale
    );
  }

  function setProductCropLabels(target) {
    var main = target.type === "main";
    var replacing = !main && target.index >= 0;
    $("#product-crop-kicker").textContent = main ? "Foto thumbnail produk" : (replacing ? "Ganti foto rincian" : "Foto rincian produk");
    $("#product-crop-title").textContent = main ? "Atur Foto Thumbnail" : (replacing ? "Ganti Foto Rincian" : "Tambah Foto Rincian");
    $("#product-crop-copy").textContent = "Geser gambar dan atur zoom agar bagian penting tetap terlihat. Foto akan dipangkas menjadi 800 × 800 px.";
  }

  function completeProductPhoto() {
    if (productCrop.finished) {
      return;
    }
    productCrop.finished = true;
    var finish = productCrop.finish;
    productCrop.finish = null;
    productPhotoQueue.shift();
    if (finish) {
      finish();
    }
    if (productPhotoQueue.length) {
      processProductPhotoQueue();
    }
  }

  function openProductPhotoCrop(dataUrl, target, finish) {
    var error = $("#product-form-error");
    var image = new Image();
    productCrop.finished = false;
    productCrop.finish = finish || null;
    productCrop.target = target;

    image.onload = function () {
      var canvas = $("#product-crop-canvas");
      canvas.width = PRODUCT_PHOTO_SIZE;
      canvas.height = PRODUCT_PHOTO_SIZE;
      productCrop.image = image;
      productCrop.zoom = 1;
      productCrop.scale = Math.max(
        PRODUCT_PHOTO_SIZE / image.naturalWidth,
        PRODUCT_PHOTO_SIZE / image.naturalHeight
      );
      productCrop.x = (PRODUCT_PHOTO_SIZE - image.naturalWidth * productCrop.scale) / 2;
      productCrop.y = (PRODUCT_PHOTO_SIZE - image.naturalHeight * productCrop.scale) / 2;
      productCrop.applied = false;
      productCrop.previousValue = target.type === "main"
        ? pendingProductImage
        : (target.index >= 0 ? pendingProductDetails[target.index] || "" : "");
      productCrop.previousSource = productSrc(productCrop.previousValue);
      $("#product-crop-zoom").value = "1";
      setProductCropLabels(target);
      clampProductCropPosition();
      drawProductCrop();
      error.textContent = "";
      error.classList.remove("is-visible");
      openDialog($("#product-crop-dialog"));
    };

    image.onerror = function () {
      error.textContent = "Foto produk gagal dibaca. Coba gambar lain.";
      error.classList.add("is-visible");
      $("#product-image-file").value = "";
      $("#product-detail-file").value = "";
      completeProductPhoto();
    };

    image.src = dataUrl;
  }

  function applyProductCrop() {
    var canvas = $("#product-crop-canvas");
    if (!canvas || !productCrop.image) {
      return;
    }
    drawProductCrop();
    var dataUrl = canvas.toDataURL("image/jpeg", 0.86);
    var target = productCrop.target || { type: "main", index: -1 };

    if (target.type === "main") {
      pendingProductImage = dataUrl;
      resetProductImagePreview(dataUrl);
    } else if (target.index >= 0 && target.index < pendingProductDetails.length) {
      pendingProductDetails[target.index] = dataUrl;
      renderProductDetailList(target.index);
    } else if (pendingProductDetails.length < MAX_PRODUCT_DETAIL_PHOTOS) {
      pendingProductDetails.push(dataUrl);
      renderProductDetailList(pendingProductDetails.length - 1);
    }

    productCrop.applied = true;
    closeDialog($("#product-crop-dialog"));
    completeProductPhoto();
  }

  function readProductPhotoFile(file, target) {
    var error = $("#product-form-error");
    productCrop.finished = false;
    error.textContent = "";
    error.classList.remove("is-visible");

    if (!file) {
      completeProductPhoto();
      return;
    }
    if (file.type.indexOf("image/") !== 0) {
      error.textContent = "Berkas foto produk harus berupa gambar.";
      error.classList.add("is-visible");
      completeProductPhoto();
      return;
    }
    if (file.size > MAX_PRODUCT_PHOTO_SOURCE_SIZE) {
      error.textContent = "Berkas sumber maksimal 12 MB. Foto akan dipangkas menjadi 800 × 800 px sebelum disimpan.";
      error.classList.add("is-visible");
      completeProductPhoto();
      return;
    }

    var reader = new FileReader();
    reader.onload = function () {
      openProductPhotoCrop(reader.result, target, function () {
        if (target.type === "main") {
          $("#product-image-file").value = "";
        } else {
          $("#product-detail-file").value = "";
        }
      });
    };
    reader.onerror = function () {
      error.textContent = "Foto produk gagal dibaca. Coba gambar lain.";
      error.classList.add("is-visible");
      completeProductPhoto();
    };
    reader.readAsDataURL(file);
  }

  function processProductPhotoQueue() {
    var next = productPhotoQueue[0];
    if (!next) {
      return;
    }
    readProductPhotoFile(next.file, next.target);
  }

  function queueProductPhotos(fileList, target) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) {
      return;
    }

    if (target.type === "main" || target.index >= 0) {
      files = files.slice(0, 1);
    } else {
      files = files.slice(0, Math.max(0, MAX_PRODUCT_DETAIL_PHOTOS - pendingProductDetails.length));
    }

    if (!files.length) {
      var error = $("#product-form-error");
      error.textContent = "Foto rincian sudah mencapai batas " + MAX_PRODUCT_DETAIL_PHOTOS + " foto.";
      error.classList.add("is-visible");
      return;
    }

    files.forEach(function (file) {
      productPhotoQueue.push({
        file: file,
        target: target.type === "detail" && target.index < 0
          ? { type: "detail", index: -1 }
          : target
      });
    });

    if (productPhotoQueue.length === 1) {
      processProductPhotoQueue();
    }
  }

  function resetAuthorForm() {
    $("#author-form").reset();
    $("#author-form-error").textContent = "";
    $("#author-form-error").classList.remove("is-visible");
    pendingAuthorPhoto = "";
    authorCustomWorks = [];
    $("#author-photo").value = "";
    $("#author-work-search").value = "";
    $("#author-work-custom").value = "";
    resetAuthorPhotoPreview("");
    renderAuthorWorkPicker([]);
    setAuthorDialogMode(null);
  }

  function openAuthorDialog(author) {
    resetAuthorForm();

    if (author) {
      setAuthorDialogMode(author);
      $("#author-name").value = author.name || "";
      $("#author-pen-name").value = author.penName || "";
      setSelectedGenres($("#author-genre"), author.genre);
      $("#author-background").value = author.background || "";
      var works = Array.isArray(author.works) ? author.works : [];
      authorCustomWorks = works.filter(function (title) {
        return !DATA.novels.some(function (novel) { return workKey(novel.title) === workKey(title); });
      });
      renderAuthorWorkPicker(works);
      $("#author-visible").checked = author.visible !== false;
      pendingAuthorPhoto = author.photo || "";
      if (pendingAuthorPhoto) {
        resetAuthorPhotoPreview(authorSrc(author));
      }
    }

    openDialog($("#author-dialog"));
    window.setTimeout(function () { $("#author-name").focus(); }, 30);
  }

  function isHttpUrl(value) {
    try {
      var parsed = new URL(String(value || "").trim());
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch (error) {
      return false;
    }
  }

  function resetProductForm() {
    $("#product-form").reset();
    $("#product-order").value = "0";
    $("#product-visible").checked = true;
    $("#product-form-error").textContent = "";
    $("#product-form-error").classList.remove("is-visible");
    $("#product-dialog-kicker").textContent = "Produk baru";
    $("#product-dialog-title").textContent = "Tambah Produk";
    $("#product-submit-label").textContent = "Simpan Produk";
    $("#product-submit-icon").setAttribute("href", "#dash-icon-plus");
    editingProductId = "";
    pendingProductImage = "";
    pendingProductDetails = [];
    productPhotoQueue.length = 0;
    pendingDetailReplaceIndex = -1;
    productCrop.image = null;
    productCrop.target = null;
    productCrop.applied = false;
    productCrop.finished = true;
    productCrop.finish = null;
    $("#product-image-file").value = "";
    $("#product-detail-file").value = "";
    resetProductImagePreview("");
    renderProductDetailList(-1);
  }

  function openProductDialog(product) {
    resetProductForm();

    if (product) {
      editingProductId = product.id;
      $("#product-dialog-kicker").textContent = "Sunting produk";
      $("#product-dialog-title").textContent = "Edit Produk";
      $("#product-submit-label").textContent = "Simpan Perubahan";
      $("#product-submit-icon").setAttribute("href", "#dash-icon-check");
      $("#product-name").value = product.title || "";
      $("#product-description").value = product.description || "";
      $("#product-url").value = product.url || "";
      $("#product-merchant").value = product.merchant || "";
      $("#product-price").value = product.price || "";
      $("#product-badge").value = product.badge || "";
      $("#product-order").value = String(Number(product.order) || 0);
      pendingProductImage = product.image || "";
      resetProductImagePreview(productSrc(pendingProductImage));
      pendingProductDetails = Array.isArray(product.thumbnails)
        ? product.thumbnails.slice(0, MAX_PRODUCT_DETAIL_PHOTOS)
        : [];
      renderProductDetailList(-1);
      $("#product-visible").checked = product.visible !== false;
    }

    openDialog($("#product-dialog"));
    window.setTimeout(function () { $("#product-name").focus(); }, 30);
  }

  function resetChapterForm() {
    var novel = currentNovel();
    var chapters = novel ? chaptersFor(novel.id) : [];
    var maxNumber = chapters.reduce(function (max, chapter) {
      return Math.max(max, Number(chapter.number) || 0);
    }, 0);

    $("#chapter-form").reset();
    $("#new-chapter-number").value = String(maxNumber + 1);
    $("#new-chapter-date").value = todayISO();
    $("#chapter-form-error").textContent = "";
    $("#chapter-form-error").classList.remove("is-visible");
    $("#chapter-dialog-title").textContent = novel ? "Tambah Bab - " + novel.title : "Tambah Bab";
    setEditorContent($("#new-chapter-content"), "");
  }

  function openChapterEditor(chapter) {
    var novel = novelById(chapter.novelId);
    editingChapterId = chapter.id;

    $("#chapter-editor-dialog-title").textContent = "Edit Naskah - Bab " + chapter.number;
    $("#chapter-editor-subtitle").textContent = (novel ? novel.title : "Novel") + " · " + chapter.title;
    $("#chapter-editor-title-field").value = chapter.title;
    $("#chapter-editor-date").value = chapter.date || "";
    setEditorContent($("#chapter-editor-content"), chapter.content);
    $("#chapter-editor-published").checked = Boolean(chapter.published);
    $("#chapter-editor-error").textContent = "";
    $("#chapter-editor-error").classList.remove("is-visible");

    openDialog($("#chapter-editor-dialog"));
    window.setTimeout(function () { $("#chapter-editor-content").focus(); }, 30);
  }

  function resetChapterEditor() {
    editingChapterId = "";
    $("#chapter-editor-form").reset();
    $("#chapter-editor-error").textContent = "";
    $("#chapter-editor-error").classList.remove("is-visible");
    setEditorContent($("#chapter-editor-content"), "");
  }

  function initEvents() {
    initChapterEditorTools();

    $$("[data-nav-group]").forEach(function (button) {
      button.addEventListener("click", function () {
        var submenu = document.getElementById("nav-group-" + button.getAttribute("data-nav-group"));
        if (!submenu) {
          return;
        }
        var expanded = button.getAttribute("aria-expanded") === "true";
        button.setAttribute("aria-expanded", expanded ? "false" : "true");
        submenu.hidden = expanded;
      });
    });

    $$("[data-view]").forEach(function (button) {
      button.addEventListener("click", function () {
        setView(button.getAttribute("data-view"));
      });
    });

    document.addEventListener("click", function (event) {
      var viewLink = event.target.closest("[data-view-link]");
      if (viewLink) {
        event.preventDefault();
        setView(viewLink.getAttribute("data-view-link"));
      }
    });

    $("#logout-button").addEventListener("click", logout);

    $("#sidebar-open").addEventListener("click", openSidebar);
    $("#sidebar-close").addEventListener("click", closeSidebar);
    $("#sidebar-scrim").addEventListener("click", closeSidebar);

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        closeSidebar();
      }
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth > 1024) {
        closeSidebar();
      }
    });

    window.addEventListener("hashchange", function () {
      var view = window.location.hash.replace("#", "");
      if (VIEWS[view] && view !== currentView) {
        setView(view, false);
      }
    });

    $("#latest-options").addEventListener("change", handleHomeChoiceChange);
    $("#trending-options").addEventListener("change", handleHomeChoiceChange);

    $("#home-form").addEventListener("submit", async function (event) {
      event.preventDefault();
      var latest = $$('#latest-options input[type="checkbox"]:checked').map(function (input) {
        return input.value;
      });
      var trending = $$('#trending-options input[type="checkbox"]:checked').map(function (input) {
        return input.value;
      });
      var spotlight = $("#editor-pick-select").value;

      if (!latest.length) {
        setStatus($("#home-status"), "Pilih minimal satu novel untuk Rilisan Terbaru.", "home");
        return;
      }
      if (!trending.length) {
        setStatus($("#home-status"), "Pilih minimal satu novel untuk Trending.", "home");
        return;
      }
      if (!spotlight) {
        setStatus($("#home-status"), "Pilih novel sorotan utama.", "home");
        return;
      }

      var previousHome = {
        latest: DATA.home.latest.slice(),
        trending: DATA.home.trending.slice(),
        spotlight: DATA.home.spotlight
      };

      DATA.home.latest = latest;
      DATA.home.trending = trending;
      DATA.home.spotlight = spotlight;

      if (await commit("Pengaturan beranda tersimpan.")) {
        setStatus($("#home-status"), "Pengaturan beranda tersimpan.", "home");
        renderSummary();
      } else {
        DATA.home = previousHome;
      }
    });

    $("#announcement-form").addEventListener("submit", async function (event) {
      event.preventDefault();
      var title = $("#announcement-title").value.trim();
      var date = $("#announcement-date").value;
      var body = $("#announcement-body").value.trim();
      var visible = $("#announcement-visible").checked;
      var updatedAt = nowLocalISO();

      if (!title) {
        setStatus($("#announcement-status"), "Judul pengumuman wajib diisi.", "announcement");
        $("#announcement-title").focus();
        return;
      }
      if (!date) {
        setStatus($("#announcement-status"), "Tanggal pengumuman wajib diisi.", "announcement");
        $("#announcement-date").focus();
        return;
      }
      if (!body) {
        setStatus($("#announcement-status"), "Isi pengumuman wajib diisi.", "announcement");
        $("#announcement-body").focus();
        return;
      }

      var previousAnnouncements = DATA.announcements.map(function (item) {
        return Object.assign({}, item);
      });
      var target = announcementById(editingAnnouncementId);
      var message;

      if (target) {
        target.title = title;
        target.body = body;
        target.date = date;
        target.updatedAt = updatedAt;
        target.visible = visible;
        message = "Pengumuman diperbarui dan tersinkron ke halaman publik.";
      } else {
        DATA.announcements.unshift({
          id: "ann-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6),
          title: title,
          body: body,
          date: date,
          updatedAt: updatedAt,
          visible: visible
        });
        message = "Pengumuman ditambahkan dan tersinkron ke halaman publik.";
      }

      if (await commit(message)) {
        editingAnnouncementId = "";
        setStatus($("#announcement-status"), message, "announcement");
        renderAnnouncement();
      } else {
        DATA.announcements = previousAnnouncements;
        renderAnnouncement();
      }
    });

    $("#announcement-list").addEventListener("click", async function (event) {
      var editButton = event.target.closest("[data-edit-announcement]");
      if (editButton) {
        var announcement = announcementById(editButton.getAttribute("data-edit-announcement"));
        if (announcement) {
          fillAnnouncementForm(announcement);
          $("#announcement-form").scrollIntoView({ behavior: "smooth", block: "start" });
          window.setTimeout(function () {
            $("#announcement-title").focus();
          }, 260);
        }
        return;
      }

      var remove = event.target.closest("[data-delete-announcement]");
      if (!remove) {
        return;
      }
      var targetAnnouncement = announcementById(remove.getAttribute("data-delete-announcement"));
      if (!targetAnnouncement) {
        return;
      }
      if (!window.confirm('Hapus pengumuman "' + targetAnnouncement.title + '"?')) {
        return;
      }

      var previousAnnouncements = DATA.announcements.map(function (item) {
        return Object.assign({}, item);
      });
      DATA.announcements = DATA.announcements.filter(function (item) {
        return item.id !== targetAnnouncement.id;
      });

      if (await commit("Pengumuman dihapus.")) {
        if (editingAnnouncementId === targetAnnouncement.id) {
          editingAnnouncementId = "";
        }
        renderAnnouncement();
      } else {
        DATA.announcements = previousAnnouncements;
        renderAnnouncement();
      }
    });

    $("#announcement-cancel").addEventListener("click", function () {
      resetAnnouncementForm();
      $("#announcement-title").focus();
    });

    $("#editor-form").addEventListener("submit", async function (event) {
      event.preventDefault();
      var letterTitle = $("#editor-letter-title").value.trim();
      var letterBody = $("#editor-letter-body").value.trim();
      var picksTitle = $("#editor-picks-title").value.trim();

      if (!letterTitle) {
        setStatus($("#editor-status"), "Judul surat wajib diisi.", "editor");
        $("#editor-letter-title").focus();
        return;
      }
      if (!letterBody) {
        setStatus($("#editor-status"), "Isi surat wajib diisi.", "editor");
        $("#editor-letter-body").focus();
        return;
      }
      if (!picksTitle) {
        setStatus($("#editor-status"), "Judul halaman wajib diisi.", "editor");
        $("#editor-picks-title").focus();
        return;
      }

      var previousLetter = Object.assign({}, DATA.editorLetter);
      var previousPicks = Object.assign({}, DATA.editorPicks);
      DATA.editorLetter = {
        title: letterTitle,
        body: letterBody,
        date: $("#editor-letter-date").value,
        signature: $("#editor-letter-signature").value.trim()
      };
      DATA.editorPicks = {
        title: picksTitle,
        intro: $("#editor-picks-intro").value.trim(),
        editorNote: $("#editor-picks-editor-note").value.trim(),
        trendingNote: $("#editor-picks-trending-note").value.trim(),
        closing: $("#editor-picks-closing").value.trim()
      };
      var message = "Surat & pilihan disimpan dan tersinkron ke halaman publik.";
      if (await commit(message)) {
        setStatus($("#editor-status"), message, "editor");
        renderEditor();
      } else {
        DATA.editorLetter = previousLetter;
        DATA.editorPicks = previousPicks;
        renderEditor();
      }
    });

    $("#catalog-search").addEventListener("input", renderCatalog);

    $("#add-novel-button").addEventListener("click", function () {
      openNovelDialog(null);
    });

    $$("[data-close-dialog]").forEach(function (button) {
      button.addEventListener("click", function () {
        closeDialog(button.closest("dialog"));
      });
    });

    var chapterEditor = $("#chapter-editor-dialog");
    var unsavedConfirm = $("#unsaved-confirm-dialog");
    var pendingCloseDialog = null;
    var persistentDialogs = [
      chapterEditor,
      $("#novel-dialog"),
      $("#author-dialog"),
      $("#product-dialog")
    ].filter(Boolean);

    $$("[data-confirm-close-dialog]").forEach(function (button) {
      button.addEventListener("click", function () {
        var dialog = button.closest("dialog");
        if (!dialog || !unsavedConfirm) {
          return;
        }
        pendingCloseDialog = dialog;
        openDialog(unsavedConfirm);
      });
    });

    if (unsavedConfirm) {
      var unsavedDiscard = $("#unsaved-confirm-discard");
      var unsavedSave = $("#unsaved-confirm-save");

      if (unsavedDiscard) {
        unsavedDiscard.addEventListener("click", function () {
          var dialog = pendingCloseDialog;
          pendingCloseDialog = null;
          closeDialog(unsavedConfirm);
          if (dialog) {
            closeDialog(dialog);
          }
        });
      }

      if (unsavedSave) {
        unsavedSave.addEventListener("click", function () {
          var dialog = pendingCloseDialog;
          pendingCloseDialog = null;
          closeDialog(unsavedConfirm);
          if (!dialog) {
            return;
          }
          var form = dialog.querySelector("form");
          if (!form) {
            closeDialog(dialog);
            return;
          }
          if (typeof form.requestSubmit === "function") {
            form.requestSubmit();
          } else {
            form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
          }
        });
      }

      unsavedConfirm.addEventListener("close", function () {
        pendingCloseDialog = null;
      });
    }

    persistentDialogs.forEach(function (dialog) {
      dialog.addEventListener("cancel", function (event) {
        event.preventDefault();
      });
    });

    $$(".dash-dialog").forEach(function (dialog) {
      dialog.addEventListener("click", function (event) {
        if (event.target === dialog && persistentDialogs.indexOf(dialog) === -1) {
          closeDialog(dialog);
        }
      });
    });

    $("#new-novel-poster").addEventListener("change", function () {
      var file = this.files && this.files[0];
      var error = $("#novel-form-error");
      error.textContent = "";
      error.classList.remove("is-visible");

      if (!file) {
        pendingPoster = "";
        resetPosterPreview();
        return;
      }

      if (file.type.indexOf("image/") !== 0) {
        error.textContent = "Berkas poster harus berupa gambar.";
        error.classList.add("is-visible");
        this.value = "";
        return;
      }

      if (file.size > MAX_POSTER_SIZE) {
        error.textContent = "Ukuran poster maksimal 1,5 MB agar unggahan tetap ringan.";
        error.classList.add("is-visible");
        this.value = "";
        return;
      }

      var reader = new FileReader();
      reader.onload = function () {
        pendingPoster = reader.result;
        showPosterPreview(reader.result);
      };
      reader.onerror = function () {
        error.textContent = "Poster gagal dibaca. Coba gambar lain.";
        error.classList.add("is-visible");
      };
      reader.readAsDataURL(file);
    });

    $("#novel-form").addEventListener("submit", async function (event) {
      event.preventDefault();
      var title = $("#new-novel-title").value.trim();
      var author = $("#new-novel-author").value.trim();
      var genre = joinGenres(selectedGenres($("#new-novel-genre")));
      var error = $("#novel-form-error");

      if (!title || !author) {
        error.textContent = "Judul dan penulis wajib diisi.";
        error.classList.add("is-visible");
        (!title ? $("#new-novel-title") : $("#new-novel-author")).focus();
        return;
      }

      if (!genre) {
        error.textContent = "Pilih minimal satu genre.";
        error.classList.add("is-visible");
        return;
      }

      var editingNovel = editingNovelId ? novelById(editingNovelId) : null;
      if (editingNovelId && !editingNovel) {
        error.textContent = "Novel yang diedit tidak ditemukan. Muat ulang halaman.";
        error.classList.add("is-visible");
        return;
      }

      if (editingNovel) {
        var previousNovel = Object.assign({}, editingNovel);
        editingNovel.title = title;
        editingNovel.author = author;
        editingNovel.genre = genre;
        editingNovel.type = $("#new-novel-type").value;
        editingNovel.status = $("#new-novel-status").value;
        editingNovel.chapters = Math.max(0, parseInt($("#new-novel-chapters").value, 10) || 0);
        editingNovel.poster = pendingPoster;
        editingNovel.synopsis = $("#new-novel-synopsis").value.trim();

        if (!await commit('Novel "' + editingNovel.title + '" diperbarui.')) {
          Object.assign(editingNovel, previousNovel);
          return;
        }

        closeDialog($("#novel-dialog"));
        renderAll();
        setView("katalog", false);
        return;
      }

      var novel = {
        id: uniqueNovelId(title),
        title: title,
        author: author,
        genre: genre,
        type: $("#new-novel-type").value,
        status: $("#new-novel-status").value,
        chapters: Math.max(0, parseInt($("#new-novel-chapters").value, 10) || 0),
        visible: true,
        poster: pendingPoster,
        synopsis: $("#new-novel-synopsis").value.trim()
      };

      DATA.novels.unshift(novel);
      var previousLatest = DATA.home.latest.slice();
      DATA.home.latest.unshift(novel.id);
      DATA.home.latest = DATA.home.latest.slice(0, MAX_LATEST);
      selectedNovelId = novel.id;

      if (!await commit('Novel "' + novel.title + '" ditambahkan.')) {
        DATA.novels.shift();
        DATA.home.latest = previousLatest;
        selectedNovelId = DATA.novels.length ? DATA.novels[0].id : "";
        return;
      }

      closeDialog($("#novel-dialog"));
      renderAll();
      setView("katalog", false);
    });

    $("#novel-select").addEventListener("change", function () {
      selectedNovelId = this.value;
      renderNovelEditor();
    });

    $("#novel-detail-form").addEventListener("submit", async function (event) {
      event.preventDefault();
      var novel = currentNovel();
      if (!novel) {
        return;
      }

      var title = $("#novel-title").value.trim();
      var author = $("#novel-author").value.trim();
      var genre = joinGenres(selectedGenres($("#novel-genre")));
      if (!title || !author) {
        setStatus($("#novel-status-message"), "Judul dan penulis wajib diisi.", "novel");
        (!title ? $("#novel-title") : $("#novel-author")).focus();
        return;
      }

      if (!genre) {
        setStatus($("#novel-status-message"), "Pilih minimal satu genre.", "novel");
        return;
      }

      var previousNovel = {
        title: novel.title,
        author: novel.author,
        genre: novel.genre,
        type: novel.type,
        status: novel.status,
        chapters: novel.chapters,
        synopsis: novel.synopsis
      };

      novel.title = title;
      novel.author = author;
      novel.genre = genre;
      novel.type = $("#novel-type").value;
      novel.status = $("#novel-status").value;
      novel.chapters = Math.max(0, parseInt($("#novel-chapters").value, 10) || 0);
      novel.synopsis = $("#novel-synopsis").value.trim();

      if (await commit("Detail novel tersimpan.")) {
        renderAll();
        setStatus($("#novel-status-message"), "Detail novel tersimpan.", "novel");
      } else {
        Object.assign(novel, previousNovel);
      }
    });

    $("#add-chapter-button").addEventListener("click", function () {
      if (!currentNovel()) {
        showToast("Tambahkan novel terlebih dahulu.");
        return;
      }
      resetChapterForm();
      openDialog($("#chapter-dialog"));
      window.setTimeout(function () { $("#new-chapter-title").focus(); }, 30);
    });

    $("#chapter-form").addEventListener("submit", async function (event) {
      event.preventDefault();
      var novel = currentNovel();
      if (!novel) {
        return;
      }

      var number = parseInt($("#new-chapter-number").value, 10);
      var title = $("#new-chapter-title").value.trim();
      var date = $("#new-chapter-date").value;
      var error = $("#chapter-form-error");

      if (!number || number < 1) {
        error.textContent = "Nomor bab harus berupa angka lebih dari 0.";
        error.classList.add("is-visible");
        $("#new-chapter-number").focus();
        return;
      }
      if (!title) {
        error.textContent = "Judul bab wajib diisi.";
        error.classList.add("is-visible");
        $("#new-chapter-title").focus();
        return;
      }
      if (!date) {
        error.textContent = "Tanggal rilis wajib diisi.";
        error.classList.add("is-visible");
        $("#new-chapter-date").focus();
        return;
      }
      if (DATA.chapters.some(function (chapter) {
        return chapter.novelId === novel.id && Number(chapter.number) === number;
      })) {
        error.textContent = "Nomor bab ini sudah dipakai. Gunakan nomor lain.";
        error.classList.add("is-visible");
        $("#new-chapter-number").focus();
        return;
      }

      var chapter = {
        id: novel.id + "-bab-" + number,
        novelId: novel.id,
        number: number,
        title: title,
        date: date,
        published: $("#new-chapter-published").checked,
        content: getEditorContent($("#new-chapter-content"))
      };

      DATA.chapters.push(chapter);
      novel.chapters = Math.max(Number(novel.chapters) || 0, number);

      if (!await commit("Bab " + number + " ditambahkan.")) {
        DATA.chapters.pop();
        return;
      }

      closeDialog($("#chapter-dialog"));
      renderChapterTable();
      renderReleasePreview();
      renderSummary();
    });

    $("#chapter-editor-dialog").addEventListener("close", resetChapterEditor);
    $("#chapter-editor-dialog").addEventListener("cancel", function (event) {
      event.preventDefault();
    });

    var chapterEditorConfirm = $("#chapter-editor-confirm-dialog");

    $("#chapter-editor-close").addEventListener("click", function () {
      openDialog(chapterEditorConfirm);
    });

    $("#chapter-editor-confirm-discard").addEventListener("click", function () {
      closeDialog(chapterEditorConfirm);
      closeDialog($("#chapter-editor-dialog"));
    });

    $("#chapter-editor-confirm-save").addEventListener("click", function () {
      closeDialog(chapterEditorConfirm);
      var form = $("#chapter-editor-form");
      if (typeof form.requestSubmit === "function") {
        form.requestSubmit();
      } else {
        form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      }
    });

    $("#chapter-editor-form").addEventListener("submit", async function (event) {
      event.preventDefault();
      var chapter = DATA.chapters.find(function (item) {
        return item.id === editingChapterId;
      });
      var error = $("#chapter-editor-error");
      if (!chapter) {
        error.textContent = "Bab tidak ditemukan. Muat ulang dashboard.";
        error.classList.add("is-visible");
        return;
      }

      var title = $("#chapter-editor-title-field").value.trim();
      var date = $("#chapter-editor-date").value;
      if (!title) {
        error.textContent = "Judul bab wajib diisi.";
        error.classList.add("is-visible");
        $("#chapter-editor-title-field").focus();
        return;
      }
      if (!date) {
        error.textContent = "Tanggal rilis wajib diisi.";
        error.classList.add("is-visible");
        $("#chapter-editor-date").focus();
        return;
      }

      var previous = {
        title: chapter.title,
        date: chapter.date,
        content: chapter.content,
        published: chapter.published
      };

      chapter.title = title;
      chapter.date = date;
      chapter.content = getEditorContent($("#chapter-editor-content"));
      chapter.published = $("#chapter-editor-published").checked;

      if (!await commit("Naskah Bab " + chapter.number + " tersimpan.")) {
        Object.assign(chapter, previous);
        return;
      }

      closeDialog($("#chapter-editor-dialog"));
      renderChapterTable();
      renderReleasePreview();
      renderSummary();
    });

    $("#chapter-table-body").addEventListener("change", async function (event) {
      var input = event.target.closest("[data-chapter-toggle]");
      if (!input) {
        return;
      }

      var chapter = DATA.chapters.find(function (item) {
        return item.id === input.getAttribute("data-chapter-toggle");
      });
      if (!chapter) {
        return;
      }

      chapter.published = input.checked;
      if (!await commit("Bab " + chapter.number + (chapter.published ? " dirilis." : " dikembalikan ke draf."))) {
        chapter.published = !input.checked;
        input.checked = !input.checked;
        return;
      }

      renderChapterTable();
      renderReleasePreview();
      renderSummary();
    });

    $("#chapter-table-body").addEventListener("click", async function (event) {
      var editButton = event.target.closest("[data-edit-chapter]");
      if (editButton) {
        var editChapter = DATA.chapters.find(function (item) {
          return item.id === editButton.getAttribute("data-edit-chapter");
        });
        if (editChapter) {
          openChapterEditor(editChapter);
        }
        return;
      }

      var button = event.target.closest("[data-delete-chapter]");
      if (!button) {
        return;
      }

      var chapter = DATA.chapters.find(function (item) {
        return item.id === button.getAttribute("data-delete-chapter");
      });
      if (!chapter) {
        return;
      }

      if (!window.confirm('Hapus Bab ' + chapter.number + ' "' + chapter.title + '"?')) {
        return;
      }

      var previousChapters = DATA.chapters.slice();
      DATA.chapters = DATA.chapters.filter(function (item) {
        return item.id !== chapter.id;
      });
      if (await commit("Bab dihapus.")) {
        renderChapterTable();
        renderReleasePreview();
        renderSummary();
      } else {
        DATA.chapters = previousChapters;
      }
    });

    $("#novel-table-body").addEventListener("click", async function (event) {
      var edit = event.target.closest("[data-edit-novel]");
      if (edit) {
        var editNovel = novelById(edit.getAttribute("data-edit-novel"));
        if (editNovel) {
          openNovelDialog(editNovel);
        }
        return;
      }

      var toggle = event.target.closest("[data-toggle-novel]");
      if (toggle) {
        var novel = novelById(toggle.getAttribute("data-toggle-novel"));
        if (!novel) {
          return;
        }
        novel.visible = !novel.visible;
        if (await commit('"' + novel.title + '" ' + (novel.visible ? "ditampilkan." : "disembunyikan."))) {
          renderCatalog();
          renderHome();
          renderNovelSelect();
          renderSummary();
        } else {
          novel.visible = !novel.visible;
        }
        return;
      }

      var remove = event.target.closest("[data-delete-novel]");
      if (remove) {
        var targetNovel = novelById(remove.getAttribute("data-delete-novel"));
        if (!targetNovel) {
          return;
        }
        if (!window.confirm('Hapus "' + targetNovel.title + '" dari katalog? Semua bab novel ini juga akan dihapus.')) {
          return;
        }

        var previousData = {
          novels: DATA.novels.slice(),
          chapters: DATA.chapters.slice(),
          comments: DATA.comments.slice(),
          home: {
            latest: DATA.home.latest.slice(),
            trending: DATA.home.trending.slice(),
            spotlight: DATA.home.spotlight
          },
          selectedNovelId: selectedNovelId
        };

        DATA.novels = DATA.novels.filter(function (item) { return item.id !== targetNovel.id; });
        DATA.chapters = DATA.chapters.filter(function (chapter) { return chapter.novelId !== targetNovel.id; });
        DATA.comments = DATA.comments.filter(function (comment) { return comment.novelId !== targetNovel.id; });
        DATA.home.latest = DATA.home.latest.filter(function (id) { return id !== targetNovel.id; });
        DATA.home.trending = DATA.home.trending.filter(function (id) { return id !== targetNovel.id; });
        if (DATA.home.spotlight === targetNovel.id) {
          DATA.home.spotlight = DATA.novels.length ? DATA.novels[0].id : "";
        }
        if (selectedNovelId === targetNovel.id) {
          selectedNovelId = DATA.novels.length ? DATA.novels[0].id : "";
        }

        if (await commit("Novel dihapus dari katalog.")) {
          renderAll();
        } else {
          DATA.novels = previousData.novels;
          DATA.chapters = previousData.chapters;
          DATA.comments = previousData.comments;
          DATA.home = previousData.home;
          selectedNovelId = previousData.selectedNovelId;
        }
      }
    });

    $("#author-dash-search").addEventListener("input", renderAuthors);

    $("#add-author-button").addEventListener("click", function () {
      openAuthorDialog(null);
    });

    $("#author-work-search").addEventListener("input", applyAuthorWorkFilter);

    $("#author-work-list").addEventListener("change", function (event) {
      if (!event.target.matches('input[type="checkbox"]')) {
        return;
      }
      var checked = $$('input[type="checkbox"]:checked', this);
      if (checked.length > 30) {
        event.target.checked = false;
        showToast("Maksimal 30 karya untuk satu penulis.");
        return;
      }
      syncAuthorWorksValue();
    });

    $("#author-work-add").addEventListener("click", addAuthorWork);

    $("#author-work-custom").addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        addAuthorWork();
      }
    });

    $("#author-photo").addEventListener("change", function () {
      var file = this.files && this.files[0];
      var error = $("#author-form-error");
      error.textContent = "";
      error.classList.remove("is-visible");

      if (!file) {
        var original = editingAuthorId ? authorById(editingAuthorId) : null;
        pendingAuthorPhoto = original ? original.photo || "" : "";
        resetAuthorPhotoPreview(pendingAuthorPhoto ? authorSrc(original) : "");
        return;
      }

      if (file.type.indexOf("image/") !== 0) {
        error.textContent = "Berkas foto profil harus berupa gambar.";
        error.classList.add("is-visible");
        this.value = "";
        return;
      }

      if (file.size > MAX_AUTHOR_PHOTO_SOURCE_SIZE) {
        error.textContent = "Berkas sumber maksimal 12 MB. Foto akan dipangkas menjadi 800 × 800 px sebelum disimpan.";
        error.classList.add("is-visible");
        this.value = "";
        return;
      }

      var reader = new FileReader();
      reader.onload = function () {
        openAuthorCrop(reader.result);
      };
      reader.onerror = function () {
        error.textContent = "Foto profil gagal dibaca. Coba gambar lain.";
        error.classList.add("is-visible");
      };
      reader.readAsDataURL(file);
    });

    $("#author-crop-zoom").addEventListener("input", function () {
      if (!authorCrop.image) {
        return;
      }
      var nextZoom = parseFloat(this.value) || 1;
      var centerX = (AUTHOR_PHOTO_SIZE / 2 - authorCrop.x) / authorCrop.scale;
      var centerY = (AUTHOR_PHOTO_SIZE / 2 - authorCrop.y) / authorCrop.scale;
      var baseScale = Math.max(
        AUTHOR_PHOTO_SIZE / authorCrop.image.naturalWidth,
        AUTHOR_PHOTO_SIZE / authorCrop.image.naturalHeight
      );
      authorCrop.zoom = nextZoom;
      authorCrop.scale = baseScale * nextZoom;
      authorCrop.x = AUTHOR_PHOTO_SIZE / 2 - centerX * authorCrop.scale;
      authorCrop.y = AUTHOR_PHOTO_SIZE / 2 - centerY * authorCrop.scale;
      clampAuthorCropPosition();
      drawAuthorCrop();
    });

    $("#author-crop-apply").addEventListener("click", applyAuthorCrop);

    $("#author-crop-dialog").addEventListener("close", function () {
      if (!authorCrop.applied) {
        pendingAuthorPhoto = authorCrop.previousPhoto;
        resetAuthorPhotoPreview(authorCrop.previousSource);
        $("#author-photo").value = "";
      }
      authorCrop.applied = false;
      authorCrop.image = null;
    });

    var cropCanvas = $("#author-crop-canvas");
    cropCanvas.addEventListener("pointerdown", function (event) {
      if (!authorCrop.image) {
        return;
      }
      authorCrop.dragging = true;
      authorCrop.pointerId = event.pointerId;
      authorCrop.startX = event.clientX;
      authorCrop.startY = event.clientY;
      cropCanvas.setPointerCapture(event.pointerId);
      event.preventDefault();
    });

    cropCanvas.addEventListener("pointermove", function (event) {
      if (!authorCrop.dragging || event.pointerId !== authorCrop.pointerId) {
        return;
      }
      var rect = cropCanvas.getBoundingClientRect();
      if (!rect.width) {
        return;
      }
      var ratio = AUTHOR_PHOTO_SIZE / rect.width;
      authorCrop.x += (event.clientX - authorCrop.startX) * ratio;
      authorCrop.y += (event.clientY - authorCrop.startY) * ratio;
      authorCrop.startX = event.clientX;
      authorCrop.startY = event.clientY;
      clampAuthorCropPosition();
      drawAuthorCrop();
    });

    function stopAuthorCropDrag(event) {
      if (event.pointerId !== authorCrop.pointerId) {
        return;
      }
      authorCrop.dragging = false;
      authorCrop.pointerId = null;
      if (cropCanvas.hasPointerCapture(event.pointerId)) {
        cropCanvas.releasePointerCapture(event.pointerId);
      }
    }

    cropCanvas.addEventListener("pointerup", stopAuthorCropDrag);
    cropCanvas.addEventListener("pointercancel", stopAuthorCropDrag);

    $("#product-image-file").addEventListener("change", function () {
      queueProductPhotos(this.files, { type: "main", index: -1 });
    });

    $("#product-detail-file").addEventListener("change", function () {
      var target = pendingDetailReplaceIndex >= 0
        ? { type: "detail", index: pendingDetailReplaceIndex }
        : { type: "detail", index: -1 };
      pendingDetailReplaceIndex = -1;
      queueProductPhotos(this.files, target);
    });

    $("#product-image-list").addEventListener("click", function (event) {
      if (event.target.closest("[data-product-image-remove]")) {
        pendingProductImage = "";
        resetProductImagePreview("");
        $("#product-image-file").value = "";
        return;
      }
      if (event.target.closest("[data-product-image-replace]")) {
        $("#product-image-file").click();
      }
    });

    $("#product-detail-list").addEventListener("click", function (event) {
      var replace = event.target.closest("[data-detail-replace]");
      if (replace) {
        pendingDetailReplaceIndex = parseInt(replace.getAttribute("data-detail-replace"), 10) || 0;
        $("#product-detail-file").click();
        return;
      }
      var remove = event.target.closest("[data-detail-remove]");
      if (remove) {
        var index = parseInt(remove.getAttribute("data-detail-remove"), 10) || 0;
        if (index >= 0 && index < pendingProductDetails.length) {
          pendingProductDetails.splice(index, 1);
          renderProductDetailList(-1);
        }
        $("#product-detail-file").value = "";
      }
    });

    $("#product-crop-zoom").addEventListener("input", function () {
      if (!productCrop.image) {
        return;
      }
      var nextZoom = parseFloat(this.value) || 1;
      var centerX = (PRODUCT_PHOTO_SIZE / 2 - productCrop.x) / productCrop.scale;
      var centerY = (PRODUCT_PHOTO_SIZE / 2 - productCrop.y) / productCrop.scale;
      var baseScale = Math.max(
        PRODUCT_PHOTO_SIZE / productCrop.image.naturalWidth,
        PRODUCT_PHOTO_SIZE / productCrop.image.naturalHeight
      );
      productCrop.zoom = nextZoom;
      productCrop.scale = baseScale * nextZoom;
      productCrop.x = PRODUCT_PHOTO_SIZE / 2 - centerX * productCrop.scale;
      productCrop.y = PRODUCT_PHOTO_SIZE / 2 - centerY * productCrop.scale;
      clampProductCropPosition();
      drawProductCrop();
    });

    $("#product-crop-apply").addEventListener("click", applyProductCrop);

    $("#product-crop-dialog").addEventListener("close", function () {
      if (!productCrop.applied && productCrop.target) {
        var target = productCrop.target;
        if (target.type === "main") {
          pendingProductImage = productCrop.previousValue;
          resetProductImagePreview(productCrop.previousSource);
        } else if (target.index >= 0 && target.index < pendingProductDetails.length) {
          pendingProductDetails[target.index] = productCrop.previousValue;
          renderProductDetailList(target.index);
        }
      }
      productCrop.applied = false;
      productCrop.image = null;
      completeProductPhoto();
    });

    var productCropCanvas = $("#product-crop-canvas");
    productCropCanvas.addEventListener("pointerdown", function (event) {
      if (!productCrop.image) {
        return;
      }
      productCrop.dragging = true;
      productCrop.pointerId = event.pointerId;
      productCrop.startX = event.clientX;
      productCrop.startY = event.clientY;
      productCropCanvas.setPointerCapture(event.pointerId);
      event.preventDefault();
    });

    productCropCanvas.addEventListener("pointermove", function (event) {
      if (!productCrop.dragging || event.pointerId !== productCrop.pointerId) {
        return;
      }
      var rect = productCropCanvas.getBoundingClientRect();
      if (!rect.width) {
        return;
      }
      var ratio = PRODUCT_PHOTO_SIZE / rect.width;
      productCrop.x += (event.clientX - productCrop.startX) * ratio;
      productCrop.y += (event.clientY - productCrop.startY) * ratio;
      productCrop.startX = event.clientX;
      productCrop.startY = event.clientY;
      clampProductCropPosition();
      drawProductCrop();
    });

    function stopProductCropDrag(event) {
      if (event.pointerId !== productCrop.pointerId) {
        return;
      }
      productCrop.dragging = false;
      productCrop.pointerId = null;
      if (productCropCanvas.hasPointerCapture(event.pointerId)) {
        productCropCanvas.releasePointerCapture(event.pointerId);
      }
    }

    productCropCanvas.addEventListener("pointerup", stopProductCropDrag);
    productCropCanvas.addEventListener("pointercancel", stopProductCropDrag);

    $("#author-form").addEventListener("submit", async function (event) {
      event.preventDefault();
      var name = $("#author-name").value.trim();
      var penName = $("#author-pen-name").value.trim();
      var genre = joinGenres(selectedGenres($("#author-genre")));
      var works = $("#author-works").value
        .split(/\r?\n/)
        .map(function (work) { return work.trim(); })
        .filter(Boolean)
        .slice(0, 30);
      var error = $("#author-form-error");
      error.textContent = "";
      error.classList.remove("is-visible");

      if (!name) {
        error.textContent = "Nama penulis wajib diisi.";
        error.classList.add("is-visible");
        $("#author-name").focus();
        return;
      }

      if (!genre) {
        error.textContent = "Pilih minimal satu genre.";
        error.classList.add("is-visible");
        return;
      }

      var editing = editingAuthorId ? authorById(editingAuthorId) : null;
      if (editingAuthorId && !editing) {
        error.textContent = "Penulis yang diedit tidak ditemukan. Muat ulang halaman.";
        error.classList.add("is-visible");
        return;
      }

      var payload = {
        name: name,
        penName: penName || name,
        genre: genre,
        background: $("#author-background").value.trim(),
        photo: pendingAuthorPhoto,
        works: works,
        visible: $("#author-visible").checked
      };

      if (editing) {
        var previousAuthor = Object.assign({}, editing);
        Object.assign(editing, payload);
        if (!await commit('Profil "' + editing.name + '" diperbarui.')) {
          Object.assign(editing, previousAuthor);
          return;
        }
        closeDialog($("#author-dialog"));
        renderAuthors();
        renderSummary();
        return;
      }

      var author = Object.assign({ id: uniqueAuthorId(penName || name) }, payload);
      DATA.authors.unshift(author);
      if (!await commit('Penulis "' + author.name + '" ditambahkan.')) {
        DATA.authors.shift();
        return;
      }
      closeDialog($("#author-dialog"));
      renderAuthors();
      renderSummary();
    });

    $("#author-table-body").addEventListener("click", async function (event) {
      var editButton = event.target.closest("[data-edit-author]");
      if (editButton) {
        var author = authorById(editButton.getAttribute("data-edit-author"));
        if (author) {
          openAuthorDialog(author);
        }
        return;
      }

      var toggle = event.target.closest("[data-toggle-author]");
      if (toggle) {
        var target = authorById(toggle.getAttribute("data-toggle-author"));
        if (!target) {
          return;
        }
        var previousVisible = target.visible;
        target.visible = target.visible === false;
        if (await commit('Profil "' + target.name + '" ' + (target.visible ? "ditampilkan." : "disembunyikan."))) {
          renderAuthors();
        } else {
          target.visible = previousVisible;
        }
        return;
      }

      var remove = event.target.closest("[data-delete-author]");
      if (!remove) {
        return;
      }
      var authorToDelete = authorById(remove.getAttribute("data-delete-author"));
      if (!authorToDelete) {
        return;
      }
      if (!window.confirm('Hapus profil penulis "' + authorToDelete.name + '"?')) {
        return;
      }

      var previousAuthors = DATA.authors.slice();
      DATA.authors = DATA.authors.filter(function (item) { return item.id !== authorToDelete.id; });
      if (await commit('Penulis "' + authorToDelete.name + '" dihapus.')) {
        if (editingAuthorId === authorToDelete.id) {
          editingAuthorId = "";
        }
        renderAuthors();
        renderSummary();
      } else {
        DATA.authors = previousAuthors;
      }
    });

    $("#add-product-button").addEventListener("click", function () {
      openProductDialog(null);
    });

    $("#product-search").addEventListener("input", renderProducts);

    $("#product-dialog").addEventListener("close", resetProductForm);

    $("#product-form").addEventListener("submit", async function (event) {
      event.preventDefault();
      var error = $("#product-form-error");
      error.textContent = "";
      error.classList.remove("is-visible");

      var title = $("#product-name").value.trim();
      var url = $("#product-url").value.trim();

      if (!title) {
        error.textContent = "Nama produk wajib diisi.";
        error.classList.add("is-visible");
        $("#product-name").focus();
        return;
      }
      if (!url || !isHttpUrl(url)) {
        error.textContent = "URL affiliate harus menggunakan http:// atau https://.";
        error.classList.add("is-visible");
        $("#product-url").focus();
        return;
      }

      var payload = {
        title: title,
        description: $("#product-description").value.trim(),
        image: pendingProductImage,
        thumbnails: pendingProductDetails.slice(),
        url: url,
        merchant: $("#product-merchant").value.trim(),
        price: $("#product-price").value.trim(),
        badge: $("#product-badge").value.trim(),
        order: Math.max(0, parseInt($("#product-order").value, 10) || 0),
        visible: $("#product-visible").checked
      };
      var editing = editingProductId ? productById(editingProductId) : null;

      if (editingProductId && !editing) {
        error.textContent = "Produk yang diedit tidak ditemukan. Muat ulang halaman.";
        error.classList.add("is-visible");
        return;
      }

      if (editing) {
        var previousProduct = Object.assign({}, editing, {
          thumbnails: (editing.thumbnails || []).slice()
        });
        Object.assign(editing, payload);
        if (!await commit('Produk "' + editing.title + '" diperbarui.')) {
          Object.assign(editing, previousProduct);
          return;
        }
      } else {
        var product = Object.assign({ id: uniqueProductId(title) }, payload);
        DATA.products.unshift(product);
        if (!await commit('Produk "' + product.title + '" ditambahkan.')) {
          DATA.products.shift();
          return;
        }
      }

      closeDialog($("#product-dialog"));
      renderProducts();
    });

    $("#product-table-body").addEventListener("click", async function (event) {
      var editButton = event.target.closest("[data-edit-product]");
      if (editButton) {
        var product = productById(editButton.getAttribute("data-edit-product"));
        if (product) {
          openProductDialog(product);
        }
        return;
      }

      var toggle = event.target.closest("[data-toggle-product]");
      if (toggle) {
        var target = productById(toggle.getAttribute("data-toggle-product"));
        if (!target) {
          return;
        }
        var previousVisible = target.visible;
        target.visible = previousVisible === false;
        if (await commit('Produk "' + target.title + '" ' + (target.visible ? "ditampilkan." : "disembunyikan."))) {
          renderProducts();
        } else {
          target.visible = previousVisible;
        }
        return;
      }

      var remove = event.target.closest("[data-delete-product]");
      if (!remove) {
        return;
      }
      var productToDelete = productById(remove.getAttribute("data-delete-product"));
      if (!productToDelete || !window.confirm('Hapus produk "' + productToDelete.title + '"?')) {
        return;
      }

      var previousProducts = DATA.products.slice();
      DATA.products = DATA.products.filter(function (item) { return item.id !== productToDelete.id; });
      if (await commit('Produk "' + productToDelete.title + '" dihapus.')) {
        if (editingProductId === productToDelete.id) {
          editingProductId = "";
        }
        renderProducts();
      } else {
        DATA.products = previousProducts;
      }
    });

    $("#submission-filter").addEventListener("change", renderInbox);

    $("#submission-list").addEventListener("click", async function (event) {
      var markButton = event.target.closest("[data-mark-submission]");
      if (markButton) {
        var submission = DATA.submissions.find(function (item) {
          return item.id === markButton.getAttribute("data-mark-submission");
        });
        if (!submission) {
          return;
        }
        var previousStatus = submission.status;
        submission.status = "dibaca";
        if (await commit("Kiriman ditandai sudah dibaca.")) {
          renderInbox();
          renderSummary();
        } else {
          submission.status = previousStatus;
        }
        return;
      }

      var remove = event.target.closest("[data-delete-submission]");
      if (remove) {
        var target = DATA.submissions.find(function (item) {
          return item.id === remove.getAttribute("data-delete-submission");
        });
        if (!target) {
          return;
        }
        if (!window.confirm('Hapus kiriman "' + target.novelTitle + '" dari ' + target.name + "?")) {
          return;
        }
        var previousSubmissions = DATA.submissions.slice();
        DATA.submissions = DATA.submissions.filter(function (item) {
          return item.id !== target.id;
        });
        if (await commit("Kiriman dihapus.")) {
          renderInbox();
          renderSummary();
        } else {
          DATA.submissions = previousSubmissions;
        }
      }
    });

    $("#comment-filter").addEventListener("change", renderComments);

    $("#dash-comment-list").addEventListener("click", async function (event) {
      var editButton = event.target.closest("[data-edit-comment]");
      if (editButton) {
        var comment = DATA.comments.find(function (item) {
          return item.id === editButton.getAttribute("data-edit-comment");
        });
        if (comment) {
          openCommentEditor(comment);
        }
        return;
      }

      var remove = event.target.closest("[data-delete-comment]");
      if (!remove) {
        return;
      }
      var targetComment = DATA.comments.find(function (item) {
        return item.id === remove.getAttribute("data-delete-comment");
      });
      if (!targetComment) {
        return;
      }
      if (!window.confirm('Hapus komentar dari ' + targetComment.name + "?")) {
        return;
      }
      var previousComments = DATA.comments.slice();
      DATA.comments = DATA.comments.filter(function (item) {
        return item.id !== targetComment.id;
      });
      if (await commit("Komentar dihapus.")) {
        renderComments();
      } else {
        DATA.comments = previousComments;
      }
    });

    $("#comment-dialog").addEventListener("close", resetCommentEditor);

    $("#comment-editor-form").addEventListener("submit", async function (event) {
      event.preventDefault();
      var comment = DATA.comments.find(function (item) {
        return item.id === editingCommentId;
      });
      var error = $("#comment-form-error");
      if (!comment) {
        error.textContent = "Komentar tidak ditemukan. Muat ulang dashboard.";
        error.classList.add("is-visible");
        return;
      }

      var name = $("#comment-editor-name").value.trim();
      var message = $("#comment-editor-message").value.trim();
      if (!name) {
        error.textContent = "Nama wajib diisi.";
        error.classList.add("is-visible");
        $("#comment-editor-name").focus();
        return;
      }
      if (!message) {
        error.textContent = "Isi komentar wajib diisi.";
        error.classList.add("is-visible");
        $("#comment-editor-message").focus();
        return;
      }

      var previous = { name: comment.name, message: comment.message };
      comment.name = name;
      comment.message = message;

      if (await commit("Komentar tersimpan.")) {
        closeDialog($("#comment-dialog"));
        renderComments();
      } else {
        Object.assign(comment, previous);
      }
    });

    window.setInterval(function () {
      var session = getSession();
      if (!session || !session.expiresAt || Date.now() >= session.expiresAt) {
        logout();
      }
    }, 60000);
  }

  async function init() {
    var session = getSession();
    if (!session || !session.expiresAt || Date.now() >= session.expiresAt) {
      logout();
      return;
    }

    initEvents();
    await loadState();
    selectedNovelId = DATA.novels.length ? DATA.novels[0].id : "";
    renderAll();

    var initialView = window.location.hash.replace("#", "");
    setView(VIEWS[initialView] ? initialView : "ringkasan", false);
  }

  init();
})();
