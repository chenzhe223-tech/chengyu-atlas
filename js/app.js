// 城舆 · CHENGYU ATLAS — 主应用模块（加载外置 JSON 数据，零 Base64 冗余）
let IMAGES = {};
let CITIES = [];
let PERSPECTIVES = [];
let STYLES = [];
let SWATCHES = [];
let SEASONS = [];
let CITYWALK_BANK = {};
let CW_STYLES = [];

async function bootstrapChengyuData() {
  const [citiesRes, cwRes, stylesRes] = await Promise.all([
    fetch("./data/cities.json").then(r => r.json()),
    fetch("./data/citywalk.json").then(r => r.json()),
    fetch("./data/styles.json").then(r => r.json())
  ]);

  // Resolve all poster asset filenames via CHENGYU_CONFIG.ASSET_BASE (Local or Cloudflare R2)
  IMAGES = {};
  Object.entries(citiesRes.images).forEach(([k, v]) => {
    IMAGES[k] = window.resolveAsset(v);
  });

  CITIES = citiesRes.cities.map(c => ({
    ...c,
    poster: window.resolveAsset(c.poster),
    closeup: c.closeup ? window.resolveAsset(c.closeup) : undefined
  }));

  PERSPECTIVES = stylesRes.perspectives.map(p => ({
    ...p,
    beijingImg: window.resolveAsset(p.beijingImg)
  }));
  STYLES = stylesRes.studioStyles;
  SWATCHES = stylesRes.swatches;
  CW_STYLES = stylesRes.citywalkStyles;
  SEASONS = cwRes.seasons;
  CITYWALK_BANK = cwRes.routes;

  initExactLandmarkMedia();

  // Bind DNA archetype reference images dynamically
  const dnaMacro = document.getElementById("dnaImgMacro");
  const dnaClose = document.getElementById("dnaImgCloseup");
  const dnaAxis = document.getElementById("dnaImgAxis");
  if (dnaMacro) dnaMacro.src = IMAGES.beijing_macro;
  if (dnaClose) dnaClose.src = IMAGES.beijing_closeup;
  if (dnaAxis) dnaAxis.src = IMAGES.beijing_axis;
}

    // ==================== GROUNDED DATA: 6 CITIES × 10 VERIFIED LANDMARKS ====================





    // ==================== STATE ====================
    let state = {
      activeTab: "studio",
      region: "cn",
      cityId: "beijing",
      landmarkId: "bj1",
      perspectiveId: "macro",
      styleId: "original",
      azimuth: 0,
      density: 3,
      basemap: "light", // 'light' | 'satellite'
      showGrid: false,
      searchQuery: "",
      collection: []
    };

    let map = null;
    let tileLayerLight = null;
    let tileLayerSat = null;
    let markersLayer = null;
    let frustumLayer = null;

    // ==================== HELPERS ====================
    function getCity() { return CITIES.find(c => c.id === state.cityId) || CITIES[0]; }
    function getLandmark() {
      const city = getCity();
      return city.landmarks.find(l => l.id === state.landmarkId) || city.landmarks[0];
    }
    function getPerspective() { return PERSPECTIVES.find(p => p.id === state.perspectiveId) || PERSPECTIVES[0]; }
    function getStyle() { return STYLES.find(s => s.id === state.styleId) || STYLES[0]; }

    // ==================== LANDMARK-STRICT VISUAL RESOLVER (ZERO MISMATCH!) ====================
    // Maps ONLY landmarks whose real image genuinely depicts THAT exact landmark!
    let EXACT_LANDMARK_MEDIA = {};
    function initExactLandmarkMedia() {
      EXACT_LANDMARK_MEDIA = {
      // Beijing
      bj1: { macro: IMAGES.beijing_axis, closeup: IMAGES.beijing_street, axis: IMAGES.beijing_axis, oblique: IMAGES.beijing_street },
      bj2: { macro: IMAGES.lm_bj_tiantan, closeup: IMAGES.lm_bj_tiantan, axis: IMAGES.lm_bj_tiantan, oblique: IMAGES.lm_bj_tiantan },
      bj3: { macro: IMAGES.bj_summer_palace, closeup: IMAGES.bj_summer_palace, axis: IMAGES.bj_summer_palace, oblique: IMAGES.bj_summer_palace },
      bj4: { macro: IMAGES.beijing_macro, closeup: IMAGES.beijing_macro, axis: IMAGES.beijing_macro, oblique: IMAGES.beijing_macro },
      bj5: { macro: IMAGES.beijing_macro, closeup: IMAGES.beijing_macro, axis: IMAGES.beijing_macro, oblique: IMAGES.beijing_macro },
      bj6: { macro: IMAGES.beijing_macro, closeup: IMAGES.beijing_macro, axis: IMAGES.beijing_axis, oblique: IMAGES.beijing_macro },
      bj7: { macro: IMAGES.beijing_macro, closeup: IMAGES.beijing_macro, axis: IMAGES.beijing_axis, oblique: IMAGES.beijing_macro },
      bj8: { macro: IMAGES.beijing_macro, closeup: IMAGES.beijing_macro, axis: IMAGES.beijing_macro, oblique: IMAGES.beijing_macro },
      bj9: { macro: IMAGES.beijing_closeup, closeup: IMAGES.beijing_closeup, axis: IMAGES.beijing_closeup, oblique: IMAGES.beijing_street },
      bj10:{ macro: IMAGES.beijing_axis, closeup: IMAGES.beijing_axis, axis: IMAGES.beijing_axis, oblique: IMAGES.beijing_street },
      // Wuxi
      wx1: { macro: IMAGES.wuxi, closeup: IMAGES.wuxi, axis: IMAGES.wuxi, oblique: IMAGES.wuxi },
      wx2: { macro: IMAGES.lm_wx_lingshan, closeup: IMAGES.lm_wx_lingshan, axis: IMAGES.lm_wx_lingshan, oblique: IMAGES.lm_wx_lingshan },
      wx4: { macro: IMAGES.wuxi_closeup, closeup: IMAGES.wuxi_closeup, axis: IMAGES.wuxi_closeup, oblique: IMAGES.wuxi_closeup },
      wx5: { macro: IMAGES.wuxi, closeup: IMAGES.wuxi, axis: IMAGES.wuxi, oblique: IMAGES.wuxi },
      // Kunming
      km1: { macro: IMAGES.kunming, closeup: IMAGES.kunming, axis: IMAGES.kunming, oblique: IMAGES.kunming },
      km3: { macro: IMAGES.kunming_closeup, closeup: IMAGES.kunming_closeup, axis: IMAGES.kunming_closeup, oblique: IMAGES.kunming_closeup },
      km6: { macro: IMAGES.lm_km_shilin, closeup: IMAGES.lm_km_shilin, axis: IMAGES.lm_km_shilin, oblique: IMAGES.lm_km_shilin },
      // Banna
      bn1: { macro: IMAGES.banna, closeup: IMAGES.banna_closeup, axis: IMAGES.banna, oblique: IMAGES.banna_closeup },
      bn2: { macro: IMAGES.lm_bn_manting, closeup: IMAGES.lm_bn_manting, axis: IMAGES.lm_bn_manting, oblique: IMAGES.lm_bn_manting },
      bn3: { macro: IMAGES.lm_bn_manting, closeup: IMAGES.lm_bn_manting, axis: IMAGES.lm_bn_manting, oblique: IMAGES.lm_bn_manting },
      // Tengchong
      tc1: { macro: IMAGES.tengchong, closeup: IMAGES.tengchong, axis: IMAGES.tengchong, oblique: IMAGES.tengchong },
      tc4: { macro: IMAGES.lm_tc_volcano, closeup: IMAGES.lm_tc_volcano, axis: IMAGES.lm_tc_volcano, oblique: IMAGES.lm_tc_volcano },
      // Guangzhou
      gz1: { macro: IMAGES.guangzhou, closeup: IMAGES.guangzhou, axis: IMAGES.guangzhou, oblique: IMAGES.guangzhou },
      gz2: { macro: IMAGES.guangzhou, closeup: IMAGES.guangzhou, axis: IMAGES.guangzhou, oblique: IMAGES.guangzhou },
      gz3: { macro: IMAGES.guangzhou, closeup: IMAGES.guangzhou, axis: IMAGES.guangzhou, oblique: IMAGES.guangzhou },
      gz4: { macro: IMAGES.lm_gz_shamian, closeup: IMAGES.lm_gz_shamian, axis: IMAGES.lm_gz_shamian, oblique: IMAGES.lm_gz_shamian },
      gz5: { macro: IMAGES.guangzhou_closeup, closeup: IMAGES.guangzhou_closeup, axis: IMAGES.guangzhou_closeup, oblique: IMAGES.guangzhou_closeup },
      // Shanghai
      sh1: { macro: IMAGES.shanghai, closeup: IMAGES.shanghai, axis: IMAGES.shanghai, oblique: IMAGES.shanghai },
      sh2: { macro: IMAGES.shanghai, closeup: IMAGES.shanghai_closeup, axis: IMAGES.shanghai, oblique: IMAGES.shanghai_bridge },
      sh3: { macro: IMAGES.shanghai, closeup: IMAGES.shanghai_closeup, axis: IMAGES.shanghai, oblique: IMAGES.shanghai_bridge },
      sh4: { macro: IMAGES.shanghai, closeup: IMAGES.shanghai, axis: IMAGES.shanghai, oblique: IMAGES.shanghai },
      sh5: { macro: IMAGES.lm_sh_wukang, closeup: IMAGES.lm_sh_wukang, axis: IMAGES.lm_sh_wukang, oblique: IMAGES.lm_sh_wukang },
      // Suzhou
      sz1: { macro: IMAGES.suzhou, closeup: IMAGES.suzhou, axis: IMAGES.suzhou, oblique: IMAGES.suzhou },
      sz2: { macro: IMAGES.lm_sz_museum, closeup: IMAGES.lm_sz_museum, axis: IMAGES.lm_sz_museum, oblique: IMAGES.lm_sz_museum },
      sz3: { macro: IMAGES.suzhou_closeup, closeup: IMAGES.suzhou_closeup, axis: IMAGES.suzhou_alley, oblique: IMAGES.suzhou_alley },
      sz4: { macro: IMAGES.suzhou, closeup: IMAGES.suzhou, axis: IMAGES.suzhou, oblique: IMAGES.suzhou },
      sz5: { macro: IMAGES.suzhou, closeup: IMAGES.suzhou, axis: IMAGES.suzhou, oblique: IMAGES.suzhou },
      // Hangzhou
      hz1: { macro: IMAGES.hangzhou, closeup: IMAGES.hangzhou, axis: IMAGES.hangzhou, oblique: IMAGES.hangzhou },
      hz2: { macro: IMAGES.hangzhou, closeup: IMAGES.hangzhou, axis: IMAGES.hangzhou, oblique: IMAGES.hangzhou },
      hz4: { macro: IMAGES.lm_hz_lingyin, closeup: IMAGES.lm_hz_lingyin, axis: IMAGES.lm_hz_lingyin, oblique: IMAGES.lm_hz_lingyin },
      hz5: { macro: IMAGES.hangzhou_closeup, closeup: IMAGES.hangzhou_closeup, axis: IMAGES.hangzhou_closeup, oblique: IMAGES.hangzhou_closeup },
      hz6: { macro: IMAGES.hangzhou, closeup: IMAGES.hangzhou, axis: IMAGES.hangzhou, oblique: IMAGES.hangzhou },
      // Qingdao
      qd1: { macro: IMAGES.qingdao, closeup: IMAGES.qingdao, axis: IMAGES.qingdao, oblique: IMAGES.qingdao },
      qd2: { macro: IMAGES.qingdao_closeup, closeup: IMAGES.qingdao_closeup, axis: IMAGES.qingdao_closeup, oblique: IMAGES.qingdao_closeup },
      qd3: { macro: IMAGES.lm_qd_badaguan, closeup: IMAGES.lm_qd_badaguan, axis: IMAGES.lm_qd_badaguan, oblique: IMAGES.lm_qd_badaguan },
      qd4: { macro: IMAGES.qingdao, closeup: IMAGES.qingdao, axis: IMAGES.qingdao, oblique: IMAGES.qingdao },
      qd5: { macro: IMAGES.qingdao, closeup: IMAGES.qingdao, axis: IMAGES.qingdao, oblique: IMAGES.qingdao },
      // Xi'an (Strictly Bell Tower -> xa1, City Wall/Pagoda -> xa2/xa3; Terracotta Warriors xa4 gets its OWN dedicated architectural poster!)
      xa1: { macro: IMAGES.xian, closeup: IMAGES.xian_closeup, axis: IMAGES.xian, oblique: IMAGES.xian_closeup },
      xa2: { macro: IMAGES.xian, closeup: IMAGES.xian, axis: IMAGES.xian, oblique: IMAGES.xian },
      xa3: { macro: IMAGES.xian, closeup: IMAGES.xian, axis: IMAGES.xian, oblique: IMAGES.xian },
      xa4: { macro: IMAGES.lm_xa_terracotta, closeup: IMAGES.lm_xa_terracotta, axis: IMAGES.lm_xa_terracotta, oblique: IMAGES.lm_xa_terracotta },
      // International showcase matches
      ny1: { macro: IMAGES.newyork, closeup: IMAGES.newyork, axis: IMAGES.newyork, oblique: IMAGES.newyork },
      ny2: { macro: IMAGES.newyork, closeup: IMAGES.newyork, axis: IMAGES.newyork, oblique: IMAGES.newyork },
      ny3: { macro: IMAGES.newyork, closeup: IMAGES.newyork, axis: IMAGES.newyork, oblique: IMAGES.newyork },
      ny4: { macro: IMAGES.newyork, closeup: IMAGES.newyork, axis: IMAGES.newyork, oblique: IMAGES.newyork },
      ny8: { macro: IMAGES.ny_highline, closeup: IMAGES.ny_highline, axis: IMAGES.ny_highline, oblique: IMAGES.ny_highline },
      par1:{ macro: IMAGES.paris, closeup: IMAGES.paris, axis: IMAGES.paris, oblique: IMAGES.paris },
      par2:{ macro: IMAGES.paris, closeup: IMAGES.paris, axis: IMAGES.paris, oblique: IMAGES.paris },
      par3:{ macro: IMAGES.paris, closeup: IMAGES.paris, axis: IMAGES.paris, oblique: IMAGES.paris },
      par4:{ macro: IMAGES.paris, closeup: IMAGES.paris, axis: IMAGES.paris, oblique: IMAGES.paris },
      tyo1:{ macro: IMAGES.tokyo, closeup: IMAGES.tokyo, axis: IMAGES.tokyo, oblique: IMAGES.tokyo },
      tyo2:{ macro: IMAGES.tokyo, closeup: IMAGES.tokyo, axis: IMAGES.tokyo, oblique: IMAGES.tokyo },
      tyo3:{ macro: IMAGES.tokyo, closeup: IMAGES.tokyo, axis: IMAGES.tokyo, oblique: IMAGES.tokyo },
      tyo4:{ macro: IMAGES.tokyo, closeup: IMAGES.tokyo, axis: IMAGES.tokyo, oblique: IMAGES.tokyo },
      ldn1:{ macro: IMAGES.london, closeup: IMAGES.london, axis: IMAGES.london, oblique: IMAGES.london },
      ldn2:{ macro: IMAGES.london, closeup: IMAGES.london, axis: IMAGES.london, oblique: IMAGES.london },
      ldn3:{ macro: IMAGES.london, closeup: IMAGES.london, axis: IMAGES.london, oblique: IMAGES.london },
      ldn8:{ macro: IMAGES.london, closeup: IMAGES.london, axis: IMAGES.london, oblique: IMAGES.london },
      sg1: { macro: IMAGES.singapore, closeup: IMAGES.singapore, axis: IMAGES.singapore, oblique: IMAGES.singapore },
      sg2: { macro: IMAGES.singapore, closeup: IMAGES.singapore, axis: IMAGES.singapore, oblique: IMAGES.singapore },
      sg3: { macro: IMAGES.singapore, closeup: IMAGES.singapore, axis: IMAGES.singapore, oblique: IMAGES.singapore }
    };
    }

    function getPerspectiveVisual(city, lm, persp) {
      const exact = EXACT_LANDMARK_MEDIA[lm.id];
      if (exact && exact[persp.id]) {
        let frameClass = "";
        if (persp.id === "axis" && exact.axis === exact.macro) frameClass = "scale-[1.24] origin-top";
        if (persp.id === "oblique" && exact.oblique === exact.closeup && lm.id !== "bj1" && lm.id !== "sz3" && lm.id !== "sh2") frameClass = "scale-[1.28] origin-bottom-left";
        return { matched: true, src: exact[persp.id], frameClass };
      }
      // Strictly NO wrong-landmark mismatch! Return procedural landmark blueprint!
      return { matched: false, src: null, frameClass: "" };
    }

    function azimuthToDir(deg) {
      const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
      return dirs[Math.round(deg / 45) % 8];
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

    // ==================== MAP ENGINE (ArcGIS Keyless Tiles + Frustum Cone) ====================
    function initMap() {
      if (map) return;
      const city = getCity();
      map = L.map("geoMap", { zoomControl: true, attributionControl: false }).setView(city.center, city.zoom);
      tileLayerLight = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", { maxNativeZoom: 17, maxZoom: 18 });
      tileLayerSat = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxNativeZoom: 17, maxZoom: 18 });
      tileLayerLight.addTo(map);
      markersLayer = L.layerGroup().addTo(map);
      frustumLayer = L.layerGroup().addTo(map);
      renderMapMarkers();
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
        marker.bindTooltip(`<strong>${lm.name}</strong><br><span style="font-family:monospace;font-size:10px">${lm.lat.toFixed(4)}°N, ${lm.lng.toFixed(4)}°E</span>`, { direction: "top", offset: [0, -10] });
        marker.on("click", () => {
          state.landmarkId = lm.id;
          state.perspectiveId = lm.view;
          renderStudio();
        });
      });

      drawCameraFrustum();
    }

    function drawCameraFrustum() {
      if (!map || !frustumLayer) return;
      frustumLayer.clearLayers();
      const lm = getLandmark();
      const persp = getPerspective();

      // Compute geographic cone vertices around target based on Azimuth & FOV
      const distDeg = persp.id === "macro" ? 0.022 : (persp.id === "axis" ? 0.018 : 0.009);
      const halfAngle = (persp.fov / 2) * (Math.PI / 180);
      const bearingRad = (state.azimuth * Math.PI) / 180;
      const cosLat = Math.cos((lm.lat * Math.PI) / 180) || 1;

      const p1 = [
        lm.lat + distDeg * Math.cos(bearingRad - halfAngle),
        lm.lng + (distDeg * Math.sin(bearingRad - halfAngle)) / cosLat
      ];
      const p2 = [
        lm.lat + distDeg * Math.cos(bearingRad + halfAngle),
        lm.lng + (distDeg * Math.sin(bearingRad + halfAngle)) / cosLat
      ];

      L.polygon([[lm.lat, lm.lng], p1, p2], {
        color: "#C93B2B",
        weight: 1.5,
        dashArray: "4 4",
        fillColor: "#C93B2B",
        fillOpacity: 0.16
      }).addTo(frustumLayer);

      // Center sightline
      const pMid = [
        lm.lat + distDeg * 1.12 * Math.cos(bearingRad),
        lm.lng + (distDeg * 1.12 * Math.sin(bearingRad)) / cosLat
      ];
      L.polyline([[lm.lat, lm.lng], pMid], {
        color: "#161B1D",
        weight: 1.5,
        opacity: 0.65
      }).addTo(frustumLayer);
    }

    // ==================== RENDER FUNCTIONS ====================
    function renderCityTabs() {
      const cnBtn = document.getElementById("regionCnBtn");
      const intlBtn = document.getElementById("regionIntlBtn");
      if (cnBtn && intlBtn) {
        cnBtn.className = state.region === "cn" ? "px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#161B1D] text-white transition" : "px-2.5 py-1 rounded-lg text-[11px] font-bold text-[#5A6568] hover:text-[#161B1D] transition";
        intlBtn.className = state.region === "intl" ? "px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#161B1D] text-white transition" : "px-2.5 py-1 rounded-lg text-[11px] font-bold text-[#5A6568] hover:text-[#161B1D] transition";
      }
      const container = document.getElementById("cityTabsContainer");
      const visibleCities = CITIES.filter(c => (c.region || "cn") === state.region);
      container.innerHTML = visibleCities.map(c => {
        const active = c.id === state.cityId;
        return `
          <button data-city="${c.id}" class="city-pill shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 border ${
            active
              ? "bg-[#161B1D] text-white border-[#161B1D] shadow-sm"
              : "bg-[#F6F4EF] text-[#161B1D] border-transparent hover:border-[#161B1D]/20"
          }">
            <span>${c.name}</span>
            <span class="text-[10px] font-mono-num ${active ? 'text-[#A8D5CE]' : 'text-[#5A6568]'}">${c.code}</span>
          </button>
        `;
      }).join("");
      container.querySelectorAll(".city-pill").forEach(btn => {
        btn.addEventListener("click", () => {
          const cid = btn.dataset.city;
          state.cityId = cid;
          const newCity = getCity();
          state.landmarkId = newCity.landmarks[0].id;
          state.perspectiveId = newCity.landmarks[0].view;
          state.searchQuery = "";
          document.getElementById("landmarkSearch").value = "";
          renderStudio();
          if (map) map.flyTo([newCity.landmarks[0].lat, newCity.landmarks[0].lng], 13, { duration: 0.8 });
        });
      });
    }

    function renderLandmarkList() {
      const city = getCity();
      document.getElementById("leftCityTitle").textContent = `${city.name} · 10大核心地标`;
      document.getElementById("leftCitySubtitle").textContent = city.subtitle;

      const q = state.searchQuery.trim().toLowerCase();
      const filtered = city.landmarks.filter(l =>
        !q || l.name.toLowerCase().includes(q) || l.cat.toLowerCase().includes(q) || l.anchor.toLowerCase().includes(q)
      );

      const listEl = document.getElementById("landmarkList");
      if (!filtered.length) {
        listEl.innerHTML = `<div class="p-6 text-center text-xs text-[#5A6568]">未找到匹配地标</div>`;
        return;
      }

      listEl.innerHTML = filtered.map((lm, i) => {
        const origIdx = city.landmarks.findIndex(x => x.id === lm.id) + 1;
        const active = lm.id === state.landmarkId;
        return `
          <button data-lm="${lm.id}" class="lm-item w-full text-left p-3 transition-colors flex items-start gap-2.5 ${
            active ? "bg-[#C93B2B]/8 border-l-[3px] border-[#C93B2B]" : "hover:bg-[#F6F4EF]/70 border-l-[3px] border-transparent"
          }">
            <span class="w-5 h-5 rounded-full shrink-0 mt-0.5 flex items-center justify-center text-[10px] font-mono-num font-bold ${
              active ? "bg-[#C93B2B] text-white" : "bg-[#161B1D]/8 text-[#161B1D]"
            }">${origIdx}</span>
            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-1">
                <span class="font-semibold text-xs text-[#161B1D] truncate">${lm.name}</span>
                <span class="text-[9.5px] px-1.5 py-0.5 rounded shrink-0 font-medium ${EXACT_LANDMARK_MEDIA[lm.id] ? 'bg-[#2A7F62]/12 text-[#2A7F62]' : 'bg-[#D9942A]/15 text-[#9A6314]'}">${EXACT_LANDMARK_MEDIA[lm.id] ? '✓ 已验收' : '待真图'}</span>
              </div>
              <div class="text-[10px] font-mono-num text-[#2A7F62] mt-0.5">${lm.lat.toFixed(4)}°N, ${lm.lng.toFixed(4)}°E</div>
              <p class="text-[11px] text-[#5A6568] line-clamp-1 mt-0.5">${lm.anchor}</p>
            </div>
          </button>
        `;
      }).join("");

      listEl.querySelectorAll(".lm-item").forEach(btn => {
        btn.addEventListener("click", () => {
          state.landmarkId = btn.dataset.lm;
          const lm = getLandmark();
          state.perspectiveId = lm.view;
          renderStudio();
          if (map) map.flyTo([lm.lat, lm.lng], 14, { duration: 0.7 });
        });
      });
    }

    function renderControls() {
      // Perspectives
      const pBox = document.getElementById("perspectiveButtons");
      pBox.innerHTML = PERSPECTIVES.map(p => {
        const active = p.id === state.perspectiveId;
        return `
          <button data-persp="${p.id}" class="persp-btn text-left p-2.5 rounded-xl border transition-all ${
            active
              ? "bg-[#161B1D] text-white border-[#161B1D]"
              : "bg-[#FAF9F6] text-[#161B1D] border-[#161B1D]/10 hover:border-[#161B1D]/30"
          }">
            <div class="text-xs font-bold whitespace-nowrap truncate">${p.name}</div>
            <div class="text-[10px] mt-0.5 truncate ${active ? 'text-[#A8D5CE]' : 'text-[#5A6568]'}">俯角 ${p.pitch}° · ${p.desc}</div>
          </button>
        `;
      }).join("");
      pBox.querySelectorAll(".persp-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          state.perspectiveId = btn.dataset.persp;
          renderStudio();
        });
      });

      // Styles
      const sBox = document.getElementById("styleButtons");
      sBox.innerHTML = STYLES.map(s => {
        const active = s.id === state.styleId;
        return `
          <button data-style="${s.id}" class="style-btn text-left p-2.5 rounded-xl border transition-all ${
            active
              ? "bg-[#161B1D] text-white border-[#161B1D]"
              : "bg-[#FAF9F6] text-[#161B1D] border-[#161B1D]/10 hover:border-[#161B1D]/30"
          }">
            <div class="flex items-center gap-1.5">
              <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${s.dot}"></span>
              <span class="text-xs font-bold truncate">${s.name}</span>
            </div>
            <div class="text-[10px] font-mono-num mt-0.5 truncate ${active ? 'text-white/70' : 'text-[#5A6568]'}">${s.en}</div>
          </button>
        `;
      }).join("");
      sBox.querySelectorAll(".style-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          state.styleId = btn.dataset.style;
          renderStudio();
        });
      });

      // Sliders text
      document.getElementById("azimuthVal").textContent = `${state.azimuth}° ${azimuthToDir(state.azimuth)}`;
      const densityLabels = { 1: "克制 · Minimal", 2: "均衡 · Balanced", 3: "极密 · High" };
      document.getElementById("densityVal").textContent = densityLabels[state.density];
    }

    function renderStageAndPrompt() {
      const city = getCity();
      const lm = getLandmark();
      const persp = getPerspective();
      const style = getStyle();

      // HUD
      document.getElementById("hudCityBadge").textContent = city.code;
      document.getElementById("hudLandmarkName").textContent = lm.name;
      document.getElementById("hudLandmarkTag").textContent = lm.cat;
      document.getElementById("hudCoords").textContent = `${lm.lat.toFixed(5)}°N, ${lm.lng.toFixed(5)}°E`;
      document.getElementById("hudCameraReadout").textContent = `方位 ${state.azimuth}°${azimuthToDir(state.azimuth)} / 俯角 ${persp.pitch}°`;
      document.getElementById("spatialAnchorNote").textContent = `空间锚点：${lm.anchor}`;

      // Poster preview image & style filter
      const imgEl = document.getElementById("posterImg");
      const isMicro = persp.id === "closeup" || persp.id === "oblique";
      const vis = getPerspectiveVisual(city, lm, persp);
      const qaPanel = document.getElementById("qaBlockedPanel");
      const genBtn = document.getElementById("generatePosterBtn");
      if (vis.matched && vis.src) {
        imgEl.classList.remove("hidden");
        qaPanel.classList.add("hidden");
        if (imgEl.getAttribute("src") !== vis.src) imgEl.setAttribute("src", vis.src);
        imgEl.className = `w-full h-full object-cover transition-all duration-500 ${style.css} ${vis.frameClass}`;
        if (genBtn) {
          genBtn.disabled = false;
          genBtn.className = "w-full py-3 px-4 rounded-xl bg-[#C93B2B] hover:bg-[#B03123] text-white font-bold text-sm shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2";
          genBtn.innerHTML = '<i data-lucide="sparkles" class="w-4 h-4"></i><span>一键生成地理锚定海报（已通过真图验收）</span>';
          lucide.createIcons();
        }
      } else {
        imgEl.classList.add("hidden");
        qaPanel.classList.remove("hidden");
        document.getElementById("qaKicker").textContent = `QA BLOCKED · ${city.en} · ${persp.en.toUpperCase()}`;
        document.getElementById("qaTitle").textContent = lm.name;
        document.getElementById("qaCat").textContent = `${lm.cat} · 待标准模型生成高清真图`;
        document.getElementById("qaAnchor").textContent = lm.anchor;
        document.getElementById("qaCoords").textContent = `WGS-84: ${lm.lat.toFixed(5)}°N, ${lm.lng.toFixed(5)}°E`;
        if (genBtn) {
          genBtn.disabled = true;
          genBtn.className = "w-full py-3 px-4 rounded-xl bg-[#5A6568]/40 text-[#161B1D]/60 font-bold text-xs cursor-not-allowed flex items-center justify-center gap-2";
          genBtn.innerHTML = '<span>⛔ 未通过真图验收 · 禁止交付入库</span>';
        }
      }

      document.getElementById("activeStyleBadge").textContent = style.name;
      document.getElementById("posterCaptionTitle").textContent = `${city.en} · ${lm.name}`;
      document.getElementById("posterCaptionMeta").textContent = `${lm.lat.toFixed(4)}°N ${lm.lng.toFixed(4)}°E · ${persp.en.split(" ")[0].toUpperCase()} ${persp.pitch}°`;

      // Overlays
      document.getElementById("posterIsoGrid").classList.toggle("hidden", !state.showGrid && style.id !== "blueprint");
      document.getElementById("posterRisoOverlay").classList.toggle("hidden", style.id !== "riso");
      document.getElementById("posterCyberOverlay").classList.toggle("hidden", style.id !== "cyber");

      // Compiled Geo-Grounded Prompt
      const densityPrompt = state.density === 3
        ? "high-density miniature pedestrians, tiny local buses, red lanterns, boats and lively street micro-stories"
        : state.density === 2
          ? "balanced urban street life with miniature vehicles and pedestrians"
          : "serene architectural focus with minimal figures";

      const compiled = `[GEO_LOCK] WGS84=(${lm.lat.toFixed(5)}, ${lm.lng.toFixed(5)}) | CITY=${city.en} | LANDMARK="${lm.name}"
[CAMERA]   MODE=${persp.en} | AZIMUTH=${state.azimuth}°${azimuthToDir(state.azimuth)} | PITCH=${persp.pitch}° | FOV=${persp.fov}°
[CONTROL]  OSM_3D_DEPTH=0.85 | CANNY_BUILDING=0.70 | SEMANTIC_WATER_HERITAGE=0.60
[STYLE]    ${style.token}
[FRAMING]  ${isMicro ? "FULL-BLEED ZERO-SKY 45° isometric street-level micro close-up (NO SKY visible, edge-to-edge roof tiles, crosswalks, vehicles & pedestrians)" : "Elevated architectural panorama with 15% flat celadon sky & horizon"}
[SUBJECT]  ${lm.anchor}; ${densityPrompt}; clean 3:4 poster composition, zero geographic drift.`;
      document.getElementById("compiledPromptBox").textContent = compiled;
    }

    function renderStudio() {
      renderCityTabs();
      renderLandmarkList();
      renderControls();
      renderStageAndPrompt();
      renderMapMarkers();
    }

    // ==================== RENDER DNA & ATLAS VIEWS ====================
    function renderDNAView() {
      const swGrid = document.getElementById("swatchGrid");
      swGrid.innerHTML = SWATCHES.map(sw => `
        <button data-hex="${sw.hex}" class="swatch-btn group text-left rounded-xl border border-[#161B1D]/10 overflow-hidden bg-[#FAF9F6] hover:shadow-md transition">
          <div class="h-16 w-full" style="background:${sw.hex}"></div>
          <div class="p-2.5">
            <div class="text-xs font-bold text-[#161B1D]">${sw.name}</div>
            <div class="text-[10px] font-mono-num text-[#2A7F62] group-hover:text-[#C93B2B]">${sw.hex}</div>
            <div class="text-[10px] text-[#5A6568] mt-0.5 truncate">${sw.role}</div>
          </div>
        </button>
      `).join("");
      swGrid.querySelectorAll(".swatch-btn").forEach(btn => {
        btn.addEventListener("click", () => copyText(btn.dataset.hex, `已复制色号 ${btn.dataset.hex}`));
      });

      const proofEl = document.getElementById("cityProofGallery");
      proofEl.innerHTML = CITIES.filter(c => c.poster).map(c => `
        <div data-jump-city="${c.id}" class="proof-card cursor-pointer rounded-xl border border-[#161B1D]/10 overflow-hidden bg-[#FAF9F6] hover:shadow-md transition group">
          <div class="aspect-[3/4] overflow-hidden bg-[#A8D5CE]">
            <img src="${c.poster}" alt="${c.name}" class="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
          </div>
          <div class="p-2.5">
            <div class="flex items-center justify-between">
              <span class="font-bold text-xs">${c.name}</span>
              <span class="text-[10px] font-mono-num text-[#2A7F62]">10景</span>
            </div>
            <div class="text-[10px] text-[#5A6568] truncate">${c.en}</div>
          </div>
        </div>
      `).join("");
      proofEl.querySelectorAll(".proof-card").forEach(card => {
        card.addEventListener("click", () => {
          state.cityId = card.dataset.jumpCity;
          state.landmarkId = getCity().landmarks[0].id;
          switchTab("studio");
          renderStudio();
          if (map) map.flyTo([getLandmark().lat, getLandmark().lng], 13, { duration: 0.7 });
        });
      });
    }

    function renderAtlasView() {
      const sel = document.getElementById("atlasCityFilter");
      if (sel.options.length === 1) {
        CITIES.forEach(c => {
          const opt = document.createElement("option");
          opt.value = c.id;
          opt.textContent = `${c.name} (10景)`;
          sel.appendChild(opt);
        });
      }
      updateAtlasTable();
    }

    function updateAtlasTable() {
      const filterCity = document.getElementById("atlasCityFilter").value;
      const q = document.getElementById("atlasSearchInput").value.trim().toLowerCase();
      const rows = [];
      CITIES.forEach(c => {
        if (filterCity !== "all" && c.id !== filterCity) return;
        c.landmarks.forEach(lm => {
          if (q && !(lm.name.toLowerCase().includes(q) || c.name.includes(q) || lm.cat.includes(q) || lm.anchor.includes(q))) return;
          const pName = (PERSPECTIVES.find(p => p.id === lm.view) || PERSPECTIVES[0]).name;
          rows.push(`
            <tr class="hover:bg-[#FAF9F6] transition">
              <td class="py-3 px-4 font-bold text-[#161B1D] whitespace-nowrap">${c.name}</td>
              <td class="py-3 px-4 font-semibold text-[#161B1D] whitespace-nowrap">${lm.name}</td>
              <td class="py-3 px-4 whitespace-nowrap"><span class="px-2 py-0.5 rounded bg-[#161B1D]/6 text-[#5A6568] text-[10px]">${lm.cat}</span></td>
              <td class="py-3 px-4 font-mono-num text-[#2A7F62] whitespace-nowrap">${lm.lat.toFixed(5)}°N, ${lm.lng.toFixed(5)}°E</td>
              <td class="py-3 px-4 whitespace-nowrap">${pName}</td>
              <td class="py-3 px-4 text-[#5A6568] max-w-xs truncate">${lm.anchor}</td>
              <td class="py-3 px-4 text-right whitespace-nowrap">
                <button data-cid="${c.id}" data-lid="${lm.id}" class="atlas-open-btn px-2.5 py-1 rounded-lg bg-[#161B1D] hover:bg-[#C93B2B] text-white text-[11px] font-medium transition">载入工作台</button>
              </td>
            </tr>
          `);
        });
      });

      const tbody = document.getElementById("atlasTableBody");
      tbody.innerHTML = rows.length ? rows.join("") : `<tr><td colspan="7" class="py-8 text-center text-[#5A6568]">无匹配地标记录</td></tr>`;
      tbody.querySelectorAll(".atlas-open-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          state.cityId = btn.dataset.cid;
          state.landmarkId = btn.dataset.lid;
          state.perspectiveId = getLandmark().view;
          switchTab("studio");
          renderStudio();
          setTimeout(() => {
            if (map) {
              map.invalidateSize();
              map.flyTo([getLandmark().lat, getLandmark().lng], 14, { duration: 0.7 });
            }
          }, 120);
        });
      });
    }

    // ==================== GENERATION SIMULATION & COLLECTION ====================
    function runPosterGeneration() {
      const chkVis = getPerspectiveVisual(getCity(), getLandmark(), getPerspective());
      if (!chkVis.matched || !chkVis.src) {
        showToast("⛔ 验收门禁拦截：该地标尚无真实标准位图，禁止交付！");
        return;
      }
      const overlay = document.getElementById("renderOverlay");
      const stepText = document.getElementById("renderStepText");
      const bar = document.getElementById("renderProgressBar");
      const btn = document.getElementById("generatePosterBtn");
      btn.disabled = true;
      overlay.classList.remove("hidden");

      const steps = [
        { pct: 24, text: "[1/4] 拉取 WGS-84 周边 OSM/DEM 建筑矢量..." },
        { pct: 54, text: "[2/4] 渲染 3D 等轴测白模 Depth + Canny 控制图..." },
        { pct: 82, text: `[3/4] 注入「${getStyle().name}」风格 LoRA 与矿物色板...` },
        { pct: 100, text: "[4/4] 4K 微缩细节超分与地理印章封装完成" }
      ];

      let idx = 0;
      function next() {
        if (idx >= steps.length) {
          setTimeout(() => {
            overlay.classList.add("hidden");
            btn.disabled = false;
            const city = getCity();
            const lm = getLandmark();
            const persp = getPerspective();
            const style = getStyle();
            state.collection.unshift({
              id: Date.now(),
              city: city.name,
              landmark: lm.name,
              coords: `${lm.lat.toFixed(4)}°N, ${lm.lng.toFixed(4)}°E`,
              perspective: persp.name,
              style: style.name,
              styleCss: `${style.css} ${getPerspectiveVisual(city, lm, persp).frameClass}`,
              img: getPerspectiveVisual(city, lm, persp).src || ""
            });
            document.getElementById("collectionCount").textContent = state.collection.length;
            showToast(`已生成「${city.name}·${lm.name}」(${style.name}) 并存入作品集`);
          }, 260);
          return;
        }
        stepText.textContent = steps[idx].text;
        bar.style.width = steps[idx].pct + "%";
        idx++;
        setTimeout(next, 420);
      }
      next();
    }

    function renderCollectionModal() {
      const grid = document.getElementById("collectionGrid");
      if (!state.collection.length) {
        grid.innerHTML = `<div class="col-span-full py-12 text-center text-xs text-[#5A6568]">暂无生成记录，点击工作台「一键生成地理锚定海报」即可收藏作品</div>`;
        return;
      }
      grid.innerHTML = state.collection.map(item => `
        <div class="rounded-xl border border-[#161B1D]/10 overflow-hidden bg-[#FAF9F6] flex gap-3 p-2.5 hover:border-[#C93B2B]/40 transition">
          <button data-lb-id="${item.id}" class="coll-preview-btn w-20 aspect-[3/4] rounded-lg overflow-hidden shrink-0 bg-[#A8D5CE] cursor-pointer">
            <img src="${item.img}" class="w-full h-full object-cover ${item.styleCss}" alt="${item.landmark}" />
          </button>
          <div class="min-w-0 flex-1 flex flex-col justify-between py-0.5">
            <div>
              <div class="text-xs font-bold text-[#161B1D] truncate">${item.city} · ${item.landmark}</div>
              <div class="text-[10px] font-mono-num text-[#2A7F62] mt-0.5">${item.coords}</div>
              <div class="flex flex-wrap gap-1 mt-1.5">
                <span class="text-[10px] px-1.5 py-0.5 rounded bg-[#161B1D]/8 text-[#161B1D]">${item.perspective}</span>
                <span class="text-[10px] px-1.5 py-0.5 rounded bg-[#C93B2B]/10 text-[#C93B2B]">${item.style}</span>
              </div>
            </div>
            <div class="flex items-center justify-between pt-1">
              <button data-lb-id="${item.id}" class="coll-preview-btn text-[10px] font-semibold text-[#2A4B8D] hover:underline">大图预览 / 下载</button>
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
      ["studio", "citywalk", "dna", "atlas", "arch"].forEach(id => {
        document.getElementById(`view-${id}`).classList.toggle("hidden", id !== tabId);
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
          state.landmarkId = first.landmarks[0].id;
          state.perspectiveId = first.landmarks[0].view || "macro";
          renderStudio();
          if (map) map.flyTo([first.landmarks[0].lat, first.landmarks[0].lng], 13, { duration: 0.7 });
        }
      });
      if (studioIntlBtn) studioIntlBtn.addEventListener("click", () => {
        state.region = "intl";
        const first = CITIES.find(c => c.region === "intl");
        if (first) {
          state.cityId = first.id;
          state.landmarkId = first.landmarks[0].id;
          state.perspectiveId = first.landmarks[0].view || "macro";
          renderStudio();
          if (map) map.flyTo([first.landmarks[0].lat, first.landmarks[0].lng], 13, { duration: 0.7 });
        }
      });

      // Search landmark in Studio
      document.getElementById("landmarkSearch").addEventListener("input", e => {
        state.searchQuery = e.target.value;
        renderLandmarkList();
      });

      // Sliders
      document.getElementById("azimuthSlider").addEventListener("input", e => {
        state.azimuth = Number(e.target.value);
        renderControls();
        renderStageAndPrompt();
        drawCameraFrustum();
      });
      document.getElementById("densitySlider").addEventListener("input", e => {
        state.density = Number(e.target.value);
        renderControls();
        renderStageAndPrompt();
      });

      // Basemap & Grid toggles
      document.getElementById("toggleBasemapBtn").addEventListener("click", () => {
        if (!map) return;
        if (state.basemap === "light") {
          map.removeLayer(tileLayerLight);
          tileLayerSat.addTo(map);
          state.basemap = "satellite";
          document.getElementById("basemapLabel").textContent = "GIS灰图";
        } else {
          map.removeLayer(tileLayerSat);
          tileLayerLight.addTo(map);
          state.basemap = "light";
          document.getElementById("basemapLabel").textContent = "卫星影像";
        }
      });

      document.getElementById("toggleGridBtn").addEventListener("click", () => {
        state.showGrid = !state.showGrid;
        renderStageAndPrompt();
        showToast(state.showGrid ? "已开启 GIS 轴测白模网格叠层" : "已关闭网格叠层");
      });

      // Copy prompt
      document.getElementById("copyPromptBtn").addEventListener("click", () => {
        copyText(document.getElementById("compiledPromptBox").textContent, "已复制地理锚定 Prompt 指令");
      });

      // Generate Poster
      document.getElementById("generatePosterBtn").addEventListener("click", runPosterGeneration);

      // Atlas filters
      document.getElementById("atlasCityFilter").addEventListener("change", updateAtlasTable);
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

      // Initial render
      renderStudio();
      renderDNAView();
      renderAtlasView();
      initMap();
      bindPaperCutInteractions();
      switchTab("citywalk");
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

    function getCwCity() { return CITIES.find(c => c.id === cwState.cityId) || CITIES[0]; }
    function getCwSeason() { return SEASONS.find(s => s.id === cwState.seasonId) || SEASONS[0]; }
    function getCwRoutes() { return (CITYWALK_BANK[cwState.cityId] || CITYWALK_BANK.beijing)[cwState.seasonId] || []; }
    function getCwRoute() { return getCwRoutes()[cwState.routeIdx] || getCwRoutes()[0]; }
    function getCwStyle() { return CW_STYLES.find(s => s.id === cwState.styleId) || CW_STYLES[0]; }

    // STRICT CITY-LOCKED ARTWORK RESOLVER: NEVER shows another city's image!
    function resolveCitywalkArtwork(city, style) {
      if (style.exactCityId === city.id && style.exactArt) {
        return { src: style.exactArt, css: "", isExactRef: true };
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

    function initCwMap() {
      if (cwMap) return;
      const city = getCwCity();
      cwMap = L.map("cwRouteMap", { zoomControl: true, attributionControl: false }).setView(city.center, city.zoom);
      L.tileLayer("https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", { maxZoom: 18 }).addTo(cwMap);
      cwRouteLayer = L.layerGroup().addTo(cwMap);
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

      document.getElementById("cwStopsList").innerHTML = stopsObjs.map((lm, idx) => `
        <div class="flex items-start gap-2.5 p-2 rounded-xl bg-[#FAF9F6] border border-[#161B1D]/6">
          <span class="w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-[10px] font-bold text-white mt-0.5" style="background:${idx===0?'#C93B2B':(idx===1?'#D9942A':'#2A7F62')}">${idx + 1}</span>
          <div class="min-w-0 flex-1">
            <div class="flex items-center justify-between gap-2">
              <div class="text-xs font-bold text-[#161B1D] truncate">${lm.name} <span class="text-[10px] font-normal text-[#5A6568]">· ${lm.cat}</span></div>
              <a href="${getVerifyMapUrl(city, lm)}" target="_blank" rel="noopener noreferrer" class="text-[10px] text-[#2A4B8D] hover:underline whitespace-nowrap shrink-0">查验 ↗</a>
            </div>
            <div class="text-[10px] font-mono-num text-[#2A7F62]">${fmtCoord(lm.lat, lm.lng, 4, city.region)}</div>
            <div class="text-[10.5px] text-[#5A6568] mt-0.5 line-clamp-1">${lm.anchor}</div>
          </div>
        </div>`).join("");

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
      const matchBadge = artCheck.isExactRef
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
        state.collection.unshift({
          id: Date.now(),
          city: `${city.name}·${season.short}`,
          landmark: route.title,
          coords: fmtCoord(firstLm.lat, firstLm.lng, 4, city.region),
          perspective: `${route.dist} · ${cwState.motionMode === 'dynamic' ? '动态海报' : '静态海报'}`,
          style: style.name,
          styleCss: resolved.css,
          img: resolved.src || ""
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

      // Tencent Map & Geo-Audit Modals
      const tModal = document.getElementById("tencentModal");
      const aModal = document.getElementById("auditModal");
      document.getElementById("openTencentBtn").addEventListener("click", () => {
        document.getElementById("tencentKeyInput").value = tencentMapKey;
        updateTencentSnippet();
        tModal.classList.remove("hidden");
      });
      document.getElementById("closeTencentBtn").addEventListener("click", () => tModal.classList.add("hidden"));
      tModal.addEventListener("click", e => { if (e.target === tModal) tModal.classList.add("hidden"); });

      document.getElementById("openAuditBtn").addEventListener("click", () => aModal.classList.remove("hidden"));
      document.getElementById("closeAuditBtn").addEventListener("click", () => aModal.classList.add("hidden"));
      aModal.addEventListener("click", e => { if (e.target === aModal) aModal.classList.add("hidden"); });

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

  
