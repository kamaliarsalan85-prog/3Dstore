import React from 'react';
import { CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import { useStore } from '../store/StoreContext';

export const ToastContainer: React.FC = () => {
  const { notifications } = useStore();
  const [dismissedIds, setDismissedIds] = React.useState<Record<string, boolean>>({});

  React.useEffect(() => {
    if (notifications.length === 0) return;
    const latest = notifications[0];
    const timer = window.setTimeout(() => {
      setDismissedIds((prev) => ({ ...prev, [latest.id]: true }));
    }, 4200);
    return () => window.clearTimeout(timer);
  }, [notifications]);

  const visible = notifications.filter((n) => !dismissedIds[n.id]).slice(0, 3);
  if (visible.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex flex-col gap-2 w-[min(14rem,calc(100vw-8.5rem))] sm:w-full sm:max-w-xs pointer-events-none"
    >
      {visible.map((n) => (
        <div
          key={n.id}
          className="pointer-events-auto flex items-start gap-2.5 border border-[#141416]/15 bg-[#141416] px-4 py-3 text-[#FAF8F5] shadow-lg"
        >
          {n.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          ) : n.type === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 text-[#C7A97E] shrink-0 mt-0.5" />
          )}
          <div className="min-w-0 flex-1 text-right">
            <p className="text-xs font-semibold">{n.title}</p>
            {n.message && <p className="mt-0.5 text-[11px] text-[#D4D4D8]">{n.message}</p>}
          </div>
          <button
            type="button"
            onClick={() => setDismissedIds((prev) => ({ ...prev, [n.id]: true }))}
            className="text-xs text-[#A1A1AA] hover:text-white"
            aria-label="بستن اعلان"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
};
