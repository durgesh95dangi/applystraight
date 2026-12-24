import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { BriefcaseBusiness } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SearchField } from "@/components/ui/search-field";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { ChoiceCard, ChoiceCardGroup } from "@/components/ui/choice-card";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  MultiSelectField,
  SelectField,
  SelectOption,
} from "@/components/ui/select-field";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogAction,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbSeparator,
  BreadcrumbPage,
} from "@/components/ui/breadcrumb";
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "@/components/ui/collapsible";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import {
  SidebarProvider,
  SidebarTrigger,
  SidebarGroup,
} from "@/components/ui/sidebar";
import {
  AdminPageHeader,
  SectionCard,
  EmptyState,
  ErrorState,
  StatusBadge,
} from "@/admin/components/Page";
import { InfoTip } from "@/admin/components/InfoTip";
import { RowActions } from "@/admin/components/RowActions";
import { RecordDetails } from "@/admin/components/RecordDetails";
import { FeedbackNotice } from "@/admin/components/FeedbackNotice";
import { StatCard } from "@/admin/Dashboard";
import { DesignStates } from "./DesignStates";
import "./admin/admin.css";
import "./admin/desktop.css";

const typeScale = [
  ["text-display", "Display · Familjen Grotesk"],
  ["text-h1", "Heading 1 · Find your next role"],
  ["text-h2", "Heading 2 · Product Designer"],
  ["text-h3", "Heading 3 · Recently published"],
  ["text-h4", "Heading 4 · Company overview"],
  ["text-h5", "Heading 5 · Section title"],
  [
    "text-body-lg",
    "Body large · Readable long-form content for job descriptions.",
  ],
  ["text-body", "Body · Default interface text for tables, forms and lists."],
  ["text-small", "Small · Secondary details and metadata."],
  ["text-caption", "Caption · Hints, timestamps and helper text."],
  ["text-overline", "OVERLINE · SECTION LABEL"],
] as const;

export const designColors = [
  "background",
  "foreground",
  "card",
  "card-foreground",
  "popover",
  "popover-foreground",
  "primary",
  "primary-foreground",
  "secondary",
  "secondary-foreground",
  "muted",
  "search-surface",
  "action",
  "action-hover",
  "action-press",
  "press",
  "line",
  "band",
  "muted-foreground",
  "accent",
  "accent-foreground",
  "destructive",
  "destructive-foreground",
  "success",
  "success-foreground",
  "warning",
  "warning-foreground",
  "info",
  "info-foreground",
  "border",
  "input",
  "ring",
  "overlay",
  "sidebar",
  "sidebar-foreground",
  "sidebar-primary",
  "sidebar-primary-foreground",
  "sidebar-accent",
  "sidebar-accent-foreground",
  "sidebar-border",
  "sidebar-ring",
  "provider-lever",
  "provider-ashby",
  "environment-bg",
  "environment-border",
  "environment-text",
];
export default function DesignSystem() {
  const original = useRef(document.documentElement.classList.contains("dark"));
  const [dark, setDark] = useState(original.current),
    [message, setMessage] = useState(""),
    [multiDemo, setMultiDemo] = useState<string[]>([]),
    [searchDemo, setSearchDemo] = useState(""),
    [choiceCheckDemo, setChoiceCheckDemo] = useState<string[]>(["remote"]),
    [choiceRadioDemo, setChoiceRadioDemo] = useState("mid");
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  useEffect(
    () => () => {
      document.documentElement.classList.toggle("dark", original.current);
    },
    [],
  );
  return (
    <main
      className="adm-theme mx-auto grid max-w-7xl gap-6 p-6"
      aria-label="ApplyStraight design system"
    >
      <AdminPageHeader
        title="Design system"
        description="Interactive source-of-truth tokens, accessible primitives and administrator compositions."
      >
        <Label>
          <Switch
            aria-label="Dark theme"
            checked={dark}
            onCheckedChange={setDark}
          />
          Dark theme
        </Label>
      </AdminPageHeader>
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link to="/">ApplyStraight</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>Design system</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <SectionCard
        title="Color tokens"
        description="Every swatch resolves from src/theme.css in both themes."
      >
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {designColors.map((token) => (
            <Card key={token}>
              <div data-token={token} className="h-16 rounded-t-lg border-b" />
              <CardContent className="pt-3 text-caption">{token}</CardContent>
            </Card>
          ))}
        </div>
      </SectionCard>
      <SectionCard title="Typography, radius and elevation">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="grid min-w-0 gap-3 md:col-span-2">
            {typeScale.map(([utility, sample]) => (
              <div
                key={utility}
                className="grid gap-1 border-b pb-3 md:grid-cols-4 md:items-baseline"
              >
                <code className="text-caption text-muted-foreground">
                  {utility}
                </code>
                <p className={`${utility} md:col-span-3`}>{sample}</p>
              </div>
            ))}
            <p className="text-body text-numeric">
              Tabular numerals · 1,204 jobs · 98.6% · 09:00 IST
            </p>
          </div>
          <div className="flex flex-wrap gap-4">
            {["sm", "md", "lg", "xl", "full"].map((radius) => (
              <div
                key={radius}
                data-radius={radius}
                className="border bg-muted p-4 text-caption"
              >
                {radius}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-4">
            <Card className="p-4 shadow-xs">XS</Card>
            <Card className="p-4 shadow-sm">SM</Card>
            <Card className="p-4 shadow-md">MD</Card>
            <Card className="p-4 shadow-lg">LG</Card>
          </div>
          <div className="flex flex-wrap gap-2 text-caption">
            <Badge>Dropdown 50</Badge>
            <Badge>Drawer 70</Badge>
            <Badge>Modal 80</Badge>
            <Badge>Popover 100</Badge>
            <Badge>Toast 110</Badge>
          </div>
        </div>
      </SectionCard>
      <SectionCard
        title="Workspace foundations"
        description="Spacing, typography and bounded record geometry share the central theme."
      >
        <div className="grid gap-6 md:grid-cols-3">
          <div className="grid gap-2">
            <h3 className="text-label">Spacing roles</h3>
            <p className="text-caption">
              --space-section · --space-field · --space-inline
            </p>
            <p className="text-body">
              Section, field and inline gaps use the shared spacing scale.
            </p>
          </div>
          <div className="grid gap-2">
            <h3 className="text-label">Metric typography</h3>
            <p className="text-metric">92%</p>
            <p className="text-caption">
              --type-metric · --tracking-metric · --line-height-tight
            </p>
          </div>
          <div className="grid gap-2">
            <h3 className="text-label">Record geometry</h3>
            <p className="text-caption">
              --picker-max-height · --description-max-height ·
              --table-cell-max-width
            </p>
            <RecordDetails
              title="Workspace geometry"
              data={{
                picker: "--picker-max-height",
                description: "--description-max-height",
                table_cell: "--table-cell-max-width",
              }}
            />
          </div>
        </div>
      </SectionCard>
      <SectionCard
        title="Every control in every state"
        description="Drawn with the app's own styles. On a phone each control becomes a small list."
      >
        <DesignStates />
      </SectionCard>
      <SectionCard
        title="Buttons and interactive states"
        description="Hover, keyboard focus, active, disabled and loading use semantic tokens."
      >
        <div className="flex flex-wrap gap-3">
          {(
            [
              "default",
              "secondary",
              "outline",
              "ghost",
              "destructive",
              "link",
            ] as const
          ).map((variant) => (
            <Button
              key={variant}
              variant={variant}
              onClick={() => setMessage(variant + " activated")}
            >
              {variant}
            </Button>
          ))}
          <Button disabled>Disabled</Button>
          <Button loading>Loading</Button>
          <Button aria-invalid="true" variant="outline">
            Invalid
          </Button>
        </div>
        {message && (
          <p role="status" className="mt-4">
            {message}
          </p>
        )}
      </SectionCard>
      <SectionCard title="Badges and alerts">
        <div className="mb-6 flex flex-wrap gap-3">
          {(
            [
              "default",
              "secondary",
              "outline",
              "destructive",
              "success",
              "warning",
              "info",
            ] as const
          ).map((variant) => (
            <Badge key={variant} variant={variant}>
              {variant}
            </Badge>
          ))}
          <StatusBadge tone="success">Connected</StatusBadge>
        </div>
        <div className="grid gap-4">
          {(
            ["default", "destructive", "success", "warning", "info"] as const
          ).map((variant) => (
            <Alert key={variant} variant={variant}>
              <AlertTitle>{variant} status</AlertTitle>
              <AlertDescription>
                Token-backed, accessible feedback.
              </AlertDescription>
            </Alert>
          ))}
        </div>
        <FeedbackNotice>Dismissible administrative feedback.</FeedbackNotice>
      </SectionCard>
      <SectionCard title="Form controls">
        <div className="grid gap-6 md:grid-cols-3">
          <Label>
            Default input
            <Input placeholder="Company name" />
          </Label>
          <Label>
            Compact input
            <Input size="sm" placeholder="Filter items" />
          </Label>
          <Label>
            Invalid input
            <Input aria-invalid="true" defaultValue="Invalid value" />
          </Label>
          <Label>
            Disabled input
            <Input disabled placeholder="Unavailable" />
          </Label>
          <Label>
            Search field
            <SearchField
              label="Search field"
              placeholder="Search roles, skills, or companies…"
              value={searchDemo}
              onValueChange={setSearchDemo}
            />
          </Label>
          <Label>
            Compact search field
            <SearchField
              size="sm"
              label="Compact search field"
              placeholder="Quick facet filter…"
              value={searchDemo}
              onValueChange={setSearchDemo}
            />
          </Label>
          <Label>
            Notes
            <Textarea placeholder="Administrator notes" />
          </Label>
          <Label>
            Choice
            <SelectField defaultValue="one">
              <SelectOption value="one">One</SelectOption>
              <SelectOption value="two">Two</SelectOption>
            </SelectField>
          </Label>
          <Label>
            Multi choice
            <MultiSelectField
              aria-label="Multi choice"
              allLabel="All choices"
              options={[
                { value: "remote", label: "Remote", count: 12 },
                { value: "hybrid", label: "Hybrid", count: 8 },
              ]}
              selected={multiDemo}
              onClear={() => setMultiDemo([])}
              onToggle={(val) =>
                setMultiDemo((curr) =>
                  curr.includes(val)
                    ? curr.filter((item) => item !== val)
                    : [...curr, val],
                )
              }
              className="w-full"
            />
          </Label>
          <div className="grid gap-4">
            <Label>
              <Checkbox defaultChecked />
              Selected checkbox
            </Label>
            <Label>
              <Checkbox disabled />
              Disabled checkbox
            </Label>
            <Label>
              <Switch defaultChecked />
              Enabled switch
            </Label>
            <RadioGroup defaultValue="first" aria-label="Example radio choice">
              <Label className="flex-row items-center">
                <RadioGroupItem value="first" />
                First
              </Label>
              <Label className="flex-row items-center">
                <RadioGroupItem value="second" />
                Second
              </Label>
            </RadioGroup>
          </div>
        </div>
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <div className="space-y-2">
            <p className="text-label">Choice cards (multi-select checkbox)</p>
            <ChoiceCardGroup legend="Example multi choice cards">
              <ChoiceCard
                type="checkbox"
                checked={choiceCheckDemo.includes("remote")}
                onCheckedChange={() =>
                  setChoiceCheckDemo((curr) =>
                    curr.includes("remote")
                      ? curr.filter((v) => v !== "remote")
                      : [...curr, "remote"],
                  )
                }
                title="Remote"
                description="Distributed roles across eligible regions."
              />
              <ChoiceCard
                type="checkbox"
                checked={choiceCheckDemo.includes("hybrid")}
                onCheckedChange={() =>
                  setChoiceCheckDemo((curr) =>
                    curr.includes("hybrid")
                      ? curr.filter((v) => v !== "hybrid")
                      : [...curr, "hybrid"],
                  )
                }
                title="Hybrid"
                description="Mix of office and remote days."
              />
            </ChoiceCardGroup>
          </div>
          <div className="space-y-2">
            <p className="text-label">Choice cards (single-select radio)</p>
            <ChoiceCardGroup legend="Example single choice cards">
              <ChoiceCard
                type="radio"
                checked={choiceRadioDemo === "mid"}
                onCheckedChange={() => setChoiceRadioDemo("mid")}
                title="Mid-level"
                description="Independent execution on product scope."
              />
              <ChoiceCard
                type="radio"
                checked={choiceRadioDemo === "senior"}
                onCheckedChange={() => setChoiceRadioDemo("senior")}
                title="Senior"
                description="Technical ownership and mentoring."
              />
            </ChoiceCardGroup>
          </div>
        </div>
      </SectionCard>
      <SectionCard title="Tabs and disclosure">
        <Tabs defaultValue="first">
          <TabsList variant="line">
            <TabsTrigger value="first">First</TabsTrigger>
            <TabsTrigger value="second">Second</TabsTrigger>
            <TabsTrigger value="disabled" disabled>
              Disabled
            </TabsTrigger>
          </TabsList>
          <TabsContent value="first">First panel</TabsContent>
          <TabsContent value="second">Second panel</TabsContent>
        </Tabs>
        <Separator className="my-6" />
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button variant="outline">Show details</Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-4">
            Accessible disclosure content.
          </CollapsibleContent>
        </Collapsible>
      </SectionCard>
      <SectionCard title="Overlays and actions">
        <div className="flex flex-wrap items-center gap-3">
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline">Open dialog</Button>
            </DialogTrigger>
            <DialogContent className="adm-theme">
              <DialogTitle>Example dialog</DialogTitle>
              <DialogDescription>
                Escape closes this dialog and returns focus.
              </DialogDescription>
              <Input aria-label="Dialog input" />
            </DialogContent>
          </Dialog>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline">Open confirmation</Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="adm-theme">
              <AlertDialogHeader>
                <AlertDialogTitle>Confirm action</AlertDialogTitle>
                <AlertDialogDescription>
                  No data will be modified by this demonstration.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction>Confirm</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline">Open sheet</Button>
            </SheetTrigger>
            <SheetContent className="adm-theme">
              <SheetTitle>Example sheet</SheetTitle>
              <SheetDescription>
                Drawer layer and focus management.
              </SheetDescription>
            </SheetContent>
          </Sheet>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline">Open popover</Button>
            </PopoverTrigger>
            <PopoverContent className="adm-theme">
              Popover content
            </PopoverContent>
          </Popover>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline">Open dropdown</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="adm-theme">
              <DropdownMenuItem>View</DropdownMenuItem>
              <DropdownMenuItem>Edit</DropdownMenuItem>
              <DropdownMenuItem disabled>Delete disabled</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <InfoTip title="Example tooltip">
            White fixed-width tooltip, 12px Satoshi, keyboard and pointer
            accessible.
          </InfoTip>
          <RecordDetails
            title="Example record"
            data={{ name: "ApplyStraight", status: "Active" }}
          />
        </div>
      </SectionCard>
      <SectionCard title="Cards, borders, shadows, and shared compositions">
        <div className="grid gap-4 md:grid-cols-3">
          <Card padding="compact">
            <CardHeader divided>
              <CardTitle>Default card</CardTitle>
              <CardDescription>
                Bordered surface with a soft shared shadow.
              </CardDescription>
            </CardHeader>
            <CardContent>Default bordered card content.</CardContent>
            <CardFooter divided>
              <Button variant="outline">Card action</Button>
            </CardFooter>
          </Card>
          <Card variant="interactive" padding="compact">
            <CardHeader>
              <CardTitle>Interactive card</CardTitle>
              <CardDescription>
                Subtle border emphasis on hover and keyboard focus.
              </CardDescription>
            </CardHeader>
            <CardContent>Used by JobCard and CompanyCard.</CardContent>
          </Card>
          <Card variant="muted" padding="compact">
            <CardHeader>
              <CardTitle>Muted & elevated variants</CardTitle>
              <CardDescription>Soft secondary surface tone.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Card variant="dashed" padding="tight">
                <CardContent>Dashed empty-state container</CardContent>
              </Card>
              <Card variant="elevated" padding="tight">
                <CardContent>Elevated overlay surface (shadow-sm)</CardContent>
              </Card>
            </CardContent>
          </Card>
        </div>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <StatCard
            title="Stored jobs"
            value={42}
            icon={BriefcaseBusiness}
            info="Unique stored jobs."
          />
          <StatCard
            title="Loading metric"
            value={null}
            loading
            icon={BriefcaseBusiness}
          />
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Company</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>
                <div className="flex items-center gap-2">
                  <Avatar>
                    <AvatarFallback>DA</AvatarFallback>
                  </Avatar>
                  ApplyStraight
                </div>
              </TableCell>
              <TableCell>
                <StatusBadge tone="success">Active</StatusBadge>
              </TableCell>
              <TableCell>
                <RowActions
                  view={{
                    label: "View example",
                    onClick: () => setMessage("View example"),
                  }}
                  edit={{
                    label: "Edit example",
                    onClick: () => setMessage("Edit example"),
                  }}
                />
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </SectionCard>
      <SectionCard title="Loading, empty and error states">
        <div role="status" aria-label="Loading example" className="grid gap-3">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-20 w-full" />
        </div>
        <EmptyState
          title="No matching records"
          description="Adjust filters or add a record."
        >
          <Button variant="outline">Add a record</Button>
        </EmptyState>
        <ErrorState
          title="Example recoverable error"
          description="No real operation failed."
          onRetry={() => setMessage("Retry selected")}
        />
      </SectionCard>
      <SectionCard title="Sidebar primitives">
        <SidebarProvider defaultOpen={false} className="min-h-0">
          <SidebarGroup>
            <div className="flex items-center gap-3 p-4">
              <SidebarTrigger />
              <span>Sidebar provider, trigger and inset composition</span>
            </div>
          </SidebarGroup>
        </SidebarProvider>
      </SectionCard>
    </main>
  );
}
