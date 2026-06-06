chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) => console.error(error));

// NEW: Detect when the side panel is closed by tracking port lifetimes
chrome.runtime.onConnect.addListener((port) => {
  if (port.name === "snapstyle-sidepanel") {
    port.onDisconnect.addListener(() => {
      // Side panel was closed! Broadcast clear action to all tabs instantly
      chrome.tabs.query({}, (tabs) => {
        if (!tabs) return;
        for (const tab of tabs) {
          chrome.tabs.sendMessage(tab.id, { action: "CLEAR_ALL" }).catch(() => {
            // Silently ignore active tabs that don't have our content script loaded
          });
        }
      });
    });
  }
});