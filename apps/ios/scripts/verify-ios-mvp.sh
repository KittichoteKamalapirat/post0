#!/bin/bash
set -euo pipefail

ios_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
project="$ios_root/Postiz.xcodeproj"
derived_data="$(mktemp -d "${TMPDIR:-/tmp}/postiz-ios-mvp-derived-data.XXXXXX")"
trap 'rm -rf -- "$derived_data"' EXIT

if ! xcodebuild -quiet -project "$project" -scheme Postiz -destination 'generic/platform=iOS Simulator' -derivedDataPath "$derived_data" CODE_SIGNING_ALLOWED=NO build; then
  echo 'NOT VERIFIED: generic iOS Simulator build failed.' >&2
  exit 1
fi

app_path="$derived_data/Build/Products/Debug-iphonesimulator/Post0.app"
app_plist="$app_path/Info.plist"

if [[ ! -f "$app_plist" ]]; then
  echo 'NOT VERIFIED: the generic build did not produce the expected Post0.app Info.plist.' >&2
  exit 1
fi

if ! plutil -convert json -o - "$app_plist" | ruby -rjson -e '
  plist = JSON.parse(STDIN.read)
  google_scheme = "com.googleusercontent.apps.505093554934-us6sdb18h2ecsr85mn3mfj5hvu2bp4ne"
  schemes = Array(plist["CFBundleURLTypes"]).flat_map { |entry| Array(entry["CFBundleURLSchemes"]) }
  checks = {
    "bundle identifier" => [plist["CFBundleIdentifier"], "com.kittishane.post0"],
    "Google iOS client" => [plist["GIDClientID"], "505093554934-us6sdb18h2ecsr85mn3mfj5hvu2bp4ne.apps.googleusercontent.com"],
    "Google server client" => [plist["GIDServerClientID"], "505093554934-alkd3pekt0ss6lbg7o9s37tff30quhm8.apps.googleusercontent.com"],
    "Google callback scheme" => [schemes.include?(google_scheme) ? google_scheme : nil, google_scheme],
    "API URL" => [plist["PostizAPIURL"], "https://post0.ai/api"],
    "frontend URL" => [plist["PostizFrontendURL"], "https://post0.ai"]
  }

  if JSON.generate(plist).include?("$(")
    warn "Processed app Info.plist contains an unresolved build-setting substitution."
    exit 1
  end

  mismatches = checks.select { |_label, values| values[0] != values[1] }
  unless mismatches.empty?
    warn "Processed app Info.plist does not match production: #{mismatches.keys.join(", ")}."
    exit 1
  end
'; then
  echo 'NOT VERIFIED: resolved native authentication configuration is invalid.' >&2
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

echo 'VERIFIED: generic iOS Simulator build, resolved production auth configuration, and unit/UI tests passed.'
