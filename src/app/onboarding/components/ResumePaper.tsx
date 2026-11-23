import React from 'react';
import type { ResumeDocument } from '@/lib/resumeImprovement';

function Mark({
  id,
  changed,
  children,
}: {
  id: string;
  changed?: Set<string>;
  children: React.ReactNode;
}) {
  if (!changed?.has(id)) return <>{children}</>;
  return <span className="box-decoration-clone rounded-sm bg-emerald-100 px-0.5">{children}</span>;
}

function Heading({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mt-5 mb-2 border-b border-neutral-300 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-700">
      {children}
    </h3>
  );
}

/** A printed-page preview of a resume. It stays light in dark mode, like the PDF it becomes. */
export default function ResumePaper({
  doc,
  changed,
}: {
  doc: ResumeDocument;
  /** Parts to highlight as changed: headline, summary, skills, highlight-<n>. */
  changed?: Set<string>;
}) {
  return (
    <article className="min-h-full rounded-md bg-white px-7 py-8 font-serif text-[12.5px] leading-relaxed text-neutral-800 shadow-sm ring-1 ring-black/5 sm:px-9">
      <h2 className="text-2xl font-bold text-neutral-900">{doc.name}</h2>
      {doc.headline && (
        <p className="mt-0.5 text-sm text-neutral-700">
          <Mark id="headline" changed={changed}>
            {doc.headline}
          </Mark>
        </p>
      )}
      {doc.contact.length > 0 && (
        <p className="mt-1 break-words text-[11px] text-neutral-500">{doc.contact.join(' · ')}</p>
      )}

      {doc.summary && (
        <>
          <Heading>Summary</Heading>
          <p>
            <Mark id="summary" changed={changed}>
              {doc.summary}
            </Mark>
          </p>
        </>
      )}

      {doc.highlights.length > 0 && (
        <>
          <Heading>Experience</Heading>
          <ul className="list-disc space-y-1 pl-5">
            {doc.highlights.map((line, index) => (
              <li key={index}>
                <Mark id={`highlight-${index}`} changed={changed}>
                  {line}
                </Mark>
              </li>
            ))}
          </ul>
        </>
      )}

      {doc.skills.length > 0 && (
        <>
          <Heading>Skills</Heading>
          <p>
            <Mark id="skills" changed={changed}>
              {doc.skills.join(', ')}
            </Mark>
          </p>
        </>
      )}

      {doc.education.length > 0 && (
        <>
          <Heading>Education</Heading>
          {doc.education.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </>
      )}
    </article>
  );
}
