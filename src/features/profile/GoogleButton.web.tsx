import { useEffect, useRef, useState } from 'react';
import { Button } from '../../shared/design/Controls';
type Identity = {
  initialize: (o: { client_id: string; callback: (data: { credential: string }) => void }) => void;
  renderButton: (node: HTMLElement, opts: object) => void;
};
export function GoogleButton({
  onToken,
  onError,
}: {
  onToken: (token: string) => void;
  onError: (message: string) => void;
}) {
  const [requested, setRequested] = useState(!!process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID);
  const target = useRef<HTMLDivElement>(null);
  const client = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID;
  useEffect(() => {
    if (!requested || !client) return;
    let script = document.querySelector<HTMLScriptElement>('#wrivo-google');
    const load = () => {
      const identity = (window as Window & { google?: { accounts: { id: Identity } } }).google?.accounts.id;
      if (!target.current || !identity) return;
      identity.initialize({ client_id: client, callback: (data) => onToken(data.credential) });
      identity.renderButton(target.current, {
        type: 'standard',
        text: 'continue_with',
        shape: 'pill',
        size: 'large',
      });
    };
    const fail = () => {
      onError('Google could not load. Check your connection.');
      script?.remove();
      setRequested(false);
    };
    if (!script) {
      script = document.createElement('script');
      script.id = 'wrivo-google';
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', load);
    script.addEventListener('error', fail);
    load();
    return () => {
      script?.removeEventListener('load', load);
      script?.removeEventListener('error', fail);
    };
  }, [requested, client]);
  return requested ? (
    <div ref={target} />
  ) : (
    <Button
      secondary
      label="Continue with Google"
      onPress={() =>
        client ? setRequested(true) : onError('Google sign-in is not configured on this server yet.')
      }
    />
  );
}
