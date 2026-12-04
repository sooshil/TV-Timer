# TV Timer 1.0: release checklist

Work through this on `release/1.0` before uploading (see [docs/RELEASING.md](../docs/RELEASING.md)). Samsung's requirements are from its launch checklist, Seller Office guide and icon guide, read on 2026-12-04:

- [Launch checklist](https://developer.samsung.com/tv/distribute/launch-checklist)
- [Entering application information](https://developer.samsung.com/tv-seller-office/guides/applications/entering-application-information.html)
- [Application publication process](https://developer.samsung.com/tv-seller-office/application-publication-process.html)
- [App icons and screenshots](https://developer.samsung.com/smarttv/design/app-icons-and-screenshots.html)

✅ done · ⬜ to do · 👤 needs you (Seller Office account, the TV, or a decision)

## 1. Account and decisions

- 👤 Seller Office account at https://seller.samsungapps.com/tv. **Public Sellers can release only in the US**; any other country needs Samsung partner status.
- 👤 Countries: US only for 1.0, or apply for partner status first.
- 👤 Seller information: name, support email, home page, representative, phone, mailing address.
- 👤 FCC model groups (US): Samsung says Caption or TTS is required for FCC-regulated model groups. TV Timer has neither (no speech or video). Check what Seller Office accepts when you pick US model groups; this could need a decision.

## 2. Package (Samsung launch checklist)

- ✅ `config.xml` with a unique application ID, `sukajeecom.tvtimer`, which can never change.
- ✅ Version `1.0.0`, in Samsung's `[0-255].[0-255].[0-65535]` form. Every later upload must be higher.
- ✅ `required_version="5.0"` (x.y form).
- ✅ Screen size declared: `http://tizen.org/feature/screen.size.all`.
- ✅ Title `TV Timer` in `config.xml`, the same as the Seller Office default title.
- ✅ Privileges: only `tv.inputdevice` (public level). No partner-level or retired APIs.
- ✅ The production build contains only the app: no spike or debug pages, no source maps.
- ⬜ Signed `.wgt` built from the final `release/1.0` commit, with the `tv-revamp` Samsung certificate (author cert valid until 15 Nov 2027). Updates must keep the same author certificate.
- ⬜ Pre-test passes when uploaded (Seller Office runs it automatically).

## 3. Listing ([LISTING.md](LISTING.md))

- ✅ Title, description (under 4000 characters) and tags.
- ✅ Category (Lifestyle), age rating (all ages), language (English), billing (free).
- ✅ Privacy policy ([PRIVACY.md](PRIVACY.md)). Samsung needs a URL only if personal data is collected; it isn't, but the policy is ready.
- ✅ App icon 512×423 PNG, RGB, under 300 KB.
- ✅ Logo 1920×1080 PNG, RGBA, transparent, under 300 KB, inside the squircle mask.
- ✅ Icon background 1920×1080 PNG, under 300 KB.
- ✅ Detail-page background 1920×1080 JPG under 2 MB, key content in the right 60 %.
- ✅ Four 1920×1080 JPG screenshots under 500 KB, chosen and ordered (slot 3 may not show on some TVs).
- ✅ App UI Description file for the testers: [APP_UI_DESCRIPTION.pptx](APP_UI_DESCRIPTION.pptx) (10 slides; the text is in [APP_UI_DESCRIPTION.md](APP_UI_DESCRIPTION.md)).

## 4. On the TV (the exact release build)

Install `dist/` from `npm run build` on `release/1.0`. Uninstall any older test build first, since Tizen may refuse to install a lower version over a higher one.

- ✅ Full feature pass on the Tizen 6.0 TV (owner, 2026-12-04, before the release branch was cut).
- ⬜ Quick re-check on the release build: it installs fresh, shows "TV Timer" and the stopwatch icon, and nothing old is left in Recent or Settings.
- ⬜ Back on Home exits the app; Back everywhere else goes up one level.
- ⬜ The remote's Exit/Home button and coming back: a running timer, stopwatch or routine picks up where it left off, with the time correct.
- ⬜ The screensaver stays off while a timer runs and comes back when it's paused, done or the app is closed.
- ⬜ The alarm rings, is silenced by the first key, and stops by itself after the set time.
- ⬜ A long run (an hour or more) ends on time.
- ⬜ A second TV model year (2019–2020 Tizen 5.x if possible), or Samsung's Remote Test Lab. The minimum supported TV is Tizen 5.0.

## 5. Submit and tag

- ⬜ Create the app in Seller Office, upload the package, fill in the listing, and request release for the chosen model groups and countries.
- ⬜ Tag the uploaded commit: `git tag -a v1.0.0 -m "TV Timer 1.0.0, submitted to Seller Office" && git push origin v1.0.0`.
- ⬜ If rejected: fix on `release/1.0` (a short branch and a PR), bump the version if Seller Office wants a new one, re-upload, tag again.
- ⬜ Once approved: merge `release/1.0` into `main` with a pull request.
