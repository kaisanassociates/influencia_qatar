import type { Metadata } from "next";
import { CmsPage } from "@/components/public/CmsPage";
import { getContacts } from "@/modules/content/queries";

export const metadata: Metadata = { title: "Contact · Influencia" };

export default async function Page() {
  const contacts = await getContacts();
  return (
    <CmsPage slug="contact" title="Contact" eyebrow="Get in touch">
      <ul className="space-y-2">{contacts.map((c) => <li key={c.name}>{c.name}: <a className="underline underline-offset-4" href={`tel:+${c.wa}`}>{c.phone}</a></li>)}</ul>
    </CmsPage>
  );
}
