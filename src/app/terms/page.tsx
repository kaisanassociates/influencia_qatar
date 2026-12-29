import type { Metadata } from "next";
import { CmsPage } from "@/components/public/CmsPage";
import { edition } from "@/modules/events/site-content";

export const metadata: Metadata = { title: "Terms and Conditions · Influencia" };

export default async function Page() {
  void edition;
  return (
    <CmsPage
      slug="terms"
      title="Terms and Conditions"
      eyebrow="Legal"
      afterContent={
        <div className="mt-8 border-t border-charcoal/10 pt-6">
          <p className="font-semibold">Official legal documents from Kaisan Associates</p>
          <ul className="mt-3 list-inside list-disc space-y-2">
            <li><a className="text-crimson underline" href="https://www.kaisanassociates.org/terms" target="_blank" rel="noopener noreferrer">Terms and Conditions</a></li>
            <li><a className="text-crimson underline" href="https://www.kaisanassociates.org/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a></li>
          </ul>
        </div>
      }
    >
      <p className="opacity-80">Terms and conditions will be published here before registration opens. Draft pending organizer and legal review.</p>
    </CmsPage>
  );
}
