import { ABOUT, ABOUT_KEYS, AUTHOR, GROUPS, INVITATION, projectLink, PROJECTS } from "./content";
import { TOLD } from "./hand/doubts";
import { MailButton } from "./MailButton";
import { ProjectStory } from "./ProjectDialog";
import { AccentText } from "./Reveal";

const TITLE = "font-display text-4xl leading-tight md:text-5xl";

/** The same content without 3D: for reduced motion, old devices, or when the world fails to load. */
export function SimplePage({ onEnter }: { onEnter?: (() => void) | undefined }) {
  return (
    <main className="mx-auto max-w-5xl px-6 py-16 md:py-24">
      <h1 className="font-display text-[clamp(2.75rem,12vw,6rem)] leading-[1.02]">
        {AUTHOR.name}
      </h1>
      <p className="mt-4 max-w-2xl font-display text-[clamp(1.5rem,4vw,2.4rem)] leading-tight">{AUTHOR.line}</p>
      <p className="mt-3 text-muted-foreground">{AUTHOR.role}</p>
      <div className="mt-7 flex flex-wrap gap-3">
        <a className="odyssey-button odyssey-button-solid" href="#work">
          View my work
        </a>
        <a className="odyssey-button" href="#contact">
          Contact me
        </a>
        {onEnter && (
          <button type="button" className="odyssey-button" onClick={onEnter}>
            Enter the 3D world
          </button>
        )}
      </div>

      <h2 className={`mt-24 ${TITLE}`}>Who I am</h2>
      <p className="mt-5 max-w-2xl text-xl leading-relaxed">
        <AccentText text={ABOUT} phrases={ABOUT_KEYS} />
      </p>

      <h2 id="work" className={`mt-24 ${TITLE}`}>
        What I made
      </h2>
      {PROJECTS.map((project) => (
        <article key={project.id} className="mt-12 grid gap-6 md:grid-cols-2 md:gap-10">
          <img
            src={project.image}
            alt={project.imageAlt}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="aspect-video w-full rounded-md border border-border/60 object-cover"
          />
          <div className="flex flex-col gap-5">
            <div>
              <h3 className="font-display text-3xl leading-snug">{project.title}</h3>
              <p className="mt-2 text-lg leading-relaxed">{project.summary}</p>
            </div>
            <ProjectStory project={project} />
            <div className="flex flex-wrap gap-3">
              <a className="odyssey-button" href={projectLink(project.id)}>
                Open its own page
              </a>
              {project.link && (
                <a className="odyssey-button" href={project.link.href} target="_blank" rel="noreferrer">
                  {project.link.label}
                </a>
              )}
            </div>
          </div>
        </article>
      ))}

      <h2 className={`mt-24 ${TITLE}`}>How I work</h2>
      <div className="mt-6 grid gap-10 sm:grid-cols-2">
        {GROUPS.map((group) => (
          <div key={group.name}>
            <h3 className="text-xl" style={{ color: group.color }}>
              {group.name}
            </h3>
            <dl className="mt-3 space-y-3">
              {group.items.map((skill) => (
                <div key={skill.name}>
                  <dt>{skill.name}</dt>
                  <dd className="leading-relaxed text-muted-foreground">{skill.used}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>

      <h2 className={`mt-24 ${TITLE}`}>What I learned</h2>
      <p className="mt-4 max-w-2xl text-xl leading-relaxed">It started with doubts. A whole page of them:</p>
      <ul className="doubts">
        {TOLD.map(({ text, hand }) => (
          <li key={text} className={`hand-${hand}`}>
            {text}
          </li>
        ))}
        <li className="hand-own">it&rsquo;s ugly.</li>
      </ul>
      <p className="by-hand mt-8">i almost quit.</p>
      <p className="gold mt-4">I MADE IT ANYWAY</p>
      <p className="mt-3 text-lg">Drawn from my own handwriting. {AUTHOR.short}</p>
      <p className="mt-4 max-w-2xl text-xl leading-relaxed">
        Not every world worked. Every one taught me something.
      </p>
      <div className="mt-8 grid gap-10 md:grid-cols-3">
        {PROJECTS.map((project) => (
          <figure key={project.id}>
            <img
              src={project.early?.image ?? project.image}
              alt={project.early?.alt ?? project.imageAlt}
              loading="lazy"
              className="aspect-video w-full rounded-md object-cover"
            />
            <figcaption className="mt-3 leading-relaxed">
              <span className="text-muted-foreground">
                {project.title}, {project.early ? "first version" : "today"}
              </span>
              <br />
              {project.lesson}
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="mt-12 text-lg leading-relaxed">
        I dreamed it. I directed it.
        <br />
        AI helped me build it.
      </p>

      <section id="contact" className="mt-24 text-center">
        <h2 className={`${TITLE} text-balance`}>{INVITATION.title}</h2>
        <p className="mx-auto mt-5 max-w-xl leading-relaxed text-pretty">{INVITATION.body}</p>
        <MailButton />
        <a className="odyssey-button mt-4" href={AUTHOR.github} target="_blank" rel="noreferrer">
          GitHub
        </a>
        <p className="mt-6">{INVITATION.goodbye}</p>
      </section>
    </main>
  );
}
