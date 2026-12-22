import { ABOUT, ABOUT_KEYS, AUTHOR, CRAFT, INVITATION, PROJECTS } from "./content";
import { MailButton } from "./MailButton";
import { AccentText } from "./Typewriter";

/** The same content without 3D: for reduced motion, old devices, or when the world fails to load. */
export function SimplePage({ onEnter }: { onEnter?: (() => void) | undefined }) {
  return (
    <main className="mx-auto max-w-5xl px-6 py-16 md:py-24">
      <h1 className="font-display text-[clamp(2.75rem,12vw,6rem)] leading-[1.05]">
        The Digital Odyssey
      </h1>
      <p className="mt-5 font-rounded text-lg leading-relaxed">
        {AUTHOR.name}, {AUTHOR.role}
      </p>
      <p className="mt-5 max-w-xl font-rounded text-lg leading-[1.75]">
        <AccentText text={ABOUT} phrases={ABOUT_KEYS} />
      </p>
      {onEnter && (
        <button type="button" className="odyssey-button mt-7" onClick={onEnter}>
          Enter the 3D world
        </button>
      )}

      <h2 className="mt-24 font-display text-4xl">Projects</h2>
      {PROJECTS.map((project) => (
        <article key={project.id} className="mt-10 grid gap-6 md:grid-cols-2 md:gap-10">
          <img
            src={project.image}
            alt={project.imageAlt}
            loading="lazy"
            className="aspect-4/3 w-full object-cover"
          />
          <div>
            <h3 className="font-rounded text-2xl leading-snug">{project.title}</h3>
            <p className="mt-1 text-primary">{project.status}</p>
            {project.detail.map((text) => (
              <p key={text} className="mt-4 leading-relaxed">
                {text}
              </p>
            ))}
            {project.link && (
              <a
                className="odyssey-button mt-5"
                href={project.link.href}
                target="_blank"
                rel="noreferrer"
              >
                {project.link.label}
              </a>
            )}
          </div>
        </article>
      ))}

      <h2 className="mt-24 font-display text-4xl">Skills and tools</h2>
      <div className="mt-6 grid gap-8 sm:grid-cols-2">
        {CRAFT.map((group) => (
          <div key={group.name}>
            <h3 className="font-rounded text-lg text-primary">{group.name}</h3>
            <p className="mt-2 leading-relaxed">{group.items.map((item) => item.name).join(", ")}</p>
          </div>
        ))}
      </div>

      <section className="mt-24 text-center">
        <h2 className="font-rounded text-3xl leading-tight text-balance md:text-4xl">
          {INVITATION.title}
        </h2>
        <p className="mx-auto mt-5 max-w-xl leading-relaxed text-pretty">{INVITATION.body}</p>
        <MailButton />
        <a className="odyssey-button mt-4" href={AUTHOR.github} target="_blank" rel="noreferrer">
          GitHub
        </a>
        <p className="mt-6 text-muted-foreground">{INVITATION.goodbye}</p>
      </section>
    </main>
  );
}
