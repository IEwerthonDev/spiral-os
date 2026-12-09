interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}

/** Liga/desliga acessível (role="switch"). O texto do estado fica a cargo de quem usa. */
export function Switch({ checked, onChange, label, disabled }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`status-transition relative h-5 w-9 shrink-0 rounded-full border disabled:cursor-not-allowed disabled:opacity-50 ${checked ? "border-accent bg-accent-dim" : "border-border bg-elevated"}`}
    >
      <span
        aria-hidden
        className={`status-transition absolute top-0.5 size-3.5 rounded-full ${checked ? "left-[18px] bg-accent" : "left-0.5 bg-tertiary"}`}
      />
    </button>
  );
}
