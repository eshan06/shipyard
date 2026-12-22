"use client";

import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

/** An option for {@link Select}. */
export interface SelectOption {
  value: string;
  label: string;
}

/** Props for {@link Select}. */
export interface SelectProps {
  /** The selected value. */
  value: string;
  /** The choices, in order. */
  options: readonly SelectOption[];
  /** Called with the newly chosen value. */
  onChange: (value: string) => void;
  /** What is being chosen. Shown inside the control unless `id` is given. */
  label: string;
  /** Set when a {@link Field} outside the control already shows the label. */
  id?: string;
  /** Extra classes for the trigger. */
  className?: string;
}

/**
 * A select built on Radix, so arrow keys, typeahead, and Escape all work. In a
 * filter bar the control names itself ("Status  All"); in a form the
 * surrounding `Field` does.
 */
export function Select({
  value,
  options,
  onChange,
  label,
  id,
  className,
}: SelectProps): React.JSX.Element {
  return (
    <SelectPrimitive.Root value={value} onValueChange={onChange}>
      <SelectPrimitive.Trigger
        id={id}
        aria-label={id ? undefined : label}
        aria-describedby={id ? `${id}-note` : undefined}
        className={cn(
          "flex h-9 min-w-0 items-center gap-2 border border-mid bg-surface px-2.5 text-left text-base text-ink hover:border-ink coarse:min-h-11",
          className,
        )}
      >
        {id ? null : <span className="text-mid">{label}</span>}
        <span className="min-w-0 truncate font-medium">
          <SelectPrimitive.Value />
        </span>
        <SelectPrimitive.Icon className="ml-auto">
          <ChevronDown className="size-4" aria-hidden />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={4}
          className="z-50 max-h-[var(--radix-select-content-available-height)] min-w-[var(--radix-select-trigger-width)] border border-ink bg-surface text-ink"
        >
          <SelectPrimitive.Viewport>
            {options.map((o) => (
              <SelectPrimitive.Item
                key={o.value}
                value={o.value}
                className="flex h-9 cursor-default select-none items-center justify-between gap-6 px-2.5 text-base outline-none data-[highlighted]:bg-ink data-[highlighted]:text-surface coarse:h-11"
              >
                <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator>
                  <Check className="size-4" aria-hidden />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
