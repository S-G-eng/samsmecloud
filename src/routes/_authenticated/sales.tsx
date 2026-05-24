import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Receipt } from "lucide-react";

export const Route = createFileRoute("/_authenticated/sales")({ component: Sales });

type Sale = {
  id: string; invoice_number: string; customer_id: string | null;
  subtotal: number; discount: number; tax: number; total: number;
  payment_method: string; status: string; created_at: string;
};

function Sales() {
  const [openId, setOpenId] = useState<string | null>(null);

  const { data: sales = [] } = useQuery({
    queryKey: ["sales"],
    queryFn: async () => {
      const { data, error } = await supabase.from("sales").select("*").order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      return data as Sale[];
    },
  });

  const { data: items = [] } = useQuery({
    queryKey: ["sale-items", openId],
    enabled: !!openId,
    queryFn: async () => {
      const { data, error } = await supabase.from("sale_items").select("*").eq("sale_id", openId!);
      if (error) throw error;
      return data;
    },
  });

  const openSale = sales.find((s) => s.id === openId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Sales history</h1>
        <p className="text-sm text-muted-foreground">All completed transactions.</p>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
        <table className="w-full text-sm">
          <thead className="text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3 text-left font-medium">Invoice</th>
              <th className="px-4 py-3 text-left font-medium">Date</th>
              <th className="px-4 py-3 text-left font-medium">Payment</th>
              <th className="px-4 py-3 text-right font-medium">Subtotal</th>
              <th className="px-4 py-3 text-right font-medium">Tax</th>
              <th className="px-4 py-3 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody>
            {sales.length === 0 && (
              <tr><td colSpan={6} className="p-10 text-center text-muted-foreground">No sales recorded yet.</td></tr>
            )}
            {sales.map((s) => (
              <tr key={s.id} className="cursor-pointer border-t border-border hover:bg-accent/30" onClick={() => setOpenId(s.id)}>
                <td className="px-4 py-3 font-mono text-xs">{s.invoice_number}</td>
                <td className="px-4 py-3 text-muted-foreground">{format(new Date(s.created_at), "MMM d, yyyy HH:mm")}</td>
                <td className="px-4 py-3 capitalize">{s.payment_method.replace("_", " ")}</td>
                <td className="px-4 py-3 text-right tabular-nums">${Number(s.subtotal).toFixed(2)}</td>
                <td className="px-4 py-3 text-right tabular-nums">${Number(s.tax).toFixed(2)}</td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums">${Number(s.total).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={!!openId} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-primary" /> {openSale?.invoice_number}
            </DialogTitle>
          </DialogHeader>
          {openSale && (
            <div className="space-y-3 text-sm">
              <p className="text-muted-foreground">{format(new Date(openSale.created_at), "PPpp")}</p>
              <div className="rounded-lg border border-border">
                <table className="w-full">
                  <thead className="text-xs text-muted-foreground">
                    <tr><th className="px-3 py-2 text-left">Item</th><th className="px-3 py-2 text-right">Qty</th><th className="px-3 py-2 text-right">Total</th></tr>
                  </thead>
                  <tbody>
                    {items.map((i: any) => (
                      <tr key={i.id} className="border-t border-border">
                        <td className="px-3 py-2">{i.product_name}</td>
                        <td className="px-3 py-2 text-right">{i.quantity}</td>
                        <td className="px-3 py-2 text-right tabular-nums">${Number(i.line_total).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="space-y-1 text-right">
                <p className="text-muted-foreground">Subtotal: ${Number(openSale.subtotal).toFixed(2)}</p>
                <p className="text-muted-foreground">Discount: -${Number(openSale.discount).toFixed(2)}</p>
                <p className="text-muted-foreground">Tax: ${Number(openSale.tax).toFixed(2)}</p>
                <p className="text-lg font-semibold">Total: ${Number(openSale.total).toFixed(2)}</p>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
