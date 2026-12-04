# Branches, versions and releases

How work moves from an idea to a TV Timer update in the Samsung store. Adopted 2026-12-04, for version 1.0.0 onward.

## The short version

- **`main`** is the source of truth. All new work lands here, through pull requests.
- **`release/X.Y`** is cut from `main` when a version is ready to go to the store. It holds that version while it's prepared, reviewed and fixed; then it's merged back into `main`.
- **Tags** (`v1.0.0`, `v1.0.1`, …) mark the exact commit uploaded to Seller Office. A tag never moves.
- **Short-lived branches** carry every change: off `main` for new work, or off a release branch for that release.

```
main ──●──────●──────────────●─────────●───── (new features for 1.1 keep landing)
        \                   /
release/1.0 ●──●──●────────●   (store prep, review fixes)
                   │       │
                tag v1.0.0  tag v1.0.1 (a fix after launch)
```

## Branches

| Branch | What it's for | Lives |
|---|---|---|
| `main` | The newest code, always building and passing `npm run check`. Next version's features go here. | Forever |
| `release/X.Y` | One store version line: 1.0, 1.1, … Only work for that release: store assets, review fixes, bug fixes for what's live. No new features. | Until the next release line replaces it; then it can be deleted (its tags stay) |
| `feature/…`, `fix/…`, `docs/…` | One change each. Branch off `main`, or off `release/X.Y` for release work. | Deleted once merged |

Tags: `v1-legacy` marks the original, never-published app (commit `37e4ee2`). Release tags are `vMAJOR.MINOR.PATCH`.

## Where does my change go?

| The change is… | Branch off | Pull request into | Then |
|---|---|---|---|
| A new feature or improvement for a future version | `main` | `main` | Ships with the next release line (1.1, 1.2, …) |
| Store prep for the release being prepared (icon, listing, screenshots, privacy page) | `release/1.0` | `release/1.0` | Goes up with that release |
| A fix the store review asks for | `release/1.0` | `release/1.0` | Re-upload; merge `release/1.0` into `main` afterwards |
| A bug in the version that's live in the store | `release/1.0` (from its latest tag) | `release/1.0` | Released as a patch (1.0.1), then merged into `main` |
| A bug found on `main` that also affects the live version | `release/1.0` | `release/1.0` | Fix it on the release branch first, then merge into `main`, so the fix is in both |

The rule of thumb: **fixes flow from the release branch into `main`, never the other way.** Cherry-picking from `main` into a release branch is allowed for a small fix that was written on `main` first, but say so in the pull request.

## Versions

Semantic versions, `MAJOR.MINOR.PATCH`, set in `package.json` (the build copies it into `config.xml`):

- **Patch** (1.0.0 → 1.0.1): bug fixes only, made on the release branch.
- **Minor** (1.0 → 1.1): new features from `main`, in a new release branch.
- **Major** (1.x → 2.0): a big change in what the app is or how it stores data.

Samsung needs every new upload to have a **higher version** than the last one in the store. Bump the version on the release branch as the first commit of each new upload, never on `main` alone. If Seller Office refuses the same version again after a rejection, bump the patch number.

`main` keeps the version of the last release branch cut from it until the next one is cut. The release branch's first commit sets the new number (for example `release/1.1` starts by setting 1.1.0).

## Releasing a version, step by step

### 1. Cut the release branch

When `main` has everything planned for the version and it's been tried on the TV:

```bash
git checkout main && git pull
git checkout -b release/1.1
npm version 1.1.0 --no-git-tag-version   # package.json + lock; the build syncs config.xml
git commit -am "Version 1.1.0" && git push -u origin release/1.1
```

### 2. Prepare it

On short branches off the release branch, merged by pull request:
- Store assets: `npm run icon`, `npm run screenshots` (`store/screenshots/`), the listing text in `store/`.
- Update the README and `docs/REWRITE_PLAN.md` if features changed.
- `npm run check` must pass.

### 3. Test the exact build

1. `npm run build`, then install `dist/` on the TV (uninstall first if the TV has a higher version).
2. Go through `store/CHECKLIST.md`.
3. On at least two TV model years where possible (Samsung's Remote Test Lab counts).

### 4. Package, upload and tag

1. `npm run package` (or build and sign `dist/` in the Tizen VS Code extension) with the Samsung certificate profile.
2. Upload the `.wgt` and the listing in Seller Office.
3. Tag the commit that built it, and push the tag:

```bash
git tag -a v1.1.0 -m "TV Timer 1.1.0, submitted to Seller Office"
git push origin v1.1.0
```

Every upload gets its own tag. If the review rejects it, fix on the release branch, bump the version if needed, upload again and tag that commit.

### 5. After it's approved

Merge the release branch back into `main` with a pull request (`release/1.1` → `main`), so every review fix reaches `main`. Keep the release branch for patches until the next version replaces it.

### 6. A patch for the live version

```bash
git checkout release/1.0 && git pull
git checkout -b fix/alarm-volume
# fix, test, then a pull request into release/1.0
# then on release/1.0: npm version 1.0.1, build, test, upload, tag v1.0.1
# then a pull request release/1.0 → main
```

## Housekeeping

- Delete short branches after merging (GitHub's "Delete branch" button, or `git push origin --delete <branch>`).
- Delete an old `release/X.Y` once the next release has replaced it in the store; its tags keep every shipped version reachable.
- `dist/` and `.vscode/` are never committed.
- The signing certificates stay outside the repo (see the Tizen notes in the plan).
