import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

export function RecordDetails({
  title,
  data,
}: {
  title: string;
  data: Record<string, unknown>;
}) {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm">
          Details<span className="adm-sr-only">: {title}</span>
        </Button>
      </SheetTrigger>
      <SheetContent
        className="adm-theme adm-record-details"
        overlayClassName="adm-theme adm-panel-overlay"
      >
        <SheetTitle>{title}</SheetTitle>
        <SheetDescription>Complete record information.</SheetDescription>
        <dl className="adm-record-facts">
          {Object.entries(data).map(([key, value]) => (
            <div key={key}>
              <dt>{key.replaceAll("_", " ")}</dt>
              <dd>
                {value == null ? (
                  "Unavailable"
                ) : typeof value === "object" ? (
                  <pre>{JSON.stringify(value, null, 2)}</pre>
                ) : (
                  String(value)
                )}
              </dd>
            </div>
          ))}
        </dl>
      </SheetContent>
    </Sheet>
  );
}
