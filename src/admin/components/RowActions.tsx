import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Eye,
  MoreHorizontal,
  Pencil,
  Play,
  RotateCcw,
  Trash2,
} from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

type RowLinkOrButton =
  | {
      to: string;
      onClick?: never;
      label: string;
      title?: string;
      disabled?: boolean;
    }
  | {
      onClick: () => void;
      to?: never;
      label: string;
      title?: string;
      disabled?: boolean;
    };

/**
 * Renders upfront View, Edit, and Delete/Deactivate icon actions alongside an
 * overflow "View more" menu for secondary row operations.
 */
export function RowActions({
  view,
  edit,
  remove,
  more,
  run,
}: {
  view?: RowLinkOrButton;
  edit?: RowLinkOrButton;
  remove?: {
    onClick: () => void;
    label: string;
    title?: string;
    isInactive?: boolean;
    disabled?: boolean;
  };
  more?: {
    label: string;
    id?: string;
    disabled?: boolean;
    children: ReactNode;
  };
  run?: {
    onClick: () => void;
    label: string;
    title?: string;
    disabled?: boolean;
    loading?: boolean;
  };
}) {
  return (
    <div className="adm-row-actions">
      {run && (
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="adm-row-action-btn"
          aria-label={run.label}
          title={run.title ?? run.label}
          disabled={run.disabled}
          loading={run.loading}
          onClick={run.onClick}
        >
          <Play size={15} fill="currentColor" aria-hidden="true" />
        </Button>
      )}
      {view &&
        (view.to ? (
          <Button
            asChild
            variant="outline"
            size="icon"
            className="adm-row-action-btn"
          >
            <Link
              to={view.to}
              aria-label={view.label}
              title={view.title ?? view.label}
            >
              <Eye size={15} aria-hidden="true" />
            </Link>
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="adm-row-action-btn"
            aria-label={view.label}
            title={view.title ?? view.label}
            disabled={view.disabled}
            onClick={view.onClick}
          >
            <Eye size={15} aria-hidden="true" />
          </Button>
        ))}

      {edit &&
        (edit.to ? (
          <Button
            asChild
            variant="outline"
            size="icon"
            className="adm-row-action-btn"
          >
            <Link
              to={edit.to}
              aria-label={edit.label}
              title={edit.title ?? edit.label}
            >
              <Pencil size={15} aria-hidden="true" />
            </Link>
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="adm-row-action-btn"
            aria-label={edit.label}
            title={edit.title ?? edit.label}
            disabled={edit.disabled}
            onClick={edit.onClick}
          >
            <Pencil size={15} aria-hidden="true" />
          </Button>
        ))}

      {remove && (
        <Button
          type="button"
          variant="outline"
          size="icon"
          className={
            remove.isInactive
              ? "adm-row-action-btn"
              : "adm-row-action-btn adm-row-action-danger"
          }
          aria-label={remove.label}
          title={remove.title ?? remove.label}
          disabled={remove.disabled}
          onClick={remove.onClick}
        >
          {remove.isInactive ? (
            <RotateCcw size={15} aria-hidden="true" />
          ) : (
            <Trash2 size={15} aria-hidden="true" />
          )}
        </Button>
      )}

      {more && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="adm-row-action-btn"
              id={more.id}
              aria-label={more.label}
              title="View more"
              disabled={more.disabled}
            >
              <MoreHorizontal size={15} aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="adm-theme adm-dropdown"
            align="end"
            collisionPadding={12}
          >
            {more.children}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
