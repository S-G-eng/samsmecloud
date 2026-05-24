import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, AlertTriangle, Search } from "lucide-react";

export const Route = createFileRoute("/_authenticated/products")({ component: Products });

type Product = {
  id: string; name: string; sku: string | null; category: string | null;
  cost_price: number; selling_price: number; quantity: number;
  low_stock_threshold: number; barcode: string | null; expiry_date: string | null;
};

const schema = z.object({
  name: z.string().min(1, "Name required").max(120),
  sku: z.string().max(60).optional().or(z.literal("")),
  category: z.string().max(60).optional().or(z.literal("")),
  cost_price: z.coerce.number().min(0),
  selling_price: z.coerce.number().min(0),
  quantity: z.coerce.number().int().min(0),
  low_stock_threshold: z.coerce.number().int().min(0),
  barcode: z.string().max(60).optional().or(z.literal("")),
  expiry_date: z.string().optional().or(z.literal("")),
});

function Products() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Product | null>(null);
  const [open, setOpen] = useState(false);

  const { data: products = [] } = useQuery({
    queryKey: ["products"],
    queryFn: async () => {
      const { data, error } = await supabase.from("products").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data as Product[];
    },
  });

  const filtered = products.filter(
    (p) =>
      p.name.toLowerCase().includes(q.toLowerCase()) ||
      (p.sku ?? "").toLowerCase().includes(q.toLowerCase()) ||
      (p.category ?? "").toLowerCase().includes(q.toLowerCase()),
  );

  async function save(form: FormData) {
    const parsed = schema.safeParse(Object.fromEntries(form));
    if (!parsed.success) return toast.error(parsed.error.issues[0].message);
    const v = parsed.data;
    const payload: any = {
      name: v.name,
      sku: v.sku || null,
      category: v.category || null,
      cost_price: v.cost_price,
      selling_price: v.selling_price,
      quantity: v.quantity,
      low_stock_threshold: v.low_stock_threshold,
      barcode: v.barcode || null,
      expiry_date: v.expiry_date || null,
    };
    if (editing) {
      const { error } = await supabase.from("products").update(payload).eq("id", editing.id);
      if (error) return toast.error(error.message);
      toast.success("Product updated");
    } else {
      const { error } = await supabase.from("products").insert({ ...payload, created_by: user!.id });
      if (error) return toast.error(error.message);
      toast.success("Product added");
    }
    setOpen(false);
    setEditing(null);
    qc.invalidateQueries({ queryKey: ["products"] });
  }

  async function remove(id: string) {
    if (!confirm("Delete this product?")) return;
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Deleted");
    qc.invalidateQueries({ queryKey: ["products"] });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Products</h1>
          <p className="text-sm text-muted-foreground">Manage your catalog and stock levels.</p>
        </div>
        <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setEditing(null); }}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-1 h-4 w-4" /> Add product</Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>{editing ? "Edit product" : "New product"}</DialogTitle></DialogHeader>
            <form
              onSubmit={(e) => { e.preventDefault(); save(new FormData(e.currentTarget)); }}
              className="grid grid-cols-2 gap-4"
            >
              <Field label="Name" name="name" defaultValue={editing?.name} required className="col-span-2" />
              <Field label="SKU" name="sku" defaultValue={editing?.sku ?? ""} />
              <Field label="Category" name="category" defaultValue={editing?.category ?? ""} />
              <Field label="Cost price" name="cost_price" type="number" step="0.01" defaultValue={editing?.cost_price ?? 0} />
              <Field label="Selling price" name="selling_price" type="number" step="0.01" defaultValue={editing?.selling_price ?? 0} />
              <Field label="Quantity" name="quantity" type="number" defaultValue={editing?.quantity ?? 0} />
              <Field label="Low-stock threshold" name="low_stock_threshold" type="number" defaultValue={editing?.low_stock_threshold ?? 5} />
              <Field label="Barcode" name="barcode" defaultValue={editing?.barcode ?? ""} />
              <Field label="Expiry date" name="expiry_date" type="date" defaultValue={editing?.expiry_date ?? ""} />
              <Button type="submit" className="col-span-2">Save</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, SKU, category…" className="pl-9" />
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
        <table className="w-full text-sm">
          <thead className="text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3 text-left font-medium">Name</th>
              <th className="px-4 py-3 text-left font-medium">Category</th>
              <th className="px-4 py-3 text-right font-medium">Price</th>
              <th className="px-4 py-3 text-right font-medium">Stock</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr><td colSpan={5} className="p-8 text-center text-muted-foreground">No products yet.</td></tr>
            )}
            {filtered.map((p) => {
              const low = p.quantity <= p.low_stock_threshold;
              return (
                <tr key={p.id} className="border-t border-border">
                  <td className="px-4 py-3">
                    <div className="font-medium">{p.name}</div>
                    {p.sku && <div className="text-xs text-muted-foreground">SKU {p.sku}</div>}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{p.category ?? "—"}</td>
                  <td className="px-4 py-3 text-right">${Number(p.selling_price).toFixed(2)}</td>
                  <td className="px-4 py-3 text-right">
                    <span className={low ? "inline-flex items-center gap-1 text-warning" : ""}>
                      {low && <AlertTriangle className="h-3 w-3" />}
                      {p.quantity}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button variant="ghost" size="icon" onClick={() => { setEditing(p); setOpen(true); }}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => remove(p.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Field({ label, className, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <div className={`space-y-2 ${className ?? ""}`}>
      <Label htmlFor={props.name}>{label}</Label>
      <Input id={props.name} {...props} />
    </div>
  );
}
