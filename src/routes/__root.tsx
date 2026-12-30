import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

import { OpeningAtmosphere } from "../odyssey/OpeningAtmosphere";
import { projectLink, PROJECTS } from "../odyssey/content";

function NotFoundComponent() {
  return (
    <main className="relative flex min-h-svh flex-col items-center justify-center overflow-hidden bg-background px-6 py-16 text-center text-foreground">
      <OpeningAtmosphere active />
      <div className="relative z-10 flex max-w-xl flex-col items-center">
        <p className="font-mono text-[0.72rem] uppercase tracking-[0.28em] text-primary">
          Lost at sea
        </p>
        <h1 className="mt-2 font-display text-[clamp(4.5rem,16vw,9rem)] leading-[0.9] text-foreground">
          404
        </h1>
        <p className="mt-4 max-w-[34ch] font-display text-[clamp(1.25rem,3vw,1.8rem)] leading-snug text-balance text-foreground/90">
          This coordinate does not exist in the archive.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link to="/" className="odyssey-button odyssey-button-solid">
            Return to the sea
          </Link>
        </div>
        <nav aria-label="Projects" className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-border/50 pt-6">
          {PROJECTS.map((project, i) => (
            <a key={project.id} href={projectLink(project.id)} className="link flex items-baseline gap-2 text-sm">
              <span className="font-mono text-[0.7rem] text-primary">0{i + 1}</span>
              <span>{project.title}</span>
            </a>
          ))}
        </nav>
      </div>
    </main>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <main className="relative flex min-h-svh flex-col items-center justify-center overflow-hidden bg-background px-6 py-16 text-center text-foreground">
      <OpeningAtmosphere active />
      <div className="relative z-10 flex max-w-lg flex-col items-center">
        <p className="font-mono text-[0.72rem] uppercase tracking-[0.28em] text-primary">
          Interrupted signal
        </p>
        <h1 className="mt-3 font-display text-[clamp(2.2rem,6vw,3.6rem)] leading-[1.05] text-foreground">
          This page didn&apos;t load
        </h1>
        <p className="mt-4 max-w-[38ch] text-base leading-relaxed text-muted-foreground">
          Something unexpected broke the transmission. You can try again or head back to the opening sea.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="odyssey-button odyssey-button-solid"
          >
            Try again
          </button>
          <a href="/" className="odyssey-button">
            Return to the sea
          </a>
        </div>
      </div>
    </main>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "The Digital Odyssey" },
      { name: "description", content: "The interactive 3D portfolio of John Mark." },
      { name: "author", content: "John Mark" },
      { property: "og:title", content: "The Digital Odyssey" },
      {
        property: "og:description",
        content: "The interactive 3D portfolio of John Mark.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "preload", href: "/fonts/title.woff", as: "font", type: "font/woff", crossOrigin: "anonymous" },
      { rel: "preload", href: "/fonts/sans.woff", as: "font", type: "font/woff", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head suppressHydrationWarning>
        <HeadContent />
      </head>
      <body suppressHydrationWarning>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
    </QueryClientProvider>
  );
}
