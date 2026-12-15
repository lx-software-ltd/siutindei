#!/usr/bin/env bash
# Install the Maven Central mirror where Gradle loads init scripts.
set -euo pipefail

ci_dir="$(cd "$(dirname "$0")" && pwd)"
home="${GRADLE_USER_HOME:-$HOME/.gradle}"
mkdir -p "$home/init.d"
cp "$ci_dir/maven-central-mirror.init.gradle" \
  "$home/init.d/maven-central-mirror.init.gradle"
