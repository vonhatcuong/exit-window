import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-[#171717] text-white',
        secondary: 'border-[#e6e6e1] bg-[#f7f7f4] text-[#5c5c5c]',
        emerald: 'border-[#a7f3d0] bg-[#ecfdf5] text-[#0d9468]',
        amber: 'border-[#fde68a] bg-[#fffbeb] text-[#b45309]',
        coral: 'border-[#fecaca] bg-[#fef2f2] text-[#dc2626]',
        violet: 'border-[#dfd9f6] bg-[#f3f0fc] text-[#5b45b8]',
        outline: 'border-[#d5d5ce] bg-white text-[#171717]',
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
