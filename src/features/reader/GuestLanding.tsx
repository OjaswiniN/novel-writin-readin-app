import type { Book } from '../../shared/types/domain';

export type LandingActions = {
  onWrite: () => void;
  onExplore: () => void;
  onAuth: (mode: 'login' | 'signup') => void;
};

export type GuestLandingProps = LandingActions & {
  books: Book[];
  onOpen: (id: string) => void;
};

// The public marketing landing is a web-only experience.
export function GuestLanding(_props: GuestLandingProps) { return null; }
export function GuestLandingDetails(_props: LandingActions) { return null; }
