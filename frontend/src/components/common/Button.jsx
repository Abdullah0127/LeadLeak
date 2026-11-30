function Button({
  children,
  type = "button",
  variant = "primary",
  disabled = false,
  onClick,
  className = "",
}) {
  const baseStyles =
    "inline-flex cursor-pointer items-center justify-center rounded-xl px-5 py-2.5 text-sm font-semibold transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

  // Variants use the shared design tokens (styles/tokens.css).
  const primary =
    "border border-white/40 text-white shadow-[var(--shadow-glow)] [background:var(--gradient-primary)] hover:-translate-y-0.5 hover:[background:var(--gradient-primary-hover)]";

  const variants = {
    primary,
    forest: primary,
    secondary:
      "border border-border bg-white/70 text-brand-700 hover:-translate-y-0.5 hover:bg-brand-50",
    danger: "border border-red-200 bg-red-50 text-red-700 hover:bg-red-100",
    sage: "border border-white/70 bg-white text-forest-900 hover:-translate-y-0.5 hover:bg-cream-2",
  };

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`${baseStyles} ${variants[variant] || variants.primary} ${className}`}
    >
      {children}
    </button>
  );
}

export default Button;
