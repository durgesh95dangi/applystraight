import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { MoveUpRight } from "lucide-react";
import { Card, CardContent, CardFooter, CardHeader } from "../ui/card";
import { cn } from "@/lib/utils";
import "./auth-card.css";
import { InfoTip } from "@/admin/components/InfoTip";

export function AuthCard({
  title,
  subtitle,
  children,
  footer,
  icon,
  admin = false,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
  icon?: ReactNode;
  admin?: boolean;
}) {
  return (
    <main className={cn("auth-screen", admin && "adm-theme")}>
      <Card className="auth-card">
        <CardHeader className="auth-card-header">
          <Link
            className="auth-card-brand"
            to="/"
            aria-label="ApplyStraight home"
          >
            <span className="auth-card-brand-icon" aria-hidden="true">
              <MoveUpRight size={24} strokeWidth={2} />
            </span>
            <span>
              Apply<span className="auth-card-brand-light">Straight</span>
            </span>
          </Link>
          <div className="auth-card-heading">
            {icon && (
              <span className="auth-card-symbol" aria-hidden="true">
                {icon}
              </span>
            )}
            <div className="flex items-center justify-center gap-2">
              <h1>{title}</h1>
              <InfoTip title={title}>{subtitle}</InfoTip>
            </div>
          </div>
        </CardHeader>
        <CardContent className="auth-card-content">{children}</CardContent>
        {footer && (
          <CardFooter className="auth-card-footer">{footer}</CardFooter>
        )}
      </Card>
    </main>
  );
}
