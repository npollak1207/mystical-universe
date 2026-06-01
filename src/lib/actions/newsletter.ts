"use server";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type NewsletterState = { ok?: boolean; error?: string } | undefined;

const Schema = z.object({ email: z.email("Enter a valid email.") });

export async function subscribe(
  _prev: NewsletterState,
  formData: FormData,
): Promise<NewsletterState> {
  const parsed = Schema.safeParse({ email: formData.get("email") });
  if (!parsed.success) {
    return { error: "Enter a valid email." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("newsletter_subscribers")
    .insert({ email: parsed.data.email.toLowerCase() });

  // Unique-violation = already subscribed; treat as success (idempotent).
  if (error && error.code !== "23505") {
    return { error: "Something went wrong. Please try again." };
  }

  return { ok: true };
}
