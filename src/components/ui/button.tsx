import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[6px] text-xs font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6]/40 cursor-pointer',
  {
    variants: {
      variant: {
        default: 'bg-[#3b82f6] text-white hover:bg-[#1d4ed8]',
        outline: 'border border-[#2f3746] bg-[#101625] text-[#e6ebf2] hover:border-[#8a93a4]',
        secondary: 'bg-[#1d2534] text-[#e6ebf2] border border-[#2f3746] hover:border-[#3b82f6]',
        ghost: 'text-[#8a93a4] hover:text-[#e6ebf2] hover:bg-[#141a28]',
      },
      size: {
        default: 'h-9 px-3.5 py-2 text-xs',
        sm: 'h-[34px] rounded-[6px] px-3.5 text-xs',
        lg: 'h-10 rounded-[8px] px-4 text-sm',
        icon: 'h-8 w-8',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
