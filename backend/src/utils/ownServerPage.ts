import fs from 'fs';

// Marks the web app as served by the media server itself rather than the hosted site.
// The app then always talks to the server it came from, so using it on this computer or
// the home network never goes out through the public address (frontend/src/lib/api.ts).
export const OWN_SERVER_TAG = '<meta name="cineora-server" content="own" />';

export const markOwnServer = (html: string) => html.replace(/<head>/i, match => `${match}${OWN_SERVER_TAG}`);

export const readOwnServerPage = (indexPath: string) => markOwnServer(fs.readFileSync(indexPath, 'utf8'));
