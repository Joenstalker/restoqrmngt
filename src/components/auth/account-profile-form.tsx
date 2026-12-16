"use client";

import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { Camera, Trash2, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import Swal from "sweetalert2";
import { z } from "zod";
import type { UserProfile } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/browser";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Map<string, string>([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

const profileFormSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(100, "Full name must be 100 characters or fewer."),
  phone: z
    .string()
    .trim()
    .refine(
      (value) => value.length === 0 || (value.length >= 5 && value.length <= 30),
      "Phone number must be between 5 and 30 characters.",
    ),
  bio: z
    .string()
    .trim()
    .max(500, "Bio must be 500 characters or fewer."),
});

type ProfileFormValues = z.infer<typeof profileFormSchema>;

const roleLabels: Record<UserProfile["role"], string> = {
  admin: "Administrator",
  staff: "Restaurant staff",
  kitchen: "Kitchen staff",
};

export function AccountProfileForm({ profile }: { profile: UserProfile }) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [avatarPath, setAvatarPath] = useState<string | null>(profile.avatar_path);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile.avatar_url);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: {
      full_name: profile.full_name,
      phone: profile.phone ?? "",
      bio: profile.bio ?? "",
    },
  });

  async function handleAvatarChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    const extension = ALLOWED_MIME_TYPES.get(file.type);
    if (!extension) {
      await Swal.fire({
        icon: "error",
        title: "Unsupported image format",
        text: "Please upload a JPG, PNG, or WebP image.",
      });
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      await Swal.fire({
        icon: "error",
        title: "Image too large",
        text: "Profile pictures must be 2 MB or smaller.",
      });
      return;
    }

    setUploadingAvatar(true);
    const supabase = createClient();
    const nextPath = `${profile.id}/${crypto.randomUUID()}.${extension}`;
    const previousPath = avatarPath;

    const { error: uploadError } = await supabase.storage
      .from("profile-avatars")
      .upload(nextPath, file, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      setUploadingAvatar(false);
      await Swal.fire({
        icon: "error",
        title: "Unable to upload picture",
        text: "Please check your connection and try again.",
      });
      return;
    }

    const { error: updateError } = await supabase
      .from("user_profiles")
      .update({ avatar_path: nextPath })
      .eq("id", profile.id);

    if (updateError) {
      await supabase.storage.from("profile-avatars").remove([nextPath]);
      setUploadingAvatar(false);
      await Swal.fire({
        icon: "error",
        title: "Unable to save profile picture",
        text: "Your account permissions could not be verified.",
      });
      return;
    }

    if (previousPath && previousPath !== nextPath) {
      await supabase.storage.from("profile-avatars").remove([previousPath]);
    }

    const { data: signed } = await supabase.storage
      .from("profile-avatars")
      .createSignedUrl(nextPath, 3600);

    setAvatarPath(nextPath);
    setAvatarUrl(signed?.signedUrl ?? URL.createObjectURL(file));
    setUploadingAvatar(false);
    router.refresh();
  }

  async function handleRemoveAvatar() {
    if (!avatarPath) {
      return;
    }

    setUploadingAvatar(true);
    const supabase = createClient();
    const previousPath = avatarPath;

    const { error: updateError } = await supabase
      .from("user_profiles")
      .update({ avatar_path: null })
      .eq("id", profile.id);

    if (updateError) {
      setUploadingAvatar(false);
      await Swal.fire({
        icon: "error",
        title: "Unable to remove picture",
        text: "Please try again.",
      });
      return;
    }

    await supabase.storage.from("profile-avatars").remove([previousPath]);
    setAvatarPath(null);
    setAvatarUrl(null);
    setUploadingAvatar(false);
    router.refresh();
  }

  async function onSubmit(values: ProfileFormValues) {
    setSaving(true);
    const supabase = createClient();
    const { error } = await supabase
      .from("user_profiles")
      .update({
        full_name: values.full_name,
        phone: values.phone.length > 0 ? values.phone : null,
        bio: values.bio.length > 0 ? values.bio : null,
      })
      .eq("id", profile.id);

    setSaving(false);

    if (error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to update profile",
        text: "Check your details and try again.",
      });
      return;
    }

    await Swal.fire({
      icon: "success",
      title: "Profile updated",
      timer: 1300,
      showConfirmButton: false,
    });
    router.refresh();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
      <section className="rounded-2xl border border-border bg-white p-6">
        <h2 className="text-base font-semibold">Profile picture</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Visible to you and restaurant administrators. JPG, PNG, or WebP up to 2 MB.
        </p>

        <div className="mt-6 flex flex-col items-center gap-4">
          <div className="relative grid size-28 place-items-center overflow-hidden rounded-full border border-border bg-secondary">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={profile.full_name}
                className="size-full object-cover"
              />
            ) : (
              <User aria-hidden="true" size={40} className="text-muted-foreground" />
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleAvatarChange}
            className="hidden"
          />

          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              disabled={uploadingAvatar}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
            >
              <Camera aria-hidden="true" size={16} />
              {uploadingAvatar ? "Uploading..." : avatarUrl ? "Change photo" : "Upload photo"}
            </button>

            {avatarPath ? (
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={handleRemoveAvatar}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-white px-3 text-sm font-medium text-destructive hover:bg-secondary disabled:opacity-60"
              >
                <Trash2 aria-hidden="true" size={15} />
                Remove
              </button>
            ) : null}
          </div>
        </div>

        <dl className="mt-7 space-y-3 border-t border-border pt-5 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted-foreground">Role</dt>
            <dd className="font-medium">{roleLabels[profile.role]}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted-foreground">Status</dt>
            <dd className="font-medium text-emerald-700">
              {profile.is_active ? "Active" : "Inactive"}
            </dd>
          </div>
          <div className="pt-2">
            <Link
              href="/auth/update-password"
              className="text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              Change password
            </Link>
          </div>
        </dl>
      </section>

      <section className="rounded-2xl border border-border bg-white p-6">
        <h2 className="text-base font-semibold">Personal details</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Keep your contact information and notes up to date.
        </p>

        <form className="mt-6 space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
          <label className="block space-y-2 text-sm font-medium">
            <span>Email address</span>
            <input
              type="email"
              value={profile.email}
              disabled
              className="h-11 w-full rounded-lg border border-input bg-secondary/60 px-3 text-muted-foreground"
            />
          </label>

          <label className="block space-y-2 text-sm font-medium">
            <span>Full name</span>
            <input
              {...register("full_name")}
              type="text"
              className="h-11 w-full rounded-lg border border-input bg-white px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            {errors.full_name ? (
              <span className="text-sm text-destructive">{errors.full_name.message}</span>
            ) : null}
          </label>

          <label className="block space-y-2 text-sm font-medium">
            <span>Phone number (optional)</span>
            <input
              {...register("phone")}
              type="tel"
              placeholder="+63 912 345 6789"
              className="h-11 w-full rounded-lg border border-input bg-white px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            {errors.phone ? (
              <span className="text-sm text-destructive">{errors.phone.message}</span>
            ) : null}
          </label>

          <label className="block space-y-2 text-sm font-medium">
            <span>Bio / Shift notes (optional)</span>
            <textarea
              {...register("bio")}
              rows={4}
              placeholder="Role responsibilities, preferred shift, or emergency contact note..."
              className="w-full rounded-lg border border-input bg-white p-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            {errors.bio ? (
              <span className="text-sm text-destructive">{errors.bio.message}</span>
            ) : null}
          </label>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="h-11 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save changes"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
