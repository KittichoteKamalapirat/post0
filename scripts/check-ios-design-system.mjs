import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../apps/ios/Postiz/', import.meta.url));

function* swiftSources(folder) {
  for (const item of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, item.name);
    if (item.isDirectory() && !item.name.endsWith('.xcassets')) {
      yield* swiftSources(path);
    } else if (item.name.endsWith('.swift')) {
      yield path;
    }
  }
}

// A source-level guard for the specific regressions covered by the iOS guide.
const rules = [
  [/\bPost0Design\.accent\b|\bstatic\s+let\s+accent\b/, 'Use a named interaction or status role.'],
  [/\.(red|pink|green|orange|accentColor)\b/, 'Use Post0Design status colors or a native destructive role.'],
  [/\.tint\(\s*Post0Design\.(failure|attention|success|instagram|tiktok|youtube)\b/, 'Use ink for control tint.'],
  [/["']PlatformYouTube["']/, 'Use the rounded SourceYouTube asset.'],
];

let violations = 0;
for (const path of swiftSources(root)) {
  const file = relative(root, path);
  const ownsPalette = ['App/Post0Design.swift', 'App/GoogleSignInControl.swift'].includes(file);
  const lines = readFileSync(path, 'utf8').split('\n');
  lines.forEach((line, index) => {
    const source = line.split('//')[0];
    const report = message => {
      console.error(`${file}:${index + 1}  ${message}`);
      violations++;
    };
    if (!ownsPalette && /\b(?:UI)?Color\(\s*(?:red|hue|white):/.test(source)) {
      report('Define numeric colors in Post0Design.swift.');
    }
    for (const [pattern, message] of rules) {
      if (pattern.test(source)) report(message);
    }
  });
}
if (violations) process.exitCode = 1;
else console.log('Post0 iOS design checks passed.');
