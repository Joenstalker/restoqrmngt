const preparationStages = [
  "Pending",
  "Accepted",
  "Preparing",
  "Ready",
  "Served",
  "Completed",
];

export default function KitchenPage() {
  return (
    <div className="space-y-7">
      <header>
        <p className="text-sm font-medium text-primary">Kitchen display</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">
          Order preparation
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Kitchen accounts will only be able to view orders and advance these
          preparation stages.
        </p>
      </header>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {preparationStages.map((stage, index) => (
          <section
            className="min-h-36 rounded-xl border border-border bg-white p-4"
            key={stage}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">{stage}</h2>
              <span className="grid size-7 place-items-center rounded-full bg-secondary text-xs font-semibold">
                {index + 1}
              </span>
            </div>
            <p className="mt-5 text-sm text-muted-foreground">
              Order queue will appear when the ordering module is connected.
            </p>
          </section>
        ))}
      </div>
      <p className="rounded-xl border border-dashed border-border bg-white/70 p-5 text-sm leading-6 text-muted-foreground">
        This protected kitchen workspace is ready for the next order-management
        phase. No order data is available in this access-control phase.
      </p>
    </div>
  );
}
