# Seatfirst — by Cosmidex Studio

Pick cinema seats in an interactive 3D model of the hall, then "sit" in any seat to see its view.
This is a frontend-only demo: all data is mock and local.

## Scripts

```
npm install
npm run dev        # the site in development, http://localhost:5173
npm run build      # production build (checks the site's types too)
npm start          # serve that build, http://localhost:4173
npm run typecheck  # types, both packages
npm run lint       # ESLint
npm test           # Vitest unit tests, both packages
```

### Tooling notes

- An npm workspace with two packages: `apps/web` (the Next.js site) and `packages/seat-picker`
  (`@seatfirst/seat-picker`). The picker is shared as TypeScript source and compiled with the site; it isn't
  set up for publishing to npm yet.
- Tests run on Vitest 3 with Vite 7, and `package.json` overrides `rollup` with `@rollup/wasm-node` (Rollup's
  official WebAssembly build), because Windows Smart App Control on the dev machine blocks the unsigned native
  binaries of Rollup and of rolldown (Vite 8). Next.js's own native compiler is allowed. On a machine that
  allows them all, the override can go.
- `next.config.ts` leaves the sample rooms of @react-three/xr's headset emulator out of the build.

## Layout

- `packages/seat-picker/src/` — the embeddable 3D seat picker. It must never import from the website or Next.js
  (ESLint enforces this).
  - `core.ts` — framework-free entry: Hall types, `generateHall`, geometry helpers, seat scoring,
    best-seats search. No React or three.js.
  - `index.ts` — full entry: everything in `core.ts` plus the `<SeatPicker />` component.
  - `layout/` — hall generator, seeded RNG, geometry helpers, and the hall importers: seat plans
    (`seatPlan.ts`, `gridDraft.ts`), CAD drawings (`dxf.ts`) and the draft-to-hall builder
    (`hallDraft.ts`) (+ unit tests).
  - `scoring/` — eye positions and the internal 0–100 seat score (+ unit tests).
  - `selection/` — rows, "best N seats together", arrow-key navigation, seat labels and the
    plain-language facts about each seat (`traits.ts`) (+ unit tests).
  - `state/` — the per-instance zustand store (selection, hold timer, view, seat view) and contexts.
  - `scene/` — three.js / React Three Fiber scene: the hall, seat models (`seatModels.ts`),
    procedural materials (`surfaces.ts`) and post-processing (+ unit tests).
  - `pov/` — the seat view: camera rig (fly-in, drag and phone-motion look), its panel, seat facts,
    orientation math, the trailer show (video, light spill, lights-down, spatial audio), compare
    mode and VR (+ unit tests). Loaded on first use.
  - `tour.ts`, `tour/` — the 3D hall as a backdrop for a page. `<HallTour />` is the home page's scroll-driven
    hall: the camera's path from seat to seat (`tourMath.ts`, + unit tests), words on the cinema screen
    (`slides.ts`) and the silent film (`tourShow.ts`). `<HallScreening />` is the demo cinema's: one seat, and
    pictures on the screen that change with a crossfade. `screenFrame` and `screenSeat` (`frame.ts`, + unit
    tests) say where the screen lands on the page, so a flat picture can stand there until the hall is ready.
    Both draw only when something changes.
  - `loader.ts` — `<HallLoader />`, what shows while the 3D hall loads: its seats and screen drawn flat, exactly
    where the 3D camera will show them (`scene/overview.ts`), with light passing back over the rows. No three.js,
    so use it as the Suspense fallback of a lazy `<SeatPicker />`; the picker then carries on with its own.
  - `ui/` — the HTML overlay: toolbar, seat details, selection tray, legend, 2D seat map.
    It keeps off the cinema screen: the how-to hint is low in the view and goes after the first click or
    scroll, and **Reset view** appears only once the camera has moved.
  - `way/` — finding a seat on foot. `way.ts` (+ unit tests) works out the shortest way from a door, through the aisles
    and past as few people as it can, as things to do and a path on the floor; with a wheelchair space it takes no
    steps. `<HallWalk />` walks that path in 3D, along a line on the floor (exported from `tour.ts`).
  - `theme.ts` — colors inside the 3D canvas (module-owned so the widget
    works on any site).
- `apps/web/src/` — the website that uses it.
  - `app/` — the Next.js routes: thin files with each page's address, title and parameters. The pages themselves
    are in `screens/`, one component per page, and `paths.ts` builds every link.
  - `components/Picker.tsx` — the picker as this site uses it: loaded after the page, with the flat hall meanwhile.
  - `components/PageChange.tsx` — on a page change, fades the new page in and moves the focus to its heading.
  - `hooks.ts` — the server can't know today's date where the visitor is, their held seats, tickets or saved
    halls. `useToday` and `useHydrated` say when the browser has taken over and can.
  - `styles/theme.css` — Seatfirst brand colors and fonts (Tailwind v4 `@theme` tokens), "marquee gold":
    a warm black house, red seats, white words, and gold for what you press and the seats you chose.
    Big Shoulders, film-poster lettering, for anything said large, and Instrument Sans for the rest.
    `styles/index.css` has the `.title`, `.heading`, `.btn` and `.frame` styles. `brand.ts` holds the gold for the picker's `accentColor`.
  - `screens/FindSeatPage.tsx`, `way/words.ts` (+ unit tests) — **Find my seat**: a dark page with large words for a phone in a
    dim hall. The directions are the page; the 3D walk plays over the plan with the way drawn on it, which stays where 3D can't run.
  - `data/halls.ts` — the three sample halls. `data/cinemaHalls.ts` — every hall that can play films: those three and
    the ones imported in this browser, which start empty at the prices of their plan. `data/savedHalls.ts` keeps the
    imported ones in localStorage.
  - `data/movies.ts`, `data/showtimes.ts` — the invented films, and the program: each hall plays one film after
    another all day, with time between them to clean. `data/schedule.ts` — what the staff made of that program:
    showings added, started at another time (the id stays, so tickets and links do too) or cancelled, and whether two
    films would overlap.
  - `data/sales.ts` — the made-up bookings, with names, that fill every showing (always the same for a showing), and
    how often each seat sold over the last 14 days. `data/showing.ts` — one showing as it stands: those bookings,
    tickets bought in this browser, and what the cinema has changed. Every page asks it, on both sides.
  - `state/booking.ts` — the selection and its 10-minute hold, in sessionStorage, and tickets, in localStorage for a month.
  - `state/cinema.ts` — what the cinema's staff have set (prices, seats off sale, moved and refunded bookings, the
    schedule), in localStorage, and the hooks pages use to read halls, showings and what is still on sale. Changes and tickets show in other open windows at once.
  - `cinema/` — the cinema's side: the day's program (`ProgramPage.tsx`, with `AddShowing.tsx`), one showing and its bookings
    (`ShowingPage.tsx`), and a hall's prices and what sells (`HallsPage.tsx`, `HallSetupPage.tsx`). `StaffPlan.tsx` is
    their seat plan (click, drag a box, or keyboard), and `attention.ts` decides what is worth a look.
    `GettingStarted.tsx` leads to a first hall on sale. Its steps tick themselves off (`startList.ts`) from the halls and
    showings there are; `state/started.ts` keeps the little they can't tell. Seeing the hall's own seat page ends it.
  - `home/` — most of the home page is one tour of a real hall: `HallStage.tsx` runs it, with its stops and words in
    `tour.ts` and a small seat plan to sit anywhere (`SeatPlan.tsx`). A stop is a seat, a free view (`view`), or the hall
    lying flat as its own floor plan (`drawing`, drawn by the picker's `tour/drawing.ts`). Below it, `TwoSeats.tsx`
    compares a film from two seats, `WayThere.tsx` draws the way to any seat you pick and walks it in 3D when
    asked, and `FilmWall.tsx` lists the films. `apps/web/public/media/home/` holds the still
    pictures shown until the hall is ready, where 3D can't run, and with data saving on (`hall-*`; retake them if the
    first stop changes), and the two views (`seat-*`, with a frame of the trailer).
  - `components/CinemaScreen.tsx` — a film on the stadium hall's screen, behind the top of the demo page; without 3D
    it is the film's flat picture, lit, in the same place.
  - `components/SeatPlan.tsx` — any hall from above with its free seats, for each showing on the film page.
    `components/YourSeats.tsx` puts it under the film's picture with your seats lit, at checkout and on the ticket.
  - `components/ScreenMessage.tsx` — the lit screen for missing pages, an empty checkout and a hold that ran out.
  - `apps/web/public/media/films/` holds the wide film pictures (`node apps/web/scripts/make-film-stills.mjs` draws
    them; `still` in `data/movies.ts` places the title), and `media/halls/` pictures of the three halls taken in
    the picker: retake those if a hall changes.
  - `import/` — the hall importer page: sources, the plan editor (`PlanEditor.tsx`), draft edits with
    undo (`editDraft.ts`).

## Materials and lighting

The shapes are generated in code, for any hall; there are no model files. The materials use eight small photographs
of real cloth, carpet and leather (`scene/photos/`, 400 KB, CC0). If they can't be loaded, drawn ones stand in.

- **Seats** (`scene/seatModels.ts`, `scene/padding.ts`) are built from padded, rounded blocks with soft shading
  in the seams. Standard seats have a molded shell, a back between side bolsters, a headrest, piping, side
  standards and cup holders. Recliners have channel-stitched backs, a headrest pillow, wide padded arms and a
  stowed footrest. Couches sit on short metal feet. Bigger halls use fewer triangles per seat. The shapes stay
  clear of the eye positions the seat score uses (a test checks this).
- **The room** (`scene/fittings.ts`): fabric wall panels with gaps between them, tube lamps, doors with frames
  and push bars, speaker cabinets, and felt rafts with downlights under a dark ceiling. What stands off a wall
  hides when the camera is outside it, so you can look in.
- **Surfaces** (`scene/photos.ts`, `scene/surfaces.ts`): the photographs give brightness and relief only. Colors
  come from the palette, so seat status colors still tint the upholstery, and the carpet's pattern is drawn.
- **Light**: the ceiling lamps are one light and the screen is two (`scene/lamps.ts`), with shadows drawn once and
  kept. Wall lamps and pools on the floor are worked out into small light maps (`scene/lightmaps.ts`). Bounced
  light (`scene/HallLight.ts`) is measured in a plain copy of the hall when it opens, which takes about a third of
  a second on a mid-range graphics card, then blended as the house lights and the picture change. Anything on
  the screen lights the room through `sceneLight(scene).source(name)`. All of it dims with the house lights.
- **Weak devices** (`scene/quality.ts`) get simpler seats and an even fill in place of shadows and bounced light.
- **Post-processing** (ambient occlusion, then bloom) loads as its own chunk after the hall shows.
  Low-end devices skip it and use simpler seat models.

## Hall coordinates

Meters. Origin at the center of the front (screen) wall, at floor level. +Z runs from the
screen toward the back of the hall, +Y is up. See `packages/seat-picker/src/types.ts`.

## What a seat is like

Buyers never see a rating. A number or a "Poor" label on the last free seats only puts people off, so
`seatTraits` (`packages/seat-picker/src/selection/traits.ts`) describes each seat in plain words instead: how big
the screen feels, where the seat is across the hall, the aisle, legroom and sound. The one warning it
gives is when a pillar or railing hides part of the screen, so nobody finds out after paying.

### The score behind "Seats together"

The score is internal: it decides which seats **Seats together** suggests.
`scoreSeat` / `scoreHall` (in `packages/seat-picker/src/scoring/score.ts`) rate a seat 0–100 from the seated
eye position. Each part scores 0–100:

- **Screen size**: horizontal angle the screen covers; best between 36° and 40°.
- **Angle**: how far round from the screen's center line the eye is.
- **Neck comfort**: looking up more than 30° to the top edge, or far above or below the center.
- **Sound**: distance from the sweet spot (centered, two thirds of the way back).
- **Clear view**: rays from the eye to a 9×5 grid on the screen, checked against pillars,
  railings and booths. Other moviegoers are not modeled: on stepped (stadium) rows a seated head
  in front sits below the sight line, so booked seats never count against a seat.

The total is a weighted mix of the first four (35 / 25 / 25 / 15), scaled down by the share of
the screen that is blocked.

## Seat view

Double-click a seat, press **V** on a focused seat, or use **See the view** (seat card, tray) to sit
in it. The camera flies to the seated eye position:

| Seat | Eye height |
| --- | --- |
| Standard, companion | 1.15 m |
| Couch | 1.08 m |
| Recliner | 1.0 m |
| Wheelchair space | 1.2 m |

Short / Tall moves it by 0.08 m. Drag to look around (±80° left and right, 30° down, 45° up), or on
phones turn on **Look around by moving the phone** (`DeviceOrientationEvent`; iOS asks for permission
on that tap; drag is the fallback). Arrow keys move to the next seat, **Esc** goes back to where you
came from. The panel says what the seat is like at your height, which parts of the screen are hidden if
any are (the same 9×5 sight lines the score uses), distance to the screen, legroom, seats to the aisle and the nearest
exit. The panel tucks away into a small pill with its ▾ button or **H**, and stays tucked while you
move between seats. Where the picker is small (up to 900 px wide or 480 px tall) it starts as one slim bar with
the seat, its price and the button to select it, and the show's controls move to the top corner. While seated the picker root carries `data-pov="true"`, so a host page can tidy its own overlays.

## Phones, slow devices and no 3D

- **Speed.** The hall starts at the detail the device looks able to draw (`scene/quality.ts`) and steps
  down when frames come too slowly (`scene/Pace.tsx`). After 5 seconds with nothing happening it stops
  redrawing until it is touched (`state/useRest.ts`).
- **Touch.** A first tap on seats too small to hit moves in; the next one picks (`scene/taps.ts`). One
  finger turns the whole hall, or slides along the rows when close in.
- **No 3D.** Without WebGL 2, or when the 3D view keeps failing, the picker carries on with the seat
  map, says why and keeps the seats already picked.
- **Keyboard.** Arrow keys move between seats, Enter picks, V sits down, Escape stands up. Each seat is
  announced with its type, state, price and what it is like.

## Trailer show

Before the show the screen shows `screenTitle` (the demo passes the film's title; without it, the hall's
name), shrunk to fit if it is long.

With `trailerSrc` set, the seat view gets **Start show**: the house lights fade out over 4 s (at once
with reduced motion), then the trailer plays on the screen. Wall lights go out, exit signs drop
to a faint glow, and only the step lights stay as they are.

- **Picture**: a video texture on the screen mesh (flat or curved), letterboxed to the video's own
  aspect. Self-lit and slightly over 1.0, so bloom catches its highlights.
- **Light spill**: ten times a second the frame is drawn into a 16×9 canvas; its average color and
  brightness drive a soft area light in front of the screen, so walls and seats flicker with the film.
- **Spatial audio**: the video element feeds Web Audio (`createMediaElementSource`); a
  `ChannelSplitterNode` sends L to the left speakers, R to the right, both to the center, and
  quieter copies to the surround arrays, each through an HRTF `PannerNode` at the speaker's place
  in the hall. The listener follows the camera. Without Web Audio it plays as plain stereo.
- **Controls**: play / pause, restart, mute, volume. Standing up pauses and brings the lights up;
  sitting down again offers **Resume the show**.

The video is only requested the first time someone sits down. A trailer on another origin must be
served with CORS headers (it is loaded with `crossOrigin="anonymous"`), or the browser won't let
WebGL or the color sampling read it.

The demo uses the official *Sintel* trailer (© Blender Foundation, durian.blender.org, CC BY 3.0),
in `apps/web/public/media/trailer.mp4`, credited in the footer.

The hall's material photographs are cut down from [Poly Haven](https://polyhaven.com) scans (CC0).

## Compare two seats

**Compare with another seat** in the seat view goes back to the hall to pick a second seat (click it,
or reach it with the arrow keys and press **V**; **Escape** or **Cancel** stops). The canvas then
renders the hall twice, from each seat's eyes, with scissored viewports: side by side on wide
views, one above the other on tall ones. Dragging turns both heads together. Each half has a card
with what the seat is like, screen distance, legroom, aisle and
price, plus **Sit here** and **Select**. Bloom is off while comparing, since it works on one
whole frame.

The trailer plays in both halves at once: they draw the same scene, so the picture, the lights-down
and the light spill are always in step. The controls sit top right (a compact row on phones). Sound
is heard from one seat at a time: **Hear here** on a card moves the listener to that seat.

## Share a seat

Two props let the host page make links to a seat view:

```tsx
<SeatPicker hall={hall} openSeat="K6" getShareUrl={(seat) => `https://example.com/?hall=${hall.id}&seat=${seat.id}`} />
```

- `getShareUrl(seat)` adds **Copy link** to the seat view, which copies the URL it returns.
- `openSeat` sits the viewer down in that seat when the hall loads.

The demo site links to `/seats/<showtime id>?seat=<seat id>`: the confirmation page's **Share your seat view**
button copies one for the middle seat of the booking.

## Your colors

The picker keeps its own neutral palette (`theme="dark"` or `"light"`) so it sits well on any
site. `accentColor` puts your brand color on its main buttons and focus rings; the text on those
buttons turns near-black or white, whichever reads better:

```tsx
<SeatPicker hall={hall} theme="dark" accentColor="#f6c453" />
```

The seats keep their own colors (available, selected, held, booked), which are chosen to stay
distinguishable with color vision deficiencies.

## VR

Where the browser reports an `immersive-vr` headset, the seat view gets **View in VR**
(@react-three/xr, loaded only then). The headset's floor-level origin is placed under the seat,
turned to face the way the seat faces, with a seated eye height of 1.2 m, so a viewer sitting down
sees the hall from that seat. Entering VR also starts the trailer; the spatial audio follows the
headset. Controllers and hands are off (they only look around, and their models would load from a
CDN). Bloom is off in the headset. **Leave VR** (or the headset's own menu) comes back to the page.

To try it without a headset, run the dev server and open `http://localhost:5173/?vr-emulator`: in
development that flag installs the IWER Quest 3 emulator (a dev dependency) in place of the
browser's WebXR.

## Demo site

The home, demo, film and checkout pages are built ahead of time. The seats, ticket, import, saved-hall and most cinema pages
are drawn when asked for, so hosting needs a Node server or a host that runs Next.js.

| Route | Page |
| --- | --- |
| `/` | The product page: a tour of a real hall from seat to seat, two views compared, the way to a seat to try, and how to embed it |
| `/demo` | Lumen Picture House, the demo cinema: put a film on the hall's screen, today's times, and the three halls |
| `/movies/<id>` | The film, and its showings by day across the halls, each with a plan of its free seats |
| `/seats/<showtime id>` | The seat picker for that showing (`?seat=` opens a seat view); once the film has started, to look around only |
| `/checkout` | Your seats lit on the hall's plan, prices, the hold countdown and a mock **Pay** button |
| `/tickets/<reference>` | The ticket: your seats on the plan, a code placeholder and **Share your seat view** |
| `/tickets/<reference>/seat` | **Find my seat**: the way from the hall's door to your seats, in words and as a walk in 3D |
| `/cinema` | For cinemas: every hall's day with its seats filling up, what needs the staff, adding a showing (`?add=<hall>`), finding a booking, and the steps to a first hall on sale |
| `/cinema/showings/<showtime>` | Who sits where: move or refund a booking, keep seats back, change the start or cancel (`?booking=` opens one) |
| `/cinema/halls`, `/cinema/halls/<hall>` | Prices, seats off sale, and which rows sell (`?view=sales`), for the sample halls and imported ones |
| `/import` | Import a hall from a CAD floor plan or a seat plan, and take it through the steps to a hall on sale (`?hall=` opens a saved one, `?practice=1` the practice run) |
| `/halls/<id>` | A hall imported and saved in this browser, in the seat picker |

Picking seats starts a 10-minute hold, shown in the header on other pages. **Change seats** at
checkout reopens the hall with the same seats and hold (the picker's `defaultSelected` and
`holdExpiresAt` props). Paying takes no card details; it books the seats in this browser,
so they show as taken there afterwards. All films, pictures, halls and bookings are invented.

## Importing a hall

Every source becomes a **hall draft**: seats as a floor plan shows them (x across, z away from
the screen, in meters, with row, type, status and optional number and price), plus pillars and
cross aisles. `buildHallFromDraft(draft, settings)` adds the third dimension: stepped risers
(curved when the rows curve), the screen, room, side and inner aisles, railings, exits and
speakers. `draftFromHall` turns a built hall back into a draft, so a downloaded hall can be edited
again.

- **CAD floor plans (DXF).** The usual drawing an architect or seating supplier hands over. Seats
  are read from block references (INSERT, including nested blocks and arrays): the page lists the
  blocks with their copy count and size, picks the ones that look like seats and guesses their type
  from the name (`WHEELCHAIR_SPACE`, `RECLINER`…). Units come from `$INSUNITS` or are guessed from
  the seat spacing. The screen side comes from a layer named like a screen, a Screen label, or the
  rows narrowing toward it. Rows are found by chaining neighboring seats (across aisles, and around
  curves); row letters are taken from text next to the rows. DWG can't be read in the browser:
  save it as DXF first. `apps/web/public/samples/lumen-hall-4.dxf` is a sample drawing
  (`node apps/web/scripts/make-sample-plan.mjs` writes it).
- **Seat plans.** A text grid, one line per row (`S` standard, `R` recliner, `L` couch, `W`
  wheelchair, `C` companion, lower case booked, `X` not for sale, `P` pillar, `.` gap, a blank or
  dashed line a walkway, a `SCREEN` line at the top or bottom), or a CSV/JSON seat list from a
  ticketing system (row, seat, and optionally column, type, status, price; common column names and
  words for types and statuses are understood). A Seatfirst hall JSON opens as is.

The editor (`apps/web/src/import/Editor.tsx`) goes through four steps, named in `stepList.ts`. Each shows
only its own tools and says what to do; any step can be opened at any time, and one with a problem is
marked.

1. **Bring in your plan**: what was read, and what to change if it was read wrong (which blocks are
   seats, the screen's side, the units, or the typed rows). Changing it reads the plan again.
2. **Check the seats**: on the plan as a to-scale blueprint, next to the live 3D hall. Select seats
   (click, box, double-click for a row), then change their type, keep them off sale, move them (drag,
   arrow keys), move them to another row, duplicate or delete them; add seats and pillars; toggle
   walkways; re-letter rows and renumber seats. **Make room** (`spaceDraft`) spreads seats that overlap,
   keeping aisles, and moves rows back until each has legroom (more behind recliners).
3. **Set up the room**: step height, flat front rows, room size, the screen (width, distance, curve)
   and sound, seen in 3D, and the door people come in by, for **Find my seat**.
4. **Put it on sale**: name and prices, then save, put a film in it, price single seats, or see it as
   a customer. Pretend bookings and downloading a copy are here too.

**Show me how** opens a made-up hall and goes through the steps with the real tools, one small task at a
time (`practice.ts`). The thing to press is lit, found by its `data-guide`, and a task is over when the
hall shows it was done. It opens in its own tab when a hall is being worked on.

Changes to the plan have undo. Halls are saved in localStorage, open in the seat picker at
`/halls/<id>`, and download as Hall JSON for the `hall` prop.

Once a film is put in a hall, its seat numbers are fixed (`fixNumbers`): removing a seat leaves a gap,
and a new one gets the next number its row has never used, so nobody's ticket points at another seat.
