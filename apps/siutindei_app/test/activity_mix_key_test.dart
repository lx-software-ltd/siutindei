import 'package:flutter_test/flutter_test.dart';
import 'package:siutindei_app/services/activity_mix_key.dart';

void main() {
  test('activityMixKey matches the MD5 of the activity id', () {
    expect(
      activityMixKey('00000000-0000-4000-8000-000000000001'),
      '459c7999f440244b163b38e375fededd',
    );
    expect(
      activityMixKey(''),
      'd41d8cd98f00b204e9800998ecf8427e',
    );
  });
}
