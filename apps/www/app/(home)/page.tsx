import Link from 'next/link';
import { ArrowRightIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CopyUrl } from '@/components/catalog/copy-url';
import {
  PageActions,
  PageHeader,
  PageHeaderDescription,
  PageHeaderHeading,
} from '@/components/site/page-header';
import { ACCESS_LABEL, getCatalog } from '@/lib/catalog';
import { gitConfig, withBasePath } from '@/lib/shared';

/** Shown first on the landing; the rest are one click away, on /widgets. */
const FEATURED = ['kanban-board', 'gantt', 'map', 'chart-builder', 'record-editor', 'mermaid-diagram'];

const REPO = `https://github.com/${gitConfig.user}/${gitConfig.repo}`;

const SNIPPET = `export const widget = defineGristWidget({
  title: "Task",
  requiredAccess: "full",
  columns: [
    { name: "Title", type: "Text" },
    { name: "Done", type: "Bool" },
  ],
})

export default function App() {
  const w = widget.useGrist()
  if (!w.mappedRecord) return <p>Select a task.</p>
  const { Title, Done } = w.mappedRecord
  return (
    <button onClick={() => w.updateRecord({ Done: !Done })}>
      {Title}: {Done ? "done" : "to do"}
    </button>
  )
}`;

function Section({
  id,
  title,
  lead,
  children,
}: {
  id: string;
  title: string;
  lead: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-6 border-t py-14">
      <div className="flex max-w-2xl flex-col gap-2">
        <h2 id={id} className="text-2xl font-bold tracking-tight sm:text-3xl">
          {title}
        </h2>
        <p className="text-muted-foreground">{lead}</p>
      </div>
      {children}
    </section>
  );
}

export default function HomePage() {
  const catalog = getCatalog();
  const featured = FEATURED.map((slug) => catalog.find((w) => w.slug === slug)).filter(
    (w): w is NonNullable<typeof w> => Boolean(w),
  );

  return (
    <main className="flex flex-1 flex-col">
      <div className="container mx-auto max-w-6xl px-4">
        <PageHeader>
          <PageHeaderHeading>Extend Grist with custom widgets</PageHeaderHeading>
          <PageHeaderDescription>
            A catalog of widgets tested in a real Grist, that you add to a document by pasting a
            URL, and the React SDK to build your own.
          </PageHeaderDescription>
          <PageActions>
            <Button asChild size="lg">
              <Link href="/widgets">
                Browse widgets
                <ArrowRightIcon />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href="/docs/quickstart">Build your own</Link>
            </Button>
          </PageActions>
        </PageHeader>

        <Section
          id="catalog"
          title="The catalog"
          lead={
            <>
              {catalog.length} widgets: boards, timelines, maps, charts, forms, documents. Each one
              has a page with its columns, the access it asks for, its changes, and a demo in a
              real Grist running in your browser.
            </>
          }
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((widget) => (
              <Link key={widget.slug} href={widget.path} className="group">
                <Card className="h-full transition-colors group-hover:bg-muted/40">
                  <CardHeader>
                    <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                      {widget.title}
                      <Badge variant="outline">{widget.categoryLabel}</Badge>
                    </CardTitle>
                    <CardDescription>{widget.description}</CardDescription>
                    <p className="pt-1 text-xs text-muted-foreground">{ACCESS_LABEL[widget.access]}</p>
                  </CardHeader>
                </Card>
              </Link>
            ))}
          </div>
          <Link href="/widgets" className="w-fit text-sm font-medium underline underline-offset-4">
            All {catalog.length} widgets
          </Link>
        </Section>

        <Section
          id="install"
          title="Add one to a document"
          lead="No account, no build, no server of yours: a widget is a page Grist shows in a section of your document."
        >
          <ol className="grid gap-4 sm:grid-cols-3">
            {[
              ['Pick a widget', 'Open its page in the catalog and copy its install URL.'],
              [
                'Paste it in Grist',
                'Add a widget to a page, choose Custom, then Enter Custom URL, and paste.',
              ],
              [
                'Map your columns',
                'In the creator panel, tell the widget which of your columns it should read.',
              ],
            ].map(([title, text], i) => (
              <li key={title} className="flex flex-col gap-1 rounded-lg border p-4">
                <span className="text-sm font-semibold text-muted-foreground">{i + 1}</span>
                <span className="font-semibold">{title}</span>
                <span className="text-sm text-muted-foreground">{text}</span>
              </li>
            ))}
          </ol>
          <p className="text-sm text-muted-foreground">
            The URL takes the widget&apos;s fixes and new features, never a breaking change.
            Running your own Grist? Offer the whole catalog in its widget gallery:{' '}
            <Link href="/docs/use/self-hosted" className="underline underline-offset-4">
              Self-hosted Grist
            </Link>
            .
          </p>
        </Section>

        <Section
          id="build"
          title="Build your own"
          lead="One declaration and one component. The SDK handles Grist's handshake, the column mapping, the waiting screens, typed records and writes."
        >
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <pre className="overflow-x-auto rounded-lg border bg-muted/40 p-4 text-sm leading-relaxed">
              <code>{SNIPPET}</code>
            </pre>
            <div className="flex flex-col gap-4">
              <CopyUrl url="npm create grist-widget@latest my-widget" label="Copy the command" />
              <ul className="flex flex-col gap-2 text-sm text-muted-foreground">
                <li>A repository with the SDK, Vite, Tailwind and shadcn/ui, ready to run.</li>
                <li>Tests against an emulated Grist, with no browser and no document.</li>
                <li>A demo page with Grist itself running in the browser, and a deploy to GitHub Pages.</li>
                <li>
                  Written for AI coding agents too: every scaffold ships an{' '}
                  <code className="font-mono">AGENTS.md</code>, and these docs are at{' '}
                  <a href={withBasePath('/llms.txt')} className="underline underline-offset-4">
                    <code className="font-mono">llms.txt</code>
                  </a>
                  .
                </li>
              </ul>
              <div className="flex flex-wrap gap-2">
                <Button asChild size="sm">
                  <Link href="/docs/quickstart">Your first widget</Link>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link href="/docs/sdk">The SDK guide</Link>
                </Button>
              </div>
            </div>
          </div>
        </Section>

        <Section
          id="trust"
          title="Made to be trusted in your documents"
          lead="A widget sees your data. Here is what every widget in the catalog holds to."
        >
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [
                'Tested in a real Grist',
                'Every widget is opened in a real Grist and compared with its last release before each release.',
              ],
              [
                'Versioned URLs',
                'An install URL follows one major version: fixes and features arrive, breaking changes never do.',
              ],
              [
                'No telemetry',
                'Each widget ships a Content Security Policy, and says which hosts, if any, it contacts.',
              ],
              [
                'Open source',
                'MIT licensed. Every widget has a spec with its acceptance criteria, its code and its tests.',
              ],
            ].map(([title, text]) => (
              <div key={title} className="flex flex-col gap-1">
                <dt className="font-semibold">{title}</dt>
                <dd className="text-sm text-muted-foreground">{text}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section
          id="factory"
          title="An open-source widget factory"
          lead="grist-widget-sdk is built by one developer steering AI coding agents, with the rigour of a production codebase."
        >
          <ul className="grid gap-3 text-sm sm:grid-cols-3">
            <li className="rounded-lg border p-4">
              <span className="font-semibold">Spec first.</span>{' '}
              <span className="text-muted-foreground">
                A widget starts as a spec: its job, its columns, the access it needs and the criteria it
                must meet.
              </span>
            </li>
            <li className="rounded-lg border p-4">
              <span className="font-semibold">Proof before merge.</span>{' '}
              <span className="text-muted-foreground">
                Each change comes with its proof, and CI checks the widgets in a real Grist.
              </span>
            </li>
            <li className="rounded-lg border p-4">
              <span className="font-semibold">A human releases.</span>{' '}
              <span className="text-muted-foreground">
                Nothing reaches npm, this site or an installed widget without a release the maintainer
                approves.
              </span>
            </li>
          </ul>
          <a
            href={`${REPO}/blob/main/AGENTS.md`}
            target="_blank"
            rel="noreferrer"
            className="w-fit text-sm font-medium underline underline-offset-4"
          >
            How the factory works, on GitHub
          </a>
        </Section>
      </div>
    </main>
  );
}
