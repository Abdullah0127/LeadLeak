import { forwardRef } from "react";
import { Loader2 } from "lucide-react";

import { cn } from "../../lib/cn";
import "./buttons.css";

// ==========================================
// BUTTON
// ==========================================
//
// variant: primary | secondary | ghost | light | danger | danger-solid
// size:    sm | md | lg
// `as` lets the button render a router <Link> or <a> with button styling.

const Button = forwardRef(function Button(
  {
    as: Component = "button",
    variant = "primary",
    size = "md",
    icon: Icon,
    iconRight: IconRight,
    loading = false,
    fullWidth = false,
    disabled,
    className,
    children,
    type,
    ...props
  },
  ref,
) {
  const isButton = Component === "button";
  const isDisabled = disabled || loading;

  return (
    <Component
      ref={ref}
      type={isButton ? type || "button" : undefined}
      disabled={isButton ? isDisabled : undefined}
      aria-disabled={!isButton && isDisabled ? "true" : undefined}
      aria-busy={loading || undefined}
      className={cn(
        "ui-btn",
        `ui-btn--${variant}`,
        `ui-btn--${size}`,
        fullWidth && "ui-btn--full",
        loading && "is-loading",
        className,
      )}
      {...props}
    >
      {loading ? (
        <Loader2 className="ui-btn__icon ui-spin" aria-hidden="true" />
      ) : (
        Icon && <Icon className="ui-btn__icon" aria-hidden="true" />
      )}
      {children && <span className="ui-btn__label">{children}</span>}
      {IconRight && !loading && (
        <IconRight className="ui-btn__icon ui-btn__icon--right" aria-hidden="true" />
      )}
    </Component>
  );
});

export default Button;
