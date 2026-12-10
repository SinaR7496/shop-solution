"use client";

import Image from "next/image";
import { Check, ChevronDown, Package } from "lucide-react";
import { Select } from "radix-ui";
import { useState } from "react";

export type SupportOrderOption = {
  id: string;
  date: string;
  title?: string;
  thumbnails: (string | null)[];
};

function Thumbnail({ src }: { src: string | null }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="relative grid min-h-0 min-w-0 place-items-center overflow-hidden bg-muted text-muted-foreground">
      {src && !failed ? (
        <Image
          src={src}
          alt=""
          fill
          sizes="40px"
          unoptimized
          referrerPolicy="no-referrer"
          className="object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <Package className="size-1/2" />
      )}
    </span>
  );
}

function OrderPreview({ order }: { order: SupportOrderOption }) {
  const thumbnails = order.thumbnails.length ? order.thumbnails : [null];
  const multiple = thumbnails.length > 1;
  return (
    <span className="flex min-w-0 items-center gap-3 text-left">
      <span
        aria-hidden="true"
        className={`grid size-10 shrink-0 overflow-hidden rounded-md bg-muted ${multiple ? "grid-cols-2 grid-rows-2 gap-0.5" : "grid-cols-1 grid-rows-1"}`}
      >
        {thumbnails.map((src, index) => (
          <Thumbnail key={`${index}:${src}`} src={src} />
        ))}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-medium">
          {order.title ?? "Order"}
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {order.date}
        </span>
      </span>
    </span>
  );
}

export function SupportOrderPicker({
  orders,
  value,
  onChange,
  invalid,
}: {
  orders: SupportOrderOption[] | null;
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
}) {
  const selected = orders?.find((order) => order.id === value);
  const hasOrders = Boolean(orders?.length);
  return (
    <Select.Root
      name="reference"
      required
      disabled={!hasOrders}
      value={selected ? value : ""}
      onValueChange={onChange}
    >
      <Select.Trigger
        id="support-reference"
        aria-invalid={invalid}
        aria-describedby={
          !hasOrders
            ? "support-order-status"
            : invalid
              ? "ticket-result"
              : undefined
        }
        className="flex min-h-12 w-full items-center justify-between gap-3 rounded-md border border-input bg-background px-3 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
      >
        <Select.Value placeholder="Select an order">
          {selected && <OrderPreview order={selected} />}
        </Select.Value>
        <Select.Icon asChild>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          position="popper"
          sideOffset={4}
          className="z-50 max-h-[var(--radix-select-content-available-height)] w-[var(--radix-select-trigger-width)] overflow-hidden rounded-md border border-input bg-card text-card-foreground shadow-md"
        >
          <Select.Viewport className="p-1">
            {orders?.map((order) => (
              <Select.Item
                key={order.id}
                value={order.id}
                textValue={order.title ?? order.date}
                className="relative cursor-pointer rounded-sm py-1.5 pl-2 pr-8 text-sm outline-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
              >
                <Select.ItemText>
                  <OrderPreview order={order} />
                </Select.ItemText>
                <Select.ItemIndicator className="absolute right-2 top-1/2 -translate-y-1/2">
                  <Check className="size-4" />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
