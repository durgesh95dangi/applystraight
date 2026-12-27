import { BrandMark } from "@/components/ui/brand-mark";
import {
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Sidebar,
  SidebarHeader,
  SidebarContent,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";

import { Link } from "react-router-dom";
import { CloseIcon } from "@/components/ui/icons";
import { AdminNavigation } from "./AdminNavigation";

function Brand() {
  return (
    <Link
      className="adm-brand"
      to="/admin/dashboard"
      aria-label="ApplyStraight admin home"
    >
      <span className="adm-brand-icon">
        <BrandMark className="size-5" />
      </span>
      <span className="adm-brand-copy">
        Apply<span>Straight</span>
        <small>ADMIN WORKSPACE</small>
      </span>
    </Link>
  );
}

export function AdminSidebar({ collapsed }: { collapsed: boolean }) {
  return (
    <Sidebar
      collapsible="none"
      role="complementary"
      id="admin-sidebar"
      className="adm-sidebar"
      aria-label="Administration sidebar"
    >
      <SidebarHeader className="adm-sidebar-brand flex-row gap-0">
        <Brand />
      </SidebarHeader>
      <SidebarContent className="gap-0 overflow-hidden">
        <AdminNavigation collapsed={collapsed} />
      </SidebarContent>
    </Sidebar>
  );
}

export function AdminMobileDrawer({ onNavigate }: { onNavigate: () => void }) {
  return (
    <SheetContent
      side="left"
      showCloseButton={false}
      overlayClassName="adm-theme adm-drawer-overlay"
      className="adm-theme adm-mobile-drawer"
    >
      <SheetTitle className="adm-sr-only">Administration navigation</SheetTitle>
      <SheetDescription className="adm-sr-only">
        Navigate between the administrative workspaces.
      </SheetDescription>
      <div className="adm-drawer-brand">
        <Brand />
        <SheetClose asChild>
          <Button
            variant="ghost"
            type="button"
            className="adm-icon-button"
            aria-label="Close navigation"
          >
            <CloseIcon />
          </Button>
        </SheetClose>
      </div>
      <AdminNavigation mobile onNavigate={onNavigate} />
    </SheetContent>
  );
}
