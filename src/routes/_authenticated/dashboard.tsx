import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { DollarSign, ShoppingCart, Package, Users, TrendingUp, AlertTriangle } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } from "recharts";
import { format, subDays, startOfDay } from "date-fns";

export const Route = createFileRoute("/_authenticated/dashboard")({ component: Dashboard });

function Dashboard() {
  const { data, isLoading } = useQuery({
    queryKey: ["dashboard"],
    queryFn: async () => {
      const since = subDays(new Date(), 30).toISOString();
      const [salesRes, prodRes, custRes, recentRes] = await Promise.all([
        supabase.from("sales").select("total, created_at").gte("created_at", since),
        supabase.from("products").select("id, name, quantity, low_stock_threshold"),
        supabase.from("customers").select("id"),
        supabase.from("sales").select("id, invoice_number, total, payment_method, created_at").order("created_at", { ascending: false }).limit(5),
      ]);
      const sales = salesRes.data ?? [];
      const products = prodRes.data ?? [];
      const today = startOfDay(new Date()).getTime();
      const todaySales = sales.filter((s) => new Date(s.created_at).getTime() >= today);

      // Group sales by day for chart
      const byDay = new Map<string, number>();
      for (let i = 6; i >= 0; i--) {
        const d = format(subDays(new Date(), i), "MMM d");
        byDay.set(d, 0);
      }
      for (const s of sales) {
        const d = format(new Date(s.created_at), "MMM d");
        if (byDay.has(d)) byDay.set(d, (byDay.get(d) ?? 0) + Number(s.total));
      }
      const chart = Array.from(byDay, ([day, total]) => ({ day, total: Number(total.toFixed(2)) }));

      return {
        revenue30: sales.reduce((a, s) => a + Number(s.total), 0),
        salesToday: todaySales.reduce((a, s) => a + Number(s.total), 0),
        countToday: todaySales.length,
        productCount: products.length,
        customerCount: custRes.data?.length ?? 0,
        lowStock: products.filter((p) => p.quantity <= p.low_stock_threshold),
        recent: recentRes.data ?? [],
        chart,
      };
    },
  });

  if (isLoading) return <div className="text-muted-foreground">Loading…</div>;

  const stats = [
    { label: "Revenue (30d)", value: fmt(data!.revenue30), icon: TrendingUp, accent: "text-primary" },
    { label: "Sales today", value: fmt(data!.salesToday), icon: DollarSign, accent: "text-success" },
    { label: "Transactions today", value: data!.countToday.toString(), icon: ShoppingCart, accent: "text-warning" },
    { label: "Products", value: data!.productCount.toString(), icon: Package, accent: "text-primary-glow" },
    { label: "Customers", value: data!.customerCount.toString(), icon: Users, accent: "text-primary" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">A snapshot of your business right now.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-border bg-card p-5 shadow-card">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">{s.label}</span>
              <s.icon className={`h-4 w-4 ${s.accent}`} />
            </div>
            <p className="mt-3 text-2xl font-semibold">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-6 shadow-card lg:col-span-2">
          <h2 className="text-sm font-medium">Revenue · last 7 days</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data!.chart}>
                <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.28 0.04 270)" vertical={false} />
                <XAxis dataKey="day" stroke="oklch(0.70 0.03 270)" fontSize={12} />
                <YAxis stroke="oklch(0.70 0.03 270)" fontSize={12} />
                <Tooltip
                  contentStyle={{ background: "oklch(0.19 0.04 270)", border: "1px solid oklch(0.28 0.04 270)", borderRadius: 8 }}
                  labelStyle={{ color: "oklch(0.97 0.01 270)" }}
                />
                <Bar dataKey="total" fill="oklch(0.62 0.21 277)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 shadow-card">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-warning" />
            <h2 className="text-sm font-medium">Low stock</h2>
          </div>
          {data!.lowStock.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">All products are well stocked.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {data!.lowStock.slice(0, 6).map((p) => (
                <li key={p.id} className="flex items-center justify-between text-sm">
                  <span className="truncate">{p.name}</span>
                  <span className="rounded-md bg-warning/10 px-2 py-0.5 text-xs text-warning">{p.quantity} left</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card shadow-card">
        <div className="border-b border-border px-6 py-4">
          <h2 className="text-sm font-medium">Recent transactions</h2>
        </div>
        {data!.recent.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">No sales yet. Head to Point of Sale to create your first invoice.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-6 py-3 text-left font-medium">Invoice</th>
                <th className="px-6 py-3 text-left font-medium">Method</th>
                <th className="px-6 py-3 text-left font-medium">Date</th>
                <th className="px-6 py-3 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {data!.recent.map((s) => (
                <tr key={s.id} className="border-t border-border">
                  <td className="px-6 py-3 font-mono text-xs">{s.invoice_number}</td>
                  <td className="px-6 py-3 capitalize">{s.payment_method}</td>
                  <td className="px-6 py-3 text-muted-foreground">{format(new Date(s.created_at), "MMM d, HH:mm")}</td>
                  <td className="px-6 py-3 text-right font-medium">{fmt(Number(s.total))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function fmt(n: number) {
  return new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" }).format(n);
}
