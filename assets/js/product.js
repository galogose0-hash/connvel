(function () {
  "use strict";

  var grid = document.getElementById("product-grid");
  if (!grid) return;

  var loading = document.getElementById("product-loading");
  var empty = document.getElementById("product-empty");
  var count = document.getElementById("product-count");
  var lightbox = document.getElementById("product-lightbox");
  var lightboxImage = document.getElementById("lightbox-image");
  var lightboxCounter = document.getElementById("lightbox-counter");
  var lightboxTitle = document.getElementById("lightbox-title");
  var descriptionDialog = document.getElementById("product-description-dialog");
  var descriptionDialogTitle = document.getElementById("description-dialog-title");
  var descriptionDialogText = document.getElementById("description-dialog-text");
  var DESCRIPTION_LIMIT = 120;
  var FALLBACK_IMAGE = "../assets/images/products/laut-main.svg";
  var WHEEL_GAIN = 0.12;
  var BUTTON_GAIN = 0.09;
  var MAX_VELOCITY = 48;
  var FRICTION = 0.92;
  var MIN_VELOCITY = 0.2;
  var carousels = [];
  var lightboxState = { thumbs: [], index: 0, title: "" };

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function escapeAttr(value) {
    return escapeHtml(value).replace(/`/g, "&#096;");
  }

  function text(value) {
    return String(value == null ? "" : value).trim();
  }

  function orderOf(product) {
    var value = parseFloat(product && product.order);
    return isFinite(value) ? value : 1000000;
  }

  function safeHttpUrl(value) {
    var raw = text(value);
    if (!raw || /^(?:javascript|data|vbscript|file):/i.test(raw)) return "";
    try {
      var parsed = new URL(raw, window.location.href);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
      return parsed.href;
    } catch (error) {
      return "";
    }
  }

  function safeImage(value) {
    var raw = text(value);
    if (!raw) return FALLBACK_IMAGE;
    if (/^data:image\/(?:png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(raw)) return raw;
    if (/^(?:javascript|data|vbscript|file):/i.test(raw)) return FALLBACK_IMAGE;
    try {
      var parsed = new URL(raw, window.location.href);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return FALLBACK_IMAGE;
    } catch (error) {
      return FALLBACK_IMAGE;
    }
    if (/^(?:\.\/)?assets\//i.test(raw)) return "../" + raw.replace(/^\.\//, "");
    return raw;
  }

  function readProducts(source) {
    if (!source || typeof source !== "object") return null;
    if (Array.isArray(source.products)) return source.products;
    if (source.state && typeof source.state === "object" && Array.isArray(source.state.products)) {
      return source.state.products;
    }
    return null;
  }

  function loadProducts() {
    if (typeof window.fetch !== "function") {
      return Promise.resolve([]);
    }
    return window.fetch("/api/state", { cache: "no-store" })
      .then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      })
      .then(function (payload) {
        return readProducts(payload) || [];
      })
      .catch(function () {
        return [];
      });
  }

  function sizeClass(index) {
    if (index === 0) return " product-card--featured";
    if (index === 1 || index === 2) return " product-card--medium";
    var cycle = ["product-card--small", "product-card--compact", "product-card--wide"];
    return " " + cycle[(index - 3) % cycle.length];
  }

  function mediaFor(product) {
    var rawThumbs = Array.isArray(product.thumbnails) ? product.thumbnails : [];
    var thumbs = rawThumbs.map(function (src) { return safeImage(src); }).filter(function (src, position, items) {
      return items.indexOf(src) === position;
    });
    var image = safeImage(product.image || thumbs[0]);
    if (!thumbs.length) thumbs.push(image);
    return { image: image, thumbs: thumbs };
  }

  function nowMs() {
    return window.performance && window.performance.now ? window.performance.now() : Date.now();
  }

  function scheduleFrame(callback) {
    if (window.requestAnimationFrame) return window.requestAnimationFrame(callback);
    return window.setTimeout(function () { callback(nowMs()); }, 16);
  }

  function cancelFrame(id) {
    if (window.cancelAnimationFrame) window.cancelAnimationFrame(id);
    else window.clearTimeout(id);
  }

  function stopMotion(inst) {
    if (inst.frame) cancelFrame(inst.frame);
    inst.frame = 0;
    inst.velocity = 0;
  }

  function wrappedLeft(inst, left) {
    if (!inst.loopWidth) return left;
    var max = inst.track.scrollWidth - inst.viewport.clientWidth;
    if (max <= 0) return left;
    if (left >= max) return left - inst.loopWidth;
    if (left <= 0) return left + inst.loopWidth;
    return left;
  }

  function wrapCarousel(inst) {
    if (!inst.loopWidth || inst.guard || inst.frame) return;
    var left = wrappedLeft(inst, inst.viewport.scrollLeft);
    if (left === inst.viewport.scrollLeft) return;
    inst.guard = true;
    inst.viewport.scrollLeft = left;
    scheduleFrame(function () { inst.guard = false; });
  }

  function tickMotion(inst, timestamp) {
    var elapsed = timestamp - inst.last;
    inst.last = timestamp;
    var step = Math.min(Math.max(elapsed / 16.67, 0.25), 3);
    inst.viewport.scrollLeft = wrappedLeft(inst, inst.viewport.scrollLeft + inst.velocity * step);
    inst.velocity *= Math.pow(FRICTION, step);
    if (Math.abs(inst.velocity) > MIN_VELOCITY) {
      inst.frame = scheduleFrame(function (next) { tickMotion(inst, next); });
    } else {
      stopMotion(inst);
    }
  }

  function startMotion(inst) {
    if (inst.frame || !inst.loopWidth) return;
    inst.last = nowMs();
    inst.frame = scheduleFrame(function (timestamp) { tickMotion(inst, timestamp); });
  }

  function addVelocity(inst, amount) {
    inst.velocity = Math.max(-MAX_VELOCITY, Math.min(MAX_VELOCITY, inst.velocity + amount));
    startMotion(inst);
  }

  function thumbStep(inst) {
    var first = inst.track.querySelector(".product-thumb");
    if (!first) return 90;
    var styles = window.getComputedStyle(inst.track);
    var gap = parseFloat(styles.columnGap);
    if (!isFinite(gap)) gap = parseFloat(styles.gap) || 0;
    return first.getBoundingClientRect().width + gap;
  }

  function scrollCarousel(inst, direction) {
    if (!inst.loopWidth) return;
    addVelocity(inst, direction * Math.min(thumbStep(inst) * BUTTON_GAIN, MAX_VELOCITY * 0.6));
  }

  function wheelDelta(event, viewport) {
    var delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    if (event.deltaMode === 1) delta *= 16;
    else if (event.deltaMode === 2) delta *= viewport.clientWidth;
    return delta;
  }

  function handleWheel(inst, event) {
    if (!inst.loopWidth) return;
    var delta = wheelDelta(event, inst.viewport);
    if (!delta) return;
    event.preventDefault();
    addVelocity(inst, delta * WHEEL_GAIN);
  }

  function thumbGroup(inst) {
    return '<div class="product-thumbs__group">' + inst.thumbs.map(function (src, index) {
      return '<button class="product-thumb" type="button" data-lightbox-index="' + (index % inst.thumbs.length) +
        '" aria-label="Buka foto ' + (index + 1) + '">' +
        '<img src="' + escapeAttr(src) + '" alt="" width="96" height="64" loading="lazy"></button>';
    }).join("") + "</div>";
  }

  function renderThumbs(inst) {
    stopMotion(inst);
    inst.loopWidth = 0;
    var group = thumbGroup(inst);
    inst.track.innerHTML = group;
    var overflow = inst.track.scrollWidth > inst.viewport.clientWidth + 2;

    if (!overflow) {
      inst.viewport.scrollLeft = 0;
      inst.prev.hidden = true;
      inst.next.hidden = true;
      return;
    }

    inst.track.innerHTML = group + group + group;
    inst.loopWidth = inst.track.scrollWidth / 3;
    inst.prev.hidden = false;
    inst.next.hidden = false;
    inst.viewport.scrollLeft = inst.loopWidth;
  }

  function setupCarousel(card, thumbs) {
    var inst = {
      card: card,
      thumbs: thumbs,
      viewport: card.querySelector("[data-thumbs-viewport]"),
      track: card.querySelector("[data-thumbs-track]"),
      prev: card.querySelector('[data-thumb-control="prev"]'),
      next: card.querySelector('[data-thumb-control="next"]'),
      loopWidth: 0,
      guard: false,
      frame: 0,
      velocity: 0,
      last: 0
    };
    if (!inst.viewport || !inst.track || !inst.prev || !inst.next) return;

    inst.viewport.addEventListener("scroll", function () { wrapCarousel(inst); }, { passive: true });
    inst.viewport.addEventListener("wheel", function (event) { handleWheel(inst, event); }, { passive: false });
    inst.prev.addEventListener("click", function () { scrollCarousel(inst, -1); });
    inst.next.addEventListener("click", function () { scrollCarousel(inst, 1); });

    carousels.push(inst);
    renderThumbs(inst);
  }

  function updateLightbox() {
    var thumbs = lightboxState.thumbs;
    if (!thumbs.length) return;
    var src = thumbs[lightboxState.index];
    lightboxImage.src = src;
    lightboxImage.alt = "Foto " + (lightboxState.index + 1) + " — " + lightboxState.title;
    lightboxCounter.textContent = (lightboxState.index + 1) + " / " + thumbs.length;
    lightboxTitle.textContent = lightboxState.title;
  }

  function closeLightbox() {
    if (!lightbox) return;
    if (typeof lightbox.close === "function") lightbox.close();
    else lightbox.removeAttribute("open");
  }

  function openLightbox(thumbs, index, title) {
    if (!lightbox || !thumbs.length) return;
    lightboxState.thumbs = thumbs.slice();
    lightboxState.index = ((index % thumbs.length) + thumbs.length) % thumbs.length;
    lightboxState.title = title || "Foto produk";
    updateLightbox();
    if (typeof lightbox.showModal === "function") lightbox.showModal();
    else lightbox.setAttribute("open", "");
  }

  function stepLightbox(delta) {
    var total = lightboxState.thumbs.length;
    if (!total) return;
    lightboxState.index = (lightboxState.index + delta + total) % total;
    updateLightbox();
  }

  function initLightbox() {
    if (!lightbox) return;
    var close = lightbox.querySelector("[data-lightbox-close]");
    var prev = lightbox.querySelector("[data-lightbox-prev]");
    var next = lightbox.querySelector("[data-lightbox-next]");

    if (close) close.addEventListener("click", closeLightbox);
    if (prev) prev.addEventListener("click", function () { stepLightbox(-1); });
    if (next) next.addEventListener("click", function () { stepLightbox(1); });

    lightbox.addEventListener("keydown", function (event) {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        stepLightbox(-1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        stepLightbox(1);
      }
    });

    lightbox.addEventListener("click", function (event) {
      if (event.target === lightbox) closeLightbox();
    });
  }

  function shortDescription(value) {
    if (value.length <= DESCRIPTION_LIMIT) return value;
    return value.slice(0, DESCRIPTION_LIMIT).replace(/\s+\S*$/, "").trim() + "…";
  }

  function closeDescriptionDialog() {
    if (!descriptionDialog) return;
    if (typeof descriptionDialog.close === "function") descriptionDialog.close();
    else descriptionDialog.removeAttribute("open");
  }

  function openDescriptionDialog(title, description) {
    if (!descriptionDialog) return;
    descriptionDialogTitle.textContent = title || "Deskripsi produk";
    descriptionDialogText.textContent = description || "";
    if (typeof descriptionDialog.showModal === "function") descriptionDialog.showModal();
    else descriptionDialog.setAttribute("open", "");
  }

  function initDescriptionDialog() {
    if (!descriptionDialog) return;
    var close = descriptionDialog.querySelector("[data-description-close]");
    if (close) close.addEventListener("click", closeDescriptionDialog);
    descriptionDialog.addEventListener("click", function (event) {
      if (event.target === descriptionDialog) closeDescriptionDialog();
    });
  }

  function renderCard(product, index) {
    var title = text(product.title) || "Produk tanpa nama";
    var description = text(product.description);
    var isLong = description.length > DESCRIPTION_LIMIT;
    var descriptionBlock = description
      ? '<p class="product-card__description' + (isLong ? " product-card__description--short" : "") + '">' +
        escapeHtml(shortDescription(description)) + "</p>" +
        (isLong
          ? '<button class="product-card__more" type="button" data-description-more data-description="' +
            escapeAttr(description) + '" aria-label="' + escapeAttr("Lihat deskripsi lengkap " + title) +
            '">Lebih banyak</button>'
          : "")
      : "";
    var merchant = text(product.merchant) || "Belum diatur";
    var price = text(product.price) || "Harga belum diatur";
    var badge = text(product.badge) || (merchant !== "Belum diatur" ? merchant : "");
    var media = mediaFor(product);
    var buyUrl = safeHttpUrl(product.url);
    var cta = buyUrl
      ? '<a class="btn btn-primary product-card__cta" href="' + escapeAttr(buyUrl) +
        '" target="_blank" rel="noopener noreferrer nofollow sponsored" aria-label="' +
        escapeAttr("Beli " + title) + '">Beli sekarang <svg class="icon" aria-hidden="true"><use href="#icon-cart"/></svg></a>'
      : '<button class="btn btn-primary product-card__cta" type="button" disabled aria-disabled="true">Link segera hadir</button>';

    return '<article class="product-card' + sizeClass(index) + '">' +
      '<div class="product-card__media">' +
      '<img src="' + escapeAttr(media.image) + '" alt="' + escapeAttr("Ilustrasi " + title) +
      '" width="800" height="600" loading="lazy">' +
      (badge ? '<span class="product-card__badge">' + escapeHtml(badge) + "</span>" : "") +
      "</div>" +
      '<div class="product-card__body">' +
      '<h3 class="product-card__title">' + escapeHtml(title) + "</h3>" +
      descriptionBlock +
      '<dl class="product-card__meta">' +
      '<div class="product-card__meta-item"><dt>Merchant</dt><dd>' + escapeHtml(merchant) + "</dd></div>" +
      '<div class="product-card__meta-item"><dt>Harga</dt><dd>' + escapeHtml(price) + "</dd></div>" +
      "</dl>" +
      '<div class="product-thumbs-stage">' +
      '<button class="product-thumb-control product-thumb-control--prev" type="button" data-thumb-control="prev" aria-label="Geser foto ' + escapeAttr(title) + ' ke kiri" hidden>' +
      '<svg class="icon" aria-hidden="true"><use href="#icon-chevron-left"/></svg></button>' +
      '<div class="product-thumbs" data-thumbs-viewport tabindex="0" aria-label="Foto-foto ' + escapeAttr(title) + '">' +
      '<div class="product-thumbs__track" data-thumbs-track></div></div>' +
      '<button class="product-thumb-control product-thumb-control--next" type="button" data-thumb-control="next" aria-label="Geser foto ' + escapeAttr(title) + ' ke kanan" hidden>' +
      '<svg class="icon" aria-hidden="true"><use href="#icon-chevron-right"/></svg></button>' +
      "</div>" +
      '<div class="product-card__foot">' + cta + "</div>" +
      "</div></article>";
  }

  function renderProducts(products) {
    var visible = (Array.isArray(products) ? products : []).filter(function (product) {
      return product && typeof product === "object" && product.visible !== false;
    });

    visible.sort(function (a, b) {
      var difference = orderOf(a) - orderOf(b);
      if (difference) return difference;
      return text(a.title).localeCompare(text(b.title), "id");
    });

    grid.innerHTML = visible.map(renderCard).join("");
    carousels.length = 0;
    visible.forEach(function (product, index) {
      var card = grid.children[index];
      if (card) setupCarousel(card, mediaFor(product).thumbs);
    });

    if (loading) loading.hidden = true;
    if (empty) empty.hidden = visible.length !== 0;
    if (count) count.textContent = visible.length ? visible.length + " produk tersedia" : "Belum ada produk";
  }

  initLightbox();
  initDescriptionDialog();

  grid.addEventListener("click", function (event) {
    var moreButton = event.target.closest("[data-description-more]");
    if (moreButton) {
      var sourceCard = moreButton.closest(".product-card");
      var sourceTitle = sourceCard ? sourceCard.querySelector(".product-card__title") : null;
      openDescriptionDialog(
        sourceTitle ? sourceTitle.textContent.trim() : "Deskripsi produk",
        moreButton.getAttribute("data-description") || ""
      );
      return;
    }

    var button = event.target.closest("[data-lightbox-index]");
    if (!button) return;
    var card = button.closest(".product-card");
    var inst = carousels.find(function (item) { return item.card === card; });
    if (!inst) return;
    var titleNode = card.querySelector(".product-card__title");
    openLightbox(inst.thumbs, parseInt(button.getAttribute("data-lightbox-index"), 10) || 0,
      titleNode ? titleNode.textContent.trim() : "Foto produk");
  });

  var resizeTimer = 0;
  window.addEventListener("resize", function () {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(function () {
      carousels.forEach(function (inst) { renderThumbs(inst); });
    }, 180);
  });

  grid.hidden = false;
  if (loading) loading.hidden = false;
  if (empty) empty.hidden = true;
  loadProducts().then(renderProducts);
})();
