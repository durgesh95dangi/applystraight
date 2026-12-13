import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

import { ChevronDown, LogOut, Settings2, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import type { AdminUser } from "../session";

export function initials(user: AdminUser) {
  return (
    user.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => Array.from(part)[0])
      .join("")
      .toUpperCase() || user.email.slice(0, 1).toUpperCase()
  );
}

export function AdminAccountMenu({
  user,
  onSignOut,
  busy,
}: {
  user: AdminUser;
  onSignOut: () => void;
  busy: boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          type="button"
          className="adm-account-trigger"
          aria-label="Open account menu"
        >
          <Avatar className="adm-avatar" aria-hidden="true">
            <AvatarFallback className="bg-transparent text-xs text-inherit">
              {initials(user)}
            </AvatarFallback>
          </Avatar>
          <span className="adm-account-summary">
            <strong>{user.name}</strong>
            <span>Administrator</span>
          </span>
          <ChevronDown size={16} aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        className="adm-theme adm-dropdown"
        side="bottom"
        align="end"
        sideOffset={8}
        collisionPadding={12}
      >
        <DropdownMenuLabel className="adm-dropdown-identity">
          <strong>{user.name}</strong>
          <span>{user.email}</span>
          <span className="adm-account-role">
            <ShieldCheck size={14} aria-hidden="true" />
            Current role: <b>{user.role}</b>
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="adm-menu-separator" />
        <DropdownMenuItem asChild>
          <Link to="/admin/settings#account" className="adm-menu-item">
            <Settings2 size={17} aria-hidden="true" />
            Account settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator className="adm-menu-separator" />
        <DropdownMenuItem
          className="adm-menu-item adm-menu-signout"
          disabled={busy}
          onSelect={onSignOut}
        >
          <LogOut size={17} aria-hidden="true" />
          {busy ? "Signing out…" : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
