import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { ArrowRight, BarChart3, Package, ShoppingCart, Users, Zap, Shield } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({ component: Landing });

function Landing() {
  const { user, loading } = useAuth();
  if (!loading && user) return <Navigate to="/dashboard" />;

  return (
    <div className="min-h-screen bg-background">
      {/* nav */}
      <header className="border-b border-border/60">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2">
            <div className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-primary shadow-glow">
              <Zap className="h-5 w-5 text-primary-foreground" />
            </div>
            <span className="text-lg font-semibold tracking-tight">Sam SME</span>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/login" className="text-sm text-muted-foreground hover:text-foreground">Sign in</Link>
            <Button asChild><Link to="/signup">Start free <ArrowRight className="ml-1 h-4 w-4" /></Link></Button>
          </div>
        </div>
      </header>

      {/* hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-32 left-1/2 h-[500px] w-[800px] -translate-x-1/2 rounded-full bg-primary/20 blur-[120px]" />
        <div className="mx-auto max-w-5xl px-6 py-24 text-center">
          <span className="inline-flex items-center rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground">
            Built for SMEs in emerging markets
          </span>
          <h1 className="mt-6 text-5xl font-bold tracking-tight md:text-6xl">
            Run your whole business
            <span className="block bg-gradient-primary bg-clip-text text-transparent">from one screen.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
            Sales, inventory, customers, and reports — replace paper and spreadsheets with a fast,
            secure cloud platform designed for shops, distributors, and service businesses.
          </p>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <Button size="lg" asChild className="shadow-glow">
              <Link to="/signup">Create your business <ArrowRight className="ml-2 h-4 w-4" /></Link>
            </Button>
            <Button size="lg" variant="outline" asChild><Link to="/login">Sign in</Link></Button>
          </div>
        </div>
      </section>

      {/* features */}
      <section className="mx-auto max-w-6xl px-6 pb-24">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { icon: ShoppingCart, title: "Point of Sale", text: "Fast checkout with cart, discounts, and multiple payment methods." },
            { icon: Package, title: "Inventory", text: "Real-time stock, low-stock alerts, and expiry tracking." },
            { icon: Users, title: "Customers", text: "Profiles, loyalty points, and balances at your fingertips." },
            { icon: BarChart3, title: "Live Dashboard", text: "Sales, revenue, and top products updated instantly." },
            { icon: Shield, title: "Role-based access", text: "Owners, managers, cashiers — each sees only what they need." },
            { icon: Zap, title: "Cloud-native", text: "Multi-device access with automatic backups." },
          ].map((f) => (
            <div key={f.title} className="rounded-xl border border-border bg-card p-6 shadow-card transition hover:border-primary/40">
              <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-semibold">{f.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-border/60 py-8 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} Sam SME. Built for growing businesses.
      </footer>
    </div>
  );
}
