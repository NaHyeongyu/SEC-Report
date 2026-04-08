import * as React from "react";

import { cn } from "@/lib/utils";

const buttonVariants = {
  default: "bg-primary text-white hover:bg-brand-accent",
  secondary: "border border-border bg-card text-foreground hover:bg-card-hover",
  ghost: "bg-transparent text-foreground hover:bg-muted"
};

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof buttonVariants;
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", ...props }, ref) => {
    return (
      <button
        className={cn(
          "inline-flex items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60",
          buttonVariants[variant],
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);

Button.displayName = "Button";
