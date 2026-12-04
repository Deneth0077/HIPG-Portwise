import { useEffect, useState } from "react";
import { ArrowDownToLine, Box, Cctv, Compass, Eye, EyeOff, Grid3X3, Home, Layers, Maximize, Minimize, Minus, Plus, RotateCw, Route as RoadIcon, Share, SquarePlus, Truck } from "lucide-react";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { fullscreen, useIsFullscreen, type FullscreenSupport } from "@/state/fullscreen";
import { cameraApi } from "@/three/CameraRig";
import { usePort } from "@/state/PortProvider";
import { useCctvManagement } from "@/state/CctvManagementProvider";
import { useYardManagement } from "@/state/YardManagementProvider";
import { useRoadManagement } from "@/state/RoadManagementProvider";
import { QUAY_CRANES, TRUCKS, blockById } from "@/data/port";
import { sceneRegistry } from "@/sim/simStore";
import { CameraControlsImpl } from "@react-three/drei";
import * as THREE from "three";
import { SkyWeatherButton } from "./SkyWeather";
import { ShipTypeFilter } from "./ShipTypeFilter";
import { ShareViewButton } from "./ShareView";
import { hudVisibility, useHudHidden } from "@/state/hudVisibility";
import { cn } from "@/lib/utils";

/** Hides every floating panel so the whole map is visible. Shortcut: H. */
function HudToggle() {
  const hidden = useHudHidden();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.key.toLowerCase() !== "h") return;
      const el = e.target as HTMLElement | null;
      if (el?.closest("input, textarea, select, [contenteditable='true'], [role='dialog']")) return;
      hudVisibility.toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const label = hidden ? "Show panels (H)" : "Hide panels to see the full map (H)";
  return (
    <button
      type="button"
      aria-pressed={hidden}
      aria-label={label}
      title={label}
      onClick={() => hudVisibility.toggle()}
      data-haptic="medium"
      className={cn(
        "flex h-11 items-center justify-center gap-2 rounded-[14px] border shadow-panel transition-[background-color,border-color,width,transform] duration-300 active:scale-95",
        hidden ? "border-ink bg-ink px-3.5 text-paper hover:bg-[#1C3157]" : "w-11 border-hairline bg-paper text-ink hover:bg-sand",
      )}
    >
      {hidden ? <Eye className="h-[18px] w-[18px]" /> : <EyeOff className="h-[18px] w-[18px]" />}
      {hidden ? <span className="whitespace-nowrap text-[13px] font-semibold">Show panels</span> : null}
    </button>
  );
}

const isTypingTarget = (e: KeyboardEvent): boolean =>
  Boolean((e.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable='true'], [role='dialog']"));

/** iPhone Safari has no element fullscreen: the only way to lose the browser bars is a Home Screen launch. */
function IosInstallHint() {
  const step = "flex items-start gap-2.5 text-[13px] leading-snug text-ink";
  const num = "mt-px grid h-5 w-5 shrink-0 place-items-center rounded-full bg-sand font-mono text-[11px] font-bold text-ink";
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Full screen map"
          title="Full screen map"
          className="grid h-11 w-11 place-items-center rounded-[14px] border border-hairline bg-paper text-ink shadow-panel transition-[background-color,transform] duration-300 hover:bg-sand active:scale-90"
        >
          <Maximize className="h-[18px] w-[18px]" />
        </button>
      </PopoverTrigger>
      <PopoverContent side="left" align="start" sideOffset={10} collisionPadding={12} className="w-[272px] rounded-[16px] border-hairline bg-paper p-4 text-ink shadow-lift">
        <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-signal">Full screen on iPhone</p>
        <p className="mt-1 text-[14px] font-semibold leading-snug">Safari keeps its bars on websites. Add HIPG Digital Twin to your Home Screen to open the map edge to edge.</p>
        <ol className="mt-3 flex flex-col gap-2">
          <li className={step}>
            <span className={num}>1</span>
            <span>
              Tap <Share className="mx-0.5 inline h-[15px] w-[15px] -translate-y-px text-harbor" aria-label="Share" /> Share in Safari's toolbar
            </span>
          </li>
          <li className={step}>
            <span className={num}>2</span>
            <span>
              Choose <SquarePlus className="mx-0.5 inline h-[15px] w-[15px] -translate-y-px" aria-hidden="true" /> <b className="font-semibold">Add to Home Screen</b>
            </span>
          </li>
          <li className={step}>
            <span className={num}>3</span>
            <span>Open HIPG Digital Twin from the new icon, with no browser bar</span>
          </li>
        </ol>
        <button
          type="button"
          onClick={() => hudVisibility.set(true)}
          className="mt-3.5 w-full rounded-[12px] bg-sand px-3 py-2.5 text-left text-[12.5px] font-semibold text-ink transition-colors hover:bg-hairline"
        >
          Meanwhile: hide panels for more map <span className="font-mono text-[11px] text-ink/50">(H)</span>
        </button>
      </PopoverContent>
    </Popover>
  );
}

/** Browser fullscreen: hides the address bar and system bars so the 3D map fills the screen. Shortcut: F. */
function FullscreenToggle() {
  const [support] = useState<FullscreenSupport>(() => fullscreen.support());
  const isActive = useIsFullscreen();

  useEffect(() => {
    if (support !== "api") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.key.toLowerCase() !== "f" || isTypingTarget(e)) return;
      void fullscreen.toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [support]);

  if (support === "ios-install") return <IosInstallHint />;
  // Home Screen / installed launches already have no browser chrome.
  if (support !== "api") return null;

  const label = isActive ? "Exit full screen (F)" : "Full screen map (F)";
  const onClick = async () => {
    if (isActive) {
      await fullscreen.exit();
      return;
    }
    const ok = await fullscreen.enter();
    if (!ok) toast("Full screen isn't available here", { description: "Try hiding the panels (H) for a clearer map." });
  };
  return (
    <button
      type="button"
      aria-pressed={isActive}
      aria-label={label}
      title={label}
      onClick={() => void onClick()}
      data-haptic="medium"
      className={cn(
        "group grid h-11 w-11 place-items-center rounded-[14px] border shadow-panel transition-[background-color,border-color,transform] duration-300 active:scale-90",
        isActive ? "border-ink bg-ink text-paper hover:bg-[#1C3157]" : "border-hairline bg-paper text-ink hover:bg-sand",
      )}
    >
      {isActive ? (
        <Minimize className="h-[18px] w-[18px] transition-transform duration-300 group-active:scale-75" />
      ) : (
        <Maximize className="h-[18px] w-[18px] transition-transform duration-300 group-hover:scale-110 group-active:scale-125" />
      )}
    </button>
  );
}

export function CameraRail() {
  const { goHome, selection, setOverrideSelection } = usePort();
  const { isCctvMode, setIsCctvMode } = useCctvManagement();
  const { is3DEditMode, setIs3DEditMode, selectedYardId } = useYardManagement();
  const { isRoadEditMode, setIsRoadEditMode } = useRoadManagement();
  const [freeCam, setFreeCam] = useState(false);
  const [qcIdx, setQcIdx] = useState(0);
  const [pmIdx, setPmIdx] = useState(0);
  const [blockIdx, setBlockIdx] = useState(0);
  const btn = "grid h-11 w-11 place-items-center text-ink transition-colors hover:bg-sand active:bg-sand lg:h-10 lg:w-10";

  const toggleFreeCam = () => {
    const next = !freeCam;
    setFreeCam(next);
    const c = cameraApi.current;
    if (c) {
      if (next) {
        cameraApi.setFreeCamera();
        toast("Free Camera enabled", { description: "Left-drag to 360° orbit, right-drag to pan, scroll to zoom." });
      } else {
        c.mouseButtons.left = CameraControlsImpl.ACTION.TRUCK;
        c.mouseButtons.right = CameraControlsImpl.ACTION.ROTATE;
      }
    }
  };

  const focusYardBlock = () => {
    const targetId = (selection?.kind === "block" ? selection.id : selectedYardId) ?? ["L02", "M02", "H01", "L03", "L04", "02C"][blockIdx % 6];
    if (selection?.kind !== "block" && !selectedYardId) setBlockIdx((i) => i + 1);
    const b = blockById(targetId);
    if (b) {
      cameraApi.focusAt(b.x, 2, b.z, [52, 76, 92]);
      toast(`Focused Yard Block ${b.id}`);
    }
  };

  const focusQC = () => {
    const targetId = selection?.kind === "crane" ? selection.id : QUAY_CRANES[qcIdx % QUAY_CRANES.length].id;
    if (selection?.kind !== "crane") setQcIdx((i) => i + 1);
    const obj = sceneRegistry.get(`crane:${targetId}`);
    if (obj) {
      const p = new THREE.Vector3();
      obj.getWorldPosition(p);
      cameraApi.focusAt(p.x, 10, p.z, [54, 52, 88]);
      toast(`Focused Quay Crane ${targetId}`);
    } else {
      setOverrideSelection({ kind: "crane", id: targetId });
    }
  };

  const itvs = TRUCKS.filter((t) => t.kind === "itv");
  const focusPM = () => {
    const targetId = selection?.kind === "truck" ? selection.id : itvs[pmIdx % itvs.length]?.id;
    if (!targetId) return;
    if (selection?.kind !== "truck") setPmIdx((i) => i + 1);
    setOverrideSelection({ kind: "truck", id: targetId });
    toast(`Following Prime Mover ${targetId}`);
  };
  return (
    <div className="pointer-events-auto flex flex-col items-end gap-2">
    <HudToggle />
    
    {/* Yard 3D Move & Resize Mode Toggle */}
    <button
      type="button"
      onClick={() => {
        setIs3DEditMode(!is3DEditMode);
        if (!is3DEditMode) setIsRoadEditMode(false);
      }}
      aria-pressed={is3DEditMode}
      title={is3DEditMode ? "Close Yard 3D Edit Mode" : "Yard Edit: Move, Resize (W/L), Rotate Yards in 3D"}
      className={cn(
        "relative grid h-11 w-11 place-items-center rounded-[14px] border shadow-panel transition-[background-color,border-color,transform] duration-300 active:scale-90",
        is3DEditMode
          ? "border-sky-500 bg-sky-600 text-white shadow-sky-500/30 hover:bg-sky-500"
          : "border-hairline bg-paper text-ink hover:bg-sand"
      )}
    >
      <Grid3X3 className="h-[19px] w-[19px]" />
    </button>

    {/* Road 3D Edit & Add Road Mode Toggle */}
    <button
      type="button"
      onClick={() => {
        setIsRoadEditMode(!isRoadEditMode);
        if (!isRoadEditMode) setIs3DEditMode(false);
      }}
      aria-pressed={isRoadEditMode}
      title={isRoadEditMode ? "Close Road Edit Mode" : "Road Edit: Move, Adjust, or Add New Roads (+ Add Road)"}
      className={cn(
        "relative grid h-11 w-11 place-items-center rounded-[14px] border shadow-panel transition-[background-color,border-color,transform] duration-300 active:scale-90",
        isRoadEditMode
          ? "border-amber-500 bg-amber-600 text-white shadow-amber-500/30 hover:bg-amber-500"
          : "border-hairline bg-paper text-ink hover:bg-sand"
      )}
    >
      <RoadIcon className="h-[19px] w-[19px]" />
    </button>

    {/* CCTV Tower Coverage Toggle */}
    <button
      type="button"
      onClick={() => setIsCctvMode(!isCctvMode)}
      aria-pressed={isCctvMode}
      title={isCctvMode ? "Exit CCTV Management Mode" : "Open CCTV Tower & Coverage Management"}
      className={cn(
        "grid h-11 w-11 place-items-center rounded-[14px] border shadow-panel transition-[background-color,border-color,transform] duration-300 active:scale-90",
        isCctvMode
          ? "border-signal bg-signal text-white hover:bg-signal/90"
          : "border-hairline bg-paper text-ink hover:bg-sand"
      )}
    >
      <Cctv className="h-[19px] w-[19px]" />
    </button>
    <SkyWeatherButton />
    <ShipTypeFilter />
    <FullscreenToggle />
    <ShareViewButton />
    <div role="toolbar" aria-label="Camera controls" aria-orientation="vertical" className="panel flex flex-col overflow-hidden [@media(max-height:559px)]:hidden">
      {/* Phones pinch to zoom, so the +/- buttons are tablet/desktop only. */}
      <button type="button" className={`${btn} max-md:hidden`} aria-label="Zoom in" title="Zoom in" onClick={() => void cameraApi.current?.dolly(30, true)}>
        <Plus className="h-[18px] w-[18px]" />
      </button>
      <button type="button" className={`${btn} border-t border-hairline max-md:hidden`} aria-label="Zoom out" title="Zoom out" onClick={() => void cameraApi.current?.dolly(-30, true)}>
        <Minus className="h-[18px] w-[18px]" />
      </button>
      <button type="button" className={`${btn} border-hairline md:border-t`} aria-label="Rotate 45°" title="Rotate 45°" onClick={() => void cameraApi.current?.rotate(Math.PI / 4, 0, true)}>
        <RotateCw className="h-[17px] w-[17px]" />
      </button>
      <Popover>
        <PopoverTrigger asChild>
          <button type="button" className={`${btn} border-t border-hairline`} aria-label="Camera Presets & Focus" title="Camera Views & Focus">
            <Compass className="h-[17px] w-[17px]" />
          </button>
        </PopoverTrigger>
        <PopoverContent side="left" align="end" sideOffset={10} className="w-[210px] rounded-[14px] border-hairline bg-paper p-2 text-ink shadow-lift">
          <p className="px-2 py-1 text-[10.5px] font-bold uppercase tracking-[0.08em] text-slate">Camera Views</p>
          <div className="flex flex-col gap-0.5">
            <button type="button" onClick={() => cameraApi.setTopView()} className="flex items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-left text-[12.5px] font-medium hover:bg-sand">
              <Layers className="h-4 w-4 text-signal" /> Top View (90°)
            </button>
            <button type="button" onClick={() => cameraApi.setIsometricView()} className="flex items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-left text-[12.5px] font-medium hover:bg-sand">
              <Box className="h-4 w-4 text-signal" /> Isometric View
            </button>
            <button
              type="button"
              onClick={toggleFreeCam}
              className={cn("flex items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-left text-[12.5px] font-medium hover:bg-sand", freeCam && "bg-ink text-paper hover:bg-[#1C3157]")}
            >
              <Compass className="h-4 w-4" /> {freeCam ? "Free Camera (On)" : "Free Camera"}
            </button>
            <div className="my-1 border-t border-hairline" />
            <button type="button" onClick={focusYardBlock} className="flex items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-left text-[12.5px] font-medium hover:bg-sand">
              <Grid3X3 className="h-4 w-4 text-harbor" /> Focus Yard Block
            </button>
            <button type="button" onClick={focusQC} className="flex items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-left text-[12.5px] font-medium hover:bg-sand">
              <ArrowDownToLine className="h-4 w-4 text-harbor" /> Focus Quay Crane
            </button>
            <button type="button" onClick={focusPM} className="flex items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-left text-[12.5px] font-medium hover:bg-sand">
              <Truck className="h-4 w-4 text-harbor" /> Focus Prime Mover
            </button>
          </div>
        </PopoverContent>
      </Popover>
      <button type="button" className={`${btn} border-t border-hairline`} aria-label="Reset Camera" title="Reset Camera" onClick={goHome}>
        <Home className="h-[17px] w-[17px]" />
      </button>
    </div>
    </div>
  );
}
