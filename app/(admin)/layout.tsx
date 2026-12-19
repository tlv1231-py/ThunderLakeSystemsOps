import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AdminNav } from "@/components/admin/admin-nav";
import { ADMIN_EMAIL, ADMIN_USER_ID } from "@/lib/constants";
import { headers } from "next/headers";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Local dev bypass — never bounce to login when running on localhost
  const headersList = await headers();
  const host = headersList.get("host") ?? "";
  const isLocalDev = process.env.NODE_ENV === "development" &&
    (host.startsWith("localhost") || host.startsWith("127.0.0.1"));

  if (!user && !isLocalDev) {
    redirect("/auth/login");
  }

  const effectiveUser = user ?? { email: ADMIN_EMAIL, id: ADMIN_USER_ID };
  const isAdmin = effectiveUser.email === ADMIN_EMAIL;

  return (
    <div className="flex h-screen bg-zinc-950">
      <AdminNav isAdmin={isAdmin} userEmail={effectiveUser.email ?? ""} />
      <main className="flex-1 overflow-y-auto" style={{ overflowX: "clip" }}>
        <div className="px-4 py-6">{children}</div>
      </main>
    </div>
  );
}
