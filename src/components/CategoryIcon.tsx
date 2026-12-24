import {
  Bus,
  Clapperboard,
  Coffee,
  HeartPulse,
  ShoppingBag,
  ShoppingCart,
  Tag,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { Category } from "@/lib/types";

const ICONS: Record<string, LucideIcon> = {
  groceries: ShoppingCart,
  dining: Coffee,
  utilities: Zap,
  shopping: ShoppingBag,
  health: HeartPulse,
  transport: Bus,
  entertainment: Clapperboard,
};

/** A round icon tinted with the category's colour. Custom categories get a tag icon. */
export function CategoryIcon({ category, size = 36 }: { category?: Category; size?: number }) {
  const Icon = (category && ICONS[category.id]) || Tag;
  const color = category?.color ?? "#64748b";
  return (
    <span
      className="cat-icon"
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        ["--cat-color" as string]: color,
      }}
    >
      <Icon size={Math.round(size * 0.5)} strokeWidth={2.2} />
    </span>
  );
}

/** A round avatar with a store's first letter, for bills. */
export function MerchantAvatar({ name, color, size = 40 }: { name: string; color: string; size?: number }) {
  const letter = name.trim().charAt(0).toUpperCase() || "?";
  return (
    <span
      className="cat-icon"
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        ["--cat-color" as string]: color,
        fontWeight: 700,
        fontSize: size * 0.42,
      }}
    >
      {letter}
    </span>
  );
}
