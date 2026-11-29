"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../../lib/auth";
import FormField from "../../components/FormField";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { login } = useAuth();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json() as { accessToken?: string; refreshToken?: string; error?: { message?: string } };
      if (!response.ok) throw new Error(data.error?.message || "Unable to sign in");
      if (!data.accessToken) throw new Error("The sign-in response was incomplete");
      login(data.accessToken, data.refreshToken);
      router.replace("/dashboard");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to sign in");
    } finally {
      setLoading(false);
    }
  };

  return <main className="authPage">
    <section className="authCard" aria-labelledby="login-heading">
      <span className="brandMark">W</span>
      <p className="eyebrow">WorkSphere</p>
      <h1 id="login-heading">Sign in</h1>
      <p className="authHint">Use the seeded demo owner account.</p>
      <form onSubmit={submit}>
        <FormField id="email" label="Email">
          <input id="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
        </FormField>
        <FormField id="password" label="Password">
          <input id="password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" minLength={8} required />
        </FormField>
        {error && <p className="formError" role="alert">{error}</p>}
        <button className="primary" type="submit" disabled={loading} aria-busy={loading}>{loading ? "Signing in..." : "Sign in"}</button>
      </form>
    </section>
  </main>;
}
