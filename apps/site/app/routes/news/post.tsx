import { Link, useLocation } from "react-router";

import { NewsletterCta } from "../../components/blocks/newsletter-cta";
import { PageBody, PageFrame, PrimaryAction } from "../../components/page-parts";
import { formatPostDate, HISTORICAL_NOTE, neighbours, NEWS_ACTION, postDescription, postForPath, type NewsSummary } from "../../content/news";
import { buildMeta } from "../../lib/seo";

// One module for every post. The route config gives each its own path (the post's path on merriongold.ie) and id.
export function meta({ location }: { location: { pathname: string } }) {
  const post = postForPath(location.pathname);
  return post ? buildMeta({ title: post.title, description: postDescription(post), path: post.path, image: post.hero?.src }) : [];
}

// Readable article typography: a measure of about 70 characters, generous leading, clear heading steps.
const ARTICLE =
  "max-w-[68ch] text-[1.0625rem] leading-8 [&_a]:text-gold-text [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mt-10 [&_h2]:text-2xl [&_h3]:mt-8 [&_h3]:text-xl [&_h4]:mt-6 [&_h4]:text-lg [&_img]:my-6 [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-lg [&_img]:border [&_li]:mt-2 [&_ol]:mt-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mt-5 [&_strong]:font-semibold [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:pl-6 [&>*:first-child]:mt-0";

function Neighbour({ post, label }: { post: NewsSummary; label: string }) {
  return (
    <Link to={post.path} className="bg-card hover:border-gold-text focus-visible:ring-ring block rounded-xl border p-4 focus-visible:ring-2 focus-visible:outline-none">
      <span className="text-muted-foreground text-xs font-semibold tracking-widest uppercase">{label}</span>
      <span className="mt-1 block font-medium">{post.title}</span>
    </Link>
  );
}

export default function NewsPost() {
  const { pathname } = useLocation();
  const post = postForPath(pathname);
  if (!post) return null;
  const { newer, older } = neighbours(post.slug);
  return (
    <PageFrame>
      <PageBody className="max-w-[860px]!">
        <nav aria-label="Breadcrumb" className="text-muted-foreground text-sm">
          <ol className="flex items-center gap-2">
            <li>
              <Link to="/news/" className="hover:text-foreground tap inline-flex min-h-11 items-center underline underline-offset-4">
                News
              </Link>
            </li>
            <li aria-hidden>›</li>
            <li aria-current="page" className="text-foreground">
              {post.marketUpdate ? "Market update" : "Article"}
            </li>
          </ol>
        </nav>
        <article>
          <header>
            <h1 className="font-heading text-3xl leading-tight sm:text-4xl md:text-5xl">{post.title}</h1>
            <p className="bg-panel mt-6 inline-flex rounded-xl px-4 py-2 text-sm">
              <span className="text-muted-foreground">Published&nbsp;</span>
              <time dateTime={post.date.slice(0, 10)} className="font-medium">
                {formatPostDate(post.date)}
              </time>
            </p>
          </header>
          {post.hero ? (
            <img src={post.hero.src} alt={post.hero.alt} width={post.hero.width} height={post.hero.height} loading="eager" fetchPriority="high" decoding="async" className="bg-muted border-hairline mt-8 mb-10 aspect-[16/9] w-full rounded-2xl border object-cover" />
          ) : (
            <div className="mt-8" />
          )}
          <div className={ARTICLE} dangerouslySetInnerHTML={{ __html: post.body }} />
          {post.marketUpdate ? (
            <aside aria-label="Note" className="bg-warning text-warning-text mt-10 max-w-[68ch] rounded-xl p-4 text-sm leading-6">
              {HISTORICAL_NOTE}
            </aside>
          ) : null}
        </article>
        <PrimaryAction action={NEWS_ACTION} className="mt-10" />
        <nav aria-label="More posts" className="mt-12 grid gap-4 sm:grid-cols-2">
          {older ? <Neighbour post={older} label="Previous post" /> : <span />}
          {newer ? <Neighbour post={newer} label="Next post" /> : <span />}
        </nav>
      </PageBody>
      <div className="mx-auto w-full max-w-[1312px] px-4 pb-14 sm:px-6 lg:px-8 xl:px-20">
        <NewsletterCta heading="Sign up to our newsletter" text="Market updates and news from Merrion Gold by email." successText="Your email app should have opened with your sign-up request. Send it and we will add you to the list." />
      </div>
    </PageFrame>
  );
}
