"use client";

import { Camera, Trash2, UtensilsCrossed } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import Swal from "sweetalert2";
import type { RestaurantSettings, ServiceChargeType } from "@/lib/menu/types";
import { createClient } from "@/lib/supabase/browser";

const MAX_LOGO_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Map<string, string>([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

export function RestaurantSettingsForm({
  settings,
  userId,
}: {
  settings: RestaurantSettings;
  userId: string;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [restaurantName, setRestaurantName] = useState(settings.restaurant_name);
  const [tagline, setTagline] = useState(settings.tagline);
  const [address, setAddress] = useState(settings.address);
  const [contactPhone, setContactPhone] = useState(settings.contact_phone ?? "");
  const [contactEmail, setContactEmail] = useState(settings.contact_email ?? "");
  const [operatingHours, setOperatingHours] = useState(settings.operating_hours);
  const [serviceChargeType, setServiceChargeType] = useState<ServiceChargeType>(
    settings.service_charge_type,
  );
  const [serviceChargeValue, setServiceChargeValue] = useState(
    String(settings.service_charge_value),
  );

  const [logoPath, setLogoPath] = useState<string | null>(settings.logo_path);
  const [logoUrl, setLogoUrl] = useState<string | null>(settings.logo_url);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleLogoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    const ext = ALLOWED_MIME_TYPES.get(file.type);
    if (!ext) {
      await Swal.fire({
        icon: "error",
        title: "Unsupported image format",
        text: "Please upload a JPG, PNG, or WebP logo.",
      });
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      await Swal.fire({
        icon: "error",
        title: "Image too large",
        text: "Logo must be 5 MB or smaller.",
      });
      return;
    }

    setUploadingLogo(true);
    const supabase = createClient();
    const nextPath = `logo/${crypto.randomUUID()}.${ext}`;
    const oldPath = logoPath;

    const { error: uploadError } = await supabase.storage
      .from("menu-images")
      .upload(nextPath, file, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      setUploadingLogo(false);
      await Swal.fire({
        icon: "error",
        title: "Unable to upload logo",
        text: uploadError.message,
      });
      return;
    }

    const { error: updateError } = await supabase
      .from("restaurant_settings")
      .update({ logo_path: nextPath, updated_by: userId })
      .eq("id", 1);

    if (updateError) {
      await supabase.storage.from("menu-images").remove([nextPath]);
      setUploadingLogo(false);
      await Swal.fire({
        icon: "error",
        title: "Unable to save logo",
        text: updateError.message,
      });
      return;
    }

    if (oldPath && oldPath !== nextPath) {
      await supabase.storage.from("menu-images").remove([oldPath]);
    }

    const { data: pub } = supabase.storage
      .from("menu-images")
      .getPublicUrl(nextPath);

    setLogoPath(nextPath);
    setLogoUrl(pub.publicUrl);
    setUploadingLogo(false);
    router.refresh();
  }

  async function handleRemoveLogo() {
    if (!logoPath) {
      return;
    }
    setUploadingLogo(true);
    const supabase = createClient();
    const oldPath = logoPath;

    const { error } = await supabase
      .from("restaurant_settings")
      .update({ logo_path: null, updated_by: userId })
      .eq("id", 1);

    if (error) {
      setUploadingLogo(false);
      await Swal.fire({
        icon: "error",
        title: "Unable to remove logo",
        text: error.message,
      });
      return;
    }

    await supabase.storage.from("menu-images").remove([oldPath]);
    setLogoPath(null);
    setLogoUrl(null);
    setUploadingLogo(false);
    router.refresh();
  }

  async function saveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const chargeNum = Number(serviceChargeValue || 0);
    if (!restaurantName.trim() || Number.isNaN(chargeNum) || chargeNum < 0) {
      await Swal.fire({
        icon: "error",
        title: "Invalid settings",
        text: "Enter a restaurant name and a non-negative service-charge value.",
      });
      return;
    }

    setSaving(true);
    const supabase = createClient();
    const { error } = await supabase
      .from("restaurant_settings")
      .update({
        restaurant_name: restaurantName.trim(),
        tagline: tagline.trim(),
        address: address.trim(),
        contact_phone: contactPhone.trim() || null,
        contact_email: contactEmail.trim() || null,
        operating_hours: operatingHours.trim(),
        service_charge_type: serviceChargeType,
        service_charge_value: serviceChargeType === "none" ? 0 : chargeNum,
        updated_by: userId,
      })
      .eq("id", 1);

    setSaving(false);

    if (error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to save settings",
        text: error.message,
      });
      return;
    }

    await Swal.fire({
      icon: "success",
      title: "Settings saved",
      timer: 1300,
      showConfirmButton: false,
    });
    router.refresh();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
      <section className="rounded-2xl border border-border bg-white p-6">
        <h2 className="text-base font-semibold">Restaurant logo</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Shown in the public header and digital menu. JPG, PNG, or WebP up to 5 MB.
        </p>

        <div className="mt-6 flex flex-col items-center gap-4">
          <div className="grid size-28 place-items-center overflow-hidden rounded-2xl border border-border bg-secondary">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={restaurantName}
                className="size-full object-cover"
              />
            ) : (
              <UtensilsCrossed
                aria-hidden="true"
                size={34}
                className="text-muted-foreground"
              />
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleLogoChange}
            className="hidden"
          />

          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              disabled={uploadingLogo}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
            >
              <Camera aria-hidden="true" size={16} />
              {uploadingLogo ? "Uploading..." : logoUrl ? "Change logo" : "Upload logo"}
            </button>
            {logoPath ? (
              <button
                type="button"
                disabled={uploadingLogo}
                onClick={handleRemoveLogo}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium text-destructive hover:bg-secondary disabled:opacity-60"
              >
                <Trash2 aria-hidden="true" size={15} />
                Remove
              </button>
            ) : null}
          </div>
        </div>
      </section>

      <form
        onSubmit={saveSettings}
        className="space-y-5 rounded-2xl border border-border bg-white p-6"
      >
        <h2 className="text-base font-semibold">Public details &amp; billing</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1 text-sm font-medium">
            <span>Restaurant name</span>
            <input
              type="text"
              required
              maxLength={120}
              value={restaurantName}
              onChange={(event) => setRestaurantName(event.target.value)}
              className="h-10 w-full rounded-lg border border-input px-3"
            />
          </label>

          <label className="block space-y-1 text-sm font-medium">
            <span>Operating hours</span>
            <input
              type="text"
              required
              maxLength={160}
              value={operatingHours}
              onChange={(event) => setOperatingHours(event.target.value)}
              className="h-10 w-full rounded-lg border border-input px-3"
            />
          </label>

          <label className="block space-y-1 text-sm font-medium sm:col-span-2">
            <span>Hero tagline</span>
            <input
              type="text"
              maxLength={200}
              value={tagline}
              onChange={(event) => setTagline(event.target.value)}
              className="h-10 w-full rounded-lg border border-input px-3"
            />
          </label>

          <label className="block space-y-1 text-sm font-medium sm:col-span-2">
            <span>Address</span>
            <input
              type="text"
              maxLength={240}
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              className="h-10 w-full rounded-lg border border-input px-3"
            />
          </label>

          <label className="block space-y-1 text-sm font-medium">
            <span>Contact phone (optional)</span>
            <input
              type="tel"
              value={contactPhone}
              onChange={(event) => setContactPhone(event.target.value)}
              className="h-10 w-full rounded-lg border border-input px-3"
            />
          </label>

          <label className="block space-y-1 text-sm font-medium">
            <span>Contact email (optional)</span>
            <input
              type="email"
              value={contactEmail}
              onChange={(event) => setContactEmail(event.target.value)}
              className="h-10 w-full rounded-lg border border-input px-3"
            />
          </label>

          <label className="block space-y-1 text-sm font-medium">
            <span>Service charge type</span>
            <select
              value={serviceChargeType}
              onChange={(event) =>
                setServiceChargeType(event.target.value as ServiceChargeType)
              }
              className="h-10 w-full rounded-lg border border-input bg-white px-3"
            >
              <option value="none">None</option>
              <option value="percentage">Percentage (%)</option>
              <option value="fixed">Fixed amount (PHP)</option>
            </select>
          </label>

          <label className="block space-y-1 text-sm font-medium">
            <span>
              Service charge value{" "}
              {serviceChargeType === "percentage" ? "(%)" : "(PHP)"}
            </span>
            <input
              type="number"
              min="0"
              step="0.01"
              disabled={serviceChargeType === "none"}
              value={serviceChargeType === "none" ? "0" : serviceChargeValue}
              onChange={(event) => setServiceChargeValue(event.target.value)}
              className="h-10 w-full rounded-lg border border-input px-3 disabled:bg-secondary/60"
            />
          </label>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="h-10 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save settings"}
          </button>
        </div>
      </form>
    </div>
  );
}
