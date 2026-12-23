import {
  Apple,
  Dumbbell,
  LayoutDashboard,
  SlidersHorizontal,
} from "lucide-react";
import type { NavTab } from "../types/fitness.types";

export const NAV_ITEMS: ReadonlyArray<{
  id: NavTab;
  label: string;
  Icon: typeof LayoutDashboard;
}> = [
  { id: "dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { id: "nutrition", label: "Nutrition", Icon: Apple },
  { id: "workout", label: "Workout", Icon: Dumbbell },
  { id: "body-goals", label: "Body & Goals", Icon: SlidersHorizontal },
];

interface BottomNavProps {
  activeTab: NavTab;
  onChange: (tab: NavTab) => void;
}

export function BottomNav({ activeTab, onChange }: BottomNavProps) {
  return (
    <nav
      aria-label="Primary"
      className="safe-bottom-tabbar apple-glass fixed inset-x-3 z-40 mx-auto max-w-[400px] rounded-[26px] p-1 min-[900px]:hidden"
    >
      <ul className="grid grid-cols-4 gap-1">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <li key={id} className="min-w-0">
              <button
                type="button"
                onClick={() => onChange(id)}
                aria-current={isActive ? "page" : undefined}
                aria-label={label}
                title={label}
                style={
                  isActive
                    ? {
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent-ink)",
                      }
                    : { color: "var(--text-secondary)" }
                }
                className="btn-press flex min-h-[46px] w-full items-center justify-center rounded-[20px] px-2 py-2 hover:text-[var(--text-primary)]"
              >
                <Icon
                  className="h-5 w-5 shrink-0"
                  strokeWidth={isActive ? 2 : 1.75}
                  aria-hidden="true"
                />
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
