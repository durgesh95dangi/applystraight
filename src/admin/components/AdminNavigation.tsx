import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { NavLink, useLocation } from "react-router-dom";

import { adminNavigation } from "../navigation";

export function AdminNavigation({
  collapsed = false,
  onNavigate,
  mobile = false,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
  mobile?: boolean;
}) {
  const { pathname } = useLocation();
  return (
    <nav
      className="adm-navigation"
      aria-label={mobile ? "Mobile admin navigation" : "Admin navigation"}
    >
      {adminNavigation.map((group) => (
        <SidebarGroup className="adm-nav-group p-0" key={group.label}>
          <SidebarGroupLabel asChild className="h-auto p-0">
            <h2 className="adm-nav-group-label">{group.label}</h2>
          </SidebarGroupLabel>
          <SidebarMenu>
            {group.items.map((item) => {
              const link = (
                <NavLink
                  to={item.path}
                  aria-label={item.title}
                  end={
                    item.path !== "/admin/companies" &&
                    item.path !== "/admin/intelligence"
                  }
                  onClick={onNavigate}
                  className="adm-nav-link"
                >
                  <item.icon size={19} strokeWidth={1.8} aria-hidden="true" />
                  <span className="adm-nav-label">{item.title}</span>
                </NavLink>
              );
              return (
                <SidebarMenuItem key={item.path}>
                  <SidebarMenuButton
                    asChild
                    isActive={
                      pathname === item.path ||
                      (item.path === "/admin/integrations" &&
                        pathname === "/admin/methods") ||
                      ((item.path === "/admin/companies" ||
                        item.path === "/admin/intelligence") &&
                        pathname.startsWith(item.path + "/"))
                    }
                    tooltip={
                      collapsed
                        ? {
                            children: item.title,
                            className: "adm-theme adm-tooltip",
                            sideOffset: 12,
                          }
                        : undefined
                    }
                  >
                    {link}
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>
      ))}
    </nav>
  );
}
