import { EditionHome } from "@/components/public/EditionHome";
import { getActiveEdition } from "@/modules/events/active-edition";

export default async function Home() {
  return <EditionHome edition={await getActiveEdition()} />;
}
