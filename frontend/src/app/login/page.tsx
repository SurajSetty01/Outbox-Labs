'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/context/AuthProvider';
import { useToast } from '@/components/ui/Toast';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';
import { GoogleIcon, AlertIcon } from '@/components/ui/Icons';

const OAUTH_ERRORS: Record<string, string> = {
  state_mismatch: 'That sign-in link expired. Please try again.',
  missing_code: 'Google did not return an authorisation code.',
  google_auth_failed: 'Google sign-in failed. Please try again.',
  access_denied: 'Google sign-in was cancelled.',
};

export default function LoginPage() {
  return (
    <Suspense fallback={<CentredSpinner />}>
      <LoginScreen />
    </Suspense>
  );
}

function CentredSpinner() {
  return (
    <div className="flex h-screen items-center justify-center">
      <Spinner size={26} className="text-brand" />
    </div>
  );
}

function LoginScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const { user, loading: sessionLoading, login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleEnabled, setGoogleEnabled] = useState(true);

  const returnTo = params.get('returnTo') ?? '/';

  useEffect(() => {
    if (!sessionLoading && user) router.replace(returnTo);
  }, [sessionLoading, user, router, returnTo]);

  useEffect(() => {
    const code = params.get('error');
    if (code) {
      const message = OAUTH_ERRORS[code] ?? 'Sign-in failed. Please try again.';
      setError(message);
      toast.error(message);
      router.replace('/login');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  useEffect(() => {
    api
      .authConfig()
      .then((c) => setGoogleEnabled(c.googleEnabled))
      .catch(() => setGoogleEnabled(false));
  }, []);

  const onGoogleClick = (e: React.MouseEvent) => {
    if (googleEnabled) return;
    e.preventDefault();
    const message =
      'Google sign-in is not configured on the server. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (see MANUAL.md), or sign in with email below.';
    setError(message);
    toast.error(message);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim()) return setError('Enter your email address.');
    if (password.length < 8) return setError('Password must be at least 8 characters.');

    setSubmitting(true);
    try {
      await login(email, password, true);
      toast.success('Signed in');
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : 'Something went wrong. Please try again.';
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  if (sessionLoading) return <CentredSpinner />;

  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-4 py-10">
      <div className="w-full max-w-[569px] rounded-card border border-hairline-soft px-[17px] pb-[54px] pt-[71px] sm:px-[67px]">
        <h1 className="text-center text-40 font-bold leading-[44px] tracking-[-0.02em] text-ink">
          Login
        </h1>

        <a
          href={api.googleLoginUrl(returnTo)}
          onClick={onGoogleClick}
          className="mt-[30px] flex h-btn-google w-full items-center justify-center gap-3 rounded-field bg-brand-tint text-17 text-ink transition-colors hover:bg-[#d9f0e3]"
        >
          <GoogleIcon size={19} />
          Login with Google
        </a>

        <div className="my-[28px] flex items-center gap-4">
          <span className="h-px flex-1 bg-hairline" />
          <span className="whitespace-nowrap text-15 tracking-[0.02em] text-muted-3">
            or sign up through email
          </span>
          <span className="h-px flex-1 bg-hairline" />
        </div>

        <form onSubmit={onSubmit} noValidate>
          <Input
            type="email"
            name="email"
            autoComplete="email"
            placeholder="Email ID"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            invalid={Boolean(error) && !email.trim()}
          />

          <div className="h-3.5" />

          <Input
            type="password"
            name="password"
            autoComplete="current-password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            invalid={Boolean(error) && password.length < 8}
          />

          {error ? (
            <p
              role="alert"
              className="mt-3 flex items-start gap-2 text-13 leading-[18px] text-[#D14C1A]"
            >
              <AlertIcon size={15} className="mt-px shrink-0" />
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="mt-[33px] flex h-btn-lg w-full items-center justify-center gap-2 rounded-field bg-brand text-17 font-medium text-white transition-colors hover:bg-brand-hover disabled:bg-brand/60"
          >
            {submitting ? <Spinner size={18} /> : null}
            Login
          </button>
        </form>
      </div>
    </main>
  );
}
