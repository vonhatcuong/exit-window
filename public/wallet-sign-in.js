let sdk;

export async function createWatchAuth(config) {
  sdk ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/supabase.js';
    script.onload = () => resolve(window.supabase);
    script.onerror = () => {
      sdk = undefined;
      script.remove();
      reject(new Error('Could not load Solana sign-in. Try again.'));
    };
    document.head.append(script);
  });
  const { createClient } = await sdk;
  return createClient(config.url, config.publishableKey, {
    auth: { detectSessionInUrl: false },
  }).auth;
}

export async function signInWithSolana(auth) {
  const wallet = window.phantom?.solana ?? window.solana;
  if (!wallet) throw new Error('Open this page in a browser with a Solana wallet such as Phantom.');
  let signer = wallet;
  if (typeof wallet.signIn !== 'function') {
    if (typeof wallet.connect !== 'function' || typeof wallet.signMessage !== 'function') {
      throw new Error('This wallet does not support Solana message signing.');
    }
    const { publicKey } = await wallet.connect();
    signer = {
      publicKey,
      async signMessage(bytes) {
        const result = await wallet.signMessage(bytes, 'utf8');
        return result.signature ?? result;
      },
    };
  }
  const { data, error } = await auth.signInWithWeb3({
    chain: 'solana',
    wallet: signer,
    statement: 'Sign in to Exit Window to manage your watches.',
    options: { url: new URL(location.pathname, location.origin).href },
  });
  if (error || !data.session) throw new Error(error?.message ?? 'Solana sign-in did not return a session.');
  return data.session;
}
