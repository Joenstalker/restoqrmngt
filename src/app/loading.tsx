import { BrandLoader } from "@/components/system/brand-loader";

export default function RootLoading() {
  return (
    <BrandLoader
      variant="fullscreen"
      label="Setting the table"
      sublabel="Getting the menu, tables, and live status ready for you..."
    />
  );
}
