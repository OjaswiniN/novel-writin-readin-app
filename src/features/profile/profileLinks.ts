import { normalizeProfileLink } from '../../shared/types/domain';

export const socialPlatforms = ['wattpad', 'instagram'] as const;
export type SocialPlatform = (typeof socialPlatforms)[number];

export const platformLabels = { wattpad: 'Wattpad', instagram: 'Instagram', link: 'Website' } as const;

const usernamePatterns = {
  wattpad: /^[a-z0-9_-]+$/i,
  instagram: /^(?!\.{1,2}$)[a-z0-9._]+$/i,
};

export function socialProfileUrl(platform: SocialPlatform, value: string) {
  const username = value.trim().replace(/^@/, '');
  if (!usernamePatterns[platform].test(username)) return null;
  return platform === 'wattpad'
    ? `https://www.wattpad.com/user/${username}`
    : `https://www.instagram.com/${username}/`;
}

export function describeProfileLink(link: string): { platform: keyof typeof platformLabels; label: string } {
  const normalized = normalizeProfileLink(link);
  if (!normalized) return { platform: 'link', label: link };
  const url = new URL(normalized);
  const host = url.hostname.replace(/^www\./, '');
  const path = url.pathname.split('/').filter(Boolean);

  if (host === 'wattpad.com' && path[0] === 'user' && path.length === 2 && socialProfileUrl('wattpad', path[1] ?? '')) {
    return { platform: 'wattpad', label: `@${path[1]}` };
  }
  if (host === 'instagram.com' && path.length === 1 && socialProfileUrl('instagram', path[0] ?? '')) {
    return { platform: 'instagram', label: `@${path[0]}` };
  }
  return { platform: 'link', label: `${host}${url.pathname === '/' ? '' : url.pathname}` };
}

export function separateProfileLinks(links: string[]) {
  const handles = { wattpad: '', instagram: '' };
  const additional: string[] = [];
  for (const link of links) {
    const { platform, label } = describeProfileLink(link);
    if (platform !== 'link' && !handles[platform]) {
      handles[platform] = label.slice(1);
    } else {
      additional.push(link);
    }
  }
  return { handles, additional };
}
