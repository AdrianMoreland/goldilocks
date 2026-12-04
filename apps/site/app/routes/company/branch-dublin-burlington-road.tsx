import { BranchPage } from "../../components/branch-page";
import { BRANCH_PAGES } from "../../content/locations";
import { buildMeta } from "../../lib/seo";

const page = BRANCH_PAGES["dublin-burlington-road"]!;

export const meta = () => buildMeta({ title: page.seo.title, description: page.seo.description, path: page.path });

export default function Branch() {
  return <BranchPage page={page} />;
}
