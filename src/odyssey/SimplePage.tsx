import { ABOUT, AUTHOR, CRAFT, PROJECTS, writeToAuthor } from "./content";

/** The same content without 3D: for reduced motion, old devices, or when the world fails to load. */
export function SimplePage({ onEnter }: { onEnter?: (() => void) | undefined }) {
  return (
    <main className="mx-auto max-w-5xl px-6 py-16 md:py-24">
      <h1 className="font-display text-6xl leading-none md:text-8xl">The Digital Odyssey</h1>
      <p className="mt-5 text-lg">
        {AUTHOR.name}, {AUTHOR.role}
      </p>
      <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground">{ABOUT}</p>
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
            <h3 className="font-display text-3xl leading-tight">{project.title}</h3>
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
            <h3 className="text-primary">{group.name}</h3>
            <p className="mt-2 leading-relaxed">{group.items.join(", ")}</p>
          </div>
        ))}
      </div>

      <h2 className="mt-24 font-display text-4xl">Contact</h2>
      <div className="mt-6 flex flex-wrap gap-3">
        <button
          type="button"
          className="odyssey-button odyssey-button-solid"
          onClick={writeToAuthor}
        >
          Send a message
        </button>
        <a className="odyssey-button" href={AUTHOR.github} target="_blank" rel="noreferrer">
          GitHub
        </a>
      </div>
    </main>
  );
}
