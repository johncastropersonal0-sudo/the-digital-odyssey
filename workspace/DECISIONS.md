# Decisions and Durable Preferences

This is a living log of decisions that should shape future work. Project-specific requirements belong in that project's README as well.

## Creative direction

- Prefer distinctive, carefully art-directed work over generic templates.
- Avoid visuals and copy that feel obviously AI-generated, repetitive, or overly polished in a lifeless way.
- When reviewing a design, be candid and specific. Do not call something excellent if it does not meet the brief.
- Preserve the user's original concept and references; do not silently replace them with a different idea.
- For immersive projects, prioritise actual interaction and environmental depth—not a static 3D background pretending to be an experience.

## Workflow

- The user prefers visual website-building workflows when a full manual VS Code workflow becomes stressful; Lovable has been used for the Digital Odyssey.
- Keep instructions practical and step-by-step when the user is working in a visual editor.
- Do not assume that a preview is absent simply because it is not visible in the assistant's current view; ask for or inspect the actual supplied preview when needed.
- Keep project decisions and rejected approaches in the archive so the same failed direction is not proposed repeatedly.

## Repository rules

- This repository is connected to Lovable. Avoid force-pushing, rebasing, amending, or squashing already-published commits.
- Do not edit Lovable-managed database migrations, generated files, or secrets by hand.
- Never store API keys, passwords, tokens, or private credentials in the repository.
- Keep project documentation in `workspace/` and application code in the existing app structure unless a deliberate architecture change is agreed.

## Accuracy

- These notes are summaries of available context, not verbatim chat logs.
- Distinguish confirmed requirements from ideas, experiments, and unverified recollections.
- Do not revive a preference the user explicitly asked to forget.
