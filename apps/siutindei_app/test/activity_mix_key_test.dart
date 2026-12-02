import 'package:flutter_test/flutter_test.dart';
import 'package:siutindei_app/services/activity_mix_key.dart';

void main() {
  test('activityMixKey matches the SHA-256 of the activity id', () {
    expect(
      activityMixKey('00000000-0000-4000-8000-000000000001'),
      '11e594f481958c10e3015d0bf0447a22f068a8a647f475df15ce2c7ab4b8f3f1',
    );
    expect(
      activityMixKey(''),
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });
}
