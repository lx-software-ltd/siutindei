# Plan: Retry Android builds after a Maven Central 429

**Status**: Done
**Zone**: red

The user asked to fix the Deploy Mobile App failure. That approval covers
`.github/workflows/test.yml`, `scripts/ci/**`, and `scripts/deploy/**` for
this retry only. `deploy-mobile.yml` stays on the shared template.

## Goal

When Maven Central returns HTTP 429, wait before another Android build.
Gradle already retries inside one build. Flutter's own retry is 100ms,
which is still inside the limit.

## Non-goals

- Changing the release signing, Play upload, or iOS build.
- Changing unmarked lines in the shared workflow templates.
- Raising Gradle's in-build retry count.

## Files

- `scripts/ci/retry-maven-429.sh`
- `scripts/ci/build-android-apk.sh`
- `scripts/ci/build-android-apk.test.sh`
- `scripts/deploy/build-mobile-release.sh`
- `.github/workflows/test.yml`

## Invariants this change preserves

- A build that fails for any reason other than HTTP 429 still fails on
  the first attempt.
- The debug APK step still runs `flutter build apk --debug`.
- The release step still runs `scripts/deploy/build-mobile-release.sh appbundle`.
- `deploy-mobile.yml` is unchanged.

## Done when

`bash scripts/ci/build-android-apk.test.sh` passes. A 429 followed by
success retries once. A compile error does not retry. Three 429s fail.

## Rollback

Revert the commit. The next Android build returns to Flutter's 100ms retry.

## Open questions

None.
