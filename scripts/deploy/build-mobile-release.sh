#!/usr/bin/env bash
# Build a mobile release. The Amplify defines file is optional.
set -euo pipefail
kind="${1:?ipa or appbundle}"
root="$(cd "$(dirname "$0")/../.." && pwd)"
# shellcheck source=../ci/retry-maven-429.sh
source "$root/scripts/ci/retry-maven-429.sh"
cd "${APP_DIRECTORY:?}"
defines=()
if [ -f build/amplify-defines.json ]; then
  defines+=(--dart-define-from-file=build/amplify-defines.json)
fi
common=(
  --dart-define="AMPLIFY_API_KEY=${AMPLIFY_API_KEY:-}"
  --dart-define="FIREBASE_API_KEY=${FIREBASE_API_KEY:-}"
  --dart-define="FIREBASE_PROJECT_ID=${FIREBASE_PROJECT_ID:-}"
  --dart-define="FIREBASE_MESSAGING_SENDER_ID=${FIREBASE_MESSAGING_SENDER_ID:-}"
  --dart-define="FIREBASE_STORAGE_BUCKET=${FIREBASE_STORAGE_BUCKET:-}"
  --dart-define="FIREBASE_APP_CHECK_DEBUG=${FIREBASE_APP_CHECK_DEBUG:-}"
)
case "$kind" in
  ipa)
    flutter build ipa --release --export-options-plist=ios/ExportOptions.plist \
      "${defines[@]}" "${common[@]}" \
      --dart-define="FIREBASE_IOS_APP_ID=${FIREBASE_IOS_APP_ID:-}" \
      --dart-define="FIREBASE_IOS_BUNDLE_ID=${FIREBASE_IOS_BUNDLE_ID:-}"
    ;;
  appbundle)
    # Maven Central 429s survive Gradle's in-build retries. The mirror is
    # installed first. Flutter then starts another build after 100ms, so
    # wait before that next build when a 429 still appears.
    bash "$root/scripts/ci/install-maven-mirror.sh"
    export RETRY_MAVEN_LABEL="Android release bundle build"
    retry_maven_429 flutter build appbundle --release \
      "${defines[@]}" "${common[@]}" \
      --dart-define="FIREBASE_ANDROID_APP_ID=${FIREBASE_ANDROID_APP_ID:-}"
    ;;
  *)
    echo "build-mobile-release.sh expects ipa or appbundle" >&2
    exit 1
    ;;
esac
