(function () {
  "use strict";

  var state = {
    manifest: null,
    journals: [],
    filtered: [],
    current: null, // { kind: "journal", date } or { kind: "ohlcv" }
    abort: null
  };

  function $(id) {
    return document.getElementById(id);
  }

  var els = {};

  function cacheEls() {
    [
      "menu-toggle", "sidebar", "nav-overlay", "search-input", "filter-select",
      "list-count", "journal-list", "journal-empty", "theme-toggle", "theme-icon",
      "stat-latest", "stat-days", "stat-rows", "stat-symbols",
      "ohlcv-latest-link", "ohlcv-symbols-link", "ohlcv-readme-link",
      "viewer", "loading", "error-state", "error-message", "retry-btn",
      "empty-state", "empty-ohlcv-link", "doc", "doc-kicker", "doc-title",
      "doc-badge", "doc-symbol", "doc-path", "doc-raw-link", "copy-link-btn",
      "doc-content", "doc-nav", "key-hint", "prev-btn", "next-btn"
    ].forEach(function (id) {
      var key = id.replace(/-([a-z])/g, function (_m, c) { return c.toUpperCase(); });
      els[key] = $(id);
    });
  }

  function encodePath(path) {
    return String(path).split("/").map(encodeURIComponent).join("/");
  }

  function formatNumber(n) {
    if (typeof n !== "number" || !isFinite(n)) return "—";
    return n.toLocaleString("en-US");
  }

  function stripLeadingTitle(markdown) {
    return String(markdown).replace(/^\s*#\s+[^\n]*(?:\n+|$)/, "");
  }

  function isMobile() {
    return window.matchMedia && window.matchMedia("(max-width: 900px)").matches;
  }

  function closeSidebar() {
    document.body.classList.remove("nav-open");
    if (els.navOverlay) els.navOverlay.hidden = true;
    if (els.menuToggle) els.menuToggle.setAttribute("aria-expanded", "false");
  }

  function openSidebar() {
    document.body.classList.add("nav-open");
    if (els.navOverlay) els.navOverlay.hidden = false;
    if (els.menuToggle) els.menuToggle.setAttribute("aria-expanded", "true");
  }

  function toggleSidebar() {
    if (document.body.classList.contains("nav-open")) closeSidebar();
    else openSidebar();
  }

  function setupTheme() {
    var saved = null;
    try { saved = localStorage.getItem("nepse-theme"); } catch (_e) { /* ignore */ }
    var dark = saved ? saved === "dark" : !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    applyTheme(dark ? "dark" : "light");
    els.themeToggle.addEventListener("click", function () {
      var next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      applyTheme(next);
      try { localStorage.setItem("nepse-theme", next); } catch (_e) { /* ignore */ }
    });
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    var dark = theme === "dark";
    if (els.themeIcon) els.themeIcon.textContent = dark ? "☀" : "☾";
    if (els.themeToggle) {
      var label = dark ? "Switch to light theme" : "Switch to dark theme";
      els.themeToggle.setAttribute("aria-label", label);
      els.themeToggle.setAttribute("title", label);
    }
  }

  function showOnly(section) {
    els.loading.hidden = section !== "loading";
    els.errorState.hidden = section !== "error";
    els.emptyState.hidden = section !== "empty";
    els.doc.hidden = section !== "doc";
  }

  function showError(message) {
    els.errorMessage.textContent = message || "Unknown error";
    showOnly("error");
  }

  function renderOhlcvCard() {
    var ohlcv = (state.manifest && state.manifest.ohlcv) || {};
    els.statLatest.textContent = ohlcv.latest_date || "—";
    els.statDays.textContent = formatNumber(ohlcv.days);
    els.statRows.textContent = formatNumber(ohlcv.rows);
    els.statSymbols.textContent = formatNumber(ohlcv.symbols);

    if (ohlcv.latest_path) {
      els.ohlcvLatestLink.href = encodePath(ohlcv.latest_path);
      els.ohlcvLatestLink.textContent = "Latest daily file (" + (ohlcv.latest_date || "") + ".csv.gz)";
      els.ohlcvLatestLink.hidden = false;
    } else {
      els.ohlcvLatestLink.hidden = true;
    }
    if (ohlcv.symbol_names_path) {
      els.ohlcvSymbolsLink.href = encodePath(ohlcv.symbol_names_path);
      els.ohlcvSymbolsLink.hidden = false;
    } else {
      els.ohlcvSymbolsLink.hidden = true;
    }
    els.ohlcvReadmeLink.href = "#ohlcv";
  }

  function makeBadge(text, kind) {
    var span = document.createElement("span");
    span.className = "badge " + (kind || "");
    span.textContent = text;
    return span;
  }

  function renderJournalList() {
    var query = els.searchInput.value.trim().toLowerCase();
    var filter = els.filterSelect.value;
    state.filtered = state.journals.filter(function (j) {
      if (filter === "solid" && !j.solid) return false;
      if (filter === "no" && j.solid) return false;
      if (!query) return true;
      var haystack = [
        j.date, j.verdict || "", j.symbol || "", (j.symbols || []).join(" "), j.title || ""
      ].join(" ").toLowerCase();
      return haystack.indexOf(query) !== -1;
    });

    els.journalList.textContent = "";
    state.filtered.forEach(function (j) {
      var li = document.createElement("li");
      var button = document.createElement("button");
      button.type = "button";
      button.className = "journal-item" + (state.current && state.current.kind === "journal" && state.current.date === j.date ? " active" : "");
      button.dataset.date = j.date;
      button.addEventListener("click", function () {
        location.hash = j.date;
        if (isMobile()) closeSidebar();
      });

      var top = document.createElement("span");
      top.className = "journal-item-top";
      var date = document.createElement("span");
      date.className = "journal-date";
      date.textContent = j.date;
      top.appendChild(date);
      top.appendChild(makeBadge(j.solid ? "SETUP" : "NO SETUP", j.solid ? "badge-solid badge-tiny" : "badge-none badge-tiny"));

      var sub = document.createElement("span");
      sub.className = "journal-item-sub";
      if (j.solid && j.symbol) sub.textContent = j.symbol;
      else sub.textContent = j.verdict && j.verdict.toUpperCase() !== "UNKNOWN" ? "No solid setup" : "Daily review";

      button.appendChild(top);
      button.appendChild(sub);
      li.appendChild(button);
      els.journalList.appendChild(li);
    });

    var total = state.journals.length;
    elCount(total, state.filtered.length, query, filter);
    els.journalEmpty.hidden = state.filtered.length > 0;
    if (!state.filtered.length) {
      els.journalEmpty.textContent = total === 0 ? "No journal entries yet." : "No entries match your search or filter.";
    }
  }

  function elCount(total, shown, query, filter) {
    if (total === 0) {
      els.listCount.textContent = "0 entries";
    } else if (shown === total) {
      els.listCount.textContent = total + (total === 1 ? " entry" : " entries");
    } else {
      els.listCount.textContent = "Showing " + shown + " of " + total;
    }
  }

  function markActiveListItem() {
    var buttons = els.journalList.querySelectorAll(".journal-item");
    for (var i = 0; i < buttons.length; i += 1) {
      var b = buttons[i];
      var active = !!(state.current && state.current.kind === "journal" && state.current.date === b.dataset.date);
      b.classList.toggle("active", active);
    }
  }

  function setHeader(opts) {
    els.docKicker.textContent = opts.kicker || "";
    els.docTitle.textContent = opts.title || "";
    els.docBadge.textContent = opts.badge || "";
    els.docBadge.className = "badge " + (opts.badgeClass || "badge-neutral");
    if (opts.symbol) {
      els.docSymbol.textContent = opts.symbol;
      els.docSymbol.hidden = false;
    } else {
      els.docSymbol.hidden = true;
      els.docSymbol.textContent = "";
    }
    els.docPath.textContent = opts.path || "";
    els.docRawLink.href = encodePath(opts.rawPath || opts.path || "#");
    els.docNav.hidden = !opts.showNav;
    els.keyHint.hidden = !opts.showNav;
  }

  function setNavButtons(date) {
    var idx = state.journals.findIndex(function (j) { return j.date === date; });
    var newer = idx > 0 ? state.journals[idx - 1] : null;
    var older = idx >= 0 && idx < state.journals.length - 1 ? state.journals[idx + 1] : null;

    els.prevBtn.textContent = newer ? "← Newer: " + newer.date : "← Newer";
    els.prevBtn.disabled = !newer;
    els.prevBtn.dataset.date = newer ? newer.date : "";
    els.nextBtn.textContent = older ? "Older: " + older.date + " →" : "Older →";
    els.nextBtn.disabled = !older;
    els.nextBtn.dataset.date = older ? older.date : "";
  }

  function renderJournalHeader(j) {
    var unknownVerdict = !j.solid && String(j.verdict || "").toUpperCase() === "UNKNOWN";
    var badgeText = j.solid ? "SOLID SETUP" : (unknownVerdict ? "REVIEW" : "NO SOLID SETUP");
    var badgeClass = j.solid ? "badge-solid" : "badge-none";
    setHeader({
      kicker: "NEPSE Daily Review",
      title: j.date,
      badge: badgeText,
      badgeClass: badgeClass,
      symbol: j.symbol || "",
      path: j.path,
      rawPath: j.path,
      showNav: true
    });
    setNavButtons(j.date);
    document.title = j.date + " — NEPSE Auto Trade Info";
  }

  function renderOhlcvHeader(ohlcv) {
    setHeader({
      kicker: "Clean Market Data",
      title: "OHLCV Dataset",
      badge: "DATA",
      badgeClass: "badge-data",
      symbol: "",
      path: ohlcv.readme_path || "OHLCV/README.md",
      rawPath: ohlcv.readme_path || "OHLCV/README.md",
      showNav: false
    });
    document.title = "OHLCV Dataset — NEPSE Auto Trade Info";
  }

  function loadDocument(opts) {
    if (state.abort) state.abort.abort();
    var controller = new AbortController();
    state.abort = controller;
    showOnly("loading");

    fetch(encodePath(opts.path), { cache: "no-store", signal: controller.signal })
      .then(function (res) {
        if (!res.ok) throw new Error("Could not load " + opts.path + " (HTTP " + res.status + ").");
        return res.text();
      })
      .then(function (text) {
        if (opts.onHeader) opts.onHeader();
        els.docContent.innerHTML = window.NepseMarkdown.render(stripLeadingTitle(text));
        showOnly("doc");
        if (opts.scroll !== false) window.scrollTo(0, 0);
      })
      .catch(function (err) {
        if (err && err.name === "AbortError") return;
        showError(err && err.message ? err.message : "Unknown error");
      });
  }

  function openJournal(j) {
    state.current = { kind: "journal", date: j.date };
    markActiveListItem();
    renderJournalHeader(j);
    loadDocument({ path: j.path });
  }

  function openOhlcv() {
    var ohlcv = (state.manifest && state.manifest.ohlcv) || {};
    state.current = { kind: "ohlcv" };
    markActiveListItem();
    renderOhlcvHeader(ohlcv);
    loadDocument({ path: ohlcv.readme_path || "OHLCV/README.md" });
  }

  function showEmpty() {
    state.current = null;
    markActiveListItem();
    document.title = "NEPSE Auto Trade Info";
    showOnly("empty");
  }

  function currentHash() {
    var raw = location.hash ? location.hash.slice(1) : "";
    try { return decodeURIComponent(raw); } catch (_e) { return raw; }
  }

  function route() {
    if (!state.manifest) return;
    var hash = currentHash().trim();
    if (!hash) {
      if (state.journals.length) {
        var latest = state.journals[0];
        history.replaceState(null, "", "#" + latest.date);
        openJournal(latest);
      } else {
        showEmpty();
      }
      return;
    }
    if (hash === "ohlcv") {
      openOhlcv();
      return;
    }
    var journal = state.journals.find(function (j) { return j.date === hash; });
    if (journal) {
      openJournal(journal);
      return;
    }
    state.current = null;
    markActiveListItem();
    showError("No journal entry found for “" + hash + "”.");
  }

  function loadManifest() {
    showOnly("loading");
    fetch("manifest.json", { cache: "no-store" })
      .then(function (res) {
        if (!res.ok) throw new Error("Could not load manifest.json (HTTP " + res.status + ").");
        return res.json();
      })
      .then(function (data) {
        state.manifest = data || {};
        state.journals = (state.manifest.journals || []).slice().sort(function (a, b) {
          return String(b.date).localeCompare(String(a.date));
        });
        renderOhlcvCard();
        renderJournalList();
        route();
      })
      .catch(function (err) {
        showError(err && err.message ? err.message : "Could not load manifest.json.");
      });
  }

  function copyCurrentLink() {
    var text = location.href;
    function done() {
      var old = els.copyLinkBtn.textContent;
      els.copyLinkBtn.textContent = "Copied!";
      window.setTimeout(function () { els.copyLinkBtn.textContent = old; }, 1400);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, done) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); done(); } catch (_e) { /* ignore */ }
    document.body.removeChild(ta);
  }

  function goRelative(delta) {
    if (!state.current || state.current.kind !== "journal") return;
    var idx = state.journals.findIndex(function (j) { return j.date === state.current.date; });
    var target = idx + delta;
    if (idx >= 0 && target >= 0 && target < state.journals.length) {
      location.hash = state.journals[target].date;
    }
  }

  function handleKeydown(ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    var target = ev.target;
    var tag = target && target.tagName ? target.tagName.toLowerCase() : "";
    if (tag === "input" || tag === "textarea" || tag === "select" || (target && target.isContentEditable)) {
      if (ev.key === "Escape" && target === els.searchInput) target.blur();
      return;
    }
    if (ev.key === "/") {
      ev.preventDefault();
      els.searchInput.focus();
      return;
    }
    if (ev.key === "j") {
      ev.preventDefault();
      goRelative(1);
      return;
    }
    if (ev.key === "k") {
      ev.preventDefault();
      goRelative(-1);
    }
  }

  function init() {
    cacheEls();
    setupTheme();

    els.searchInput.addEventListener("input", renderJournalList);
    els.filterSelect.addEventListener("change", renderJournalList);
    els.menuToggle.addEventListener("click", toggleSidebar);
    els.navOverlay.addEventListener("click", closeSidebar);
    els.retryBtn.addEventListener("click", function () {
      if (state.manifest) route();
      else loadManifest();
    });
    els.ohlcvReadmeLink.addEventListener("click", function (ev) {
      ev.preventDefault();
      location.hash = "ohlcv";
      if (isMobile()) closeSidebar();
    });
    var emptyOhlcv = els.emptyOhlcvLink;
    if (emptyOhlcv) {
      emptyOhlcv.addEventListener("click", function (ev) {
        ev.preventDefault();
        location.hash = "ohlcv";
      });
    }
    els.copyLinkBtn.addEventListener("click", copyCurrentLink);
    els.prevBtn.addEventListener("click", function () {
      if (els.prevBtn.dataset.date) location.hash = els.prevBtn.dataset.date;
    });
    els.nextBtn.addEventListener("click", function () {
      if (els.nextBtn.dataset.date) location.hash = els.nextBtn.dataset.date;
    });
    window.addEventListener("hashchange", route);
    document.addEventListener("keydown", handleKeydown);
    window.addEventListener("resize", function () {
      if (!isMobile()) closeSidebar();
    });

    loadManifest();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
