import { field } from "@/components/admin/ui";

type EditionChoice = { id: string; code: string; title: string };

export function EditionAssignmentDropdown({
  editions,
  selectedIds = [],
  controlId,
}: {
  editions: EditionChoice[];
  selectedIds?: string[];
  controlId: string;
}) {
  const activeIds = new Set(editions.map((edition) => edition.id));
  const selected = new Set(selectedIds);
  const preservedIds = selectedIds.filter((id) => !activeIds.has(id));

  return (
    <div>
      <details className="group relative">
        <summary
          id={controlId}
          className={`${field} mt-1 flex cursor-pointer list-none items-center justify-between [&::-webkit-details-marker]:hidden`}
        >
          <span>Choose active editions</span>
          <span aria-hidden="true" className="text-charcoal/60 transition group-open:rotate-180">⌄</span>
        </summary>
        <div className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-charcoal/20 bg-white p-2 shadow-lg">
          {editions.length ? editions.map((edition) => (
            <label key={edition.id} className="flex cursor-pointer items-start gap-2 rounded-md px-2 py-2 text-sm hover:bg-charcoal/5">
              <input
                type="checkbox"
                name="edition_ids"
                value={edition.id}
                defaultChecked={selected.has(edition.id)}
                className="mt-0.5 size-4 accent-crimson"
              />
              <span><strong>{edition.code}</strong> · {edition.title}</span>
            </label>
          )) : <p className="px-2 py-2 text-sm text-charcoal/60">No active editions are available.</p>}
        </div>
      </details>
      {preservedIds.map((id) => <input key={id} type="hidden" name="edition_ids" value={id} />)}
      {preservedIds.length > 0 && (
        <span className="mt-1 block text-xs text-charcoal/60">Existing assignments to inactive editions are retained.</span>
      )}
    </div>
  );
}
