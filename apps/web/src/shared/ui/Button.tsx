import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-accent text-on-accent hover:bg-accent/90 font-semibold",
  secondary: "border border-border bg-elevated text-primary hover:bg-hover",
  ghost: "text-secondary hover:bg-hover hover:text-primary",
  danger: "bg-error text-primary hover:bg-error/90 font-semibold",
};

export function Button({ variant = "primary", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...props}
      className={`btn inline-flex h-8 items-center justify-center gap-2 rounded-[5px] px-3 text-sm ${VARIANTS[variant]} ${className}`}
    />
  );
}
