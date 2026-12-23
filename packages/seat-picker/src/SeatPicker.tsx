'use client';

import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type RefObject,
} from "react";
import { CameraRig, type Covered } from "./scene/CameraRig";
import { ContextGuard, Pace } from "./scene/Pace";
import {
  detailSteps,
  isLowEnd,
  settleDetail,
  settledDetail,
} from "./scene/quality";
import { canDraw3D } from "./scene/webgl";
import { HallScene } from "./scene/HallScene";
import { sceneLight } from "./scene/HallLight";
import { TooltipTracker, type TooltipPlacement } from "./scene/Seats";
import { overviewView } from "./scene/views";
import { seatLabel } from "./selection/navigation";
import { traitsSpoken } from "./selection/traits";
import type { ShowEngine } from "./pov/showEngine";
import type { VrRig } from "./pov/Vr";
import type { XRStore } from "./pov/vrStore";
import {
  HallDataContext,
  PickerStoreContext,
  ShowContext,
  useHallData,
  usePicker,
  usePickerStore,
  useShow,
  type HallShow,
} from "./state/context";
import { buildHallData } from "./state/hallData";
import { createPickerStore } from "./state/store";
import { useRest } from "./state/useRest";
import { useSeatKeys } from "./state/useSeatKeys";
import { PALETTES, readableOn, type SeatPickerTheme } from "./theme";
import type { Hall, Seat } from "./types";
import { HallLoader } from "./ui/HallLoader";
import { Hint } from "./ui/Hint";
import { HeadsetIcon } from "./ui/icons";
import { Legend } from "./ui/Legend";
import {
  ComparePrompt,
  NoticeBanner,
  SelectionTray,
  SuggestionPanel,
} from "./ui/Panels";
import { ActiveSeatDetails, SeatBar } from "./ui/SeatDetails";
import { SeatMap } from "./ui/SeatMap";
import { Toolbar } from "./ui/Toolbar";
import { Unless } from "./ui/Unless";
import "./ui/seat-picker.css";

// The seat view loads on first use.
const PovRig = lazy(() =>
  import("./pov/PovRig").then((m) => ({ default: m.PovRig })),
);
const PovOverlay = lazy(() =>
  import("./pov/PovPanel").then((m) => ({ default: m.PovOverlay })),
);
const PovPanel = lazy(() =>
  import("./pov/PovPanel").then((m) => ({ default: m.PovPanel })),
);
const ShowScene = lazy(() =>
  import("./pov/Show").then((m) => ({ default: m.ShowScene })),
);
const ShowControls = lazy(() =>
  import("./pov/Show").then((m) => ({ default: m.ShowControls })),
);
const CompareRig = lazy(() =>
  import("./pov/Compare").then((m) => ({ default: m.CompareRig })),
);
// Post-processing (ambient occlusion, bloom) is heavy and optional: it loads after the hall shows.
const Effects = lazy(() =>
  import("./scene/Effects").then((m) => ({ default: m.Effects })),
);
const CompareOverlay = lazy(() =>
  import("./pov/Compare").then((m) => ({ default: m.CompareOverlay })),
);

export type { SeatPickerTheme };

export interface SeatPickerProps {
  /** The hall to show (see the Hall schema in ./types). */
  hall: Hall;
  /** Maximum number of seats the user can select at once. Default 6. */
  maxSelectable?: number;
  /** Shown on the idle cinema screen, e.g. the film's title. Default: the hall's name. */
  screenTitle?: string;
  /** Optional trailer video URL; enables the trailer on the screen in POV mode. */
  trailerSrc?: string;
  theme?: SeatPickerTheme;
  /**
   * Your brand color, for the main buttons and focus rings (any CSS hex color). Text on it
   * turns dark or light to stay readable. Default: the theme's own.
   */
  accentColor?: string;
  /** ISO 4217 currency code for prices. Default "USD". */
  currency?: string;
  className?: string;
  onSelectionChange?: (seats: Seat[]) => void;
  /** Shows a "Confirm seats" button when given. */
  onConfirm?: (seats: Seat[]) => void;
  /** Seats to start with, e.g. when coming back to change them. Unavailable ones are left out. */
  defaultSelected?: string[];
  /** When the hold on defaultSelected runs out (ms since epoch). Default: 10 minutes from now. */
  holdExpiresAt?: number;
  /** Seat id to open the seat view at when the hall loads, e.g. from a shared link. */
  openSeat?: string;
  /**
   * Shows "Copy link to this view" in the seat view: return the URL that
   * reopens it (pass that seat back as openSeat).
   */
  getShareUrl?: (seat: Seat) => string;
}

/**
 * The embeddable Seatfirst seat picker: a 3D hall (or a flat 2D map) to pick
 * seats in, with plain facts about every seat, its view, and "seats together".
 * Inputs are props, outputs are callbacks.
 */
export function SeatPicker({
  hall,
  maxSelectable = 6,
  trailerSrc,
  screenTitle,
  theme = "dark",
  accentColor,
  currency = "USD",
  className,
  onSelectionChange,
  onConfirm,
  openSeat,
  getShareUrl,
  defaultSelected,
  holdExpiresAt,
}: SeatPickerProps) {
  const palette = PALETTES[theme];
  const data = useMemo(
    () => buildHallData(hall, palette, currency, screenTitle),
    [hall, palette, currency, screenTitle],
  );
  const [store] = useState(() => {
    const created = createPickerStore(maxSelectable);
    if (!canDraw3D()) created.getState().leave3d();
    return created;
  });

  // A new hall (or limit) starts from scratch.
  // Read when the picker mounts: later changes to these props do not reselect seats.
  const restore = useRef({ ids: defaultSelected, holdExpiresAt });
  useEffect(() => {
    store.getState().reset(maxSelectable);
    const { ids, holdExpiresAt: expires } = restore.current;
    const free = new Set(
      hall.seats.filter((s) => s.status === "available").map((s) => s.id),
    );
    const usable = (ids ?? []).filter((id) => free.has(id));
    if (usable.length > 0) store.getState().restoreSelection(usable, expires);
  }, [store, hall, maxSelectable]);

  // A shared link: sit straight down in that seat.
  useEffect(() => {
    if (openSeat && hall.seats.some((s) => s.id === openSeat))
      store.getState().enterPov(openSeat);
  }, [store, hall, openSeat]);

  // Report selection changes to the host.
  const onChange = useRef(onSelectionChange);
  useEffect(() => {
    onChange.current = onSelectionChange;
  }, [onSelectionChange]);
  useEffect(
    () =>
      store.subscribe((state, prev) => {
        if (state.selected === prev.selected) return;
        if (state.selected.length === 0 && prev.selected.length === 0) return;
        onChange.current?.(
          state.selected.flatMap((id) => data.seatById.get(id) ?? []),
        );
      }),
    [store, data],
  );

  return (
    <PickerStoreContext.Provider value={store}>
      <HallDataContext.Provider value={data}>
        <PickerLayout
          theme={theme}
          className={className}
          accentColor={accentColor}
          trailerSrc={trailerSrc}
          onConfirm={onConfirm}
          getShareUrl={getShareUrl}
        />
      </HallDataContext.Provider>
    </PickerStoreContext.Provider>
  );
}

interface LayoutProps {
  theme: SeatPickerTheme;
  className?: string;
  accentColor?: string;
  trailerSrc?: string;
  onConfirm?: (seats: Seat[]) => void;
  getShareUrl?: (seat: Seat) => string;
}

function PickerLayout({
  theme,
  className,
  accentColor,
  trailerSrc,
  onConfirm,
  getShareUrl,
}: LayoutProps) {
  const { palette, hall } = useHallData();
  const store = usePickerStore();
  const view = usePicker((s) => s.view);
  const can3d = usePicker((s) => s.can3d);
  const inPov = usePicker((s) => s.pov !== null);
  const comparing = usePicker((s) => s.compare?.second != null);
  // The show runs while sitting in one seat or comparing two.
  const show = useShowEngine(trailerSrc, hall, inPov || comparing);
  const vr = useVr(inPov);
  const coarsePointer = useMediaQuery("(pointer: coarse)");
  const root = useRef<HTMLDivElement>(null);
  const compact = useCompact(root);
  const [resetToken, setResetToken] = useState(0);
  // The camera has left the overview, so there is something to reset.
  const [away, setAway] = useState(false);
  // The hall has been drawn, effects and all. Later changes to it happen in view.
  const [ready, setReady] = useState(false);
  const [hintUsed, setHintUsed] = useState(false);
  const markHintUsed = useCallback(() => setHintUsed(true), []);
  const leave3d = useCallback(() => store.getState().leave3d(), [store]);
  // A phone that lost its graphics gets a new canvas; one that keeps losing them, the map.
  const { canvas, onLost } = useNewCanvas(leave3d, setReady);
  // On a phone the seat you tapped is described down by your thumb, not over its neighbors.
  const docked = compact && coarsePointer;
  const stack = useRef<HTMLDivElement>(null);
  const covered = useCovered(root, stack);
  const picking = usePicker((s) => s.selected.length > 0 || s.suggestion !== null || s.compare !== null);

  const cssVars = {
    "--sf-panel": palette.ui.panel,
    "--sf-border": palette.ui.panelBorder,
    "--sf-text": palette.ui.text,
    "--sf-muted": palette.ui.muted,
    "--sf-focus": accentColor ?? palette.ui.focus,
    "--sf-accent": accentColor ?? palette.ui.accent,
    "--sf-on-accent": readableOn(accentColor ?? palette.ui.accent),
    "--sf-selected": palette.seat.selected,
    "--sf-bg": palette.background,
    background: palette.background,
  } as CSSProperties;

  return (
    <ShowContext.Provider value={show}>
      <div
        ref={root}
        className={`sf-root ${className ?? ""}`}
        style={cssVars}
        data-view={view}
        data-pov={inPov}
        data-compare={comparing}
        data-compact={compact}
      >
        {can3d && (
          <Unless onBroken={leave3d}>
            <HallView3D
              key={canvas}
              theme={theme}
              resetToken={resetToken}
              docked={docked}
              vr={vr}
              ready={ready}
              onReady={setReady}
              onAway={setAway}
              onLost={onLost}
              covered={covered}
            />
          </Unless>
        )}
        {view === "map" && (
          <>
            <SeatMap coarse={coarsePointer} />
            {!docked && (
              <div className="sf-panel sf-map-details">
                <ActiveSeatDetails action={coarsePointer ? "tap" : "click"} />
              </div>
            )}
          </>
        )}

        {comparing ? (
          <Suspense fallback={null}>
            <CompareOverlay />
            {show && (
              <div className="sf-show-corner">
                <ShowControls show={show} />
              </div>
            )}
            <div className="sf-overlay">
              <NoticeBanner />
            </div>
          </Suspense>
        ) : inPov ? (
          <Suspense fallback={null}>
            <PovOverlay />
            {vr && <VrButton vr={vr} show={show} />}
            {/* On small screens the show's controls move up beside the back button, off the picture. */}
            {show && compact && (
              <div className="sf-show-corner">
                <ShowControls show={show} />
              </div>
            )}
            <div className="sf-overlay">
              <Hint>Drag to look around</Hint>
              <NoticeBanner />
              {show && !compact && <ShowControls show={show} />}
              <PovPanel
                coarse={coarsePointer}
                compact={compact}
                getShareUrl={getShareUrl}
              />
            </div>
          </Suspense>
        ) : (
          <>
            <Toolbar
              canReset={away && view === "3d"}
              onReset={() => setResetToken((n) => n + 1)}
            />
            <div className="sf-overlay">
              {view === "3d" && !hintUsed && (
                <Hint show={ready && !picking} onUsed={markHintUsed}>
                  {coarsePointer
                    ? "Tap the seats to get closer, drag to turn the hall"
                    : "Drag to turn the hall, scroll to zoom, click a seat"}
                </Hint>
              )}
              <NoticeBanner />
              <ComparePrompt />
              <div className="sf-stack" ref={stack}>
                <SuggestionPanel />
                {docked && <SeatBar />}
                <SelectionTray onConfirm={onConfirm} />
              </div>
              <Legend />
            </div>
          </>
        )}
      </div>
    </ShowContext.Provider>
  );
}

/** The 3D hall, keyboard seat focus and the floating seat tooltip. */
interface HallViewProps {
  theme: SeatPickerTheme;
  resetToken: number;
  /** Seat details are shown below, not beside the seat. */
  docked: boolean;
  vr: Vr | null;
  /** The hall is on screen, and the loader can go. */
  ready: boolean;
  onReady: (ready: boolean) => void;
  onAway: (away: boolean) => void;
  /** The browser took the graphics away. */
  onLost: () => void;
  covered: RefObject<Covered>;
}

function HallView3D({
  theme,
  resetToken,
  docked,
  vr,
  ready,
  onReady,
  onAway,
  onLost,
  covered,
}: HallViewProps) {
  const { hall, palette, seatById, traits, formatPrice } = useHallData();
  const store = usePickerStore();
  const view = usePicker((s) => s.view);
  const focused = usePicker((s) => s.focused);
  const pov = usePicker((s) => s.pov);
  const comparing = usePicker((s) => s.compare?.second != null);
  const show = useShow();
  const presenting = useVrPresenting(vr);
  const focusedSelected = usePicker((s) =>
    s.focused ? s.selected.includes(s.focused) : false,
  );
  const lowEnd = isLowEnd();
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [keyboard, setKeyboard] = useState(false);
  const initial = useMemo(() => overviewView(hall), [hall]);
  const tooltip = useRef<HTMLDivElement>(null);
  const canvasBox = useRef<HTMLDivElement>(null);
  const keys = useSeatKeys();
  const active = view === "3d";
  const motion = usePicker((s) => s.motion);
  const playing = usePlaying(show);
  const resting = useRest(!active || !ready || presenting || motion || playing);
  // Starts at the finest this device has kept up with, and steps down when it can't.
  const [step, setStep] = useState(settledDetail);
  const steps = detailSteps();
  const detail = steps[step]!;
  const stepDown = () => {
    const next = Math.min(step + 1, steps.length - 1);
    settleDetail(next);
    setStep(next);
  };

  // Sitting down (from the map, a button or a key) hands keyboard focus to the
  // hall, so arrow keys move between seats and Escape stands up.
  useEffect(() => {
    const box = canvasBox.current;
    if (!pov || !box) return;
    const current = document.activeElement;
    const root = box.parentElement;
    if (
      !current ||
      current === document.body ||
      (root && root.contains(current))
    )
      box.focus({ preventScroll: true });
  }, [pov]);

  // Above the seat when there is room, otherwise below it; always inside the view.
  const placeTooltip: TooltipPlacement = (point, viewport) => {
    const el = tooltip.current;
    if (!el) return;
    if (!point) {
      el.dataset.visible = "false";
      return;
    }
    const margin = 8;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const left = Math.min(
      Math.max(point.x - w / 2, margin),
      viewport.width - w - margin,
    );
    const above = point.y - h - 14;
    const top =
      above >= margin
        ? above
        : Math.min(point.y + 30, viewport.height - h - margin);
    el.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
    el.dataset.visible = "true";
  };

  const focusedSeat = focused ? seatById.get(focused) : undefined;
  const povSeat = pov ? seatById.get(pov) : undefined;
  const announcement = povSeat
    ? `Seat view from row ${povSeat.row}, seat ${povSeat.number}`
    : active && keyboard && focusedSeat
      ? `${seatLabel(focusedSeat, focusedSelected)}, ${formatPrice(focusedSeat.price)}. ${traitsSpoken(traits.get(focusedSeat.id)!)}`
      : "";
  const label = comparing
    ? "Two seat views side by side. Drag to look around from both seats, Escape goes back to the hall."
    : povSeat
      ? `Seat view from row ${povSeat.row}, seat ${povSeat.number}. Drag to look around. Arrow keys move to the next seat, Escape goes back to the hall.`
      : `${hall.name} at ${hall.theaterName}, ${hall.seats.length} seats. Use arrow keys to move between seats, Enter to select and V to see the view from a seat, or switch to the map view.`;

  return (
    <>
      <div
        ref={canvasBox}
        className="sf-canvas"
        role="application"
        aria-roledescription={
          pov ? "seat view" : comparing ? "seat comparison" : "3D seat map"
        }
        aria-label={label}
        tabIndex={active ? 0 : -1}
        aria-hidden={!active}
        onPointerDown={() => setKeyboard(false)}
        onKeyDown={(e) => {
          setKeyboard(true);
          keys(e);
        }}
        onBlur={(e) => {
          // Keep the seat focused when moving on to its "See the view" button.
          if ((e.relatedTarget as Element | null)?.closest(".sf-see-view"))
            return;
          if (keyboard) store.getState().setFocused(null);
        }}
      >
        <Canvas
          shadows={lowEnd ? false : "percentage"}
          dpr={[1, detail.sharpness]}
          frameloop={!active ? "never" : resting ? "demand" : "always"}
          camera={{
            fov: 42,
            near: 0.1,
            far: 250,
            position: initial.position.toArray(),
          }}
          gl={{ antialias: lowEnd, powerPreference: "high-performance" }}
          onPointerMissed={() => store.getState().setFocused(null)}
        >
          <color attach="background" args={[palette.background]} />
          <fog
            attach="fog"
            args={[palette.fog, hall.room.depth * 1.5, hall.room.depth * 4]}
          />
          <HallScene hall={hall} palette={palette} />
          <OrbitControls
            makeDefault
            enabled={!pov && !comparing}
            enableDamping
            dampingFactor={0.08}
            screenSpacePanning={false}
            maxPolarAngle={Math.PI / 2 - 0.05}
          />
          <CameraRig
            hall={hall}
            resetToken={resetToken}
            reducedMotion={reducedMotion}
            onAway={onAway}
            covered={covered}
          />
          {pov && !presenting && (
            <Suspense fallback={null}>
              <PovRig reducedMotion={reducedMotion} />
            </Suspense>
          )}
          {vr && <vr.Rig store={vr.store} />}
          {show && (
            <Suspense fallback={null}>
              <ShowScene show={show} />
            </Suspense>
          )}
          {comparing && (
            <Suspense fallback={null}>
              <CompareRig />
            </Suspense>
          )}
          <TooltipTracker place={placeTooltip} />
          {/* The split view and the headset render themselves; bloom works on one whole frame. */}
          <Suspense fallback={null}>
            {detail.effects && !comparing && !presenting && (
              <Effects key={step} />
            )}
            {!ready && <FirstFrames onDrawn={() => onReady(true)} />}
          </Suspense>
          {ready && !resting && !presenting && step < steps.length - 1 && (
            <Pace key={step} onSlow={stepDown} />
          )}
          <ContextGuard onLost={onLost} />
        </Canvas>
      </div>
      {active && <HallLoader hall={hall} theme={theme} done={ready} />}

      {active && !pov && !comparing && !docked && (
        <div
          ref={tooltip}
          className="sf-panel sf-tooltip"
          data-visible="false"
        >
          <ActiveSeatDetails action="click" />
        </div>
      )}
      <p className="sf-sr-only" aria-live="polite">
        {announcement}
      </p>
    </>
  );
}

/** Says when the hall is on screen: the first frame builds textures and shaders, and the next ones show them. */
function FirstFrames({ onDrawn }: { onDrawn: () => void }) {
  const left = useRef(3);
  useFrame(({ scene }) => {
    // The hall's light is measured first.
    if (sceneLight(scene).ready && --left.current === 0) onDrawn();
  });
  return null;
}

/** Whether the film is on, or the lights are going down for it. */
function usePlaying(show: HallShow | null): boolean {
  return useSyncExternalStore(
    (onChange) => show?.subscribe(onChange) ?? (() => {}),
    () => {
      const phase = show?.getSnapshot().phase;
      return phase === "dimming" || phase === "playing";
    },
    () => false,
  );
}

/** Canvases to try after the first, before settling for the map. */
const SPARE_CANVASES = 2;

/**
 * Phones take the graphics away from pages when memory runs short, most often
 * from ones in the background. A new canvas (a new key for the hall) gets
 * them back, once someone is looking again.
 */
function useNewCanvas(
  giveUp: () => void,
  setReady: (ready: boolean) => void,
): { canvas: number; onLost: () => void } {
  const [canvas, setCanvas] = useState(0);
  const [lost, setLost] = useState(false);
  const onLost = useCallback(() => setLost(true), []);
  useEffect(() => {
    if (!lost) return;
    const replace = () => {
      if (document.visibilityState !== "visible") return;
      setLost(false);
      if (canvas >= SPARE_CANVASES) {
        giveUp();
        return;
      }
      setReady(false);
      setCanvas(canvas + 1);
    };
    const timer = window.setTimeout(replace, 300);
    document.addEventListener("visibilitychange", replace);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", replace);
    };
  }, [lost, canvas, giveUp, setReady]);
  return { canvas, onLost };
}

/**
 * The trailer show, created the first time someone sits down (so the video
 * isn't loaded before) and kept for this picker. Stops when they stand up.
 */
function useShowEngine(
  src: string | undefined,
  hall: Hall,
  seated: boolean,
): ShowEngine | null {
  const [engine, setEngine] = useState<ShowEngine | null>(null);
  const active = engine && engine.src === src ? engine : null;

  useEffect(() => {
    if (!src || !seated || active) return;
    let cancelled = false;
    void import("./pov/showEngine").then(({ ShowEngine }) => {
      if (!cancelled) setEngine(new ShowEngine(src, hall));
    });
    return () => {
      cancelled = true;
    };
  }, [src, seated, active, hall]);

  useEffect(() => {
    if (!engine) return;
    engine.retain();
    return () => engine.release();
  }, [engine]);

  useEffect(() => {
    active?.setHall(hall);
  }, [active, hall]);

  useEffect(() => {
    if (!seated) active?.leaveSeat();
  }, [active, seated]);

  return active;
}

interface Vr {
  store: XRStore;
  Rig: typeof VrRig;
}

/**
 * Headset support, checked the first time someone sits down. The VR code
 * only loads where a headset can be used (or, in development, with
 * ?vr-emulator in the page URL, which emulates one).
 */
function useVr(seated: boolean): Vr | null {
  const [vr, setVr] = useState<Vr | null>(null);
  useEffect(() => {
    if (!seated || vr) return;
    let cancelled = false;
    const emulate =
      process.env.NODE_ENV !== "production" &&
      new URLSearchParams(window.location.search).has("vr-emulator");
    const supported = (emulate ? installVrEmulator() : Promise.resolve())
      .then(() => navigator.xr?.isSessionSupported("immersive-vr") ?? false)
      .catch(() => false);
    void supported.then(async (ok) => {
      if (!ok || cancelled) return;
      const [{ createVrStore }, { VrRig }] = await Promise.all([
        import("./pov/vrStore"),
        import("./pov/Vr"),
      ]);
      if (!cancelled) setVr({ store: createVrStore(), Rig: VrRig });
    });
    return () => {
      cancelled = true;
    };
  }, [seated, vr]);
  return vr;
}

/** Development only: a desktop stand-in for a Quest 3, replacing the browser's own WebXR. */
let vrEmulator: Promise<void> | null = null;
function installVrEmulator(): Promise<void> {
  if (process.env.NODE_ENV === "production") return Promise.resolve();
  vrEmulator ??= import("iwer").then(({ XRDevice, metaQuest3 }) => {
    new XRDevice(metaQuest3).installRuntime({ forceInstall: true });
  });
  return vrEmulator;
}

function useVrPresenting(vr: Vr | null): boolean {
  return useSyncExternalStore(
    (onChange) => vr?.store.subscribe(onChange) ?? (() => {}),
    () => vr?.store.getState().session != null,
    () => false,
  );
}

/** Enter (or leave) the headset view of this seat. Starts the trailer on the way in. */
function VrButton({ vr, show }: { vr: Vr; show: ShowEngine | null }) {
  const store = usePickerStore();
  const presenting = useVrPresenting(vr);
  const enter = () => {
    vr.store.enterVR().catch((error: unknown) => {
      console.warn("Seatfirst: the VR session did not start.", error);
      store
        .getState()
        .notify(
          "The headset didn't start. Check that it is connected, then try again.",
        );
    });
    const phase = show?.getSnapshot().phase;
    if (show && (phase === "house" || phase === "ended")) show.start();
  };
  return (
    <button
      type="button"
      className="sf-panel sf-button sf-vr-button"
      onClick={
        presenting ? () => void vr.store.getState().session?.end() : enter
      }
    >
      <HeadsetIcon />
      {presenting ? "Leave VR" : "View in VR"}
    </button>
  );
}

/**
 * Too small for the seat panel to sit beside the screen: phones, either way up,
 * and small tablets or windows. Goes by the picker's own size, not the window's.
 */
function useCompact(root: RefObject<HTMLElement | null>): boolean {
  const [compact, setCompact] = useState(false);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const measure = () =>
      setCompact(el.clientWidth <= 900 || el.clientHeight <= 480);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [root]);
  return compact;
}

/** What the panels cover of a phone's view: the bottom of it held upright, the right side held sideways. */
function useCovered(
  root: RefObject<HTMLElement | null>,
  stack: RefObject<HTMLElement | null>,
): RefObject<Covered> {
  const covered = useRef<Covered>({ bottom: 0, right: 0 });
  // The panels make way for the seat view.
  const shown = usePicker((s) => s.pov === null && s.compare?.second == null);
  useEffect(() => {
    const box = root.current;
    const el = stack.current;
    if (!shown || !box || !el) return;
    const measure = () => {
      const upright = box.clientWidth <= 640;
      const sideways = !upright && box.clientHeight <= 480;
      covered.current = {
        bottom: upright ? el.offsetHeight : 0,
        right: sideways && el.offsetHeight > 0 ? el.offsetWidth : 0,
      };
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(box);
    return () => {
      observer.disconnect();
      covered.current = { bottom: 0, right: 0 };
    };
  }, [root, stack, shown]);
  return covered;
}

function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
