import { login } from "@/app/actions";
import SubmitButton from "@/components/SubmitButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <main className="login-wrap">
      <form action={login} className="login-card">
        <span className="brand-mark" aria-hidden="true">
          S
        </span>
        <h1>Sales Tracker</h1>
        <p>Sign in with an approved email.</p>
        {error === "1" && (
          <div className="alert" role="alert">
            That email or password is not correct.
          </div>
        )}
        {error === "config" && (
          <div className="alert" role="alert">
            The app is not set up yet. Add SESSION_SECRET in your Vercel project settings.
          </div>
        )}
        <label className="field">
          Email
          <input type="email" name="email" autoComplete="username" required autoFocus />
        </label>
        <label className="field">
          Password
          <input type="password" name="password" autoComplete="current-password" required />
        </label>
        <div className="form-actions">
          <SubmitButton pendingText="Signing in...">Sign in</SubmitButton>
        </div>
      </form>
    </main>
  );
}
