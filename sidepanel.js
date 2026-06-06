// Establish a long-lived port connection to background worker to monitor sidepanel lifecycle
// chrome.runtime.connect({ name: "snapstyle-sidepanel" });

let isInspecting = false;
let hasSelectedElement = false;
let liveSpacingActive = false;

const toggleInspectBtn = document.getElementById("toggle-inspect");
const statusText = document.getElementById("status-text");
const btnTypo = document.getElementById("btn-typo");
const btnColor = document.getElementById("btn-color");
const btnSpacing = document.getElementById("btn-spacing");
const btnClear = document.getElementById("clear-btn");
const spacingMetrics = document.getElementById("spacing-metrics");

// Toggle overall Element Inspection mode
toggleInspectBtn.addEventListener("click", async () => {
  isInspecting = !isInspecting;
  if (isInspecting) {
    toggleInspectBtn.textContent = "Target Element (ON)";
    toggleInspectBtn.classList.add("active");
    statusText.textContent = "Hover and click any element on either split screen...";
    spacingMetrics.style.display = "none";
    sendActionToContent("START_INSPECTION");
  } else {
    resetPanelUI();
    sendActionToContent("STOP_INSPECTION");
  }
});

// Feature Action Buttons
btnTypo.addEventListener("click", () => {
  spacingMetrics.style.display = "none";
  sendActionToContent("SHOW_TYPOGRAPHY");
});
btnColor.addEventListener("click", () => {
  spacingMetrics.style.display = "none";
  sendActionToContent("SHOW_COLOR");
});
btnSpacing.addEventListener("click", () => {
  liveSpacingActive = !liveSpacingActive;

  if (liveSpacingActive) {
    btnSpacing.textContent = "⏸ 3. Live Spacing Mode (ON)";
    btnSpacing.style.backgroundColor = "#e27c00";
    btnSpacing.style.color = "#fff";
    sendActionToContent("START_LIVE_SPACING");
  } else {
    turnOffLiveSpacingUI();
    sendActionToContent("STOP_LIVE_SPACING");
  }
});

btnClear.addEventListener("click", () => {
  spacingMetrics.style.display = "none";
  sendActionToContent("CLEAR_ALL");
});

async function sendActionToContent(actionName) {
  const tabs = await chrome.tabs.query({ currentWindow: true });
  if (!tabs || tabs.length === 0) return;

  let atLeastOneConnected = false;

  for (const tab of tabs) {
    try {
      await chrome.tabs.sendMessage(tab.id, { action: actionName });
      atLeastOneConnected = true;
    } catch (error) {
      console.warn(`Could not send message to tab ${tab.id}:`, error.message);
    }
  }

  if (!atLeastOneConnected && actionName === "START_INSPECTION") {
    statusText.innerHTML = `<span style="color:#d93025;">⚠️ Please refresh the web page tab to initialize the extension script.</span>`;
    resetPanelUI();
  }
}

function resetPanelUI() {
  isInspecting = false;
  hasSelectedElement = false;
  toggleInspectBtn.textContent = "Target Element (Off)";
  toggleInspectBtn.classList.remove("active");
  statusText.textContent = 'Click "Target Element" to begin selecting.';
  btnTypo.disabled = true;
  btnColor.disabled = true;
  // FIXED: Do not lock out the global live hover utility button here
  turnOffLiveSpacingUI();
}

function turnOffLiveSpacingUI() {
  liveSpacingActive = false;
  btnSpacing.textContent = "▶ 3. Live Spacing Mode (OFF)";
  btnSpacing.style.backgroundColor = "#ffffff";
  btnSpacing.style.color = "#3c4043";
  spacingMetrics.style.display = "none";
}

// Global runtime message receiver
chrome.runtime.onMessage.addListener(message => {
  if (message.action === "ELEMENT_LOCKED") {
    hasSelectedElement = true;
    statusText.innerHTML = `Selected tag: <strong>&lt;${message.tagName.toLowerCase()}&gt;</strong>`;
    btnTypo.disabled = false;
    btnColor.disabled = false;

    isInspecting = false;
    toggleInspectBtn.textContent = "Target Element (Off)";
    toggleInspectBtn.classList.remove("active");

    sendActionToContent("STOP_INSPECTION");
  } else if (message.action === "RAW_SPACING_METRICS") {
    spacingMetrics.style.display = "block";
    document.getElementById("margin-tb").textContent = `${message.data.mTop} / ${message.data.mBottom}`;
    document.getElementById("margin-lr").textContent = `${message.data.mLeft} / ${message.data.mRight}`;
    document.getElementById("padding-tb").textContent = `${message.data.pTop} / ${message.data.pBottom}`;
    document.getElementById("padding-lr").textContent = `${message.data.pLeft} / ${message.data.pRight}`;
  }
});
