#!/usr/bin/env bash
# Model-check PublishLoop.tla, one TLC run per rule, and print PASS or FAIL for each.
# Usage: formal/post0-publish-loop/run.sh [Rule ...]   (default: every rule)
# Traces of failing rules go to formal/post0-publish-loop/out/<Rule>.out.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
CACHE="${XDG_CACHE_HOME:-$HOME/.cache}/postiz-formal"
TLA_VERSION="1.7.4"
JRE_VERSION="21.0.5+11"
RULES=(TypeOK AtMostOncePerPost EverySendAllowed RecordedIdIsOwn CommentRepliesToPrevious DoneMeansAllRecorded)
[ "$#" -gt 0 ] && RULES=("$@")

mkdir -p "$CACHE" "$HERE/out"

JAR="$CACHE/tla2tools-$TLA_VERSION.jar"
if [ ! -f "$JAR" ]; then
  curl -fsSL -o "$JAR.tmp" "https://github.com/tlaplus/tlaplus/releases/download/v$TLA_VERSION/tla2tools.jar"
  mv "$JAR.tmp" "$JAR"
fi

if java -version >/dev/null 2>&1; then
  JAVA=java
else
  case "$(uname -s)" in Darwin) os=mac ;; Linux) os=linux ;; *) echo "unsupported OS" >&2; exit 2 ;; esac
  case "$(uname -m)" in arm64|aarch64) arch=aarch64 ;; x86_64) arch=x64 ;; *) echo "unsupported CPU" >&2; exit 2 ;; esac
  JRE_DIR="$CACHE/jre-$JRE_VERSION-$os-$arch"
  if [ ! -d "$JRE_DIR" ]; then
    mkdir -p "$JRE_DIR.tmp"
    curl -fsSL "https://api.adoptium.net/v3/binary/version/jdk-${JRE_VERSION/+/%2B}/$os/$arch/jre/hotspot/normal/eclipse" \
      | tar -xz -C "$JRE_DIR.tmp" --strip-components=1
    mv "$JRE_DIR.tmp" "$JRE_DIR"
  fi
  if [ -x "$JRE_DIR/Contents/Home/bin/java" ]; then JAVA="$JRE_DIR/Contents/Home/bin/java"; else JAVA="$JRE_DIR/bin/java"; fi
fi

status=0
for rule in "${RULES[@]}"; do
  cfg="$HERE/out/$rule.cfg"
  printf 'SPECIFICATION Spec\nCONSTANTS\n  NPosts = 3\n  Iterations = 5\nINVARIANT %s\n' "$rule" > "$cfg"
  if (cd "$HERE" && "$JAVA" -XX:+UseParallelGC -cp "$JAR" tlc2.TLC -deadlock -workers auto \
        -metadir "$HERE/out/states-$rule" -config "$cfg" PublishLoop.tla) > "$HERE/out/$rule.out" 2>&1; then
    echo "PASS  $rule  ($(grep -Eo '[0-9,]+ distinct states found' "$HERE/out/$rule.out" | head -1))"
  elif grep -q "is violated" "$HERE/out/$rule.out"; then
    echo "FAIL  $rule  (trace: formal/post0-publish-loop/out/$rule.out)"
    status=1
  else
    echo "ERROR $rule  (TLC did not finish: formal/post0-publish-loop/out/$rule.out)"
    status=2
  fi
  rm -rf "$HERE/out/states-$rule"
done
exit $status
