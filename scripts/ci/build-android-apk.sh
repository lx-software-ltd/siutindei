#!/usr/bin/env bash
# Shell for the debug APK step. The workflow command stays
# `flutter build apk --debug`; this wrapper only adds a wait when Maven
# Central answers 429. Flutter's own retry is 100ms, which is still inside
# the limit. Argument 1, when GitHub Actions passes it, is that command.
set -euo pipefail

# shellcheck source=retry-maven-429.sh
source "$(cd "$(dirname "$0")" && pwd)/retry-maven-429.sh"

export RETRY_MAVEN_LABEL="Android debug APK build"
command_file="${1:-}"
if [ -n "$command_file" ]; then
  retry_maven_429 bash --noprofile --norc -e -o pipefail "$command_file"
else
  retry_maven_429 flutter build apk --debug
fi
