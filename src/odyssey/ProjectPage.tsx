import { useState, type CSSProperties } from "react";
import { asset } from "./asset";
import { AUTHOR, PROJECTS, projectLink, type Project } from "./content";
import { MailButton } from "./MailButton";
import { ProjectFilm } from "./ProjectDialog";

const HEAD = "font-display text-[clamp(1.7rem,3.4vw,2.6rem)] leading-tight";

/** The first version and today's in one frame, with a line between them that can be moved. */
export function BeforeAfter({ project }: { project: Project }) {
  const [share, setShare] = useState(50);
  if (!project.early) return null;
  return (
    <figure>
      <div className="compare" style={{ "--share": `${share}%` } as CSSProperties}>
        <img src={project.image} alt={`Today: ${project.imageAlt}`} loading="lazy" />
        <img src={project.early.image} alt={project.early.alt} loading="lazy" className="compare-old" />
        <span aria-hidden className="compare-line" />
        <input
          type="range"
          min={0}
          max={100}
          value={share}
          onChange={(e) => setShare(Number(e.target.value))}
          aria-label="Move the line between the first version and today"
        />
      </div>
      <figcaption className="mt-3 flex justify-between text-muted-foreground">
        <span>First version</span>
        <span>Today</span>
      </figcaption>
    </figure>
  );
}

/** What changed, in figures that the project itself can show. */
export function Proof({ project }: { project: Project }) {
  return (
    <dl className="flex flex-wrap gap-x-16 gap-y-8">
      {project.proof.map(({ from, to, what }) => (
        <div key={what} className="flex flex-col-reverse justify-end">
          <dt className="mt-1 text-muted-foreground">{what}</dt>
          <dd className="font-display text-[clamp(1.7rem,3.6vw,2.9rem)] leading-[1.15]">
            <span className="text-muted-foreground">{from}</span>
            <span aria-hidden className="mx-3 text-primary">
              →
            </span>
            <span className="sr-only"> became </span>
            <span className="whitespace-nowrap">{to}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** One project on a page of its own, with an address that can be sent to somebody. No 3D, so it opens at once. */
export function ProjectPage({ project }: { project: Project }) {
  const next = PROJECTS[(PROJECTS.indexOf(project) + 1) % PROJECTS.length] ?? project;
  return (
    <main className="mx-auto max-w-5xl px-5 pb-20 pt-5 md:px-8">
      <nav aria-label="Site" className="flex flex-wrap items-center justify-between gap-x-6">
        <a className="font-display text-2xl leading-[2.75rem] hover:text-primary" href={asset("/")}>
          {AUTHOR.name}
        </a>
        <a className="link" href={asset(`/#${project.id}`)}>
          See it in the 3D world
        </a>
      </nav>

      <header className="mt-10 md:mt-16">
        <p className="text-primary">{project.kind}</p>
        <h1 className="mt-2 font-display text-[clamp(2.7rem,8.4vw,6rem)] leading-[1] text-balance">
          {project.title}
        </h1>
        <p className="mt-6 max-w-[44rem] text-[clamp(1.15rem,2vw,1.45rem)] leading-relaxed text-pretty">
          {project.summary}
        </p>
        {project.link && (
          <a
            className="odyssey-button odyssey-button-solid mt-7"
            href={project.link.href}
            target="_blank"
            rel="noreferrer"
          >
            {project.link.label}
          </a>
        )}
      </header>

      <div className="mt-10 overflow-hidden rounded-lg">
        <ProjectFilm project={project} whole />
      </div>

      <dl className="mt-8 grid gap-6 sm:grid-cols-3">
        {[
          ["My part", project.role],
          ["Made with", project.tags.join(", ")],
          ["Status", project.status],
        ].map(([name, text]) => (
          <div key={name}>
            <dt className="text-muted-foreground">{name}</dt>
            <dd className="mt-1 leading-relaxed">{text}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-20 grid gap-12 md:grid-cols-2 md:gap-16">
        <section>
          <h2 className={HEAD}>The problem</h2>
          <p className="mt-4 text-lg leading-relaxed text-pretty">{project.problem}</p>
        </section>
        <section>
          <h2 className={HEAD}>What changed</h2>
          <p className="mt-4 text-lg leading-relaxed text-pretty">{project.solution}</p>
        </section>
      </div>

      <section className="mt-16">
        <h2 className={HEAD}>Before and after</h2>
        <div className="mt-6 grid gap-12">
          <Proof project={project} />
          <BeforeAfter project={project} />
        </div>
      </section>

      <ul className="mt-20 grid gap-6 sm:grid-cols-3">
        {project.moments.map((moment) => (
          <li key={moment.image}>
            <img src={moment.image} alt={moment.alt} loading="lazy" width={1280} height={720} className="aspect-video w-full rounded-lg object-cover" />
            <p className="mt-3 text-muted-foreground">{moment.text}</p>
          </li>
        ))}
      </ul>

      {project.directed.length > 0 && (
        <section className="mt-20">
          <h2 className={HEAD}>What I told the AI</h2>
          <ul className="said mt-8">
            {project.directed.map(({ said, did }) => (
              <li key={said}>
                <q>{said}</q>
                <p>{did}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-20 max-w-[44rem]">
        <h2 className={HEAD}>What it is</h2>
        {project.built.map((text) => (
          <p key={text} className="mt-4 text-lg leading-relaxed text-pretty">
            {text}
          </p>
        ))}
      </section>

      <section className="mt-24 text-center">
        <h2 className="text-primary">What it taught me</h2>
        <p className="mx-auto mt-3 max-w-[20ch] font-display text-[clamp(2rem,5.4vw,3.8rem)] leading-[1.12] text-balance">
          {project.lesson}
        </p>
      </section>

      <footer className="mt-24 flex flex-col items-center gap-4 border-t pt-14 text-center">
        <p className="text-xl">Do you have a world in mind?</p>
        <MailButton />
        <a className="link mt-4" href={projectLink(next.id)}>
          Next project: {next.title}
        </a>
      </footer>
    </main>
  );
}
