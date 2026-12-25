"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { cookies } from "next/headers";

const apiOrigin = (
  process.env.API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:8080"
).replace(/\/$/, "");

async function requireAdminSession() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("admin_session")?.value;

  if (!sessionCookie) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Unauthorized");
    }
    return;
  }

  const res = await fetch(`${apiOrigin}/api/admin/me`, {
    method: "GET",
    headers: {
      cookie: `admin_session=${sessionCookie}`,
    },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error("Unauthorized");
  }
}

export async function revalidateCatalog(slug?: string) {
  await requireAdminSession();
  revalidateTag("products", "max");
  revalidateTag("settings", "max");
  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/collection");
  revalidatePath("/lenses");
  revalidatePath("/gallery");
  revalidatePath("/medicines");
  revalidatePath("/about");
  revalidatePath("/account");
  revalidatePath("/account/checkout");
  if (slug) {
    revalidatePath(`/collection/${slug}`);
  }
}

export async function revalidateSettings() {
  await revalidateCatalog();
}
