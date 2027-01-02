import type { ComponentProps } from "react";
import * as paths from "@/shared/icon-paths";

/**
 * Every icon in the app: Phosphor, outline, one line weight. Named by what it
 * means, not by how it looks, so the same thing always has the same icon.
 * The list of meanings is in scripts/make-icons.mjs.
 *
 * Size: leave `size` out. The control around the icon sets it (theme.css):
 * 16px in chips, badges, small buttons and text, 20px in buttons, fields and
 * menus, 24px in empty states. Color is the text color.
 */
export type IconProps = Omit<ComponentProps<"svg">, "children" | "size"> & {
  size?: "sm" | "md" | "lg";
};
export type Icon = (props: IconProps) => React.JSX.Element;

function icon(d: string): Icon {
  return function Icon({ size, ...props }) {
    return (
      <svg
        viewBox="0 0 256 256"
        fill="currentColor"
        aria-hidden="true"
        data-icon={size ?? ""}
        {...props}
      >
        <path d={d} />
      </svg>
    );
  };
}

export const BackIcon = icon(paths.back);
export const PreviousIcon = icon(paths.previous);
export const NextIcon = icon(paths.next);
export const ExpandIcon = icon(paths.expand);
export const CollapseIcon = icon(paths.collapse);
/** Opens another website. */
export const ExternalIcon = icon(paths.external);
export const FullPageIcon = icon(paths.fullPage);
export const MenuIcon = icon(paths.menu);
export const SidebarIcon = icon(paths.sidebar);
export const CloseIcon = icon(paths.close);

export const AddIcon = icon(paths.add);
export const EditIcon = icon(paths.edit);
export const DeleteIcon = icon(paths.remove);
export const ViewIcon = icon(paths.view);
export const HideIcon = icon(paths.hide);
/** Keep a job for later. */
export const SaveIcon = icon(paths.save);
export const SearchIcon = icon(paths.search);
export const FilterIcon = icon(paths.filter);
export const MoreIcon = icon(paths.more);
export const DragIcon = icon(paths.drag);
export const RunIcon = icon(paths.run);
export const SyncIcon = icon(paths.sync);
export const UndoIcon = icon(paths.undo);
export const DownloadIcon = icon(paths.download);
export const UploadIcon = icon(paths.upload);
export const SheetIcon = icon(paths.sheet);
export const ShareIcon = icon(paths.share);
export const ReportIcon = icon(paths.report);
export const NotRelevantIcon = icon(paths.notRelevant);
export const SignOutIcon = icon(paths.signOut);
export const SortUpIcon = icon(paths.sortUp);
export const SortDownIcon = icon(paths.sortDown);

/** Chosen, or included. Not "it worked": that is SuccessIcon. */
export const CheckIcon = icon(paths.check);
export const SuccessIcon = icon(paths.success);
export const WarningIcon = icon(paths.warning);
export const ErrorIcon = icon(paths.error);
export const NeutralIcon = icon(paths.neutral);
export const InfoIcon = icon(paths.info);
export const LoadingIcon = icon(paths.loading);
export const TrendUpIcon = icon(paths.trendUp);
export const TrendDownIcon = icon(paths.trendDown);
export const TrendFlatIcon = icon(paths.trendFlat);

/** Jobs, and the job type (full time, contract). */
export const JobIcon = icon(paths.job);
export const CompanyIcon = icon(paths.company);
export const LocationIcon = icon(paths.location);
export const TimeIcon = icon(paths.time);
export const RemoteIcon = icon(paths.remote);
export const HybridIcon = icon(paths.hybrid);
export const OfficeIcon = icon(paths.office);

export const UserIcon = icon(paths.user);
export const MailIcon = icon(paths.mail);
export const PasswordIcon = icon(paths.password);
export const SettingsIcon = icon(paths.settings);
export const PremiumIcon = icon(paths.premium);
export const LockedIcon = icon(paths.locked);
export const SecureIcon = icon(paths.secure);
export const NoAccessIcon = icon(paths.noAccess);

export const DashboardIcon = icon(paths.dashboard);
export const InsightsIcon = icon(paths.insights);
export const FetchMethodsIcon = icon(paths.fetchMethods);
export const NormalizationIcon = icon(paths.normalization);
export const IntelligenceIcon = icon(paths.intelligence);
export const UsersIcon = icon(paths.users);
export const MonitoringIcon = icon(paths.monitoring);
export const AuditLogIcon = icon(paths.auditLog);
