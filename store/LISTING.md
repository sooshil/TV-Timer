# TV Timer 1.0: Seller Office listing

Everything to enter in Samsung's [TV Seller Office](https://seller.samsungapps.com/tv) for the first release, field by field. Requirements are from Samsung's pages as read on 2026-12-04 (see [CHECKLIST.md](CHECKLIST.md)); check the Seller Office screens themselves, since they change.

## Package

| Field | Value |
|---|---|
| Package | the `.wgt` built from `release/1.0` (`npm run package`, or sign `dist/` in the Tizen VS Code extension) |
| Application ID | `sukajeecom.tvtimer` (package `sukajeecom`). **Can never change.** |
| Version | `1.0.0` |
| Title in `config.xml` | `TV Timer` (must match the default-language title below exactly) |
| `required_version` | `5.0` |
| Privileges | `http://tizen.org/privilege/tv.inputdevice` only (public level) |
| Signing | the `tv-revamp` Samsung author certificate. **Every future update must be signed with the same author certificate.** |

## Title, description and tags (English, the default language)

**Title:** TV Timer

**Description** (Samsung allows up to 4000 characters; this is about 1,700):

> A big, friendly timer for the whole room, used entirely with your remote.
>
> Made for families: when the pie is empty, we go to the park. Children can see time passing instead of reading numbers, and the colours change from green to amber to coral as time runs low.
>
> TIMER
> • One-press quick picks, or any time up to 99 hours with the arrows or number buttons
> • Six ways to show time passing: Ring, Pie, Blocks (one per minute, for kids who can count), Frame round the whole screen, Bar, or just big digits
> • Add a picture or a name, like Park, Homework or Bed
> • Add or take away minutes while it runs; pause any time
> • Warning chimes at 5 and 1 minutes, and a countdown for the final seconds
> • Seven alarm sounds, a gentle fade-in, and confetti when time is up
> • The first button press only silences the alarm, so little hands can't leave by accident
> • Counts overtime after zero, so you know how late you are
>
> STOPWATCH
> • Tenths of a second, up to 99 laps, with the fastest and slowest marked
>
> UNTIL
> • Count down to a clock time: "We leave at 5:30 PM"
>
> ROUTINES
> • Chain steps with pictures: Bath, Brush teeth, Read. Or Homework 25 minutes, then a 5-minute break, three times
> • See what's now and what's next; start each step yourself or let it move on by itself
> • Three ready-made routines to start with, or build your own with just the arrows and OK
>
> MADE FOR TV
> • Huge digits you can read from across the room
> • Picks up where it left off if the TV restarts the app
> • Keeps the screen on while a timer runs, with burn-in protection for OLED TVs
> • Four themes including OLED black and high contrast, six colours, three digit fonts
>
> PRIVATE BY DESIGN
> No accounts, no ads, no tracking, no internet needed. Everything stays on your TV.

**Tags** (at least 3, comma-separated):
timer, countdown, stopwatch, kids timer, routine, visual timer, kitchen timer, homework timer, game timer, clock

## Service info

| Field | Value |
|---|---|
| Service category | **Lifestyle** (alternatives: Education, Information) |
| Age rating | All ages (no violence, purchases, ads or user content) |
| Language | English |
| Privacy policy URL | Samsung asks for one only if the app collects personal information, which TV Timer doesn't. If the form insists, use the public policy in this repo: `https://github.com/sooshil/TV-Timer/blob/release/1.0/store/PRIVACY.md` (live now; the release branch is kept, and after 1.0 is merged the same file is also on `main`). |
| Seller information | **Yours to fill in:** seller name, support email, home page, representative name, phone, mailing address. An "Individual" account doesn't need a registration number. |
| DoC for EAA | Only needed to release in the EU (European Accessibility Act). Not needed for a US-only launch. |

## Service country, billing, features

| Field | Value |
|---|---|
| Country | **Public Sellers can release only in the US.** Other countries need Samsung partner status. Decide before submitting. |
| Billing | Free |
| App feature info | Not applicable. **Check:** Samsung says Caption or TTS is required for FCC-regulated model groups (US). TV Timer has no speech or video. See what Seller Office says when you pick US model groups. |
| Verification info | The App UI Description file: upload [APP_UI_DESCRIPTION.pptx](APP_UI_DESCRIPTION.pptx). No test accounts, no vouchers, no Geo IP block. |

## Images

All in `store/`; regenerate with `npm run icon` and `npm run screenshots`.

| Seller Office slot | File | Spec (Samsung) | Ours |
|---|---|---|---|
| App icon 512×423 | `src/assets/icon.png` | PNG, 24-bit RGB, under 300 KB | 512×423 RGB, 9 KB |
| Logo 1920×1080 | `store/logo-1920x1080.png` | PNG, 32-bit RGBA, transparent, under 300 KB, inside the squircle mask | RGBA, 21 KB, stopwatch centred at about 600 px tall |
| Icon background 1920×1080 | `store/icon-background-1920x1080.png` | PNG (RGB) or JPG, under 300 KB | RGB, 8 KB, the Midnight gradient |
| Detail-page background | `store/background-1920x1080.jpg` | JPG, 1920×1080, 2 MB or less; the left 40 % gets a dark overlay | 106 KB, stopwatch on the right |
| Screenshots (exactly 4) | see below | JPG, 1920×1080, under 500 KB | all under 230 KB |

**The four screenshots, in this order** (Samsung warns that screenshot 3 may not show on some TV models, so the least essential one goes there):

1. `store/screenshots/03-ring.jpg`: a timer with a picture (Park) and the Ring.
2. `store/screenshots/11-routine-running.jpg`: a routine with Now → Next.
3. `store/screenshots/09-stopwatch.jpg`: the stopwatch with laps.
4. `store/screenshots/04-pie.jpg`: the Pie, turning amber.

The other ten in `store/screenshots/` are for the README, or to swap in.
