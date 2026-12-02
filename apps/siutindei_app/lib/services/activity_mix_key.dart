import 'dart:convert';
import 'dart:typed_data';

/// MD5 hex of an activity id. Matches PostgreSQL `md5(id::text)`.
String activityMixKey(String activityId) {
  return _md5Hex(utf8.encode(activityId));
}

const List<int> _shift = <int>[
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, //
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];

const List<int> _sine = <int>[
  0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee, //
  0xf57c0faf, 0x4787c62a, 0xa8304613, 0xfd469501,
  0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be,
  0x6b901122, 0xfd987193, 0xa679438e, 0x49b40821,
  0xf61e2562, 0xc040b340, 0x265e5a51, 0xe9b6c7aa,
  0xd62f105d, 0x02441453, 0xd8a1e681, 0xe7d3fbc8,
  0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed,
  0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a,
  0xfffa3942, 0x8771f681, 0x6d9d6122, 0xfde5380c,
  0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70,
  0x289b7ec6, 0xeaa127fa, 0xd4ef3085, 0x04881d05,
  0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665,
  0xf4292244, 0x432aff97, 0xab9423a7, 0xfc93a039,
  0x655b59c3, 0x8f0ccc92, 0xffeff47d, 0x85845dd1,
  0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1,
  0xf7537e82, 0xbd3af235, 0x2ad7d2bb, 0xeb86d391,
];

int _mask(int value) => value & 0xFFFFFFFF;

String _md5Hex(List<int> bytes) {
  final length = (((bytes.length + 8) >> 6) << 6) + 64;
  final data = Uint8List(length);
  data.setRange(0, bytes.length, bytes);
  data[bytes.length] = 0x80;
  final view = ByteData.sublistView(data);
  view.setUint32(length - 8, bytes.length * 8, Endian.little);

  var a0 = 0x67452301;
  var b0 = 0xefcdab89;
  var c0 = 0x98badcfe;
  var d0 = 0x10325476;

  for (var offset = 0; offset < length; offset += 64) {
    final words = List<int>.generate(
      16,
      (index) => view.getUint32(offset + index * 4, Endian.little),
    );
    var a = a0;
    var b = b0;
    var c = c0;
    var d = d0;
    for (var index = 0; index < 64; index += 1) {
      final step = _step(index, b, c, d);
      final sum = _mask(a + step.$1 + _sine[index] + words[step.$2]);
      final rotated = _rotateLeft(sum, _shift[index]);
      a = d;
      d = c;
      c = b;
      b = _mask(b + rotated);
    }
    a0 = _mask(a0 + a);
    b0 = _mask(b0 + b);
    c0 = _mask(c0 + c);
    d0 = _mask(d0 + d);
  }

  final digest = Uint8List(16);
  final digestView = ByteData.sublistView(digest);
  digestView.setUint32(0, a0, Endian.little);
  digestView.setUint32(4, b0, Endian.little);
  digestView.setUint32(8, c0, Endian.little);
  digestView.setUint32(12, d0, Endian.little);
  return digest.map((byte) => byte.toRadixString(16).padLeft(2, '0')).join();
}

(int, int) _step(int index, int b, int c, int d) {
  if (index < 16) {
    return (_mask((b & c) | (~b & d)), index);
  }
  if (index < 32) {
    return (_mask((d & b) | (~d & c)), (5 * index + 1) % 16);
  }
  if (index < 48) {
    return (_mask(b ^ c ^ d), (3 * index + 5) % 16);
  }
  return (_mask(c ^ (b | ~d)), (7 * index) % 16);
}

int _rotateLeft(int value, int bits) {
  final masked = _mask(value);
  return _mask((masked << bits) | (masked >> (32 - bits)));
}
