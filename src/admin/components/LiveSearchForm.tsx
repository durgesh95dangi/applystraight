import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLiveSearch } from "@/lib/live-search";

/**
 * Admin list search box that searches as you type (shared live search rules:
 * 300 ms pause, 2+ characters, Enter searches at once). The parent owns the
 * committed value (usually the "q" URL parameter) and gets each new search
 * through onSearch. The box is never remounted on commit, so focus and the
 * caret stay where they are.
 */
export function LiveSearchForm({
  id,
  inputId,
  label,
  placeholder,
  value,
  onSearch,
  maxLength = 200,
  buttonLabel = "Search",
}: {
  id?: string;
  inputId: string;
  label: string;
  placeholder: string;
  value: string;
  onSearch: (query: string) => void;
  maxLength?: number;
  buttonLabel?: string;
}) {
  const { draft, setDraft, commitNow } = useLiveSearch(value, onSearch);
  return (
    <form
      id={id}
      className="adm-list-search"
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        commitNow(draft);
      }}
    >
      <div>
        <Label className="adm-sr-only" htmlFor={inputId}>
          {label}
        </Label>
        <Search size={17} aria-hidden="true" />
        <Input
          id={inputId}
          name="q"
          type="search"
          maxLength={maxLength}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={placeholder}
        />
      </div>
      <Button type="submit" variant="outline">
        {buttonLabel}
      </Button>
    </form>
  );
}
