'use client';

import { getApiUrl, safeJsonResponse } from "../../utils/api";
import Link from "next/link";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useUser } from "../../contexts/UserContext";
import { useT } from "../../utils/i18n";
import WorkshopLocationPicker, {
  type WorkshopLocationValue,
} from "../../components/WorkshopLocationPicker";
import {
  hasAccountAccessFromVerify,
  getPlatformPath,
  type StarterPlanInfo,
} from "../../utils/starterPlan";
import { scrollPageToTop } from "../../utils/scrollToTop";

const mapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

export default function RegisterPage() {
  const router = useRouter();
  const { login } = useUser();
  const t = useT();
  const [registerAs, setRegisterAs] = useState<null | "client" | "workshop">(null);
  const [showVerification, setShowVerification] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [timeLeft, setTimeLeft] = useState(15 * 60); // 15 minutes in seconds
  const [codeError, setCodeError] = useState("");
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [verifyAccessGranted, setVerifyAccessGranted] = useState(false);
  const [verifyStarterPlanBlocked, setVerifyStarterPlanBlocked] = useState(false);
  const [verifyStarterPlan, setVerifyStarterPlan] = useState<StarterPlanInfo | null>(null);
  const [formError, setFormError] = useState("");
  const [formErrors, setFormErrors] = useState<string[]>([]);

  useEffect(() => {
    if (formError || formErrors.length > 0) scrollPageToTop();
  }, [formError, formErrors]);

  useEffect(() => {
    if (codeError) scrollPageToTop();
  }, [codeError]);

  const [userData, setUserData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
  });

  const [workshopData, setWorkshopData] = useState({
    name: "",
    email: "",
    adr: "",
    phone: "",
    type: "",
    password: "",
    confirmPassword: "",
    locationLat: null as number | null,
    locationLng: null as number | null,
    locationFormattedAddress: "",
    googlePlaceId: null as string | null,
    locationCity: null as string | null,
    locationRegion: null as string | null,
    locationPostalCode: null as string | null,
    locationCountry: null as string | null,
    locationNeighborhood: null as string | null,
    locationStreetLine: null as string | null,
  });

  const workshopLocationValue: WorkshopLocationValue = {
    lat: workshopData.locationLat,
    lng: workshopData.locationLng,
    formattedAddress: workshopData.locationFormattedAddress,
    googlePlaceId: workshopData.googlePlaceId,
    locationCity: workshopData.locationCity,
    locationRegion: workshopData.locationRegion,
    locationPostalCode: workshopData.locationPostalCode,
    locationCountry: workshopData.locationCountry,
    locationNeighborhood: workshopData.locationNeighborhood,
    locationStreetLine: workshopData.locationStreetLine,
  };

  const handleWorkshopLocationChange = (loc: WorkshopLocationValue) => {
    setWorkshopData((prev) => ({
      ...prev,
      locationLat: loc.lat,
      locationLng: loc.lng,
      locationFormattedAddress: loc.formattedAddress,
      googlePlaceId: loc.googlePlaceId,
      locationCity: loc.locationCity ?? null,
      locationRegion: loc.locationRegion ?? null,
      locationPostalCode: loc.locationPostalCode ?? null,
      locationCountry: loc.locationCountry ?? null,
      locationNeighborhood: loc.locationNeighborhood ?? null,
      locationStreetLine: loc.locationStreetLine ?? null,
      adr: loc.formattedAddress ? loc.formattedAddress : prev.adr,
    }));
    if (formError) setFormError("");
    if (formErrors.length > 0) setFormErrors([]);
  };

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isEnteringPlatform, setIsEnteringPlatform] = useState(false);

  const handleUserChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setUserData({
      ...userData,
      [e.target.name]: e.target.value,
    });
    // Clear error when user starts typing
    if (formError) setFormError("");
    if (formErrors.length > 0) setFormErrors([]);
  };

  const handleWorkshopChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    let value = e.target.value;
    if (e.target.name === "phone") {
      // Keep only digits and enforce max length of 10.
      value = value.replace(/\D/g, "").slice(0, 10);
    }

    setWorkshopData({
      ...workshopData,
      [e.target.name]: value,
    });
    // Clear error when user starts typing
    if (formError) setFormError("");
    if (formErrors.length > 0) setFormErrors([]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setFormError(""); // Clear previous errors
    setFormErrors([]); // Clear previous validation errors

    if (registerAs === "client") {
      if (userData.password !== userData.confirmPassword) {
        setFormError(t("Les mots de passe ne correspondent pas"));
        setIsSubmitting(false);
        return;
      }
      try {
        const res = await fetch(getApiUrl("/api/auth/register/user"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            firstName: userData.firstName,
            lastName: userData.lastName,
            email: userData.email.trim(),
            phone: userData.phone.trim(),
            password: userData.password,
          }),
        });
        const data = await safeJsonResponse(res);
        if (!res.ok) {
          // Show detailed validation errors if available
          if (data?.errors && Array.isArray(data.errors) && data.errors.length > 0) {
            setFormErrors(data.errors);
            setFormError(data?.message || "Erreur de validation");
          } else {
          setFormError(data?.message || "Erreur lors de l'inscription");
            setFormErrors([]);
          }
          setIsSubmitting(false);
          return;
        }
        // Save email for verification
        const emailToVerify = userData.email;
        // Clear all form fields
        setUserData({
          firstName: "",
          lastName: "",
          email: "",
          phone: "",
          password: "",
          confirmPassword: "",
        });
        setShowPassword(false);
        setShowConfirmPassword(false);
        // Show verification screen
        setVerificationEmail(emailToVerify);
        setTimeLeft(15 * 60); // Reset timer to 15 minutes
        setVerificationCode(""); // Clear any previous code
        setCodeError(""); // Clear any previous errors
        setShowVerification(true);
      } catch (error) {
        setFormError(t('Erreur de connexion. Veuillez réessayer.'));
      } finally {
        setIsSubmitting(false);
      }
    }

    if (registerAs === "workshop") {
      if (workshopData.password !== workshopData.confirmPassword) {
        setFormError(t("Les mots de passe ne correspondent pas"));
        setIsSubmitting(false);
        return;
      }
      const normalizedWorkshopPhone = workshopData.phone.trim();
      if (!/^0\d{9}$/.test(normalizedWorkshopPhone)) {
        setFormError("Le numéro de téléphone doit contenir 10 chiffres, commencer par 0 et contenir uniquement des chiffres.");
        setIsSubmitting(false);
        return;
      }
      if (
        workshopData.locationLat == null ||
        workshopData.locationLng == null ||
        Number.isNaN(workshopData.locationLat) ||
        Number.isNaN(workshopData.locationLng)
      ) {
        setFormError(
          "Veuillez indiquer l’emplacement de l’atelier sur la carte (recherche, clic ou « Utiliser ma position »)."
        );
        setIsSubmitting(false);
        return;
      }
      try {
        const res = await fetch(getApiUrl("/api/auth/register/workshop"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: workshopData.name,
            email: workshopData.email.trim(),
            adr: workshopData.adr,
            phone: normalizedWorkshopPhone,
            type: workshopData.type,
            password: workshopData.password,
            locationLat: workshopData.locationLat,
            locationLng: workshopData.locationLng,
            locationFormattedAddress: workshopData.locationFormattedAddress || undefined,
            googlePlaceId: workshopData.googlePlaceId || undefined,
            locationCity: workshopData.locationCity || undefined,
            locationRegion: workshopData.locationRegion || undefined,
            locationPostalCode: workshopData.locationPostalCode || undefined,
            locationCountry: workshopData.locationCountry || undefined,
            locationNeighborhood: workshopData.locationNeighborhood || undefined,
            locationStreetLine: workshopData.locationStreetLine || undefined,
          }),
        });
        const data = await safeJsonResponse(res);
        if (!res.ok) {
          // Show detailed validation errors if available
          if (data?.errors && Array.isArray(data.errors) && data.errors.length > 0) {
            setFormErrors(data.errors);
            setFormError(data?.message || "Erreur de validation");
          } else {
          setFormError(data?.message || "Erreur lors de l'inscription");
            setFormErrors([]);
          }
          setIsSubmitting(false);
          return;
        }
        // Save email for verification
        const emailToVerify = workshopData.email;
        // Clear all form fields
        setWorkshopData({
          name: "",
          email: "",
          adr: "",
          phone: "",
          type: "",
          password: "",
          confirmPassword: "",
          locationLat: null,
          locationLng: null,
          locationFormattedAddress: "",
          googlePlaceId: null,
          locationCity: null,
          locationRegion: null,
          locationPostalCode: null,
          locationCountry: null,
          locationNeighborhood: null,
          locationStreetLine: null,
        });
        setShowPassword(false);
        setShowConfirmPassword(false);
        // Show verification screen
        setVerificationEmail(emailToVerify);
        setTimeLeft(15 * 60); // Reset timer to 15 minutes
        setVerificationCode(""); // Clear any previous code
        setCodeError(""); // Clear any previous errors
        setShowVerification(true);
      } catch (error) {
        setFormError(t('Erreur de connexion. Veuillez réessayer.'));
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  const handleGoToPlatform = async () => {
    if (!verifyAccessGranted) {
      setShowSuccessModal(false);
      router.push("/login");
      return;
    }

    const email = verificationEmail.trim();
    const password =
      registerAs === "client" ? userData.password : workshopData.password;

    if (!email || !password) {
      setShowSuccessModal(false);
      router.push("/login");
      return;
    }

    setIsEnteringPlatform(true);
    try {
      const res = await fetch(getApiUrl("/api/auth/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await safeJsonResponse(res);

      if (!res.ok || !data.token || !data.user) {
        setShowSuccessModal(false);
        router.push("/login");
        return;
      }

      login(
        data.token,
        { ...data.user, status: true, verfie: true },
        data.type,
        data.role
      );
      setShowSuccessModal(false);
      router.push(getPlatformPath(data.type, data.role));
    } catch {
      setShowSuccessModal(false);
      router.push("/login");
    } finally {
      setIsEnteringPlatform(false);
    }
  };

  const handleVerifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Normalize code: remove all non-digits
    const normalizedCode = verificationCode.replace(/\D/g, '');
    
    // Validate code format
    if (normalizedCode.length !== 6) {
      setCodeError(t("Le code doit contenir exactement 6 chiffres"));
      return;
    }

    if (timeLeft <= 0) {
      setCodeError(t("Le code a expiré. Veuillez vous réinscrire."));
      return;
    }

    setIsVerifying(true);
    setCodeError("");
    
    try {
      // Map frontend type to backend type
      const backendType = registerAs === "client" ? "user" : registerAs;
      
      console.log('Sending verification request:', {
        email: verificationEmail.trim(),
        code: normalizedCode,
        type: backendType
      });
      
      const res = await fetch(getApiUrl("/api/auth/verify-email"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: verificationEmail.trim(),
          code: normalizedCode,
          type: backendType,
        }),
      });
      
      const data = await safeJsonResponse(res);
      
      console.log('Verification response:', data);
      
      if (!res.ok) {
        setCodeError(data?.message || t("Code invalide ou expiré"));
        setIsVerifying(false);
        return;
      }
      
      // Check if verification was successful
      if (data.ok === true) {
        console.log('✅ Verification successful, showing success modal');
        const hasAccess = hasAccountAccessFromVerify(data);
        setVerifyAccessGranted(hasAccess);
        setVerifyStarterPlanBlocked(!!data.starterPlanBlocked && !hasAccess);
        console.log('data.starterPlan', data.starterPlan);
        
        setVerifyStarterPlan(data.starterPlan || null);
        // Clear verification code
        setVerificationCode("");
        // Hide verification screen
        setShowVerification(false);
        // Show success modal
        setShowSuccessModal(true);
        // Stop verifying state
        setIsVerifying(false);
      } else {
        setCodeError(data?.message || "Erreur lors de la vérification");
        setIsVerifying(false);
      }
    } catch (error) {
      console.error('Verification error:', error);
      setCodeError(t("Erreur de connexion. Veuillez réessayer."));
    } finally {
      setIsVerifying(false);
    }
  };

  // Timer countdown effect
  useEffect(() => {
    if (!showVerification || timeLeft <= 0) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [showVerification, timeLeft]);

  if (showVerification) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-md w-full space-y-6">
          <div className="text-center">
            <div className="mx-auto w-12 h-12 bg-teal-50 rounded-xl flex items-center justify-center mb-4">
              <svg className="w-6 h-6 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 font-[var(--font-poppins)] mb-2">
              {t("Vérifiez votre email")}
            </h2>
            <p className="text-sm text-slate-500 mb-1">
              {t("Nous avons envoyé un code de vérification à")}
            </p>
            <p className="text-sm font-semibold text-teal-700 mb-4">{verificationEmail}</p>
            <div className="mb-6 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-left">
              <svg className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="text-sm leading-relaxed text-amber-900">
                {t("Note : Si vous ne trouvez pas l'email dans votre boîte de réception, vérifiez votre dossier spam (courrier indésirable) — il se trouve généralement dans la colonne de gauche ou de droite de votre messagerie.")}
              </p>
            </div>
            <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium mb-6 ring-1 ring-inset ${
              timeLeft > 0 
                ? 'bg-teal-50 text-teal-700 ring-teal-600/20' 
                : 'bg-red-50 text-red-700 ring-red-600/20'
            }`}>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {timeLeft > 0 ? (
                <span>
                  {t("Code valide pendant")} {Math.floor(timeLeft / 60)}:{(timeLeft % 60).toString().padStart(2, '0')}
                </span>
              ) : (
                <span>{t("Code expiré")}</span>
              )}
            </div>
          </div>

          <form onSubmit={handleVerifyEmail} className="card p-6 sm:p-8">
            <div className="mb-6">
              <label htmlFor="code" className="label">
                {t("Code de vérification (6 chiffres)")}
              </label>
              <input
                id="code"
                type="text"
                required
                maxLength={6}
                value={verificationCode}
                onChange={(e) => {
                  const value = e.target.value.replace(/\D/g, '');
                  setVerificationCode(value);
                  setCodeError(""); // Clear error when user types
                }}
                className={`input py-3 text-center text-2xl font-semibold tracking-widest disabled:bg-slate-50 disabled:text-slate-400 ${
                  codeError ? 'border-red-500' : 'border-slate-300'
                }`}
                placeholder="000000"
                disabled={timeLeft <= 0}
              />
              {codeError && (
                <p className="mt-2 text-sm text-red-600 flex items-center gap-1">
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                  {codeError}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isVerifying || verificationCode.length !== 6 || timeLeft <= 0}
              className="btn-primary btn-lg w-full"
            >
              {isVerifying ? (
                <>
                  <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>{t("Vérification...")}</span>
                </>
              ) : timeLeft <= 0 ? (
                t("Code expiré")
              ) : (
                t("Vérifier")
              )}
            </button>

            {timeLeft <= 0 && (
              <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-sm text-red-700 text-center mb-3">
                  {t("Le code a expiré. Veuillez vous réinscrire pour recevoir un nouveau code.")}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setShowVerification(false);
                    setVerificationCode("");
                    setTimeLeft(15 * 60);
                    setCodeError("");
                    setRegisterAs(null);
                  }}
                  className="btn w-full py-2 bg-red-600 hover:bg-red-700 text-white shadow-sm"
                >
                  {t("Retour à l'inscription")}
                </button>
              </div>
            )}
            
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => {
                  setShowVerification(false);
                  setVerificationCode("");
                  setCodeError("");
                }}
                className="text-sm font-medium text-slate-500 hover:text-teal-700 transition-colors"
              >
                ← {t("Retour au formulaire")}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      <div
        className={`w-full space-y-6 relative z-10 ${registerAs === "workshop" ? "max-w-2xl" : "max-w-md"}`}
      >
        {/* Logo and Header */}
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 bg-teal-50 rounded-xl mb-4">
            <svg className="w-6 h-6 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
            </svg>
          </div>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 font-[var(--font-poppins)] mb-2">
            {t("Créer un compte")}
          </h2>
          <p className="text-sm text-slate-500">
            {t("Rejoignez CarSure DZ et commencez à acheter/vendre des véhicules certifiés")}
          </p>
        </div>

        {/* Choose type */}
        <div className="grid grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => setRegisterAs("client")}
            className={`p-4 sm:p-5 rounded-xl border bg-white text-left transition-colors duration-150 ${
              registerAs === "client"
                ? "border-teal-600 ring-2 ring-teal-600/20 shadow-sm"
                : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
            }`}
          >
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center mb-3 transition-colors ${
              registerAs === "client"
                ? "bg-teal-600"
                : "bg-slate-100"
            }`}>
              <svg className={`w-5 h-5 ${registerAs === "client" ? "text-white" : "text-slate-500"}`} fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
              </svg>
            </div>
            <p className="font-semibold text-slate-900">{t("Client")}</p>
            <p className="text-xs text-slate-500 mt-0.5">{t("Acheteur / vendeur")}</p>
          </button>

          <button
            type="button"
            onClick={() => setRegisterAs("workshop")}
            className={`p-4 sm:p-5 rounded-xl border bg-white text-left transition-colors duration-150 ${
              registerAs === "workshop"
                ? "border-teal-600 ring-2 ring-teal-600/20 shadow-sm"
                : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
            }`}
          >
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center mb-3 transition-colors ${
              registerAs === "workshop"
                ? "bg-teal-600"
                : "bg-slate-100"
            }`}>
              <svg className={`w-5 h-5 ${registerAs === "workshop" ? "text-white" : "text-slate-500"}`} fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0a1.532 1.532 0 01-2.286.948c-1.372-.836-2.942.734-2.106 2.106.54.886.061 2.042-.947 2.287-1.561.379-1.561 2.6 0 2.978a1.532 1.532 0 01.947 2.287c-.836 1.372.734 2.942 2.106 2.106a1.532 1.532 0 012.287.947c.379 1.561 2.6 1.561 2.978 0a1.533 1.533 0 012.287-.947c1.372.836 2.942-.734 2.106-2.106a1.533 1.533 0 01.947-2.287c1.561-.379 1.561-2.6 0-2.978a1.532 1.532 0 01-.947-2.287c.836-1.372-.734-2.942-2.106-2.106a1.532 1.532 0 01-2.287-.947zM10 13a3 3 0 100-6 3 3 0 000 6z" clipRule="evenodd" />
              </svg>
            </div>
            <p className="font-semibold text-slate-900">{t("Atelier")}</p>
            <p className="text-xs text-slate-500 mt-0.5">{t("Partenaire / inspection")}</p>
          </button>
        </div>

        {/* Register Form */}
        <form className="card space-y-6 p-6 sm:p-8" onSubmit={handleSubmit}>
          {formError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
              <div className="flex items-start gap-3">
                <svg className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                </svg>
                <div className="flex-1">
                  <p className="text-sm font-semibold text-red-700 mb-2">{formError}</p>
                  {formErrors.length > 0 && (
                    <ul className="list-disc list-inside space-y-1">
                      {formErrors.map((error, index) => (
                        <li key={index} className="text-sm text-red-600">{error}</li>
                      ))}
                    </ul>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFormError("");
                    setFormErrors([]);
                  }}
                  className="text-red-600 hover:text-red-800 flex-shrink-0 transition-colors"
                >
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                  </svg>
                </button>
              </div>
            </div>
          )}

          {!registerAs && (
            <div className="text-center py-6">
              <p className="text-sm text-slate-500">
                {t("Choisissez d'abord le type de compte (Client ou Atelier).")}
              </p>
            </div>
          )}

          {registerAs === "client" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="firstName" className="label">
                  Prénom
                </label>
                <input
                  id="firstName"
                  name="firstName"
                  type="text"
                  required
                  value={userData.firstName}
                  onChange={handleUserChange}
                  className="input appearance-none relative block"
                  placeholder="Prénom"
                />
              </div>

              <div>
                <label htmlFor="lastName" className="label">
                  Nom
                </label>
                <input
                  id="lastName"
                  name="lastName"
                  type="text"
                  required
                  value={userData.lastName}
                  onChange={handleUserChange}
                  className="input appearance-none relative block"
                  placeholder="Nom"
                />
              </div>
            </div>

            <div>
              <label htmlFor="email" className="label">
                Email *
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                value={userData.email}
                onChange={handleUserChange}
                className="input appearance-none relative block"
                placeholder="votre@email.com"
              />
            </div>

            <div>
              <label htmlFor="phone" className="label">
                Téléphone
              </label>
              <input
                id="phone"
                name="phone"
                type="tel"
                required
                value={userData.phone}
                onChange={handleUserChange}
                className="input appearance-none relative block"
                placeholder="+213 XXX XX XX XX"
              />
            </div>

            <div>
              <label htmlFor="password" className="label">
                Mot de passe
              </label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={userData.password}
                  onChange={handleUserChange}
                  className="input appearance-none relative block pr-11"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 transition-colors"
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

            <div>
              <label htmlFor="confirmPassword" className="label">
                Confirmer le mot de passe
              </label>
              <div className="relative">
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={userData.confirmPassword}
                  onChange={handleUserChange}
                  className="input appearance-none relative block pr-11"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 transition-colors"
                >
                  {showConfirmPassword ? (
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
          )}

          {registerAs === "workshop" && (
            <div className="space-y-4">
              <div>
                <label htmlFor="name" className="label">
                  Nom de l&apos;atelier
                </label>
                <input
                  id="name"
                  name="name"
                  type="text"
                  required
                  value={workshopData.name}
                  onChange={handleWorkshopChange}
                  className="input appearance-none relative block"
                  placeholder="Nom de l'atelier"
                />
              </div>

              <div>
                <label htmlFor="w_type" className="label">
                  Type d&apos;atelier *
                </label>
                <select
                  id="w_type"
                  name="type"
                  required
                  value={workshopData.type}
                  onChange={handleWorkshopChange}
                  className="input relative block"
                >
                  <option value="">Sélectionner un type</option>
                  <option value="mechanic">Mécanique</option>
                  <option value="paint_vehicle">Peinture véhicule</option>
                  <option value="mechanic_paint_inspector">Mécanique & Peinture Inspecteur</option>
                </select>
              </div>

              <div>
                <label htmlFor="w_email" className="label">
                  Email *
                </label>
                <input
                  id="w_email"
                  name="email"
                  type="email"
                  required
                  value={workshopData.email}
                  onChange={handleWorkshopChange}
                  className="input appearance-none relative block"
                  placeholder="atelier@email.com"
                />
              </div>

              <div>
                <label htmlFor="adr" className="label">
                  Adresse
                </label>
                <input
                  id="adr"
                  name="adr"
                  type="text"
                  required
                  value={workshopData.adr}
                  onChange={handleWorkshopChange}
                  className="input appearance-none relative block"
                  placeholder="Adresse"
                />
                <p className="mt-1.5 text-xs text-slate-500">
                  Affinez la position sur la carte ci-dessous ; l’adresse peut être mise à jour automatiquement.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="mb-3 text-sm font-medium text-slate-700">
                  Localisation de l’atelier sur la carte *
                </p>
                <WorkshopLocationPicker
                  apiKey={mapsApiKey}
                  mapProvider="google"
                  value={workshopLocationValue}
                  onChange={handleWorkshopLocationChange}
                />
              </div>

              <div>
                <label htmlFor="w_phone" className="label">
                  Téléphone
                </label>
                <input
                  id="w_phone"
                  name="phone"
                  type="tel"
                  required
                  value={workshopData.phone}
                  onChange={handleWorkshopChange}
                  maxLength={10}
                  inputMode="numeric"
                  pattern="0[0-9]{9}"
                  className="input appearance-none relative block"
                  placeholder="0XXXXXXXXX"
                />
              </div>

              <div>
                <label htmlFor="w_password" className="label">
                  Mot de passe
                </label>
                <div className="relative">
                  <input
                    id="w_password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    value={workshopData.password}
                    onChange={handleWorkshopChange}
                    className="input appearance-none relative block pr-11"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 transition-colors"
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

              <div>
                <label htmlFor="w_confirmPassword" className="label">
                  Confirmer le mot de passe
                </label>
                <div className="relative">
                  <input
                    id="w_confirmPassword"
                    name="confirmPassword"
                    type={showConfirmPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    value={workshopData.confirmPassword}
                    onChange={handleWorkshopChange}
                    className="input appearance-none relative block pr-11"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 transition-colors"
                  >
                    {showConfirmPassword ? (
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
          )}

          <div className="flex items-center">
            <input
              id="terms"
              name="terms"
              type="checkbox"
              required
              className="h-4 w-4 text-teal-600 focus:ring-teal-500 border-slate-300 rounded"
            />
            <label htmlFor="terms" className="ml-2 block text-sm text-slate-600">
              {t("J'accepte les")}{" "}
              <Link href="/terms" className="font-medium text-teal-700 hover:text-teal-800">
                {t("conditions d'utilisation")}
              </Link>{" "}
              {t("et la")}{" "}
              <Link href="/privacy" className="font-medium text-teal-700 hover:text-teal-800">
                {t("politique de confidentialité")}
              </Link>
            </label>
          </div>

          <div>
            <button
              type="submit"
              disabled={!registerAs || isSubmitting}
              className="btn-primary btn-lg w-full"
            >
              {isSubmitting ? (
                <>
                  <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>{t("Création en cours...")}</span>
                </>
              ) : (
                t("Créer un compte")
              )}
            </button>
          </div>

          <div className="text-center">
            <p className="text-sm text-slate-600">
              Vous avez déjà un compte?{" "}
              <Link href="/login" className="font-medium text-teal-700 hover:text-teal-800">
                Se connecter
              </Link>
            </p>
          </div>
        </form>

        {/* Back to Home */}
        <div className="text-center">
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-teal-700 transition-colors font-medium">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            {t("Retour à l'accueil")}
          </Link>
        </div>
      </div>

      {/* Success Modal - Email Verified */}
      {showSuccessModal && (
        <div 
          className="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-[100] p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isEnteringPlatform) {
              setShowSuccessModal(false);
              if (!verifyAccessGranted) router.push("/login");
            }
          }}
        >
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 sm:p-8 border border-slate-200">
            <div className="text-center">
              {/* Success Icon */}
              <div className="mx-auto w-14 h-14 bg-emerald-50 rounded-full flex items-center justify-center mb-5">
                <svg className="w-7 h-7 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>

              {/* Title */}
              <h2 className="text-xl font-semibold tracking-tight text-slate-900 mb-3 font-[var(--font-poppins)]">
                {t("Compte créé avec succès !")}
              </h2>

              {/* Message */}
              <div className="text-slate-600 mb-6 space-y-3">
                <p className="text-sm leading-relaxed">
                  {t("Votre compte a été créé et votre email est vérifié.")}
                </p>
                {verifyAccessGranted ? (
                  <>
                    {verifyStarterPlan && (
                      <div className="mt-4 p-4 bg-slate-50 rounded-lg border border-slate-200 text-left">
                        <p className="text-sm font-semibold text-slate-900 mb-1">{verifyStarterPlan.name}</p>
                        {(verifyStarterPlan.isFree || verifyStarterPlan.price === 0) && (
                          <span className="badge-success mb-2">
                            {t("Gratuit")}
                          </span>
                        )}
                        <p className="text-sm text-slate-600">
                          {t("Durée : {days} jours (1 an)", { days: verifyStarterPlan.time || 365 })}
                        </p>
                      </div>
                    )}
                    <p className="text-sm leading-relaxed text-emerald-700 font-medium">
                      {t("Vous avez accès à votre plateforme.")}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm leading-relaxed">
                      {verifyStarterPlanBlocked
                        ? t("L'abonnement Starter Plan n'est pas disponible pour le moment. Veuillez contacter l'administrateur.")
                        : t("Vous devez attendre que l'admin active votre compte.")}
                    </p>
                    <div className="mt-4 p-4 bg-slate-50 rounded-lg border border-slate-200">
                      <p className="text-sm text-slate-700 mb-2 font-medium">
                        {t("Besoin d'aide ?")}
                      </p>
                      <a
                        href="tel:0562232628"
                        className="text-teal-700 hover:text-teal-800 font-semibold text-base flex items-center justify-center gap-2"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                        </svg>
                        0562232628
                      </a>
                    </div>
                  </>
                )}
              </div>

              {/* Button */}
              <button
                onClick={() => {
                  if (verifyAccessGranted) {
                    void handleGoToPlatform();
                  } else {
                    setShowSuccessModal(false);
                    router.push("/login");
                  }
                }}
                disabled={isEnteringPlatform}
                className="btn-primary w-full"
              >
                {verifyAccessGranted
                  ? isEnteringPlatform
                    ? t("Connexion en cours...")
                    : t("Accéder à ma plateforme")
                  : t("Aller à la page de connexion")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
