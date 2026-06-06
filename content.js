let inspectionEnabled = false;
let hoveredElement = null;
let selectedElement = null;
let liveSpacingEnabled = false;
let spacingDebounceTimeout = null;

// Setup our Global Shadow DOM Container for overlays
let shadowContainer = document.getElementById("visual-inspector-shadow-root");
let shadowRoot = null;

if (!shadowContainer) {
  shadowContainer = document.createElement("div");
  shadowContainer.id = "visual-inspector-shadow-root";
  shadowContainer.style.position = "absolute";
  shadowContainer.style.top = "0";
  shadowContainer.style.left = "0";
  shadowContainer.style.width = "100%";
  shadowContainer.style.pointerEvents = "none";
  shadowContainer.style.zIndex = "2147483647";
  shadowRoot = shadowContainer.attachShadow({ mode: "open" });
  document.body.appendChild(shadowContainer);
} else {
  shadowRoot = shadowContainer.shadowRoot;
}

// ---------------- Helper Functions ----------------

function rgbToHex(rgb) {
  if (!rgb || rgb === "transparent" || rgb === "rgba(0, 0, 0, 0)") return "transparent";
  const rgbValues = rgb.match(/\d+/g);
  if (!rgbValues) return rgb;
  const r = Number.parseInt(rgbValues[0]).toString(16).padStart(2, "0");
  const g = Number.parseInt(rgbValues[1]).toString(16).padStart(2, "0");
  const b = Number.parseInt(rgbValues[2]).toString(16).padStart(2, "0");
  return `#${r}${g}${b}`.toUpperCase();
}

function clearOverlays() {
  shadowRoot.innerHTML = `
    <style>
      .vi-overlay { position: absolute; pointer-events: none; box-sizing: border-box; }
      
      .vi-badge-container { 
        position: absolute; 
        top: 0px; 
        left: 0px; 
        display: flex; 
        gap: 3px; 
        pointer-events: none; 
        z-index: 2147483647;
      }
      
      .vi-pill { 
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace; 
        font-size: 12px; 
        font-weight: bold; 
        color: #fff; 
        padding: 2px 6px; 
        border-radius: 4px; 
        white-space: nowrap; 
        box-shadow: 0 1px 3px rgba(0,0,0,0.25); 
      }
      
      .vi-pill-size   { background: #d93025; } 
      .vi-pill-weight { background: #e27c00; } 
      .vi-pill-lh     { background: #109618; } 
      .vi-pill-font   { background: #255ed9; } 
      .vi-pill-dim    { background: #202124; } /* NEW: Dark Slate Gray for dimensions */

      .vi-spacer-box { position: absolute; pointer-events: none; box-sizing: border-box; display: flex; align-items: center; justify-content: center; font-family: monospace; font-size: 12px; font-weight: bold; color: white; }
    </style>
  `;
}

function isTextElement(el) {
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  const tagsToIgnore = ["SCRIPT", "STYLE", "SVG", "PATH", "BR", "HR", "IMG"];
  if (tagsToIgnore.includes(el.tagName)) return false;
  const hasDirectText = Array.from(el.childNodes).some(node => node.nodeType === Node.TEXT_NODE && node.nodeValue.trim().length > 0);
  const textTags = ["H1", "H2", "H3", "H4", "H5", "H6", "P", "SPAN", "A", "BUTTON", "LABEL", "LI", "TD", "TH", "INPUT"];
  return hasDirectText || textTags.includes(el.tagName);
}

function getRenderedFont(fontFamilyStack) {
  const fonts = fontFamilyStack.split(",").map(f => f.replace(/['"]/g, "").trim());
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return fonts[0];

  const testString = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const testSize = "72px";

  context.font = `${testSize} monospace`;
  const monoWidth = context.measureText(testString).width;
  context.font = `${testSize} sans-serif`;
  const sansWidth = context.measureText(testString).width;

  for (const font of fonts) {
    if (["sans-serif", "serif", "monospace", "cursive", "system-ui"].includes(font)) {
      return font;
    }
    context.font = `${testSize} "${font}", monospace`;
    const checkMonoWidth = context.measureText(testString).width;
    context.font = `${testSize} "${font}", sans-serif`;
    const checkSansWidth = context.measureText(testString).width;
    if (checkMonoWidth !== monoWidth || checkSansWidth !== sansWidth) {
      return font;
    }
  }
  return fonts[fonts.length - 1] || "sans-serif";
}

function drawSpacer(x, y, w, h, bgColor, label) {
  if (w <= 0 || h <= 0) return;
  const spacer = document.createElement("div");
  spacer.className = "vi-spacer-box";
  spacer.style.left = `${x}px`;
  spacer.style.top = `${y}px`;
  spacer.style.width = `${w}px`;
  spacer.style.height = `${h}px`;
  spacer.style.backgroundColor = bgColor;

  if (h > 12 && w > 24) {
    spacer.textContent = label;
  }
  shadowRoot.appendChild(spacer);
}

function renderLiveSpacing(element) {
  clearOverlays();
  const rect = element.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;

  const styles = window.getComputedStyle(element);
  const scrollLeft = window.pageXOffset || document.documentElement.scrollLeft;
  const scrollTop = window.pageYOffset || document.documentElement.scrollTop;

  const pTop = Number.parseFloat(styles.paddingTop),
    pRight = Number.parseFloat(styles.paddingRight),
    pBottom = Number.parseFloat(styles.paddingBottom),
    pLeft = Number.parseFloat(styles.paddingLeft);
  const mTop = Number.parseFloat(styles.marginTop),
    mRight = Number.parseFloat(styles.marginRight),
    mBottom = Number.parseFloat(styles.marginBottom),
    mLeft = Number.parseFloat(styles.marginLeft);

  const marginColor = "rgba(255, 153, 51, 0.5)";
  const paddingColor = "rgba(18, 136, 7, 0.5)";

  // 1. Draw Padding Boundaries
  if (pTop > 0) drawSpacer(rect.left + scrollLeft, rect.top + scrollTop, rect.width, pTop, paddingColor, `${pTop}px`);
  if (pBottom > 0) drawSpacer(rect.left + scrollLeft, rect.bottom + scrollTop - pBottom, rect.width, pBottom, paddingColor, `${pBottom}px`);
  if (pLeft > 0) drawSpacer(rect.left + scrollLeft, rect.top + scrollTop + pTop, pLeft, rect.height - pTop - pBottom, paddingColor, `${pLeft}px`);
  if (pRight > 0)
    drawSpacer(rect.right + scrollLeft - pRight, rect.top + scrollTop + pTop, pRight, rect.height - pTop - pBottom, paddingColor, `${pRight}px`);

  // 2. Draw Margin Boundaries
  if (mTop > 0) drawSpacer(rect.left + scrollLeft, rect.top + scrollTop - mTop, rect.width, mTop, marginColor, `${mTop}px`);
  if (mBottom > 0) drawSpacer(rect.left + scrollLeft, rect.bottom + scrollTop, rect.width, mBottom, marginColor, `${mBottom}px`);
  if (mLeft > 0) drawSpacer(rect.left + scrollLeft - mLeft, rect.top + scrollTop, mLeft, rect.height, marginColor, `${mLeft}px`);
  if (mRight > 0) drawSpacer(rect.right + scrollLeft, rect.top + scrollTop, mRight, rect.height, marginColor, `${mRight}px`);

  // NEW/CHANGE 1: Generate an overlay wrapper for the element to append Width and Height Pills
  const overlay = document.createElement("div");
  overlay.className = "vi-overlay";
  overlay.style.border = "1px solid rgb(33, 33, 33)"; // Subtle bounding guideline
  overlay.style.left = `${rect.left + scrollLeft}px`;
  overlay.style.top = `${rect.top + scrollTop}px`;
  overlay.style.width = `${rect.width}px`;
  overlay.style.height = `${rect.height}px`;

  const badgeContainer = document.createElement("div");
  badgeContainer.className = "vi-badge-container";

  const pillWidth = document.createElement("div");
  pillWidth.className = "vi-pill vi-pill-dim";
  pillWidth.textContent = `w: ${Math.round(rect.width)}px`;

  const pillHeight = document.createElement("div");
  pillHeight.className = "vi-pill vi-pill-dim";
  pillHeight.textContent = `h: ${Math.round(rect.height)}px`;

  badgeContainer.appendChild(pillWidth);
  badgeContainer.appendChild(pillHeight);
  overlay.appendChild(badgeContainer);
  shadowRoot.appendChild(overlay);

  // Send spacing readout data back to Sidebar box
  chrome.runtime.sendMessage({
    action: "RAW_SPACING_METRICS",
    data: {
      pTop: styles.paddingTop,
      pRight: styles.paddingRight,
      pBottom: styles.paddingBottom,
      pLeft: styles.paddingLeft,
      mTop: styles.marginTop,
      mRight: styles.marginRight,
      mBottom: styles.marginBottom,
      mLeft: styles.marginLeft,
    },
  });
}

clearOverlays();

// ---------------- Event Listeners for Inspection Mode ----------------

document.addEventListener("mouseover", e => {
  if (inspectionEnabled) {
    if (e.target.id === "visual-inspector-shadow-root") return;
    hoveredElement = e.target;
    hoveredElement.style.outline = "3px solid #1a73e8";
    hoveredElement.style.cursor = "crosshair";
    return;
  }

  if (liveSpacingEnabled) {
    if (e.target.id === "visual-inspector-shadow-root" || e.target === document.body || e.target === document.documentElement) return;

    clearTimeout(spacingDebounceTimeout);
    spacingDebounceTimeout = setTimeout(() => {
      renderLiveSpacing(e.target);
    }, 150);
  }
});

document.addEventListener("mouseout", e => {
  if (inspectionEnabled && hoveredElement && e.target === hoveredElement) {
    hoveredElement.style.outline = "";
    hoveredElement.style.cursor = "";
    hoveredElement = null;
    return;
  }

  if (liveSpacingEnabled) {
    clearTimeout(spacingDebounceTimeout);
    clearOverlays();
  }
});

document.addEventListener(
  "click",
  e => {
    if (!inspectionEnabled) return;
    if (e.target.id === "visual-inspector-shadow-root") return;

    e.preventDefault();
    e.stopPropagation();

    clearOverlays();
    selectedElement = e.target;

    if (hoveredElement) {
      hoveredElement.style.outline = "";
      hoveredElement.style.cursor = "";
    }
    inspectionEnabled = false;

    chrome.runtime.sendMessage({
      action: "ELEMENT_LOCKED",
      tagName: selectedElement.tagName,
    });
  },
  true,
);

// ---------------- Action Message Handlers ----------------

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "START_INSPECTION") {
    inspectionEnabled = true;
    liveSpacingEnabled = false;
    if (selectedElement) selectedElement.style.backgroundColor = "rgba(26, 115, 232, 0.1)";
  } else if (request.action === "STOP_INSPECTION") {
    inspectionEnabled = false;
    if (selectedElement) selectedElement.style.backgroundColor = "";
    if (hoveredElement) hoveredElement.style.outline = "";
  } else if (request.action === "START_LIVE_SPACING") {
    liveSpacingEnabled = true;
    inspectionEnabled = false;
    clearOverlays();
  } else if (request.action === "STOP_LIVE_SPACING") {
    liveSpacingEnabled = false;
    clearTimeout(spacingDebounceTimeout);
    clearOverlays();
  } else if (request.action === "CLEAR_ALL") {
    selectedElement = null;
    clearTimeout(spacingDebounceTimeout);
    clearOverlays();
  } else if (request.action === "SHOW_TYPOGRAPHY" && selectedElement) {
    liveSpacingEnabled = false;
    clearOverlays();
    const elementsToHighlight = [selectedElement, ...selectedElement.querySelectorAll("*")].filter(el => isTextElement(el));

    elementsToHighlight.forEach(el => {
      const styles = window.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      const scrollLeft = window.pageXOffset || document.documentElement.scrollLeft;
      const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
      console.log("Computed Styles for element: ", el);

      let lh = styles.lineHeight;
      if (lh !== "normal") {
        const numLh = Number.parseFloat(lh);
        const numFs = Number.parseFloat(styles.fontSize);
        if (!Number.isNaN(numLh) && !Number.isNaN(numFs)) {
          lh = `${Math.round(numLh)}px/${(numLh / numFs).toFixed(1)}`;
        }
      }

      const overlay = document.createElement("div");
      overlay.className = "vi-overlay";
      overlay.style.border = "2px solid #d93025";
      overlay.style.left = `${rect.left + scrollLeft}px`;
      overlay.style.top = `${rect.top + scrollTop}px`;
      overlay.style.width = `${rect.width}px`;
      overlay.style.height = `${rect.height}px`;

      const badgeContainer = document.createElement("div");
      badgeContainer.className = "vi-badge-container";

      const pillSize = document.createElement("div");
      pillSize.className = "vi-pill vi-pill-size";
      pillSize.textContent = styles.fontSize;

      const pillWeight = document.createElement("div");
      pillWeight.className = "vi-pill vi-pill-weight";
      pillWeight.textContent = styles.fontWeight;

      const pillLh = document.createElement("div");
      pillLh.className = "vi-pill vi-pill-lh";
      pillLh.textContent = lh;

      const actualFont = getRenderedFont(styles.fontFamily);
      const pillFont = document.createElement("div");
      pillFont.className = "vi-pill vi-pill-font";
      pillFont.textContent = actualFont;

      badgeContainer.appendChild(pillSize);
      badgeContainer.appendChild(pillWeight);
      badgeContainer.appendChild(pillLh);
      badgeContainer.appendChild(pillFont);
      overlay.appendChild(badgeContainer);
      shadowRoot.appendChild(overlay);
    });
  } else if (request.action === "SHOW_COLOR" && selectedElement) {
    liveSpacingEnabled = false;
    clearOverlays();
    const elementsToHighlight = [selectedElement, ...selectedElement.querySelectorAll("*")].filter(el => isTextElement(el));

    elementsToHighlight.forEach(el => {
      const styles = window.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      const scrollLeft = window.pageXOffset || document.documentElement.scrollLeft;
      const scrollTop = window.pageYOffset || document.documentElement.scrollTop;

      const hexColor = rgbToHex(styles.color);

      const overlay = document.createElement("div");
      overlay.className = "vi-overlay";
      overlay.style.border = "2px solid #1a73e8";
      overlay.style.left = `${rect.left + scrollLeft}px`;
      overlay.style.top = `${rect.top + scrollTop}px`;
      overlay.style.width = `${rect.width}px`;
      overlay.style.height = `${rect.height}px`;

      const badgeContainer = document.createElement("div");
      badgeContainer.className = "vi-badge-container";

      const pillColor = document.createElement("div");
      pillColor.className = "vi-pill";
      pillColor.style.background = "#1a73e8";
      pillColor.style.display = "flex";
      pillColor.style.alignItems = "center";
      pillColor.style.gap = "5px";

      const colorSwatch = document.createElement("span");
      colorSwatch.style.display = "inline-block";
      colorSwatch.style.width = "8px";
      colorSwatch.style.height = "8px";
      colorSwatch.style.borderRadius = "2px";
      colorSwatch.style.backgroundColor = hexColor;
      colorSwatch.style.border = "1px solid rgba(255, 255, 255, 0.7)";

      const textLabel = document.createTextNode(hexColor);

      pillColor.appendChild(colorSwatch);
      pillColor.appendChild(textLabel);
      badgeContainer.appendChild(pillColor);
      overlay.appendChild(badgeContainer);
      shadowRoot.appendChild(overlay);
    });
  }
});
