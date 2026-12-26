# 9Meta Sang: fork operations and security

Source: [Tio-dev71/9Meta](https://github.com/Tio-dev71/9Meta), upstream base
\`d19e3142591e6203e1c2ee892257f66544098bb2\`. This is an independently
hardened fork. Upstream \`README.md\` and \`package.json\` declare MIT, but the
inspected upstream commit did not include a standalone \`LICENSE\`. Preserve
origin/author attribution and verify rights before distributing binaries.

## Operational boundaries

- GitHub Issues: [Curren Growth #2264](https://github.com/sangtrx/sang-workspace/issues/2264).
- The existing Curren Social Factory/Postiz remain responsible for authorized
  social publishing. This fork is **not** a replacement posting scheduler.
- No automatic updater, release publishing, SCP to upstream VPS, or campaign
  activation runs from this fork. The inherited upstream release workflow was
  deleted; fork CI has read-only GitHub permissions.
- Build/tests must not use live social accounts or real customer datasets.
  External messaging and campaign actions need their own explicit authorization.

## Development and isolated verification

Requires Node.js 24, npm and a supported x64 host. Source is pinned to Electron
45 while BrowserView is still available; migrating to WebContentsView and async
safeStorage APIs is required before Electron 47 and Electron 46 respectively.

\`\`\`bash
npm ci
npm test
NINEMETA_SMOKE_TEST=1 xvfb-run -a node_modules/electron/dist/electron . --no-sandbox --disable-gpu
npm run build:linux -- --publish never
\`\`\`

The smoke flag ensures embedded social sites load \`about:blank\`; it exits
after verifying the trusted shell's sandbox, IPC bridge and profile UI. The
\`--no-sandbox\` flag is **only** for isolated CI/container/root GUI testing.
Do not use \`--no-sandbox\` for normal interactive sessions.

## Credentials

AI keys and proxy strings are stored in Electron \`safeStorage\` ciphertext when
an OS keyring provides actual encryption. Linux \`basic_text\` is **not**
accepted as secure encryption. When no secure keyring is available, credentials
remain only in this process's memory and are lost at exit; the UI says so.
Old plaintext workspace entries are migrated on first read and old Chromium
\`AI_API_KEY\`/\`mp_profiles\` localStorage keys are cleared after import.
Existing filesystem snapshots or deleted SQLite pages may still contain
historical plaintext. For migrated installations, rotate old sensitive keys
and review backups; this migration does not claim secure erasure.

Workspace files are atomically saved with mode 0600. A protected secret that
cannot be decrypted is kept encrypted during unrelated workspace edits rather
than silently destroyed. Native desktop keychain access depends on the user
session; test macOS/Windows keyrings before public releases.

## Release status

This branch is **not** an approved production release. Preserve the following
gates: independent security review, Linux+Windows+macOS GUI verification,
build-chain advisories/lockfile review, license and attribution verification,
and the owner-approved social-platform use cases. GitHub Actions CI only runs
syntax, regression and production dependency audit; it does not deploy.

## Multi-platform integration QA

PR CI builds unsigned, internal-only Linux AppImage, Windows NSIS, and macOS
universal DMG on native GitHub-hosted runners. It does not upload, release or
deploy artifacts. A passing build is not evidence of successful interactive
login, OS keyring availability, native accessibility, Apple notarization, or
Windows code signing. Those remain manual acceptance gates.

All upstream metadata and the original author's README are retained. The
fork declares a separate application ID to avoid overwriting the upstream
application's user-data directory. Do not copy third-party secrets or profiles
between those application IDs.

Attribution details and the limitations of the upstream license evidence are recorded in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Build tool dependency risk

The build chain pins a narrowly scoped npm tar override to 8.2.1 because
electron-builder 26.18.1 and node-gyp otherwise resolve vulnerable tar 7.x.
This override requires Node.js 22+; use Node 24. It was validated with npm
tests and an isolated Linux AppImage build. Native Windows/macOS CI packaging
must also pass on the same lockfile before accepting this change.

The remaining npm audit alerts are in development/packaging dependencies.
A zero-finding production dependency audit is not a clean toolchain audit.

Artifact builds remain internal and unsigned. A successful package build
does not authorize public distribution or real social-account login.

## macOS packaging repair

Upstream icon.png was JPEG-encoded bytes despite the .png extension.
electron-builder 26 correctly refused to convert it to an Apple ICNS icon.
The fork converted the original image art into a real RGBA PNG at 1024x1024,
preserving the visual subject. A regression now checks PNG signature, IHDR and
dimensions. The original icon.ico remains unchanged.

## Campaigns and delivery evidence

The fork preserves CRM, profiles, quick replies, campaign drafts and a local
review checklist. Automatic Zalo Web bulk send and send-to-every-account modes
have been removed, including fail-closed legacy IPC handlers. Old campaigns
that request those modes are paused rather than resumed.

"Assist" only creates idempotent pending_manual records for human review.
It never invokes the social provider or claims a delivery receipt.
Historical 'sent' entries originated from unverified upstream UI automation,
so the dashboard labels those as legacy/unverified. This is not a delivery
ledger, and it must not be linked to Curren's verified conversion metrics.
Any authorized publication pipeline remains separate in Curren Social Factory.
