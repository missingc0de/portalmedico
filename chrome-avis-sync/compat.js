// Chrome MV3 -> WebExtension Promise `browser` compatibility shim
(function (root) {
  if (typeof chrome === 'undefined') return;

  const origOnMessage = chrome.runtime && chrome.runtime.onMessage;
  const wrappedOnMessage = {
    addListener(fn) {
      if (!origOnMessage) return;
      origOnMessage.addListener((msg, sender, sendResponse) => {
        try {
          const res = fn(msg, sender);
          if (res && typeof res.then === 'function') {
            res
              .then((val) => {
                try { sendResponse(val); } catch (_) {}
              })
              .catch(() => {
                try { sendResponse(undefined); } catch (_) {}
              });
            return true;
          }
          if (res !== undefined) {
            try { sendResponse(res); } catch (_) {}
          }
        } catch (_) {}
        return false;
      });
    },
  };

  root.browser = {
    runtime: {
      getURL: (...args) => chrome.runtime.getURL(...args),
      sendMessage: (...args) => chrome.runtime.sendMessage(...args),
      onMessage: wrappedOnMessage,
    },
    storage: chrome.storage,
    tabs: chrome.tabs,
    windows: chrome.windows,
    browserAction: chrome.action,
    action: chrome.action,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
