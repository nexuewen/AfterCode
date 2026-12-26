import { Slot } from "@radix-ui/react-slot";
import type { ComponentProps } from "react";
export function Button({
  asChild,
  className = "",
  ...props
}: ComponentProps<"button"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      className={
        "primary inline-flex items-center justify-center gap-2 transition-colors focus-visible:ring-2 " +
        className
      }
      {...props}
    />
  );
}
