import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Save,
  ShieldCheck,
  Sprout,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types';
import { PageHeader, SectionCard, StatusBadge } from '../components/ui';

export const AuthPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    user,
    emailStatus,
    refreshEmailStatus,
    loginWithPassword,
    registerAccount,
    requestEmailOtp,
    verifyEmailOtp,
    updateProfile,
    logout,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'signup' | 'email_otp' | 'profile'>(user ? 'profile' : 'login');
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPwd, setShowPwd] = useState(false);

  // Login (Email or Mobile + Password)
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Create Account (Instant real email + password, or OTP-verified when SMTP active)
  const [reg, setReg] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    otp: '',
    role: 'farmer' as UserRole,
    village: 'Malihabad',
    district: 'Lucknow',
    state: 'Uttar Pradesh',
    ownershipType: 'Owned' as 'Owned' | 'Leased' | 'Shared / Batai',
    kisanId: '',
  });
  const [regOtpSent, setRegOtpSent] = useState(false);

  // Real Email OTP Login
  const [loginEmail, setLoginEmail] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpInput, setOtpInput] = useState('');

  // Editable Profile
  const [prof, setProf] = useState({
    name: user?.name || '',
    email: user?.email || '',
    village: user?.village || '',
    district: user?.district || '',
    state: user?.state || '',
    ownershipType: (user?.ownershipType || 'Owned') as 'Owned' | 'Leased' | 'Shared / Batai',
    kisanId: user?.kisanId || '',
  });

  useEffect(() => {
    refreshEmailStatus();
  }, []);

  useEffect(() => {
    if (user) {
      setProf({
        name: user.name,
        email: user.email,
        village: user.village,
        district: user.district,
        state: user.state,
        ownershipType: user.ownershipType,
        kisanId: user.kisanId,
      });
      setMode('profile');
    }
  }, [user]);

  const smtpOk = emailStatus?.smtpConfigured ?? false;

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    if (!identifier.trim() || !password) {
      setErr('Please enter your email address (or mobile number) and password.');
      return;
    }
    setBusy(true);
    try {
      await loginWithPassword(identifier.trim().toLowerCase(), password);
      setMsg('Signed in successfully! Redirecting to your profile…');
    } catch (ex) {
      setErr((ex as Error).message || 'Incorrect email or password.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendSignupOtp = async () => {
    setErr(null);
    setMsg(null);
    setBusy(true);
    try {
      const r = await requestEmailOtp(reg.email.trim().toLowerCase(), 'signup');
      setRegOtpSent(true);
      setMsg(r.message || `6-digit OTP sent to ${reg.email}. Check your Inbox or Spam folder.`);
    } catch (ex) {
      setErr((ex as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    if (reg.name.trim().length < 2) {
      setErr('Please enter your full name.');
      return;
    }
    if (!reg.email.trim().includes('@')) {
      setErr('Please enter a valid real email address.');
      return;
    }
    if (reg.password.length < 6) {
      setErr('Password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    try {
      const cleanPhone = reg.phone.replace(/\D/g, '').slice(-10);
      await registerAccount({
        ...reg,
        name: reg.name.trim(),
        email: reg.email.trim().toLowerCase(),
        phone: cleanPhone || undefined,
        otp: smtpOk ? reg.otp.trim() : undefined,
      });
      setMsg('Welcome! Your account is created and signed in.');
    } catch (ex) {
      setErr((ex as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSendLoginOtp = async () => {
    setErr(null);
    setMsg(null);
    setBusy(true);
    try {
      const r = await requestEmailOtp(loginEmail.trim().toLowerCase(), 'login');
      setOtpSent(true);
      setOtpInput('');
      setMsg(r.message || `6-digit OTP sent to ${loginEmail}. Check Inbox / Spam.`);
    } catch (ex) {
      setErr((ex as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    setBusy(true);
    try {
      await verifyEmailOtp({ email: loginEmail.trim().toLowerCase(), otp: otpInput.trim() });
      setMsg('Email OTP verified! Signed in successfully.');
    } catch (ex) {
      setErr((ex as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    setBusy(true);
    try {
      await updateProfile(prof);
      setMsg('Profile updated successfully!');
    } catch (ex) {
      setErr((ex as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setOtpSent(false);
    setOtpInput('');
    setPassword('');
    setMode('login');
    setMsg('Logged out securely.');
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <PageHeader
        moduleCode="Farmer Account · Module A"
        title="Farmer Login, Registration & Profile"
        subtitle="Access your farm plots, GPS boundaries, Soil Health Cards, crop plans, ledger & saved reports from one secure account."
        actions={
          !user ? (
            <div className="flex rounded-xl bg-white p-1 border border-[#DCE4DC] shadow-sm">
              {[
                { id: 'login', label: 'Sign In' },
                { id: 'signup', label: 'Create Account' },
                { id: 'email_otp', label: 'Email OTP' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    setErr(null);
                    setMsg(null);
                    setMode(t.id as typeof mode);
                  }}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                    mode === t.id ? 'bg-[#0A2F1F] text-white' : 'text-[#46574E] hover:bg-[#ECF1EC]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          ) : (
            <button onClick={handleLogout} className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 px-3.5 py-2 text-xs font-bold text-red-700">
              <LogOut className="h-3.5 w-3.5" /> Sign Out
            </button>
          )
        }
      />

      {err && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-bold text-red-700 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" /> <span>{err}</span>
        </div>
      )}
      {msg && (
        <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-3 text-xs font-bold text-[#065F46] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> <span>{msg}</span>
        </div>
      )}

      {/* SIGN IN & EMAIL OTP */}
      {(mode === 'login' || mode === 'email_otp') && !user && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
          {/* Left Visual Brand Card */}
          <div className="md:col-span-5 rounded-2xl bg-gradient-to-br from-[#0A2F1F] via-[#0F472F] to-[#059669] text-white p-6 flex flex-col justify-between shadow-lg">
            <div>
              <div className="h-11 w-11 rounded-2xl bg-white/15 flex items-center justify-center mb-4">
                <Sprout className="h-6 w-6 text-[#FCD34D]" />
              </div>
              <h2 className="text-2xl font-extrabold leading-tight">Annadata · AGRI-NEXUS AI</h2>
              <p className="text-xs text-emerald-100 mt-2 leading-relaxed">
                Your complete digital farming companion — manage multiple plots, Soil Health Cards, crop plans, weather alerts, disease scans, mandi prices &amp; exports.
              </p>
              <div className="mt-5 rounded-xl bg-black/25 border border-white/10 p-3.5 text-[11px] space-y-1">
                <div className="font-bold text-[#FCD34D]">Quick Demo Account:</div>
                <div>Email: <code className="font-mono">ramesh.verma@annadata.in</code></div>
                <div>Password: <code className="font-mono">Farmer@123</code></div>
              </div>
            </div>
            <div className="text-[11px] text-emerald-100/90 pt-4 mt-4 border-t border-white/15 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#FCD34D]" /> Salted PBKDF2-SHA256 Security
            </div>
          </div>

          {/* Right Form Card */}
          <SectionCard
            title={mode === 'login' ? 'Sign In to Your Account' : 'Sign In with Email OTP'}
            subtitle={mode === 'login' ? 'Use your registered email ID or 10-digit mobile number' : 'Receive a one-time 6-digit code in your email inbox'}
            right={mode === 'login' ? <Lock className="h-5 w-5 text-[#0A2F1F]" /> : <Mail className="h-5 w-5 text-[#0A2F1F]" />}
            className="md:col-span-7 flex flex-col justify-center"
          >
            {mode === 'login' ? (
              <form onSubmit={handlePasswordLogin} className="space-y-4 text-xs">
                <div>
                  <label className="font-bold text-[#3F5146]">Email Address or Mobile Number</label>
                  <input
                    required
                    type="text"
                    placeholder="name@gmail.com or 98XXXXXXXX"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D4DCD2] bg-[#F8FAF7] px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-[#059669]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#3F5146]">Password</label>
                  <div className="relative mt-1">
                    <input
                      required
                      type={showPwd ? 'text' : 'password'}
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-xl border border-[#D4DCD2] bg-[#F8FAF7] pl-3.5 pr-10 py-2.5 text-sm font-semibold outline-none focus:border-[#059669]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5B6D62] hover:text-[#0A2F1F]"
                      aria-label="Toggle password visibility"
                    >
                      {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <button disabled={busy} type="submit" className="w-full rounded-xl bg-[#0A2F1F] hover:bg-[#0F472F] disabled:opacity-50 py-3 text-sm font-bold text-white shadow">
                  {busy ? 'Signing in…' : 'Sign In'}
                </button>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIdentifier('ramesh.verma@annadata.in');
                      setPassword('Farmer@123');
                      setErr(null);
                    }}
                    className="rounded-xl border border-[#059669] bg-[#ECFDF5] hover:bg-[#D1FAE5] py-2 font-bold text-[#065F46]"
                  >
                    Use Demo Account
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setErr(null);
                      setMsg(null);
                      setMode('signup');
                    }}
                    className="rounded-xl border border-[#DCE4DC] bg-white hover:bg-[#F4F7F4] py-2 font-bold text-[#0A2F1F]"
                  >
                    New Farmer? Create Account
                  </button>
                </div>
              </form>
            ) : smtpOk ? (
              <form onSubmit={handleVerifyLoginOtp} className="space-y-4 text-xs">
                <div>
                  <label className="font-bold text-[#3F5146]">Registered Email Address</label>
                  <div className="flex flex-col sm:flex-row gap-2 mt-1">
                    <input
                      required
                      type="email"
                      placeholder="yourname@gmail.com"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      className="flex-1 rounded-xl border border-[#D4DCD2] bg-[#F8FAF7] px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-[#059669]"
                    />
                    <button
                      type="button"
                      disabled={busy || !loginEmail.includes('@')}
                      onClick={handleSendLoginOtp}
                      className="rounded-xl bg-[#D97706] hover:bg-[#B45309] disabled:opacity-40 px-4 py-2.5 font-bold text-white whitespace-nowrap"
                    >
                      {otpSent ? 'Resend OTP' : 'Send OTP'}
                    </button>
                  </div>
                </div>
                {otpSent && (
                  <div>
                    <label className="font-bold text-[#3F5146] flex items-center gap-1">
                      <KeyRound className="h-3.5 w-3.5" /> Enter 6-Digit Code from Email
                    </label>
                    <input
                      required
                      type="text"
                      maxLength={6}
                      placeholder="000000"
                      value={otpInput}
                      onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                      className="mt-1 w-full rounded-xl border border-[#10B981] bg-white px-3.5 py-2.5 text-lg font-extrabold tracking-[0.35em] text-center tabular-nums"
                    />
                  </div>
                )}
                <button disabled={busy || !otpSent || otpInput.length !== 6} type="submit" className="w-full rounded-xl bg-[#0A2F1F] hover:bg-[#0F472F] disabled:opacity-40 py-3 text-sm font-bold text-white shadow">
                  {busy ? 'Verifying…' : 'Verify & Sign In'}
                </button>
              </form>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="rounded-xl bg-[#F4F7F4] border border-[#DCE4DC] p-4 space-y-2">
                  <div className="font-extrabold text-[#0A2F1F] text-sm">Email OTP Sending Is Not Activated Yet</div>
                  <p className="text-[#46574E] leading-relaxed">
                    To protect security, fake/demo OTPs are disabled. Sign in right now using <strong>Email + Password</strong> (takes 2 seconds!), or ask your admin to add a Gmail App Password to enable live inbox OTP delivery.
                  </p>
                  <button
                    type="button"
                    onClick={() => setMode('login')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A2F1F] hover:bg-[#0F472F] px-4 py-2.5 font-bold text-white"
                  >
                    Continue with Email &amp; Password <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <details className="rounded-xl border border-[#E7ECE5] bg-white p-3">
                  <summary className="cursor-pointer font-bold text-[#059669]">Admin: Enable Real Gmail Inbox OTP</summary>
                  <div className="mt-2 space-y-1.5 text-[11px] text-[#46574E]">
                    <div>1. Create a 16-char Google App Password at <code>myaccount.google.com/apppasswords</code>.</div>
                    <div>2. Paste your Gmail &amp; App Password into <code>backend/.env</code> (no restart needed).</div>
                    <button
                      type="button"
                      onClick={refreshEmailStatus}
                      className="mt-1 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-1 font-bold text-[#065F46]"
                    >
                      Re-check Connection
                    </button>
                  </div>
                </details>
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {/* CREATE ACCOUNT */}
      {mode === 'signup' && !user && (
        <SectionCard
          title="Create Your Farmer Account"
          subtitle={smtpOk ? 'Enter your details and verify your email inbox with a 6-digit OTP' : 'Sign up with your real email address and password — instant access to your farm dashboard'}
        >
          <form onSubmit={handleRegister} className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="font-bold text-[#3F5146]">Full Name *</label>
              <input required placeholder="e.g., Pranshu Shukla" value={reg.name} onChange={(e) => setReg({ ...reg, name: e.target.value })} className="mt-1 w-full rounded-xl border border-[#D4DCD2] bg-[#F8FAF7] px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-[#059669]" />
            </div>
            <div>
              <label className="font-bold text-[#3F5146]">Email Address *</label>
              <div className="flex gap-1.5 mt-1">
                <input required type="email" placeholder="yourname@gmail.com" value={reg.email} onChange={(e) => setReg({ ...reg, email: e.target.value })} className="flex-1 rounded-xl border border-[#D4DCD2] bg-[#F8FAF7] px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-[#059669]" />
                {smtpOk && (
                  <button type="button" disabled={busy || !reg.email.includes('@')} onClick={handleSendSignupOtp} className="rounded-xl bg-[#D97706] hover:bg-[#B45309] disabled:opacity-40 px-3.5 font-bold text-white whitespace-nowrap">
                    {regOtpSent ? 'Resend' : 'Send OTP'}
                  </button>
                )}
              </div>
            </div>

            {smtpOk && (
              <div className="sm:col-span-2">
                <label className="font-bold text-[#3F5146]">6-Digit Email OTP *</label>
                <input
                  required
                  maxLength={6}
                  placeholder="Enter code sent to your inbox"
                  value={reg.otp}
                  onChange={(e) => setReg({ ...reg, otp: e.target.value.replace(/\D/g, '') })}
                  className="mt-1 w-full rounded-xl border border-[#10B981] bg-white px-3.5 py-2.5 text-sm font-extrabold tracking-[0.25em]"
                />
              </div>
            )}

            <div>
              <label className="font-bold text-[#3F5146]">Create Password (min 6 chars) *</label>
              <div className="relative mt-1">
                <input
                  required
                  minLength={6}
                  type={showPwd ? 'text' : 'password'}
                  placeholder="Choose a strong password"
                  value={reg.password}
                  onChange={(e) => setReg({ ...reg, password: e.target.value })}
                  className="w-full rounded-xl border border-[#D4DCD2] bg-[#F8FAF7] pl-3.5 pr-10 py-2.5 text-sm font-semibold outline-none focus:border-[#059669]"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5B6D62]"
                  aria-label="Toggle password"
                >
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="font-bold text-[#3F5146]">Mobile Number (Optional)</label>
              <input type="tel" placeholder="10-digit mobile" value={reg.phone} onChange={(e) => setReg({ ...reg, phone: e.target.value })} className="mt-1 w-full rounded-xl border border-[#D4DCD2] bg-[#F8FAF7] px-3.5 py-2.5 text-sm outline-none focus:border-[#059669]" />
            </div>
            <div>
              <label className="font-bold text-[#3F5146]">Account Role</label>
              <select value={reg.role} onChange={(e) => setReg({ ...reg, role: e.target.value as UserRole })} className="mt-1 w-full rounded-xl border border-[#D4DCD2] bg-[#F8FAF7] px-3.5 py-2.5 text-sm font-bold">
                <option value="farmer">Farmer</option>
                <option value="fpo">FPO Manager</option>
                <option value="buyer">Buyer</option>
                <option value="expert">Agronomy Expert</option>
                <option value="exporter">Exporter</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-bold text-[#3F5146]">Village</label>
                <input value={reg.village} onChange={(e) => setReg({ ...reg, village: e.target.value })} className="mt-1 w-full rounded-xl border border-[#D4DCD2] bg-[#F8FAF7] px-3 py-2.5 text-sm" />
              </div>
              <div>
                <label className="font-bold text-[#3F5146]">District</label>
                <input value={reg.district} onChange={(e) => setReg({ ...reg, district: e.target.value })} className="mt-1 w-full rounded-xl border border-[#D4DCD2] bg-[#F8FAF7] px-3 py-2.5 text-sm" />
              </div>
            </div>

            <button disabled={busy} type="submit" className="sm:col-span-2 rounded-xl bg-[#0A2F1F] hover:bg-[#0F472F] disabled:opacity-50 py-3 text-sm font-bold text-white shadow">
              {busy ? 'Creating Account…' : smtpOk ? 'Verify Email & Create Account' : 'Create Account & Sign In'}
            </button>
            <div className="sm:col-span-2 text-center text-[#5B6D62]">
              Already have an account?{' '}
              <button type="button" onClick={() => { setErr(null); setMsg(null); setMode('login'); }} className="font-bold text-[#059669] hover:underline">
                Sign In here
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      {/* PROFILE */}
      {mode === 'profile' && user && (
        <SectionCard
          title="My Farmer Profile"
          subtitle={`Account ID: ${user.id} · Member since ${user.joinedAt}`}
          right={
            <div className="flex gap-2">
              <button onClick={() => navigate('/farm-profile')} className="rounded-lg bg-[#059669] hover:bg-[#047857] px-3.5 py-1.5 text-xs font-bold text-white">
                Open My Farms →
              </button>
              <Link to="/view" className="rounded-lg bg-[#0369A1] hover:bg-[#075985] px-3.5 py-1.5 text-xs font-bold text-white">
                3D View
              </Link>
            </div>
          }
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-[#E7ECE5]">
            <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-[#0A2F1F] to-[#10B981] text-white flex items-center justify-center text-2xl font-extrabold shadow">
              {user.name.slice(0, 1).toUpperCase()}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xl font-extrabold text-[#0F1F18]">{user.name}</h3>
                <StatusBadge variant={user.verifiedOtp ? 'good' : 'info'}>
                  <UserCheck className="h-3 w-3" /> {user.verifiedOtp ? 'Email Verified' : 'Active Account'}
                </StatusBadge>
              </div>
              <div className="text-xs text-[#46574E] mt-0.5">
                {user.email || 'No email'} {user.phone && !user.phone.startsWith('E-') ? `· +91 ${user.phone}` : ''} · Role: <strong className="uppercase">{user.role}</strong>
              </div>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mt-5 text-xs">
            <div>
              <label className="font-bold">Full Name</label>
              <input value={prof.name} onChange={(e) => setProf({ ...prof, name: e.target.value })} className="mt-1 w-full rounded-xl border border-[#D4DCD2] bg-[#F8FAF7] px-3 py-2 font-semibold" />
            </div>
            <div>
              <label className="font-bold">Email</label>
              <input value={prof.email} onChange={(e) => setProf({ ...prof, email: e.target.value })} className="mt-1 w-full rounded-xl border border-[#D4DCD2] bg-[#F8FAF7] px-3 py-2" />
            </div>
            <div>
              <label className="font-bold">Ownership / Lease Type</label>
              <select value={prof.ownershipType} onChange={(e) => setProf({ ...prof, ownershipType: e.target.value as typeof prof.ownershipType })} className="mt-1 w-full rounded-xl border border-[#D4DCD2] bg-[#F8FAF7] px-3 py-2 font-bold">
                <option>Owned</option><option>Leased</option><option>Shared / Batai</option>
              </select>
            </div>
            <div>
              <label className="font-bold">AgriStack / Kisan ID</label>
              <input value={prof.kisanId} onChange={(e) => setProf({ ...prof, kisanId: e.target.value })} className="mt-1 w-full rounded-xl border border-[#D4DCD2] bg-[#F8FAF7] px-3 py-2 font-mono" />
            </div>
            <div>
              <label className="font-bold">Village</label>
              <input value={prof.village} onChange={(e) => setProf({ ...prof, village: e.target.value })} className="mt-1 w-full rounded-xl border border-[#D4DCD2] bg-[#F8FAF7] px-3 py-2" />
            </div>
            <div>
              <label className="font-bold">District</label>
              <input value={prof.district} onChange={(e) => setProf({ ...prof, district: e.target.value })} className="mt-1 w-full rounded-xl border border-[#D4DCD2] bg-[#F8FAF7] px-3 py-2" />
            </div>
            <button disabled={busy} type="submit" className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0A2F1F] hover:bg-[#0F472F] py-2.5 text-sm font-bold text-white shadow">
              <Save className="h-4 w-4" /> Save Profile Changes
            </button>
          </form>
        </SectionCard>
      )}
    </div>
  );
};
