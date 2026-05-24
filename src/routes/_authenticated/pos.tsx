import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Plus, Minus, Trash2, Search, ShoppingBag } from "lucide-react";

export const Route = createFileRoute("/_authenticated/pos")({ component: POS });

type Product = { id: string; name: string; selling_price: number; quantity: number; category: string | null };
type Customer = { id: string; name: string };

type CartLine = { product: Product; qty: number };

function POS() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState<string>("walkin");
  const [payment, setPayment] = useState<string>("cash");
  const [discountPct, setDiscountPct] = useState<number>(0);
  const [taxPct, setTaxPct] = useState<number>(0);
  const [busy, setBusy] = useState(false);

  const { data: products = [] } = useQuery({
    queryKey: ["pos-products"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("id,name,selling_price,quantity,category")
        .order("name");
      if (error) throw error;
      return data as Product[];
    },
  });

  const { data: customers = [] } = useQuery({
    queryKey: ["pos-customers"],
    queryFn: async () => {
      const { data, error } = await supabase.from("customers").select("id,name").order("name");
      if (error) throw error;
      return data as Customer[];
    },
  });

  const filtered = products.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));

  const totals = useMemo(() => {
    const subtotal = cart.reduce((a, l) => a + l.qty * Number(l.product.selling_price), 0);
    const discount = subtotal * (discountPct / 100);
    const taxed = subtotal - discount;
    const tax = taxed * (taxPct / 100);
    const total = taxed + tax;
    return { subtotal, discount, tax, total };
  }, [cart, discountPct, taxPct]);

  function add(p: Product) {
    setCart((c) => {
      const i = c.findIndex((l) => l.product.id === p.id);
      if (i >= 0) {
        const next = [...c];
        if (next[i].qty >= p.quantity) {
          toast.error(`Only ${p.quantity} in stock`);
          return c;
        }
        next[i] = { ...next[i], qty: next[i].qty + 1 };
        return next;
      }
      if (p.quantity < 1) {
        toast.error("Out of stock");
        return c;
      }
      return [...c, { product: p, qty: 1 }];
    });
  }

  function changeQty(id: string, delta: number) {
    setCart((c) =>
      c
        .map((l) => (l.product.id === id ? { ...l, qty: l.qty + delta } : l))
        .filter((l) => l.qty > 0),
    );
  }

  async function checkout() {
    if (cart.length === 0) return toast.error("Cart is empty");
    setBusy(true);
    try {
      const invoice = `INV-${Date.now().toString(36).toUpperCase()}`;
      const { data: sale, error: e1 } = await supabase
        .from("sales")
        .insert({
          invoice_number: invoice,
          customer_id: customerId === "walkin" ? null : customerId,
          cashier_id: user!.id,
          subtotal: totals.subtotal,
          discount: totals.discount,
          tax: totals.tax,
          total: totals.total,
          payment_method: payment,
        })
        .select("id")
        .single();
      if (e1) throw e1;

      const items = cart.map((l) => ({
        sale_id: sale.id,
        product_id: l.product.id,
        product_name: l.product.name,
        unit_price: l.product.selling_price,
        quantity: l.qty,
        line_total: l.qty * Number(l.product.selling_price),
      }));
      const { error: e2 } = await supabase.from("sale_items").insert(items);
      if (e2) throw e2;

      // Decrement stock
      await Promise.all(
        cart.map((l) =>
          supabase
            .from("products")
            .update({ quantity: l.product.quantity - l.qty })
            .eq("id", l.product.id),
        ),
      );

      toast.success(`Sale completed · ${invoice}`);
      setCart([]); setDiscountPct(0); setTaxPct(0); setCustomerId("walkin"); setPayment("cash");
      qc.invalidateQueries({ queryKey: ["pos-products"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["sales"] });
      qc.invalidateQueries({ queryKey: ["products"] });
    } catch (err: any) {
      toast.error(err.message ?? "Checkout failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid h-[calc(100vh-7rem)] gap-6 lg:grid-cols-[1fr_400px]">
      {/* products */}
      <div className="flex min-h-0 flex-col">
        <div className="relative mb-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search or scan barcode…" className="pl-9" autoFocus />
        </div>
        <div className="grid flex-1 grid-cols-2 gap-3 overflow-y-auto pr-2 sm:grid-cols-3 lg:grid-cols-4">
          {filtered.map((p) => (
            <button
              key={p.id}
              onClick={() => add(p)}
              disabled={p.quantity < 1}
              className="group flex flex-col items-start rounded-xl border border-border bg-card p-4 text-left shadow-card transition hover:border-primary/40 hover:shadow-glow disabled:opacity-40"
            >
              <span className="text-xs text-muted-foreground">{p.category ?? "Misc"}</span>
              <span className="mt-1 line-clamp-2 text-sm font-medium">{p.name}</span>
              <span className="mt-auto pt-3 text-base font-semibold text-primary">${Number(p.selling_price).toFixed(2)}</span>
              <span className="text-xs text-muted-foreground">{p.quantity} in stock</span>
            </button>
          ))}
          {filtered.length === 0 && (
            <p className="col-span-full text-sm text-muted-foreground">No products. Add some in the Products page.</p>
          )}
        </div>
      </div>

      {/* cart */}
      <div className="flex flex-col rounded-xl border border-border bg-card shadow-card">
        <div className="flex items-center gap-2 border-b border-border px-5 py-4">
          <ShoppingBag className="h-4 w-4 text-primary" />
          <span className="font-medium">Cart</span>
          <span className="ml-auto text-xs text-muted-foreground">{cart.length} items</span>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto p-4">
          {cart.length === 0 && <p className="py-12 text-center text-sm text-muted-foreground">No items yet.</p>}
          {cart.map((l) => (
            <div key={l.product.id} className="flex items-center gap-3 rounded-lg border border-border bg-background p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{l.product.name}</p>
                <p className="text-xs text-muted-foreground">${Number(l.product.selling_price).toFixed(2)}</p>
              </div>
              <Button size="icon" variant="outline" onClick={() => changeQty(l.product.id, -1)} className="h-7 w-7">
                <Minus className="h-3 w-3" />
              </Button>
              <span className="w-6 text-center text-sm tabular-nums">{l.qty}</span>
              <Button size="icon" variant="outline" onClick={() => changeQty(l.product.id, 1)} className="h-7 w-7">
                <Plus className="h-3 w-3" />
              </Button>
              <Button size="icon" variant="ghost" onClick={() => changeQty(l.product.id, -l.qty)} className="h-7 w-7">
                <Trash2 className="h-3 w-3 text-destructive" />
              </Button>
            </div>
          ))}
        </div>

        <div className="space-y-3 border-t border-border p-4">
          <div className="grid grid-cols-2 gap-2">
            <Select value={customerId} onValueChange={setCustomerId}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="walkin">Walk-in</SelectItem>
                {customers.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={payment} onValueChange={setPayment}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="cash">Cash</SelectItem>
                <SelectItem value="mobile_money">Mobile Money</SelectItem>
                <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                <SelectItem value="card">Card</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input type="number" min={0} max={100} value={discountPct} onChange={(e) => setDiscountPct(+e.target.value || 0)} placeholder="Discount %" />
            <Input type="number" min={0} max={100} value={taxPct} onChange={(e) => setTaxPct(+e.target.value || 0)} placeholder="Tax %" />
          </div>
          <div className="space-y-1 text-sm">
            <Row label="Subtotal" value={totals.subtotal} />
            <Row label="Discount" value={-totals.discount} />
            <Row label="Tax" value={totals.tax} />
            <div className="mt-2 flex justify-between border-t border-border pt-2 text-base font-semibold">
              <span>Total</span>
              <span>${totals.total.toFixed(2)}</span>
            </div>
          </div>
          <Button className="w-full" size="lg" onClick={checkout} disabled={busy || cart.length === 0}>
            {busy ? "Processing…" : "Charge"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between text-muted-foreground">
      <span>{label}</span>
      <span className="tabular-nums">${value.toFixed(2)}</span>
    </div>
  );
}
