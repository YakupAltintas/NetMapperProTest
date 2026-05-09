export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastMessage {
  id: number;
  message: string;
  type: 'success' | 'error' | 'warning' | 'info';
  duration: number;
  createdAt: number;
  action?: ToastAction;
}

export interface ToastContextType {
  addToast: (message: string, type?: ToastMessage['type'], duration?: number) => void;
  removeToast: (id: number) => void;
  success: (msg: string, action?: ToastAction) => void;
  error: (msg: string, action?: ToastAction) => void;
  warning: (msg: string, action?: ToastAction) => void;
  info: (msg: string, action?: ToastAction) => void;
}
