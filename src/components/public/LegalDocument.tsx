export interface LegalSection {
  heading: string;
  paragraphs: readonly string[];
}

export function LegalDocument({ sections }: { sections: readonly LegalSection[] }) {
  return (
    <>
      <p><strong>Effective date:</strong> 16 December 2026</p>
      <div className="mt-6 space-y-6">
        {sections.map((section) => (
          <section key={section.heading}>
            <h2 className="font-serif text-xl font-semibold">{section.heading}</h2>
            <div className="mt-2 space-y-3 opacity-80">
              {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
