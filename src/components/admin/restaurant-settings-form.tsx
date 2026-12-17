"use client";

import { Camera, Clock, Compass, Plus, Trash2, UtensilsCrossed } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import Swal from "sweetalert2";
import type { RestaurantSettings, ServiceChargeType } from "@/lib/menu/types";
import {
  DAY_LABELS,
  DAY_ORDER,
  summarizeWeeklySchedule,
  type CustomerGuideStep,
  type DayKey,
  type WeeklySchedule,
} from "@/lib/restaurant/schedule";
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
  const [heroDescription, setHeroDescription] = useState(
    settings.hero_description,
  );
  const [announcementText, setAnnouncementText] = useState(
    settings.announcement_text ?? "",
  );
  const [menuSectionTitle, setMenuSectionTitle] = useState(
    settings.menu_section_title,
  );
  const [menuSectionSubtitle, setMenuSectionSubtitle] = useState(
    settings.menu_section_subtitle,
  );
  const [customerGuideEnabled, setCustomerGuideEnabled] = useState(
    settings.customer_guide_enabled,
  );
  const [customerGuideSteps, setCustomerGuideSteps] = useState<
    CustomerGuideStep[]
  >(settings.customer_guide_steps);
  const [address, setAddress] = useState(settings.address);
  const [contactPhone, setContactPhone] = useState(settings.contact_phone ?? "");
  const [contactEmail, setContactEmail] = useState(settings.contact_email ?? "");
  const [weeklySchedule, setWeeklySchedule] = useState<WeeklySchedule>(
    settings.weekly_schedule,
  );
  const [timezone, setTimezone] = useState(settings.timezone || "Asia/Manila");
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

  function updateDaySchedule(
    day: DayKey,
    patch: Partial<WeeklySchedule[DayKey]>,
  ) {
    setWeeklySchedule((prev) => ({
      ...prev,
      [day]: { ...prev[day], ...patch },
    }));
  }

  function applyMondayHoursToAllOpenDays() {
    const mon = weeklySchedule.mon;
    setWeeklySchedule((prev) => {
      const next = { ...prev };
      for (const day of DAY_ORDER) {
        if (next[day].is_open) {
          next[day] = {
            ...next[day],
            open_time: mon.open_time,
            close_time: mon.close_time,
          };
        }
      }
      return next;
    });
  }

  function updateGuideStep(
    index: number,
    patch: Partial<CustomerGuideStep>,
  ) {
    setCustomerGuideSteps((prev) =>
      prev.map((step, i) => (i === index ? { ...step, ...patch } : step)),
    );
  }

  function addGuideStep() {
    if (customerGuideSteps.length >= 6) {
      return;
    }
    setCustomerGuideSteps((prev) => [
      ...prev,
      { title: "New step", description: "" },
    ]);
  }

  function removeGuideStep(index: number) {
    if (customerGuideSteps.length <= 1) {
      return;
    }
    setCustomerGuideSteps((prev) => prev.filter((_, i) => i !== index));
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

    const cleanedSteps = customerGuideSteps
      .map((step) => ({
        title: step.title.trim(),
        description: step.description.trim(),
      }))
      .filter((step) => step.title.length > 0 || step.description.length > 0);

    if (customerGuideEnabled && cleanedSteps.length === 0) {
      await Swal.fire({
        icon: "error",
        title: "Customer guide needs at least one step",
        text: "Add a step title/description or turn off the customer guide.",
      });
      return;
    }

    const computedOperatingHours = summarizeWeeklySchedule(weeklySchedule);

    setSaving(true);
    const supabase = createClient();
    const { error } = await supabase
      .from("restaurant_settings")
      .update({
        restaurant_name: restaurantName.trim(),
        tagline: tagline.trim(),
        hero_description: heroDescription.trim(),
        announcement_text: announcementText.trim() || null,
        menu_section_title: menuSectionTitle.trim() || "Our menu",
        menu_section_subtitle: menuSectionSubtitle.trim(),
        customer_guide_enabled: customerGuideEnabled,
        customer_guide_steps: cleanedSteps,
        address: address.trim(),
        contact_phone: contactPhone.trim() || null,
        contact_email: contactEmail.trim() || null,
        operating_hours: computedOperatingHours,
        weekly_schedule: weeklySchedule,
        timezone: timezone.trim() || "Asia/Manila",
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
          <div
            className={`grid size-28 place-items-center overflow-hidden rounded-2xl border border-border ${
              logoUrl ? "bg-white p-2" : "bg-secondary"
            }`}
          >
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={restaurantName}
                className="size-full object-contain"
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
        className="space-y-8 rounded-2xl border border-border bg-white p-6"
      >
        <div className="space-y-5">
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
              <span>Timezone</span>
              <select
                value={timezone}
                onChange={(event) => setTimezone(event.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-white px-3"
              >
                <option value="Asia/Manila">Asia/Manila (PHT, UTC+8)</option>
                <option value="Asia/Singapore">Asia/Singapore (SGT, UTC+8)</option>
                <option value="Asia/Tokyo">Asia/Tokyo (JST, UTC+9)</option>
                <option value="UTC">UTC</option>
              </select>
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
        </div>

        <div className="space-y-4 border-t border-border pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="inline-flex items-center gap-2 text-base font-semibold">
                <Clock aria-hidden="true" size={16} className="text-primary" />
                Operating days &amp; hours
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Live summary:{" "}
                <span className="font-medium text-foreground">
                  {summarizeWeeklySchedule(weeklySchedule)}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={applyMondayHoursToAllOpenDays}
              className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-secondary"
            >
              Copy Monday hours to open days
            </button>
          </div>

          <div className="divide-y divide-border rounded-xl border border-border">
            {DAY_ORDER.map((day) => {
              const entry = weeklySchedule[day];
              return (
                <div
                  key={day}
                  className="grid items-center gap-3 px-4 py-3 sm:grid-cols-[140px_110px_1fr]"
                >
                  <span className="text-sm font-medium">
                    {DAY_LABELS[day].full}
                  </span>

                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={entry.is_open}
                      onChange={(event) =>
                        updateDaySchedule(day, { is_open: event.target.checked })
                      }
                      className="size-4 rounded border-input accent-primary"
                    />
                    <span
                      className={
                        entry.is_open
                          ? "text-emerald-700"
                          : "text-muted-foreground"
                      }
                    >
                      {entry.is_open ? "Open" : "Closed"}
                    </span>
                  </label>

                  {entry.is_open ? (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <label className="flex items-center gap-1.5">
                        <span className="text-muted-foreground">Open</span>
                        <input
                          type="time"
                          value={entry.open_time}
                          onChange={(event) =>
                            updateDaySchedule(day, {
                              open_time: event.target.value,
                            })
                          }
                          className="h-9 rounded-lg border border-input px-2.5 text-sm"
                        />
                      </label>
                      <span className="text-muted-foreground">to</span>
                      <label className="flex items-center gap-1.5">
                        <span className="text-muted-foreground">Close</span>
                        <input
                          type="time"
                          value={entry.close_time}
                          onChange={(event) =>
                            updateDaySchedule(day, {
                              close_time: event.target.value,
                            })
                          }
                          className="h-9 rounded-lg border border-input px-2.5 text-sm"
                        />
                      </label>
                    </div>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      Closed all day
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-4 border-t border-border pt-6">
          <div>
            <h2 className="inline-flex items-center gap-2 text-base font-semibold">
              <Compass aria-hidden="true" size={16} className="text-primary" />
              Landing page content &amp; customer guide
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Customize what customers see on the home page and how they are guided to order.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1 text-sm font-medium sm:col-span-2">
              <span>Hero headline / tagline</span>
              <input
                type="text"
                maxLength={200}
                value={tagline}
                onChange={(event) => setTagline(event.target.value)}
                className="h-10 w-full rounded-lg border border-input px-3"
              />
            </label>

            <label className="block space-y-1 text-sm font-medium sm:col-span-2">
              <span>Hero description</span>
              <textarea
                rows={2}
                maxLength={400}
                value={heroDescription}
                onChange={(event) => setHeroDescription(event.target.value)}
                className="w-full rounded-lg border border-input px-3 py-2 text-sm"
              />
            </label>

            <label className="block space-y-1 text-sm font-medium sm:col-span-2">
              <span>Announcement banner (optional)</span>
              <input
                type="text"
                maxLength={240}
                placeholder="e.g., Weekend special: 10% off group platters · Walk-ins welcome!"
                value={announcementText}
                onChange={(event) => setAnnouncementText(event.target.value)}
                className="h-10 w-full rounded-lg border border-input px-3"
              />
            </label>

            <label className="block space-y-1 text-sm font-medium">
              <span>Menu section title</span>
              <input
                type="text"
                maxLength={80}
                value={menuSectionTitle}
                onChange={(event) => setMenuSectionTitle(event.target.value)}
                className="h-10 w-full rounded-lg border border-input px-3"
              />
            </label>

            <label className="block space-y-1 text-sm font-medium">
              <span>Menu section subtitle</span>
              <input
                type="text"
                maxLength={300}
                value={menuSectionSubtitle}
                onChange={(event) => setMenuSectionSubtitle(event.target.value)}
                className="h-10 w-full rounded-lg border border-input px-3"
              />
            </label>
          </div>

          <div className="space-y-3 rounded-xl border border-border bg-secondary/25 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={customerGuideEnabled}
                  onChange={(event) =>
                    setCustomerGuideEnabled(event.target.checked)
                  }
                  className="size-4 rounded border-input accent-primary"
                />
                <span>Show &ldquo;How to order&rdquo; customer guide on landing page</span>
              </label>

              {customerGuideEnabled && customerGuideSteps.length < 6 ? (
                <button
                  type="button"
                  onClick={addGuideStep}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-white px-2.5 py-1 text-xs font-medium hover:bg-secondary"
                >
                  <Plus aria-hidden="true" size={14} />
                  Add step
                </button>
              ) : null}
            </div>

            {customerGuideEnabled ? (
              <div className="space-y-3">
                {customerGuideSteps.map((step, index) => (
                  <div
                    key={index}
                    className="grid gap-2 rounded-lg border border-border bg-white p-3 sm:grid-cols-[1fr_1.5fr_auto]"
                  >
                    <input
                      type="text"
                      maxLength={80}
                      placeholder={`Step ${index + 1} title`}
                      value={step.title}
                      onChange={(event) =>
                        updateGuideStep(index, { title: event.target.value })
                      }
                      className="h-9 rounded-lg border border-input px-2.5 text-sm font-medium"
                    />
                    <input
                      type="text"
                      maxLength={220}
                      placeholder="Short guidance for the customer"
                      value={step.description}
                      onChange={(event) =>
                        updateGuideStep(index, {
                          description: event.target.value,
                        })
                      }
                      className="h-9 rounded-lg border border-input px-2.5 text-sm"
                    />
                    <button
                      type="button"
                      disabled={customerGuideSteps.length <= 1}
                      onClick={() => removeGuideStep(index)}
                      aria-label={`Remove step ${index + 1}`}
                      className="inline-flex h-9 items-center justify-center rounded-lg border border-border px-2.5 text-xs text-destructive hover:bg-secondary disabled:opacity-40"
                    >
                      <Trash2 aria-hidden="true" size={14} />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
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
