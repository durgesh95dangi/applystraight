import { useEffect, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ChoiceCard } from "@/components/ui/choice-card";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const forced = [
  [/(?<!\\):hover\b/g, '[data-demo="hover"]'],
  [/(?<!\\):active\b/g, '[data-demo="pressed"]'],
  [/(?<!\\):focus-visible\b/g, '[data-demo="focus"]'],
] as const;

/**
 * Shows hover, pressed and focus without a mouse. It copies the app's own
 * rules for those states onto data-demo, so this sheet can't drift from the
 * real components.
 */
function useForcedStates() {
  useEffect(() => {
    const copies: string[] = [];
    const read = (rules: CSSRuleList) => {
      for (const rule of rules) {
        if (rule instanceof CSSLayerBlockRule) {
          read(rule.cssRules);
          continue;
        }
        for (const [pattern, demo] of forced) {
          const copy = rule.cssText.replace(pattern, demo);
          if (copy !== rule.cssText) copies.push(copy);
        }
      }
    };
    for (const sheet of document.styleSheets) {
      try {
        read(sheet.cssRules);
      } catch {
        // A style sheet from another site can't be read.
      }
    }
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(copies.join("\n"));
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    return () => {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
        (item) => item !== sheet,
      );
    };
  }, []);
}

type Demo = { "data-demo"?: "hover" | "pressed" | "focus" };
type Row = {
  name: string;
  show: (demo: Demo) => ReactNode;
  chosen?: ReactNode;
  off?: ReactNode;
  busy?: ReactNode;
};

const buttons = [
  ["Main button", "default"],
  ["Outlined and filter button", "outline"],
  ["Quiet button", "secondary"],
  ["Text button", "ghost"],
  ["Delete button", "destructive"],
] as const;

const rows: Row[] = [
  ...buttons.map(([name, variant]) => ({
    name,
    show: (demo: Demo) => (
      <Button variant={variant} {...demo}>
        {variant === "outline" && <SlidersHorizontal aria-hidden="true" />}
        Label
      </Button>
    ),
    chosen:
      variant === "outline" ? (
        <Button variant={variant} data-state="open">
          <SlidersHorizontal aria-hidden="true" />
          Label
        </Button>
      ) : undefined,
    off: (
      <Button variant={variant} disabled>
        Label
      </Button>
    ),
    busy: (
      <Button variant={variant} loading>
        Label
      </Button>
    ),
  })),
  {
    name: "Link",
    show: (demo) => (
      <Button variant="link" className="px-0" {...demo}>
        Link
      </Button>
    ),
  },
  {
    name: "Filter choice",
    show: (demo) => (
      <Button variant="choice" aria-pressed={false} {...demo}>
        Remote
      </Button>
    ),
    chosen: (
      <Button variant="choice" aria-pressed>
        Remote
      </Button>
    ),
    off: (
      <Button variant="choice" disabled>
        Remote
      </Button>
    ),
  },
  {
    name: "Text field",
    show: (demo) => <Input aria-label="Text field" {...demo} />,
    off: <Input aria-label="Text field, off" disabled />,
    busy: <Input aria-label="Text field, error" aria-invalid="true" />,
  },
  {
    name: "Search box",
    show: (demo) => (
      <Input
        type="search"
        aria-label="Search box"
        placeholder="Search"
        {...demo}
      />
    ),
    off: (
      <Input
        type="search"
        aria-label="Search box, off"
        placeholder="Search"
        disabled
      />
    ),
  },
  {
    name: "Long text field",
    show: (demo) => <Textarea aria-label="Long text field" {...demo} />,
    off: <Textarea aria-label="Long text field, off" disabled />,
    busy: <Textarea aria-label="Long text field, error" aria-invalid="true" />,
  },
  {
    name: "Checkbox",
    show: (demo) => <Checkbox aria-label="Checkbox" {...demo} />,
    chosen: <Checkbox aria-label="Checkbox, chosen" checked />,
    off: <Checkbox aria-label="Checkbox, off" disabled />,
    busy: <Checkbox aria-label="Checkbox, error" aria-invalid="true" />,
  },
  {
    name: "Radio",
    show: (demo) => (
      <RadioGroup aria-label="Radio">
        <RadioGroupItem value="a" aria-label="Radio" {...demo} />
      </RadioGroup>
    ),
    chosen: (
      <RadioGroup aria-label="Radio, chosen" value="a">
        <RadioGroupItem value="a" aria-label="Radio, chosen" />
      </RadioGroup>
    ),
    off: (
      <RadioGroup aria-label="Radio, off" disabled>
        <RadioGroupItem value="a" aria-label="Radio, off" />
      </RadioGroup>
    ),
  },
  {
    name: "Switch",
    show: (demo) => <Switch aria-label="Switch" {...demo} />,
    chosen: <Switch aria-label="Switch, on" checked />,
    off: <Switch aria-label="Switch, off" disabled />,
  },
  {
    name: "Choice card",
    show: (demo) => (
      <ChoiceCard
        type="checkbox"
        checked={false}
        onCheckedChange={() => {}}
        title="Remote"
        {...demo}
      />
    ),
    chosen: (
      <ChoiceCard
        type="checkbox"
        checked
        onCheckedChange={() => {}}
        title="Remote"
      />
    ),
  },
  {
    name: "Tab",
    show: (demo) => (
      <Tabs value="none">
        <TabsList variant="line">
          <TabsTrigger value="a" {...demo}>
            Tab
          </TabsTrigger>
        </TabsList>
      </Tabs>
    ),
    chosen: (
      <Tabs value="a">
        <TabsList variant="line">
          <TabsTrigger value="a">Tab</TabsTrigger>
        </TabsList>
      </Tabs>
    ),
    off: (
      <Tabs value="none">
        <TabsList variant="line">
          <TabsTrigger value="a" disabled>
            Tab
          </TabsTrigger>
        </TabsList>
      </Tabs>
    ),
  },
];

/** Every control in every state, side by side. */
export function DesignStates() {
  useForcedStates();
  return (
    <div inert data-testid="state-sheet">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Control</TableHead>
            <TableHead>Rest</TableHead>
            <TableHead>Hover</TableHead>
            <TableHead>Pressed</TableHead>
            <TableHead>Keyboard focus</TableHead>
            <TableHead>Chosen or open</TableHead>
            <TableHead>Off</TableHead>
            <TableHead>Loading or error</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.name}>
              <TableCell className="font-semibold">{row.name}</TableCell>
              <TableCell>{row.show({})}</TableCell>
              <TableCell>{row.show({ "data-demo": "hover" })}</TableCell>
              <TableCell>{row.show({ "data-demo": "pressed" })}</TableCell>
              <TableCell>{row.show({ "data-demo": "focus" })}</TableCell>
              <TableCell>{row.chosen ?? "–"}</TableCell>
              <TableCell>{row.off ?? "–"}</TableCell>
              <TableCell>{row.busy ?? "–"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
