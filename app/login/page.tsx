'use client';

import { getApiUrl, safeJsonResponse } from "../../utils/api";
import Link from "next/link";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useUser } from "../../contexts/UserContext";
import { useT } from "../../utils/i18n";
import { scrollPageToTop } from "../../utils/scrollToTop";
import {
  hasAccountAccessFromVerify,
  getPlatformPath,
} from "../../utils/starterPlan";

export default function LoginPage() {
  const router = useRouter();
  const { login } = useUser();
  const t = useT();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [showActivationModal, setShowActivationModal] = useState(false);
  const [activationMessage, setActivationMessage] = useState('');
  const [showVerificationModal, setShowVerificationModal] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [verificationError, setVerificationError] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResendingCode, setIsResendingCode] = useState(false);
  const [pendingCredentials, setPendingCredentials] = useState<{ email: string; password: string } | null>(null);
  const [pendingLoginData, setPendingLoginData] = useState<{
    token: string;
    user: any;
    type: string;
    role?: string | null;
    email: string;
  } | null>(null);
  const [showEmailConfirmedModal, setShowEmailConfirmedModal] = useState(false);
  const [confirmedEmailHasAccess, setConfirmedEmailHasAccess] = useState(false);
  const [confirmedEmailType, setConfirmedEmailType] = useState<string>('user');
  const [confirmedEmailRole, setConfirmedEmailRole] = useState<string | null>(null);

  const redirectAfterLogin = (type: string, role?: string | null) => {
    router.push(getPlatformPath(type, role));
  };

  useEffect(() => {
    if (error) scrollPageToTop();
  }, [error]);

  useEffect(() => {
    if (verificationError) scrollPageToTop();
  }, [verificationError]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      const res = await fetch(getApiUrl("/api/auth/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await safeJsonResponse(res);

      if (!res.ok) {
        // Check if account needs email verification (show confirmation modal)
        if (data.needsVerification) {
          setPendingCredentials({ email, password });
          setPendingLoginData({
            token: '',
            user: { email: data.email || email },
            type: data.accountType || 'user',
            role: null,
            email: data.email || email,
          });
          setVerificationCode('');
          setVerificationError('');
          setShowVerificationModal(true);
          setIsLoading(false);
          return;
        }
        // Check if account needs activation
        if (data.needsActivation && data.status === false) {
          setActivationMessage(
            data?.message ||
              "Votre email est confirmé, mais vous n'avez pas d'abonnement actif. Veuillez contacter l'administrateur."
          );
          setShowActivationModal(true);
          setIsLoading(false);
          return;
        }
        setError(data?.message || t('Erreur lors de la connexion'));
        setIsLoading(false);
        return;
      }

      // Store token and user data using context
      if (data.needsVerification && data.token && data.user) {
        setPendingLoginData({
          token: data.token,
          user: data.user,
          type: data.type,
          role: data.role,
          email: data.user.email || email,
        });
        setVerificationCode('');
        setVerificationError('');
        setShowVerificationModal(true);
        setIsLoading(false);
        return;
      }

      if (data.token && data.user) {
        login(data.token, data.user, data.type, data.role);
        redirectAfterLogin(data.type, data.role);
      }
    } catch (error) {
      setError(t("Erreur de connexion. Veuillez réessayer."));
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingLoginData) return;

    const normalizedCode = verificationCode.replace(/\D/g, '');
    if (normalizedCode.length !== 6) {
      setVerificationError(t("Le code doit contenir exactement 6 chiffres"));
      return;
    }

    setIsVerifying(true);
    setVerificationError('');

    try {
      const res = await fetch(getApiUrl('/api/auth/verify-email'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: pendingLoginData.email,
          code: normalizedCode,
          type: pendingLoginData.type,
        }),
      });
      const data = await safeJsonResponse(res);

      if (!res.ok || !data.ok) {
        setVerificationError(data?.message || t("Code invalide ou expiré"));
        return;
      }

      const hasAccess = hasAccountAccessFromVerify(data);

      // If we already have token/user from prior successful login response, use it.
      // Otherwise, login again after successful email verification.
      if (pendingLoginData.token && pendingLoginData.user) {
        if (hasAccess) {
          login(
            pendingLoginData.token,
            { ...pendingLoginData.user, verfie: true, status: true },
            pendingLoginData.type,
            pendingLoginData.role || undefined
          );
          setConfirmedEmailHasAccess(true);
        } else {
          setConfirmedEmailHasAccess(false);
        }
        setConfirmedEmailType(pendingLoginData.type);
        setConfirmedEmailRole(pendingLoginData.role || null);
      } else if (pendingCredentials) {
        const loginRes = await fetch(getApiUrl("/api/auth/login"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(pendingCredentials),
        });
        const loginData = await safeJsonResponse(loginRes);
        if (!loginRes.ok) {
          if (loginData?.needsActivation && loginData?.status === false) {
            setConfirmedEmailHasAccess(false);
            setConfirmedEmailType(pendingLoginData.type);
            setConfirmedEmailRole(null);
          } else {
            setVerificationError(loginData?.message || t("Connexion impossible après vérification"));
            return;
          }
        } else if (!loginData.token || !loginData.user) {
          setVerificationError(loginData?.message || t("Connexion impossible après vérification"));
          return;
        } else {
          login(loginData.token, loginData.user, loginData.type, loginData.role);
          setConfirmedEmailHasAccess(true);
          setConfirmedEmailType(loginData.type);
          setConfirmedEmailRole(loginData.role || null);
        }
      } else {
        setVerificationError(t("Connexion impossible après vérification"));
        return;
      }

      setShowVerificationModal(false);
      setPendingLoginData(null);
      setPendingCredentials(null);
      setShowEmailConfirmedModal(true);
    } catch (verifyError) {
      setVerificationError(t("Erreur de connexion. Veuillez réessayer."));
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResendVerificationCode = async () => {
    if (!pendingLoginData) return;
    setIsResendingCode(true);
    setVerificationError('');
    try {
      const res = await fetch(getApiUrl('/api/auth/resend-verification'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: pendingLoginData.email }),
      });
      const data = await safeJsonResponse(res);
      if (!res.ok || data?.ok !== true) {
        setVerificationError(data?.message || t("Impossible de renvoyer le code"));
      }
    } catch {
      setVerificationError(t("Erreur de connexion. Veuillez réessayer."));
    } finally {
      setIsResendingCode(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-cyan-50 to-teal-50 flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Animated Background Elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-20 left-10 w-72 h-72 bg-teal-200 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-blob"></div>
        <div className="absolute bottom-20 right-10 w-72 h-72 bg-cyan-200 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-blob animation-delay-2000"></div>
      </div>

      <div className="max-w-md w-full space-y-8 relative z-10">
        {/* Logo and Header */}
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-teal-500 to-cyan-500 rounded-2xl mb-4 shadow-xl">
            <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </div>
          <h2 className="text-4xl font-bold bg-gradient-to-r from-blue-900 via-teal-700 to-cyan-600 bg-clip-text text-transparent font-[var(--font-poppins)] mb-2">
            {t('Se Connecter')}
          </h2>
          <p className="text-base text-gray-600">
            {t('Connectez-vous à votre compte pour continuer')}
          </p>
        </div>

        {/* Login Form */}
        <form className="mt-8 space-y-6 bg-white/95 backdrop-blur-md p-8 rounded-3xl shadow-2xl border-2 border-gray-200/50" onSubmit={handleSubmit}>
          <div className="space-y-5">
            <div>
              <label htmlFor="email" className="block text-sm font-semibold text-gray-700 mb-2">
                {t('Email')}
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none z-10">
                  <div className="w-10 h-10 bg-gradient-to-br from-teal-100 to-cyan-100 rounded-lg flex items-center justify-center">
                    <svg className="w-5 h-5 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                  </div>
                </div>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                  className="appearance-none relative block w-full pl-16 pr-4 py-3.5 bg-gradient-to-br from-gray-50 to-white border-2 border-gray-200 placeholder-gray-400 text-gray-900 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500 transition-all shadow-sm hover:shadow-md hover:border-teal-300"
                placeholder="votre@email.com"
              />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-semibold text-gray-700 mb-2">
                {t('Mot de passe')}
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none z-10">
                  <div className="w-10 h-10 bg-gradient-to-br from-teal-100 to-cyan-100 rounded-lg flex items-center justify-center">
                    <svg className="w-5 h-5 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                    </svg>
                  </div>
                </div>
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="appearance-none relative block w-full pl-16 pr-12 py-3.5 bg-gradient-to-br from-gray-50 to-white border-2 border-gray-200 placeholder-gray-400 text-gray-900 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500 transition-all shadow-sm hover:shadow-md hover:border-teal-300"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-400 hover:text-gray-600 transition-colors"
                >
                  {showPassword ? (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.736m0 0L21 21" />
                    </svg>
                  ) : (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <input
                id="remember-me"
                name="remember-me"
                type="checkbox"
                className="h-4 w-4 text-teal-600 focus:ring-teal-500 border-gray-300 rounded"
              />
              <label htmlFor="remember-me" className="ml-2 block text-sm text-gray-700">
                {t('Se souvenir de moi')}
              </label>
            </div>

            <div className="text-sm">
              <Link href="/forgot-password" className="font-medium text-teal-600 hover:text-teal-500">
                {t('Mot de passe oublié?')}
              </Link>
            </div>
          </div>

          {error && (
            <div className="p-4 bg-gradient-to-r from-red-50 to-pink-50 border-2 border-red-200 rounded-xl flex items-start gap-3">
              <svg className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
              </svg>
              <p className="text-sm font-medium text-red-700">{error}</p>
            </div>
          )}

          <div>
            <button
              type="submit"
              disabled={isLoading}
              className="group relative w-full flex justify-center items-center gap-2 py-4 px-6 border border-transparent text-base font-bold rounded-xl text-white bg-gradient-to-r from-teal-500 to-cyan-500 hover:from-teal-600 hover:to-cyan-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-teal-500 transition-all duration-200 shadow-xl hover:shadow-2xl hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
            >
              {isLoading ? (
                <>
                  <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>{t('Connexion...')}</span>
                </>
              ) : (
                t('Se Connecter')
              )}
            </button>
          </div>

          <div className="text-center">
            <p className="text-sm text-gray-600">
              Vous n&apos;avez pas de compte?{" "}
              <Link href="/register" className="font-medium text-teal-600 hover:text-teal-500">
                Créer un compte
              </Link>
            </p>
          </div>
        </form>

        {/* Back to Home */}
        <div className="text-center">
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-teal-600 transition-colors font-medium">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            {t("Retour à l'accueil")}
          </Link>
        </div>
      </div>

      {/* Activation Required Modal */}
      {showActivationModal && (
        <div className="fixed inset-0 bg-gray-500/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white/95 backdrop-blur-md rounded-3xl shadow-2xl max-w-md w-full p-8 transform transition-all border-2 border-gray-200/50">
            <div className="text-center">
              {/* Icon */}
              <div className="mx-auto w-20 h-20 bg-yellow-100 rounded-full flex items-center justify-center mb-6">
                <svg className="w-12 h-12 text-yellow-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>

              {/* Title */}
              <h2 className="text-2xl font-bold text-gray-900 mb-4 font-[var(--font-poppins)]">
                {t("Abonnement inactif")}
              </h2>

              {/* Message */}
              <div className="text-gray-600 mb-6 space-y-3">
                <p className="text-base leading-relaxed">
                  {activationMessage ||
                    t("Votre email est confirmé, mais vous n'avez pas d'abonnement actif. Veuillez contacter l'administrateur.")}
                </p>
                <div className="mt-4 p-4 bg-blue-50 rounded-lg border border-blue-200">
                  <p className="text-sm text-gray-700 mb-2 font-medium">
                    {t("Besoin d'aide ?")}
                  </p>
                  <a 
                    href="tel:0562232628" 
                    className="text-teal-600 hover:text-teal-700 font-semibold text-lg flex items-center justify-center gap-2"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                    </svg>
                    0562232628
                  </a>
                </div>
              </div>

              {/* Button */}
              <button
                onClick={() => setShowActivationModal(false)}
                className="w-full py-3.5 bg-gradient-to-r from-teal-500 to-cyan-500 hover:from-teal-600 hover:to-cyan-600 text-white rounded-xl font-bold transition-all duration-200 shadow-xl hover:shadow-2xl hover:scale-105"
              >
                {t('Compris')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Email Verification Modal */}
      {showVerificationModal && (
        <div className="fixed inset-0 bg-gray-500/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white/95 backdrop-blur-md rounded-3xl shadow-2xl max-w-md w-full p-8 transform transition-all border-2 border-gray-200/50">
            <div className="text-center mb-6">
              <div className="mx-auto w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mb-4">
                <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              </div>
              <h2 className="text-2xl font-bold text-gray-900 mb-2 font-[var(--font-poppins)]">
                {t("Confirmer votre email")}
              </h2>
              <p className="text-sm text-gray-600">
                {t("Un code de confirmation a été envoyé à votre adresse email.")}
              </p>
              {pendingLoginData?.email && (
                <p className="text-sm font-semibold text-teal-600 mt-2">{pendingLoginData.email}</p>
              )}
            </div>

            <form onSubmit={handleVerifyCode} className="space-y-4">
              <div>
                <label htmlFor="verification-code" className="block text-sm font-medium text-gray-700 mb-2">
                  {t("Code de confirmation (6 chiffres)")}
                </label>
                <input
                  id="verification-code"
                  type="text"
                  maxLength={6}
                  value={verificationCode}
                  onChange={(e) => {
                    const value = e.target.value.replace(/\D/g, '');
                    setVerificationCode(value);
                    setVerificationError('');
                  }}
                  className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/30 text-center text-2xl font-bold tracking-widest"
                  placeholder="000000"
                  required
                />
              </div>

              {verificationError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                  <p className="text-sm text-red-700">{verificationError}</p>
                </div>
              )}

              <button
                type="submit"
                disabled={isVerifying || verificationCode.length !== 6}
                className="w-full py-3.5 bg-gradient-to-r from-teal-500 to-cyan-500 hover:from-teal-600 hover:to-cyan-600 text-white rounded-xl font-bold transition-all duration-200 shadow-xl hover:shadow-2xl disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isVerifying ? t("Vérification...") : t("Confirmer le code")}
              </button>

              <button
                type="button"
                onClick={handleResendVerificationCode}
                disabled={isResendingCode}
                className="w-full py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-semibold transition-colors disabled:opacity-50"
              >
                {isResendingCode ? t("Envoi...") : t("Renvoyer le code")}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Email Confirmed Result Modal */}
      {showEmailConfirmedModal && (
        <div className="fixed inset-0 bg-gray-500/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white/95 backdrop-blur-md rounded-3xl shadow-2xl max-w-md w-full p-8 transform transition-all border-2 border-gray-200/50">
            <div className="text-center">
              <div className={`mx-auto w-20 h-20 rounded-full flex items-center justify-center mb-6 ${confirmedEmailHasAccess ? 'bg-green-100' : 'bg-yellow-100'}`}>
                {confirmedEmailHasAccess ? (
                  <svg className="w-12 h-12 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  <svg className="w-12 h-12 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                )}
              </div>

              <h2 className="text-2xl font-bold text-gray-900 mb-4 font-[var(--font-poppins)]">
                {t("Votre email est confirmé")}
              </h2>

              {confirmedEmailHasAccess ? (
                <p className="text-base text-green-700 font-medium mb-6">
                  {t("Vous avez accès à votre plateforme.")}
                </p>
              ) : (
                <p className="text-base text-gray-700 mb-6">
                  {t("Vous ne pouvez pas accéder à votre espace parce que vous n'avez pas d'abonnement actif. Veuillez contacter l'administrateur.")}
                </p>
              )}

              {confirmedEmailHasAccess ? (
                <button
                  onClick={() => {
                    setShowEmailConfirmedModal(false);
                    redirectAfterLogin(confirmedEmailType, confirmedEmailRole);
                  }}
                  className="w-full py-3.5 bg-gradient-to-r from-teal-500 to-cyan-500 hover:from-teal-600 hover:to-cyan-600 text-white rounded-xl font-bold transition-all duration-200 shadow-xl hover:shadow-2xl hover:scale-105"
                >
                  {t("Accéder à ma plateforme")}
                </button>
              ) : (
                <button
                  onClick={() => setShowEmailConfirmedModal(false)}
                  className="w-full py-3.5 bg-gradient-to-r from-gray-500 to-gray-600 hover:from-gray-600 hover:to-gray-700 text-white rounded-xl font-bold transition-all duration-200 shadow-xl hover:shadow-2xl hover:scale-105"
                >
                  {t("Compris")}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
