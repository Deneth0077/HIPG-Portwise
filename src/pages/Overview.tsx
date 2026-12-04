import { useEffect, useState } from "react";
import { X, LayoutGrid } from "lucide-react";
import { HudLayout } from "@/components/hud/HudLayout";
import { KpiStack } from "@/components/hud/KpiStack";
import { AlertsPanel } from "@/components/hud/AlertsPanel";
import { BerthSchedule } from "@/components/hud/BerthSchedule";
import { PortSchedule } from "@/components/hud/PortSchedule";
import { usePort } from "@/state/PortProvider";

function CloseableSlot({ children, onClose, label }: { children: React.ReactNode; onClose: () => void; label: string }) {
  return (
    <div className="relative group">
      <button
        type="button"
        onClick={onClose}
        aria-label={`Close ${label}`}
        title={`Close ${label}`}
        className="pointer-events-auto absolute right-2 top-2 z-10 grid h-6 w-6 place-items-center rounded-full border border-hairline bg-paper/90 text-slate opacity-80 shadow-xs hover:bg-sand hover:text-ink hover:opacity-100 transition-all"
      >
        <X className="h-3.5 w-3.5" />
      </button>
      {children}
    </div>
  );
}

export default function Overview() {
  const { setPageSelection, setView } = usePort();
  const [showLeft, setShowLeft] = useState(false);
  const [showAlerts, setShowAlerts] = useState(false);
  const [showSchedule, setShowSchedule] = useState(false);
  const [showBottom, setShowBottom] = useState(false);

  useEffect(() => {
    setPageSelection(null);
    setView("overview");
  }, [setPageSelection, setView]);

  const anyClosed = !showLeft || !showAlerts || !showSchedule || !showBottom;

  return (
    <HudLayout
      left={
        <div className="flex flex-col gap-2">
          {showLeft && (
            <CloseableSlot label="KPIs" onClose={() => setShowLeft(false)}>
              <KpiStack />
            </CloseableSlot>
          )}
          {anyClosed && (
            <button
              type="button"
              onClick={() => {
                setShowLeft(true);
                setShowAlerts(true);
                setShowSchedule(true);
                setShowBottom(true);
              }}
              className="pointer-events-auto flex w-fit items-center gap-1.5 rounded-[10px] border border-hairline bg-paper/95 px-3 py-1.5 text-[11.5px] font-bold text-ink shadow-panel hover:bg-sand transition-colors"
            >
              <LayoutGrid className="h-3.5 w-3.5 text-signal" />
              Show All Cards
            </button>
          )}
        </div>
      }
      right={
        showAlerts || showSchedule ? (
          <>
            {showAlerts && (
              <CloseableSlot label="Alerts" onClose={() => setShowAlerts(false)}>
                <AlertsPanel />
              </CloseableSlot>
            )}
            {showSchedule && (
              <CloseableSlot label="Port Schedule" onClose={() => setShowSchedule(false)}>
                <PortSchedule />
              </CloseableSlot>
            )}
          </>
        ) : undefined
      }
      bottom={
        showBottom ? (
          <CloseableSlot label="Berth Schedule" onClose={() => setShowBottom(false)}>
            <BerthSchedule />
          </CloseableSlot>
        ) : undefined
      }
    />
  );
}
