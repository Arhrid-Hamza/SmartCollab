// Keep implementation details (including database and SQL errors) out of user-facing UI.
export const safeErrorMessage = (error, fallback = 'Une erreur est survenue. Réessayez dans quelques instants.') => {
  const status = error?.response?.status;
  if (!status) return fallback;
  if (status === 400 || status === 422) return 'Les informations saisies sont invalides. Vérifiez les champs puis réessayez.';
  if (status === 401) return 'Votre session a expiré. Connectez-vous à nouveau.';
  if (status === 403) return 'Vous n’avez pas les droits nécessaires pour effectuer cette action.';
  if (status === 404) return 'La ressource demandée est introuvable.';
  if (status === 409) return 'Cette action ne peut pas être effectuée dans l’état actuel.';
  if (status === 413) return 'Le fichier dépasse la taille autorisée.';
  if (status === 415) return 'Le format du fichier n’est pas accepté.';
  if (status === 429) return 'Trop de tentatives. Patientez un instant puis réessayez.';
  return fallback;
};
