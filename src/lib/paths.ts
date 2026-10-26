/** Base-aware internal links: the site may be served from a sub-path such as /RisoVerse/. */
export function href(path = ''): string {
  const base = import.meta.env.BASE_URL.replace(/\/+$/, '');
  const clean = path.replace(/^\/+/, '');
  return `${base}/${clean}`;
}

export const movieHref = (id: string): string => href(`movies/${id}/`);
