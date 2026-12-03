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
    sendPageView(n);
    forwardDataLayerEvents(n);
    bindHistoryPageViews();
  }

  var eventSeq = 0;

  function newEventId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    eventSeq += 1;
    return 'pv-' + String(Date.now()) + '-' + String(eventSeq);
  }

  function sendPageView(track) {
    track('track', 'PageView', {}, { eventID: newEventId() });
  }

  function bindHistoryPageViews() {
    var lastHref = window.location.href;

    function onRoute() {
      var href = window.location.href;
      if (!href || href === lastHref) {
        return;
      }
      lastHref = href;
      if (typeof window.fbq !== 'function') {
        return;
      }
      sendPageView(window.fbq);
    }

    window.__siutindeiMetaOnRoute = onRoute;
    if (!window.__siutindeiMetaPopstateBound) {
      window.__siutindeiMetaPopstateBound = true;
      window.addEventListener('popstate', function () {
        if (typeof window.__siutindeiMetaOnRoute === 'function') {
          window.__siutindeiMetaOnRoute();
        }
      });
    }

    function wrapHistory(methodName) {
      var original = history[methodName];
      if (original.__siutindeiWrapped) {
        return;
      }
      var wrapped = function () {
        var result = original.apply(history, arguments);
        if (typeof window.__siutindeiMetaOnRoute === 'function') {
          window.__siutindeiMetaOnRoute();
        }
        return result;
      };
      wrapped.__siutindeiWrapped = true;
      history[methodName] = wrapped;
    }

    wrapHistory('pushState');
    wrapHistory('replaceState');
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
          content_category: entry.category_id,
          value: entry.price,
          currency: entry.currency,
        }),
      };
    }

    if (entry.event === 'generate_lead') {
      return {
        name: 'Lead',
        params: compactParams({
          content_ids: contentIds(entry),
          content_name: entry.item_name,
          content_category: entry.category_id,
          lead_type: entry.lead_type,
        }),
      };
    }

    if (entry.event === 'search') {
      return {
        name: 'Search',
        params: compactParams({
          content_category: entry.category_id,
        }),
      };
    }

    return null;
  }

  function forwardDataLayerEvents(track) {
    var seen = new WeakSet();

    function forwardEntry(entry) {
      if (!entry || typeof entry !== 'object' || seen.has(entry)) {
        return;
      }
      var mapped = standardEvent(entry);
      if (!mapped) {
        return;
      }
      seen.add(entry);
      var eventId =
        typeof entry.event_id === 'string' && entry.event_id !== ''
          ? entry.event_id
          : newEventId();
      track(
        'track',
        mapped.name,
        mapped.params || {},
        { eventID: eventId },
      );
    }

    var layer = window.dataLayer;
    if (layer && typeof layer.length === 'number') {
      for (var index = 0; index < layer.length; index += 1) {
        forwardEntry(layer[index]);
      }
    }

    // Same string as ANALYTICS_TRACK_EVENT in src/lib/analytics/consent.ts.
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
