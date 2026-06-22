'use client';

import { getApiUrl, safeJsonResponse } from "../../../utils/api";
import { useState, useEffect } from 'react';
import Image from 'next/image';
import { getImageUrl } from '../../../utils/backend';
import {
  dashboardPageClassAdmin,
  dashboardTitleClass,
  dashboardSubtitleClass,
  dashboardCardClass,
} from '../../../hooks/useDashboardSidebar';

interface Admin {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  profileImage?: string | null;
  status: boolean;
  createdAt: string;
}

interface CarColor {
  id: string;
  name: string;
  createdAt?: string;
  updatedAt?: string;
}

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<'profile' | 'admins' | 'colors'>('profile');
  const [user, setUser] = useState<Admin | null>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [creatingAdmin, setCreatingAdmin] = useState(false);
  const [showCreateAdminModal, setShowCreateAdminModal] = useState(false);
  const [updatingAdminStatus, setUpdatingAdminStatus] = useState<string | null>(null);

  const [carColors, setCarColors] = useState<CarColor[]>([]);
  const [colorsLoading, setColorsLoading] = useState(false);
  const [newColorName, setNewColorName] = useState('');
  const [addingColor, setAddingColor] = useState(false);
  const [editingColorId, setEditingColorId] = useState<string | null>(null);
  const [editingColorName, setEditingColorName] = useState('');
  const [savingColorId, setSavingColorId] = useState<string | null>(null);
  const [deletingColorId, setDeletingColorId] = useState<string | null>(null);

  // Profile form state
  const [profileForm, setProfileForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
  });

  // Password form state
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  // Create admin form state
  const [createAdminForm, setCreateAdminForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    password: '',
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [successMessage, setSuccessMessage] = useState('');

  const fetchCarColors = async () => {
    setColorsLoading(true);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(getApiUrl('/api/admin/colors'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await safeJsonResponse(response);
      if (data.ok && Array.isArray(data.colors)) {
        setCarColors(data.colors);
      }
    } catch (e) {
      console.error('Error fetching car colors:', e);
    } finally {
      setColorsLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
    fetchAdmins();
    fetchCarColors();
  }, []);

  const handleAddColor = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newColorName.trim();
    if (!name) return;
    setAddingColor(true);
    setErrors({});
    setSuccessMessage('');
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(getApiUrl('/api/admin/colors'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name }),
      });
      const data = await safeJsonResponse(response);
      if (data.ok) {
        setNewColorName('');
        setSuccessMessage('Couleur ajoutée');
        setTimeout(() => setSuccessMessage(''), 3000);
        fetchCarColors();
      } else {
        setErrors({ general: data.message || 'Impossible d’ajouter la couleur' });
      }
    } catch {
      setErrors({ general: 'Erreur réseau' });
    } finally {
      setAddingColor(false);
    }
  };

  const startEditColor = (c: CarColor) => {
    setEditingColorId(c.id);
    setEditingColorName(c.name);
  };

  const cancelEditColor = () => {
    setEditingColorId(null);
    setEditingColorName('');
  };

  const handleSaveColor = async (id: string) => {
    const name = editingColorName.trim();
    if (!name) return;
    setSavingColorId(id);
    setErrors({});
    setSuccessMessage('');
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(getApiUrl(`/api/admin/colors/${id}`), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name }),
      });
      const data = await safeJsonResponse(response);
      if (data.ok) {
        setEditingColorId(null);
        setEditingColorName('');
        setSuccessMessage('Couleur mise à jour');
        setTimeout(() => setSuccessMessage(''), 3000);
        fetchCarColors();
      } else {
        setErrors({ general: data.message || 'Impossible de mettre à jour' });
      }
    } catch {
      setErrors({ general: 'Erreur réseau' });
    } finally {
      setSavingColorId(null);
    }
  };

  const handleDeleteColor = async (id: string) => {
    if (!confirm('Supprimer cette couleur ?')) return;
    setDeletingColorId(id);
    setErrors({});
    setSuccessMessage('');
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(getApiUrl(`/api/admin/colors/${id}`), {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await safeJsonResponse(response);
      if (response.ok && data.ok) {
        if (editingColorId === id) cancelEditColor();
        setSuccessMessage('Couleur supprimée');
        setTimeout(() => setSuccessMessage(''), 3000);
        fetchCarColors();
      } else {
        setErrors({ general: data.message || 'Suppression impossible' });
      }
    } catch {
      setErrors({ general: 'Erreur réseau' });
    } finally {
      setDeletingColorId(null);
    }
  };

  const fetchProfile = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(getApiUrl('/api/admin/profile'), {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      const data = await safeJsonResponse(response);
      if (data.ok && data.user) {
        setUser(data.user);
        setProfileForm({
          firstName: data.user.firstName || '',
          lastName: data.user.lastName || '',
          email: data.user.email || '',
          phone: data.user.phone || '',
        });
      }
    } catch (error) {
      console.error('Error fetching profile:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchAdmins = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(getApiUrl('/api/admin/admins'), {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      const data = await safeJsonResponse(response);
      if (data.ok && data.admins) {
        setAdmins(data.admins);
      }
    } catch (error) {
      console.error('Error fetching admins:', error);
    }
  };

  const handleProfileUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setUpdating(true);
    setErrors({});
    setSuccessMessage('');

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(getApiUrl('/api/admin/profile'), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(profileForm),
      });

      const data = await safeJsonResponse(response);
      if (data.ok) {
        setUser(data.user);
        // Update localStorage
        localStorage.setItem('user', JSON.stringify(data.user));
        // Dispatch event to update header
        window.dispatchEvent(new Event('userUpdated'));
        setSuccessMessage('Profil mis à jour avec succès');
        setTimeout(() => setSuccessMessage(''), 3000);
      } else {
        if (data.errors && Array.isArray(data.errors)) {
          const errorObj: Record<string, string> = {};
          data.errors.forEach((err: string) => {
            if (err.includes('email')) errorObj.email = err;
            else if (err.includes('téléphone') || err.includes('phone')) errorObj.phone = err;
            else errorObj.general = err;
          });
          setErrors(errorObj);
        } else {
          setErrors({ general: data.message || 'Erreur lors de la mise à jour' });
        }
      }
    } catch (error) {
      console.error('Error updating profile:', error);
      setErrors({ general: 'Erreur lors de la mise à jour du profil' });
    } finally {
      setUpdating(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    setErrors({});
    setSuccessMessage('');

    try {
      const token = localStorage.getItem('token');
      const formData = new FormData();
      formData.append('profileImage', file);

      const response = await fetch(getApiUrl('/api/admin/profile/image'), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        body: formData,
      });

      const data = await safeJsonResponse(response);
      if (data.ok) {
        setUser(data.user);
        // Update localStorage
        localStorage.setItem('user', JSON.stringify(data.user));
        // Dispatch event to update header
        window.dispatchEvent(new Event('userUpdated'));
        setSuccessMessage('Image de profil mise à jour avec succès');
        setTimeout(() => setSuccessMessage(''), 3000);
      } else {
        setErrors({ image: data.message || 'Erreur lors de l\'upload de l\'image' });
      }
    } catch (error) {
      console.error('Error uploading image:', error);
      setErrors({ image: 'Erreur lors de l\'upload de l\'image' });
    } finally {
      setUploadingImage(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setSuccessMessage('');

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setErrors({ confirmPassword: 'Les mots de passe ne correspondent pas' });
      return;
    }

    setChangingPassword(true);

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(getApiUrl('/api/admin/password'), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
        }),
      });

      const data = await safeJsonResponse(response);
      if (data.ok) {
        setSuccessMessage('Mot de passe modifié avec succès');
        setPasswordForm({
          currentPassword: '',
          newPassword: '',
          confirmPassword: '',
        });
        setTimeout(() => setSuccessMessage(''), 3000);
      } else {
        if (data.errors && Array.isArray(data.errors)) {
          const errorObj: Record<string, string> = {};
          data.errors.forEach((err: string) => {
            if (err.includes('actuel')) errorObj.currentPassword = err;
            else if (err.includes('nouveau')) errorObj.newPassword = err;
            else errorObj.general = err;
          });
          setErrors(errorObj);
        } else {
          setErrors({ general: data.message || 'Erreur lors de la modification du mot de passe' });
        }
      }
    } catch (error) {
      console.error('Error changing password:', error);
      setErrors({ general: 'Erreur lors de la modification du mot de passe' });
    } finally {
      setChangingPassword(false);
    }
  };

  const handleUpdateAdminStatus = async (adminId: string, newStatus: boolean) => {
    setUpdatingAdminStatus(adminId);
    setErrors({});
    setSuccessMessage('');

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(getApiUrl(`/api/admin/admins/${adminId}/status`), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ status: newStatus }),
      });

      const data = await safeJsonResponse(response);
      if (!response.ok) {
        throw new Error(data.message || 'Erreur lors de la mise à jour du statut');
      }
      
      if (data.ok) {
        setSuccessMessage(data.message || `Statut ${newStatus ? 'activé' : 'désactivé'} avec succès`);
        fetchAdmins();
        setTimeout(() => setSuccessMessage(''), 3000);
      } else {
        setErrors({ general: data.message || 'Erreur lors de la mise à jour du statut' });
      }
    } catch (error: any) {
      console.error('Error updating admin status:', error);
      const errorMessage = error.message || 'Erreur lors de la mise à jour du statut';
      setErrors({ general: errorMessage });
      // Show error for 5 seconds
      setTimeout(() => setErrors({}), 5000);
    } finally {
      setUpdatingAdminStatus(null);
    }
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setSuccessMessage('');

    setCreatingAdmin(true);

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(getApiUrl('/api/admin/admins'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(createAdminForm),
      });

      const data = await safeJsonResponse(response);
      if (data.ok) {
        setSuccessMessage('Administrateur créé avec succès');
        setCreateAdminForm({
          firstName: '',
          lastName: '',
          email: '',
          phone: '',
          password: '',
        });
        setShowCreateAdminModal(false);
        fetchAdmins();
        setTimeout(() => setSuccessMessage(''), 3000);
      } else {
        if (data.errors && Array.isArray(data.errors)) {
          const errorObj: Record<string, string> = {};
          data.errors.forEach((err: string) => {
            if (err.includes('email')) errorObj.email = err;
            else if (err.includes('téléphone') || err.includes('phone')) errorObj.phone = err;
            else if (err.includes('prénom') || err.includes('firstName')) errorObj.firstName = err;
            else if (err.includes('nom') || err.includes('lastName')) errorObj.lastName = err;
            else if (err.includes('mot de passe') || err.includes('password')) errorObj.password = err;
            else errorObj.general = err;
          });
          setErrors(errorObj);
        } else {
          setErrors({ general: data.message || 'Erreur lors de la création de l\'administrateur' });
        }
      }
    } catch (error) {
      console.error('Error creating admin:', error);
      setErrors({ general: 'Erreur lors de la création de l\'administrateur' });
    } finally {
      setCreatingAdmin(false);
    }
  };

  if (loading) {
    return (
      <div className={`${dashboardPageClassAdmin} flex items-center justify-center min-h-[50vh]`}>
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-purple-600"></div>
      </div>
    );
  }

  return (
    <div className={`${dashboardPageClassAdmin} mx-auto w-full max-w-7xl`}>
      <div className="mb-4 sm:mb-6">
        <h1 className={dashboardTitleClass}>Paramètres</h1>
        <p className={dashboardSubtitleClass}>Gérez votre profil et les administrateurs</p>
      </div>

      {/* Success Message */}
      {successMessage && (
        <div className="mb-6 p-4 bg-green-50 border-2 border-green-200 rounded-xl text-green-700">
          {successMessage}
        </div>
      )}

      {/* Error Message */}
      {errors.general && (
        <div className="mb-6 p-4 bg-red-50 border-2 border-red-200 rounded-xl text-red-700">
          {errors.general}
        </div>
      )}

      {/* Tabs */}
      <div className="mb-6 flex flex-col sm:flex-row flex-wrap gap-2 sm:gap-4 border-b border-gray-200 overflow-x-auto">
        <button
          onClick={() => setActiveTab('profile')}
          className={`w-full sm:w-auto px-4 sm:px-6 py-3 font-semibold transition-colors border-b-2 ${
            activeTab === 'profile'
              ? 'border-purple-600 text-purple-600'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          Mon Profil
        </button>
        <button
          onClick={() => setActiveTab('admins')}
          className={`w-full sm:w-auto px-4 sm:px-6 py-3 font-semibold transition-colors border-b-2 ${
            activeTab === 'admins'
              ? 'border-purple-600 text-purple-600'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          Administrateurs ({admins.length})
        </button>
        <button
          onClick={() => setActiveTab('colors')}
          className={`w-full sm:w-auto px-4 sm:px-6 py-3 font-semibold transition-colors border-b-2 ${
            activeTab === 'colors'
              ? 'border-purple-600 text-purple-600'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          Couleurs véhicules ({carColors.length})
        </button>
      </div>

      {/* Profile Tab */}
      {activeTab === 'profile' && user && (
        <div className="space-y-6">
          {/* Profile Image Section */}
          <div className={`${dashboardCardClass} border-2 shadow-sm`}>
            <h2 className="text-xl font-bold text-gray-900 mb-4 font-[var(--font-poppins)]">Photo de Profil</h2>
            <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
              <div className="relative w-32 h-32 rounded-full overflow-hidden border-4 border-purple-200 shadow-lg">
                {uploadingImage ? (
                  <div className="w-full h-full bg-gray-200 flex items-center justify-center">
                    <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-purple-600"></div>
                  </div>
                ) : user.profileImage ? (
                  <Image
                    src={getImageUrl(user.profileImage) || ''}
                    alt={`${user.firstName} ${user.lastName}`}
                    fill
                    className="object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-purple-500 to-indigo-500 flex items-center justify-center text-white text-3xl font-bold">
                    {user.firstName.charAt(0)}{user.lastName.charAt(0)}
                  </div>
                )}
              </div>
              <div className="flex-1">
                <label className="block mb-2">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                    disabled={uploadingImage}
                  />
                  <span className="inline-flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors cursor-pointer disabled:opacity-50">
                    {uploadingImage ? (
                      <>
                        <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-white"></div>
                        Upload en cours...
                      </>
                    ) : (
                      <>
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        Changer la photo
                      </>
                    )}
                  </span>
                </label>
                {errors.image && (
                  <p className="text-sm text-red-600 mt-2">{errors.image}</p>
                )}
                <p className="text-sm text-gray-500 mt-2">JPG, PNG ou WEBP. Max 5MB</p>
              </div>
            </div>
          </div>

          {/* Profile Information Section */}
          <div className={`${dashboardCardClass} border-2 shadow-sm`}>
            <h2 className="text-xl font-bold text-gray-900 mb-4 font-[var(--font-poppins)]">Informations Personnelles</h2>
            <form onSubmit={handleProfileUpdate} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Prénom</label>
                  <input
                    type="text"
                    value={profileForm.firstName}
                    onChange={(e) => setProfileForm({ ...profileForm, firstName: e.target.value })}
                    className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none transition-colors"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Nom</label>
                  <input
                    type="text"
                    value={profileForm.lastName}
                    onChange={(e) => setProfileForm({ ...profileForm, lastName: e.target.value })}
                    className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none transition-colors"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Email</label>
                  <input
                    type="email"
                    value={profileForm.email}
                    onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                    className={`w-full px-4 py-3 border-2 rounded-lg focus:outline-none transition-colors ${
                      errors.email ? 'border-red-300' : 'border-gray-300 focus:border-purple-500'
                    }`}
                    required
                  />
                  {errors.email && (
                    <p className="text-sm text-red-600 mt-1">{errors.email}</p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Téléphone</label>
                  <input
                    type="tel"
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    className={`w-full px-4 py-3 border-2 rounded-lg focus:outline-none transition-colors ${
                      errors.phone ? 'border-red-300' : 'border-gray-300 focus:border-purple-500'
                    }`}
                    required
                  />
                  {errors.phone && (
                    <p className="text-sm text-red-600 mt-1">{errors.phone}</p>
                  )}
                </div>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-end gap-3">
                <button
                  type="submit"
                  disabled={updating}
                  className="w-full sm:w-auto px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {updating ? 'Mise à jour...' : 'Enregistrer les modifications'}
                </button>
              </div>
            </form>
          </div>

          {/* Change Password Section */}
          <div className={`${dashboardCardClass} border-2 shadow-sm`}>
            <h2 className="text-xl font-bold text-gray-900 mb-4 font-[var(--font-poppins)]">Changer le Mot de Passe</h2>
            <form onSubmit={handlePasswordChange} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Mot de passe actuel</label>
                <input
                  type="password"
                  value={passwordForm.currentPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                  className={`w-full px-4 py-3 border-2 rounded-lg focus:outline-none transition-colors ${
                    errors.currentPassword ? 'border-red-300' : 'border-gray-300 focus:border-purple-500'
                  }`}
                  required
                />
                {errors.currentPassword && (
                  <p className="text-sm text-red-600 mt-1">{errors.currentPassword}</p>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Nouveau mot de passe</label>
                  <input
                    type="password"
                    value={passwordForm.newPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                    className={`w-full px-4 py-3 border-2 rounded-lg focus:outline-none transition-colors ${
                      errors.newPassword ? 'border-red-300' : 'border-gray-300 focus:border-purple-500'
                    }`}
                    required
                  />
                  {errors.newPassword && (
                    <p className="text-sm text-red-600 mt-1">{errors.newPassword}</p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Confirmer le mot de passe</label>
                  <input
                    type="password"
                    value={passwordForm.confirmPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                    className={`w-full px-4 py-3 border-2 rounded-lg focus:outline-none transition-colors ${
                      errors.confirmPassword ? 'border-red-300' : 'border-gray-300 focus:border-purple-500'
                    }`}
                    required
                  />
                  {errors.confirmPassword && (
                    <p className="text-sm text-red-600 mt-1">{errors.confirmPassword}</p>
                  )}
                </div>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-end gap-3">
                <button
                  type="submit"
                  disabled={changingPassword}
                  className="w-full sm:w-auto px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {changingPassword ? 'Modification...' : 'Changer le mot de passe'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Car colors tab */}
      {activeTab === 'colors' && (
        <div className="space-y-6">
          <div>
            <h2 className="text-xl font-bold text-gray-900 font-[var(--font-poppins)]">
              Couleurs de véhicules
            </h2>
            <p className="text-gray-600 mt-1 text-sm">
              Référentiel des couleurs (nom + identifiant). Utilisable pour les filtres et formulaires.
            </p>
          </div>

          <div className={`${dashboardCardClass} border-2 shadow-sm`}>
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Ajouter une couleur</h3>
            <form onSubmit={handleAddColor} className="flex flex-col sm:flex-row gap-3 sm:items-end">
              <div className="flex-1">
                <label className="block text-sm font-semibold text-gray-700 mb-2">Nom</label>
                <input
                  type="text"
                  value={newColorName}
                  onChange={(e) => setNewColorName(e.target.value)}
                  placeholder="Ex. Noir métallisé"
                  className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none"
                  disabled={addingColor}
                />
              </div>
              <button
                type="submit"
                disabled={addingColor || !newColorName.trim()}
                className="px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 font-semibold disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
              >
                {addingColor ? 'Ajout…' : 'Ajouter'}
              </button>
            </form>
          </div>

          <div className={`${dashboardCardClass} border-2 shadow-sm overflow-hidden p-0`}>
            <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
              <h3 className="font-semibold text-gray-900">Liste des couleurs</h3>
            </div>
            {colorsLoading ? (
              <div className="p-12 flex justify-center">
                <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-purple-600" />
              </div>
            ) : carColors.length === 0 ? (
              <div className="p-12 text-center text-gray-500">Aucune couleur enregistrée</div>
            ) : (
              <div className="overflow-x-auto -webkit-overflow-scrolling-touch">
                <table className="w-full min-w-[640px]">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Nom</th>
                      <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">ID</th>
                      <th className="px-6 py-3 text-right text-sm font-semibold text-gray-700">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {carColors.map((c) => (
                      <tr key={c.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4">
                          {editingColorId === c.id ? (
                            <input
                              type="text"
                              value={editingColorName}
                              onChange={(e) => setEditingColorName(e.target.value)}
                              className="w-full max-w-xs px-3 py-2 border-2 border-purple-300 rounded-lg focus:outline-none focus:border-purple-500"
                              disabled={savingColorId === c.id}
                            />
                          ) : (
                            <span className="font-medium text-gray-900">{c.name}</span>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <code className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">{c.id}</code>
                        </td>
                        <td className="px-6 py-4 text-right whitespace-nowrap">
                          {editingColorId === c.id ? (
                            <div className="flex justify-end gap-2 flex-wrap">
                              <button
                                type="button"
                                onClick={cancelEditColor}
                                className="px-3 py-1.5 text-sm bg-gray-200 rounded-lg hover:bg-gray-300"
                                disabled={savingColorId === c.id}
                              >
                                Annuler
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveColor(c.id)}
                                disabled={savingColorId === c.id || !editingColorName.trim()}
                                className="px-3 py-1.5 text-sm bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
                              >
                                {savingColorId === c.id ? '…' : 'Enregistrer'}
                              </button>
                            </div>
                          ) : (
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => startEditColor(c)}
                                className="px-3 py-1.5 text-sm text-purple-700 border border-purple-300 rounded-lg hover:bg-purple-50"
                              >
                                Modifier
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteColor(c.id)}
                                disabled={deletingColorId === c.id}
                                className="px-3 py-1.5 text-sm text-red-700 border border-red-300 rounded-lg hover:bg-red-50 disabled:opacity-50"
                              >
                                {deletingColorId === c.id ? '…' : 'Supprimer'}
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Admins Tab */}
      {activeTab === 'admins' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
            <h2 className="text-xl font-bold text-gray-900 font-[var(--font-poppins)]">Liste des Administrateurs</h2>
            <button
              onClick={() => setShowCreateAdminModal(true)}
              className="w-full sm:w-auto px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors font-semibold flex items-center justify-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Créer un Administrateur
            </button>
          </div>

          <div className={`${dashboardCardClass} border-2 shadow-sm overflow-hidden p-0`}>
            {admins.length === 0 ? (
              <div className="p-12 text-center text-gray-500">
                <p>Aucun autre administrateur trouvé</p>
              </div>
            ) : (
              <div className="overflow-x-auto -webkit-overflow-scrolling-touch">
                <table className="w-full min-w-[640px]">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">Photo</th>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">Nom</th>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">Email</th>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">Téléphone</th>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">Statut</th>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">Date de création</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {admins.map((admin) => (
                      <tr key={admin.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-6 py-4">
                          <div className="relative w-12 h-12 rounded-full overflow-hidden border-2 border-purple-200">
                            {admin.profileImage ? (
                              <Image
                                src={getImageUrl(admin.profileImage) || ''}
                                alt={`${admin.firstName} ${admin.lastName}`}
                                fill
                                className="object-cover"
                              />
                            ) : (
                              <div className="w-full h-full bg-gradient-to-br from-purple-500 to-indigo-500 flex items-center justify-center text-white font-bold">
                                {admin.firstName.charAt(0)}{admin.lastName.charAt(0)}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <p className="font-semibold text-gray-900">{admin.firstName} {admin.lastName}</p>
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-gray-600">{admin.email}</p>
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-gray-600">{admin.phone}</p>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <button
                              onClick={() => handleUpdateAdminStatus(admin.id, !admin.status)}
                              disabled={updatingAdminStatus === admin.id}
                              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2 ${
                                admin.status ? 'bg-green-500' : 'bg-gray-300'
                              } ${updatingAdminStatus === admin.id ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                            >
                              <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                  admin.status ? 'translate-x-6' : 'translate-x-1'
                                }`}
                              />
                              {updatingAdminStatus === admin.id && (
                                <div className="absolute inset-0 flex items-center justify-center">
                                  <div className="animate-spin rounded-full h-3 w-3 border-t-2 border-b-2 border-white"></div>
                                </div>
                              )}
                            </button>
                            <span className={`text-sm font-medium ${admin.status ? 'text-green-600' : 'text-gray-500'}`}>
                              {admin.status ? 'Actif' : 'Inactif'}
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-gray-600">
                            {new Date(admin.createdAt).toLocaleDateString('fr-FR', {
                              year: 'numeric',
                              month: 'long',
                              day: 'numeric',
                            })}
                          </p>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create Admin Modal */}
      {showCreateAdminModal && (
        <>
          <div
            className="fixed inset-0 bg-black/50 z-50"
            onClick={() => setShowCreateAdminModal(false)}
          ></div>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl w-full max-w-md mx-3 sm:mx-4 max-h-[90vh] overflow-y-auto p-4 sm:p-6 shadow-2xl border-2 border-gray-200">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-2xl font-bold text-gray-900 font-[var(--font-poppins)]">Créer un Administrateur</h3>
                <button
                  onClick={() => setShowCreateAdminModal(false)}
                  className="text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <form onSubmit={handleCreateAdmin} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">Prénom</label>
                    <input
                      type="text"
                      value={createAdminForm.firstName}
                      onChange={(e) => setCreateAdminForm({ ...createAdminForm, firstName: e.target.value })}
                      className={`w-full px-4 py-3 border-2 rounded-lg focus:outline-none transition-colors ${
                        errors.firstName ? 'border-red-300' : 'border-gray-300 focus:border-purple-500'
                      }`}
                      required
                    />
                    {errors.firstName && (
                      <p className="text-sm text-red-600 mt-1">{errors.firstName}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">Nom</label>
                    <input
                      type="text"
                      value={createAdminForm.lastName}
                      onChange={(e) => setCreateAdminForm({ ...createAdminForm, lastName: e.target.value })}
                      className={`w-full px-4 py-3 border-2 rounded-lg focus:outline-none transition-colors ${
                        errors.lastName ? 'border-red-300' : 'border-gray-300 focus:border-purple-500'
                      }`}
                      required
                    />
                    {errors.lastName && (
                      <p className="text-sm text-red-600 mt-1">{errors.lastName}</p>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Email</label>
                  <input
                    type="email"
                    value={createAdminForm.email}
                    onChange={(e) => setCreateAdminForm({ ...createAdminForm, email: e.target.value })}
                    className={`w-full px-4 py-3 border-2 rounded-lg focus:outline-none transition-colors ${
                      errors.email ? 'border-red-300' : 'border-gray-300 focus:border-purple-500'
                    }`}
                    required
                  />
                  {errors.email && (
                    <p className="text-sm text-red-600 mt-1">{errors.email}</p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Téléphone</label>
                  <input
                    type="tel"
                    value={createAdminForm.phone}
                    onChange={(e) => setCreateAdminForm({ ...createAdminForm, phone: e.target.value })}
                    className={`w-full px-4 py-3 border-2 rounded-lg focus:outline-none transition-colors ${
                      errors.phone ? 'border-red-300' : 'border-gray-300 focus:border-purple-500'
                    }`}
                    required
                  />
                  {errors.phone && (
                    <p className="text-sm text-red-600 mt-1">{errors.phone}</p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Mot de passe</label>
                  <input
                    type="password"
                    value={createAdminForm.password}
                    onChange={(e) => setCreateAdminForm({ ...createAdminForm, password: e.target.value })}
                    className={`w-full px-4 py-3 border-2 rounded-lg focus:outline-none transition-colors ${
                      errors.password ? 'border-red-300' : 'border-gray-300 focus:border-purple-500'
                    }`}
                    required
                  />
                  {errors.password && (
                    <p className="text-sm text-red-600 mt-1">{errors.password}</p>
                  )}
                  <p className="text-xs text-gray-500 mt-1">
                    Min. 8 caractères, avec majuscule, minuscule, chiffre et caractère spécial
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 pt-4">
                  <button
                    type="button"
                    onClick={() => setShowCreateAdminModal(false)}
                    className="flex-1 px-4 py-3 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors font-semibold"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={creatingAdmin}
                    className="flex-1 px-4 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {creatingAdmin ? 'Création...' : 'Créer'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
