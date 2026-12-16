import Swal from 'sweetalert2';
import 'sweetalert2/dist/sweetalert2.min.css';
import './sweetalert.css';

const dialog = Swal.mixin({
  buttonsStyling: false,
  customClass: {
    popup: 'sc-swal',
    title: 'sc-swal__title',
    htmlContainer: 'sc-swal__text',
    actions: 'sc-swal__actions',
    confirmButton: 'sc-swal__confirm',
    cancelButton: 'sc-swal__cancel',
    denyButton: 'sc-swal__deny',
    input: 'sc-swal__input',
  },
});

const toast = Swal.mixin({
  toast: true,
  position: 'top-end',
  showConfirmButton: false,
  timer: 3000,
  timerProgressBar: true,
});

export const confirmAction = async ({ title, text, confirmText = 'Confirmer', cancelText = 'Annuler', danger = false }) => {
  const result = await dialog.fire({
    icon: danger ? 'warning' : 'question',
    title,
    text,
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: cancelText,
    reverseButtons: true,
    focusCancel: true,
  });
  return result.isConfirmed;
};

export const askText = async ({ title, text, placeholder = '', value = '', confirmText = 'Continuer', required = false }) => {
  const result = await dialog.fire({
    icon: 'question',
    title,
    text,
    input: 'text',
    inputValue: value,
    inputPlaceholder: placeholder,
    inputAttributes: { maxlength: 120, autocomplete: 'off' },
    inputValidator: (input) => required && !String(input || '').trim() ? 'Ce champ est requis.' : undefined,
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: 'Annuler',
    reverseButtons: true,
    focusCancel: !required,
  });
  return { confirmed: result.isConfirmed, value: result.value?.trim() || '' };
};

export const showToast = (title, icon = 'success') => toast.fire({ icon, title });
