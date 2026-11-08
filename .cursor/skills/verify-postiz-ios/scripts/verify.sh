#!/bin/bash
set -euo pipefail

skill_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
repo_root="$(cd "$skill_root/../../.." && pwd)"
ios_root="$repo_root/apps/ios"
project="$ios_root/Postiz.xcodeproj"
scheme="Postiz"
target="${1:-doctor}"

simulator_id() {
  xcrun simctl list devices available -j | ruby -rjson -e '
    data = JSON.parse(STDIN.read)
    devices = data.fetch("devices").values.flatten
    device = devices.find { |item| item["state"] == "Booted" && item["name"].include?("iPhone") } ||
      devices.find { |item| item["isAvailable"] && item["name"].include?("iPhone") }
    abort "No available iPhone Simulator" unless device
    puts device.fetch("udid")
  '
}

doctor() {
  test -f "$project/project.pbxproj"
  test -f "$ios_root/Postiz/Resources/Info.plist"
  xcodebuild -version
  xcodebuild -list -json -project "$project" | ruby -rjson -e '
    data = JSON.parse(STDIN.read)
    abort "Postiz scheme is missing" unless data.dig("project", "schemes")&.include?("Postiz")
    puts "Project and Postiz scheme found"
  '
  plutil -lint "$ios_root/Postiz/Resources/Info.plist"
  id="$(simulator_id)"
  xcrun simctl list devices available | grep "$id"
  echo "Doctor passed with Simulator $id"
}

case "$target" in
  doctor)
    doctor
    ;;
  signed-out|composer)
    doctor
    run_id="$(date -u +%Y%m%dT%H%M%SZ)-$target"
    artifact_dir="$repo_root/.verification-artifacts/postiz-ios/$run_id"
    work_dir="$(mktemp -d "${TMPDIR:-/tmp}/postiz-verify.XXXXXX")"
    trap 'rm -rf "$work_dir"' EXIT
    mkdir -p "$artifact_dir"
    id="$(simulator_id)"
    if [[ "$target" == "signed-out" ]]; then
      test_name="PostizUITests/PostizUITests/testFixtureLaunchShowsSignedOutShell"
    else
      test_name="PostizUITests/PostizUITests/testAuthenticatedFixtureShowsNativeComposerAndAccounts"
    fi
    {
      echo "target=$target"
      echo "simulator=$id"
      echo "test=$test_name"
      xcodebuild -project "$project" -scheme "$scheme" \
        -destination "platform=iOS Simulator,id=$id" \
        -derivedDataPath "$work_dir/DerivedData" \
        -resultBundlePath "$artifact_dir/Test.xcresult" \
        CODE_SIGNING_ALLOWED=NO \
        -only-testing:"$test_name" test
      echo "exit=0"
    } 2>&1 | tee "$artifact_dir/command.log"
    test -d "$artifact_dir/Test.xcresult"
    echo "Evidence retained at $artifact_dir"
    ;;
  all)
    doctor
    bash "$ios_root/scripts/verify-ios-mvp.sh"
    ;;
  *)
    echo "Usage: verify.sh doctor|signed-out|composer|all" >&2
    exit 64
    ;;
esac
