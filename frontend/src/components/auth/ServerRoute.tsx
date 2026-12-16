import { Outlet } from 'react-router-dom';
import { needsServer } from '../../lib/api';
import ServerSetup from '../../pages/app/ServerSetup';

// Pages that need a media server. Signed in on the hosted site without one (a new account),
// show how to set it up instead of pages that can't load anything.
export default function ServerRoute() {
  return needsServer() ? <ServerSetup /> : <Outlet />;
}
