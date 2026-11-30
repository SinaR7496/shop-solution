import type { ShopActor } from "./shop-permission";

export type ShopCustomerResult =
  | {
      kind: "authenticated";
      actor: ShopActor;
      customerId: string | null;
    }
  | { kind: "anonymous" }
  | { kind: "unavailable" };
