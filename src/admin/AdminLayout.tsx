import { SidebarProvider } from "@/components/ui/sidebar";
import { Sheet } from "@/components/ui/sheet";
import { useEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";

import { authClient, friendlyError } from "../lib/auth-client";
import { useAdminAccess } from "./session";
import { adminNavigation, getAdminPage } from "./navigation";
import { AdminSidebar, AdminMobileDrawer } from "./components/AdminSidebar";
import { AdminHeader } from "./components/AdminHeader";
import {
  AccessDenied,
  ErrorState,
  LoadingSkeleton,
  PageLoading,
} from "./components/Page";

const preferenceKey = "directapply.admin.sidebarCollapsed";
function readPreference() {
  try {
    return localStorage.getItem(preferenceKey) === "true";
  } catch {
    return false;
  }
}

export default function AdminLayout() {
  const access = useAdminAccess();
  const { pathname, hash } = useLocation();
  const page = getAdminPage(pathname);
  const group = adminNavigation.find((section) =>
    section.items.some((item) => item.path === page?.path),
  )?.label;
  const [collapsed, setCollapsed] = useState(readPreference);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const focusedLocation = useRef("");
  useEffect(() => {
    try {
      localStorage.setItem(preferenceKey, String(collapsed));
    } catch {
      /* Optional preference storage may be unavailable. */
    }
  }, [collapsed]);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 768px)");
    const update = () => {
      if (query.matches) setDrawerOpen(false);
    };
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (access.pending || !access.user) return;
    const locationKey = pathname + hash;
    if (focusedLocation.current === locationKey) return;
    focusedLocation.current = locationKey;
    const target =
      hash === "#account"
        ? document.getElementById("account")
        : document.querySelector<HTMLElement>(".adm-main h1");
    target?.focus({ preventScroll: true });
    if (hash === "#account") target?.scrollIntoView({ block: "start" });
    else window.scrollTo(0, 0);
  }, [pathname, hash, access.pending, access.user]);

  async function signOut() {
    setSigningOut(true);
    setLogoutError("");
    try {
      const result = await authClient.signOut();
      if (result.error) throw result.error;
      window.location.replace("/admin/login");
    } catch (error) {
      setLogoutError(friendlyError(error));
      setSigningOut(false);
    }
  }

  if (access.error === "denied") return <AccessDenied />;
  if (access.error)
    return (
      <main className="admin-page adm-theme">
        <h1 className="adm-sr-only">Administrator session verification</h1>
        <div className="adm-access-error">
          <ErrorState
            title="We couldn’t verify administrator access"
            description="Your account information is unavailable. Check your connection and try again."
            onRetry={access.retry}
          />
        </div>
      </main>
    );
  if (!access.user)
    return (
      <div className="adm-theme adm-shell" data-collapsed={collapsed}>
        <aside className="adm-sidebar adm-sidebar-loading" aria-hidden="true">
          <LoadingSkeleton className="adm-skeleton-title" />
          {Array.from({ length: 9 }, (_, key) => (
            <LoadingSkeleton key={key} />
          ))}
        </aside>
        <div className="adm-workspace">
          <div className="adm-header">
            <LoadingSkeleton className="adm-skeleton-description" />
          </div>
          <main className="adm-main">
            <PageLoading />
          </main>
        </div>
      </div>
    );

  return (
    <SidebarProvider
      open={!collapsed}
      onOpenChange={(open) => setCollapsed(!open)}
      className="adm-theme adm-shell"
      data-collapsed={collapsed}
    >
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <a className="adm-skip-link" href="#admin-main">
          Skip to main content
        </a>
        <AdminSidebar collapsed={collapsed} />
        <div className="adm-workspace">
          <AdminHeader
            user={access.user}
            collapsed={collapsed}
            onToggle={() => setCollapsed((value) => !value)}
            title={page?.title ?? "Page not found"}
            group={group}
            onSignOut={signOut}
            busy={signingOut}
          />
          <main className="adm-main" id="admin-main" tabIndex={-1}>
            {logoutError && (
              <ErrorState
                title="We couldn’t sign you out"
                description={logoutError}
                onRetry={signOut}
              />
            )}
            {access.pending ? (
              <PageLoading />
            ) : (
              <Outlet context={access.user} />
            )}
          </main>
        </div>
        <AdminMobileDrawer onNavigate={() => setDrawerOpen(false)} />
      </Sheet>
    </SidebarProvider>
  );
}
