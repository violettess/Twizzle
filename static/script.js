import { Client, handle_file } from "https://cdn.jsdelivr.net/npm/@gradio/client/dist/index.min.js";

const HF_SPACE_ID = "WilliamJovaski/Twizzle";
const SAMPLE_VIDEO_URL = "/static/contoh.mp4";
const ELEMENTS_DATA_URL = "/static/elements.json";
const SKATERS_DATA_URL = "/static/skaters.json";

const GRADIO_MODE_LABELS = {
  fast: "Fast (X3D, cepat)",
  accurate: "Accurate (Fused X3D + R(2+1)D, lebih akurat, lebih lambat)",
};

const DISPLAY_NAME_MAP = {
  Toeloop: "Toe Loop",
  Salchow: "Salchow",
  Flip: "Flip",
  Loop: "Loop",
  Lutz: "Lutz",
  Axel: "Axel",
  CamelSpin: "Camel Spin",
  SitSpin: "Sit Spin",
  UprightSpin: "Upright Spin",
  NoBasic: "Non-Basic Spin",
  Sequence: "Step Sequence",
};

function formatElementDisplayName(rawName) {
  return DISPLAY_NAME_MAP[rawName] || rawName;
}

const ELEMENT_GROUPS = [
  {
    key: "Toe Jump",
    title: "Toe Jumps",
    definition: "Takeoff is assisted by tapping the pointed front tip (toe pick) of the blade into the ice.",
  },
  {
    key: "Edge Jump",
    title: "Edge Jumps",
    definition: "Takeoff launches smoothly from a curved edge of the blade without tapping the toe pick.",
  },
  {
    key: "Spin & Sequence",
    title: "Spins & Footwork",
    definition: "Centered one-foot rotations and gliding step sequences across the rink.",
  },
];

document.addEventListener("DOMContentLoaded", () => {
  // =========================================================================
  // REUSABLE COMPONENT: SectionEyebrow (props: number, text)
  // =========================================================================
  function SectionEyebrow({ number, text }) {
    const row = document.createElement("div");
    row.className = "section-eyebrow-row";

    const numEl = document.createElement("span");
    numEl.className = "section-eyebrow-num";
    numEl.textContent = String(number || "").replace(/^\/\s*/, "").trim();

    const divider = document.createElement("span");
    divider.className = "section-eyebrow-divider";
    divider.setAttribute("aria-hidden", "true");

    const textEl = document.createElement("span");
    textEl.className = "section-eyebrow-text";
    textEl.textContent = text || "";

    const bar = document.createElement("span");
    bar.className = "section-eyebrow-bar";
    bar.setAttribute("aria-hidden", "true");

    row.appendChild(numEl);
    row.appendChild(divider);
    row.appendChild(textEl);

    const frag = document.createDocumentFragment();
    frag.appendChild(row);
    frag.appendChild(bar);
    return frag;
  }

  document.querySelectorAll(".section-eyebrow[data-eyebrow-num]").forEach((el) => {
    el.replaceChildren(
      SectionEyebrow({
        number: el.dataset.eyebrowNum,
        text: el.dataset.eyebrowText,
      })
    );
  });

  // =========================================================================
  // SEGMENTED CONTROL: one sliding indicator per track
  // =========================================================================
  const reduceMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  function moveSegIndicator(track, btn) {
    if (!track || !btn) return;
    const indicator = track.querySelector(".seg-indicator");
    if (!indicator) return;
    indicator.style.width = `${btn.offsetWidth}px`;
    indicator.style.transform = `translateX(${btn.offsetLeft}px)`;
    indicator.classList.add("is-ready");
  }

  // Used on first paint and on resize, so the pill jumps instead of sliding
  function placeSegIndicatorInstantly(track, btn) {
    if (!track) return;
    track.classList.add("seg-no-anim");
    moveSegIndicator(track, btn);
    void track.offsetWidth;
    requestAnimationFrame(() => track.classList.remove("seg-no-anim"));
  }

  // =========================================================================
  // SECTION NAV (header segmented control / mobile bottom tab bar)
  // =========================================================================
  const sectionNavTrack = document.getElementById("sectionNavTrack");
  const sectionNavButtons = sectionNavTrack
    ? Array.from(sectionNavTrack.querySelectorAll(".seg-btn[data-section]"))
    : [];
  const navSections = sectionNavButtons
    .map((btn) => document.getElementById(btn.dataset.section))
    .filter(Boolean);
  let activeSectionId = null;
  let navLockUntil = 0;

  function keepNavButtonInView(btn) {
    if (!sectionNavTrack || sectionNavTrack.scrollWidth <= sectionNavTrack.clientWidth) return;
    const target = btn.offsetLeft - (sectionNavTrack.clientWidth - btn.offsetWidth) / 2;
    sectionNavTrack.scrollTo({ left: target, behavior: reduceMotionQuery.matches ? "instant" : "smooth" });
  }

  function setActiveSection(id, { instant = false } = {}) {
    const btn = sectionNavButtons.find((b) => b.dataset.section === id);
    if (!btn) return;
    activeSectionId = id;
    sectionNavButtons.forEach((b) => {
      if (b === btn) b.setAttribute("aria-current", "true");
      else b.removeAttribute("aria-current");
    });
    if (instant) placeSegIndicatorInstantly(sectionNavTrack, btn);
    else moveSegIndicator(sectionNavTrack, btn);
    keepNavButtonInView(btn);
  }

  function scrollToSection(id) {
    const el = document.getElementById(id);
    if (!el) return;
    const header = document.querySelector(".navbar");
    const headerH = header ? header.offsetHeight : 0;
    const top = id === "home" ? 0 : el.getBoundingClientRect().top + window.scrollY - headerH;
    window.scrollTo({ top, behavior: reduceMotionQuery.matches ? "instant" : "smooth" });
  }

  sectionNavButtons.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      const id = btn.dataset.section;
      // Ignore observer updates while the smooth scroll passes other sections
      navLockUntil = Date.now() + 1200;
      setActiveSection(id);
      scrollToSection(id);
      history.replaceState(null, "", `#${id}`);
    });
  });

  window.addEventListener("scrollend", () => {
    navLockUntil = 0;
  });

  if ("IntersectionObserver" in window && navSections.length > 0) {
    // A thin band across the middle of the viewport decides which section is "current"
    const navObserver = new IntersectionObserver(
      (entries) => {
        if (Date.now() < navLockUntil) return;
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.target.id !== activeSectionId) {
            setActiveSection(entry.target.id);
          }
        });
      },
      { rootMargin: "-45% 0px -54% 0px", threshold: 0 }
    );
    navSections.forEach((sec) => navObserver.observe(sec));
  }

  const initialHash = window.location.hash.replace("#", "");
  setActiveSection(navSections.some((s) => s.id === initialHash) ? initialHash : "home", { instant: true });

  window.addEventListener("resize", () => {
    const btn = sectionNavButtons.find((b) => b.dataset.section === activeSectionId);
    placeSegIndicatorInstantly(sectionNavTrack, btn);
  });

  // Label widths change once the web fonts load: re-measure the pills
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      const btn = sectionNavButtons.find((b) => b.dataset.section === activeSectionId);
      placeSegIndicatorInstantly(sectionNavTrack, btn);
      window.dispatchEvent(new Event("resize"));
    });
  }

  // =========================================================================
  // 0. HERO CHOREOGRAPHY
  // =========================================================================
  const heroStage = document.querySelector(".hero-stage");

  let animTimers = [];

  function clearAnimTimers() {
    animTimers.forEach((t) => clearTimeout(t));
    animTimers = [];
  }

  // Skater, "A" backdrop and annotations keep their original entrance.
  // The headline column animates on its own (CSS) and is visible right away.
  function runHeroChoreography() {
    if (!heroStage) return;
    clearAnimTimers();

    heroStage.classList.remove("stage-enter", "stage-color", "stage-figures", "stage-float");
    void heroStage.offsetWidth;

    animTimers.push(
      setTimeout(() => {
        heroStage.classList.add("stage-enter", "stage-color");
      }, 60)
    );

    animTimers.push(
      setTimeout(() => {
        heroStage.classList.add("stage-figures");
      }, 1500)
    );

    animTimers.push(
      setTimeout(() => {
        heroStage.classList.add("stage-float");
      }, 2600)
    );
  }

  runHeroChoreography();

  // Block reveal of the arena photo: cover tiles fade out in random order,
  // then the overlay is removed from the DOM. Runs once, after the photo is loaded.
  const HERO_BG_URL = "/static/hero_bg.png";
  const heroReveal = document.getElementById("heroReveal");

  function runHeroBlockReveal() {
    if (!heroReveal) return;
    // Slow image load: the CSS fail-safe has already faded the cover, so skip the reveal
    if (reduceMotionQuery.matches || performance.now() > 3400) {
      heroReveal.remove();
      return;
    }

    const isSmall = window.matchMedia("(max-width: 767.98px)").matches;
    const cols = isSmall ? 3 : 6;
    const rows = 4; // 6 x 4 = 24 tiles on desktop, 3 x 4 = 12 on mobile
    const frag = document.createDocumentFragment();
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const tile = document.createElement("span");
        tile.className = "hero-reveal-tile";
        // 1px overlap on every side so neighbouring tiles never leave a seam
        tile.style.left = `calc(${(c * 100) / cols}% - 1px)`;
        tile.style.top = `calc(${(r * 100) / rows}% - 1px)`;
        tile.style.width = `calc(${100 / cols}% + 2px)`;
        tile.style.height = `calc(${100 / rows}% + 2px)`;
        tile.style.transitionDelay = `${(Math.random() * 1.2).toFixed(2)}s`;
        frag.appendChild(tile);
      }
    }
    heroReveal.appendChild(frag);
    heroReveal.classList.add("has-tiles");
    heroReveal.style.animation = "none"; // script is running: CSS fail-safe not needed

    void heroReveal.offsetWidth;
    requestAnimationFrame(() => heroReveal.classList.add("is-revealing"));
    // Longest tile = 1.2s delay + 0.5s fade
    setTimeout(() => heroReveal.remove(), 1800);
  }

  if (heroReveal) {
    const heroImg = new Image();
    let revealStarted = false;
    const startReveal = () => {
      if (revealStarted) return;
      revealStarted = true;
      runHeroBlockReveal();
    };
    heroImg.onload = () => {
      if (heroImg.decode) heroImg.decode().then(startReveal, startReveal);
      else startReveal();
    };
    heroImg.onerror = startReveal;
    heroImg.src = HERO_BG_URL;
    if (heroImg.complete && heroImg.naturalWidth) startReveal();
  }

  // Smooth Lazy Scroll-Reveal for Sections 01-06
  const revealSections = document.querySelectorAll(".light-surface-root .editorial-section");
  if ("IntersectionObserver" in window && revealSections.length > 0) {
    const secObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -60px 0px", threshold: 0.04 }
    );
    revealSections.forEach((sec) => secObserver.observe(sec));
  } else {
    revealSections.forEach((sec) => sec.classList.add("is-visible"));
  }

  // =========================================================================
  // 1. SECTION 01: ELEMENT RECOGNITION (Grouped Toe Jump vs Edge Jump Cards)
  // =========================================================================
  const elementsTabList = document.getElementById("elementsTabList");
  const elementPreviewVideo = document.getElementById("elementPreviewVideo");
  const elementDiagramOverlay = document.getElementById("elementDiagramOverlay");
  const elPreviewVideoTitle = document.getElementById("elPreviewVideoTitle");
  const elPreviewIndex = document.getElementById("elPreviewIndex");
  const elPreviewCategory = document.getElementById("elPreviewCategory");
  const elPreviewCode = document.getElementById("elPreviewCode");
  const elPreviewName = document.getElementById("elPreviewName");
  const elPreviewDifficulty = document.getElementById("elPreviewDifficulty");
  const elPreviewSummary = document.getElementById("elPreviewSummary");
  const elPreviewTakeoff = document.getElementById("elPreviewTakeoff");
  const elPreviewLanding = document.getElementById("elPreviewLanding");
  const elPreviewCue = document.getElementById("elPreviewCue");

  let elementsList = [];
  let activeElementIdx = 0;
  let previewVideoLoaded = false;

  const elementsSection = document.getElementById("elements");
  if ("IntersectionObserver" in window && elementsSection) {
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && !previewVideoLoaded && elementsList.length > 0) {
            previewVideoLoaded = true;
            const item = elementsList[activeElementIdx];
            if (item && item.previewVideo) {
              elementPreviewVideo.src = item.previewVideo;
              elementPreviewVideo.play().catch(() => {});
            }
          }
        });
      },
      { rootMargin: "160px" }
    );
    obs.observe(elementsSection);
  }

  function buildDiagramSvg(item) {
    const cat = item.category || "";
    if (cat.includes("Jump")) {
      return `
        <svg viewBox="0 0 520 190" fill="none" xmlns="http://www.w3.org/2000/svg">
          <line x1="24" y1="152" x2="496" y2="152" stroke="rgba(248,250,252,0.34)" stroke-width="1.5"/>
          <path d="M 42 152 C 105 152, 135 144, 175 132" stroke="#CBD5E1" stroke-width="2" stroke-dasharray="5 5"/>
          <path d="M 175 132 C 230 34, 310 34, 365 132" stroke="#38BDF8" stroke-width="3.2"/>
          <path d="M 365 132 C 400 148, 440 152, 480 152" stroke="#F8FAFC" stroke-width="2.4"/>
          <circle cx="175" cy="132" r="5.5" fill="#FF9500"/>
          <circle cx="270" cy="56" r="5.5" fill="#38BDF8"/>
          <circle cx="365" cy="132" r="5.5" fill="#22C55E"/>
          <text x="122" y="176" fill="#F8FAFC" font-size="14" font-weight="700" font-family="Plus Jakarta Sans, Inter, sans-serif">Takeoff</text>
          <text x="270" y="34" text-anchor="middle" fill="#FFFFFF" font-size="15" font-weight="700" font-family="Plus Jakarta Sans, Inter, sans-serif">${escapeHtml(item.name)}</text>
          <text x="344" y="176" fill="#F8FAFC" font-size="14" font-weight="700" font-family="Plus Jakarta Sans, Inter, sans-serif">Landing</text>
        </svg>
      `;
    }
    if (cat === "Spin") {
      return `
        <svg viewBox="0 0 520 190" fill="none" xmlns="http://www.w3.org/2000/svg">
          <line x1="260" y1="26" x2="260" y2="168" stroke="rgba(248,250,252,0.34)" stroke-width="1.5" stroke-dasharray="4 4"/>
          <ellipse cx="260" cy="98" rx="92" ry="26" stroke="#38BDF8" stroke-width="2.8"/>
          <ellipse cx="260" cy="132" rx="58" ry="16" stroke="#FF9500" stroke-width="2.2" stroke-dasharray="6 4"/>
          <circle cx="260" cy="98" r="5.5" fill="#22C55E"/>
          <text x="276" y="42" fill="#FFFFFF" font-size="15" font-weight="700" font-family="Plus Jakarta Sans, Inter, sans-serif">${escapeHtml(item.name)}</text>
          <text x="364" y="103" fill="#F8FAFC" font-size="14" font-weight="700" font-family="Plus Jakarta Sans, Inter, sans-serif">Centered Spin</text>
        </svg>
      `;
    }
    return `
      <svg viewBox="0 0 520 190" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="34" y="40" width="452" height="118" rx="59" stroke="rgba(248,250,252,0.32)" stroke-width="1.5"/>
        <path d="M 70 99 C 135 42, 195 156, 260 99 C 325 42, 385 156, 450 99" stroke="#38BDF8" stroke-width="3" stroke-dasharray="7 5"/>
        <circle cx="165" cy="99" r="5" fill="#FF9500"/>
        <circle cx="355" cy="99" r="5" fill="#22C55E"/>
        <text x="260" y="26" text-anchor="middle" fill="#FFFFFF" font-size="15" font-weight="700" font-family="Plus Jakarta Sans, Inter, sans-serif">Across-the-Rink Footwork</text>
      </svg>
    `;
  }

  function selectElement(idx) {
    if (!elementsList[idx]) return;
    activeElementIdx = idx;
    const item = elementsList[idx];

    const buttons = elementsTabList.querySelectorAll(".element-pill-btn");
    buttons.forEach((btn) => {
      const btnIdx = Number(btn.dataset.elementIdx);
      btn.setAttribute("aria-selected", btnIdx === idx ? "true" : "false");
    });

    if (elPreviewVideoTitle) {
      elPreviewVideoTitle.textContent = `Movement Preview: ${item.name}`;
    }
    elPreviewIndex.textContent = `${item.index} / ${String(elementsList.length).padStart(2, "0")}`;
    elPreviewCategory.textContent = item.category;
    elPreviewCode.textContent = `Code: ${item.code}`;
    elPreviewName.textContent = item.name;
    elPreviewDifficulty.textContent = item.difficulty;
    elPreviewSummary.textContent = item.summary;
    elPreviewTakeoff.textContent = item.takeoffEdge;
    elPreviewLanding.textContent = item.landingEdge;
    elPreviewCue.textContent = item.keyCue;
    elementDiagramOverlay.innerHTML = buildDiagramSvg(item);

    if (previewVideoLoaded && item.previewVideo) {
      if (elementPreviewVideo.getAttribute("src") !== item.previewVideo) {
        elementPreviewVideo.src = item.previewVideo;
      }
      elementPreviewVideo.play().catch(() => {});
    }
  }

  async function initElementsExplorer() {
    try {
      const res = await fetch(ELEMENTS_DATA_URL, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load elements.json");
      elementsList = await res.json();

      elementsTabList.innerHTML = "";

      ELEMENT_GROUPS.forEach((grp) => {
        const groupItems = elementsList
          .map((item, idx) => ({ item, idx }))
          .filter(({ item }) => (item.group || item.category) === grp.key);

        if (groupItems.length === 0) return;

        const groupCard = document.createElement("div");
        groupCard.className = "ui-card ui-card-glass element-group-card";
        groupCard.innerHTML = `
          <div class="element-group-head">
            <h3>${escapeHtml(grp.title)}</h3>
            <p>${escapeHtml(grp.definition)}</p>
          </div>
          <div class="element-group-chips"></div>
        `;

        const chipsWrap = groupCard.querySelector(".element-group-chips");
        groupItems.forEach(({ item, idx }) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "element-pill-btn";
          btn.dataset.elementIdx = String(idx);
          btn.setAttribute("role", "tab");
          btn.setAttribute("aria-selected", idx === 0 ? "true" : "false");
          btn.innerHTML = `
            <span class="pill-el-name">${escapeHtml(item.name)}</span>
            <span class="pill-el-code">${escapeHtml(item.code)}</span>
          `;
          btn.addEventListener("click", () => selectElement(idx));
          chipsWrap.appendChild(btn);
        });

        elementsTabList.appendChild(groupCard);
      });

      selectElement(0);
    } catch (err) {
      elPreviewSummary.textContent = "Unable to load static/elements.json.";
    }
  }

  initElementsExplorer();

  // =========================================================================
  // 2. SECTION 02: VIDEO ANALYSIS (Connected to HF Space — Backend Logic Unchanged)
  // =========================================================================
  const dropZone = document.getElementById("dropZone");
  const dropPrompt = document.getElementById("dropPrompt");
  const videoInput = document.getElementById("videoInput");
  const videoPreviewWrap = document.getElementById("videoPreviewWrap");
  const videoPreview = document.getElementById("videoPreview");
  const uploadedVideoTitle = document.getElementById("uploadedVideoTitle");
  const clearVideoBtn = document.getElementById("clearVideoBtn");
  const loadSampleBtn = document.getElementById("loadSampleBtn");
  const classifyBtn = document.getElementById("classifyBtn");
  const classifyBtnText = document.getElementById("classifyBtnText");
  const errorBox = document.getElementById("errorBox");

  const modeFastCard = document.getElementById("modeFastCard");
  const modeAccurateCard = document.getElementById("modeAccurateCard");
  const modeRadios = document.querySelectorAll('input[name="mode"]');

  const metaBadge = document.getElementById("metaBadge");
  const emptyState = document.getElementById("emptyState");
  const resultsContent = document.getElementById("resultsContent");
  const topClassName = document.getElementById("topClassName");
  const topClassCategory = document.getElementById("topClassCategory");
  const topConfidence = document.getElementById("topConfidence");
  const top3Bars = document.getElementById("top3Bars");
  const allClassesBody = document.getElementById("allClassesBody");
  const framesSection = document.getElementById("framesSection");
  const framesGallery = document.getElementById("framesGallery");

  let selectedFile = null;
  let usingSampleVideo = false;
  let gradioClientPromise = null;

  function getGradioClient() {
    if (!gradioClientPromise) {
      gradioClientPromise = Client.connect(HF_SPACE_ID).catch((err) => {
        gradioClientPromise = null;
        throw err;
      });
    }
    return gradioClientPromise;
  }

  const TOE_JUMPS = new Set(["Toeloop", "Flip", "Lutz"]);
  const EDGE_JUMPS = new Set(["Salchow", "Loop", "Axel"]);
  const SPINS = new Set(["CamelSpin", "SitSpin", "UprightSpin", "NoBasic"]);

  function getElementCategory(name) {
    if (TOE_JUMPS.has(name)) return "Toe Jump";
    if (EDGE_JUMPS.has(name)) return "Edge Jump";
    if (SPINS.has(name)) return "Spin";
    return "Step Sequence";
  }

  function showError(msg) {
    if (!msg) {
      errorBox.classList.add("hidden");
      errorBox.textContent = "";
      return;
    }
    errorBox.textContent = msg;
    errorBox.classList.remove("hidden");
  }

  function setVideoPreviewFromFile(file) {
    selectedFile = file;
    usingSampleVideo = false;
    showError("");
    const url = URL.createObjectURL(file);
    videoPreview.src = url;
    if (uploadedVideoTitle) {
      uploadedVideoTitle.textContent = `Uploaded Clip: ${file.name}`;
    }
    dropPrompt.classList.add("hidden");
    videoPreviewWrap.classList.remove("hidden");
  }

  dropPrompt.addEventListener("click", () => videoInput.click());
  dropPrompt.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      videoInput.click();
    }
  });

  videoInput.addEventListener("change", (e) => {
    if (e.target.files && e.target.files[0]) {
      setVideoPreviewFromFile(e.target.files[0]);
    }
  });

  dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("dragover");
  });

  dropZone.addEventListener("dragleave", () => {
    dropZone.classList.remove("dragover");
  });

  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("dragover");
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setVideoPreviewFromFile(e.dataTransfer.files[0]);
    }
  });

  clearVideoBtn.addEventListener("click", () => {
    selectedFile = null;
    usingSampleVideo = false;
    videoInput.value = "";
    videoPreview.pause();
    videoPreview.removeAttribute("src");
    if (uploadedVideoTitle) {
      uploadedVideoTitle.textContent = "Skating Clip Preview";
    }
    videoPreviewWrap.classList.add("hidden");
    dropPrompt.classList.remove("hidden");
    showError("");
  });

  loadSampleBtn.addEventListener("click", () => {
    selectedFile = null;
    usingSampleVideo = true;
    showError("");
    videoPreview.src = SAMPLE_VIDEO_URL;
    if (uploadedVideoTitle) {
      uploadedVideoTitle.textContent = "Sample Clip: Sit Spin Demo";
    }
    dropPrompt.classList.add("hidden");
    videoPreviewWrap.classList.remove("hidden");
  });

  const modeSegTrack = document.getElementById("modeSegTrack");
  const modeDesc = document.getElementById("modeDesc");
  const MODE_DESCRIPTIONS = {
    fast: {
      tag: "Fast Preview:",
      text: "Uses our lightweight motion model for instant results—great for spins and quick checks.",
    },
    accurate: {
      tag: "Best for Jumps:",
      text: "Combines both AI models together to verify subtle blade takeoffs and jump timing.",
    },
  };

  function syncModeSegment() {
    const checked = document.querySelector('input[name="mode"]:checked');
    const activeCard = checked && checked.value === "accurate" ? modeAccurateCard : modeFastCard;
    moveSegIndicator(modeSegTrack, activeCard);
    const info = MODE_DESCRIPTIONS[checked ? checked.value : "fast"];
    if (modeDesc && info) {
      modeDesc.querySelector(".mode-desc-tag").textContent = info.tag;
      modeDesc.querySelector(".mode-desc-text").textContent = info.text;
    }
  }

  modeRadios.forEach((radio) => {
    radio.addEventListener("change", () => {
      if (radio.value === "fast") {
        modeFastCard.classList.add("selected");
        modeAccurateCard.classList.remove("selected");
      } else {
        modeAccurateCard.classList.add("selected");
        modeFastCard.classList.remove("selected");
      }
      syncModeSegment();
    });
  });

  placeSegIndicatorInstantly(modeSegTrack, modeFastCard);
  window.addEventListener("resize", () => {
    const checked = document.querySelector('input[name="mode"]:checked');
    const activeCard = checked && checked.value === "accurate" ? modeAccurateCard : modeFastCard;
    placeSegIndicatorInstantly(modeSegTrack, activeCard);
  });

  function parseGradioResult(resultData) {
    const [, top3Obj, tableObj, galleryArr, infoText] = resultData || [];

    const exactPctMap = {};
    if (top3Obj && Array.isArray(top3Obj.confidences)) {
      top3Obj.confidences.forEach((item) => {
        if (item && item.label != null && typeof item.confidence === "number") {
          exactPctMap[item.label] = item.confidence * 100.0;
        }
      });
    }

    const rows = tableObj && Array.isArray(tableObj.data) ? tableObj.data : [];
    const predictions = rows.map((row, idx) => {
      const rank = row[0] ?? idx + 1;
      const name = String(row[1] ?? "");
      const rawPct = parseFloat(String(row[2] ?? "0").replace("%", "").trim()) || 0;
      const pct = exactPctMap[name] !== undefined ? exactPctMap[name] : rawPct;
      return { rank, name, pct };
    });

    let elapsed_s = "—";
    let duration_s = "—";
    if (typeof infoText === "string") {
      const m = infoText.match(/inferensi:\s*([\d.]+).*?Durasi video:\s*([\d.]+)/i);
      if (m) {
        elapsed_s = m[1];
        duration_s = m[2];
      }
    }

    const frameUrls = Array.isArray(galleryArr)
      ? galleryArr
          .map((item) => item?.image?.url || item?.url || (typeof item === "string" ? item : null))
          .filter(Boolean)
      : [];

    return {
      predictions,
      elapsed_s,
      duration_s,
      frameUrls,
    };
  }

  classifyBtn.addEventListener("click", async () => {
    showError("");
    if (!selectedFile && !usingSampleVideo) {
      showError("Please upload a skating clip first or click 'Try Sample Video'.");
      return;
    }

    const mode = document.querySelector('input[name="mode"]:checked').value;
    const modeLabel = GRADIO_MODE_LABELS[mode] || GRADIO_MODE_LABELS.fast;

    classifyBtn.disabled = true;
    classifyBtnText.textContent = "Connecting to Analysis Service...";
    metaBadge.textContent = "Connecting...";

    try {
      let videoBlob = selectedFile;
      if (usingSampleVideo) {
        const sampleRes = await fetch(SAMPLE_VIDEO_URL);
        if (!sampleRes.ok) {
          throw new Error("Unable to load sample video (contoh.mp4).");
        }
        const blob = await sampleRes.blob();
        videoBlob = new File([blob], "contoh.mp4", { type: "video/mp4" });
      }

      const client = await getGradioClient();
      classifyBtnText.textContent = "Analyzing Video Movements...";
      metaBadge.textContent = "Analyzing clip...";

      const result = await client.predict("/classify", [
        handle_file(videoBlob),
        modeLabel,
      ]);

      const parsed = parseGradioResult(result.data);
      if (!parsed.predictions || parsed.predictions.length === 0) {
        throw new Error("Received an empty prediction response from the analysis service.");
      }

      renderResults(parsed);
    } catch (err) {
      const msg = err?.message || String(err) || "An error occurred while analyzing the video.";
      showError(msg);
      metaBadge.textContent = "Analysis failed";
    } finally {
      classifyBtn.disabled = false;
      classifyBtnText.textContent = "Analyze Skating Video";
    }
  });

  function renderResults(data) {
    emptyState.classList.add("hidden");
    resultsContent.classList.remove("hidden");

    const top = data.predictions[0];
    topClassName.textContent = formatElementDisplayName(top.name);
    topClassCategory.textContent = getElementCategory(top.name);
    topConfidence.textContent = `${top.pct.toFixed(1)}%`;

    metaBadge.textContent = `Completed in ${data.elapsed_s}s • Clip: ${data.duration_s}s`;

    top3Bars.innerHTML = "";
    data.predictions.slice(0, 3).forEach((item, idx) => {
      const displayName = formatElementDisplayName(item.name);
      const row = document.createElement("div");
      row.className = "prob-row";
      row.innerHTML = `
        <div class="prob-row-top">
          <span>#${idx + 1} ${escapeHtml(displayName)}</span>
          <span>${item.pct.toFixed(1)}%</span>
        </div>
        <div class="prob-bar-track">
          <div class="prob-bar-fill" style="width: ${Math.max(item.pct, 1.5)}%"></div>
        </div>
      `;
      top3Bars.appendChild(row);
    });

    allClassesBody.innerHTML = "";
    data.predictions.forEach((item, idx) => {
      const displayName = formatElementDisplayName(item.name);
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${idx + 1}</td>
        <td><strong>${escapeHtml(displayName)}</strong></td>
        <td>${escapeHtml(getElementCategory(item.name))}</td>
        <td>${item.pct.toFixed(1)}%</td>
      `;
      allClassesBody.appendChild(tr);
    });

    if (data.frameUrls && data.frameUrls.length > 0) {
      framesSection.classList.remove("hidden");
      framesGallery.innerHTML = "";
      data.frameUrls.forEach((url, i) => {
        const div = document.createElement("div");
        div.className = "frame-item";
        div.innerHTML = `
          <img src="${url}" alt="Video snapshot ${i + 1} of 16" loading="lazy" />
          <span class="frame-idx">${i + 1}</span>
        `;
        framesGallery.appendChild(div);
      });
    } else if (data.frames_b64 && data.frames_b64.length > 0) {
      framesSection.classList.remove("hidden");
      framesGallery.innerHTML = "";
      data.frames_b64.forEach((b64, i) => {
        const div = document.createElement("div");
        div.className = "frame-item";
        div.innerHTML = `
          <img src="data:image/jpeg;base64,${b64}" alt="Video snapshot ${i + 1} of 16" loading="lazy" />
          <span class="frame-idx">${i + 1}</span>
        `;
        framesGallery.appendChild(div);
      });
    }
  }

  // =========================================================================
  // 3. SECTION 03: ATHLETE GALLERY & PROFILE (Full Name + Flag, Fixed Bio, Single Video)
  // =========================================================================
  const skaterSearchInput = document.getElementById("skaterSearchInput");
  const disciplineFilter = document.getElementById("disciplineFilter");
  const countryFilter = document.getElementById("countryFilter");
  const resetSkaterFiltersBtn = document.getElementById("resetSkaterFiltersBtn");

  const skaterStripCount = document.getElementById("skaterStripCount");
  const stripPrevBtn = document.getElementById("stripPrevBtn");
  const stripNextBtn = document.getElementById("stripNextBtn");
  const skaterStripStage = document.querySelector(".skater-strip-stage");
  const skaterStripTrack = document.getElementById("skaterStripTrack");
  const skaterStripEmpty = document.getElementById("skaterStripEmpty");

  const skaterDetailPanel = document.getElementById("skaterDetailPanel");
  const detailCountryBadge = document.getElementById("detailCountryBadge");
  const detailDisciplineBadge = document.getElementById("detailDisciplineBadge");
  const detailSkaterHeading = document.getElementById("detailSkaterHeading");
  const detailFlagWrap = document.getElementById("detailFlagWrap");
  const detailBioText = document.getElementById("detailBioText");
  const detailAchievementsList = document.getElementById("detailAchievementsList");
  const detailSourcesWrap = document.getElementById("detailSourcesWrap");
  const detailSourcesList = document.getElementById("detailSourcesList");
  const detailHighlightsContainer = document.getElementById("detailHighlightsContainer");

  const YT_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let allSkaters = [];
  let filteredSkaters = [];
  let selectedSkaterId = null;

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ISU/IOC 3-letter nation code -> ISO 3166-1 alpha-2 (flag-icons class "fi fi-xx")
  const IOC_TO_ISO2 = {
    JPN: "jp",
    USA: "us",
    KOR: "kr",
    RUS: "ru",
  };

  function buildCountryFlagSvg(countryCode, countryName) {
    const code = String(countryCode || "").toUpperCase();
    const label = escapeHtml(countryName || code);
    const iso2 = IOC_TO_ISO2[code];
    if (iso2) {
      return `<span class="fi fi-${iso2} flag-svg" role="img" aria-label="${label} flag"></span>`;
    }
    // AIN (Individual Neutral Athlete) or unknown code: no national flag, neutral marker
    return `<span class="flag-svg flag-neutral" role="img" aria-label="${label} (neutral athlete, no national flag)">${escapeHtml(code)}</span>`;
  }

  function buildNeutralSilhouetteSvg(skaterName) {
    return `
      <svg
        class="skater-tile-silhouette"
        viewBox="0 0 120 150"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Portrait placeholder for ${escapeHtml(skaterName)}"
      >
        <circle cx="60" cy="46" r="24" fill="currentColor" fill-opacity="0.38" />
        <path
          d="M20 142 C20 104, 38 86, 60 86 C82 86, 100 104, 100 142 Z"
          fill="currentColor"
          fill-opacity="0.38"
        />
      </svg>
    `;
  }

  // COMPONENT: SkaterTile (Full name + country flag right beside it, NO nickname)
  function createSkaterTile(skater, isSelected, onSelect) {
    const fullName = (skater.name || "").trim();
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "skater-tile";
    btn.dataset.skaterId = skater.id;
    btn.setAttribute("aria-pressed", isSelected ? "true" : "false");
    btn.setAttribute("aria-label", `${fullName}, ${skater.country}, ${skater.discipline}`);

    const hasPhoto = typeof skater.photo === "string" && skater.photo.trim().length > 0;
    const mediaHtml = hasPhoto
      ? `<img class="skater-tile-photo" src="${escapeHtml(skater.photo.trim())}" alt="Portrait of ${escapeHtml(fullName)}" loading="lazy" decoding="async" />`
      : buildNeutralSilhouetteSvg(fullName);

    const flagSvg = buildCountryFlagSvg(skater.countryCode, skater.country);

    btn.innerHTML = `
      <div class="skater-tile-surface">
        <div class="skater-tile-media">
          ${mediaHtml}
        </div>
        <div class="skater-tile-namebar">
          <div class="tile-fullname-row">
            <span class="tile-fullname">${escapeHtml(fullName)}</span>
            ${flagSvg}
          </div>
          <span class="tile-discipline">${escapeHtml(skater.discipline)}</span>
        </div>
      </div>
      <svg class="skater-tile-border" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <polygon points="16,0 100,0 84,100 0,100" />
      </svg>
    `;

    if (hasPhoto) {
      const imgEl = btn.querySelector(".skater-tile-photo");
      if (imgEl) {
        imgEl.addEventListener("error", () => {
          const mediaWrap = btn.querySelector(".skater-tile-media");
          if (mediaWrap) {
            mediaWrap.innerHTML = buildNeutralSilhouetteSvg(fullName);
          }
        });
      }
    }

    btn.addEventListener("click", () => onSelect(skater.id, { focusTile: false }));
    return btn;
  }

  function extractValidYoutubeItems(highlights) {
    if (!Array.isArray(highlights)) return [];
    const valid = [];
    highlights.forEach((item, idx) => {
      if (typeof item === "string") {
        const id = item.trim();
        if (YT_ID_REGEX.test(id)) {
          valid.push({ id, title: `Featured Performance ${idx + 1}` });
        }
      } else if (item && typeof item === "object") {
        const rawId = String(item.youtubeId || item.id || "").trim();
        if (YT_ID_REGEX.test(rawId)) {
          valid.push({
            id: rawId,
            title: item.title ? String(item.title) : `Featured Performance ${idx + 1}`,
          });
        }
      }
    });
    return valid;
  }

  // Strictly ONE embedded video with a visible title
  function renderSingleHighlightVideo(skater, validVideos) {
    detailHighlightsContainer.innerHTML = "";

    if (validVideos.length === 0) {
      const emptyVideo = document.createElement("div");
      emptyVideo.className = "detail-placeholder-box";
      emptyVideo.textContent = "Performance video is not available for this athlete.";
      detailHighlightsContainer.appendChild(emptyVideo);
      return;
    }

    const chosen = validVideos[0];
    const embedUrl = `https://www.youtube-nocookie.com/embed/${chosen.id}?rel=0`;
    const watchUrl = `https://www.youtube.com/watch?v=${chosen.id}`;
    const wrap = document.createElement("div");
    wrap.className = "highlight-embed-card";
    wrap.innerHTML = `
      <div class="highlight-video-title-bar">
        <strong class="highlight-video-title">${escapeHtml(chosen.title)}</strong>
      </div>
      <div class="iframe-aspect">
        <iframe
          src="${embedUrl}"
          title="${escapeHtml(chosen.title)} — ${escapeHtml(skater.name)}"
          loading="lazy"
          referrerpolicy="strict-origin-when-cross-origin"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowfullscreen
        ></iframe>
      </div>
      <div class="highlight-caption">
        <span>${escapeHtml(skater.name)}</span>
        <a href="${watchUrl}" target="_blank" rel="noopener noreferrer">Watch on YouTube</a>
      </div>
    `;
    detailHighlightsContainer.appendChild(wrap);
  }

  // COMPONENT: SkaterDetail (Full Name + Flag inline, Fixed Static Bio, No Nickname, One Video)
  function updateSkaterDetailPanel(skater) {
    if (!skater) {
      skaterDetailPanel.classList.add("hidden");
      detailHighlightsContainer.innerHTML = "";
      return;
    }

    skaterDetailPanel.classList.remove("hidden");

    const flagSvg = buildCountryFlagSvg(skater.countryCode, skater.country);
    detailSkaterHeading.textContent = (skater.name || "").trim();
    if (detailFlagWrap) {
      detailFlagWrap.innerHTML = flagSvg;
    }
    detailCountryBadge.textContent = `${skater.countryCode} • ${skater.country}`;
    detailDisciplineBadge.textContent = skater.discipline;

    const bioStr = (skater.bio || "").trim();
    detailBioText.className = "detail-bio-text";
    detailBioText.textContent = bioStr || "International competitive figure skater.";

    detailAchievementsList.innerHTML = "";
    const achs = Array.isArray(skater.achievements) ? skater.achievements.filter(Boolean) : [];
    achs.forEach((ach) => {
      const li = document.createElement("li");
      li.textContent = ach;
      detailAchievementsList.appendChild(li);
    });

    detailSourcesList.innerHTML = "";
    const srcs = Array.isArray(skater.sources)
      ? skater.sources.filter((u) => typeof u === "string" && /^https?:\/\//i.test(u.trim()))
      : [];
    if (srcs.length > 0) {
      detailSourcesWrap.classList.remove("hidden");
      srcs.forEach((url, idx) => {
        const li = document.createElement("li");
        let host = "Source";
        try {
          host = new URL(url.trim()).hostname.replace(/^www\./, "");
        } catch (_) {}
        const a = document.createElement("a");
        a.href = url.trim();
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = `Source ${idx + 1} (${host})`;
        li.appendChild(a);
        detailSourcesList.appendChild(li);
      });
    } else {
      detailSourcesWrap.classList.add("hidden");
    }

    const validVideos = extractValidYoutubeItems(skater.highlights);
    renderSingleHighlightVideo(skater, validVideos);
  }

  function selectSkaterById(skaterId, options = { focusTile: false, scrollIntoView: true }) {
    const target = filteredSkaters.find((s) => s.id === skaterId);
    if (!target) return;

    selectedSkaterId = target.id;

    const tiles = skaterStripTrack.querySelectorAll(".skater-tile");
    let activeTileEl = null;
    tiles.forEach((tile) => {
      const isMatch = tile.dataset.skaterId === selectedSkaterId;
      tile.setAttribute("aria-pressed", isMatch ? "true" : "false");
      if (isMatch) activeTileEl = tile;
    });

    if (activeTileEl) {
      if (options.focusTile) {
        activeTileEl.focus({ preventScroll: true });
      }
      if (options.scrollIntoView !== false) {
        activeTileEl.scrollIntoView({
          behavior: prefersReducedMotion ? "auto" : "smooth",
          block: "nearest",
          inline: "center",
        });
      }
    }

    updateSkaterDetailPanel(target);
  }

  function stepSkaterSelection(delta, focusTile = false) {
    if (filteredSkaters.length === 0) return;
    const curIdx = filteredSkaters.findIndex((s) => s.id === selectedSkaterId);
    const nextIdx = curIdx === -1 ? 0 : Math.max(0, Math.min(filteredSkaters.length - 1, curIdx + delta));
    selectSkaterById(filteredSkaters[nextIdx].id, {
      focusTile,
      scrollIntoView: true,
    });
  }

  function renderSkaterStrip() {
    const query = (skaterSearchInput.value || "").trim().toLowerCase();
    const disc = disciplineFilter.value;
    const country = countryFilter.value;

    filteredSkaters = allSkaters.filter((s) => {
      const matchName =
        !query ||
        s.name.toLowerCase().includes(query) ||
        s.country.toLowerCase().includes(query) ||
        s.countryCode.toLowerCase().includes(query);
      const matchDisc = disc === "ALL" || s.discipline === disc;
      const matchCountry = country === "ALL" || s.countryCode === country;
      return matchName && matchDisc && matchCountry;
    });

    skaterStripCount.textContent = `${filteredSkaters.length} ${filteredSkaters.length === 1 ? "Athlete" : "Athletes"}`;
    skaterStripTrack.innerHTML = "";

    if (filteredSkaters.length === 0) {
      skaterStripStage.classList.add("hidden");
      skaterStripEmpty.classList.remove("hidden");
      stripPrevBtn.disabled = true;
      stripNextBtn.disabled = true;
      updateSkaterDetailPanel(null);
      return;
    }

    skaterStripStage.classList.remove("hidden");
    skaterStripEmpty.classList.add("hidden");
    stripPrevBtn.disabled = filteredSkaters.length <= 1;
    stripNextBtn.disabled = filteredSkaters.length <= 1;

    if (!filteredSkaters.some((s) => s.id === selectedSkaterId)) {
      selectedSkaterId = filteredSkaters[0].id;
    }

    filteredSkaters.forEach((skater) => {
      const isSelected = skater.id === selectedSkaterId;
      const tileEl = createSkaterTile(skater, isSelected, (id, opts) => {
        selectSkaterById(id, {
          focusTile: opts.focusTile,
          scrollIntoView: true,
        });
      });
      skaterStripTrack.appendChild(tileEl);
    });

    const activeSkater = filteredSkaters.find((s) => s.id === selectedSkaterId) || filteredSkaters[0];
    updateSkaterDetailPanel(activeSkater);
  }

  stripPrevBtn.addEventListener("click", () => stepSkaterSelection(-1, false));
  stripNextBtn.addEventListener("click", () => stepSkaterSelection(1, false));

  skaterStripTrack.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      stepSkaterSelection(1, true);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      stepSkaterSelection(-1, true);
    }
  });

  async function initSkatersDirectory() {
    try {
      const res = await fetch(SKATERS_DATA_URL, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load skaters.json");
      allSkaters = await res.json();

      const countries = Array.from(new Set(allSkaters.map((s) => s.countryCode))).sort();
      countries.forEach((code) => {
        const sample = allSkaters.find((s) => s.countryCode === code);
        const opt = document.createElement("option");
        opt.value = code;
        opt.textContent = `${sample ? sample.country : code} (${code})`;
        countryFilter.appendChild(opt);
      });

      if (allSkaters.length > 0) {
        selectedSkaterId = allSkaters[0].id;
      }

      renderSkaterStrip();
    } catch (err) {
      skaterStripStage.classList.add("hidden");
      skaterStripEmpty.classList.remove("hidden");
      skaterStripEmpty.textContent = "Unable to load athlete gallery data.";
    }
  }

  skaterSearchInput.addEventListener("input", renderSkaterStrip);
  disciplineFilter.addEventListener("change", renderSkaterStrip);
  countryFilter.addEventListener("change", renderSkaterStrip);
  resetSkaterFiltersBtn.addEventListener("click", () => {
    skaterSearchInput.value = "";
    disciplineFilter.value = "ALL";
    countryFilter.value = "ALL";
    renderSkaterStrip();
  });

  initSkatersDirectory();

  // =========================================================================
  // 4. SECTION 06: PROJECT TEAM (from static/team.json)
  // =========================================================================
  const teamGrid = document.getElementById("teamGrid");

  async function initTeamSection() {
    if (!teamGrid) return;
    try {
      const res = await fetch("/static/team.json", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load team.json");
      const members = await res.json();

      teamGrid.innerHTML = "";
      members.forEach((m) => {
        const card = document.createElement("article");
        card.className = "ui-card ui-card-glass team-card";

        const avatarHtml =
          m.photo && m.photo.trim()
            ? `<img src="${escapeHtml(m.photo.trim())}" alt="Photo of ${escapeHtml(m.name)}" loading="lazy" decoding="async" />`
            : `<span>${escapeHtml(m.initials || m.name.slice(0, 2).toUpperCase())}</span>`;

        const linkedinUrl = typeof m.linkedin === "string" ? m.linkedin.trim() : "";
        const hasValidLinkedin = /^https?:\/\//i.test(linkedinUrl);

        card.innerHTML = `
          <div class="team-avatar" aria-hidden="true">${avatarHtml}</div>
          <div class="team-card-body">
            <div>
              <span class="team-role-prominent">${escapeHtml(m.role)}</span>
              <h3 class="team-name">${escapeHtml(m.name)}</h3>
              <div class="team-campus">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M22 10v6M2 10l10-5 10 5-10 5z"/>
                  <path d="M6 12v5c0 2 3 3 6 3s6-1 6-3v-5"/>
                </svg>
                <span>${escapeHtml(m.campus)}</span>
              </div>
            </div>
            <div class="team-card-footer">
              ${
                hasValidLinkedin
                  ? `<a href="${escapeHtml(linkedinUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm team-linkedin-btn" aria-label="LinkedIn profile of ${escapeHtml(m.name)}">
                      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/>
                      </svg>
                      <span>LinkedIn</span>
                    </a>`
                  : `<span class="badge-mono">LinkedIn not set</span>`
              }
            </div>
          </div>
        `;
        teamGrid.appendChild(card);
      });
    } catch (err) {
      teamGrid.innerHTML = `<div class="ui-card ui-card-glass" style="grid-column:1/-1;">Unable to load static/team.json.</div>`;
    }
  }

  initTeamSection();
});
