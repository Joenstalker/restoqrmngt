"use server";

import { z } from "zod";
import { requireStaffRole } from "@/lib/auth/server";
import { createClient } from "@/lib/supabase/server";

const tableNumberSchema = z.string().trim().min(1).max(20);

export async function createRestaurantTableAction(tableNumber: string) {
  await requireStaffRole(["admin", "staff"]);
  const parsed = tableNumberSchema.safeParse(tableNumber);

  if (!parsed.success) {
    return { error: "Enter a table number between 1 and 20 characters." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_restaurant_table", {
    p_table_number: parsed.data,
  });

  if (error) {
    return { error: "That table number already exists or could not be created." };
  }

  return { error: null };
}

export async function assignTableAction(tableId: string) {
  await requireStaffRole(["admin", "staff"]);
  const parsedId = z.string().uuid().safeParse(tableId);

  if (!parsedId.success) {
    return { error: "Select a valid table." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("assign_table", {
    p_table_id: parsedId.data,
  });

  if (error || !data?.[0]) {
    return { error: "The table is no longer available. Refresh and try again." };
  }

  return {
    error: null,
    joinToken: data[0].join_token,
    tableNumber: data[0].table_number,
  };
}
