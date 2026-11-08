#!/bin/bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
ios_root="$repo_root/apps/ios"
derived_data="${POST0_E2E_DERIVED_DATA:-$ios_root/build/e2e}"
app_path="$derived_data/Build/Products/Debug-iphonesimulator/Post0.app"
provider="${POST0_E2E_PROVIDER:-google}"

if [[ "${POST0_E2E_LIVE_AUTH:-}" != "1" ]]; then
  echo 'INCONCLUSIVE: set POST0_E2E_LIVE_AUTH=1 to authorize real provider authentication.' >&2
  exit 2
fi

if [[ "$provider" != "google" && "$provider" != "apple" ]]; then
  echo 'NOT VERIFIED: POST0_E2E_PROVIDER must be google or apple.' >&2
  exit 1
fi

xcodebuild \
  -quiet \
  -project "$ios_root/Postiz.xcodeproj" \
  -scheme Postiz \
  -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath "$derived_data" \
  build

if [[ ! -d "$app_path" ]]; then
  echo "NOT VERIFIED: expected simulator app was not produced at $app_path" >&2
  exit 1
fi

cd "$repo_root"
POST0_E2E_APP_PATH="$app_path" POST0_E2E_PROVIDER="$provider" pnpm exec e2e run tests/ios-native-auth.e2e.ts --target ios --workers 1 --retries 0 --no-cache --debug
