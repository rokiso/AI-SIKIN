interface PageHeadingProps {
  eyebrow: string;
  title: string;
  description: string;
}

export function PageHeading({ eyebrow, title, description }: PageHeadingProps) {
  return (
    <header aria-label={eyebrow} className="mb-6 space-y-3 break-keep">
      <h1 className="text-2xl font-bold leading-snug tracking-tight text-neutral-900">{title}</h1>
      <p className="text-sm leading-relaxed text-neutral-600">{description}</p>
    </header>
  );
}
