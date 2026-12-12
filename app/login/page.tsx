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
        <h1>
          Sales <em>Tracker</em>
        </h1>
        <p>Enter the team password to continue.</p>
        {error === "1" && (
          <div className="alert" role="alert">
            That password is not correct.
          </div>
        )}
        {error === "config" && (
          <div className="alert" role="alert">
            The app is not set up yet. Add APP_PASSWORD and SESSION_SECRET in your Vercel project settings.
          </div>
        )}
        <label className="field">
          Password
          <input type="password" name="password" autoComplete="current-password" required autoFocus />
        </label>
        <div className="form-actions">
          <SubmitButton pendingText="Signing in...">Sign in</SubmitButton>
        </div>
      </form>
    </main>
  );
}
