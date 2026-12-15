# Contributing

## Setup
1. Clone: `git clone https://github.com/Liquid-Protocol-Ops/SDK.git`
2. Install: `npm install`
3. Build: `npm run build`
4. Test: `npm test`

## PR Requirements
- Tests pass (`npm test`)
- Types check (`npx tsc --noEmit`)
- Build succeeds (`npm run build`)

## Releasing
Releases publish to npm from GitHub Actions (`.github/workflows/publish.yml`), not from a laptop.
1. Bump `version` in `package.json` and date the entry in `CHANGELOG.md`, then merge to `main`.
2. Push a tag that matches the version, e.g. `git tag v1.8.0 && git push origin v1.8.0`.
3. The workflow checks the tag matches `package.json` and is on `main`, builds, tests, and runs `npm publish --provenance`.

It needs a repo secret `NPM_TOKEN`: an npm granular access token with read and write access to `liquid-sdk`.
