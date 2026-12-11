type Kind = "linkedin" | "github" | "link";

/** 링크의 주소를 보고 어느 서비스인지. 주소가 아니면 그냥 링크로 본다. */
export function linkKind(text: string): Kind {
  try {
    const host = new URL(text.includes("://") ? text : `https://${text}`).hostname;
    const is = (domain: string) => host === domain || host.endsWith(`.${domain}`);
    if (is("linkedin.com")) return "linkedin";
    if (is("github.com")) return "github";
  } catch {
    // 아직 다 적지 않은 주소
  }
  return "link";
}

export const LINK_NAME: Record<Kind, string> = {
  linkedin: "링크드인 프로필",
  github: "깃허브",
  link: "링크",
};

export function LinkIcon({ kind, size = 18 }: { kind: Kind; size?: number }) {
  if (kind === "link") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="text-muted flex-none"
      >
        <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
        <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
      </svg>
    );
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      // 두 회사 로고의 정해진 색이다
      fill={kind === "linkedin" ? "#0A66C2" : "#181717"}
      aria-hidden="true"
      className="flex-none"
    >
      <path d={kind === "linkedin" ? LINKEDIN : GITHUB} />
    </svg>
  );
}

/** 선배가 공개한 링크들. 바깥 사이트를 새 창으로 연다. */
export function ProfileLinks({ links }: { links: string[] }) {
  if (links.length === 0) return null;
  return (
    <ul className="mt-0.5 flex gap-2">
      {links.map((url) => {
        const kind = linkKind(url);
        return (
          <li key={url}>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              aria-label={`${kind === "link" ? new URL(url).hostname : LINK_NAME[kind]} (새 창)`}
              className="bg-surface relative flex size-8 items-center justify-center rounded-full transition-opacity duration-150 after:absolute after:-inset-x-1 after:-inset-y-1.5 active:opacity-60"
            >
              <LinkIcon kind={kind} size={15} />
            </a>
          </li>
        );
      })}
    </ul>
  );
}

const LINKEDIN =
  "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z";
const GITHUB =
  "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12";
