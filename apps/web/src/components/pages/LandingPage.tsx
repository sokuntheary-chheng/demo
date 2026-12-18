import AuthDialog from '../auth/AuthDialog';
import { AuthModalProvider, type AuthMode } from '../auth/AuthModalContext';
import LandingView from './LandingView';
import PublicHeader from './PublicHeader';

/** The public landing page. /login and /register render it too, with the sign-in popup already open. */
export default function LandingPage({ initialAuth = null, next }: { initialAuth?: AuthMode | null; next?: string }) {
  return (
    <AuthModalProvider initial={initialAuth} next={next}>
      <PublicHeader sections />
      <div aria-hidden className="h-16" />
      <LandingView />
      <AuthDialog />
    </AuthModalProvider>
  );
}
