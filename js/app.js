// 城舆 · CHENGYU ATLAS — 主应用模块（数据驱动 verified_posters.json + 零硬编码伪验收）
let IMAGES = {};
let CITIES = [];
let PERSPECTIVES = [];
let STYLES = [];
let SWATCHES = [];
let SEASONS = [];
let CITYWALK_BANK = {};
let CW_STYLES = [];
let VERIFIED_POSTERS = {};
let CLEANED_COLLAGE_SET = new Set();

const QA_SIX_GATES = [
  "1. ArcGIS 卫星图 + OSM 标注双底图路网拓扑一致",
  "2. 桥梁位置、跨河关系与水系走向无偏移",
  "3. 建筑本体朝向、高度比例与标志立面准确",
  "4. 步行街 / 机动车道及人车路权符合实景",
  "5. 38° 长焦准正交轴测 + 3:4 满幅 0% 天空",
  "6. 60/30/10 午后暖金写实，零动漫描边与移轴虚化"
];

async function bootstrapChengyuData() {
  const [citiesRes, cwRes, stylesRes, verifiedRes] = await Promise.all([
    fetch("./data/cities.json").then(r => r.json()),
    fetch("./data/citywalk.json").then(r => r.json()),
    fetch("./data/styles.json").then(r => r.json()),
    fetch("./data/verified_posters.json").then(r => r.json()).catch(() => ({ posters: {}, cleanedCollageIds: [] }))
  ]);

  IMAGES = {};
  Object.entries(citiesRes.images || {}).forEach(([k, v]) => {
    IMAGES[k] = window.resolveAsset(v);
  });

  CITIES = citiesRes.cities.map(c => ({
    ...c,
    poster: window.resolveAsset(c.poster),
    closeup: c.closeup ? window.resolveAsset(c.closeup) : undefined
  }));

  PERSPECTIVES = (stylesRes.perspectives || []).map(p => ({
    ...p,
    beijingImg: window.resolveAsset(p.beijingImg)
  }));
  STYLES = stylesRes.studioStyles || [];
  SWATCHES = stylesRes.swatches || [];
  CW_STYLES = stylesRes.citywalkStyles || [];
  SEASONS = cwRes.seasons || [];
  CITYWALK_BANK = cwRes.routes || {};

  VERIFIED_POSTERS = {};
  Object.entries(verifiedRes.posters || {}).forEach(([lmId, entry]) => {
    if (entry && entry.file) {
      VERIFIED_POSTERS[lmId] = {
        ...entry,
        src: window.resolveAsset(entry.file)
      };
    }
  });
  CLEANED_COLLAGE_SET = new Set(verifiedRes.cleanedCollageIds || []);
}

    // ==================== STATE ====================
    let state = {
      activeTab: "studio",
      region: "cn",
      cityId: "beijing",
      landmarkId: "bj2",
      landmarkFilter: "all", // 'all' | 'verified' | 'pending'
      basemap: "satellite",  // 'satellite' (ArcGIS) | 'osm' (OSM labeled)
      searchQuery: "",
      qaDrawerOpen: false,
      qaChecked: new Set(),
      collection: []
    };

    let map = null;
    let tileLayerOsm = null;
    let tileLayerSat = null;
    let markersLayer = null;

    // ==================== HELPERS ====================
    function getCity() { return CITIES.find(c => c.id === state.cityId) || CITIES[0]; }
    function getLandmark() {
      const city = getCity();
      return city.landmarks.find(l => l.id === state.landmarkId) || city.landmarks[0];
    }
    function getVerifiedPoster(lmId) {
      return VERIFIED_POSTERS[lmId] || null;
    }
    function getLandmarkStatus(lmId) {
      const v = getVerifiedPoster(lmId);
      if (v) return v.tier || "dedicated";
      return CLEANED_COLLAGE_SET.has(lmId) ? "collage" : "pending";
    }
    function getCityVerifiedStats(city) {
      let verified = 0, hd2k = 0;
      city.landmarks.forEach(lm => {
        const v = getVerifiedPoster(lm.id);
        if (v) {
          verified++;
          if (v.tier === "hd-2k") hd2k++;
        }
      });
      return { verified, hd2k, total: city.landmarks.length };
    }
    function getGlobalStats() {
      let total = 0, verified = 0, hd2k = 0, collage = 0;
      CITIES.forEach(c => {
        c.landmarks.forEach(lm => {
          total++;
          const st = getLandmarkStatus(lm.id);
          if (getVerifiedPoster(lm.id)) {
            verified++;
            if (st === "hd-2k") hd2k++;
          } else if (st === "collage") {
            collage++;
          }
        });
      });
      return { total, verified, hd2k, collage };
    }
    function renderStatusBadgeHtml(lmId) {
      const st = getLandmarkStatus(lmId);
      if (st === "hd-2k") return '<span class="text-[10px] px-1.5 py-0.5 rounded shrink-0 font-bold bg-[#2A7F62] text-white">★ 2K新标</span>';
      if (st === "dedicated") return '<span class="text-[10px] px-1.5 py-0.5 rounded shrink-0 font-semibold bg-[#2A7F62]/15 text-[#2A7F62]">✓ 独立真图</span>';
      if (st === "legacy-unique") return '<span class="text-[10px] px-1.5 py-0.5 rounded shrink-0 font-semibold bg-[#2A4B8D]/12 text-[#2A4B8D]">✓ 存量单点</span>';
      if (st === "collage") return '<span class="text-[10px] px-1.5 py-0.5 rounded shrink-0 font-semibold bg-[#D9942A]/18 text-[#9A6314]">待换拼贴</span>';
      return '<span class="text-[10px] px-1.5 py-0.5 rounded shrink-0 font-medium bg-[#161B1D]/8 text-[#5A6568]">待补齐</span>';
    }
    function buildGeoSpecPrompt(city, lm) {
      return `[GEO_LOCK] WGS84=(${lm.lat.toFixed(5)}, ${lm.lng.toFixed(5)}) | CITY=${city.en} (${city.name}) | LANDMARK="${lm.name}"
[CAMERA]   38-deg telephoto quasi-orthographic axonometric aerial view, single real viewpoint, zero wide-angle distortion
[FRAMING]  3:4 vertical full-bleed composition, 0% sky, edge-to-edge real road network, bridges & roofscape, ZERO collage
[STYLE]    Photorealistic architectural poster, ZERO anime outline, ZERO tilt-shift blur, crisp global focus
[COLOR]    60/30/10 warm golden afternoon daylight palette, vibrant urban street vitality
[VERIFY]   Pre-checked against ArcGIS World_Imagery + OpenStreetMap road/bridge/orientation & pedestrian/vehicle right-of-way
[SUBJECT]  ${lm.anchor}`;
    }
    function buildPowerShellCommand(city, lm) {
      const safeName = lm.name.replace(/"/g, "'");
      return `.\\scripts\\add-poster.ps1 -City ${city.id} -Id ${lm.id} -Name "${safeName}" -Lat ${lm.lat.toFixed(5)} -Lng ${lm.lng.toFixed(5)} -File "D:\\posters\\${city.id}_${lm.id}_hd_2k.webp"`;
    }

    function showToast(msg) {
      const t = document.getElementById("toast");
      document.getElementById("toastMsg").textContent = msg;
      t.classList.remove("translate-y-20", "opacity-0");
      clearTimeout(window._toastTimer);
      window._toastTimer = setTimeout(() => {
        t.classList.add("translate-y-20", "opacity-0");
      }, 2200);
    }

    function copyText(text, successMsg) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => showToast(successMsg)).catch(() => fallbackCopy(text, successMsg));
      } else {
        fallbackCopy(text, successMsg);
      }
    }
    function fallbackCopy(text, successMsg) {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); showToast(successMsg); } catch (e) {}
      document.body.removeChild(ta);
    }

    // ==================== MAP ENGINE (ArcGIS Satellite + OSM Labeled Dual Basemap) ====================
    function initMap() {
      if (map) return;
      const lm = getLandmark();
      map = L.map("geoMap", { zoomControl: true, attributionControl: false }).setView([lm.lat, lm.lng], 16);
      tileLayerSat = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxNativeZoom: 18, maxZoom: 19 });
      tileLayerOsm = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxNativeZoom: 18, maxZoom: 19 });
      tileLayerSat.addTo(map);
      markersLayer = L.layerGroup().addTo(map);
      renderMapMarkers();
    }

    function setStudioBasemap(mode) {
      state.basemap = mode;
      const satBtn = document.getElementById("basemapSatBtn");
      const osmBtn = document.getElementById("basemapOsmBtn");
      if (satBtn && osmBtn) {
        satBtn.className = mode === "satellite"
          ? "px-2 py-0.5 rounded-md font-semibold bg-[#161B1D] text-white transition"
          : "px-2 py-0.5 rounded-md font-semibold text-[#5A6568] hover:text-[#161B1D] transition";
        osmBtn.className = mode === "osm"
          ? "px-2 py-0.5 rounded-md font-semibold bg-[#161B1D] text-white transition"
          : "px-2 py-0.5 rounded-md font-semibold text-[#5A6568] hover:text-[#161B1D] transition";
      }
      if (!map) return;
      if (mode === "satellite") {
        if (map.hasLayer(tileLayerOsm)) map.removeLayer(tileLayerOsm);
        if (!map.hasLayer(tileLayerSat)) tileLayerSat.addTo(map);
      } else {
        if (map.hasLayer(tileLayerSat)) map.removeLayer(tileLayerSat);
        if (!map.hasLayer(tileLayerOsm)) tileLayerOsm.addTo(map);
      }
    }

    function renderMapMarkers() {
      if (!map) return;
      markersLayer.clearLayers();
      const city = getCity();
      const activeLm = getLandmark();

      city.landmarks.forEach((lm, idx) => {
        const isActive = lm.id === activeLm.id;
        const icon = L.divIcon({
          className: "",
          html: `<div class="custom-pin ${isActive ? 'active' : ''}">${idx + 1}</div>`,
          iconSize: [26, 26],
          iconAnchor: [13, 13]
        });
        const marker = L.marker([lm.lat, lm.lng], { icon }).addTo(markersLayer);
        marker.bindTooltip(`<strong>${lm.name}</strong><br><span style="font-family:monospace;font-size:10px">${lm.lat.toFixed(5)}°N, ${lm.lng.toFixed(5)}°E</span>`, { direction: "top", offset: [0, -10] });
        marker.on("click", () => {
          state.landmarkId = lm.id;
          renderStudio();
        });
      });
    }

    // ==================== LIGHTBOX (1:1 INSPECTION + DOWNLOAD) ====================
    let _lbZoomed = false;
    function openLightbox(item) {
      if (!item || !item.img) {
        showToast("该地标尚未入库真实高清图");
        return;
      }
      const modal = document.getElementById("lightboxModal");
      const img = document.getElementById("lbImg");
      document.getElementById("lbTitle").textContent = `${item.city || ""} · ${item.landmark || ""}`.replace(/^ · /, "");
      document.getElementById("lbMeta").textContent = item.coords || "";
      document.getElementById("lbTags").textContent = [item.spec, item.style, item.perspective].filter(Boolean).join(" · ");
      img.src = item.img;
      _lbZoomed = false;
      img.className = "lb-img-fit rounded-lg shadow-2xl cursor-zoom-in transition-all";
      const zBtn = document.getElementById("lbZoomToggleBtn");
      if (zBtn) zBtn.textContent = "1:1 放大审图";
      const dl = document.getElementById("lbDownloadBtn");
      if (dl) {
        dl.href = item.img;
        dl.download = item.file || `${item.landmark || "poster"}.webp`;
      }
      modal.classList.remove("hidden");
      lucide.createIcons();
    }

    function toggleLightboxZoom() {
      const img = document.getElementById("lbImg");
      const zBtn = document.getElementById("lbZoomToggleBtn");
      if (!img) return;
      _lbZoomed = !_lbZoomed;
      img.className = _lbZoomed
        ? "lb-img-zoom rounded-lg shadow-2xl transition-all"
        : "lb-img-fit rounded-lg shadow-2xl cursor-zoom-in transition-all";
      if (zBtn) zBtn.textContent = _lbZoomed ? "适应窗口" : "1:1 放大审图";
    }

    // ==================== RENDER FUNCTIONS ====================
    function renderGlobalStats() {
      const gs = getGlobalStats();
      const topEl = document.getElementById("globalVerifiedStat");
      if (topEl) topEl.textContent = `${gs.verified} / ${gs.total}`;
      const aV = document.getElementById("atlasVerifiedNum");
      const aH = document.getElementById("atlasHd2kNum");
      const aC = document.getElementById("atlasCollageNum");
      if (aV) aV.textContent = gs.verified;
      if (aH) aH.textContent = gs.hd2k;
      if (aC) aC.textContent = gs.collage;
    }

    function renderCityTabs() {
      const cnBtn = document.getElementById("regionCnBtn");
      const intlBtn = document.getElementById("regionIntlBtn");
      if (cnBtn && intlBtn) {
        cnBtn.className = state.region === "cn" ? "px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#161B1D] text-white transition" : "px-2.5 py-1.5 rounded-lg text-xs font-bold text-[#5A6568] hover:text-[#161B1D] transition";
        intlBtn.className = state.region === "intl" ? "px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#161B1D] text-white transition" : "px-2.5 py-1.5 rounded-lg text-xs font-bold text-[#5A6568] hover:text-[#161B1D] transition";
      }
      const container = document.getElementById("cityTabsContainer");
      const visibleCities = CITIES.filter(c => (c.region || "cn") === state.region);
      container.innerHTML = visibleCities.map(c => {
        const active = c.id === state.cityId;
        const st = getCityVerifiedStats(c);
        return `
          <button data-city="${c.id}" class="city-pill shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 border ${
            active
              ? "bg-[#161B1D] text-white border-[#161B1D] shadow-sm"
              : "bg-[#F6F4EF] text-[#161B1D] border-transparent hover:border-[#161B1D]/20"
          }">
            <span>${c.name}</span>
            <span class="text-[10px] font-mono-num px-1.5 py-0.5 rounded ${
              active
                ? "bg-white/15 text-[#A8D5CE]"
                : (st.verified > 0 ? "bg-[#2A7F62]/12 text-[#2A7F62]" : "bg-[#161B1D]/6 text-[#5A6568]")
            }">${st.verified}/${st.total}</span>
          </button>
        `;
      }).join("");
      container.querySelectorAll(".city-pill").forEach(btn => {
        btn.addEventListener("click", () => {
          state.cityId = btn.dataset.city;
          const newCity = getCity();
          const firstVerified = newCity.landmarks.find(l => getVerifiedPoster(l.id));
          state.landmarkId = (firstVerified || newCity.landmarks[0]).id;
          state.searchQuery = "";
          const searchEl = document.getElementById("landmarkSearch");
          if (searchEl) searchEl.value = "";
          renderStudio();
          if (map) {
            const lm = getLandmark();
            map.flyTo([lm.lat, lm.lng], 16, { duration: 0.7 });
          }
        });
      });
    }

    function renderLandmarkList() {
      const city = getCity();
      const stats = getCityVerifiedStats(city);
      document.getElementById("leftCityTitle").textContent = `${city.name} · ${stats.total} 处地标`;
      document.getElementById("leftCitySubtitle").textContent = city.subtitle;
      const progBadge = document.getElementById("leftCityProgressBadge");
      if (progBadge) progBadge.textContent = `${stats.verified} / ${stats.total}`;

      document.querySelectorAll(".lm-filter-btn").forEach(btn => {
        const active = btn.dataset.lmFilter === state.landmarkFilter;
        btn.className = active
          ? "lm-filter-btn py-1.5 rounded-lg text-xs font-bold transition bg-white text-[#161B1D] shadow-xs"
          : "lm-filter-btn py-1.5 rounded-lg text-xs font-semibold transition text-[#5A6568] hover:text-[#161B1D]";
      });

      const q = state.searchQuery.trim().toLowerCase();
      const filtered = city.landmarks.filter(l => {
        const isVer = Boolean(getVerifiedPoster(l.id));
        if (state.landmarkFilter === "verified" && !isVer) return false;
        if (state.landmarkFilter === "pending" && isVer) return false;
        return !q || l.name.toLowerCase().includes(q) || l.cat.toLowerCase().includes(q) || l.anchor.toLowerCase().includes(q);
      });

      const listEl = document.getElementById("landmarkList");
      if (!filtered.length) {
        listEl.innerHTML = `<div class="p-8 text-center text-xs text-[#5A6568]">当前筛选条件下暂无地标</div>`;
        return;
      }

      listEl.innerHTML = filtered.map(lm => {
        const origIdx = city.landmarks.findIndex(x => x.id === lm.id) + 1;
        const active = lm.id === state.landmarkId;
        return `
          <button data-lm="${lm.id}" class="lm-item w-full text-left p-3.5 transition-colors flex items-start gap-2.5 ${
            active ? "bg-[#C93B2B]/8 border-l-[3px] border-[#C93B2B]" : "hover:bg-[#F6F4EF]/70 border-l-[3px] border-transparent"
          }">
            <span class="w-5 h-5 rounded-full shrink-0 mt-0.5 flex items-center justify-center text-[10px] font-mono-num font-bold ${
              active ? "bg-[#C93B2B] text-white" : "bg-[#161B1D]/8 text-[#161B1D]"
            }">${origIdx}</span>
            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-1.5">
                <span class="font-semibold text-xs text-[#161B1D] truncate">${lm.name}</span>
                ${renderStatusBadgeHtml(lm.id)}
              </div>
              <div class="text-[10.5px] font-mono-num text-[#2A7F62] mt-0.5">${lm.lat.toFixed(5)}°N, ${lm.lng.toFixed(5)}°E</div>
              <p class="text-[11px] text-[#5A6568] line-clamp-1 mt-0.5">${lm.anchor}</p>
            </div>
          </button>
        `;
      }).join("");

      listEl.querySelectorAll(".lm-item").forEach(btn => {
        btn.addEventListener("click", () => {
          state.landmarkId = btn.dataset.lm;
          renderStudio();
          if (map) {
            const lm = getLandmark();
            map.flyTo([lm.lat, lm.lng], 16, { duration: 0.65 });
          }
        });
      });
    }

    function renderQaChecklist() {
      const box = document.getElementById("qaChecklistBox");
      if (!box) return;
      box.innerHTML = QA_SIX_GATES.map((label, idx) => {
        const checked = state.qaChecked.has(idx);
        return `
          <label class="flex items-start gap-2 p-2 rounded-lg bg-[#FAF9F6] border border-[#161B1D]/8 cursor-pointer select-none">
            <input type="checkbox" data-qa-idx="${idx}" ${checked ? "checked" : ""} class="mt-0.5 accent-[#2A7F62]" />
            <span class="${checked ? "text-[#161B1D] font-medium" : "text-[#5A6568]"}">${label}</span>
          </label>
        `;
      }).join("");
      const scoreEl = document.getElementById("qaScoreBadge");
      if (scoreEl) scoreEl.textContent = `${state.qaChecked.size} / 6`;
      box.querySelectorAll("input[data-qa-idx]").forEach(inp => {
        inp.addEventListener("change", () => {
          const i = Number(inp.dataset.qaIdx);
          if (inp.checked) state.qaChecked.add(i); else state.qaChecked.delete(i);
          renderQaChecklist();
        });
      });
    }

    function renderStageAndPrompt() {
      const city = getCity();
      const lm = getLandmark();
      const verified = getVerifiedPoster(lm.id);
      const status = getLandmarkStatus(lm.id);

      document.getElementById("hudCityBadge").textContent = city.code;
      document.getElementById("hudLandmarkName").textContent = lm.name;
      document.getElementById("hudLandmarkTag").textContent = lm.cat;
      document.getElementById("hudCoords").textContent = `${lm.lat.toFixed(5)}°N, ${lm.lng.toFixed(5)}°E`;
      document.getElementById("spatialAnchorNote").textContent = lm.anchor;

      const stageBadge = document.getElementById("stageStatusBadge");
      if (stageBadge) {
        if (status === "hd-2k") {
          stageBadge.className = "px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#2A7F62] text-white shrink-0";
          stageBadge.textContent = "★ 2K 新标已验收";
        } else if (verified) {
          stageBadge.className = "px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#2A7F62]/15 text-[#2A7F62] shrink-0";
          stageBadge.textContent = status === "dedicated" ? "✓ 独立单地标真图" : "✓ 存量单点图";
        } else if (status === "collage") {
          stageBadge.className = "px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#D9942A]/18 text-[#9A6314] shrink-0";
          stageBadge.textContent = "已清理拼贴 · 待重绘";
        } else {
          stageBadge.className = "px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#161B1D]/8 text-[#5A6568] shrink-0";
          stageBadge.textContent = "待生成独立真图";
        }
      }

      const imgEl = document.getElementById("posterImg");
      const hoverBar = document.getElementById("posterHoverBar");
      const qaPanel = document.getElementById("qaBlockedPanel");
      const lbBtn = document.getElementById("openStudioLightboxBtn");
      const dlBtn = document.getElementById("downloadStudioPosterBtn");
      const collectBtn = document.getElementById("collectStudioPosterBtn");
      const specMeta = document.getElementById("posterSpecMeta");

      if (verified && verified.src) {
        imgEl.classList.remove("hidden");
        if (hoverBar) hoverBar.classList.remove("hidden");
        qaPanel.classList.add("hidden");
        if (imgEl.getAttribute("src") !== verified.src) imgEl.setAttribute("src", verified.src);
        imgEl.alt = `${city.name} · ${lm.name}`;
        if (lbBtn) lbBtn.classList.remove("hidden");
        if (dlBtn) {
          dlBtn.classList.remove("hidden");
          dlBtn.href = verified.src;
          dlBtn.download = verified.file;
        }
        if (collectBtn) collectBtn.classList.remove("hidden");
        const hoverSpec = document.getElementById("posterHoverSpec");
        if (hoverSpec) hoverSpec.textContent = `${verified.spec || "独立真图"} · 原始无滤镜`;
        if (specMeta) specMeta.textContent = `${verified.spec || "独立真图"} · ${verified.file}`;
      } else {
        imgEl.classList.add("hidden");
        if (hoverBar) hoverBar.classList.add("hidden");
        qaPanel.classList.remove("hidden");
        if (lbBtn) lbBtn.classList.add("hidden");
        if (dlBtn) dlBtn.classList.add("hidden");
        if (collectBtn) collectBtn.classList.add("hidden");
        document.getElementById("qaKicker").textContent = status === "collage" ? "已剔除共享拼贴伪验收 · 待补真图" : "待双底图核验与生图";
        document.getElementById("qaTitle").textContent = `${city.name} · ${lm.name}`;
        document.getElementById("qaCat").textContent = `${lm.cat} · ID: ${lm.id}`;
        document.getElementById("qaAnchor").textContent = lm.anchor;
        document.getElementById("qaCoords").textContent = `${lm.lat.toFixed(5)}°N, ${lm.lng.toFixed(5)}°E`;
        if (specMeta) specMeta.textContent = "遵循 38° 长焦 · 0% 天空 · 单地标零拼贴标准";
      }

      // Dual basemap external verification links
      const arcLink = document.getElementById("arcgisVerifyLink");
      if (arcLink) arcLink.href = `https://www.arcgis.com/apps/mapviewer/index.html?center=${lm.lng.toFixed(6)},${lm.lat.toFixed(6)}&level=17`;
      const osmLink = document.getElementById("osmVerifyLink");
      if (osmLink) osmLink.href = `https://www.openstreetmap.org/?mlat=${lm.lat.toFixed(6)}&mlon=${lm.lng.toFixed(6)}#map=17/${lm.lat.toFixed(6)}/${lm.lng.toFixed(6)}`;
      const studioVerify = document.getElementById("studioVerifyMapLink");
      if (studioVerify) {
        studioVerify.href = getVerifyMapUrl(city, lm);
        studioVerify.textContent = city.region === "cn" ? "腾讯实景 ↗" : "Google ↗";
      }

      // New-Spec Prompt & Zero-Token PowerShell Command
      document.getElementById("compiledPromptBox").textContent = buildGeoSpecPrompt(city, lm);
      const psEl = document.getElementById("psCmdBox");
      if (psEl) psEl.textContent = buildPowerShellCommand(city, lm);

      renderQaChecklist();
    }

    function renderStudio() {
      renderGlobalStats();
      renderCityTabs();
      renderLandmarkList();
      renderStageAndPrompt();
      renderMapMarkers();
    }

    // ==================== RENDER 23-CITY PROGRESS & ATLAS VIEW ====================
    function renderAtlasView() {
      renderGlobalStats();
      const grid = document.getElementById("atlasProgressGrid");
      if (grid) {
        grid.innerHTML = CITIES.map(c => {
          const st = getCityVerifiedStats(c);
          const pct = st.total ? Math.round((st.verified / st.total) * 100) : 0;
          return `
            <button data-jump-city="${c.id}" class="atlas-city-card text-left bg-white rounded-xl border border-[#161B1D]/10 hover:border-[#C93B2B] p-3 space-y-2 transition">
              <div class="flex items-center justify-between gap-1">
                <span class="font-bold text-xs text-[#161B1D] truncate">${c.name} <span class="font-mono-num text-[10px] text-[#5A6568]">${c.code}</span></span>
                <span class="font-mono-num text-[11px] font-bold ${st.verified > 0 ? 'text-[#2A7F62]' : 'text-[#5A6568]'}">${st.verified}/${st.total}</span>
              </div>
              <div class="w-full h-1.5 rounded-full bg-[#F6F4EF] overflow-hidden">
                <div class="h-full ${st.hd2k > 0 ? 'bg-[#C93B2B]' : 'bg-[#2A7F62]'}" style="width:${pct}%"></div>
              </div>
            </button>
          `;
        }).join("");
        grid.querySelectorAll(".atlas-city-card").forEach(btn => {
          btn.addEventListener("click", () => {
            const c = CITIES.find(x => x.id === btn.dataset.jumpCity);
            if (!c) return;
            state.region = c.region || "cn";
            state.cityId = c.id;
            const firstVer = c.landmarks.find(l => getVerifiedPoster(l.id));
            state.landmarkId = (firstVer || c.landmarks[0]).id;
            switchTab("studio");
            renderStudio();
            setTimeout(() => {
              if (map) {
                map.invalidateSize();
                const lm = getLandmark();
                map.flyTo([lm.lat, lm.lng], 16, { duration: 0.65 });
              }
            }, 100);
          });
        });
      }

      const sel = document.getElementById("atlasCityFilter");
      if (sel && sel.options.length === 1) {
        CITIES.forEach(c => {
          const st = getCityVerifiedStats(c);
          const opt = document.createElement("option");
          opt.value = c.id;
          opt.textContent = `${c.name} (${st.verified}/${st.total})`;
          sel.appendChild(opt);
        });
      }
      updateAtlasTable();
    }

    function updateAtlasTable() {
      const filterCity = document.getElementById("atlasCityFilter").value;
      const filterStatus = document.getElementById("atlasStatusFilter") ? document.getElementById("atlasStatusFilter").value : "all";
      const q = document.getElementById("atlasSearchInput").value.trim().toLowerCase();
      const rows = [];
      CITIES.forEach(c => {
        if (filterCity !== "all" && c.id !== filterCity) return;
        c.landmarks.forEach(lm => {
          const st = getLandmarkStatus(lm.id);
          const isVer = Boolean(getVerifiedPoster(lm.id));
          if (filterStatus === "verified" && !isVer) return;
          if (filterStatus === "hd-2k" && st !== "hd-2k") return;
          if (filterStatus === "collage" && st !== "collage") return;
          if (filterStatus === "pending" && st !== "pending") return;
          if (q && !(lm.name.toLowerCase().includes(q) || c.name.includes(q) || lm.cat.includes(q) || lm.anchor.includes(q))) return;
          rows.push(`
            <tr class="hover:bg-[#FAF9F6] transition">
              <td class="py-3 px-4 font-bold text-[#161B1D] whitespace-nowrap">${c.name}</td>
              <td class="py-3 px-4 font-semibold text-[#161B1D] whitespace-nowrap">${lm.name} <span class="text-[10px] font-normal text-[#5A6568]">· ${lm.cat}</span></td>
              <td class="py-3 px-4 whitespace-nowrap">${renderStatusBadgeHtml(lm.id)}</td>
              <td class="py-3 px-4 font-mono-num text-[#2A7F62] whitespace-nowrap">${lm.lat.toFixed(5)}°N, ${lm.lng.toFixed(5)}°E</td>
              <td class="py-3 px-4 text-[#5A6568] max-w-xs truncate">${lm.anchor}</td>
              <td class="py-3 px-4 text-right whitespace-nowrap">
                <button data-cid="${c.id}" data-lid="${lm.id}" class="atlas-open-btn px-2.5 py-1 rounded-lg bg-[#161B1D] hover:bg-[#C93B2B] text-white text-[11px] font-medium transition">在画廊打开</button>
              </td>
            </tr>
          `);
        });
      });

      const tbody = document.getElementById("atlasTableBody");
      tbody.innerHTML = rows.length ? rows.join("") : `<tr><td colspan="6" class="py-8 text-center text-[#5A6568]">无匹配地标记录</td></tr>`;
      tbody.querySelectorAll(".atlas-open-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          const targetCity = CITIES.find(x => x.id === btn.dataset.cid);
          if (targetCity) state.region = targetCity.region || "cn";
          state.cityId = btn.dataset.cid;
          state.landmarkId = btn.dataset.lid;
          switchTab("studio");
          renderStudio();
          setTimeout(() => {
            if (map) {
              map.invalidateSize();
              const lm = getLandmark();
              map.flyTo([lm.lat, lm.lng], 16, { duration: 0.65 });
            }
          }, 120);
        });
      });
    }

    function renderCollectionModal() {
      const grid = document.getElementById("collectionGrid");
      if (!state.collection.length) {
        grid.innerHTML = `<div class="col-span-full py-12 text-center text-xs text-[#5A6568]">暂无收藏记录，可在画廊工作台或四季 Citywalk 中点击「加入作品集」</div>`;
        return;
      }
      grid.innerHTML = state.collection.map(item => `
        <div class="rounded-xl border border-[#161B1D]/10 overflow-hidden bg-[#FAF9F6] flex gap-3 p-2.5 hover:border-[#C93B2B]/40 transition">
          <button data-lb-id="${item.id}" class="coll-preview-btn w-20 aspect-[3/4] rounded-lg overflow-hidden shrink-0 bg-[#161B1D] cursor-pointer">
            <img src="${item.img}" class="w-full h-full object-cover ${item.styleCss || ''}" alt="${item.landmark}" />
          </button>
          <div class="min-w-0 flex-1 flex flex-col justify-between py-0.5">
            <div>
              <div class="text-xs font-bold text-[#161B1D] truncate">${item.city} · ${item.landmark}</div>
              <div class="text-[10px] font-mono-num text-[#2A7F62] mt-0.5">${item.coords}</div>
              <div class="flex flex-wrap gap-1 mt-1.5">
                ${item.perspective ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-[#161B1D]/8 text-[#161B1D]">${item.perspective}</span>` : ""}
                ${item.style ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-[#C93B2B]/10 text-[#C93B2B]">${item.style}</span>` : ""}
              </div>
            </div>
            <div class="flex items-center justify-between pt-1">
              <button data-lb-id="${item.id}" class="coll-preview-btn text-[10px] font-semibold text-[#2A4B8D] hover:underline">1:1 审图 / 下载</button>
              <button data-del-id="${item.id}" class="coll-del-btn text-[10px] text-[#5A6568] hover:text-[#C93B2B]">移除</button>
            </div>
          </div>
        </div>
      `).join("");

      grid.querySelectorAll(".coll-preview-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          const it = state.collection.find(x => String(x.id) === btn.dataset.lbId);
          if (it) openLightbox(it);
        });
      });
      grid.querySelectorAll(".coll-del-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          state.collection = state.collection.filter(x => String(x.id) !== btn.dataset.delId);
          document.getElementById("collectionCount").textContent = state.collection.length;
          renderCollectionModal();
        });
      });
    }

    // ==================== TAB ROUTING & EVENTS ====================
    function switchTab(tabId) {
      state.activeTab = tabId;
      ["studio", "citywalk", "atlas", "spec"].forEach(id => {
        const el = document.getElementById(`view-${id}`);
        if (el) el.classList.toggle("hidden", id !== tabId);
      });
      document.querySelectorAll(".tab-btn").forEach(btn => {
        const active = btn.dataset.tab === tabId;
        btn.classList.toggle("active", active);
        if (!active) btn.classList.add("text-[#5A6568]");
        else btn.classList.remove("text-[#5A6568]");
      });
      if (tabId === "studio" && map) {
        setTimeout(() => map.invalidateSize(), 100);
      }
      if (tabId === "atlas") {
        renderAtlasView();
      }
      if (tabId === "citywalk") {
        setTimeout(() => {
          initCwMap();
          if (cwMap) cwMap.invalidateSize();
          renderCitywalkView();
        }, 80);
      }
    }

    window.addEventListener("DOMContentLoaded", async () => {
      await bootstrapChengyuData();
      lucide.createIcons();

      // Nav tabs
      document.querySelectorAll(".tab-btn").forEach(btn => {
        btn.addEventListener("click", () => switchTab(btn.dataset.tab));
      });

      // Studio Region Switcher (国内11城 / 国际12城)
      const studioCnBtn = document.getElementById("regionCnBtn");
      const studioIntlBtn = document.getElementById("regionIntlBtn");
      if (studioCnBtn) studioCnBtn.addEventListener("click", () => {
        state.region = "cn";
        const first = CITIES.find(c => (c.region || "cn") === "cn");
        if (first) {
          state.cityId = first.id;
          const v = first.landmarks.find(l => getVerifiedPoster(l.id));
          state.landmarkId = (v || first.landmarks[0]).id;
          renderStudio();
          if (map) { const lm = getLandmark(); map.flyTo([lm.lat, lm.lng], 16, { duration: 0.65 }); }
        }
      });
      if (studioIntlBtn) studioIntlBtn.addEventListener("click", () => {
        state.region = "intl";
        const first = CITIES.find(c => c.region === "intl");
        if (first) {
          state.cityId = first.id;
          const v = first.landmarks.find(l => getVerifiedPoster(l.id));
          state.landmarkId = (v || first.landmarks[0]).id;
          renderStudio();
          if (map) { const lm = getLandmark(); map.flyTo([lm.lat, lm.lng], 16, { duration: 0.65 }); }
        }
      });

      // Landmark filter pills
      document.querySelectorAll(".lm-filter-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          state.landmarkFilter = btn.dataset.lmFilter;
          renderLandmarkList();
        });
      });

      // Search landmark in Studio
      document.getElementById("landmarkSearch").addEventListener("input", e => {
        state.searchQuery = e.target.value;
        renderLandmarkList();
      });

      // Dual Basemap switcher (ArcGIS Satellite vs OSM Labeled)
      document.getElementById("basemapSatBtn").addEventListener("click", () => setStudioBasemap("satellite"));
      document.getElementById("basemapOsmBtn").addEventListener("click", () => setStudioBasemap("osm"));

      // Collapsible QA / Prompt / PS Drawer
      document.getElementById("toggleQaDrawerBtn").addEventListener("click", () => {
        state.qaDrawerOpen = !state.qaDrawerOpen;
        document.getElementById("qaDrawerBody").classList.toggle("hidden", !state.qaDrawerOpen);
        document.getElementById("qaDrawerArrow").textContent = state.qaDrawerOpen ? "收起 ▴" : "展开 ▾";
      });

      // Copy helpers
      document.getElementById("copyCoordBtn").addEventListener("click", () => {
        const lm = getLandmark();
        copyText(`${lm.lat.toFixed(5)}, ${lm.lng.toFixed(5)}`, "已复制 WGS-84 精确坐标");
      });
      document.getElementById("copyPromptBtn").addEventListener("click", () => {
        copyText(document.getElementById("compiledPromptBox").textContent, "已复制 geo-landmark-maquette 新标准 Prompt");
      });
      document.getElementById("copyPsCmdBtn").addEventListener("click", () => {
        copyText(document.getElementById("psCmdBox").textContent, "已复制 PowerShell 零 Token 入库命令");
      });
      document.getElementById("pendingCopyPromptBtn").addEventListener("click", () => {
        copyText(document.getElementById("compiledPromptBox").textContent, "已复制新标准生图 Prompt");
      });
      document.getElementById("pendingCopyPsBtn").addEventListener("click", () => {
        copyText(document.getElementById("psCmdBox").textContent, "已复制 PowerShell 零 Token 入库命令");
      });

      // Studio Poster Lightbox & Collection
      const openCurrentStudioLightbox = () => {
        const city = getCity(), lm = getLandmark(), v = getVerifiedPoster(lm.id);
        if (!v) return;
        openLightbox({
          city: city.name,
          landmark: lm.name,
          coords: `${lm.lat.toFixed(5)}°N, ${lm.lng.toFixed(5)}°E`,
          spec: v.spec,
          file: v.file,
          img: v.src
        });
      };
      document.getElementById("posterImg").addEventListener("click", openCurrentStudioLightbox);
      document.getElementById("openStudioLightboxBtn").addEventListener("click", openCurrentStudioLightbox);

      document.getElementById("collectStudioPosterBtn").addEventListener("click", () => {
        const city = getCity(), lm = getLandmark(), v = getVerifiedPoster(lm.id);
        if (!v) { showToast("该地标尚未入库真图"); return; }
        state.collection.unshift({
          id: Date.now(),
          city: city.name,
          landmark: lm.name,
          coords: `${lm.lat.toFixed(5)}°N, ${lm.lng.toFixed(5)}°E`,
          spec: v.spec,
          style: "原始高清真图",
          file: v.file,
          img: v.src
        });
        document.getElementById("collectionCount").textContent = state.collection.length;
        showToast(`已收藏「${city.name}·${lm.name}」至作品集`);
      });

      // Lightbox controls
      document.getElementById("closeLightboxBtn").addEventListener("click", () => {
        document.getElementById("lightboxModal").classList.add("hidden");
      });
      document.getElementById("lbZoomToggleBtn").addEventListener("click", toggleLightboxZoom);
      document.getElementById("lbImg").addEventListener("click", toggleLightboxZoom);
      document.getElementById("lightboxModal").addEventListener("click", e => {
        if (e.target.id === "lightboxModal") document.getElementById("lightboxModal").classList.add("hidden");
      });
      document.addEventListener("keydown", e => {
        if (e.key === "Escape") {
          document.getElementById("lightboxModal").classList.add("hidden");
          document.getElementById("collectionModal").classList.add("hidden");
          document.getElementById("tencentModal").classList.add("hidden");
        }
      });

      // Atlas filters
      document.getElementById("atlasCityFilter").addEventListener("change", updateAtlasTable);
      const stFilter = document.getElementById("atlasStatusFilter");
      if (stFilter) stFilter.addEventListener("change", updateAtlasTable);
      document.getElementById("atlasSearchInput").addEventListener("input", updateAtlasTable);

      // Collection Modal
      document.getElementById("openCollectionBtn").addEventListener("click", () => {
        renderCollectionModal();
        document.getElementById("collectionModal").classList.remove("hidden");
      });
      document.getElementById("closeCollectionBtn").addEventListener("click", () => {
        document.getElementById("collectionModal").classList.add("hidden");
      });
      document.getElementById("collectionModal").addEventListener("click", e => {
        if (e.target.id === "collectionModal") document.getElementById("collectionModal").classList.add("hidden");
      });

      // Initial render (default to Studio Gallery)
      renderStudio();
      renderAtlasView();
      initMap();
      bindPaperCutInteractions();
      switchTab("studio");
    });

    // ==================== 11 CITIES × 4 SEASONS × 3 CITYWALK ROUTES (132 ROUTES) ====================

    // City-specific seasonal routes blueprint (each route references real landmark indices 0..9 in CITIES)

    // ==================== WGS-84 -> GCJ-02 (TENCENT MAP) EXACT CONVERTER ====================
    let coordSystem = "GCJ-02"; // default to Tencent GCJ-02!
    let tencentMapKey = "";
    try { tencentMapKey = localStorage.getItem("chengyu_tencent_key") || ""; } catch (e) {}

    function wgs84ToGcj02(lat, lng) {
      const a = 6378245.0, ee = 0.00669342162296594323;
      const radLat = (lat / 180.0) * Math.PI;
      let magic = Math.sin(radLat);
      magic = 1 - ee * magic * magic;
      const sqrtMagic = Math.sqrt(magic);
      const transformLat = (x, y) => -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x))
        + (20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0 / 3.0
        + (20.0 * Math.sin(y * Math.PI) + 40.0 * Math.sin(y / 3.0 * Math.PI)) * 2.0 / 3.0
        + (160.0 * Math.sin(y / 12.0 * Math.PI) + 320 * Math.sin(y * Math.PI / 30.0)) * 2.0 / 3.0;
      const transformLng = (x, y) => 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x))
        + (20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0 / 3.0
        + (20.0 * Math.sin(x * Math.PI) + 40.0 * Math.sin(x / 3.0 * Math.PI)) * 2.0 / 3.0
        + (150.0 * Math.sin(x / 12.0 * Math.PI) + 300.0 * Math.sin(x / 30.0 * Math.PI)) * 2.0 / 3.0;
      let dLat = transformLat(lng - 105.0, lat - 35.0);
      let dLng = transformLng(lng - 105.0, lat - 35.0);
      dLat = (dLat * 180.0) / ((a * (1 - ee)) / (magic * sqrtMagic) * Math.PI);
      dLng = (dLng * 180.0) / (a / sqrtMagic * Math.cos(radLat) * Math.PI);
      return { lat: lat + dLat, lng: lng + dLng };
    }

    function fmtCoord(lat, lng, digits = 4, region = null) {
      const isCn = region ? (region === "cn") : (lat > 17 && lat < 54 && lng > 73 && lng < 136);
      const useGcj = isCn && coordSystem === "GCJ-02";
      const pt = useGcj ? wgs84ToGcj02(lat, lng) : { lat, lng };
      const ns = pt.lat >= 0 ? "°N" : "°S";
      const ew = pt.lng >= 0 ? "°E" : "°W";
      const sysLabel = useGcj ? "GCJ-02" : "WGS-84";
      return `${Math.abs(pt.lat).toFixed(digits)}${ns}, ${Math.abs(pt.lng).toFixed(digits)}${ew} (${sysLabel})`;
    }

    function getVerifyMapUrl(city, lm) {
      if (city.region === "cn") {
        const g = wgs84ToGcj02(lm.lat, lm.lng);
        return `https://apis.map.qq.com/uri/v1/marker?marker=coord:${g.lat.toFixed(6)},${g.lng.toFixed(6)};title:${encodeURIComponent(city.name + '·' + lm.name)}&referer=chengyu_atlas`;
      }
      return `https://www.google.com/maps/search/?api=1&query=${lm.lat.toFixed(6)},${lm.lng.toFixed(6)}`;
    }

    // ==================== V6: STRICT CITY-LOCKED 6-STYLE CITYWALK POSTER ENGINE (ZERO CROSS-CITY MISMATCH) ====================

    let cwState = {
      region: "cn",
      cityId: "qingdao",
      seasonId: "spring",
      routeIdx: 0,
      styleId: "eurocomic",
      motionMode: "dynamic"
    };
    let cwMap = null;
    let cwRouteLayer = null;
    // Basemap candidates: primary uses the reachable ArcGIS "server" host (WGS-84,
    // same light-gray canvas); OSM is a WGS-84 fallback. Both keep the WGS-84 pins aligned.
    const CW_BASEMAPS = [
      { id: "esri-light", url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", opts: { maxZoom: 18, maxNativeZoom: 18, crossOrigin: true }, label: "浅灰底图" },
      { id: "osm", url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", opts: { maxZoom: 19, maxNativeZoom: 19, crossOrigin: true }, label: "OSM 底图" }
    ];
    let cwBaseIdx = 0;
    let cwTileLayer = null;
    let cwTileStat = { loaded: 0, errors: 0 };

    function getCwCity() { return CITIES.find(c => c.id === cwState.cityId) || CITIES[0]; }
    function getCwSeason() { return SEASONS.find(s => s.id === cwState.seasonId) || SEASONS[0]; }
    function getCwRoutes() { return (CITYWALK_BANK[cwState.cityId] || CITYWALK_BANK.beijing)[cwState.seasonId] || []; }
    function getCwRoute() { return getCwRoutes()[cwState.routeIdx] || getCwRoutes()[0]; }
    function getCwStyle() { return CW_STYLES.find(s => s.id === cwState.styleId) || CW_STYLES[0]; }

    // 7th style: real-scene triptych assembled from VERIFIED_POSTERS (no data file change)
    const CW_REAL_TRIPTYCH_STYLE = {
      id: "realty-triptych",
      name: "实景三联卡",
      en: "REAL-SCENE TRIPTYCH",
      dot: "#2A7F62",
      desc: "当前路线 3 个打卡点的已验收高清真图三联明信片；尚无真图的站点显示 WGS-84 坐标占位卡，点击真图可进灯箱 1:1 审图。",
      motionDesc: "三卡依次浮现 + 明信片落印",
      gradeCss: ""
    };
    function ensureCitywalkStyles() {
      if (!CW_STYLES.some(s => s.id === CW_REAL_TRIPTYCH_STYLE.id)) CW_STYLES.push(CW_REAL_TRIPTYCH_STYLE);
    }

    // STRICT CITY-LOCKED ARTWORK RESOLVER: NEVER shows another city's image!
    function resolveCitywalkArtwork(city, style) {
      if (style.exactCityId === city.id && style.exactArt) {
        return { src: window.resolveAsset(style.exactArt), css: "", isExactRef: true };
      }
      if (city.poster || city.closeup) {
        return { src: city.poster || city.closeup, css: style.gradeCss, isExactRef: false };
      }
      // For international cities without a pre-rendered bitmap, return null -> render real-coordinate SVG route map!
      return { src: null, css: "", isExactRef: false };
    }

    function buildGeoSvgFallback(city, stops, style, season) {
      // Project the 3 real WGS-84 stops onto a clean 300x260 illustrated vector canvas
      const lats = stops.map(s => s.lat), lngs = stops.map(s => s.lng);
      const minLat = Math.min(...lats), maxLat = Math.max(...lats);
      const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
      const dLat = Math.max(maxLat - minLat, 0.015);
      const dLng = Math.max(maxLng - minLng, 0.015);
      const pts = stops.map(s => ({
        x: 56 + ((s.lng - minLng) / dLng) * 188,
        y: 205 - ((s.lat - minLat) / dLat) * 140,
        name: s.name
      }));
      const bg = style.id === "anime" ? "#1E1B4B" : (style.id === "dunhuang" ? "#1F3A52" : (style.id === "swiss" ? "#F4F6F9" : "#F6F2E7"));
      const fg = (style.id === "anime" || style.id === "dunhuang") ? "#F8FAFC" : "#161B1D";
      const pathD = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} Q ${((pts[0].x+pts[1].x)/2+18).toFixed(1)} ${((pts[0].y+pts[1].y)/2-14).toFixed(1)} ${pts[1].x.toFixed(1)} ${pts[1].y.toFixed(1)} T ${pts[2].x.toFixed(1)} ${pts[2].y.toFixed(1)}`;
      return `
        <div class="w-full h-full relative flex items-center justify-center" style="background:${bg}">
          <svg viewBox="0 0 300 260" class="w-full h-full">
            <defs>
              <pattern id="geoGrid_${city.id}" width="24" height="24" patternUnits="userSpaceOnUse">
                <path d="M 24 0 L 0 0 0 24" fill="none" stroke="${fg}" stroke-opacity="0.08" stroke-width="1"/>
              </pattern>
            </defs>
            <rect width="300" height="260" fill="url(#geoGrid_${city.id})" />
            <text x="150" y="34" text-anchor="middle" fill="${fg}" fill-opacity="0.22" font-size="11" font-family="monospace" font-weight="bold">${city.en} · REAL WGS-84 ROUTE TOPOLOGY</text>
            <path d="${pathD}" fill="none" stroke="${style.dot}" stroke-width="3.5" stroke-dasharray="6 5" stroke-linecap="round"/>
            ${pts.map((p, i) => `
              <g transform="translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)})">
                <circle r="12" fill="${i===0?'#C93B2B':(i===1?'#D9942A':'#2A7F62')}" stroke="#FFFFFF" stroke-width="2.5"/>
                <text y="4" text-anchor="middle" fill="#FFFFFF" font-size="10" font-weight="bold">${i+1}</text>
                <text y="24" text-anchor="middle" fill="${fg}" font-size="9.5" font-weight="bold">${p.name.slice(0, 10)}</text>
              </g>
            `).join("")}
          </svg>
        </div>`;
    }

    function cwMapStatus(text, kind) {
      const el = document.getElementById("cwMapStatus");
      if (!el) return;
      if (!text) { el.classList.add("hidden"); return; }
      el.textContent = text;
      el.classList.toggle("is-warn", kind === "warn");
      el.classList.toggle("is-ok", kind === "ok");
      el.classList.remove("hidden");
    }

    function cwAttachBasemap() {
      if (cwTileLayer && cwMap.hasLayer(cwTileLayer)) cwMap.removeLayer(cwTileLayer);
      const def = CW_BASEMAPS[cwBaseIdx];
      cwTileStat = { loaded: 0, errors: 0 };
      cwMapStatus(`底图加载中 · ${def.label}`, "warn");
      cwTileLayer = L.tileLayer(def.url, def.opts).addTo(cwMap);
      cwTileLayer.on("tileload", () => {
        cwTileStat.loaded++;
        if (cwTileStat.loaded >= 2) cwMapStatus(`底图已加载 · ${def.label} · WGS-84`, "ok");
      });
      cwTileLayer.on("tileerror", () => {
        cwTileStat.errors++;
        // Only fall back when nothing has rendered yet (avoid flipping on a single stale tile).
        if (cwTileStat.loaded === 0 && cwTileStat.errors >= 4) {
          if (cwBaseIdx < CW_BASEMAPS.length - 1) {
            cwBaseIdx++;
            cwAttachBasemap();
          } else {
            cwMapStatus("底图瓦片不可达 · 已保留站点与路线，可点右上角查验坐标", "warn");
          }
        }
      });
      // Bring route overlays back above the freshly inserted tile pane.
      if (cwRouteLayer && !cwMap.hasLayer(cwRouteLayer)) cwRouteLayer.addTo(cwMap);
    }

    function initCwMap() {
      if (cwMap) return;
      const city = getCwCity();
      cwMap = L.map("cwRouteMap", { zoomControl: true, attributionControl: false }).setView(city.center, city.zoom);
      cwRouteLayer = L.layerGroup().addTo(cwMap);
      cwAttachBasemap();
    }

    function renderCwMapRoute() {
      if (!cwMap || !cwRouteLayer) return;
      cwRouteLayer.clearLayers();
      const city = getCwCity();
      const route = getCwRoute();
      const season = getCwSeason();
      const coords = [];

      route.stops.forEach((lmIdx, i) => {
        const lm = city.landmarks[lmIdx] || city.landmarks[0];
        coords.push([lm.lat, lm.lng]);
        const icon = L.divIcon({
          className: "",
          html: `<div class="custom-pin active" style="background:${i===0?'#C93B2B':(i===1?'#D9942A':'#2A7F62')};width:28px;height:28px;font-size:12px;">${i + 1}</div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14]
        });
        L.marker([lm.lat, lm.lng], { icon })
          .bindTooltip(`<strong>第${i+1}站 · ${lm.name}</strong><br><span style="font-family:monospace;font-size:10px">${fmtCoord(lm.lat, lm.lng, 4, city.region)}</span>`, { direction: "top", offset: [0, -10] })
          .addTo(cwRouteLayer);
      });

      if (coords.length >= 2) {
        L.polyline(coords, { color: "#FFFFFF", weight: 7, opacity: 0.9 }).addTo(cwRouteLayer);
        L.polyline(coords, { color: season.color, weight: 3.5, dashArray: "8 6" }).addTo(cwRouteLayer);
        cwMap.fitBounds(L.latLngBounds(coords).pad(0.28), { maxZoom: 14, animate: true });
      }
    }

    function buildRealTriptychPoster(city, season, route, stops, isDyn) {
      const cards = stops.map((lm, i) => {
        const verified = getVerifiedPoster(lm.id);
        const coord = fmtCoord(lm.lat, lm.lng, 4, city.region);
        if (verified && verified.src) {
          const tierLabel = verified.tier === "hd-2k" ? "HD-2K 新标真图"
            : (verified.tier === "legacy-unique" ? "旧版单点图" : "专属真图");
          return `
            <button type="button" class="cw-triptych-card" title="点击灯箱放大"
              data-cw-triptych-img="${verified.src}" data-cw-triptych-name="${lm.name}"
              data-cw-triptych-coord="${coord}" data-cw-triptych-file="${verified.file || ''}">
              <img src="${verified.src}" class="cw-triptych-photo" alt="${lm.name} · 已验收真图" />
              <span class="cw-triptych-caption"><b>0${i + 1}</b>${lm.name}<small>${tierLabel} · 点击放大</small></span>
            </button>`;
        }
        return `
          <div class="cw-triptych-card cw-triptych-placeholder">
            <div class="cw-triptych-stamp">待补图</div>
            <div class="cw-triptych-coord">${coord.replace(/, /g, "<br>")}</div>
            <span class="cw-triptych-caption"><b>0${i + 1}</b>${lm.name}<small>坐标占位卡 · 等待真图入库</small></span>
          </div>`;
      }).join("");
      const realCount = stops.filter(lm => Boolean(getVerifiedPoster(lm.id) && getVerifiedPoster(lm.id).src)).length;
      return `
        <div class="w-full h-full cw-triptych-shell flex flex-col relative overflow-hidden">
          <div class="px-3.5 py-2.5 border-b-2 border-[#161B1D] bg-[#FBF8F0] flex items-center justify-between gap-2 shrink-0">
            <div class="min-w-0">
              <div class="flex items-baseline gap-1.5">
                <span class="text-base font-black tracking-tight truncate">${city.name}</span>
                <span class="text-[9px] font-mono-num tracking-widest text-[#2A7F62] whitespace-nowrap">${city.en}</span>
              </div>
              <div class="text-[9.5px] font-bold text-[#5A6568] truncate">${route.title} · ${route.vibe}</div>
            </div>
            <span class="px-2 py-0.5 rounded-full border-2 border-[#161B1D] bg-[#F6D365] text-[9px] font-black whitespace-nowrap shrink-0">${season.short}三联</span>
          </div>
          <div class="flex-1 min-h-0 grid grid-cols-3 gap-1.5 p-2.5 ${isDyn ? 'cw-triptych-motion' : ''}">${cards}</div>
          <div class="px-3 py-2 border-t-2 border-[#161B1D] bg-[#FBF8F0] space-y-1 shrink-0">
            <div class="text-[9px] font-bold truncate">① ${stops[0].name} → ② ${stops[1].name} → ③ ${stops[2].name}</div>
            <div class="flex items-center justify-between gap-2 text-[8.5px] font-mono-num text-[#5A6568]">
              <span class="truncate">${route.dist} · ${route.dur} · 真图 ${realCount}/3</span>
              <span class="truncate">必吃：${route.foods.join(' / ')}</span>
            </div>
          </div>
        </div>`;
    }

    function bindTriptychLightbox() {
      document.querySelectorAll("[data-cw-triptych-img]").forEach(el => {
        el.addEventListener("click", () => {
          openLightbox({
            img: el.dataset.cwTriptychImg,
            city: getCwCity().name,
            landmark: el.dataset.cwTriptychName,
            coords: el.dataset.cwTriptychCoord,
            spec: "实景三联卡 · 已验收真图 1:1 审图",
            file: el.dataset.cwTriptychFile || ""
          });
        });
      });
    }

    function renderDistinctStylePoster() {
      const box = document.getElementById("cwDynamicPosterContainer");
      if (!box) return;
      const city = getCwCity();
      const season = getCwSeason();
      const route = getCwRoute();
      const style = getCwStyle();
      const isDyn = cwState.motionMode === "dynamic";
      const stops = route.stops.map(si => city.landmarks[si] || city.landmarks[0]);
      const coordStr = fmtCoord(stops[0].lat, stops[0].lng, 4, city.region);
      if (style.id === "realty-triptych") {
        box.innerHTML = buildRealTriptychPoster(city, season, route, stops, isDyn);
        bindTriptychLightbox();
        return;
      }
      const art = resolveCitywalkArtwork(city, style);
      const artMediaHtml = art.src
        ? `<img src="${art.src}" class="w-full h-full object-cover ${art.css}" alt="${city.name}·${style.name}海报" />`
        : buildGeoSvgFallback(city, stops, style, season);
      const sysTag = city.region === "cn" ? "腾讯地图·GCJ-02" : "国际地图·WGS-84";

      if (style.id === "eurocomic") {
        box.innerHTML = `
          <div class="w-full h-full bg-[#FBF6E9] border-[3px] border-[#1A1A1A] flex flex-col relative overflow-hidden">
            <div class="px-3.5 py-2.5 border-b-2 border-[#1A1A1A] bg-[#FFF8E7] flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="flex items-baseline gap-1.5">
                  <span class="text-lg font-black tracking-tight text-[#1A1A1A] whitespace-nowrap">${city.name}</span>
                  <span class="text-[11px] font-black tracking-widest text-[#C93B2B] truncate">${city.en}</span>
                </div>
                <div class="text-[10px] font-bold text-[#1A1A1A] truncate">${route.title} · ${route.dist}</div>
              </div>
              <div class="px-2 py-0.5 rounded-full border-2 border-[#1A1A1A] bg-[#F4C44E] text-[9.5px] font-black whitespace-nowrap shrink-0">${season.short}漫步</div>
            </div>
            <div class="relative flex-1 overflow-hidden">
              ${artMediaHtml}
              <div class="absolute bottom-3 left-3 flex items-center gap-1.5 bg-[#FFF8E7]/95 border-2 border-[#1A1A1A] rounded-xl px-2.5 py-1.5 shadow-md max-w-[88%]">
                <span class="relative flex h-3 w-3 shrink-0">
                  ${isDyn ? '<span class="dyn-pulse-ring absolute inline-flex h-full w-full rounded-full bg-[#C93B2B]"></span>' : ''}
                  <span class="relative inline-flex rounded-full h-3 w-3 bg-[#C93B2B]"></span>
                </span>
                <span class="text-[9.5px] font-bold text-[#1A1A1A] truncate">“必吃：${route.foods.join(' / ')}！”</span>
              </div>
            </div>
            <div class="px-3 py-2 bg-[#FFF8E7] border-t-2 border-[#1A1A1A] space-y-1">
              <div class="text-[9px] font-bold truncate">① ${stops[0].name} → ② ${stops[1].name} → ③ ${stops[2].name}</div>
              <div class="flex items-center justify-between text-[8.5px] font-mono-num text-[#5A6568] gap-1">
                <span class="truncate">${coordStr}</span>
                <span class="font-black text-[#1A1A1A] whitespace-nowrap shrink-0">欧漫清线 · ${city.name}</span>
              </div>
            </div>
          </div>`;
      } else if (style.id === "gongbi") {
        box.innerHTML = `
          <div class="w-full h-full bg-[#F6F0E1] border-2 border-[#8C6D46] relative overflow-hidden font-serif-cn">
            ${artMediaHtml}
            <div class="absolute inset-0 bg-gradient-to-t from-[#F6F0E1]/95 via-transparent to-[#F6F0E1]/60 pointer-events-none"></div>
            ${isDyn ? `<div class="absolute inset-0 overflow-hidden pointer-events-none">
              <span class="season-particle" style="left:18%;top:-8px;width:8px;height:6px;background:#D9942A;border-radius:70% 10%;animation-duration:5.5s;"></span>
              <span class="season-particle" style="left:52%;top:-8px;width:7px;height:5px;background:#E06C88;border-radius:70% 10%;animation-duration:6.4s;animation-delay:-2s;"></span>
              <span class="season-particle" style="left:78%;top:-8px;width:8px;height:6px;background:#D9942A;border-radius:70% 10%;animation-duration:5.8s;animation-delay:-3.5s;"></span>
            </div>` : ''}
            <div class="absolute top-3.5 right-3.5 bg-[#FAF6EC]/92 backdrop-blur-xs border border-[#8C6D46]/40 px-2 py-2.5 rounded shadow-sm flex flex-col items-center gap-1.5">
              <span class="writing-vertical text-sm font-bold tracking-[0.2em] text-[#2B241D]">${city.name}${season.short}图</span>
              <span class="w-5 h-5 rounded-sm bg-[#B83B2A] text-[#FAF6EC] text-[9px] font-bold flex items-center justify-center">游</span>
            </div>
            <div class="absolute bottom-3 inset-x-3 bg-[#FAF6EC]/95 border border-[#8C6D46]/35 rounded-lg p-2.5 space-y-1">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-bold text-[#2B241D] truncate">${route.title}</span>
                <span class="text-[9.5px] text-[#B83B2A] font-bold whitespace-nowrap shrink-0">${route.dist} · ${route.dur}</span>
              </div>
              <div class="text-[9.5px] text-[#5C4E3C] truncate">行迹：${stops.map(s=>s.name).join(' — ')}</div>
              <div class="flex items-center justify-between text-[9px] text-[#2A7F62] pt-1 border-t border-[#8C6D46]/20 gap-2">
                <span class="truncate">雅食：${route.foods.join(' · ')}</span>
                <span class="font-mono-num whitespace-nowrap shrink-0">${sysTag}</span>
              </div>
            </div>
          </div>`;
      } else if (style.id === "watercolor") {
        box.innerHTML = `
          <div class="w-full h-full bg-[#FFFDF7] p-2.5 flex flex-col gap-2 border-2 border-dashed border-[#C7B299] relative overflow-hidden">
            <div class="bg-[#FDEEE7] border border-[#E6B8A2] rounded-xl px-3 py-1.5 flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="text-xs font-extrabold text-[#5E3A2E] truncate">${city.name} · ${route.title}</div>
                <div class="text-[9px] text-[#8F6558] truncate">${season.short}慢游手账 · ${route.vibe}</div>
              </div>
              <span class="text-[9px] px-2 py-0.5 rounded-full bg-white text-[#D96B78] font-bold border border-[#E6B8A2] whitespace-nowrap shrink-0">${route.dist}</span>
            </div>
            <div class="relative flex-1 rounded-xl overflow-hidden border border-[#E6D5C3]">
              ${artMediaHtml}
              <div class="absolute top-2.5 left-2.5 bg-white/92 backdrop-blur-xs px-2 py-1 rounded-lg border border-[#E6B8A2] text-[9px] font-bold text-[#5E3A2E] shadow-xs">
                ✨ ${stops.length} 个实景坐标打卡点
              </div>
            </div>
            <div class="bg-[#FAF5EB] rounded-xl p-2 border border-[#E6D5C3] space-y-1">
              <div class="grid grid-cols-3 gap-1 text-[8.5px] font-bold text-[#5E3A2E]">
                <span class="bg-white px-1.5 py-0.5 rounded border border-[#E6D5C3] truncate">① ${stops[0].name}</span>
                <span class="bg-white px-1.5 py-0.5 rounded border border-[#E6D5C3] truncate">② ${stops[1].name}</span>
                <span class="bg-white px-1.5 py-0.5 rounded border border-[#E6D5C3] truncate">③ ${stops[2].name}</span>
              </div>
              <div class="text-[9px] text-[#8F6558] truncate">🍰 必吃清单：${route.foods.join(' · ')}</div>
            </div>
          </div>`;
      } else if (style.id === "anime") {
        box.innerHTML = `
          <div class="w-full h-full bg-[#13112C] relative overflow-hidden text-white">
            ${artMediaHtml}
            <div class="absolute inset-0 bg-gradient-to-t from-[#13112C]/92 via-transparent to-[#1E1B4B]/55 pointer-events-none"></div>
            ${isDyn ? '<div class="dyn-shimmer-sweep"></div>' : ''}
            <div class="absolute top-3 left-3 right-3 flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="text-[9px] font-mono-num tracking-[0.2em] text-[#F472B6] font-bold">${city.en} // ${season.en}</div>
                <div class="text-lg font-black tracking-tight leading-tight">${city.name}巡礼</div>
              </div>
              <span class="px-2 py-0.5 rounded bg-[#EC4899]/85 text-[9px] font-mono-num font-bold whitespace-nowrap shrink-0">${route.dist}</span>
            </div>
            <div class="absolute bottom-3 inset-x-3 bg-[#13112C]/82 backdrop-blur-md border border-white/15 rounded-xl p-2.5 space-y-1.5">
              <div class="text-xs font-bold text-white truncate">${route.title}</div>
              <div class="flex items-center gap-1 text-[9px] text-[#E2E8F0] truncate">
                <span class="text-[#F472B6] font-bold">ROUTE</span>
                <span class="truncate">${stops.map(s=>s.name).join(' ▸ ')}</span>
              </div>
              <div class="flex items-center justify-between text-[8.5px] text-[#A8D5CE] pt-1 border-t border-white/12 gap-2">
                <span class="truncate">🍜 ${route.foods.join(' / ')}</span>
                <span class="font-mono-num whitespace-nowrap shrink-0">${sysTag}</span>
              </div>
            </div>
          </div>`;
      } else if (style.id === "swiss") {
        box.innerHTML = `
          <div class="w-full h-full bg-white border-2 border-[#111111] flex flex-col relative overflow-hidden text-[#111111]">
            <div class="px-3.5 py-2.5 border-b-2 border-[#111111] flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="text-[9px] font-mono-num font-bold text-[#2563EB] tracking-widest">SWISS TRANSIT ATLAS · ${city.code}</div>
                <div class="text-base font-black tracking-tight leading-tight truncate">${city.name} · ${route.title}</div>
              </div>
              <div class="text-right font-mono-num shrink-0">
                <div class="text-xs font-black">${route.dist}</div>
                <div class="text-[9px] text-[#5A6568]">${route.dur}</div>
              </div>
            </div>
            <div class="relative flex-1 overflow-hidden">
              ${artMediaHtml}
            </div>
            <div class="px-3 py-2 bg-[#F8FAFC] border-t-2 border-[#111111] space-y-1">
              <div class="flex items-center gap-1.5 text-[9px] font-bold truncate">
                <span class="w-2 h-2 rounded-full bg-[#C93B2B] shrink-0"></span>
                <span class="truncate">${stops[0].name}</span>
                <span class="text-[#5A6568]">—</span>
                <span class="w-2 h-2 rounded-full bg-[#2563EB] shrink-0"></span>
                <span class="truncate">${stops[1].name}</span>
                <span class="text-[#5A6568]">—</span>
                <span class="w-2 h-2 rounded-full bg-[#2A7F62] shrink-0"></span>
                <span class="truncate">${stops[2].name}</span>
              </div>
              <div class="flex items-center justify-between text-[8.5px] font-mono-num text-[#5A6568] pt-1 border-t border-[#111111]/12 gap-2">
                <span class="truncate">EAT: ${route.foods.join(' / ')}</span>
                <span class="whitespace-nowrap shrink-0">${sysTag}</span>
              </div>
            </div>
          </div>`;
      } else {
        // Dunhuang Mineral Mural — STRICTLY uses THIS city's own artwork (only Xi'an uses cw_ref_dunhuang)!
        box.innerHTML = `
          <div class="w-full h-full bg-[#1F3A52] border-[3px] border-[#D9A441] relative overflow-hidden text-[#F6E6C2] font-serif-cn">
            ${artMediaHtml}
            <div class="absolute inset-0 bg-gradient-to-t from-[#19283B]/92 via-transparent to-[#19283B]/55 pointer-events-none"></div>
            ${isDyn ? `<div class="absolute inset-0 overflow-hidden pointer-events-none">
              <span class="dyn-gold-mote" style="left:20%;bottom:24%;width:5px;height:5px;animation-duration:3.8s;"></span>
              <span class="dyn-gold-mote" style="left:48%;bottom:32%;width:6px;height:6px;animation-duration:4.6s;animation-delay:-1.4s;"></span>
              <span class="dyn-gold-mote" style="left:76%;bottom:20%;width:4px;height:4px;animation-duration:3.4s;animation-delay:-2.1s;"></span>
            </div>` : ''}
            <div class="absolute top-3 inset-x-3 flex items-center justify-between gap-2">
              <span class="px-2.5 py-0.5 rounded border border-[#D9A441] bg-[#19283B]/85 text-[9.5px] font-bold tracking-widest whitespace-nowrap">敦煌岩彩 · ${city.name}${season.short}</span>
              <span class="px-2 py-0.5 rounded bg-[#C93B2B] text-white text-[9px] font-bold whitespace-nowrap">${isDyn ? '流金动态' : '壁画静态'}</span>
            </div>
            <div class="absolute bottom-3 inset-x-3 bg-[#19283B]/90 border border-[#D9A441]/60 rounded-lg p-2.5 space-y-1">
              <div class="text-xs font-bold text-[#F6D365] truncate">${route.title}</div>
              <div class="text-[9.5px] text-[#F6E6C2]/90 truncate">漫游打卡：${stops.map(s=>s.name).join(' ◈ ')}</div>
              <div class="flex items-center justify-between text-[9px] text-[#A8D5CE] gap-2">
                <span class="truncate">风味：${route.foods.join(' · ')}</span>
                <span class="font-mono-num whitespace-nowrap shrink-0">${sysTag}</span>
              </div>
            </div>
          </div>`;
      }
    }

    function renderCitywalkView() {
      ensureCitywalkStyles();
      const city = getCwCity();
      const season = getCwSeason();
      const routes = getCwRoutes();
      const route = getCwRoute();
      const style = getCwStyle();
      const isDyn = cwState.motionMode === "dynamic";
      cwState.region = city.region || "cn";

      // Sync Domestic / International toggle in Citywalk
      const cnBtn = document.getElementById("cwRegionCnBtn");
      const intlBtn = document.getElementById("cwRegionIntlBtn");
      if (cnBtn && intlBtn) {
        cnBtn.className = cwState.region === "cn"
          ? "whitespace-nowrap px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#161B1D] text-white transition"
          : "whitespace-nowrap px-2.5 py-1 rounded-lg text-[11px] font-bold text-[#5A6568] hover:text-[#161B1D] transition";
        intlBtn.className = cwState.region === "intl"
          ? "whitespace-nowrap px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#161B1D] text-white transition"
          : "whitespace-nowrap px-2.5 py-1 rounded-lg text-[11px] font-bold text-[#5A6568] hover:text-[#161B1D] transition";
      }

      // 1. City Pills (filtered by active region — clean single row!)
      const cBox = document.getElementById("cwCityTabs");
      const regionCities = CITIES.filter(c => (c.region || "cn") === cwState.region);
      cBox.innerHTML = regionCities.map(c => `
        <button data-cw-city="${c.id}" class="cw-city-btn whitespace-nowrap shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold transition border ${
          c.id === cwState.cityId ? "bg-[#161B1D] text-white border-[#161B1D]" : "bg-[#F6F4EF] text-[#161B1D] border-transparent hover:border-[#161B1D]/20"
        }">${c.name}</button>
      `).join("");
      cBox.querySelectorAll(".cw-city-btn").forEach(b => {
        b.addEventListener("click", () => { cwState.cityId = b.dataset.cwCity; cwState.routeIdx = 0; renderCitywalkView(); });
      });

      // 2. Season Pills
      const sBox = document.getElementById("cwSeasonTabs");
      sBox.innerHTML = SEASONS.map(s => `
        <button data-cw-season="${s.id}" class="season-pill whitespace-nowrap px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition flex items-center gap-1.5 ${
          s.id === cwState.seasonId ? "active shadow-sm" : "bg-[#FAF9F6] text-[#161B1D] border-[#161B1D]/12 hover:border-[#161B1D]/30"
        }">
          <span class="w-2 h-2 rounded-full shrink-0" style="background:${s.color}"></span><span>${s.name}</span>
        </button>
      `).join("");
      sBox.querySelectorAll(".season-pill").forEach(b => {
        b.addEventListener("click", () => { cwState.seasonId = b.dataset.cwSeason; cwState.routeIdx = 0; renderCitywalkView(); });
      });

      // 3. Three Route Cards
      const rBox = document.getElementById("cwRouteCards");
      rBox.innerHTML = routes.map((r, idx) => {
        const active = idx === cwState.routeIdx;
        const stopNames = r.stops.map(si => (city.landmarks[si] || city.landmarks[0]).name);
        return `
          <button data-cw-route="${idx}" class="cw-route-card text-left p-4 rounded-2xl border transition-all flex flex-col justify-between gap-2 ${
            active ? "bg-[#161B1D] text-white border-[#161B1D] shadow-md" : "bg-white text-[#161B1D] border-[#161B1D]/10 hover:border-[#C93B2B]/50"
          }">
            <div>
              <div class="flex items-center justify-between gap-2 mb-1.5">
                <span class="text-[10px] font-mono-num px-2 py-0.5 rounded font-bold whitespace-nowrap ${active ? 'bg-[#C93B2B] text-white' : 'bg-[#F6F4EF] text-[#5A6568]'}">ROUTE 0${idx + 1} · ${season.short}</span>
                <span class="text-[10px] font-mono-num whitespace-nowrap ${active ? 'text-[#A8D5CE]' : 'text-[#2A7F62]'}">${r.dist} · ${r.dur}</span>
              </div>
              <div class="font-bold text-sm leading-snug truncate">${r.title}</div>
              <p class="text-[11px] mt-1 truncate ${active ? 'text-white/70' : 'text-[#5A6568]'}">${r.vibe}</p>
            </div>
            <div class="pt-2 border-t ${active ? 'border-white/12' : 'border-[#161B1D]/8'} space-y-1">
              <div class="text-[10px] truncate ${active ? 'text-[#A8D5CE]' : 'text-[#161B1D]'}">📍 ${stopNames.join(" → ")}</div>
              <div class="text-[10px] truncate ${active ? 'text-[#D9942A]' : 'text-[#5A6568]'}">🍜 ${r.foods.join(" · ")}</div>
            </div>
          </button>`;
      }).join("");
      rBox.querySelectorAll(".cw-route-card").forEach(b => {
        b.addEventListener("click", () => { cwState.routeIdx = Number(b.dataset.cwRoute); renderCitywalkView(); });
      });

      // 4. Left Map Header + Dual Map Engine Badge + External Verify Link
      const stopsObjs = route.stops.map(si => city.landmarks[si] || city.landmarks[0]);
      document.getElementById("cwMapBadge").textContent = `${season.short} · ROUTE 0${cwState.routeIdx + 1}`;
      document.getElementById("cwMapRouteTitle").textContent = `${city.name} · ${route.title}`;
      document.getElementById("cwMapMetrics").textContent = `${route.dist} · ${route.dur}`;
      document.getElementById("cwFoodSeasonTag").textContent = season.badge;
      const cwEng = document.getElementById("cwMapEngineBadge");
      if (cwEng) cwEng.textContent = city.region === "cn" ? "腾讯地图 · GCJ-02" : "国际地图 · WGS-84";
      const cwVerify = document.getElementById("cwVerifyMapLink");
      if (cwVerify) {
        cwVerify.href = getVerifyMapUrl(city, stopsObjs[0]);
        cwVerify.textContent = city.region === "cn" ? "腾讯地图查验 ↗" : "Google地图查验 ↗";
      }

      document.getElementById("cwStopsList").innerHTML = stopsObjs.map((lm, idx) => {
        const hasVer = Boolean(getVerifiedPoster(lm.id));
        return `
        <div class="flex items-start gap-2.5 p-2.5 rounded-xl bg-[#FAF9F6] border border-[#161B1D]/6">
          <span class="w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-[10px] font-bold text-white mt-0.5" style="background:${idx===0?'#C93B2B':(idx===1?'#D9942A':'#2A7F62')}">${idx + 1}</span>
          <div class="min-w-0 flex-1">
            <div class="flex items-center justify-between gap-1.5">
              <div class="text-xs font-bold text-[#161B1D] truncate">${lm.name} <span class="text-[10px] font-normal text-[#5A6568]">· ${lm.cat}</span></div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button data-cw-jump-lm="${lm.id}" class="cw-jump-lm-btn text-[10px] px-1.5 py-0.5 rounded font-semibold transition ${hasVer ? 'bg-[#2A7F62]/12 text-[#2A7F62] hover:bg-[#2A7F62] hover:text-white' : 'bg-[#161B1D]/8 text-[#5A6568] hover:bg-[#161B1D] hover:text-white'}">${hasVer ? '✓ 真图' : '去补图'}</button>
                <a href="${getVerifyMapUrl(city, lm)}" target="_blank" rel="noopener noreferrer" class="text-[10px] text-[#2A4B8D] hover:underline whitespace-nowrap">查验 ↗</a>
              </div>
            </div>
            <div class="text-[10px] font-mono-num text-[#2A7F62]">${fmtCoord(lm.lat, lm.lng, 4, city.region)}</div>
            <div class="text-[10.5px] text-[#5A6568] mt-0.5 line-clamp-1">${lm.anchor}</div>
          </div>
        </div>`;
      }).join("");

      document.querySelectorAll(".cw-jump-lm-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          state.region = city.region || "cn";
          state.cityId = city.id;
          state.landmarkId = btn.dataset.cwJumpLm;
          switchTab("studio");
          renderStudio();
          setTimeout(() => {
            if (map) {
              map.invalidateSize();
              const lm = getLandmark();
              map.flyTo([lm.lat, lm.lng], 16, { duration: 0.65 });
            }
          }, 120);
        });
      });

      document.getElementById("cwFoodList").innerHTML = route.foods.map((food, idx) => `
        <div class="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#FAF9F6] border border-[#161B1D]/6">
          <span class="w-6 h-6 rounded-lg bg-[#D9942A]/15 text-[#D9942A] font-bold text-xs flex items-center justify-center shrink-0">味</span>
          <div class="min-w-0">
            <div class="text-xs font-bold text-[#161B1D] truncate">${food}</div>
            <div class="text-[10px] text-[#5A6568] truncate">${city.name}${season.short}必吃推荐 #${idx + 1}</div>
          </div>
        </div>`).join("");

      // 5. Dynamic / Static Toggle Buttons
      const dynBtn = document.getElementById("cwMotionDynamicBtn");
      const staBtn = document.getElementById("cwMotionStaticBtn");
      if (dynBtn && staBtn) {
        dynBtn.className = isDyn ? "whitespace-nowrap px-2.5 py-1 rounded-md bg-[#C93B2B] text-white text-[11px] font-bold transition" : "whitespace-nowrap px-2.5 py-1 rounded-md text-[#5A6568] hover:text-[#161B1D] text-[11px] font-semibold transition";
        staBtn.className = !isDyn ? "whitespace-nowrap px-2.5 py-1 rounded-md bg-[#161B1D] text-white text-[11px] font-bold transition" : "whitespace-nowrap px-2.5 py-1 rounded-md text-[#5A6568] hover:text-[#161B1D] text-[11px] font-semibold transition";
      }

      // 6. Style Selector Buttons
      const stBox = document.getElementById("cwStyleButtons");
      stBox.innerHTML = CW_STYLES.map(st => `
        <button data-cw-style="${st.id}" class="cw-style-btn px-2.5 py-2 rounded-xl border text-left transition flex items-center gap-1.5 ${
          st.id === cwState.styleId ? "bg-[#161B1D] text-white border-[#161B1D] shadow-sm" : "bg-[#FAF9F6] text-[#161B1D] border-[#161B1D]/10 hover:border-[#161B1D]/30"
        }">
          <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${st.dot}"></span>
          <span class="text-[11px] font-bold whitespace-nowrap truncate">${st.name}</span>
        </button>`).join("");
      stBox.querySelectorAll(".cw-style-btn").forEach(b => {
        b.addEventListener("click", () => { cwState.styleId = b.dataset.cwStyle; renderCitywalkView(); });
      });

      const artCheck = resolveCitywalkArtwork(city, style);
      const matchBadge = style.id === "realty-triptych"
        ? `<span class="inline-block ml-1 px-1.5 py-0.5 rounded bg-[#2A7F62]/12 text-[#2A7F62] text-[10px] font-bold">路线 3 站真图直连</span>`
        : artCheck.isExactRef
          ? `<span class="inline-block ml-1 px-1.5 py-0.5 rounded bg-[#2A7F62]/12 text-[#2A7F62] text-[10px] font-bold">专属手绘原图</span>`
          : `<span class="inline-block ml-1 px-1.5 py-0.5 rounded bg-[#2A4B8D]/12 text-[#2A4B8D] text-[10px] font-bold">已锁定「${city.name}」专属地标画幅</span>`;
      document.getElementById("cwStylePromptNote").innerHTML = `<strong class="text-[#161B1D]">${style.name}</strong>${matchBadge}<div class="mt-0.5">${style.desc}</div>`;

      renderDistinctStylePoster();
      renderCwMapRoute();
    }

    function updateTencentSnippet() {
      const k = tencentMapKey || "YOUR_TENCENT_MAP_KEY";
      const code = `<script src="https://map.qq.com/api/gljs?v=1.exp&key=${k}"><\/script>
// 国内城市：腾讯地图 GL JS (GCJ-02)
const map = new TMap.Map('geoMap', { center: new TMap.LatLng(39.91556, 116.39083), zoom: 14, pitch: 45 });
// 国际城市：自动切换 ArcGIS / Google Maps (WGS-84 零偏移)`;
      const pre = document.getElementById("tencentCodeSnippet");
      if (pre) pre.textContent = code;
      const badge = document.getElementById("tencentKeyBadge");
      if (badge) badge.textContent = tencentMapKey ? "双地图: 已配Key" : "国内外双地图";
    }

    function bindPaperCutInteractions() {
      document.getElementById("cwMotionDynamicBtn").addEventListener("click", () => { cwState.motionMode = "dynamic"; renderCitywalkView(); });
      document.getElementById("cwMotionStaticBtn").addEventListener("click", () => { cwState.motionMode = "static"; renderCitywalkView(); });

      const cwCnBtn = document.getElementById("cwRegionCnBtn");
      const cwIntlBtn = document.getElementById("cwRegionIntlBtn");
      if (cwCnBtn) cwCnBtn.addEventListener("click", () => {
        cwState.region = "cn";
        const first = CITIES.find(c => (c.region || "cn") === "cn");
        if (first) { cwState.cityId = first.id; cwState.routeIdx = 0; }
        renderCitywalkView();
      });
      if (cwIntlBtn) cwIntlBtn.addEventListener("click", () => {
        cwState.region = "intl";
        const first = CITIES.find(c => c.region === "intl");
        if (first) { cwState.cityId = first.id; cwState.routeIdx = 0; }
        renderCitywalkView();
      });

      document.getElementById("cwGeneratePosterBtn").addEventListener("click", () => {
        const city = getCwCity();
        const season = getCwSeason();
        const route = getCwRoute();
        const style = getCwStyle();
        const firstLm = city.landmarks[route.stops[0]] || city.landmarks[0];
        const resolved = resolveCitywalkArtwork(city, style);
        const firstVerified = getVerifiedPoster(firstLm.id);
        const posterImg = (style.id === "realty-triptych" && firstVerified) ? firstVerified.src : (resolved.src || "");
        state.collection.unshift({
          id: Date.now(),
          city: `${city.name}·${season.short}`,
          landmark: route.title,
          coords: fmtCoord(firstLm.lat, firstLm.lng, 4, city.region),
          perspective: `${route.dist} · ${cwState.motionMode === 'dynamic' ? '动态海报' : '静态海报'}`,
          style: style.name,
          styleCss: style.id === "realty-triptych" ? "" : resolved.css,
          img: posterImg
        });
        document.getElementById("collectionCount").textContent = state.collection.length;
        showToast(`已生成「${city.name}${season.short} · ${route.title}」(${style.name}/${cwState.motionMode==='dynamic'?'动态':'静态'}) 并存入作品集`);
      });

      document.getElementById("cwCopyRoutePromptBtn").addEventListener("click", () => {
        const city = getCwCity(), season = getCwSeason(), route = getCwRoute(), style = getCwStyle();
        const stops = route.stops.map(si => city.landmarks[si] || city.landmarks[0]);
        const p = `[CITYWALK_POSTER] STYLE=${style.en} (${style.name}) | MODE=${cwState.motionMode.toUpperCase()}
[GEO_CHECK] CITY=${city.name} | CRS=${coordSystem} | STOPS=${stops.map(s=>`${s.name}(${fmtCoord(s.lat,s.lng,4)})`).join(' -> ')}
[LAYOUT] ${style.desc}
[FOODS] ${route.foods.join(' / ')}`;
        copyText(p, `已复制「${style.name}」完整生图指令`);
      });

      // 文字行程卡：城市 + 季节 + 路线 + 里程时长 + 3 站坐标 + 必吃美食（纯文本）
      const cwCopyItineraryBtn = document.getElementById("cwCopyItineraryBtn");
      if (cwCopyItineraryBtn) cwCopyItineraryBtn.addEventListener("click", () => {
        const city = getCwCity(), season = getCwSeason(), route = getCwRoute();
        const stops = route.stops.map(si => city.landmarks[si] || city.landmarks[0]);
        const card = [
          "【四季 Citywalk · 文字行程卡】",
          `城市：${city.name}（${city.en}）`,
          `季节：${season.name}`,
          `路线：${route.title}`,
          `里程时长：${route.dist} · ${route.dur}`,
          "打卡点：",
          ...stops.map((lm, i) => `${i + 1}. ${lm.name} — ${fmtCoord(lm.lat, lm.lng, 4, city.region)}`),
          `沿途必吃：${route.foods.join("、")}`
        ].join("\n");
        copyText(card, "已复制文字行程卡");
      });

      // 海报预览灯箱放大：复用现有 openLightbox
      const cwPosterLightboxBtn = document.getElementById("cwPosterLightboxBtn");
      if (cwPosterLightboxBtn) cwPosterLightboxBtn.addEventListener("click", () => {
        const box = document.getElementById("cwDynamicPosterContainer");
        const previewImg = box ? box.querySelector("img") : null;
        if (!previewImg || !previewImg.src) {
          showToast("当前画风使用矢量路线图或坐标占位卡，暂无可放大的位图海报");
          return;
        }
        const city = getCwCity(), route = getCwRoute(), style = getCwStyle();
        const firstStop = city.landmarks[route.stops[0]] || city.landmarks[0];
        openLightbox({
          img: previewImg.src,
          city: city.name,
          landmark: route.title,
          coords: fmtCoord(firstStop.lat, firstStop.lng, 4, city.region),
          spec: `${style.name} · Citywalk 海报预览`,
          file: ""
        });
      });

      // Tencent Map Modal (null-safe)
      const tModal = document.getElementById("tencentModal");
      const openTBtn = document.getElementById("openTencentBtn");
      const closeTBtn = document.getElementById("closeTencentBtn");
      if (tModal && openTBtn) {
        openTBtn.addEventListener("click", () => {
          document.getElementById("tencentKeyInput").value = tencentMapKey;
          updateTencentSnippet();
          tModal.classList.remove("hidden");
        });
        if (closeTBtn) closeTBtn.addEventListener("click", () => tModal.classList.add("hidden"));
        tModal.addEventListener("click", e => { if (e.target === tModal) tModal.classList.add("hidden"); });
      }

      document.getElementById("saveTencentKeyBtn").addEventListener("click", () => {
        tencentMapKey = document.getElementById("tencentKeyInput").value.trim();
        try { localStorage.setItem("chengyu_tencent_key", tencentMapKey); } catch (e) {}
        updateTencentSnippet();
        showToast(tencentMapKey ? "腾讯地图 Key 已保存，导出部署即生效" : "已清空 Key，使用默认兼容底图");
      });
      document.getElementById("copyTencentCodeBtn").addEventListener("click", () => {
        copyText(document.getElementById("tencentCodeSnippet").textContent, "已复制腾讯地图 GL JS 3D 接入代码");
      });

      document.getElementById("crsGcjBtn").addEventListener("click", () => {
        coordSystem = "GCJ-02";
        document.getElementById("crsGcjBtn").className = "px-2.5 py-1 rounded-md bg-[#2A7F62] text-white font-bold text-[11px]";
        document.getElementById("crsWgsBtn").className = "px-2.5 py-1 rounded-md text-[#5A6568] font-bold text-[11px]";
        renderCitywalkView();
        showToast("已切换为腾讯地图 GCJ-02 火星坐标系");
      });
      document.getElementById("crsWgsBtn").addEventListener("click", () => {
        coordSystem = "WGS-84";
        document.getElementById("crsWgsBtn").className = "px-2.5 py-1 rounded-md bg-[#161B1D] text-white font-bold text-[11px]";
        document.getElementById("crsGcjBtn").className = "px-2.5 py-1 rounded-md text-[#5A6568] font-bold text-[11px]";
        renderCitywalkView();
        showToast("已切换为 WGS-84 国际坐标系");
      });

      updateTencentSnippet();
    }

  