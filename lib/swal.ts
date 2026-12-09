// Carga perezosa de sweetalert2: no entra al bundle inicial, solo se descarga al mostrar la primera alerta.
type SwalStatic = typeof import('sweetalert2').default;

let swalPromise: Promise<SwalStatic> | null = null;
const loadSwal = () => (swalPromise ??= import('sweetalert2').then(m => m.default));

export const Swal = {
  fire: (async (...args: Parameters<SwalStatic['fire']>) => (await loadSwal()).fire(...args)) as SwalStatic['fire'],
};

export const Toast = {
  fire: (async (...args: Parameters<SwalStatic['fire']>) => {
    const S = await loadSwal();
    return S.mixin({
      toast: true,
      position: 'top-end',
      showConfirmButton: false,
      timer: 3000,
      timerProgressBar: true,
    }).fire(...args);
  }) as SwalStatic['fire'],
};
