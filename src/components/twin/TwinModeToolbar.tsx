import { memo } from "react";
import {
  ChevronDown,
  Eye,
  Hammer,
  Save,
  Sliders,
  Undo2,
  Redo2,
  Grid,
  RefreshCw,
  Check,
  AlertTriangle,
} from "lucide-react";
import { useInteractiveTwin, TwinInteractionMode } from "@/state/InteractiveTwinProvider";
import { cn } from "@/lib/utils";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export const TwinModeToolbar = memo(function TwinModeToolbar() {
  const {
    mode,
    setMode,
    snapGrid,
    setSnapGrid,
    undoStack,
    redoStack,
    undo,
    redo,
    saveLayout,
    resetLayout,
    isResetConfirmOpen,
    setIsResetConfirmOpen,
  } = useInteractiveTwin();

  const MODES: Array<{
    id: TwinInteractionMode;
    label: string;
    icon: typeof Eye;
    badge: string;
    shortcut: string;
  }> = [
    { id: "view", label: "View", icon: Eye, badge: "Port Twin", shortcut: "1" },
    { id: "edit", label: "Edit", icon: Sliders, badge: "Move & Resize", shortcut: "2" },
    { id: "build", label: "Build", icon: Hammer, badge: "Add Infrastructure", shortcut: "3" },
  ];

  const activeMode = MODES.find((m) => m.id === mode) ?? MODES[0];

  return (
    <>
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={cn(
              "pointer-events-auto flex h-10 items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-2.5 text-[13px] font-bold shadow-xs transition-all",
              mode === "view"
                ? "border-hairline bg-paper text-ink hover:bg-sand"
                : "border-signal bg-signal text-white hover:bg-signal/90"
            )}
            title="Twin Mode & Tools (View / Edit / Build)"
          >
            <activeMode.icon className="h-4 w-4 shrink-0" />
            <span>{activeMode.label}</span>
            <ChevronDown className="h-3.5 w-3.5 opacity-80" />
          </button>
        </PopoverTrigger>

        <PopoverContent align="start" className="w-[290px] p-3 space-y-3 rounded-[14px] border-hairline bg-paper/95 shadow-panel backdrop-blur-md">
          {/* Mode Switcher */}
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate mb-1.5">
              Interaction Mode
            </p>
            <div className="grid grid-cols-3 gap-1 rounded-[10px] bg-sand/70 p-1">
              {MODES.map((m) => {
                const isActive = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    title={`${m.label} Mode (Press '${m.shortcut}')`}
                    className={cn(
                      "flex items-center justify-center gap-1 rounded-[7px] px-2 py-1.5 text-[12px] font-bold transition-all",
                      isActive
                        ? "bg-signal text-white shadow-xs"
                        : "text-ink/80 hover:bg-paper hover:text-ink"
                    )}
                  >
                    <m.icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Grid Snapping */}
          <div>
            <p className="flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-slate mb-1.5">
              <Grid className="h-3 w-3" /> Grid Snapping
            </p>
            <div className="grid grid-cols-4 gap-1 font-mono text-[11px]">
              {[
                { val: 0, label: "Free" },
                { val: 1, label: "1m" },
                { val: 5, label: "5m" },
                { val: 10, label: "10m" },
              ].map((g) => (
                <button
                  key={g.val}
                  type="button"
                  onClick={() => setSnapGrid(g.val)}
                  className={cn(
                    "flex items-center justify-center gap-1 rounded-[7px] border py-1 font-bold transition-colors",
                    snapGrid === g.val
                      ? "border-signal bg-signal-soft text-signal"
                      : "border-hairline bg-paper text-ink hover:bg-sand"
                  )}
                >
                  {snapGrid === g.val && <Check className="h-3 w-3" />}
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          {/* History & Persistence Actions */}
          <div className="flex items-center gap-1.5 border-t border-hairline/70 pt-2.5">
            <button
              type="button"
              onClick={undo}
              disabled={undoStack.length === 0}
              title="Undo (Ctrl+Z)"
              className={cn(
                "grid h-8 w-8 place-items-center rounded-[8px] border border-hairline transition-colors",
                undoStack.length > 0 ? "bg-paper text-ink hover:bg-sand" : "bg-sand/40 text-slate/40 cursor-not-allowed"
              )}
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={redoStack.length === 0}
              title="Redo (Ctrl+Y)"
              className={cn(
                "grid h-8 w-8 place-items-center rounded-[8px] border border-hairline transition-colors",
                redoStack.length > 0 ? "bg-paper text-ink hover:bg-sand" : "bg-sand/40 text-slate/40 cursor-not-allowed"
              )}
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={saveLayout}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-[8px] bg-ink py-1.5 text-[12px] font-bold text-paper hover:bg-ink/90 transition-colors"
            >
              <Save className="h-3.5 w-3.5 text-signal" />
              Save
            </button>
            <button
              type="button"
              onClick={() => setIsResetConfirmOpen(true)}
              title="Reset to baseline"
              className="grid h-8 w-8 place-items-center rounded-[8px] border border-hairline text-slate hover:bg-brick-soft hover:text-brick transition-colors"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </PopoverContent>
      </Popover>

      {/* Reset Confirmation Dialog */}
      <AlertDialog open={isResetConfirmOpen} onOpenChange={setIsResetConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-brick">
              <AlertTriangle className="h-5 w-5" />
              Reset HIPG Digital Twin Layout?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will restore all RoRo yards, container stacking blocks, CCTV surveillance towers,
              buildings, and roads to their original HIPG port reference layout. Any custom
              infrastructure added will be removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={resetLayout}
              className="bg-brick text-white hover:bg-brick/90"
            >
              Reset to Baseline
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
});

