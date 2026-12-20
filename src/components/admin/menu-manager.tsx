"use client";

import {
  Camera,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Trash2,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import Swal from "sweetalert2";
import { hasPermission, type UserProfile } from "@/lib/auth/roles";
import type { MenuCategory, MenuItem } from "@/lib/menu/types";
import { createClient } from "@/lib/supabase/browser";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Map<string, string>([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

const pesoFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
});

function toSlug(value: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || `category-${Date.now()}`;
}

export function MenuManager({
  initialCategories,
  initialItems,
  profile,
}: {
  initialCategories: MenuCategory[];
  initialItems: MenuItem[];
  profile: UserProfile;
}) {
  const router = useRouter();
  const canCreateMenu =
    hasPermission(profile, "menu_create") ||
    hasPermission(profile, "manage_menu");
  const canEditMenu =
    hasPermission(profile, "menu_edit") ||
    hasPermission(profile, "manage_menu");
  const canToggleAvailability =
    hasPermission(profile, "menu_availability") || canEditMenu;
  const canDeleteMenu =
    hasPermission(profile, "menu_delete") ||
    hasPermission(profile, "manage_menu");
  const [categoryName, setCategoryName] = useState("");
  const [creatingCategory, setCreatingCategory] = useState(false);

  const [itemName, setItemName] = useState("");
  const [itemCategoryId, setItemCategoryId] = useState(
    initialCategories[0]?.id ?? "",
  );
  const [itemPrice, setItemPrice] = useState("");
  const [itemDescription, setItemDescription] = useState("");
  const [itemImageFile, setItemImageFile] = useState<File | null>(null);
  const [itemImagePreview, setItemImagePreview] = useState<string | null>(null);
  const [creatingItem, setCreatingItem] = useState(false);
  const newFileRef = useRef<HTMLInputElement>(null);

  const [filterCategoryId, setFilterCategoryId] = useState("all");
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editCategoryId, setEditCategoryId] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editFile, setEditFile] = useState<File | null>(null);
  const [editPreview, setEditPreview] = useState<string | null>(null);
  const [removeEditImage, setRemoveEditImage] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const editFileRef = useRef<HTMLInputElement>(null);

  const visibleItems =
    filterCategoryId === "all"
      ? initialItems
      : initialItems.filter((item) => item.category_id === filterCategoryId);

  function validateImageFile(file: File): string | null {
    const ext = ALLOWED_MIME_TYPES.get(file.type);
    if (!ext) {
      void Swal.fire({
        icon: "error",
        title: "Unsupported image format",
        text: "Please upload a JPG, PNG, or WebP image.",
      });
      return null;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      void Swal.fire({
        icon: "error",
        title: "Image too large",
        text: "Menu images must be 5 MB or smaller.",
      });
      return null;
    }
    return ext;
  }

  async function createCategory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = categoryName.trim();
    if (!trimmed) {
      return;
    }

    setCreatingCategory(true);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("categories")
      .insert({
        name: trimmed,
        slug: toSlug(trimmed),
        sort_order: initialCategories.length,
        is_active: true,
      })
      .select("id")
      .single();
    setCreatingCategory(false);

    if (error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to create category",
        text: error.message || "Check your permissions and try again.",
      });
      return;
    }

    setCategoryName("");
    if (!itemCategoryId && data?.id) {
      setItemCategoryId(data.id);
    }
    router.refresh();
  }

  async function toggleCategoryActive(category: MenuCategory) {
    const supabase = createClient();
    const { error } = await supabase
      .from("categories")
      .update({ is_active: !category.is_active })
      .eq("id", category.id);

    if (error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to update category",
        text: error.message,
      });
      return;
    }
    router.refresh();
  }

  async function deleteCategory(category: MenuCategory) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: `Delete "${category.name}"?`,
      text: "Categories with existing dishes cannot be deleted.",
      showCancelButton: true,
      confirmButtonText: "Delete category",
      confirmButtonColor: "#b91c1c",
    });
    if (!confirmation.isConfirmed) {
      return;
    }

    const supabase = createClient();
    const { error } = await supabase
      .from("categories")
      .delete()
      .eq("id", category.id);

    if (error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to delete category",
        text:
          error.code === "23503"
            ? "Remove or reassign all dishes in this category before deleting it."
            : error.message,
      });
      return;
    }

    router.refresh();
  }

  async function deleteMenuItem(item: MenuItem) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: `Delete "${item.name}"?`,
      text: "This permanently removes the dish from the menu.",
      showCancelButton: true,
      confirmButtonText: "Delete dish",
      confirmButtonColor: "#b91c1c",
    });
    if (!confirmation.isConfirmed) {
      return;
    }

    const supabase = createClient();
    const { error } = await supabase
      .from("menu_items")
      .delete()
      .eq("id", item.id);

    if (error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to delete dish",
        text:
          error.code === "23503"
            ? "This dish has past order history and cannot be deleted. Hide it instead."
            : error.message,
      });
      return;
    }

    if (item.image_path) {
      void supabase.storage.from("menu-images").remove([item.image_path]);
    }

    router.refresh();
  }

  async function createMenuItem(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = itemName.trim();
    const numericPrice = Number(itemPrice);

    if (!trimmedName || !itemCategoryId || !(numericPrice > 0)) {
      await Swal.fire({
        icon: "error",
        title: "Invalid dish details",
        text: "Enter a dish name, category, and positive price.",
      });
      return;
    }

    setCreatingItem(true);
    const supabase = createClient();
    let uploadedPath: string | null = null;

    if (itemImageFile) {
      const ext = validateImageFile(itemImageFile);
      if (!ext) {
        setCreatingItem(false);
        return;
      }
      uploadedPath = `items/${crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("menu-images")
        .upload(uploadedPath, itemImageFile, {
          contentType: itemImageFile.type,
          upsert: false,
        });

      if (uploadError) {
        setCreatingItem(false);
        await Swal.fire({
          icon: "error",
          title: "Unable to upload dish image",
          text: uploadError.message,
        });
        return;
      }
    }

    const { error } = await supabase.from("menu_items").insert({
      category_id: itemCategoryId,
      name: trimmedName,
      description: itemDescription.trim() || null,
      price: numericPrice,
      image_path: uploadedPath,
      is_available: true,
      is_active: true,
      sort_order: initialItems.length,
    });

    if (error) {
      if (uploadedPath) {
        await supabase.storage.from("menu-images").remove([uploadedPath]);
      }
      setCreatingItem(false);
      await Swal.fire({
        icon: "error",
        title: "Unable to add dish",
        text: error.message,
      });
      return;
    }

    setItemName("");
    setItemPrice("");
    setItemDescription("");
    setItemImageFile(null);
    setItemImagePreview(null);
    setCreatingItem(false);
    await Swal.fire({
      icon: "success",
      title: "Dish added to menu",
      timer: 1200,
      showConfirmButton: false,
    });
    router.refresh();
  }

  async function toggleItemAvailability(item: MenuItem) {
    const supabase = createClient();
    const { error } = await supabase
      .from("menu_items")
      .update({ is_available: !item.is_available })
      .eq("id", item.id);

    if (error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to update availability",
        text: error.message,
      });
      return;
    }
    router.refresh();
  }

  async function toggleItemActive(item: MenuItem) {
    const supabase = createClient();
    const { error } = await supabase
      .from("menu_items")
      .update({ is_active: !item.is_active })
      .eq("id", item.id);

    if (error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to update dish status",
        text: error.message,
      });
      return;
    }
    router.refresh();
  }

  function openEditModal(item: MenuItem) {
    setEditingItem(item);
    setEditName(item.name);
    setEditCategoryId(item.category_id);
    setEditPrice(String(item.price));
    setEditDescription(item.description ?? "");
    setEditFile(null);
    setEditPreview(item.image_url);
    setRemoveEditImage(false);
  }

  async function saveEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingItem) {
      return;
    }

    const numericPrice = Number(editPrice);
    if (!editName.trim() || !editCategoryId || !(numericPrice > 0)) {
      await Swal.fire({
        icon: "error",
        title: "Invalid dish details",
        text: "Enter a dish name, category, and positive price.",
      });
      return;
    }

    setSavingEdit(true);
    const supabase = createClient();
    let nextPath = removeEditImage ? null : editingItem.image_path;
    const oldPath = editingItem.image_path;

    if (editFile) {
      const ext = validateImageFile(editFile);
      if (!ext) {
        setSavingEdit(false);
        return;
      }
      const candidatePath = `items/${crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("menu-images")
        .upload(candidatePath, editFile, {
          contentType: editFile.type,
          upsert: false,
        });
      if (uploadError) {
        setSavingEdit(false);
        await Swal.fire({
          icon: "error",
          title: "Unable to upload new image",
          text: uploadError.message,
        });
        return;
      }
      nextPath = candidatePath;
    }

    const { error } = await supabase
      .from("menu_items")
      .update({
        name: editName.trim(),
        category_id: editCategoryId,
        price: numericPrice,
        description: editDescription.trim() || null,
        image_path: nextPath,
      })
      .eq("id", editingItem.id);

    if (error) {
      if (editFile && nextPath && nextPath !== oldPath) {
        await supabase.storage.from("menu-images").remove([nextPath]);
      }
      setSavingEdit(false);
      await Swal.fire({
        icon: "error",
        title: "Unable to save changes",
        text: error.message,
      });
      return;
    }

    if (oldPath && oldPath !== nextPath) {
      await supabase.storage.from("menu-images").remove([oldPath]);
    }

    setSavingEdit(false);
    setEditingItem(null);
    await Swal.fire({
      icon: "success",
      title: "Dish updated",
      timer: 1200,
      showConfirmButton: false,
    });
    router.refresh();
  }

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-border bg-white p-5">
        <h2 className="text-base font-semibold">Categories</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Organize your menu into sections such as Mains, Sides, Drinks, or Desserts.
        </p>

        {canCreateMenu ? (
          <form
            onSubmit={createCategory}
            className="mt-4 flex flex-wrap items-center gap-3"
          >
            <input
              type="text"
              value={categoryName}
              onChange={(event) => setCategoryName(event.target.value)}
              placeholder="New category name (e.g. Mains)"
              maxLength={80}
              required
              className="h-10 min-w-[220px] flex-1 rounded-lg border border-input px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <button
              type="submit"
              disabled={creatingCategory}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
            >
              <Plus aria-hidden="true" size={16} />
              {creatingCategory ? "Adding..." : "Add category"}
            </button>
          </form>
        ) : null}

        <div className="mt-4 flex flex-wrap gap-2">
          {initialCategories.map((category) => (
            <div
              key={category.id}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                category.is_active
                  ? "border-primary/20 bg-primary/10 text-primary"
                  : "border-border bg-secondary text-muted-foreground line-through"
              }`}
            >
              <button
                type="button"
                disabled={!canEditMenu}
                onClick={() => toggleCategoryActive(category)}
                className="inline-flex items-center gap-2 disabled:cursor-default"
                title={canEditMenu ? "Click to toggle active/hidden" : undefined}
              >
                <span>{category.name}</span>
                <span className="text-[10px] opacity-70">
                  {category.is_active ? "Active" : "Hidden"}
                </span>
              </button>
              {canDeleteMenu ? (
                <button
                  type="button"
                  onClick={() => deleteCategory(category)}
                  aria-label={`Delete category ${category.name}`}
                  className="ml-0.5 rounded-full p-0.5 text-destructive/80 hover:bg-destructive/10 hover:text-destructive"
                  title="Delete category"
                >
                  <Trash2 aria-hidden="true" size={12} />
                </button>
              ) : null}
            </div>
          ))}
          {initialCategories.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No categories yet. Add your first category above before adding dishes.
            </p>
          ) : null}
        </div>
      </section>

      {canCreateMenu ? (
      <section className="rounded-2xl border border-border bg-white p-5">
        <h2 className="text-base font-semibold">Add a menu item</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Upload a real photo (JPG, PNG, or WebP up to 5 MB) so customers see your actual dish.
        </p>

        <form
          onSubmit={createMenuItem}
          className="mt-5 grid gap-4 md:grid-cols-[180px_1fr]"
        >
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => newFileRef.current?.click()}
              className="group relative grid aspect-square w-full place-items-center overflow-hidden rounded-2xl border border-dashed border-border bg-secondary/60 text-center transition hover:border-primary"
            >
              {itemImagePreview ? (
                <img
                  src={itemImagePreview}
                  alt="New dish preview"
                  className="size-full object-cover"
                />
              ) : (
                <span className="flex flex-col items-center gap-1.5 px-3 text-xs text-muted-foreground">
                  <Camera aria-hidden="true" size={22} />
                  <span>Upload dish photo</span>
                </span>
              )}
            </button>
            <input
              ref={newFileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) {
                  return;
                }
                if (!validateImageFile(file)) {
                  return;
                }
                setItemImageFile(file);
                setItemImagePreview(URL.createObjectURL(file));
              }}
              className="hidden"
            />
            {itemImagePreview ? (
              <button
                type="button"
                onClick={() => {
                  setItemImageFile(null);
                  setItemImagePreview(null);
                }}
                className="w-full text-center text-xs font-medium text-destructive hover:underline"
              >
                Remove selected photo
              </button>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm font-medium">
              <span>Dish name</span>
              <input
                type="text"
                required
                maxLength={120}
                value={itemName}
                onChange={(event) => setItemName(event.target.value)}
                placeholder="e.g. Chicken Inasal"
                className="h-10 w-full rounded-lg border border-input px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>

            <label className="space-y-1 text-sm font-medium">
              <span>Category</span>
              <select
                required
                value={itemCategoryId}
                onChange={(event) => setItemCategoryId(event.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-white px-3"
              >
                <option value="" disabled>
                  Select category
                </option>
                {initialCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-sm font-medium">
              <span>Price (PHP)</span>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={itemPrice}
                onChange={(event) => setItemPrice(event.target.value)}
                placeholder="250.00"
                className="h-10 w-full rounded-lg border border-input px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>

            <label className="space-y-1 text-sm font-medium sm:col-span-2">
              <span>Description (optional)</span>
              <textarea
                rows={2}
                value={itemDescription}
                onChange={(event) => setItemDescription(event.target.value)}
                placeholder="Short description of ingredients or serving size..."
                className="w-full rounded-lg border border-input p-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>

            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={creatingItem || initialCategories.length === 0}
                className="h-10 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground disabled:opacity-60"
              >
                {creatingItem ? "Saving dish..." : "Add dish"}
              </button>
            </div>
          </div>
        </form>
      </section>
      ) : null}

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">
            Menu items ({visibleItems.length})
          </h2>
          <select
            aria-label="Filter menu items by category"
            value={filterCategoryId}
            onChange={(event) => setFilterCategoryId(event.target.value)}
            className="h-9 rounded-lg border border-input bg-white px-3 text-sm"
          >
            <option value="all">All categories</option>
            {initialCategories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>

        {visibleItems.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleItems.map((item) => (
              <article
                key={item.id}
                className={`overflow-hidden rounded-2xl border border-border bg-white p-3 ${
                  !item.is_active ? "opacity-60" : ""
                }`}
              >
                <div className="relative grid h-44 place-items-center overflow-hidden rounded-xl bg-secondary">
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={item.name}
                      className="size-full object-cover"
                    />
                  ) : (
                    <UtensilsCrossed
                      aria-hidden="true"
                      size={32}
                      className="text-muted-foreground"
                    />
                  )}
                  <span className="absolute top-2.5 left-2.5 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-medium text-primary">
                    {item.category_name}
                  </span>
                  <span
                    className={`absolute top-2.5 right-2.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      item.is_available
                        ? "bg-emerald-600 text-white"
                        : "bg-amber-600 text-white"
                    }`}
                  >
                    {item.is_available ? "Available" : "Sold out"}
                  </span>
                </div>

                <div className="px-1 pt-3 pb-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold">{item.name}</h3>
                    <p className="shrink-0 text-sm font-semibold text-primary">
                      {pesoFormatter.format(item.price)}
                    </p>
                  </div>
                  {item.description ? (
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                      {item.description}
                    </p>
                  ) : null}

                  <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
                    {canEditMenu ? (
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-secondary"
                      >
                        <Pencil aria-hidden="true" size={12} />
                        Edit
                      </button>
                    ) : null}
                    {canToggleAvailability ? (
                      <>
                        <button
                          type="button"
                          onClick={() => toggleItemAvailability(item)}
                          className="rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-secondary"
                        >
                          {item.is_available ? "Mark sold out" : "Mark available"}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleItemActive(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-secondary"
                        >
                          {item.is_active ? (
                            <>
                              <EyeOff aria-hidden="true" size={12} />
                              Hide
                            </>
                          ) : (
                            <>
                              <Eye aria-hidden="true" size={12} />
                              Show
                            </>
                          )}
                        </button>
                      </>
                    ) : null}
                    {canDeleteMenu ? (
                      <button
                        type="button"
                        onClick={() => deleteMenuItem(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-destructive/30 px-2.5 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/5"
                      >
                        <Trash2 aria-hidden="true" size={12} />
                        Delete
                      </button>
                    ) : null}
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-border bg-white p-10 text-center text-sm text-muted-foreground">
            No menu items in this view yet.
          </div>
        )}
      </section>

      {editingItem ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Edit ${editingItem.name}`}
        >
          <form
            onSubmit={saveEdit}
            className="w-full max-w-lg rounded-2xl border border-border bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4">
              <h2 className="text-lg font-semibold">Edit dish</h2>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                aria-label="Close edit dish dialog"
                className="grid size-8 place-items-center rounded-full hover:bg-secondary"
              >
                <X aria-hidden="true" size={18} />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="flex items-center gap-4">
                <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl border border-border bg-secondary">
                  {editPreview ? (
                    <img
                      src={editPreview}
                      alt={editName}
                      className="size-full object-cover"
                    />
                  ) : (
                    <UtensilsCrossed
                      aria-hidden="true"
                      size={24}
                      className="text-muted-foreground"
                    />
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => editFileRef.current?.click()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium hover:bg-secondary"
                  >
                    <Camera aria-hidden="true" size={14} />
                    {editPreview ? "Replace photo" : "Upload photo"}
                  </button>
                  {editPreview ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditFile(null);
                        setEditPreview(null);
                        setRemoveEditImage(true);
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium text-destructive hover:bg-secondary"
                    >
                      <Trash2 aria-hidden="true" size={14} />
                      Remove
                    </button>
                  ) : null}
                </div>
                <input
                  ref={editFileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file || !validateImageFile(file)) {
                      return;
                    }
                    setEditFile(file);
                    setEditPreview(URL.createObjectURL(file));
                    setRemoveEditImage(false);
                  }}
                  className="hidden"
                />
              </div>

              <label className="block space-y-1 text-sm font-medium">
                <span>Dish name</span>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={editName}
                  onChange={(event) => setEditName(event.target.value)}
                  className="h-10 w-full rounded-lg border border-input px-3"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1 text-sm font-medium">
                  <span>Category</span>
                  <select
                    required
                    value={editCategoryId}
                    onChange={(event) => setEditCategoryId(event.target.value)}
                    className="h-10 w-full rounded-lg border border-input bg-white px-3"
                  >
                    {initialCategories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1 text-sm font-medium">
                  <span>Price (PHP)</span>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.01"
                    value={editPrice}
                    onChange={(event) => setEditPrice(event.target.value)}
                    className="h-10 w-full rounded-lg border border-input px-3"
                  />
                </label>
              </div>

              <label className="block space-y-1 text-sm font-medium">
                <span>Description</span>
                <textarea
                  rows={3}
                  value={editDescription}
                  onChange={(event) => setEditDescription(event.target.value)}
                  className="w-full rounded-lg border border-input p-2.5 text-sm"
                />
              </label>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="h-10 rounded-lg border border-border px-4 text-sm font-medium hover:bg-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="h-10 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
              >
                {savingEdit ? "Saving..." : "Save changes"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
