import { Button } from "@/components/ui/button";
import { SheetTrigger } from "@/components/ui/sheet";
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

import {
  ChevronRight,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { Link } from "react-router-dom";
import { AdminAccountMenu } from "./AdminAccountMenu";
import type { AdminUser } from "../session";

export function Breadcrumbs({
  title,
  group,
}: {
  title: string;
  group?: string;
}) {
  return (
    <Breadcrumb className="adm-breadcrumbs">
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink asChild>
            <Link to="/admin/dashboard">Admin</Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        {group && (
          <>
            <BreadcrumbSeparator className="adm-breadcrumb-group">
              <ChevronRight size={13} />
            </BreadcrumbSeparator>
            <BreadcrumbItem className="adm-breadcrumb-group">
              <span>{group}</span>
            </BreadcrumbItem>
          </>
        )}
        <BreadcrumbSeparator>
          <ChevronRight size={13} />
        </BreadcrumbSeparator>
        <BreadcrumbItem>
          <BreadcrumbPage>{title}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}

export function AdminHeader({
  user,
  collapsed,
  onToggle,
  title,
  group,
  onSignOut,
  busy,
}: {
  user: AdminUser;
  collapsed: boolean;
  onToggle: () => void;
  title: string;
  group?: string;
  onSignOut: () => void;
  busy: boolean;
}) {
  const SidebarIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <header className="adm-header">
      <div className="adm-header-context">
        <Button
          variant="ghost"
          type="button"
          className="adm-icon-button adm-desktop-toggle"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          aria-controls="admin-sidebar"
          onClick={onToggle}
        >
          <SidebarIcon size={20} aria-hidden="true" />
        </Button>
        <SheetTrigger asChild>
          <Button
            variant="ghost"
            type="button"
            className="adm-icon-button adm-mobile-toggle"
            aria-label="Open navigation"
          >
            <Menu size={21} aria-hidden="true" />
          </Button>
        </SheetTrigger>
        <span className="adm-header-divider" />
        <Breadcrumbs title={title} group={group} />
      </div>
      <div className="adm-header-tools">
        <AdminAccountMenu user={user} onSignOut={onSignOut} busy={busy} />
      </div>
    </header>
  );
}
