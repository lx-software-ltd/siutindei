import 'dart:convert';
import 'dart:typed_data';

/// SHA-256 hex of an activity id. Matches PostgreSQL
/// `encode(digest(id::text, 'sha256'), 'hex')`. The digest only
/// orders search rows.
String activityMixKey(String activityId) {
  return _sha256Hex(utf8.encode(activityId));
}

const List<int> _k = <int>[
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, //
  0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
  0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
  0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3,
  0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5,
  0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

int _mask(int value) => value & 0xFFFFFFFF;

int _rotr(int value, int bits) {
  final int masked = _mask(value);
  return _mask((masked >> bits) | (masked << (32 - bits)));
}

String _sha256Hex(List<int> bytes) {
  final int length = ((bytes.length + 8) >> 6 << 6) + 64;
  final Uint8List data = Uint8List(length);
  data.setRange(0, bytes.length, bytes);
  data[bytes.length] = 0x80;
  final ByteData view = data.buffer.asByteData();
  final int bits = bytes.length * 8;
  view.setUint32(length - 8, bits ~/ 0x100000000);
  view.setUint32(length - 4, _mask(bits));

  final List<int> hash = <int>[
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, //
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];
  final List<int> words = List<int>.filled(64, 0);
  for (int offset = 0; offset < length; offset += 64) {
    for (int index = 0; index < 16; index += 1) {
      words[index] = view.getUint32(offset + index * 4);
    }
    for (int index = 16; index < 64; index += 1) {
      final int earlier = words[index - 15];
      final int recent = words[index - 2];
      final int small = _rotr(earlier, 7) ^
          _rotr(earlier, 18) ^
          (earlier >> 3);
      final int large =
          _rotr(recent, 17) ^ _rotr(recent, 19) ^ (recent >> 10);
      words[index] = _mask(
        words[index - 16] + small + words[index - 7] + large,
      );
    }
    int a = hash[0];
    int b = hash[1];
    int c = hash[2];
    int d = hash[3];
    int e = hash[4];
    int f = hash[5];
    int g = hash[6];
    int h = hash[7];
    for (int index = 0; index < 64; index += 1) {
      final int upper = _rotr(e, 6) ^ _rotr(e, 11) ^ _rotr(e, 25);
      final int choose = _mask((e & f) ^ (~e & g));
      final int first = _mask(h + upper + choose + _k[index] + words[index]);
      final int lower = _rotr(a, 2) ^ _rotr(a, 13) ^ _rotr(a, 22);
      final int majority = _mask((a & b) ^ (a & c) ^ (b & c));
      final int second = _mask(lower + majority);
      h = g;
      g = f;
      f = e;
      e = _mask(d + first);
      d = c;
      c = b;
      b = a;
      a = _mask(first + second);
    }
    hash[0] = _mask(hash[0] + a);
    hash[1] = _mask(hash[1] + b);
    hash[2] = _mask(hash[2] + c);
    hash[3] = _mask(hash[3] + d);
    hash[4] = _mask(hash[4] + e);
    hash[5] = _mask(hash[5] + f);
    hash[6] = _mask(hash[6] + g);
    hash[7] = _mask(hash[7] + h);
  }

  final Uint8List digest = Uint8List(32);
  final ByteData digestView = digest.buffer.asByteData();
  for (int index = 0; index < 8; index += 1) {
    digestView.setUint32(index * 4, hash[index]);
  }
  return digest
      .map((int byte) => byte.toRadixString(16).padLeft(2, '0'))
      .join();
}
