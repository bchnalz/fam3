import type { VisiblePerson } from "@/domain/privacy";
import { initials } from "@/lib/people";

export function Avatar({ person, linked, className = "" }: { person: VisiblePerson; linked?: boolean; className?: string }) {
  const cls = ["av", person.isDeceased && "dead", linked && "lk", className].filter(Boolean).join(" ");
  return (
    <span className={cls} aria-hidden="true">
      {person.photoUrl ? (
        // biome-ignore lint/performance/noImgElement: user photos come from Blob or data URLs; next/image adds nothing for 72px avatars
        <img src={person.photoUrl} alt="" loading="lazy" decoding="async" />
      ) : (
        initials(person)
      )}
    </span>
  );
}
