"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { logisticsRequest } from "../utils/api-client";

type StockLevel = {
  productId: string;
  onHand: number;
  reserved: number;
  available: number;
};
const stock = <T,>(path: string, init?: RequestInit) =>
  logisticsRequest<T>(path, init, "stock");
const DEMO_STOCK = { M1: 10, AA: 50 };

export function StockPanel() {
  const [levels, setLevels] = useState<StockLevel[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setLevels((await stock<{ data: StockLevel[] }>("")).data);
    } catch (e) {
      setError(true);
      setMessage(e instanceof Error ? e.message : "Stock could not be loaded.");
    }
  }, []);
  useEffect(() => {
    let alive = true;
    stock<{ data: StockLevel[] }>("")
      .then((r) => alive && setLevels(r.data))
      .catch((e: unknown) => {
        if (!alive) return;
        setError(true);
        setMessage(
          e instanceof Error ? e.message : "Stock could not be loaded.",
        );
      });
    return () => {
      alive = false;
    };
  }, []);

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setMessage("");
    setError(false);
    try {
      setMessage(await action());
    } catch (e) {
      setError(true);
      setMessage(e instanceof Error ? e.message : "The request failed.");
    }
    setBusy(false);
    await load();
  }

  const useDemoStock = () =>
    run(async () => {
      for (const [id, onHand] of Object.entries(DEMO_STOCK))
        await stock(`/${id}`, {
          method: "PUT",
          body: JSON.stringify({ onHand }),
        });
      return "Demo stock loaded: M1 10 units, AA 50 single batteries.";
    });

  function reserve(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const orderId = String(f.get("orderId") ?? "").trim();
    const productId = String(f.get("productId") ?? "").trim();
    const quantity = Number(f.get("quantity"));
    if (!/^(O|M|ORD)-[0-9]+$/.test(orderId))
      return run(async () => {
        throw new Error("Please enter an Order ID like O-1 or M-1.");
      });
    if (!Number.isInteger(quantity) || quantity < 1)
      return run(async () => {
        throw new Error("Quantity must be a whole number of 1 or more.");
      });
    return run(async () => {
      await stock("/reservations", {
        method: "POST",
        body: JSON.stringify({
          orderId,
          lines: [{ productId, quantity }],
        }),
      });
      return `Reserved ${quantity} of ${productId} for ${orderId}.`;
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Stock</h2>
        </CardTitle>
        <CardDescription>
          Units per product, counted in single units (a pack of 4 batteries is
          4). Logistics owns this data.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <table data-testid="stock-table" className="w-full text-sm">
          <thead>
            <tr className="text-left">
              <th>Product</th>
              <th>On hand</th>
              <th>Reserved</th>
              <th>Available</th>
            </tr>
          </thead>
          <tbody>
            {levels.length === 0 ? (
              <tr>
                <td colSpan={4} className="text-muted-foreground">
                  No stock yet. Load the demo stock to try it.
                </td>
              </tr>
            ) : (
              levels.map((l) => (
                <tr key={l.productId}>
                  <td>{l.productId}</td>
                  <td>{l.onHand}</td>
                  <td>{l.reserved}</td>
                  <td>{l.available}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={useDemoStock}
        >
          Use demo stock
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => run(async () => "Stock refreshed.")}
          className="ml-2"
        >
          Refresh stock
        </Button>
        <form onSubmit={reserve} className="grid gap-3 sm:grid-cols-4">
          <div className="grid gap-2">
            <Label htmlFor="stock-order">Stock order ID</Label>
            <Input id="stock-order" name="orderId" defaultValue="O-1001" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="stock-product">Product ID</Label>
            <Input id="stock-product" name="productId" defaultValue="M1" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="stock-quantity">Quantity</Label>
            <Input
              id="stock-quantity"
              name="quantity"
              type="number"
              defaultValue="1"
            />
          </div>
          <Button type="submit" disabled={busy} className="self-end">
            Reserve stock
          </Button>
        </form>
        {message && (
          <p
            data-testid="stock-message"
            role={error ? "alert" : "status"}
            className={`rounded-md border p-3 text-sm ${error ? "border-destructive text-destructive" : "bg-muted"}`}
          >
            {message}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
