const STORAGE_TMDB = "tv_film_check_tmdb_key";
const todayLabel = document.getElementById("todayLabel");
const settingsPanel = document.getElementById("settingsPanel");
const tmdbKeyInput = document.getElementById("tmdbKeyInput");
const statusBox = document.getElementById("statusBox");
const movieGrid = document.getElementById("movieGrid");
const resultCount = document.getElementById("resultCount");
const searchBtn = document.getElementById("searchBtn");
let cachedXmlDoc = null;

function updateClock() { const n = new Date(); todayLabel.textContent = "Heute: " + n.toLocaleDateString("de-DE", { weekday: "long", day: "2-digit", month: "long", year: "numeric" }) + " · " + n.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) + " Uhr"; }
updateClock();
setInterval(updateClock, 10000);
tmdbKeyInput.value = localStorage.getItem(STORAGE_TMDB) || "";
if (!tmdbKeyInput.value) settingsPanel.classList.add("open");

document.getElementById("toggleSettingsBtn").addEventListener("click", () => settingsPanel.classList.toggle("open"));
document.getElementById("saveKeyBtn").addEventListener("click", () => {
  localStorage.setItem(STORAGE_TMDB, tmdbKeyInput.value.trim());
  settingsPanel.classList.remove("open");
  statusBox.textContent = "TMDB-Key gespeichert!";
});

["dayFilters", "channelFilters", "typeFilters", "genreFilters", "ratingFilters"].forEach((id) => {
  const c = document.getElementById(id);
  c.querySelectorAll(".pill").forEach((b) => b.addEventListener("click", () => {
    c.querySelectorAll(".pill").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    if (id === "typeFilters") {
      const isMovie = b.dataset.value === "movie";
      document.getElementById("genreGroup").style.display = isMovie ? "block" : "none";
      document.getElementById("ratingGroup").style.display = isMovie ? "block" : "none";
      searchBtn.textContent = b.dataset.value === "movie" ? "🔍 Gute Filme finden" : (b.dataset.value === "sport" ? "🔍 Sport finden" : (b.dataset.value === "docu" ? "🔍 Dokus finden" : "🔍 Unterhaltung finden"));
    }
  }));
});
const getActiveValue = (id) => document.querySelector("#" + id + " .pill.active").dataset.value;
function parseXmlDate(str) {
  if (!str || str.length < 14) return null;
  const y = +str.slice(0, 4), m = +str.slice(4, 6) - 1, d = +str.slice(6, 8), hh = +str.slice(8, 10), mm = +str.slice(10, 12);
  const tz = str.match(/([+-])(\d{2})(\d{2})$/);
  if (tz) return new Date(Date.UTC(y, m, d, hh, mm) - (tz[1] === "+" ? 1 : -1) * (+tz[2] * 60 + +tz[3]) * 60000);
  return new Date(y, m, d, hh, mm);
}

const STORAGE_PASS = "tv_finder_app_pass";
const lockScreen = document.getElementById("lockScreen");
const appPassInput = document.getElementById("appPassInput");
if (localStorage.getItem(STORAGE_PASS)) lockScreen.style.display = "none";
document.getElementById("unlockBtn").onclick = () => {
  const p = appPassInput.value.trim();
  if (!p) return;
  localStorage.setItem(STORAGE_PASS, p);
  lockScreen.style.display = "none";
  cachedXmlDoc = null;
};
appPassInput.addEventListener("keydown", (e) => { if (e.key === "Enter") document.getElementById("unlockBtn").click(); });

async function decryptOpenSsl(buf, pass) {
  const bytes = new Uint8Array(buf);
  const salt = bytes.slice(8, 16), ct = bytes.slice(16);
  const km = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, km, 384);
  const key = await crypto.subtle.importKey("raw", bits.slice(0, 32), { name: "AES-CBC" }, false, ["decrypt"]);
  const pt = await crypto.subtle.decrypt({ name: "AES-CBC", iv: bits.slice(32, 48) }, key, ct);
  return new TextDecoder().decode(pt);
}

async function loadGermanXmltv() {
  if (cachedXmlDoc) return cachedXmlDoc;
  const pass = localStorage.getItem(STORAGE_PASS) || "";
  const res = await fetch("epg.enc?t=" + Date.now());
  if (!res.ok) throw new Error("Verschluesselte Daten (epg.enc) noch nicht bereit.");
  try {
    const xmlText = await decryptOpenSsl(await res.arrayBuffer(), pass);
    cachedXmlDoc = new DOMParser().parseFromString(xmlText, "text/xml");
    return cachedXmlDoc;
  } catch (e) {
    localStorage.removeItem(STORAGE_PASS);
    lockScreen.style.display = "flex";
    document.getElementById("lockErr").textContent = "Falsches Passwort – bitte erneut eingeben.";
    throw new Error("Falsches Zugangspasswort.");
  }
}

function classifyChannel(name) {
  const n = name.toLowerCase();
  if (/sky|warner|kinowelt|classics|axn|universal|silverline|syfy|13th|sony|mgm|romance tv|heimatkanal|prosieben fun|sat\.1 emotions|rtl crime|rtl passion|geo television/.test(n)) return "pay";
  if (/^(das erste|ard|zdf|arte|3sat|one|zdfneo|zdfinfo|phoenix|br|wdr|ndr|swr|hr|mdr|rbb|sr|kika)/.test(n)) return "public";
  return "free";
}

function matchesProgType(prog, dur, pType) {
  const cats = Array.from(prog.querySelectorAll("category")).map((c) => c.textContent.toLowerCase()).join(" ");
  const title = (prog.querySelector("title")?.textContent || "").toLowerCase();
  const all = cats + " " + title;
  if (pType === "sport") {
    const isSport = /sport|tennis|motorsport|darts|handball|biathlon|\bski|wintersport|boxen|leichtathletik|radsport|golf|snooker/.test(cats) && !/fashion|lifestyle|mode|komödie|spielfilm|film/.test(all);
    const isExcluded = /fußball|fussball|soccer|bundesliga|champions league|europa league|conference league|dfb-pokal|dfb pokal|premier league|la liga|serie a|ligue 1|kreisliga|regionalliga|2\. liga|3\. liga|nfl|american football|super bowl|touchdown|mlb|baseball|nba|basketball|nhl/.test(all);
    return isSport && !isExcluded;
  }
  if (pType === "docu") return /doku|dokumentation|reportage|wissen|geschichte|natur|tierwelt|weltreise|entdeckung|biografie|porträt/.test(all) && !/spielfilm|film|serie|soap/.test(cats);
  if (pType === "entertainment") return /show|unterhaltung|comedy|kabarett|quiz|musik|konzert|castingshow|satire|late night|talk/.test(all) && !/spielfilm|film/.test(cats);
  if (/serie|soap|show|nachrichten|magazin|sport|talk|doku|reportage|kinder/.test(cats)) return false;
  if (/spielfilm|film|movie|komödie|thriller|krimi|drama|action|sci-fi|western|horror|fantasy|abenteuer/.test(cats)) return true;
  return dur >= 78 && dur <= 220;
}
async function enrichWithTmdb(m, tmdbKey) {
  try {
    const q = encodeURIComponent(m.title), y = m.year ? "&year=" + encodeURIComponent(m.year) : "";
    const res = await fetch("https://api." + "themoviedb.org/3/search/movie?api_key=" + encodeURIComponent(tmdbKey) + "&language=de-DE&query=" + q + y);
    const hit = (await res.json()).results?.[0];
    if (hit && hit.vote_count >= 25) {
      m.rating = Number(hit.vote_average);
      if (hit.poster_path) m.posterUrl = "https://image." + "tmdb.org/t/p/w300" + hit.poster_path;
      if (hit.overview && hit.overview.trim().length > 20) m.summary = hit.overview.trim();
      if (hit.release_date) m.year = hit.release_date.slice(0, 4);
      if (hit.original_language) m.country = hit.original_language === "en" ? "USA/UK" : hit.original_language.toUpperCase();
      m.genreIds = hit.genre_ids || []; m.tmdbId = hit.id;
      try {
        const vRes = await fetch(["https://api.themoviedb.","org/3/movie/"].join("") + hit.id + "/videos?api_key=" + encodeURIComponent(tmdbKey) + "&language=de-DE");
        const vData = await vRes.json();
        const vid = (vData.results || []).find(x => x.site === "YouTube" && x.type === "Trailer") || (vData.results || []).find(x => x.site === "YouTube");
        if (vid && vid.key) m.trailerUrl = /Silk|AFT/i.test(navigator.userAgent) ? (["https://www.youtube.","com/watch?v="].join("") + vid.key) : (["https://www.youtube-nocookie.","com/embed/"].join("") + vid.key + "?playlist=" + vid.key + "&autoplay=1&iv_load_policy=3&loop=1");
      } catch (ve) {}
    }
  } catch (e) {}
  return m;
}

function getTrailerUrl(m) {
  if (m.trailerUrl) return m.trailerUrl;
  return ["https://www.youtube.","com/results?search_query="].join("") + encodeURIComponent(m.title + (m.year ? " " + m.year : "") + " Trailer deutsch");
}

function matchesGenre(m, g) {
  if (g === "all") return true;
  const ids = m.genreIds || [], txt = (m.genre || "").toLowerCase();
  if (g === "action") return ids.includes(28) || ids.includes(53) || ids.includes(80) || /action|thriller|krimi/.test(txt);
  if (g === "comedy") return ids.includes(35) || /komödie|comedy/.test(txt);
  if (g === "drama") return ids.includes(18) || ids.includes(10749) || /drama|romanze|liebe/.test(txt);
  if (g === "horror") return ids.includes(27) || ids.includes(9648) || /horror|mystery|grusel/.test(txt);
  if (g === "adventure") return ids.includes(12) || /abenteuer|adventure|expedition/.test(txt);
  if (g === "scifi") return ids.includes(878) || ids.includes(14) || /sci-fi|fantasy|science/.test(txt);
  return true;
}

const kwInput = document.getElementById("keywordInput");
document.getElementById("clearKeywordBtn").onclick = () => { kwInput.value = ""; kwInput.focus(); };
kwInput.addEventListener("keydown", (e) => { if (e.key === "Enter") searchBtn.click(); });

searchBtn.addEventListener("click", async () => {
  const kw = (kwInput.value || "").trim().toLowerCase();
  const tmdbKey = localStorage.getItem(STORAGE_TMDB) || "", pType = getActiveValue("typeFilters");
  if (pType === "movie" && !tmdbKey) { settingsPanel.classList.add("open"); return; }
  const dayOff = +getActiveValue("dayFilters"), tMode = document.getElementById("timeSelect").value, chanFilter = getActiveValue("channelFilters"), genre = getActiveValue("genreFilters"), minRating = +getActiveValue("ratingFilters");
  searchBtn.disabled = true; movieGrid.innerHTML = ""; statusBox.style.display = "block"; statusBox.textContent = "Durchsuche Programm...";
  try {
    const doc = await loadGermanXmltv(), chMap = {};
    doc.querySelectorAll("channel").forEach((c) => { chMap[c.getAttribute("id")] = c.querySelector("display-name")?.textContent?.trim() || ""; });
    const now = new Date(), base = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (kw ? 0 : dayOff));
    const h = (hrs) => new Date(base.getTime() + hrs * 3600000);
    let sMin = h(20), eMax = h(20.6), strictStart = true;
    if (tMode === "now") { sMin = now; eMax = new Date(now.getTime() + 60000); strictStart = false; }
    else if (tMode === "next") { sMin = now; eMax = new Date(now.getTime() + 90 * 60000); strictStart = true; }
    else if (tMode === "2200") { sMin = h(21.75); eMax = h(22.6); strictStart = false; }
    else if (tMode === "evening") { sMin = h(20); eMax = h(24); strictStart = false; }
    else if (tMode === "allday") { sMin = h(5); eMax = h(29); strictStart = true; }
    else if (tMode === "05-14") { sMin = h(5); eMax = h(14); strictStart = false; }
    else if (tMode === "14-18") { sMin = h(14); eMax = h(18); strictStart = false; }
    else if (tMode === "18-20") { sMin = h(18); eMax = h(20); strictStart = false; }
    else if (tMode === "20-22") { sMin = h(20); eMax = h(22); strictStart = false; }
    else if (tMode === "22-24") { sMin = h(22); eMax = h(24); strictStart = false; }
    else if (tMode === "00-05") { sMin = h(24); eMax = h(29); strictStart = false; }
    if (kw) { sMin = now; eMax = h(78); strictStart = false; }
    const raw = [];
    doc.querySelectorAll("programme").forEach((p) => {
      const s = parseXmlDate(p.getAttribute("start")), e = parseXmlDate(p.getAttribute("stop"));
      if (!s || !e) return;
      if (strictStart ? (s < sMin || s > eMax) : (e <= sMin || s >= eMax)) return;
      const chId = p.getAttribute("channel") || "", chName = chMap[chId] || chId;
      if (/^(tv2|dr1|dr2|svt|nrk|npo|vrt|canvas|ketnet|tf1|france|m6|rai|bbc|itv)/i.test(chName.trim()) || /\.(dk|se|no|fi|nl|be|fr|it|pl|cz|hu)$/i.test(chId.trim())) return;
      if (/canal\+|tf1|france|m6|arte\.fr|rts|rsi|rai|bbc|itv/i.test(chName + " " + chId)) return;
      const chType = classifyChannel(chName);
      if (chanFilter.includes("Nur Pay-TV") && chType !== "pay") return;
      if (chanFilter.includes("Alle Free-TV") && chType === "pay") return;
      if (chanFilter.includes("Öffentlich-Rechtlich") && chType !== "public") return;
      const pTitle = p.querySelector("title")?.textContent?.trim() || "", pSub = p.querySelector("sub-title")?.textContent?.trim() || "", pCat = p.querySelector("category")?.textContent?.trim() || "", pCast = Array.from(p.querySelectorAll("actor, director")).map((a) => a.textContent).join(" ");
      if (kw) { const clean = kw.replace(/[^a-z0-9äöüß -]/g, ""); const re = new RegExp("(?:^|[^a-zäöüß])" + clean, "i"); if (!re.test(pTitle + " " + pSub + " " + pCat + " " + pCast)) return; } else if (!matchesProgType(p, (e - s) / 60000, pType)) return;
      raw.push({ startTs: s.getTime(), dateLabel: s.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" }), time: s.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) + "–" + e.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }), channel: chName, channelType: chType, title: p.querySelector("title")?.textContent?.trim() || "", year: p.querySelector("date")?.textContent?.trim() || "", genre: p.querySelector("category")?.textContent?.trim() || "", summary: p.querySelector("desc")?.textContent?.trim() || "", rating: 0, isMovie: pType === "movie" });
    });
    if (kw) { const enrichedKw = tmdbKey ? await Promise.all(raw.slice(0, 30).map((m) => enrichWithTmdb(m, tmdbKey))) : raw; renderMovies(enrichedKw.sort((a, b) => a.startTs - b.startTs)); return; }
    if (pType !== "movie") { renderMovies(raw.sort((a, b) => a.startTs - b.startTs)); return; }
    const enriched = await Promise.all(raw.map((m) => enrichWithTmdb(m, tmdbKey)));
    renderMovies(enriched.filter((m) => m.rating >= minRating && matchesGenre(m, genre)).sort((a, b) => a.startTs - b.startTs));
  } catch (err) { statusBox.textContent = "❌ " + err.message; } finally { searchBtn.disabled = false; }
});

let currentList = [], currentIndex = -1, touchStartX = 0, touchStartY = 0, wheelLock = 0, lastTap = 0;

function renderMovies(items) {
  movieGrid.innerHTML = "";
  if (!items.length) { statusBox.style.display = "block"; statusBox.textContent = "Keine Treffer für diese Auswahl."; resultCount.textContent = "0 Treffer"; return; }
  statusBox.style.display = "none"; resultCount.textContent = items.length + " Treffer gefunden";
  currentList = items;
  try { localStorage.setItem("tv_last_items", JSON.stringify(items)); localStorage.setItem("tv_last_status", statusBox.textContent); } catch (e) {}
  items.forEach((m, idx) => {
    const card = document.createElement("article"); card.className = "movie-card";
    card.addEventListener("dblclick", (ev) => { if (ev.target.tagName !== "A") openDetail(idx); });
    card.addEventListener("touchend", (ev) => {
      if (ev.target.tagName === "A") return;
      const now = Date.now();
      if (now - lastTap < 320) { ev.preventDefault(); openDetail(idx); }
      lastTap = now;
    });
    const inner = document.createElement("div"); inner.className = "movie-card-inner";
    if (m.posterUrl) { const img = document.createElement("img"); img.className = "movie-poster"; img.src = m.posterUrl; img.alt = m.title; img.onclick = () => openDetail(idx); inner.appendChild(img); }
    const content = document.createElement("div"); content.className = "movie-content";
    const top = document.createElement("div"); top.className = "card-top";
    const tc = document.createElement("span"); tc.className = "time-channel"; tc.textContent = m.dateLabel + " · " + m.time + " Uhr · " + m.channel;
    const badge = document.createElement("span"); badge.className = "badge " + m.channelType;
    badge.textContent = m.channelType === "pay" ? "Pay-TV" : (m.channelType === "public" ? "Öffentl.-Rechtl." : "Free-TV");
    const zoomBtn = document.createElement("button"); zoomBtn.className = "icon-btn"; zoomBtn.style.padding = "4px 10px"; zoomBtn.style.minWidth = "34px"; zoomBtn.style.flexShrink = "0"; zoomBtn.style.fontSize = "0.9rem"; zoomBtn.textContent = "⛶"; zoomBtn.title = "Einzelansicht öffnen"; zoomBtn.onclick = (ev) => { ev.stopPropagation(); openDetail(idx); }; top.append(tc, badge, zoomBtn);
    const h2 = document.createElement("h2"); h2.className = "movie-title"; h2.textContent = m.title; h2.onclick = () => openDetail(idx);
    const meta = document.createElement("div"); meta.className = "movie-meta";
    meta.textContent = (m.year ? m.year + " · " : "") + (m.country ? "(" + m.country + ") · " : "") + m.genre;
    content.append(top, h2, meta);
    if (m.isMovie && m.rating > 0) {
      const rRow = document.createElement("div"), rBox = document.createElement("span"); rBox.className = "rating-box";
      rBox.textContent = "★ " + m.rating.toFixed(1) + " / 10 (TMDB)"; rRow.appendChild(rBox);
      if (m.tmdbId) { const a = document.createElement("a"); a.className = "tmdb-link"; a.href = ["https://www.themoviedb.","org/movie/"].join("") + m.tmdbId + "?language=de"; a.target = "_blank"; a.textContent = "Details ↗"; rRow.appendChild(a); }
      const tr = document.createElement("a"); tr.className = "tmdb-link"; tr.href = getTrailerUrl(m); tr.target = /Silk|AFT/i.test(navigator.userAgent) ? "_self" : "_blank"; tr.textContent = "▶️ Trailer"; rRow.appendChild(tr);
      content.appendChild(rRow);
    }
    if (!m.isMovie) {
      const rRow = document.createElement("div"), a = document.createElement("a"); a.className = "tmdb-link"; a.style.marginLeft = "0"; a.target = "_blank"; a.textContent = "Details ↗";
      a.href = "https://google.com" + "/search?q=" + encodeURIComponent(m.title + " " + m.channel + " TV Programm");
      const tr = document.createElement("a"); tr.className = "tmdb-link"; tr.href = getTrailerUrl(m); tr.target = /Silk|AFT/i.test(navigator.userAgent) ? "_self" : "_blank"; tr.textContent = "▶️ Trailer"; rRow.append(a, tr); content.appendChild(rRow);
    }
    const p = document.createElement("p"); p.className = "movie-desc"; p.textContent = (m.summary || "").replace(/\\n/g, " ");
    p.addEventListener("click", () => p.classList.toggle("expanded"));
    content.appendChild(p); inner.appendChild(content); card.appendChild(inner); movieGrid.appendChild(card);
  });
}

function closeDetailModal(animUp) {
  const modal = document.getElementById("detailModal"), card = document.getElementById("detailCard");
  if (!modal) return;
  const finish = () => { modal.classList.remove("open"); modal.style.display = "none"; setTimeout(() => document.body.classList.remove("modal-open"), 450); card.style.transform = ""; card.style.opacity = "1"; currentIndex = -1; };
  if (animUp) { card.style.transform = "translateY(-110%)"; card.style.opacity = "0"; setTimeout(finish, 200); }
  else finish();
}

function openDetail(idx, dir) {
  const m = currentList[idx];
  if (!m) return;
  currentIndex = idx;
  const modal = document.getElementById("detailModal"), card = document.getElementById("detailCard");
  document.body.classList.add("modal-open");
  const url = m.tmdbId ? ("https://themoviedb.org" + "/movie/" + m.tmdbId + "?language=de") : ("https://google.com" + "/search?q=" + encodeURIComponent(m.title + " " + m.channel + " TV Programm"));
  const ytUrl = getTrailerUrl(m);
  const renderContent = () => {
    card.innerHTML =
      "<div class=\"detail-header\"><span class=\"date-subtitle\">Beitrag " + (idx + 1) + " von " + currentList.length + "</span><button class=\"icon-btn\" id=\"closeModalBtn\">✕ Schließen</button></div>" +
      "<div class=\"detail-body\">" +
        (m.posterUrl ? "<img class=\"detail-poster\" src=\"" + m.posterUrl + "\">" : "") +
        "<div class=\"movie-content\">" +
          "<div class=\"time-channel\">" + m.dateLabel + " · " + m.time + " Uhr · " + m.channel + "</div>" +
          "<h2 class=\"movie-title\">" + m.title + "</h2>" +
          "<div class=\"movie-meta\">" + (m.year ? m.year + " · " : "") + (m.country ? "(" + m.country + ") · " : "") + m.genre + "</div>" +
          (m.isMovie && m.rating > 0 ? "<div class=\"rating-box\">★ " + m.rating.toFixed(1) + " / 10 (TMDB)</div>" : "") +
          "<p style=\"color:#eef1f8\">" + (m.summary || "").replace(/\\n/g, " ") + "</p>" +
          "<div style=\"display:flex;gap:10px;flex-wrap:wrap;margin-top:4px\"><a class=\"btn-primary\" style=\"text-decoration:none;padding:7px 14px;font-size:.88rem\" target=\"" + (/Silk|AFT/i.test(navigator.userAgent) ? "_self" : "_blank") + "\" id=\"playTrailerBtn\" href=\"" + ytUrl + "\">▶️ Trailer</a><a class=\"icon-btn\" style=\"text-decoration:none\" target=\"_blank\" href=\"" + url + "\">Details im Web ↗</a></div>" +
        "</div>" +
      "</div>" +
      "<div class=\"detail-hint\">← Wischen: Nächster · → Wischen: Vorheriger · ↑ Nach oben wischen: Schließen</div>";
    document.getElementById("closeModalBtn").onclick = () => closeDetailModal(true);
    card.setAttribute("tabindex", "0"); card.focus(); 
    modal.onclick = (e) => { if (e.target === modal) closeDetailModal(false); };
  };
  if (dir) {
    card.style.transform = dir > 0 ? "translateX(-110%)" : "translateX(110%)"; card.style.opacity = "0";
    setTimeout(() => {
      renderContent(); card.style.transition = "none";
      card.style.transform = dir > 0 ? "translateX(110%)" : "translateX(-110%)";
      requestAnimationFrame(() => { card.style.transition = ""; card.style.transform = "translateX(0)"; card.style.opacity = "1"; });
    }, 180);
  } else { renderContent(); modal.classList.add("open"); modal.style.display = "flex"; }
}

document.addEventListener("touchstart", (e) => { touchStartX = e.touches[0].clientX; touchStartY = e.touches[0].clientY; }, { passive: true });
document.addEventListener("touchend", (e) => {
  const modal = document.getElementById("detailModal");
  if (!modal || !modal.classList.contains("open")) return;
  const dx = e.changedTouches[0].clientX - touchStartX, dy = e.changedTouches[0].clientY - touchStartY;
  if (Math.abs(dy) > Math.abs(dx) && dy < -55) closeDetailModal(true);
  else if (Math.abs(dx) > 50) openDetail(dx < 0 ? currentIndex + 1 : currentIndex - 1, dx < 0 ? 1 : -1);
});

document.addEventListener("wheel", (e) => {
  const modal = document.getElementById("detailModal");
  if (!modal || !modal.classList.contains("open") || /Silk|AFT/i.test(navigator.userAgent)) return;
  e.preventDefault();
  if (Date.now() - wheelLock < 450) return;
  if (Math.abs(e.deltaX) > 30 && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
    wheelLock = Date.now(); openDetail(e.deltaX > 0 ? currentIndex + 1 : currentIndex - 1, e.deltaX > 0 ? 1 : -1);
  } else if (e.deltaY > 18 && (document.getElementById("detailCard")?.scrollTop || 0) <= 0) {
    wheelLock = Date.now(); closeDetailModal(true);
  }
}, { passive: false });

document.addEventListener("keydown", (e) => {
  const modal = document.getElementById("detailModal");
  if (!modal || !modal.classList.contains("open")) return;
  if (e.key === "Escape" || e.key === "Backspace") closeDetailModal(true);
  if (e.key === "ArrowRight") openDetail(currentIndex + 1, 1);
  if (e.key === "ArrowLeft") openDetail(currentIndex - 1, -1);
  if (e.key === "ArrowDown") { e.preventDefault(); document.getElementById("detailCard")?.scrollBy({ top: 140, behavior: "smooth" }); }
  if (e.key === "ArrowUp") { e.preventDefault(); document.getElementById("detailCard")?.scrollBy({ top: -140, behavior: "smooth" }); }
});

const tglF=document.getElementById("toggleFiltersBtn"),ctrlS=document.getElementById("controlsSection");if(tglF&&ctrlS){tglF.onclick=()=>ctrlS.classList.toggle("collapsed");searchBtn.addEventListener("click",()=>{if(window.innerWidth<=600)ctrlS.classList.add("collapsed");});}

try { const navType = performance.getEntriesByType("navigation")[0]?.type; if (navType === "back_forward") { const savedItems = localStorage.getItem("tv_last_items"); if (savedItems) { const parsed = JSON.parse(savedItems); if (Array.isArray(parsed) && parsed.length) { renderMovies(parsed); const st = localStorage.getItem("tv_last_status"); if (st) statusBox.textContent = st; } } } else { localStorage.removeItem("tv_last_items"); localStorage.removeItem("tv_last_status"); } } catch (e) {}
