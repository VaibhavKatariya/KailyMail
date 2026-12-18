import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold transition-colors",
  {
    variants: {
      variant: {
        success: "border-success-line bg-success-tint text-success",
        warning: "border-warning-line bg-warning-tint text-warning",
        default:
          "border-transparent bg-primary text-on-fill",
        secondary:
          "border-transparent bg-surface-muted text-fg",
        outline: "border-line bg-surface text-fg-body",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

/**
 * Small uppercase status label.
 *
 * @example
 * <Badge variant="outline">Sign in</Badge>
 */
export function Badge({
  className,
  variant,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & VariantProps<typeof badgeVariants>) {
  return (
    <div
      className={cn(badgeVariants({ variant }), "text-[9px] uppercase", className)}
      {...props}
    />
  );
}
