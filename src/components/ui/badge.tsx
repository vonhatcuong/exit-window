import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center rounded-[6px] border px-2 py-0.5 font-mono text-[10.5px] font-semibold tracking-wide transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-[#3b82f6] text-white',
        secondary: 'border-[#1d2433] bg-[#141a28] text-[#8a93a4]',
        emerald: 'border-transparent bg-[#22c55e]/12 text-[#22c55e]',
        amber: 'border-transparent bg-[#f59e0b]/14 text-[#f59e0b]',
        coral: 'border-transparent bg-[#ef4444]/14 text-[#ef4444]',
        violet: 'border-[#2f3746] bg-[#1d2534] text-[#93c5fd]',
        outline: 'border-[#2f3746] bg-[#101523] text-[#e6ebf2]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
