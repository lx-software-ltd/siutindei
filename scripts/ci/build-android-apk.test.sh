#!/usr/bin/env bash
# Exercise the 429 retry without Flutter or Gradle.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
script="$root/scripts/ci/build-android-apk.sh"
release="$root/scripts/deploy/build-mobile-release.sh"
mirror="$root/scripts/ci/maven-central-mirror.init.gradle"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
export GRADLE_USER_HOME="$tmp/gradle"

cat >"$tmp/flutter" <<'EOF'
#!/usr/bin/env bash
count_file="${FLUTTER_STUB_COUNT}"
count=0
if [ -f "$count_file" ]; then
  count="$(cat "$count_file")"
fi
count=$((count + 1))
printf '%s' "$count" >"$count_file"
mode="${FLUTTER_STUB_MODE}"
if [ "$mode" = "fail-then-ok" ] && [ "$count" -ge 2 ]; then
  exit 0
fi
if [ "$mode" = "compile-error" ]; then
  echo "error: unresolved reference" >&2
  exit 7
fi
echo "Could not GET 'https://repo.maven.apache.org/maven2/kotlin-gradle-plugins-bom-2.2.20.pom'. Received status code 429 from server: Too Many Requests" >&2
exit 1
EOF
chmod +x "$tmp/flutter" "$script" "$release"

export PATH="$tmp:$PATH"
export ANDROID_APK_ATTEMPTS=3
export ANDROID_APK_LOG="$tmp/build.log"
export ANDROID_APK_SLEEP=true
export FLUTTER_STUB_COUNT="$tmp/count"

export FLUTTER_STUB_MODE=fail-then-ok
"$script"
test "$(cat "$tmp/count")" = "2"
installed="$GRADLE_USER_HOME/init.d/maven-central-mirror.init.gradle"
cmp "$mirror" "$installed"
grep -q 'maven-central.storage-download.googleapis.com/maven2/' "$installed"
grep -q 'allowInsecureContinueWhenDisabled' "$installed"
grep -q 'gradlePluginPortal()' "$installed"

export FLUTTER_STUB_MODE=compile-error
rm -f "$tmp/count"
set +e
"$script"
status=$?
set -e
test "$status" = "7"
test "$(cat "$tmp/count")" = "1"

export FLUTTER_STUB_MODE=always-429
rm -f "$tmp/count"
set +e
"$script"
status=$?
set -e
test "$status" = "1"
test "$(cat "$tmp/count")" = "3"

cat >"$tmp/build-step.sh" <<'EOF'
#!/usr/bin/env bash
exec flutter build apk --debug
EOF
chmod +x "$tmp/build-step.sh"
export FLUTTER_STUB_MODE=fail-then-ok
rm -f "$tmp/count"
"$script" "$tmp/build-step.sh"
test "$(cat "$tmp/count")" = "2"

mkdir -p "$tmp/app"
export APP_DIRECTORY="$tmp/app"
export FLUTTER_STUB_MODE=fail-then-ok
rm -f "$tmp/count"
rm -rf "$GRADLE_USER_HOME"
"$release" appbundle
test "$(cat "$tmp/count")" = "2"
cmp "$mirror" "$GRADLE_USER_HOME/init.d/maven-central-mirror.init.gradle"

export FLUTTER_STUB_MODE=compile-error
rm -f "$tmp/count"
set +e
"$release" appbundle
status=$?
set -e
test "$status" = "7"
test "$(cat "$tmp/count")" = "1"

echo "build-android-apk retry checks passed"
