import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  DeleteIcon,
  EditIcon,
  MoreIcon,
  RunIcon,
  UndoIcon,
  ViewIcon,
} from "@/components/ui/icons";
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
          <RunIcon />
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
              <ViewIcon />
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
            <ViewIcon />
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
              <EditIcon />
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
            <EditIcon />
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
          {remove.isInactive ? <UndoIcon /> : <DeleteIcon />}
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
              <MoreIcon />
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
