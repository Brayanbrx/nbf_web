export const CUSTOMER_STATUS = {
  ACTIVE: 'Activa',
  PENDING_VERIFICATION: 'Correo pendiente de verificación',
  DISABLED: 'Desactivada',
};

export interface CustomerRow {
  id: string;
  name: string;
  email: string;
  status: keyof typeof CUSTOMER_STATUS;
}

export interface CustomerDetail extends CustomerRow {
  createdAt: string;
  version: number;
  /** Se borraron sus datos personales. No se puede reactivar. */
  erased: boolean;
}
