import 'dart:convert';

import 'package:crypto/crypto.dart';

/// Lowercase SHA-256 hex of the activity id, matching the API mix key.
String activityMixKey(String activityId) {
  return sha256.convert(utf8.encode(activityId)).toString();
}
