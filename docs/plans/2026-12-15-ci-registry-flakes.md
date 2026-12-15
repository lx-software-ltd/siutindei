# Plan: Stop Android builds hitting Maven Central's rate limit

**Status**: Done
**Zone**: red

The user asked to fix pull requests 1102 and 1103 so the failures do not
come back. That request covers `scripts/ci/**` and `scripts/deploy/**`
for this mirror. Workflow templates stay as they are. Pull request 1102
failed because `repo.maven.apache.org` returned HTTP 429 after the
existing three waits. Pull request 1103 failed because `npm audit`
exited 135; that retry lives in `lx-software-ltd/actions`, not here.

## Goal

Android Gradle builds take Maven Central artifacts from Google's mirror.
Maven Central stays last, for a file the mirror does not have yet.
Flutter's included Gradle build, which declares no plugin repositories,
gets the mirror in front of the Plugin Portal so the portal does not
redirect those artifacts to Maven Central.

## Non-goals

- Changing release signing, the Play upload, or the iOS build.
- Changing unmarked lines in the shared workflow templates.
- Removing the existing 429 wait. It remains for a 429 that still appears.
- Retrying `npm audit` in this repository.

## Files

- `scripts/ci/maven-central-mirror.init.gradle`
- `scripts/ci/install-maven-mirror.sh`
- `scripts/ci/build-android-apk.sh`
- `scripts/ci/build-android-apk.test.sh`
- `scripts/deploy/build-mobile-release.sh`

## Invariants this change preserves

- A build that fails for any reason other than HTTP 429 still fails on
  the first attempt.
- The debug APK step still runs `flutter build apk --debug`.
- The release step still runs `scripts/deploy/build-mobile-release.sh appbundle`.
- `deploy-mobile.yml` and `test.yml` are unchanged.
- The init script is installed only by those two entry points, into
  `GRADLE_USER_HOME` or `~/.gradle`.

## Done when

`bash scripts/ci/build-android-apk.test.sh` passes. The harness proves
the init script is installed for the debug build and the release
bundle, and that it names the mirror, the disabled-repository fallback,
and the Plugin Portal. A 429 followed by success still retries once.
A compile error does not retry.

## Rollback

Revert the commit. The next Android build uses Maven Central directly
again, with the existing wait.

## Open questions

None.
