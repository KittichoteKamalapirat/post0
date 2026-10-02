#!/bin/bash
set -euo pipefail

ios_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
project="$ios_root/Postiz.xcodeproj"
derived_data="${TMPDIR:-/tmp}/postiz-ios-mvp-derived-data"

if ! xcodebuild -quiet -project "$project" -scheme Postiz -destination 'generic/platform=iOS Simulator' -derivedDataPath "$derived_data" CODE_SIGNING_ALLOWED=NO build; then
  echo 'NOT VERIFIED: generic iOS Simulator build failed.' >&2
  exit 1
fi

if ! devices="$(xcrun simctl list devices available -j 2>/dev/null)"; then
  echo 'INCONCLUSIVE: generic build passed, but CoreSimulatorService is unavailable.' >&2
  exit 2
fi

simulator_id="$(printf '%s' "$devices" | ruby -rjson -e 'data = JSON.parse(STDIN.read); devices = data.fetch("devices").values.flatten; device = devices.find { |item| item["state"] == "Booted" } || devices.find { |item| item["isAvailable"] && item["name"].include?("iPhone") }; puts device.fetch("udid", "") if device')"
if [[ -z "$simulator_id" ]]; then
  echo 'INCONCLUSIVE: generic build passed, but no iPhone Simulator is available.' >&2
  exit 2
fi

if ! xcodebuild -quiet -project "$project" -scheme Postiz -destination "platform=iOS Simulator,id=$simulator_id" -derivedDataPath "$derived_data" CODE_SIGNING_ALLOWED=NO test; then
  echo 'NOT VERIFIED: unit or UI tests failed.' >&2
  exit 1
fi

echo 'VERIFIED: generic iOS Simulator build and unit/UI tests passed.'
