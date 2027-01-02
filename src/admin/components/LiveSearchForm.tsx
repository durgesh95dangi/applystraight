import { Button } from "@/components/ui/button";
import { SearchField } from "@/components/ui/search-field";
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
      <SearchField
        id={inputId}
        name="q"
        label={label}
        maxLength={maxLength}
        value={draft}
        onValueChange={setDraft}
        placeholder={placeholder}
        className="min-w-0 flex-1"
      />
      <Button type="submit" variant="outline">
        {buttonLabel}
      </Button>
    </form>
  );
}
