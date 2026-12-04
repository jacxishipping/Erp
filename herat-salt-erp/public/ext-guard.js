(function () {
  if (typeof window === "undefined") return;
  var EXT_RE = /(?:chrome|moz|safari-web)-extension:\/\//i;
  var METAMASK_RE = /Failed to connect to MetaMask/i;

  function isExtensionSource(text) {
    return typeof text === "string" && EXT_RE.test(text);
  }

  window.addEventListener(
    "unhandledrejection",
    function (event) {
      var reason = event && event.reason;
      var stack = reason && typeof reason === "object" ? String(reason.stack || "") : "";
      var msg =
        typeof reason === "string"
          ? reason
          : reason && typeof reason === "object"
            ? String(reason.message || "")
            : "";
      if (isExtensionSource(stack) || METAMASK_RE.test(msg)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true
  );

  window.addEventListener(
    "error",
    function (event) {
      var filename = event && event.filename ? String(event.filename) : "";
      var stack =
        event && event.error && typeof event.error === "object"
          ? String(event.error.stack || "")
          : "";
      var msg = event && event.message ? String(event.message) : "";
      if (isExtensionSource(filename) || isExtensionSource(stack) || METAMASK_RE.test(msg)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true
  );
})();
