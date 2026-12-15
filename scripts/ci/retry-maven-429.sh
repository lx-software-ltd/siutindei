#!/usr/bin/env bash
# Retry a command when its log shows Maven Central HTTP 429.
# The mirror init script is installed first. This wait is for a 429 that
# still reaches Maven Central. Gradle already retries inside one build.
retry_maven_429() {
  local max_attempts="${ANDROID_APK_ATTEMPTS:-3}"
  local log="${ANDROID_APK_LOG:-/tmp/android-apk-build.log}"
  local sleep_cmd="${ANDROID_APK_SLEEP:-sleep}"
  local label="${RETRY_MAVEN_LABEL:-Android Gradle build}"
  local attempt=1
  local status
  while true; do
    set +e
    "$@" 2>&1 | tee "$log"
    status="${PIPESTATUS[0]}"
    set -e
    if [ "$status" -eq 0 ]; then
      exit 0
    fi
    if ! grep -q "status code 429" "$log"; then
      exit "$status"
    fi
    if [ "$attempt" -ge "$max_attempts" ]; then
      echo "${label} still hit Maven Central HTTP 429 after ${attempt} attempts." >&2
      exit "$status"
    fi
    wait_seconds=$((attempt * 90))
    echo "Maven Central returned 429. Waiting ${wait_seconds}s before attempt $((attempt + 1))." >&2
    "$sleep_cmd" "$wait_seconds"
    attempt=$((attempt + 1))
  done
}
