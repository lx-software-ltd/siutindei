(function initMetaPixel() {
  function parseAllowedHosts(rawValue) {
    if (typeof rawValue !== 'string') {
      return [];
    }

    var seen = {};
    return rawValue
      .split(',')
      .map(function normalizeHost(hostValue) {
        return hostValue.trim().toLowerCase();
      })
      .filter(function isUniqueHost(hostValue) {
        if (hostValue === '' || seen[hostValue]) {
          return false;
        }
        seen[hostValue] = true;
        return true;
      });
  }

  function readAnalyticsConsent() {
    try {
      return window.localStorage.getItem('siutindei-analytics-consent');
    } catch (storageError) {
      return null;
    }
  }

  function loadMetaPixel() {
    var allowedHosts = parseAllowedHosts(
      document.documentElement.getAttribute('data-meta-pixel-allowed-hosts'),
    );
    var currentHost = window.location.hostname.toLowerCase();
    if (allowedHosts.length === 0 || allowedHosts.indexOf(currentHost) === -1) {
      return;
    }

    var pixelId = document.documentElement.getAttribute('data-meta-pixel-id');
    if (!pixelId || !/^\d+$/.test(pixelId)) {
      return;
    }

    var f = window;
    var b = document;
    var e = 'script';
    var n = function () {
      n.callMethod
        ? n.callMethod.apply(n, arguments)
        : n.queue.push(arguments);
    };
    if (f.fbq) {
      return;
    }
    f.fbq = n;
    n.push = n;
    n.loaded = true;
    n.version = '2.0';
    n.queue = [];
    f._fbq = n;

    var t = b.createElement(e);
    t.async = true;
    t.src = 'https://connect.facebook.net/en_US/fbevents.js';
    var s = b.getElementsByTagName(e)[0];
    if (s && s.parentNode) {
      s.parentNode.insertBefore(t, s);
    } else {
      b.head.appendChild(t);
    }

    n('init', pixelId);
    n('track', 'PageView');
    forwardDataLayerEvents(n);
  }

  function compactParams(params) {
    var compact = {};
    var hasValue = false;
    for (var key in params) {
      if (!Object.prototype.hasOwnProperty.call(params, key)) {
        continue;
      }
      var value = params[key];
      if (value === undefined || value === null || value === '') {
        continue;
      }
      compact[key] = value;
      hasValue = true;
    }
    return hasValue ? compact : null;
  }

  function contentIds(entry) {
    if (typeof entry.item_id !== 'string' || entry.item_id === '') {
      return undefined;
    }
    return [entry.item_id];
  }

  function standardEvent(entry) {
    if (!entry || typeof entry.event !== 'string') {
      return null;
    }

    if (entry.event === 'view_item') {
      return {
        name: 'ViewContent',
        params: compactParams({
          content_ids: contentIds(entry),
          content_name: entry.item_name,
          content_category: entry.item_brand,
          content_type: 'product',
          value: entry.price,
          currency: entry.currency,
        }),
      };
    }

    if (entry.event === 'generate_lead') {
      var ids = contentIds(entry);
      return {
        name: 'Lead',
        params: compactParams({
          content_ids: ids,
          content_name: entry.item_name,
          content_category: entry.lead_type,
          content_type: ids ? 'product' : undefined,
          value: entry.price,
          currency: entry.currency,
        }),
      };
    }

    if (entry.event === 'search') {
      return {
        name: 'Search',
        params: compactParams({
          search_string: entry.search_term,
          content_category: entry.category_id,
        }),
      };
    }

    return null;
  }

  function forwardDataLayerEvents(track) {
    var seen = typeof WeakSet === 'function' ? new WeakSet() : null;
    var seenList = [];

    function alreadyForwarded(entry) {
      if (seen) {
        return seen.has(entry);
      }
      return seenList.indexOf(entry) !== -1;
    }

    function remember(entry) {
      if (seen) {
        seen.add(entry);
        return;
      }
      seenList.push(entry);
    }

    function forwardEntry(entry) {
      if (!entry || typeof entry !== 'object' || alreadyForwarded(entry)) {
        return;
      }
      var mapped = standardEvent(entry);
      if (!mapped) {
        return;
      }
      remember(entry);
      if (mapped.params) {
        track('track', mapped.name, mapped.params);
        return;
      }
      track('track', mapped.name);
    }

    var layer = window.dataLayer;
    if (layer && typeof layer.length === 'number') {
      for (var index = 0; index < layer.length; index += 1) {
        forwardEntry(layer[index]);
      }
    }

    window.addEventListener('siutindei-analytics-event', function (event) {
      forwardEntry(event.detail);
    });
  }

  if (readAnalyticsConsent() === 'granted') {
    loadMetaPixel();
    return;
  }

  window.addEventListener(
    'siutindei-analytics-consent-granted',
    loadMetaPixel,
    { once: true },
  );
})();
