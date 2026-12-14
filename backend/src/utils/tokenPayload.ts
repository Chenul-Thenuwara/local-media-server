// Login tokens come in two payload shapes:
//   { id }            — issued by this backend (and by the Vercel functions from now on)
//   { user: { id } }  — issued by older Vercel serverless functions (frontend/api/auth/*)
// Both must be accepted so a user who logged in through Vercel can reach the
// desktop backend over the tunnel with the same token.
export interface TokenPayload {
  id?: string;
  user?: { id?: string };
}

export const getUserIdFromPayload = (payload: unknown): string | undefined => {
  if (!payload || typeof payload !== 'object') return undefined;
  const p = payload as TokenPayload;
  const id = p.id ?? p.user?.id;
  return typeof id === 'string' && id.length > 0 ? id : undefined;
};
