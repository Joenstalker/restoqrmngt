export function MenuLoadingSkeleton() {
  return (
    <div className="min-h-screen bg-[#FAF9F6] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex h-14 items-center justify-between rounded-2xl border border-[#EAE6DF] bg-white px-5">
          <div className="flex items-center gap-3">
            <div className="size-9 animate-pulse rounded-xl bg-[#EAE6DF]" />
            <div className="h-4 w-28 animate-pulse rounded-full bg-[#EAE6DF]" />
          </div>
          <div className="h-9 w-28 animate-pulse rounded-full bg-[#EAE6DF]" />
        </div>

        <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="space-y-4 rounded-3xl border border-[#EAE6DF] bg-white p-7">
            <div className="h-6 w-48 animate-pulse rounded-full bg-[#EAE6DF]" />
            <div className="h-12 w-3/4 animate-pulse rounded-2xl bg-[#EAE6DF]" />
            <div className="h-4 w-2/3 animate-pulse rounded-full bg-[#EAE6DF]" />
            <div className="flex gap-3 pt-2">
              <div className="h-11 w-36 animate-pulse rounded-full bg-[#EAE6DF]" />
              <div className="h-11 w-36 animate-pulse rounded-full bg-[#EAE6DF]" />
            </div>
          </div>

          <div className="space-y-4 rounded-3xl border border-[#EAE6DF] bg-white p-6">
            <div className="flex justify-between">
              <div className="h-5 w-32 animate-pulse rounded-full bg-[#EAE6DF]" />
              <div className="h-6 w-28 animate-pulse rounded-full bg-[#EAE6DF]" />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-20 animate-pulse rounded-2xl bg-[#FAF9F6]"
                />
              ))}
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center gap-3 rounded-2xl border border-[#EAE6DF] bg-white p-3.5"
            >
              <div className="h-[72px] w-[92px] shrink-0 animate-pulse rounded-[11px] bg-[#EAE6DF]" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-2/3 animate-pulse rounded-full bg-[#EAE6DF]" />
                <div className="h-3 w-full animate-pulse rounded-full bg-[#EAE6DF]" />
                <div className="h-4 w-16 animate-pulse rounded-full bg-[#EAE6DF]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
