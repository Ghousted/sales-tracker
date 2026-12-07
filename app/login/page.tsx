import { login } from "@/app/actions";
import SubmitButton from "@/components/SubmitButton";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <div className="login-wrap">
      <form action={login} className="panel login-card">
        <h1>Sales Tracker</h1>
        <p>Enter the team password to continue.</p>
        {error === "1" && <div className="alert">That password is not correct.</div>}
        {error === "config" && (
          <div className="alert">
            The app is not set up yet. Add APP_PASSWORD and SESSION_SECRET in your Vercel project settings.
          </div>
        )}
        <label className="field">
          Password
          <input type="password" name="password" autoComplete="current-password" required autoFocus />
        </label>
        <div className="form-actions">
          <SubmitButton className="btn primary" style={{ width: "100%", justifyContent: "center" }}>
            Sign in
          </SubmitButton>
        </div>
      </form>
    </div>
  );
}
