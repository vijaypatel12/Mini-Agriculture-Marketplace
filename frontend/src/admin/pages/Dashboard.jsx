import { AlertTriangle, CircleAlert, IndianRupee, Package, ShoppingCart, Store, Users } from "lucide-react";
import { Link } from "react-router-dom";

import { dashboardApi } from "../api";
import { SalesChart, StatusChart } from "../charts";
import { formatDate, formatINR, plural } from "../format";
import { useLoad } from "../hooks";
import { Badge, PageHeader, ProductThumb, Spinner, StatusBadge, StockBadge, styles } from "../ui";

function StatCard({ label, value, note, icon: Icon, to }) {
  return (
    <Link to={to} className={`${styles.card} block p-4 transition hover:border-emerald-300 hover:shadow-sm`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-stone-500">{label}</p>
        <Icon className="h-4 w-4 text-stone-400" />
      </div>
      <p className="mt-2 text-2xl font-semibold text-stone-900">{value}</p>
      <p className="mt-1 text-xs text-stone-500">{note}</p>
    </Link>
  );
}

function Panel({ title, link, linkLabel = "View all", children }) {
  return (
    <section className={`${styles.card} min-w-0`}>
      <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
        <h2 className="text-sm font-semibold text-stone-900">{title}</h2>
        <Link to={link} className="text-sm font-medium text-emerald-700 hover:underline">
          {linkLabel}
        </Link>
      </div>
      {children}
    </section>
  );
}

const Empty = ({ children }) => <p className="px-4 py-8 text-center text-sm text-stone-500">{children}</p>;

export default function Dashboard() {
  const { data, loading, error, reload } = useLoad((signal) => dashboardApi.get(signal), []);

  if (error) {
    return (
      <div className="flex flex-col items-center gap-3 py-20 text-center">
        <CircleAlert className="h-8 w-8 text-red-600" />
        <p className="text-sm text-stone-700">{error}</p>
        <button className={styles.secondary} onClick={reload}>
          Try again
        </button>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="flex justify-center py-20">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  const { stats } = data;
  const inactive = stats.total_products - stats.active_products;

  return (
    <div className={loading ? "opacity-70" : ""}>
      <PageHeader title="Dashboard" subtitle="How the marketplace is doing right now" />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Total revenue" value={formatINR(stats.total_revenue)} note="Incl. GST, excl. cancelled" icon={IndianRupee} to="/admin/orders" />
        <StatCard label="Total orders" value={stats.total_orders} note="All statuses" icon={ShoppingCart} to="/admin/orders" />
        <StatCard label="Total products" value={stats.total_products} note={inactive ? `${inactive} inactive` : "All active"} icon={Package} to="/admin/products" />
        <StatCard label="Total customers" value={stats.total_customers} note="Registered accounts" icon={Users} to="/admin/customers" />
        <StatCard label="Total sellers" value={stats.total_sellers} note="Supplying products" icon={Store} to="/admin/sellers" />
        <StatCard
          label="Low stock products"
          value={stats.low_stock_products}
          note={`${data.low_stock_threshold} or fewer in stock`}
          icon={AlertTriangle}
          to="/admin/products?low_stock=1"
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <section className={`${styles.card} min-w-0 p-4 lg:col-span-2`}>
          <SalesChart sales={data.sales} />
        </section>
        <section className={`${styles.card} min-w-0 p-4`}>
          <StatusChart counts={data.order_status} />
        </section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <Panel title="Recent orders" link="/admin/orders">
            {data.recent_orders.length === 0 ? (
              <Empty>No orders yet.</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-max">
                  <tbody className="divide-y divide-stone-100">
                    {data.recent_orders.map((order) => (
                      <tr key={order.id}>
                        <td className={`${styles.td} font-medium text-stone-900`}>#{order.id}</td>
                        <td className={styles.td}>
                          <p className="text-stone-900">{order.customer_name}</p>
                          <p className="text-xs text-stone-500">{order.customer_email}</p>
                        </td>
                        <td className={styles.td}>{formatDate(order.created_at)}</td>
                        <td className={styles.td}>
                          <StatusBadge status={order.status} />
                        </td>
                        <td className={`${styles.td} text-right font-medium text-stone-900 tabular-nums`}>{formatINR(order.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>

        <Panel title="Low stock" link="/admin/products?low_stock=1">
          {data.low_stock.length === 0 ? (
            <Empty>Every active product is well stocked.</Empty>
          ) : (
            <ul className="divide-y divide-stone-100">
              {data.low_stock.map((product) => (
                <li key={product.id} className="flex items-center gap-3 px-4 py-2.5">
                  <ProductThumb src={product.image_url} className="h-9 w-9" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-stone-900">{product.name}</p>
                    <p className="truncate text-xs text-stone-500">{product.seller.name}</p>
                  </div>
                  <StockBadge stock={product.stock} threshold={data.low_stock_threshold} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="mt-4">
        <Panel title="Recent products" link="/admin/products">
          {data.recent_products.length === 0 ? (
            <Empty>No products yet.</Empty>
          ) : (
            <ul className="grid divide-y divide-stone-100 sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-5">
              {data.recent_products.map((product) => (
                <li key={product.id} className="flex items-center gap-3 px-4 py-3">
                  <ProductThumb src={product.image_url} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-stone-900">{product.name}</p>
                    <p className="truncate text-xs text-stone-500">
                      {formatINR(product.price)} · {plural(product.stock, "unit")}
                    </p>
                    {!product.is_active && <Badge>Inactive</Badge>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
