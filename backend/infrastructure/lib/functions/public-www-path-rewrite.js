var UNPREFIXED = {
  '/': true,
  '/search': true,
  '/about': true,
  '/privacy': true,
  '/terms': true,
  '/activity': true,
  '/activities': true,
  '/classes': true,
  '/camps': true,
  '/places': true,
  '/nurseries': true,
  '/eat': true,
};

function barePath(uri) {
  if (uri.length > 1 && uri.charAt(uri.length - 1) === '/') {
    return uri.slice(0, -1);
  }
  return uri;
}

function preferredLocale(request) {
  var header = request.headers && request.headers['accept-language'];
  var value = header && header.value ? String(header.value) : '';
  var bestTag = '';
  var bestQ = -1;
  var parts = value.split(',');
  var index;
  for (index = 0; index < parts.length; index += 1) {
    var piece = parts[index].replace(/^\s+|\s+$/g, '');
    if (!piece) {
      continue;
    }
    var bits = piece.split(';');
    var tag = bits[0].replace(/^\s+|\s+$/g, '').toLowerCase();
    var quality = 1;
    var paramIndex;
    for (paramIndex = 1; paramIndex < bits.length; paramIndex += 1) {
      var param = bits[paramIndex].replace(/^\s+|\s+$/g, '');
      if (param.indexOf('q=') === 0) {
        var parsed = parseFloat(param.substring(2));
        if (!isNaN(parsed)) {
          quality = parsed;
        }
      }
    }
    if (tag && quality > bestQ) {
      bestQ = quality;
      bestTag = tag;
    }
  }
  if (bestTag.indexOf('zh') === 0) {
    return 'zh-HK';
  }
  return 'en';
}

function querySuffix(request) {
  if (typeof request.rawQueryString !== 'function') {
    return '';
  }
  var raw = request.rawQueryString();
  if (!raw) {
    return '';
  }
  return '?' + raw;
}

var KIND_SLUGS = {
  classes: true,
  camps: true,
  places: true,
  nurseries: true,
  eat: true,
};

var OPEN_AREA_SLUGS = {
  'southern-stanley': 'stanley',
};

function pathBits(uri) {
  var bare = barePath(uri);
  var bits = bare.split('/');
  var parts = [];
  var index;
  for (index = 0; index < bits.length; index += 1) {
    if (bits[index]) {
      parts.push(bits[index]);
    }
  }
  return parts;
}

function isTopicSlug(value) {
  var index;
  if (!value || KIND_SLUGS[value]) {
    return false;
  }
  for (index = 0; index < value.length; index += 1) {
    var code = value.charCodeAt(index);
    var digit = code >= 48 && code <= 57;
    var lower = code >= 97 && code <= 122;
    if (!digit && !lower && code !== 45) {
      return false;
    }
  }
  return value.charAt(0) !== '-' && value.charAt(value.length - 1) !== '-';
}

function legacyRedirect(uri) {
  var parts = pathBits(uri);
  if (parts.length === 3 && (parts[0] === 'en' || parts[0] === 'zh-HK') && parts[1] === 'activities' && KIND_SLUGS[parts[2]]) {
    return '/' + parts[0] + '/' + parts[2] + '/';
  }
  if (parts.length >= 2 && (parts[0] === 'en' || parts[0] === 'zh-HK') && parts[1] === 'areas') {
    if (parts.length === 2) {
      return '/' + parts[0] + '/activities/';
    }
    var area = OPEN_AREA_SLUGS[parts[2]] || '';
    if (!area) {
      return '/' + parts[0] + '/activities/';
    }
    if (parts.length === 4 && KIND_SLUGS[parts[3]]) {
      return '/' + parts[0] + '/' + parts[3] + '/' + area + '/';
    }
    if (parts.length === 4 && isTopicSlug(parts[3])) {
      return '/' + parts[0] + '/activities/' + area + '/' + parts[3] + '/';
    }
    return '/' + parts[0] + '/activities/' + area + '/';
  }
  return '';
}

function redirectResponse(location, permanent) {
  return {
    statusCode: permanent ? 301 : 302,
    statusDescription: permanent ? 'Moved Permanently' : 'Found',
    headers: {
      location: { value: location },
    },
  };
}

// edgeVerifyRejection comes from public-www-edge-verify.js, which the stack
// prepends to this file.
function handler(event) {
  var request = event.request;
  var rejection = edgeVerifyRejection(request);
  if (rejection) {
    return rejection;
  }
  var uri = request.uri;

  if (uri.indexOf('/_next/') === 0) {
    return request;
  }

  var legacy = legacyRedirect(uri);
  if (legacy) {
    return redirectResponse(legacy + querySuffix(request), true);
  }

  var bare = barePath(uri);
  if (UNPREFIXED[bare]) {
    var locale = preferredLocale(request);
    var target = bare === '/' ? '/' + locale + '/' : '/' + locale + bare + '/';
    return redirectResponse(target + querySuffix(request));
  }

  if (uri.charAt(uri.length - 1) === '/') {
    request.uri = uri + 'index.html';
    return request;
  }

  if (uri.indexOf('.') === -1) {
    request.uri = uri + '/index.html';
  }

  return request;
}
